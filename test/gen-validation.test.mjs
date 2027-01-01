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

test('each local image and video reference option reports a Chinese missing-file error', async () => {
  const client = { uploadRef: async () => { throw Object.assign(new Error('ENOENT'), { code: 'ENOENT' }) } }
  const cases = [
    [{ ref: ['/missing/ref.png'] }, /找不到垫图/],
    [{ video: true, image: '/missing/first.png' }, /找不到垫图/],
    [{ video: true, lastFrame: '/missing/last.png' }, /找不到参考素材/],
    [{ video: true, referenceImage: ['/missing/ref.png'] }, /找不到参考素材/],
    [{ video: true, referenceVideo: ['/missing/ref.mp4'] }, /找不到参考素材/],
    [{ video: true, referenceAudio: ['/missing/ref.wav'] }, /找不到参考素材/],
  ]
  for (const [options, message] of cases) {
    await assert.rejects(gen(client, { prompt: 'a cup', ...options }), message)
  }
})

test('unknown models fail with a readable list hint', async () => {
  const client = { models: async () => [{ value: 'gpt-image-2' }] }
  await assert.rejects(gen(client, { prompt: 'a cup', model: 'nope' }), /模型 nope 不在当前可用列表里；运行 museav models/)
})

test('unsupported ratio is rejected before requesting a model list', async () => {
  const client = { models: async () => { throw new Error('models should not be requested') } }
  await assert.rejects(gen(client, { prompt: 'a cup', ratio: '7:5' }), /比例 7:5 不支持/)
})
