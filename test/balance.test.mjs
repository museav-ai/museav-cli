import test from 'node:test'
import assert from 'node:assert/strict'
import { StudioClient } from '../dist/client.js'
import { balance, creditLogs } from '../dist/commands/balance.js'

const client = new StudioClient({ baseUrl: 'https://mock.invalid', token: 'test' })
for (const [credits, unmetered, label] of [[2200, false, '2200'], [0, false, '0'], [0, true, '不扣积分'], [null, false, '暂无数据']]) {
  test('balance 人类输出显示 ' + label + '，JSON 模式保留完整响应', async t => {
    const reply = { credits, unmetered, identity: 'account', checked_at: '2026-12-22T00:00:00Z' }
    let info = '', human = '', json = ''
    t.mock.method(process.stderr, 'write', v => { info += v; return true })
    t.mock.method(process.stdout, 'write', v => { human += v; return true })
    t.mock.method(globalThis, 'fetch', async url => {
      assert.equal(url, 'https://mock.invalid/api/balance')
      return Response.json(reply)
    })
    await balance(client, { json: false })
    assert.equal(info, '')
    assert.match(human, new RegExp('可用积分: ' + label))
    assert.doesNotMatch(human, /¥|加价率/)
    await balance(client, { json: true })
    json = human.split('\n').at(-2)
    assert.deepEqual(JSON.parse(json), reply)
  })
}

test('credit-logs 默认分页、长 ID 与登录身份', async t => {
  const urls = [], output = []
  t.mock.method(console, 'log', v => output.push(JSON.parse(v)))
  t.mock.method(globalThis, 'fetch', async (url, init) => {
    assert.equal(init.headers.Authorization, 'Bearer test')
    urls.push(url)
    return Response.json([{ id: 5, delta: -3, balance: 10 }])
  })
  await client.creditLogs()
  await creditLogs(client, { limit: '100', before: '9007199254740993' })
  assert.deepEqual(urls, ['https://mock.invalid/api/credit-logs?limit=30', 'https://mock.invalid/api/credit-logs?limit=100&before=9007199254740993'])
  assert.deepEqual(output, [[{ id: 5, delta: -3, balance: 10 }]])
})

test('无效参数不请求服务', async t => {
  t.mock.method(globalThis, 'fetch', () => assert.fail('unexpected request'))
  for (const limit of ['0', '101', '-1', '2.5', '1e2', '1abc']) await assert.rejects(creditLogs(client, { limit }), /--limit/)
  for (const before of ['', '-1', '9223372036854775808', '1&limit=5']) await assert.rejects(client.creditLogs({ before }), /--before/)
})

test('登录失效与意外响应都要报错', async t => {
  const fetch = t.mock.method(globalThis, 'fetch', async () => Response.json({ error: 'unauthorized' }, { status: 401 }))
  await assert.rejects(client.creditLogs(), /unauthorized/)
  fetch.mock.mockImplementation(async () => Response.json({}))
  await assert.rejects(client.creditLogs(), /格式错误/)
})
