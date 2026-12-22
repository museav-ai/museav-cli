import type { StudioClient } from '../client.js'

export async function balance(client: StudioClient): Promise<void> {
  const r = await client.balance()
  const amount = r.unmetered ? '不扣积分' : (r.credits ?? '暂无数据')
  const time = r.checked_at ? '  校验时间: ' + r.checked_at : ''
  process.stderr.write('可用积分: ' + amount + time + '\n')
  console.log(JSON.stringify(r))
}

export async function creditLogs(client: StudioClient, opts: { limit: string; before?: string }): Promise<void> {
  if (!/^\d+$/.test(opts.limit)) throw new Error('--limit 须为 1 到 100 的整数')
  const rows = await client.creditLogs({ limit: Number(opts.limit), before: opts.before })
  console.log(JSON.stringify(rows))
}
