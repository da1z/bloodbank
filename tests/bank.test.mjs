import assert from 'node:assert/strict'
import { execFileSync, spawn, spawnSync } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import { chmodSync, mkdirSync, mkdtempSync, renameSync, rmSync, readFileSync, writeFileSync } from 'node:fs'
import { once } from 'node:events'
import { request } from 'node:http'
import { createServer as httpsServer } from 'node:https'
import { setDefaultCACertificates } from 'node:tls'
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

function environment(dir, credential, options) {
  return {
    BLOODBANK_HOST: 'localhost',
    BLOODBANK_DATA_DIR: dir,
    BLOODBANK_TOKEN: credential,
    BLOODBANK_TEST_STORAGE: '1',
    ...options
  }
}

function rejectsStartup(dir, credential, options = {}) {
  const run = spawnSync(binary, {
    env: environment(dir, credential, options),
    timeout: 5000
  })
  assert.ifError(run.error)
  assert.equal(run.status, 1)
  checkPrivacy(run.stdout + run.stderr)
}

test('startup fails without a usable credential', t => {
  for (const value of [undefined, '', '   ', 'two words']) rejectsStartup(directory(t), value)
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
  rejectsStartup(join(dir, 'missing'), token)
  await readOnly(dir, () => rejectsStartup(dir, token))
})

test('a plain directory cannot substitute for a mounted volume', t => {
  const dir = directory(t)
  rejectsStartup(dir + '/', token, { BLOODBANK_TEST_STORAGE: undefined })
  rejectsStartup(dir, token, { BLOODBANK_BIND: '0.0.0.0' })
})

const loopback = '127.0.0.1'

async function listen(server) {
  server.listen(0, loopback)
  await once(server, 'listening')
  return server.address().port
}

async function start(t, host = 'localhost') {
  const root = mkdtempSync(join(tmpdir(), 'bloodbank-'))
  const dir = join(root, 'data')
  mkdirSync(dir)
  const socket = createServer()
  const port = await listen(socket)
  socket.close()
  await once(socket, 'close')

  const child = spawn(binary, [], {
    env: environment(dir, token, { PORT: String(port), BLOODBANK_HOST: host })
  })
  let logs = ''
  child.stdout.on('data', data => { logs += data })
  child.stderr.on('data', data => { logs += data })
  const closed = once(child, 'close')
  t.after(async () => {
    child.kill()
    await closed
    rmSync(root, { recursive: true, force: true })
    checkPrivacy(logs)
  })

  const url = `http://${loopback}:${port}`
  for (let i = 0; i < 100; i++) {
    assert.equal(child.exitCode, null, 'service exited during startup')
    const res = await fetch(url + '/healthz').catch(() => null)
    if (res) {
      assert.equal(res.status, 200)
      assert.equal(await res.text(), 'ready\n')
      return { url, dir, port }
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
  for (const replaced of [false, true]) {
    if (replaced) mkdirSync(dir)
    const res = await fetch(url + '/healthz')
    assert.equal(res.status, 503)
    assert.equal(await res.text(), 'unavailable\n')
  }
})

test('readiness fails if the database is replaced on the same volume', async t => {
  const { url, dir } = await start(t)
  const file = join(dir, 'bank.sqlite')
  rmSync(file, { force: true })
  mkdirSync(file)
  assert.equal((await fetch(url + '/healthz')).status, 503)
})

// Terminate TLS outside Blood. Only the private hop uses plain HTTP.
async function behindHttps(t) {
  const dir = directory(t)
  const certPath = join(dir, 'cert.pem')
  const keyPath = join(dir, 'key.pem')
  const config = join(dir, 'openssl.cnf')
  writeFileSync(config, `[req]
distinguished_name = dn
prompt = no
x509_extensions = extensions
[dn]
CN = localhost
[extensions]
subjectAltName = IP:${loopback}
`)
  execFileSync('openssl', ['req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-days', '1',
    '-keyout', keyPath, '-out', certPath, '-config', config], { stdio: 'pipe' })
  const cert = readFileSync(certPath, 'utf8')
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
  const bank = await start(t, host)
  return new URL(`https://${host}/mcp`)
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

test('two independent HTTPS sessions discover the same catalog', async t => {
  const endpoint = await behindHttps(t)
  const a = await connect(t, endpoint, 'agent-a')
  const b = await connect(t, endpoint, 'agent-b')
  assert.notEqual(a.transport.sessionId, b.transport.sessionId)
  const catalog = await a.client.listTools()
  assert.deepEqual(catalog.tools, [])
  assert.deepEqual(await b.client.listTools(), catalog)
  await a.transport.terminateSession()
  assert.deepEqual(await b.client.listTools(), catalog)
})

test('invalid host, port or bind address prevents startup', t => {
  const dir = directory(t)
  for (const host of [undefined, '', '*', 'https://example.org', 'example.org/path', 'user@example.org']) {
    rejectsStartup(dir, token, { BLOODBANK_HOST: host })
  }
  rejectsStartup(dir, token, { PORT: '0' })
  rejectsStartup(dir, token, { BLOODBANK_BIND: 'unknown' })
})

test('each MCP request checks the token and origin before using a session', async t => {
  const endpoint = await behindHttps(t)
  const { client, transport } = await connect(t, endpoint, 'agent-a')
  const session = {
    'Mcp-Session-Id': transport.sessionId,
    'MCP-Protocol-Version': transport.protocolVersion
  }
  const jsonHeaders = { Accept: 'application/json, text/event-stream', 'Content-Type': 'application/json' }
  const init = { protocolVersion: '2025-11-25', capabilities: {}, clientInfo: { name: 'agent-a', version: '1' } }
  const call = { name: 'save_memory', arguments: { content: marker } }
  const requests = [
    ['POST', 'initialize', init],
    ['POST', 'notifications/initialized'],
    ['POST', 'tools/list'],
    ['POST', 'tools/call', call],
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
        ...jsonHeaders,
        Origin: origin, ...(rpc === 'initialize' ? {} : session)
      }
      if (authorization) headers.Authorization = 'Bearer ' + authorization
      const res = await fetch(endpoint, { method, headers, body })
      assert.equal(res.status, status, rpc ?? method)
      if (status === 401) assert.equal(res.headers.get('www-authenticate'), 'Bearer')
      await res.body?.cancel()
    }
  }
  const rejected = await fetch(endpoint, {
    method: 'POST',
    headers: { ...jsonHeaders, ...session, Authorization: 'Bearer ' + token },
    body: JSON.stringify({ jsonrpc: '2.0', method: 'tools/call', id: 8, params: call })
  })
  assert.equal(rejected.status, 200)
  assert.ok((await rejected.json()).error)
  assert.deepEqual((await client.listTools()).tools, [])
  await transport.terminateSession()
  const expired = await fetch(endpoint, {
    method: 'DELETE', headers: { ...session, Authorization: 'Bearer ' + token }
  })
  assert.equal(expired.status, 404)
  const health = await fetch(new URL('/healthz', endpoint))
  assert.equal(health.status, 200)
  checkPrivacy(JSON.stringify([...health.headers]) + await health.text())
})
