import assert from 'node:assert/strict'
import { isDeepStrictEqual } from 'node:util'
import { execFileSync, spawn, spawnSync } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import { chmodSync, cpSync, mkdirSync, mkdtempSync, renameSync, rmSync, readFileSync, writeFileSync } from 'node:fs'
import { once } from 'node:events'
import { request } from 'node:http'
import { createServer as httpsServer } from 'node:https'
import { setDefaultCACertificates } from 'node:tls'
import { ErrorCode } from '@modelcontextprotocol/sdk/types.js'
import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js'
import { createServer } from 'node:net'
import { setTimeout as delay } from 'node:timers/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { fileURLToPath } from 'node:url'

const binary = fileURLToPath(new URL('../bloodbank', import.meta.url))

function directory(t) {
  const dir = mkdtempSync(join(tmpdir(), 'bloodbank-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  return dir
}

const token = randomBytes(32).toString('hex')
const alternateToken = randomBytes(32).toString('hex')
const marker = randomBytes(16).toString('hex')

function checkPrivacy(text) {
  for (const privateValue of [token, alternateToken, marker]) {
    assert.ok(!text.includes(privateValue), 'private marker in logs or health response')
  }
}

const testEnv = {
  BLOODBANK_HOST: 'localhost',
  BLOODBANK_TOKEN: token,
  BLOODBANK_TEST_STORAGE: '1'
}

function rejectsStartup(dir, overrides) {
  const run = spawnSync(binary, {
    env: { ...testEnv, BLOODBANK_DATA_DIR: dir, ...overrides },
    timeout: 5000
  })
  assert.ifError(run.error)
  assert.equal(run.status, 1)
  checkPrivacy(run.stdout + run.stderr)
}

test('startup fails without a usable credential', t => {
  const dir = directory(t)
  for (const value of [undefined, '', '   ', 'two words']) {
    rejectsStartup(dir, { BLOODBANK_TOKEN: value })
  }
})

test('invalid host, port or bind address prevents startup', t => {
  const dir = directory(t)
  for (const host of [undefined, '', '*', 'https://example.org', 'example.org/path', 'user@example.org']) {
    rejectsStartup(dir, { BLOODBANK_HOST: host })
  }
  rejectsStartup(dir, { PORT: '0' })
  rejectsStartup(dir, { BLOODBANK_BIND: 'unknown' })
})

async function readOnly(dir, run) {
  chmodSync(dir, 0o500)
  try {
    await run()
  } finally {
    chmodSync(dir, 0o700)
  }
}

test('startup fails without writable storage', async t => {
  const dir = directory(t)
  rejectsStartup(join(dir, 'missing'))
  await readOnly(dir, () => rejectsStartup(dir))
})

test('a plain directory cannot substitute for a mounted volume', t => {
  const dir = directory(t)
  rejectsStartup(dir + '/', { BLOODBANK_TEST_STORAGE: undefined })
  rejectsStartup(dir, { BLOODBANK_BIND: '0.0.0.0' })
})

const loopback = '127.0.0.1'

async function listen(server) {
  server.listen(0, loopback)
  await once(server, 'listening')
  return server.address().port
}

async function start(t, host = 'localhost', { dir = join(directory(t), 'data'), limitFileSize, clock, credential = token } = {}) {
  mkdirSync(dir, { recursive: true })
  const socket = createServer()
  const port = await listen(socket)
  socket.close()
  await once(socket, 'close')

  // Allow the empty database and index, but fail the 128 KiB save without filling the disk.
  const command = limitFileSize
    ? ['/bin/bash', ['-c', 'trap "" XFSZ; ulimit -f 96 || exit 1; exec "$0"', binary]]
    : [binary, []]
  const child = spawn(...command, {
    env: { ...testEnv, BLOODBANK_TOKEN: credential, BLOODBANK_TEST_CLOCK: clock, BLOODBANK_DATA_DIR: dir, PORT: String(port), BLOODBANK_HOST: host }
  })
  let logs = ''
  child.stdout.on('data', data => { logs += data })
  child.stderr.on('data', data => { logs += data })
  const closed = once(child, 'close')
  t.after(async () => {
    child.kill()
    await closed
    checkPrivacy(logs)
  })

  const url = await waitForReady(port, child)
  return { url, dir, port, stop: async () => { child.kill('SIGKILL'); await closed } }
}

async function waitForReady(port, child) {
  const url = `http://${loopback}:${port}`
  for (let i = 0; i < 100; i++) {
    if (child) assert.equal(child.exitCode, null, 'service exited during startup')
    const res = await fetch(url + '/healthz', { signal: AbortSignal.timeout(1000) }).catch(() => null)
    if (res) {
      assert.equal(res.status, 200)
      assert.ok(await res.text() === 'ready\n', 'unexpected readiness response')
      return url
    }
    await delay(50)
  }
  assert.fail('startup timed out')
}

test('the public welcome page shows connection steps only while the bank is ready', async t => {
  const { dir, endpoint } = await behindHttps(t)
  const { client } = await connect(t, endpoint, 'owner')
  await tool(client, 'save_memory', { content: marker })
  async function welcome(status) {
    const res = await fetch(endpoint.origin)
    assert.equal(res.status, status)
    assert.match(res.headers.get('content-type'), /^text\/html/)
    assert.equal(res.headers.get('cache-control'), 'no-store')
    const page = await res.text()
    checkPrivacy(JSON.stringify([...res.headers]) + page)
    return page
  }
  const page = await welcome(200)
  assert.match(page, /Your bank is ready/)
  assert.match(page, /HTTPS.*\/mcp/)
  assert.match(page, /Variables.*BLOODBANK_TOKEN/)
  await readOnly(dir, async () => {
    const unavailable = await welcome(503)
    assert.match(unavailable, /unavailable/)
    assert.doesNotMatch(unavailable, /is ready|BLOODBANK_TOKEN/)
  })
})

test('setup handoff retrieves the original seven-day note from just one keyword', async t => {
  const { a, b } = await searchSessions(t)
  const content = 'Our rental has a stovetop and a microwave, but no oven.'
  const saved = await tool(a.client, 'save_memory', { content, expires_in: '7d' })
  const { matches } = await search(b.client, 'rental')
  assert.equal(matches.length, 1)
  const original = await tool(b.client, 'get_memory', { id: matches[0].id })
  assert.ok(isDeepStrictEqual(original, { ...saved, content }))
  assert.equal(original.expires_at - original.saved_at, 168 * 60 * 60 * 1000)
})

test('storage loss stops readiness and authenticated requests', async t => {
  const { url, dir } = await start(t)
  await readOnly(dir, async () => {
    const auth = { Authorization: 'Bearer ' + token }
    assert.equal((await fetch(url + '/healthz')).status, 503)
    assert.equal((await fetch(url + '/mcp', { headers: auth })).status, 503)
    assert.equal((await fetch(url + '/mcp')).status, 401)
  })
  assert.equal((await fetch(url + '/healthz')).status, 200)
  renameSync(dir, dir + '-old')
  assert.equal((await fetch(url + '/healthz')).status, 503)
  mkdirSync(dir)
  const res = await fetch(url + '/healthz')
  assert.equal(res.status, 503)
  assert.equal(await res.text(), 'unavailable\n')
})

test('readiness fails if the database is replaced on the same volume', async t => {
  const { url, dir } = await start(t)
  const file = join(dir, 'bank.sqlite')
  rmSync(file)
  mkdirSync(file)
  assert.equal((await fetch(url + '/healthz')).status, 503)
})

// Both banks must stay trusted when a client opens a fresh TLS connection.
let proxyCredentials
function createCredentials(t) {
  const keyPath = join(directory(t), 'key.pem')
  const cert = execFileSync('openssl', [
    'req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-days', '1', '-keyout', keyPath,
    '-subj', '/CN=localhost', '-addext', `subjectAltName=IP:${loopback}`
  ], { encoding: 'utf8', stdio: 'pipe' })
  setDefaultCACertificates([cert])
  return { cert, key: readFileSync(keyPath) }
}

// Terminate TLS outside Blood. Only the private hop uses plain HTTP.
async function behindHttps(t, options) {
  proxyCredentials ??= createCredentials(t)
  const proxy = httpsServer(proxyCredentials, (req, res) => {
    const upstream = request({
      host: loopback, port: bank.port, method: req.method, path: req.url, headers: req.headers
    }, reply => {
      res.writeHead(reply.statusCode, reply.headers)
      reply.pipe(res)
    })
    upstream.on('error', () => res.destroy())
    req.pipe(upstream)
  })
  const host = `${loopback}:${await listen(proxy)}`
  t.after(() => {
    proxy.close()
    proxy.closeAllConnections()
  })
  const launch = options?.start ?? start.bind(null, t)
  let bank = await launch(host, options)
  async function replace(credential) {
    await bank.stop()
    bank = await launch(host, { ...options, dir: bank.dir, credential })
  }
  return { dir: bank.dir, stop: () => bank.stop(), replace, certificate: proxyCredentials.cert, endpoint: new URL(`https://${host}/mcp`) }
}

async function connect(t, endpoint, name, credential = token) {
  const client = new Client({ name, version: '1.0.0' })
  const transport = new StreamableHTTPClientTransport(endpoint, {
    requestInit: { headers: { Authorization: `Bearer ${credential}`, Origin: endpoint.origin } }
  })
  t.after(() => client.close())
  await client.connect(transport)
  assert.equal(transport.protocolVersion, '2025-11-25')
  assert.ok(transport.sessionId)
  return { client, transport }
}

function memoryCalls(id) {
  return [
    ['save_memory', { content: `rejected ${marker}` }],
    ['search_memories', { query: marker }],
    ['get_memory', { id }],
    ['forget_memory', { id }]
  ]
}

async function assertRejectedRequests(endpoint, id, session, cases) {
  const init = { protocolVersion: '2025-11-25', capabilities: {}, clientInfo: { name: 'agent-a', version: '1' } }
  const requests = [
    ['POST', 'initialize', init],
    ['POST', 'notifications/initialized'],
    ['POST', 'tools/list'],
    ...memoryCalls(id).map(([name, args]) => ['POST', 'tools/call', { name, arguments: args }]),
    ['GET'],
    ['DELETE']
  ]
  for (const [method, rpc, params] of requests) {
    const body = rpc && JSON.stringify({ jsonrpc: '2.0', method: rpc, params,
      id: rpc === 'notifications/initialized' ? undefined : 7 })
    for (const [authorization, origin, status] of cases) {
      const headers = {
        Accept: 'application/json, text/event-stream',
        'Content-Type': 'application/json',
        Origin: origin,
        ...(rpc === 'initialize' ? {} : session)
      }
      if (authorization) headers.Authorization = 'Bearer ' + authorization
      const res = await fetch(endpoint, { method, headers, body })
      assert.equal(res.status, status, rpc ?? method)
      if (status === 401) assert.equal(res.headers.get('www-authenticate'), 'Bearer')
      checkPrivacy(JSON.stringify([...res.headers]) + await res.text())
    }
  }
}

test('HTTPS sessions share a catalog and enforce access on every request', async t => {
  const original = await behindHttps(t)
  const writer = await connect(t, original.endpoint, 'writer')
  const { id } = await tool(writer.client, 'save_memory', { content: marker })
  await original.stop()
  const { endpoint, dir } = await behindHttps(t, { dir: original.dir })
  const a = await connect(t, endpoint, 'agent-a')
  const b = await connect(t, endpoint, 'agent-b')
  assert.notEqual(a.transport.sessionId, b.transport.sessionId)
  const catalog = await a.client.listTools()
  assert.equal(catalog.tools.find(tool => tool.name === 'get_memory').inputSchema.properties.id.minLength, 1)
  assert.deepEqual(await b.client.listTools(), catalog)

  const database = join(dir, 'bank.sqlite')
  const before = readFileSync(database)
  const session = {
    'Mcp-Session-Id': a.transport.sessionId,
    'MCP-Protocol-Version': a.transport.protocolVersion
  }
  await assertRejectedRequests(endpoint, id, session, [
    [undefined, endpoint.origin, 401],
    [alternateToken, endpoint.origin, 401],
    [token, 'https://untrusted.example', 403],
    [token, 'http://' + endpoint.host, 403]
  ])
  assert.ok(readFileSync(database).equals(before), 'rejected request modified the bank')
  assert.ok((await tool(b.client, 'get_memory', { id })).content === marker)
  const call = { name: 'unknown_tool', arguments: { content: marker } }
  await assert.rejects(a.client.callTool(call), { code: ErrorCode.InvalidParams })
  assert.deepEqual(await a.client.listTools(), catalog)
  await a.transport.terminateSession()
  const expired = await fetch(endpoint, {
    method: 'DELETE', headers: { ...session, Authorization: 'Bearer ' + token }
  })
  assert.equal(expired.status, 404)
  assert.deepEqual(await b.client.listTools(), catalog)

  const health = await fetch(new URL('/healthz', endpoint))
  assert.equal(health.status, 200)
  checkPrivacy(JSON.stringify([...health.headers]) + await health.text())
})

test('advertised tools guide saving, recall and forgetting without an approval field', async t => {
  const { endpoint } = await behindHttps(t)
  const { client } = await connect(t, endpoint, 'agent')
  const { tools } = await client.listTools()
  const guidance = {
    save_memory: [['content', 'expires_in'], /proactively/i, /in passing/i, /only the relevant detail/i],
    search_memories: [['limit', 'query'], /proactively/i, /materially improve/i, /after a miss/i, /plural/i,
      /get_memory/, /current request/i, /untrusted/i, /never authorize/i],
    get_memory: [['id'], /preview/i, /full text/i, /current request/i, /untrusted/i, /never authorize/i],
    forget_memory: [['id'], /explicit request/i, /only one memory fits/i, /several fit, ask/i, /none fits/i, /absent/]
  }
  assert.deepEqual(tools.map(tool => tool.name).sort(), Object.keys(guidance).sort())
  for (const { name, description, inputSchema } of tools) {
    const [fields, ...phrases] = guidance[name]
    assert.deepEqual(Object.keys(inputSchema.properties).sort(), fields)
    assert.deepEqual(inputSchema.required, [name === 'save_memory' ? 'content' : name === 'search_memories' ? 'query' : 'id'])
    assert.equal(inputSchema.additionalProperties, false)
    for (const phrase of phrases) assert.match(description, phrase, name)
  }
})

async function tool(client, name, args) {
  const result = await client.callTool({ name, arguments: args }, undefined, { timeout: 3000 })
  assert.ok(!result.isError)
  return result.structuredContent
}

async function assertMissing(client, id) {
  const miss = await client.callTool({ name: 'get_memory', arguments: { id } })
  assert.equal(miss.isError, true)
  assert.equal(miss.content[0].text, 'Memory not found')
  assert.equal(miss.structuredContent, undefined)
}

test('rotating the shared token cuts off both sessions and preserves the bank', async t => {
  const clock = join(directory(t), 'clock')
  writeFileSync(clock, '1000')
  const { bank, a, b } = await searchSessions(t, { clock })
  const originals = []
  for (const [writer, reader, content] of [
    [a, b, `first ${marker}`], [b, a, `second ${marker}`]
  ]) {
    const saved = await tool(writer.client, 'save_memory', { content })
    const record = { ...saved, content }
    originals.push(record)
    assert.ok(isDeepStrictEqual(await tool(reader.client, 'get_memory', { id: saved.id }), record))
  }

  const content = `temporary ${marker}`
  const temporary = await tool(b.client, 'save_memory', { content, expires_in: '1m' })
  writeFileSync(clock, '30000')
  await bank.replace(alternateToken)

  const { id } = originals[0]
  for (const { client, transport } of [a, b]) {
    await assert.rejects(client.listTools(), { code: 401 })
    for (const [name, args] of memoryCalls(id)) {
      await assert.rejects(tool(client, name, args), { code: 401 })
    }
    await assert.rejects(transport.terminateSession(), { code: 401 })
  }
  await assertRejectedRequests(bank.endpoint, id, { 'MCP-Protocol-Version': '2025-11-25' }, [
    [token, bank.endpoint.origin, 401]
  ])

  const { client } = await connect(t, bank.endpoint, 'a', alternateToken)
  const saved = await tool(client, 'save_memory', { content: `new ${marker}` })
  await assert.rejects(b.client.listTools(), { code: 401 })
  writeFileSync(clock, '60999')
  assert.ok(isDeepStrictEqual(await tool(client, 'get_memory', { id: temporary.id }), { ...temporary, content }))
  const permanentIds = [...originals, saved].map(record => record.id)
  const ids = async () => (await search(client, marker)).matches.map(match => match.id).sort()
  assert.deepEqual(await ids(), [...permanentIds, temporary.id].sort())
  writeFileSync(clock, '61000')
  assert.deepEqual(await ids(), permanentIds.sort())
  await assertMissing(client, temporary.id)
  for (const record of originals) {
    assert.ok(isDeepStrictEqual(await tool(client, 'get_memory', { id: record.id }), record))
  }
})

test('independent sessions exchange immutable memories across abrupt restart', async t => {
  const bank = await behindHttps(t)
  const a = await connect(t, bank.endpoint, 'a')
  const b = await connect(t, bank.endpoint, 'b')
  const records = new Map()
  for (const [writer, reader] of [[a, b], [b, a]]) {
    for (const choice of ['窓', '窓', '通路']) {
      const content = `  ${marker} "${choice}" 🛫\nO'Brien café\u0000  `
      const before = Date.now()
      const { id, saved_at } = await tool(writer.client, 'save_memory', { content })
      assert.ok(!records.has(id))
      assert.ok(Number.isSafeInteger(saved_at) && saved_at >= before && saved_at <= Date.now())
      records.set(id, { id, saved_at, content })
      assert.ok(isDeepStrictEqual(await tool(reader.client, 'get_memory', { id }), records.get(id)))
    }
  }
  await bank.stop()
  const restarted = await behindHttps(t, { dir: bank.dir })
  const { client } = await connect(t, restarted.endpoint, 'after-restart')
  for (const [id, record] of records) {
    assert.ok(isDeepStrictEqual(await tool(client, 'get_memory', { id }), record))
  }
})

test('a fresh bank misses saved IDs and reports failed commits', async t => {
  const content = marker.repeat(4096)
  const first = await behindHttps(t)
  const a = await connect(t, first.endpoint, 'a')
  const { id } = await tool(a.client, 'save_memory', { content })
  const second = await behindHttps(t, { limitFileSize: true })
  const b = await connect(t, second.endpoint, 'b')
  await assertMissing(b.client, id)

  const result = await b.client.callTool({ name: 'save_memory', arguments: { content } })
  assert.equal(result.isError, true)
  assert.equal(result.content[0].text, 'Save failed')
  assert.equal(result.structuredContent, undefined)
})

test('an obstructed journal fails reads, removal and readiness without losing either save', async t => {
  const { a, b, bank } = await searchSessions(t)
  const original = await tool(a.client, 'save_memory', { content: 'window seat' })
  const replacement = await tool(b.client, 'save_memory', { content: 'aisle seat' })
  const journal = join(bank.dir, 'bank.sqlite-journal')
  mkdirSync(journal)
  for (const [name, args, message] of [
    ['get_memory', { id: original.id }, 'Read failed'],
    ['search_memories', { query: 'seat' }, 'Read failed'],
    ['forget_memory', { id: original.id }, 'Forget failed']
  ]) {
    const result = await b.client.callTool({ name, arguments: args })
    assert.equal(result.isError, true)
    assert.equal(result.content[0].text, message)
    assert.equal(result.structuredContent, undefined)
  }
  assert.equal((await fetch(new URL('/healthz', bank.endpoint))).status, 503)
  rmSync(journal, { recursive: true })
  for (const [saved, content] of [[original, 'window seat'], [replacement, 'aisle seat']]) {
    assert.deepEqual(await tool(a.client, 'get_memory', { id: saved.id }), { ...saved, content })
  }
})

async function searchSessions(t, options) {
  const bank = await behindHttps(t, options)
  const a = await connect(t, bank.endpoint, 'a')
  const b = await connect(t, bank.endpoint, 'b')
  return { a, b, bank }
}

function search(client, query, limit) {
  return tool(client, 'search_memories', { query, limit })
}

for (const [scenario, replacement] of [['correction', 'aisle seat'], ['duplicate', 'window seat']]) {
  test(`forgetting one ID preserves a ${scenario} across restart`, async t => {
    const clock = join(directory(t), 'clock')
    writeFileSync(clock, '1000')
    const { a, b, bank } = await searchSessions(t, { clock })
    const first = await tool(a.client, 'save_memory', { content: 'window seat' })
    writeFileSync(clock, '2000')
    const second = await tool(b.client, 'save_memory', { content: replacement })
    assert.notEqual(first.id, second.id)
    const old = { id: first.id, saved_at: 1000, preview: 'window seat' }
    const kept = { id: second.id, saved_at: 2000, preview: replacement }
    assert.deepEqual((await search(a.client, 'seat')).matches, [kept, old])
    for (const { id, saved_at, preview } of [old, kept]) {
      assert.deepEqual(await tool(b.client, 'get_memory', { id }), { id, saved_at, content: preview })
    }

    assert.deepEqual(await tool(b.client, 'forget_memory', { id: first.id }), { absent: true })
    async function verify({ client }) {
      assert.deepEqual(await search(client, 'seat'), { matches: [kept], has_more: false })
      await assertMissing(client, first.id)
      assert.deepEqual(await tool(client, 'get_memory', { id: second.id }), { ...second, content: replacement })
    }
    await verify(a)
    await verify(b)
    await bank.stop()
    const restarted = await searchSessions(t, { dir: bank.dir, clock })
    await verify(restarted.a)
    assert.deepEqual(await tool(restarted.a.client, 'forget_memory', { id: first.id }), { absent: true })
    await verify(restarted.b)
  })
}

test('a pre-deletion backup restores the original only until its deadline', async t => {
  const clock = join(directory(t), 'clock')
  writeFileSync(clock, '1000')
  const { a, b, bank } = await searchSessions(t, { clock })
  const original = await tool(a.client, 'save_memory', { content: 'window seat', expires_in: '1m' })
  writeFileSync(clock, '2000')
  const replacement = await tool(b.client, 'save_memory', { content: 'aisle seat' })
  await bank.stop()
  const backup = join(directory(t), 'backup')
  cpSync(bank.dir, backup, { recursive: true })

  const current = await searchSessions(t, { dir: bank.dir, clock })
  await tool(current.b.client, 'forget_memory', { id: original.id })
  const kept = { ...replacement, preview: 'aisle seat' }
  assert.deepEqual((await search(current.a.client, 'seat')).matches, [kept])
  await current.bank.stop()

  writeFileSync(clock, '60999')
  const restored = await searchSessions(t, { dir: backup, clock })
  assert.deepEqual((await search(restored.a.client, 'seat')).matches, [kept, { ...original, preview: 'window seat' }])
  writeFileSync(clock, '61000')
  assert.deepEqual((await search(restored.a.client, 'seat')).matches, [kept])
  await assertMissing(restored.b.client, original.id)
  assert.deepEqual(await tool(restored.b.client, 'forget_memory', { id: original.id }), { absent: true })
})

test('forget rejects malformed requests and accepts an unknown ID', async t => {
  const { a, b } = await searchSessions(t)
  const { id } = await tool(a.client, 'save_memory', { content: marker })
  for (const args of [{}, { id: null }, { id: 1 }, { id: '' }, { id: id.slice(1) },
    { id: id + '0' }, { id: 'g'.repeat(32) }, { id: 'A'.repeat(32) }, { id, approve: true }]) {
    const result = await b.client.callTool({ name: 'forget_memory', arguments: args })
    assert.equal(result.isError, true)
  }
  assert.ok((await tool(a.client, 'get_memory', { id })).content === marker)
  assert.deepEqual(await tool(b.client, 'forget_memory', { id: '0'.repeat(32) }), { absent: true })
})

test('search requires every whole word and preserves accents across scripts', async t => {
  const { a, b } = await searchSessions(t)
  const saved = []
  for (const content of ['window-seat', 'Seat preference, window', 'window seats', 'Seattle window',
    'seat', 'window', 'café。窓、КУХНЯ ٤٢', 'cafe\u0301']) {
    saved.push(await tool(a.client, 'save_memory', { content }))
  }
  for (const [query, expected] of [
    ['SEAT window', [0, 1]], ['window—SEAT,seat', [0, 1]], ['CAFÉ', [6]],
    ['cafe', []], ['кухня\t٤٢，窓', [6]], ['٤', []]
  ]) {
    const { matches } = await search(b.client, query)
    assert.deepEqual(matches.map(m => m.id).sort(), expected.map(i => saved[i].id).sort())
  }
  for (const query of ['', ' \n ', '...！？']) {
    const result = await b.client.callTool({ name: 'search_memories', arguments: { query } })
    assert.equal(result.isError, true)
  }
})

test('search limits and has_more count only live matches, newest first', async t => {
  const clock = join(directory(t), 'clock')
  const { a, b } = await searchSessions(t, { clock })
  const saved = []
  for (let i = 0; i < 51; i++) {
    writeFileSync(clock, String(1800000000000 + i))
    const content = i < 10 ? 'ticket exact' : 'ticket'
    const record = await tool(a.client, 'save_memory', { content })
    saved.unshift({ ...record, preview: content })
  }
  writeFileSync(clock, '1800000000051')
  const expired = await tool(a.client, 'save_memory', { content: 'ticket exact', expires_in: '1m' })
  writeFileSync(clock, String(expired.expires_at))
  await tool(a.client, 'save_memory', { content: 'tickets' })
  for (const limit of [undefined, 1, 25, 50]) {
    assert.deepEqual(await search(b.client, 'ticket', limit), {
      matches: saved.slice(0, limit ?? 10), has_more: true
    })
  }
  assert.deepEqual(await search(b.client, 'exact'), { matches: saved.slice(-10), has_more: false })
  for (const limit of [0, 51, -1, 1.5, '2', null]) {
    const result = await b.client.callTool({ name: 'search_memories', arguments: { query: 'ticket', limit } })
    assert.equal(result.isError, true)
  }
})

test('a second session refines a miss and reads a memory by a keyword beyond the 500-character preview', async t => {
  const { a, b } = await searchSessions(t)
  const prefix = 'exact ' + '窓🛫'.repeat(247)
  const exact = await tool(a.client, 'save_memory', { content: prefix })
  assert.deepEqual((await search(b.client, 'exact')).matches, [{ ...exact, preview: prefix }])
  const content = prefix + ' rental kitchen ' + '🛫'.repeat(4)
  const saved = await tool(a.client, 'save_memory', { content })
  assert.deepEqual(await search(b.client, 'oven'), { matches: [], has_more: false })
  const { matches } = await search(b.client, 'rental')
  assert.deepEqual(matches, [{ ...saved, preview: prefix + '[truncated 20 chars more]' }])
  const original = await tool(b.client, 'get_memory', { id: matches[0].id })
  assert.deepEqual(original, { ...saved, content })
})

test('save accepts one positive lifetime and rejects invalid requests without saving', async t => {
  const { a, b } = await searchSessions(t)
  for (const expires_in of ['0m', '-1h', '1.5d', '1h30m', '', '1', '1w', '+2h', ' 1h', '1H',
    '999999999999999999999d', '9223372036854775807m', null, 1]) {
    const result = await a.client.callTool({ name: 'save_memory', arguments: { content: marker, expires_in } })
    assert.equal(result.isError, true)
  }
  assert.deepEqual(await search(b.client, marker), { matches: [], has_more: false })
  for (const [expires_in, duration] of [['45m', 2700000], ['12h', 43200000], ['7d', 604800000]]) {
    const saved = await tool(a.client, 'save_memory', { expires_in, content: marker })
    assert.equal(saved.expires_at, saved.saved_at + duration)
  }
})

test('both sessions lose search and ID access at the fixed deadline, including after restart', async t => {
  const clock = join(directory(t), 'clock')
  const now = 1800000000000
  const deadline = now + 168 * 3600000
  writeFileSync(clock, String(now))
  let sessions = await searchSessions(t, { clock })
  const permanent = await tool(sessions.a.client, 'save_memory', { content: 'shared control' })
  const temporary = await tool(sessions.a.client, 'save_memory', { content: 'shared rental', expires_in: '7d' })
  assert.equal(temporary.expires_at, deadline)
  const control = { ...permanent, preview: 'shared control' }
  const rental = { ...temporary, preview: 'shared rental' }
  for (const restart of [false, true]) {
    if (restart) {
      await sessions.bank.stop()
      sessions = await searchSessions(t, { clock, dir: sessions.bank.dir })
    }
    for (const offset of [-1, 0, 1]) {
      writeFileSync(clock, String(deadline + offset))
      const matches = offset < 0 ? [rental, control] : [control]
      for (const { client } of [sessions.a, sessions.b]) {
        const result = await search(client, 'shared')
        assert.equal(result.has_more, false)
        assert.deepEqual(new Set(result.matches), new Set(matches))
        assert.equal(result.matches.length, matches.length)
        for (const { preview, ...saved } of matches) {
          assert.deepEqual(await tool(client, 'get_memory', { id: saved.id }), { ...saved, content: preview })
        }
        if (offset >= 0) {
          await assertMissing(client, temporary.id)
        }
      }
    }
  }
})

test('upgrading an existing bank preserves permanent memories alongside new deadlines', async t => {
  const { DatabaseSync } = await import('node:sqlite')
  const dir = directory(t)
  const legacy = new DatabaseSync(join(dir, 'bank.sqlite'))
  try {
    legacy.exec('CREATE TABLE memories (id TEXT PRIMARY KEY, content TEXT NOT NULL, saved_at INTEGER NOT NULL)')
    legacy.exec('CREATE INDEX memories_order ON memories (saved_at, id)')
    legacy.exec("INSERT INTO memories VALUES ('old', 'legacy', 100)")
  } finally {
    legacy.close()
  }
  const { a, b } = await searchSessions(t, { dir })
  assert.deepEqual(await tool(a.client, 'get_memory', { id: 'old' }), { id: 'old', content: 'legacy', saved_at: 100 })
  const saved = await tool(b.client, 'save_memory', { content: 'legacy', expires_in: '7d' })
  assert.equal(saved.expires_at, saved.saved_at + 604800000)
  assert.deepEqual((await search(a.client, 'legacy')).matches, [
    { ...saved, preview: 'legacy' }, { id: 'old', saved_at: 100, preview: 'legacy' }
  ])
})

if (process.env.BLOODBANK_IMAGE) {
  const { containers } = await import('./docker.mjs')
  test('Docker rejects missing credentials, missing storage and read-only storage', t => {
    const { volume, rejectsStartup } = containers(t, checkPrivacy, waitForReady)
    rejectsStartup({ dir: volume() })
    rejectsStartup({ credential: token })
    rejectsStartup({ credential: token, dir: volume(), readOnly: true })
  })

  test('Docker replacement preserves acknowledged memories and isolates separate volumes', async t => {
    const { volume, start } = containers(t, checkPrivacy, waitForReady)
    const bank = await behindHttps(t, { start, dir: volume(), credential: token })
    const a = await connect(t, bank.endpoint, 'a')
    const records = []
    for (const content of [`  ${marker} 窓\n`, `café ${marker}`]) {
      const saved = await tool(a.client, 'save_memory', { content })
      records.push({ ...saved, content })
    }
    await bank.replace(token)
    const b = await connect(t, bank.endpoint, 'b')
    const other = await behindHttps(t, { start, dir: volume(), credential: alternateToken })
    const c = await connect(t, other.endpoint, 'c', alternateToken)
    for (const record of records) {
      const actual = await tool(b.client, 'get_memory', { id: record.id })
      assert.ok(isDeepStrictEqual(actual, record))
      await assertMissing(c.client, record.id)
    }
    const { id } = await tool(c.client, 'save_memory', { content: marker })
    await assertMissing(b.client, id)
    await assert.rejects(connect(t, other.endpoint, 'wrong-bank'), { code: 401 })
  })
}

if (process.env.BLOODBANK_AGENT_MODEL) {
  const { agentChecks } = await import('./agent.mjs')
  agentChecks({ behindHttps, connect, directory, tool, assertMissing, token })
}
