import type { StudioClient } from '../client.js'

interface ArticleOptions {
  template: string
  fields?: string
  input?: string
}

export async function article(client: StudioClient, opts: ArticleOptions): Promise<void> {
  if ((opts.fields === undefined) === (opts.input === undefined)) {
    throw new Error('--fields 和 --input 必须且只能提供一个')
  }
  let input: unknown = opts.input?.trim()
  if (opts.fields !== undefined) {
    try {
      input = JSON.parse(opts.fields)
    } catch {
      throw new Error('--fields 需要合法 JSON 对象')
    }
    if (!input || typeof input !== 'object' || Array.isArray(input)) {
      throw new Error('--fields 需要 JSON 对象')
    }
  }
  if (!input || (typeof input !== 'string' && typeof input !== 'object')) throw new Error('--input 不能为空')
  const rows = await client.templates('article')
  const row = rows.find(t => t.id === opts.template) ?? rows.find(t => t.slug === opts.template)
  if (!row?.slug) throw new Error('找不到可调用的文字模板，请用 museav templates --type article 核对')
  const result = await client.article(row.slug, input)
  process.stdout.write(JSON.stringify(result) + '\n')
}
