import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { setTimeout as delay } from 'node:timers/promises'

function docker(args, credential) {
  const run = spawnSync('docker', args, {
    env: { ...process.env, BLOODBANK_TOKEN: credential },
    encoding: 'utf8', timeout: 30000
  })
  assert.ifError(run.error)
  assert.equal(run.status, 0, `docker ${args[0]} failed`)
  return run
}

export function containers(t, checkPrivacy) {
  const volumes = []
  const running = new Set()
  t.after(() => {
    for (const id of running) stop(id)
    for (const name of volumes) docker(['volume', 'rm', name])
  })

  function volume() {
    const name = docker(['volume', 'create']).stdout.trim()
    volumes.push(name)
    return name
  }

  function launch(host, { dir, credential, readOnly }) {
    const args = ['run', '-d', '-p', '127.0.0.1::8181', '-e', 'PORT=8181',
      '-e', 'BLOODBANK_HOST=' + host, '-e', 'BLOODBANK_TOKEN']
    if (dir) args.push('-v', dir + ':/data' + (readOnly ? ':ro' : ''))
    const id = docker([...args, process.env.BLOODBANK_IMAGE], credential).stdout.trim()
    running.add(id)
    return id
  }

  function stop(id) {
    try {
      const logs = docker(['logs', id])
      checkPrivacy(logs.stdout + logs.stderr)
    } finally {
      docker(['rm', '-f', id])
      running.delete(id)
    }
  }

  function rejectsStartup(options) {
    const id = launch('localhost', options)
    assert.equal(docker(['wait', id]).stdout.trim(), '1')
  }

  async function start(host, options) {
    const id = launch(host, options)
    const port = Number(docker(['port', id, '8181/tcp']).stdout.split(':')[1])
    for (let i = 0; i < 100; i++) {
      const res = await fetch(`http://127.0.0.1:${port}/healthz`, { signal: AbortSignal.timeout(500) }).catch(() => null)
      if (res) {
        const body = await res.text()
        checkPrivacy(body)
        assert.equal(res.status, 200)
        assert.equal(body, 'ready\n')
        return { dir: options.dir, port, stop: () => stop(id) }
      }
      await delay(100)
    }
    assert.fail('container readiness timed out')
  }

  return { volume, rejectsStartup, start }
}
