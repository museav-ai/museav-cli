import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, writeFile, rm } from 'node:fs/promises'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { createVideoTemplate, videoTemplates } from '../dist/commands/video-templates.js'

async function configFile(t, data) {
  const dir = await mkdtemp(join(tmpdir(), 'video-config-'))
  t.after(() => rm(dir, { recursive: true, force: true }))
  const file = join(dir, 'config.json')
  await writeFile(file, data)
  return file
}

test('完整保留多配置、导演引擎、技能、字段和扩展键', async t => {
  const configs = [
    { model: 'auto', structure: ['a'], hook: 'b', ratio: '3:4', is_default: true, extra: { x: 1 } },
    { skill_spec_md: '说明', fields: [{ key: 'name' }] },
  ]
  const config = await configFile(t, JSON.stringify(configs))
  let row
  const client = {
    async createVideoTemplate(data) { row = { ...data, id: 'v1' }; return row },
    async videoTemplates() { return [row] },
  }
  await createVideoTemplate(client, { name: '导演', config })
  assert.deepEqual(row.generation_configs, configs)
  let output = ''
  t.mock.method(process.stderr, 'write', s => { output += s; return true })
  await videoTemplates(client)
  assert.match(output, /3:4/)
})
test('短参数生成 ratio 和占位字段', async () => {
  let row
  await createVideoTemplate({ async createVideoTemplate(data) { row = data; return { id: 'v2' } } },
    { name: '短参数', prompt: '{name}', ratio: '9:16', duration: '8' })
  assert.deepEqual(row.generation_configs, [{
    prompt_template: '{name}', fields: [{ key: 'name', label: 'name' }],
    ratio: '9:16', duration: 8, model: 'auto', is_default: true,
  }])
})
test('不提交冲突参数、错误文件和空配置', async t => {
  for (const data of ['?', '{}', '[]', '[null]', '[[]]']) {
    const config = await configFile(t, data)
    await assert.rejects(createVideoTemplate({}, { name: 'test', config }), /--config/)
  }
  for (const opts of [{}, { config: 'x', prompt: 'x' }, { config: 'x', ratio: '3:4' }, { config: 'x', duration: '9' }]) {
    await assert.rejects(createVideoTemplate({}, { name: 'test', ...opts }), /--config/)
  }
})
