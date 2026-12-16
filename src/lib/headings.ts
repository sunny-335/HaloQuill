/**
 * 给标题补上 id。Halo 的目录（TOC）依赖标题 id 生成锚点，
 * 缺少 id 时前台目录点不动，必须回到 Halo 编辑器新建标题才会补上。
 * 使用与 Halo 默认编辑器一致的 encodeURIComponent(标题文字) 编码，重复标题追加序号。
 */
export function withHeadingIds(html: string): string {
  const used = new Map<string, number>()
  // 代码块/行内代码里的 <h1> 只是示例文本，不能当成真标题补 id；
  // 先用同一趟正则整段吃掉受保护元素，再处理真正的标题。
  return html.replace(
    /<(pre|code|script|style)\b[\s\S]*?<\/\1>|<(h[1-6])([^>]*)>([\s\S]*?)<\/\2>/gi,
    (match, protectedTag: string | undefined, tag: string | undefined, attrs = '', inner = '') => {
      if (protectedTag || !tag) return match
      if (/\sid\s*=/i.test(attrs)) return match
      const text = inner.replace(/<[^>]*>/g, '').replace(/&nbsp;/g, ' ').trim()
      if (!text) return match
      const base = encodeURIComponent(text)
      const count = used.get(base) ?? 0
      used.set(base, count + 1)
      const id = count ? `${base}-${count}` : base
      return `<${tag} id="${id}"${attrs}>${inner}</${tag}>`
    },
  )
}
