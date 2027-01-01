import test from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { createProgram, helpGroups, visibleCommandNames } from '../dist/program.js'

const packageVersion = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8')).version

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

test('version remains available through the command entry', () => {
  const result = run('--version')
  assert.equal(result.status, 0)
  assert.equal(result.stdout.trim(), packageVersion)
})

test('every visible registered command appears in a help group', () => {
  const registered = visibleCommandNames(createProgram())
  const grouped = helpGroups.flatMap(([, names]) => names)
  assert.deepEqual([...new Set(grouped)].sort(), [...registered].sort())
  assert.equal(grouped.length, new Set(grouped).size)
})

test('detailed command help keeps important usage limits', () => {
  const checks = [
    [['jobs', '--help'], [/个人登录只看自己的任务/, /最近 50 条/, /本机筛选/]],
    [['projects', '--help'], [/最多创建 5 个工作区/]],
    [['projects', 'create', '--help'], [/最多创建 5 个工作区/]],
    [['projects', 'assets', '--help'], [/不压缩/, /个人素材库/]],
    [['projects', 'assets', 'add', '--help'], [/图片、音频和视频/, /原样保存/, /个人素材库/]],
    [['products', '--help'], [/仅租户 API Key 可用/, /开通产品目录接口/]],
    [['assets', '--help'], [/仅租户 API Key 可用/, /开通素材库接口/]],
    [['image-to-template', '--help'], [/本地图片或图片 URL/, /原图会作为模板参考图/, /只返回草稿/]],
  ]

  for (const [args, patterns] of checks) {
    const result = run(...args)
    assert.equal(result.status, 0, `${args.join(' ')} should succeed`)
    for (const pattern of patterns) assert.match(result.stdout, pattern, `${args.join(' ')} should include ${pattern}`)
  }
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
