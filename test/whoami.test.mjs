import test from 'node:test'
import assert from 'node:assert/strict'
import { whoami } from '../dist/commands/whoami.js'

test('whoami human mode shows account details without appending API JSON', async t => {
  let output = ''
  t.mock.method(process.stdout, 'write', value => { output += value; return true })
  await whoami({ me: async () => ({ id: 'a1', email: 'person@example.test', nickname: 'Ari', role: 'member', credits: 120, gen_total: 7, gen_done: 5 }) }, { json: false })
  assert.match(output, /当前账号：Ari/)
  assert.match(output, /出图：5 \/ 7 张完成/)
  assert.doesNotMatch(output, /person@example\.test|"credits"|tenant_id/)
})

test('whoami JSON mode preserves the complete response', async t => {
  let output = ''
  t.mock.method(process.stdout, 'write', value => { output += value; return true })
  const response = { identity: 'tenant', tenant: { id: 't1', name: 'Org', nickname: 'Org', logo: 'https://example.test/logo.png' } }
  await whoami({ me: async () => response }, { json: true })
  assert.deepEqual(JSON.parse(output), response)
})
