import test from 'node:test'
import assert from 'node:assert/strict'
import { StudioClient } from '../dist/client.js'
import { article } from '../dist/commands/article.js'
import { gen } from '../dist/commands/gen.js'

const client = new StudioClient({ baseUrl: 'https://mock.invalid', apiKey: 'test' })
const rows = [{ id: 'id1', slug: 'intro', template_type: 'article' }]
const result = { title: '标题', body: '正文', hashtags: '#测试', raw: '## 标题\n标题\n## 正文\n正文\n## 话题\n#测试' }

for (const [template, options, input] of [
  ['id1', { fields: '{"name":"测试"}' }, { name: '测试' }],
  ['intro', { input: '介绍' }, '介绍'],
]) {
  test('文字模板 ' + template + ' 转成短名提交', async t => {
    let output = ''
    t.mock.method(process.stdout, 'write', chunk => { output += chunk; return true })
    t.mock.method(globalThis, 'fetch', async (url, init) => {
      if (url === 'https://mock.invalid/api/templates?type=article') return Response.json(rows)
      assert.equal(url, 'https://mock.invalid/api/article')
      assert.equal(init.method, 'POST')
      assert.deepEqual(JSON.parse(init.body), { template_slug: 'intro', input })
      return Response.json(result)
    })
    await article(client, { template, ...options })
    assert.deepEqual(JSON.parse(output), result)
  })
}
test('拒绝无效文案输入，不调用中台', async () => {
  for (const opts of [{}, { input: ' ' }, { fields: '[]' }, { fields: '?' }, { fields: '{}', input: 'x' }]) {
    await assert.rejects(article({}, { template: 'id1', ...opts }), /--input|--fields/)
  }
})
for (const template of ['id1', 'intro']) {
  test('误用文字模板 ' + template + ' 在上传和出图前提示文案接口', async () => {
    const client = {
      templates: async type => { assert.equal(type, 'article'); return rows },
      uploadRef: () => assert.fail('不应上传'),
      generateAndWait: () => assert.fail('不应出图'),
    }
    await assert.rejects(gen(client, { template, fields: '{}', ref: ['sample.png'] }),
      /本地拦截.*400.*museav article.*\/api\/article/)
  })
}
