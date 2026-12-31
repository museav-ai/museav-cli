import { test, before } from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const KEY = 'sk-agent_' + 'a'.repeat(32)
let loginAsAgent, config
before(async () => {
  process.env.HOME = mkdtempSync(join(tmpdir(), 'museav-agent-'))
  config = join(process.env.HOME, '.museav.json')
  ;({ loginAsAgent } = await import('../dist/commands/login-agent.js'))
})

async function run(t, polls, opts = {}) {
  const calls = []
  const out = { stdout: '', stderr: '', opened: [] }
  t.mock.method(globalThis, 'fetch', async (url, init) => {
    calls.push({ path: new URL(url).pathname, body: JSON.parse(init.body) })
    if (String(url).endsWith('/start')) return Response.json({ device_code: 'd', user_code: 'ABCD-EFGH', verification_uri: 'https://w/authorize?code=ABCD-EFGH', expires_in: 5, interval: 0 })
    return Response.json(polls.shift())
  })
  for (const name of ['stdout', 'stderr']) {
    const write = process[name].write.bind(process[name])
    t.mock.method(process[name], 'write', (...args) => { out[name] += args[0]; return write(...args) })
  }
  try {
    await loginAsAgent({ agent: 'vex', baseUrl: 'https://m.example/', open: (u) => out.opened.push(u), ...opts })
  } finally { t.mock.restoreAll() }
  return { calls, ...out }
}

const approved = { status: 'approved', api_key: KEY, agent_name: 'vex', account_email: 'me@x' }

test('同意后 Key 存进配置并换掉旧登录态，终端里不出现 Key', async (t) => {
  writeFileSync(config, JSON.stringify({ token: 'old-jwt', minimaxApiKey: 'keep' }))
  const r = await run(t, [{ status: 'pending' }, approved])
  assert.deepEqual(r.calls[0], { path: '/api/app-auth/start', body: { agent_name: 'vex' } })
  assert.deepEqual(r.opened, ['https://w/authorize?code=ABCD-EFGH'])
  const saved = JSON.parse(readFileSync(config, 'utf8'))
  assert.equal(saved.apiKey, KEY)
  assert.equal(saved.token, '')
  assert.equal(saved.minimaxApiKey, 'keep')
  assert.ok(!(r.stdout + r.stderr).includes(KEY))
})

test('--print-key 只把 Key 写到 stdout，不动配置文件', async (t) => {
  rmSync(config, { force: true })
  const r = await run(t, [approved], { printKey: true })
  assert.ok(r.stdout.includes(KEY + '\n'))
  assert.ok(!r.stderr.includes(KEY))
  assert.equal(existsSync(config), false)
})

test('过期时报错，不写配置', async (t) => {
  await assert.rejects(run(t, [{ status: 'expired' }]), /已过期/)
  assert.equal(existsSync(config), false)
})
