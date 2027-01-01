import test from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'

const run = (...args) => spawnSync(process.execPath, ['dist/index.js', ...args], {
  encoding: 'utf8',
  env: { ...process.env, MUSEAV_MCP_CHILD: '1', MUSEAV_NO_WELCOME: '1' },
})

test('root help groups commands and hides retired slideshow commands', () => {
  const result = run('--help')
  assert.equal(result.status, 0)
  for (const group of ['出图和生成:', '管理:', '本地工具:', '账号:']) assert.match(result.stdout, new RegExp(group))
  assert.doesNotMatch(result.stdout, /slideshow/)
  assert.match(result.stdout, /speak\s+把文字合成为语音文件/)
  assert.match(result.stdout, /本地工具:/)
  assert.match(result.stdout, /enhance\s+把简短想法补成结构化视频提示词/)
  assert.doesNotMatch(result.stdout, /MiniMax H3-Context-IR|BiRefNet\/ISNet/)
  assert.doesNotMatch(result.stdout, /Real-ESRGAN|Vulkan GPU|SCULPT prompt|LaMa 掩码/)
})

test('every visible registered command appears in a help group', () => {
  const result = spawnSync(process.execPath, ['dist/index.js'], {
    encoding: 'utf8', env: { ...process.env, MUSEAV_TEST_HELP_COVERAGE: '1', MUSEAV_NO_WELCOME: '1' },
  })
  assert.equal(result.status, 0)
  const { registered, grouped } = JSON.parse(result.stdout)
  assert.deepEqual(registered.filter((name) => !grouped.includes(name)), [])
})

test('unknown command points to help and suggests the closest command', () => {
  const result = run('balnce')
  assert.equal(result.status, 1)
  assert.match(result.stderr, /museav --help/)
  assert.match(result.stderr, /balance/)
})

test('unknown commands only suggest a close match', () => {
  const result = run('foo')
  assert.equal(result.status, 1)
  assert.match(result.stderr, /未知命令「foo」/)
  assert.doesNotMatch(result.stderr, /你是不是想用/)
})
