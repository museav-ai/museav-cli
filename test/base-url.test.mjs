import { test } from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const moduleUrl = new URL('../dist/config.js', import.meta.url).href

function resolve(baseUrl) {
  const home = mkdtempSync(join(tmpdir(), 'museav-base-'))
  try {
    writeFileSync(join(home, '.museav.json'), JSON.stringify({ baseUrl, token: 'a.b.c' }))
    const env = { PATH: process.env.PATH, HOME: home, USERPROFILE: home }
    return execFileSync(process.execPath, ['--input-type=module', '-e',
      `const { loadConfig } = await import(${JSON.stringify(moduleUrl)}); process.stdout.write(loadConfig().baseUrl)`],
    { env, encoding: 'utf8' })
  } finally { rmSync(home, { recursive: true, force: true }) }
}

test('配置里的旧默认地址自动换成新地址', () => {
  assert.equal(resolve('https://manager.museav.top'), 'https://api.museav.top')
  assert.equal(resolve('https://manager.museav.top/'), 'https://api.museav.top')
})

test('用户自己填的地址原样保留', () => {
  assert.equal(resolve('http://localhost:8788'), 'http://localhost:8788')
})
