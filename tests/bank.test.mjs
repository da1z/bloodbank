import assert from 'node:assert/strict'
import { isDeepStrictEqual } from 'node:util'
import { execFileSync, spawn, spawnSync } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import { chmodSync, mkdirSync, mkdtempSync, renameSync, rmSync, readFileSync } from 'node:fs'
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
const wrongToken = randomBytes(32).toString('hex')
const marker = randomBytes(16).toString('hex')

function checkPrivacy(text) {
  for (const privateValue of [token, wrongToken, marker]) {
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

async function start(t, host = 'localhost', dir = join(directory(t), 'data'), limitFileSize = false) {
  mkdirSync(dir, { recursive: true })
  const socket = createServer()
  const port = await listen(socket)
  socket.close()
  await once(socket, 'close')

  // Make database growth fail at publication, without filling the host filesystem.
  const command = limitFileSize
    ? ['/bin/bash', ['-c', 'trap "" XFSZ; ulimit -f 64 || exit 1; exec "$0"', binary]]
    : [binary, []]
  const child = spawn(...command, {
    env: { ...testEnv, BLOODBANK_DATA_DIR: dir, PORT: String(port), BLOODBANK_HOST: host }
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

  const url = `http://${loopback}:${port}`
  for (let i = 0; i < 100; i++) {
    assert.equal(child.exitCode, null, 'service exited during startup')
    const res = await fetch(url + '/healthz').catch(() => null)
    if (res) {
      assert.equal(res.status, 200)
      assert.equal(await res.text(), 'ready\n')
      return { url, dir, port, stop: async () => { child.kill('SIGKILL'); await closed } }
    }
    await delay(50)
  }
  assert.fail('startup timed out')
}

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

// Terminate TLS outside Blood. Only the private hop uses plain HTTP.
async function behindHttps(t, dir, limitFileSize) {
  const keyPath = join(directory(t), 'key.pem')
  const cert = execFileSync('openssl', [
    'req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-days', '1', '-keyout', keyPath,
    '-subj', '/CN=localhost', '-addext', `subjectAltName=IP:${loopback}`
  ], { encoding: 'utf8', stdio: 'pipe' })
  setDefaultCACertificates([cert])
  const proxy = httpsServer({ cert, key: readFileSync(keyPath) }, (req, res) => {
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
  const bank = await start(t, host, dir, limitFileSize)
  return { ...bank, endpoint: new URL(`https://${host}/mcp`) }
}

async function connect(t, endpoint, name) {
  const client = new Client({ name, version: '1.0.0' })
  const transport = new StreamableHTTPClientTransport(endpoint, {
    requestInit: { headers: { Authorization: `Bearer ${token}`, Origin: endpoint.origin } }
  })
  t.after(() => client.close())
  await client.connect(transport)
  assert.equal(transport.protocolVersion, '2025-11-25')
  assert.ok(transport.sessionId)
  return { client, transport }
}

test('HTTPS sessions share a catalog and enforce access on every request', async t => {
  const { endpoint, dir } = await behindHttps(t)
  const a = await connect(t, endpoint, 'agent-a')
  const b = await connect(t, endpoint, 'agent-b')
  assert.notEqual(a.transport.sessionId, b.transport.sessionId)
  const catalog = await a.client.listTools()
  assert.deepEqual(catalog.tools.map(tool => tool.name).sort(), ['get_memory', 'save_memory'])
  assert.equal(catalog.tools.find(tool => tool.name === 'get_memory').inputSchema.properties.id.minLength, 1)
  assert.deepEqual(await b.client.listTools(), catalog)

  const { id } = await tool(a.client, 'save_memory', { content: marker })
  const database = join(dir, 'bank.sqlite')
  const before = readFileSync(database)
  const session = {
    'Mcp-Session-Id': a.transport.sessionId,
    'MCP-Protocol-Version': a.transport.protocolVersion
  }
  const init = { protocolVersion: '2025-11-25', capabilities: {}, clientInfo: { name: 'agent-a', version: '1' } }
  const call = { name: 'unknown_tool', arguments: { content: marker } }
  const requests = [
    ['POST', 'initialize', init],
    ['POST', 'notifications/initialized'],
    ['POST', 'tools/list'],
    ['POST', 'tools/call', { name: 'save_memory', arguments: { content: marker + '-denied' } }],
    ['POST', 'tools/call', { name: 'get_memory', arguments: { id } }],
    ['GET'],
    ['DELETE']
  ]
  for (const [method, rpc, params] of requests) {
    const body = rpc && JSON.stringify({ jsonrpc: '2.0', method: rpc, params,
      id: rpc === 'notifications/initialized' ? undefined : 7 })
    for (const [authorization, origin, status] of [
      [undefined, endpoint.origin, 401],
      [wrongToken, endpoint.origin, 401],
      [token, 'https://untrusted.example', 403],
      [token, 'http://' + endpoint.host, 403]
    ]) {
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
  assert.ok(readFileSync(database).equals(before), 'denied request modified the bank')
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

async function tool(client, name, args) {
  const result = await client.callTool({ name, arguments: args }, undefined, { timeout: 3000 })
  assert.ok(!result.isError)
  return result.structuredContent
}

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
      assert.match(id, /^[a-f0-9]{32}$/)
      assert.ok(!records.has(id))
      assert.ok(Number.isSafeInteger(saved_at) && saved_at >= before && saved_at <= Date.now())
      records.set(id, { id, saved_at, content })
      assert.ok(isDeepStrictEqual(await tool(reader.client, 'get_memory', { id }), records.get(id)))
    }
  }
  await bank.stop()
  const restarted = await behindHttps(t, bank.dir)
  const { client } = await connect(t, restarted.endpoint, 'after-restart')
  for (const [id, record] of records) {
    assert.ok(isDeepStrictEqual(await tool(client, 'get_memory', { id }), record))
  }
})

// Use the same payload with and without the file-size limit.
const largeContent = marker.repeat(4096)

test('a saved ID is a normal miss in a fresh bank', async t => {
  const first = await behindHttps(t)
  const a = await connect(t, first.endpoint, 'a')
  const { id } = await tool(a.client, 'save_memory', { content: largeContent })
  const second = await behindHttps(t)
  const b = await connect(t, second.endpoint, 'b')
  const miss = await b.client.callTool({ name: 'get_memory', arguments: { id } })
  assert.equal(miss.isError, true)
  assert.equal(miss.content[0].text, 'Memory not found')
})

test('a failed commit never returns a saved ID', async t => {
  const { endpoint } = await behindHttps(t, undefined, true)
  const { client } = await connect(t, endpoint, 'a')
  const result = await client.callTool({
    name: 'save_memory', arguments: { content: largeContent }
  })
  assert.equal(result.isError, true)
  assert.equal(result.content[0].text, 'Save failed')
  assert.equal(result.structuredContent, undefined)
})

test('an obstructed journal causes errors instead of success or a miss', async t => {
  const { endpoint, dir } = await behindHttps(t)
  const { client } = await connect(t, endpoint, 'a')
  const { id } = await tool(client, 'save_memory', { content: marker })
  mkdirSync(join(dir, 'bank.sqlite-journal'))
  const save = await client.callTool({ name: 'save_memory', arguments: { content: marker } })
  assert.equal(save.isError, true)
  assert.equal(save.structuredContent, undefined)
  const read = await client.callTool({ name: 'get_memory', arguments: { id } })
  assert.equal(read.isError, true)
  assert.equal(read.content[0].text, 'Read failed')
  assert.equal((await fetch(new URL('/healthz', endpoint))).status, 503)
})

test('unsupported lifetimes cannot silently become permanent saves', async t => {
  const { endpoint, dir } = await behindHttps(t)
  const { client } = await connect(t, endpoint, 'a')
  const file = join(dir, 'bank.sqlite')
  const before = readFileSync(file)
  const result = await client.callTool({
    name: 'save_memory', arguments: { content: marker, expires_in: '7d' }
  })
  assert.equal(result.isError, true)
  assert.ok(readFileSync(file).equals(before))
})
