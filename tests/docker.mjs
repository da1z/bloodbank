import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'

function docker(args, credential) {
  const run = spawnSync('docker', args, {
    env: { ...process.env, BLOODBANK_TOKEN: credential },
    encoding: 'utf8', timeout: 30000
  })
  assert.ifError(run.error)
  assert.equal(run.status, 0, `docker ${args[0]} failed`)
  return run
}

export function containers(t, checkPrivacy, waitForReady) {
  const volumes = []
  const running = new Set()
  t.after(() => {
    const errors = []
    for (const id of running) {
      try { stop(id) } catch (error) { errors.push(error) }
    }
    if (volumes.length) docker(['volume', 'rm', ...volumes])
    if (errors.length) throw new AggregateError(errors, 'Docker cleanup failed')
  })

  function volume() {
    const name = docker(['volume', 'create']).stdout.trim()
    volumes.push(name)
    return name
  }

  function launch(host, { dir, credential, readOnly, rootVolume }) {
    const args = ['run', '-d', '-p', '127.0.0.1::8181', '-e', 'PORT=8181',
      '-e', 'BLOODBANK_HOST=' + host, '-e', 'BLOODBANK_TOKEN']
    // Model Railway's root-owned mount without copying permissions from the image.
    if (rootVolume) args.push('--user', '0', '-v', dir + ':/data:nocopy')
    else if (dir) args.push('-v', dir + ':/data' + (readOnly ? ':ro' : ''))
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
    await waitForReady(port)
    if (options.rootVolume) {
      const status = docker(['exec', id, 'cat', '/proc/1/status']).stdout
      assert.match(status, /^Uid:\s+(?:10001\s+){3}10001$/m)
      assert.match(status, /^Gid:\s+(?:10001\s+){3}10001$/m)
    }
    return { dir: options.dir, port, stop: () => stop(id) }
  }

  return { volume, rejectsStartup, start }
}
