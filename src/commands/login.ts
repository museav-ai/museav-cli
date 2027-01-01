/**
 * museav login —— 设备授权登录（RFC 8628）
 *
 * 流程：CLI 调 /cli-auth/start 拿验证码 → 用户浏览器打开审批页授权
 *      → CLI 轮询 /cli-auth/poll 拿 JWT → 存到 ~/.museav.json
 *
 * 之后所有命令用 Bearer JWT 调 API，权限/额度与网页端一致。
 */
import { saveConfig, DEFAULT_BASE_URL } from '../config.js'
import { StudioClient } from '../client.js'
import { printWelcome } from './welcome.js'

export async function login(opts: { baseUrl?: string }): Promise<void> {
  const baseUrl = (opts.baseUrl || DEFAULT_BASE_URL).replace(/\/+$/, '')

  // 1. 发起设备授权
  process.stderr.write('正在发起授权...\n')
  const startResp = await fetch(`${baseUrl}/api/cli-auth/start`, { method: 'POST' })
  if (!startResp.ok) {
    throw new Error(`发起授权失败: HTTP ${startResp.status}`)
  }
  const start = await startResp.json() as {
    device_code: string
    user_code: string
    verification_uri: string
    expires_in: number
    interval: number
  }

  // 2. 展示验证码和链接，等用户去浏览器授权
  process.stderr.write('\n')
  const loginLines = [
    '设备授权登录',
    `验证码：${start.user_code}`,
    '浏览器打开下面的链接；验证码已带在链接里：',
    start.verification_uri,
  ]
  const width = Math.max(...loginLines.map(displayWidth))
  process.stderr.write(`┌${'─'.repeat(width + 2)}┐\n`)
  for (const line of loginLines) process.stderr.write(`│ ${line}${' '.repeat(width - displayWidth(line))} │\n`)
  process.stderr.write(`└${'─'.repeat(width + 2)}┘\n`)
  process.stderr.write('\n等待授权完成（Ctrl+C 可取消）…\n')

  // 3. 轮询直到拿到 token
  const interval = (start.interval || 3) * 1000
  const maxAttempts = Math.floor((start.expires_in || 600) * 1000 / interval)

  for (let i = 0; i < maxAttempts; i++) {
    await sleep(interval)
    const pollResp = await fetch(`${baseUrl}/api/cli-auth/poll`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ device_code: start.device_code }),
    })
    if (!pollResp.ok) continue
    const poll = await pollResp.json() as { status: string; token?: string; error?: string }

    if (poll.status === 'approved' && poll.token) {
      process.stderr.write('\r\u001b[2K')
      saveConfig({ baseUrl, token: poll.token })
      process.stderr.write('\n✅ 登录成功！token 已保存到 ~/.museav.json\n')
      await printWelcome(baseUrl, { token: poll.token })
      return
    }
    if (poll.status === 'expired') {
      process.stderr.write('\r\u001b[2K')
      throw new Error('授权已过期，请重新运行 museav login')
    }
    // 服务端目前只有 pending → approved 或过期两条路，没有"拒绝"这个动作
    // （浏览器审批页没有拒绝按钮，不批准就是不动，最终走 expired）。
    // 这里仍保留未知状态的兜底，万一以后服务端加了新状态，报错文案不会文不对题。
    if (poll.status !== 'pending') {
      throw new Error(`授权失败: ${poll.error || poll.status || '未知错误'}`)
    }
    // pending：继续等
    process.stderr.write(`\r等待授权完成… 已等 ${Math.round((i + 1) * interval / 1000)} 秒`)
  }
  process.stderr.write('\r\u001b[2K')
  throw new Error('等待授权超时，请重新运行 museav login')
}

function displayWidth(value: string): number {
  return [...value].reduce((width, char) => width + (char.charCodeAt(0) > 255 ? 2 : 1), 0)
}

function sleep(ms: number): Promise<void> {
  return new Promise((r) => setTimeout(r, ms))
}
