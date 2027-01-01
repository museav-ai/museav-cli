/** museav whoami —— 查当前身份 + 关联信息。
 *
 * apiKey 模式下也支持（2026-08-17 修复）：服务端 /api/me 对两种 apiKey 都返回真实数据——
 *   - 平台账户 apiKey（STUDIO_API_KEY 指向 accounts.sk-*） → 走个人身份，含 credits / gen 统计
 *   - 租户 apiKey（指向 api_tenants.tenant_key）              → 走业务身份，只下发 tenant 信息
 * 个人 login（museav login）走完整 me，输出不变。
 */
import type { StudioClient } from '../client.js'
import { useJsonOutput, writeJson } from './output.js'

/** /api/me 实际返回的形状：可能是账户身份也可能是租户身份（apiKey 模式） */
type MeResponse =
  | {
      identity?: 'account'
      id: string
      email: string
      nickname?: string | null
      bio?: string | null
      role: string
      credits?: number | null
      gen_quota?: number | null
      gen_total?: number
      gen_done?: number
      brand?: { name: string } | null
    }
  | {
      identity: 'tenant'
      tenant: { id: string; name: string; nickname?: string | null; logo?: string | null }
    }

export async function whoami(client: StudioClient, opts: { json?: boolean } = {}): Promise<void> {
  const me = (await client.me()) as MeResponse
  if (useJsonOutput(opts.json)) return writeJson(me)

  if (me.identity === 'tenant') {
    const t = me.tenant
    process.stdout.write(`当前连接：${t.nickname || t.name}\n`)
  } else {
    process.stdout.write(`当前账号：${me.nickname || me.email}\n`)
    if (me.brand) process.stdout.write(`所属系统：${me.brand.name}\n`)
    if (me.gen_total != null) process.stdout.write(`出图：${me.gen_done ?? 0} / ${me.gen_total} 张完成\n`)
    if (me.credits != null) process.stdout.write(`可用积分：${me.credits}\n`)
  }
}
