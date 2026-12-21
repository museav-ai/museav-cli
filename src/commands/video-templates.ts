/** museav video-templates —— 查可用视频模板（配合 gen --video --template） */
import { readFile } from 'node:fs/promises'
import type { StudioClient, CreateVideoTemplateInput } from '../client.js'

export async function videoTemplates(client: StudioClient, opts: { category?: string } = {}): Promise<void> {
  let list = await client.videoTemplates()
  if (opts.category) {
    const kw = opts.category.toLowerCase()
    list = list.filter((t) => (t.category || '').toLowerCase().includes(kw))
  }
  if (!list.length) {
    process.stderr.write(opts.category ? `没有匹配「${opts.category}」的视频模板\n` : '没有可用视频模板\n')
    return
  }

  const tag = (t: (typeof list)[number]) => (t.tenant_id ? '' : '[平台]')

  process.stderr.write(`可用视频模板（${list.length} 个）:\n`)
  for (const t of list) {
    const cfg = t.generation_configs?.find((c) => c.is_default) || t.generation_configs?.[0]
    const modelHint = cfg?.model ? `模型:${cfg.model || '模板默认'}` : ''
    const ratioHint = cfg?.ratio || cfg?.aspect_ratio || t.ratio || ''
    // fields 新契约在 config 顶层，老数据在 params_json 里——两种都兜，否则自己建的模板自己列不出来
    const fields = cfg?.fields || cfg?.params_json?.fields || []
    const fieldHint = fields.length ? `字段:${fields.map((f) => f.key).join(',')}` : ''
    const sampleHint = t.sample_video_url ? '有参考视频' : ''
    process.stderr.write(
      `  ${t.id.padEnd(38)} ${(t.zh_name || '').padEnd(20)} ${(t.category || '').padEnd(10)} ${ratioHint.padEnd(6)} ${modelHint.padEnd(30)} ${fieldHint.padEnd(24)} ${sampleHint.padEnd(10)} ${tag(t)}\n`,
    )
    if (t.sample_video_url) {
      process.stderr.write(`      参考视频: ${t.sample_video_url}\n`)
    }
  }
  process.stderr.write(`\n出视频: museav gen --video --template <模板id> [--fields '{"key":"值"}']\n`)
  // stdout 只出 id 和参考视频 URL（tab 分隔），便于脚本与 agent 解析
  console.log(list.map((t) => t.sample_video_url ? `${t.id}\t${t.sample_video_url}` : t.id).join('\n'))
}

interface CreateVideoTemplateOpts {
  name: string
  /** 对外调用标识，全局唯一。不给就自动生成一个（vt- 前缀） */
  slug?: string
  prompt?: string
  config?: string
  category?: string
  description?: string
  duration?: string
  ratio?: string
  sampleVideo?: string
  sampleCover?: string
}

type Config = CreateVideoTemplateInput['generation_configs'][number]

async function readConfigs(opts: CreateVideoTemplateOpts): Promise<Config[]> {
  if (opts.config !== undefined) {
    if ([opts.prompt, opts.duration, opts.ratio].some(value => value !== undefined)) {
      throw new Error('--config 不能与 --prompt、--duration、--ratio 同用')
    }
    const text = await readFile(opts.config, 'utf8')
    let data: unknown
    try {
      data = JSON.parse(text)
    } catch {
      throw new Error('--config 文件不是合法 JSON')
    }
    if (!Array.isArray(data) || !data.length ||
        data.some(item => !item || typeof item !== 'object' || Array.isArray(item))) {
      throw new Error('--config 需要非空的 generation_configs 对象数组')
    }
    return data
  }
  if (!opts.prompt?.trim()) throw new Error('请提供 --prompt 或 --config')
  // 占位符必须声明 fields（中台 validateConfig 硬校验：prompt 里有 {key} 但没 fields 会被拒）
  const keys = Array.from(new Set(Array.from(opts.prompt.matchAll(/\{(\w+)\}/g), (m) => m[1])))
  const fields = keys.map((key) => ({ key, label: key }))

  const cfg: Record<string, unknown> = {
    // 恒为 auto：档次由中台按 ratio/duration 挑（用哪个模型是中台的事）。
    // 锁死具体档次得自己保证参数配得上它，而 CLI 已不再提供 --model。
    model: 'auto',
    prompt_template: opts.prompt,
    is_default: true,
  }
  if (fields.length) cfg.fields = fields
  if (opts.duration) {
    const d = Number(opts.duration)
    if (!Number.isFinite(d) || d < 4 || d > 30) throw new Error('--duration 必须是 4-30 之间的数字（秒；Seedance 2.0 系上限 15，2.5 到 30，具体由中台按模型校验）')
    cfg.duration = d
  }
  if (opts.ratio) cfg.ratio = opts.ratio

  return [cfg]
}

/** museav video-templates create —— 新建视频模板。
 *  视频模板字段跟图片不同：模型/时长/比例在 generation_configs 每项里（服务端契约）。
 *  归属跟图片模板一样由服务端根据鉴权身份自动决定。 */
export async function createVideoTemplate(client: StudioClient, opts: CreateVideoTemplateOpts): Promise<void> {
  if (!opts.name?.trim()) throw new Error('--name 必填')
  const configs = await readConfigs(opts)

  // slug 是视频模板的硬必填（服务端 required=['zh_name','slug']），漏了必 400。
  // 中文名大多是中文没法直接转 slug，不给 --slug 就生成一个 vt- 短标识，撞了让服务端报出来再换。
  const slug = (opts.slug || `vt-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`).trim()
  if (!/^[\w-]+$/.test(slug)) throw new Error('--slug 只能包含字母、数字、下划线和连字符')

  const row = await client.createVideoTemplate({
    zh_name: opts.name,
    slug,
    category: opts.category,
    description: opts.description,
    sample_video_url: opts.sampleVideo || null,
    sample_cover_image: opts.sampleCover || null,
    generation_configs: configs,
  })

  process.stderr.write(`✅ 视频模板已建：${row.id}\n`)
  process.stderr.write(`slug: ${slug}\n`)
  process.stderr.write(`归属：${row.tenant_id ? '当前租户（其他租户看不到）' : '平台共享（所有租户可见）'}\n`)
  const cfg = configs.find(c => c.is_default) || configs[0]
  process.stderr.write(`模型: ${cfg.model || '模板默认'} 时长: ${cfg.duration || '模板默认'} 比例: ${cfg.ratio || cfg.aspect_ratio || '模板默认'}\n`)
  if (Array.isArray(cfg.fields) && cfg.fields.length) process.stderr.write(`占位符字段: ${cfg.fields.map((f) => f?.key).join(', ')}\n`)
  process.stderr.write(`\n出视频: museav gen --video --template ${row.id}\n`)
  // stdout 只出新建的模板 id，便于脚本链式使用
  console.log(row.id)
}
