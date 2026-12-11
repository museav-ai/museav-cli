// museav login --email：邮箱验证码登录，给没浏览器或由 Agent 代办登录的场景；token 与设备授权同一种 JWT。
import { createInterface } from 'node:readline/promises'
import { saveConfig, DEFAULT_BASE_URL } from '../config.js'
import { printWelcome } from './welcome.js'

export interface EmailLoginOptions {
  baseUrl?: string
  email: string
  code?: string
  /** 测试注入：读验证码；默认 TTY 下从终端读，非 TTY 返回 null */
  readCode?: () => Promise<string | null>
  /** 测试注入：登录成功后的欢迎语 */
  welcome?: (baseUrl: string, token: string) => Promise<void>
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const CODE_RE = /^\d{4,8}$/

async function postJson(url: string, body: unknown): Promise<{ status: number; data: any }> {
  const resp = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
  let data: any = null
  try { data = await resp.json() } catch { /* 非 JSON 响应按空处理 */ }
  return { status: resp.status, data }
}

async function readCodeFromTty(): Promise<string | null> {
  if (!process.stdin.isTTY) return null
  const rl = createInterface({ input: process.stdin, output: process.stderr })
  try {
    return (await rl.question('请输入邮箱里收到的验证码：')).trim()
  } finally {
    rl.close()
  }
}

export async function loginWithEmail(opts: EmailLoginOptions): Promise<'sent' | 'logged-in'> {
  const baseUrl = (opts.baseUrl || DEFAULT_BASE_URL).replace(/\/+$/, '')
  const email = String(opts.email || '').trim().toLowerCase()
  if (!EMAIL_RE.test(email)) throw new Error(`邮箱格式不对：${opts.email}`)

  let code = opts.code?.trim()
  if (!code) {
    const sent = await postJson(`${baseUrl}/api/send-code`, { email, purpose: 'login' })
    if (sent.status >= 400 || sent.data?.ok === false) {
      throw new Error(`验证码没发出去：${sent.data?.error || `HTTP ${sent.status}`}`)
    }
    // 服务端对没注册的邮箱也回 ok（防账户枚举），所以这里只能说「已发送」，不能说「账户存在」
    process.stderr.write(`验证码已发到 ${email}（30 分钟内有效）。没收到请确认这个邮箱是 MUSE AV 账户的主邮箱或辅助邮箱。\n`)
    code = (await (opts.readCode ?? readCodeFromTty)()) ?? undefined
    if (!code) {
      process.stderr.write(`收到后运行：museav login --email ${email} --code <验证码>\n`)
      return 'sent'
    }
  }
  if (!CODE_RE.test(code)) throw new Error('验证码应为 4–8 位数字')

  const auth = await postJson(`${baseUrl}/api/auth`, { mode: 'login', email, code })
  if (auth.status >= 400 || !auth.data?.token) {
    throw new Error(`登录失败：${auth.data?.error || `HTTP ${auth.status}`}`)
  }
  const token: string = auth.data.token
  saveConfig({ baseUrl, token })
  process.stderr.write(`\n✅ 登录成功（${auth.data.account?.email || email}）！token 已保存到 ~/.museav.json\n`)
  await (opts.welcome ?? ((b, t) => printWelcome(b, { token: t })))(baseUrl, token)
  return 'logged-in'
}
