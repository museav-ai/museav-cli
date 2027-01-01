import test from 'node:test'
import assert from 'node:assert/strict'
import { gen } from '../dist/commands/gen.js'

test('model auto bypasses the available model list', async () => {
  const client = {
    models: async () => { throw new Error('models should not be requested for auto') },
    generateAndWait: async () => { throw new Error('generation reached') },
  }
  await assert.rejects(gen(client, { prompt: 'a cup', model: 'auto' }), /generation reached/)
})

test('missing video reference files get a readable error', async () => {
  const client = {
    uploadRef: async () => { throw Object.assign(new Error('ENOENT'), { code: 'ENOENT' }) },
  }
  await assert.rejects(
    gen(client, { video: true, prompt: 'a cup', referenceImage: ['/no/file.png'] }),
    /找不到参考素材 \/no\/file\.png，检查路径/,
  )
})

test('unsupported ratio is rejected before requesting a model list', async () => {
  const client = { models: async () => { throw new Error('models should not be requested') } }
  await assert.rejects(gen(client, { prompt: 'a cup', ratio: '7:5' }), /比例 7:5 不支持/)
})
