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
  for (const group of ['出图:', '管理:', '本地工具:', '账号:']) assert.match(result.stdout, new RegExp(group))
  assert.doesNotMatch(result.stdout, /slideshow/)
  assert.doesNotMatch(result.stdout, /MiniMax H3-Context-IR|BiRefNet\/ISNet/)
})

test('unknown command points to help and suggests the closest command', () => {
  const result = run('balnce')
  assert.equal(result.status, 1)
  assert.match(result.stderr, /museav --help/)
  assert.match(result.stderr, /balance/)
})
