import { spawn } from 'node:child_process'
import { DEFAULT_BASE_URL, saveConfig } from '../config.js'

interface StartReply { device_code: string; user_code: string; verification_uri: string; expires_in: number; interval: number; error?: string }
interface PollReply { status: string; api_key?: string; agent_name?: string; account_email?: string; error?: string }

/** 本机有桌面就直接打开授权页；服务器上没有桌面，靠终端里的链接 */
function openBrowser(url: string): void {
  const command = process.platform === 'darwin' ? 'open' : process.env.DISPLAY || process.env.WAYLAND_DISPLAY ? 'xdg-open' : null
  if (!command) return
  const child = spawn(command, [url], { stdio: 'ignore', detached: true })
  child.on('error', () => process.stderr.write('没能自动打开浏览器，请手动打开上面的链接\n'))
  child.unref()
}

/** museav login --agent <名字>：打开授权页，主人点一次同意，这个 Agent 就拿到自己的 API Key */
export async function loginAsAgent(opts: {
  agent: string
  baseUrl?: string
  printKey?: boolean
  open?: (url: string) => void
}): Promise<void> {
  const baseUrl = (opts.baseUrl || DEFAULT_BASE_URL).replace(/\/+$/, '')
  const post = (path: string, body: unknown) => fetch(`${baseUrl}/api/app-auth/${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })

  const started = await post('start', { agent_name: opts.agent })
  const start = await started.json().catch(() => ({})) as StartReply
  if (!started.ok) throw new Error(start.error || `发起申请失败: HTTP ${started.status}`)

  process.stderr.write(`「${opts.agent}」申请一把 API Key，请打开链接登录并同意：\n${start.verification_uri}\n请求码: ${start.user_code}\n`)
  ;(opts.open || openBrowser)(start.verification_uri)

  const deadline = Date.now() + start.expires_in * 1000
  while (Date.now() < deadline) {
    await new Promise((resolve) => setTimeout(resolve, start.interval * 1000))
    const polled = await post('poll', { device_code: start.device_code }).catch(() => null)
    if (!polled?.ok) continue
    const reply = await polled.json() as PollReply
    if (reply.status === 'pending') continue
    if (reply.status !== 'approved' || !reply.api_key) break
    if (opts.printKey) {
      process.stdout.write(`${reply.api_key}\n`)
      process.stderr.write(`已同意，Key 属于 ${reply.account_email}，没有写进配置文件\n`)
      return
    }
    saveConfig({ baseUrl, apiKey: reply.api_key, token: '' })
    process.stderr.write(`已同意，「${reply.agent_name}」的 Key 已存到 ~/.museav.json，用量记在 ${reply.account_email} 名下\n`)
    return
  }
  throw new Error('申请已过期，请重新运行 museav login --agent ' + opts.agent)
}
