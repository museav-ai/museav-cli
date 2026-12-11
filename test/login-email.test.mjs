// 邮箱验证码登录：发码、换 token、落盘，全部 stub fetch，不打真网络。跑：npm run build && npm test
import { test, before } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

let loginWithEmail
before(async () => {
  process.env.HOME = mkdtempSync(join(tmpdir(), 'museav-login-'))
  ;({ loginWithEmail } = await import('../dist/commands/login-email.js'))
})

function stubFetch(routes) {
  const calls = []
  globalThis.fetch = async (url, init) => {
    const path = new URL(url).pathname
    const body = JSON.parse(init.body)
    calls.push({ path, body })
    const [status, data] = routes[path](body)
    return { status, json: async () => data }
  }
  return calls
}
const quiet = () => { const w = process.stderr.write; process.stderr.write = () => true; return () => { process.stderr.write = w } }
const noWelcome = async () => {}

test('不带 --code：发验证码后读到码就完成登录并保存 token', async () => {
  const calls = stubFetch({
    '/api/send-code': () => [200, { ok: true }],
    '/api/auth': (b) => [200, { ok: true, token: `jwt-${b.code}`, account: { email: b.email } }],
  })
  const restore = quiet()
  const r = await loginWithEmail({ baseUrl: 'https://m.example/', email: ' Me@Example.com ', readCode: async () => '123456', welcome: noWelcome })
  restore()
  assert.equal(r, 'logged-in')
  assert.deepEqual(calls.map((c) => c.path), ['/api/send-code', '/api/auth'])
  assert.deepEqual(calls[0].body, { email: 'me@example.com', purpose: 'login' })
  assert.deepEqual(calls[1].body, { mode: 'login', email: 'me@example.com', code: '123456' })
  const cfg = JSON.parse(readFileSync(join(process.env.HOME, '.museav.json'), 'utf8'))
  assert.equal(cfg.token, 'jwt-123456')
  assert.equal(cfg.baseUrl, 'https://m.example')
})

test('非终端且没给码：只发码，提示用 --code 续上', async () => {
  const calls = stubFetch({ '/api/send-code': () => [200, { ok: true }] })
  const restore = quiet()
  const r = await loginWithEmail({ baseUrl: 'https://m.example', email: 'me@example.com', readCode: async () => null })
  restore()
  assert.equal(r, 'sent')
  assert.equal(calls.length, 1)
})

test('带 --code：不再发码，直接换 token', async () => {
  const calls = stubFetch({ '/api/auth': () => [200, { token: 't' }] })
  const restore = quiet()
  await loginWithEmail({ baseUrl: 'https://m.example', email: 'me@example.com', code: '654321', welcome: noWelcome })
  restore()
  assert.deepEqual(calls.map((c) => c.path), ['/api/auth'])
})

test('验证码错误时把服务端原因报出来', async () => {
  stubFetch({ '/api/auth': () => [401, { error: '验证码错误或已过期' }] })
  await assert.rejects(
    loginWithEmail({ baseUrl: 'https://m.example', email: 'me@example.com', code: '000000' }),
    /登录失败：验证码错误或已过期/,
  )
})

test('发码失败、邮箱或验证码格式不对都在本地报错', async () => {
  stubFetch({ '/api/send-code': () => [503, { ok: false, error: '发信额度已用完' }] })
  await assert.rejects(loginWithEmail({ baseUrl: 'https://m.example', email: 'me@example.com' }), /验证码没发出去：发信额度已用完/)
  await assert.rejects(loginWithEmail({ email: 'not-an-email' }), /邮箱格式不对/)
  await assert.rejects(loginWithEmail({ email: 'me@example.com', code: 'abc' }), /4–8 位数字/)
})
