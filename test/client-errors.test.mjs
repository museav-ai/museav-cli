import test from 'node:test'
import assert from 'node:assert/strict'
import { StudioClient } from '../dist/client.js'

const withResponse = async (status, body, run) => {
  const previous = globalThis.fetch
  globalThis.fetch = async () => new Response(JSON.stringify(body), { status })
  try { await run() } finally { globalThis.fetch = previous }
}

test('invalid API keys get a readable error', async () => {
  const client = new StudioClient({ baseUrl: 'https://example.test', apiKey: 'invalid' })
  await withResponse(401, { error: 'invalid api key' }, async () => {
    await assert.rejects(client.balance(), /Key 无效或已停用，重新运行 museav login/)
  })
})

test('missing skills point to the available template list', async () => {
  const client = new StudioClient({ baseUrl: 'https://example.test', token: 'token' })
  await withResponse(404, { error: 'skill not found: missing' }, async () => {
    await assert.rejects(client.generate({ prompt: 'a cup', template_slug: 'missing' }), /museav skills 看全部模板/)
  })
})
