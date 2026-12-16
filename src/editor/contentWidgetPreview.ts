/**
 * 文章组件的「所见即所得」预览。
 *
 * 编辑器正文里保存的始终是插件要求的 <xhhao-com-*> 标签，
 * 这里只把这套标签 + 属性 + 内部 HTML 渲染成接近 Halo 前台的静态结构，
 * 供节点视图直接展示，作者不必插入后再去前台确认效果。
 */
import { contentWidgetText, findContentWidget } from './contentWidgetCatalog'
import { parseWidgetItems, type ContentWidgetItemData } from './contentWidgetItems'

const ICONS: Record<string, string> = {
  bulb: '<path d="M9 18h6"/><path d="M10 21h4"/><path d="M12 3a6 6 0 0 0-4 10.5c.5.5.8 1.2.9 1.8h6.2c.1-.6.4-1.3.9-1.8A6 6 0 0 0 12 3z"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5"/><path d="M12 8h.01"/>',
  help: '<circle cx="12" cy="12" r="9"/><path d="M9.5 9a2.6 2.6 0 1 1 4 2.2c-.9.6-1.5 1.2-1.5 2.3"/><path d="M12 17h.01"/>',
  alert: '<path d="M10.3 4.3 2.6 17a2 2 0 0 0 1.7 3h15.4a2 2 0 0 0 1.7-3L13.7 4.3a2 2 0 0 0-3.4 0z"/><path d="M12 9v4"/><path d="M12 17h.01"/>',
  x: '<circle cx="12" cy="12" r="9"/><path d="m9 9 6 6"/><path d="m15 9-6 6"/>',
  check: '<circle cx="12" cy="12" r="9"/><path d="m8 12 3 3 5-6"/>',
  quote: '<path d="M8 7h3v3.5c0 3-1.6 4.8-4 5.5"/><path d="M14 7h3v3.5c0 3-1.6 4.8-4 5.5"/>',
  bug: '<rect x="8" y="6" width="8" height="12" rx="4"/><path d="M8 11H4"/><path d="M20 11h-4"/><path d="M8 15H5"/><path d="M19 15h-3"/><path d="m8 7-2-2"/><path d="m16 7 2-2"/>',
  flask: '<path d="M9 3h6"/><path d="M10 3v5L4.6 18a2 2 0 0 0 1.7 3h11.4a2 2 0 0 0 1.7-3L14 8V3"/><path d="M7.5 15h9"/>',
  copy: '<rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15V6a2 2 0 0 1 2-2h9"/>',
  play: '<path d="M8 5.5v13l11-6.5z"/>',
  file: '<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5"/>',
  image: '<rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="9" cy="10" r="1.5"/><path d="m4 18 5-5 4 4 3-3 4 4"/>',
  book: '<path d="M12 6c-1.5-1.3-3.6-1.8-6-1.8v13c2.4 0 4.5.5 6 1.8 1.5-1.3 3.6-1.8 6-1.8v-13c-2.4 0-4.5.5-6 1.8z"/><path d="M12 6v13"/>',
  chevron: '<path d="m6 9 6 6 6-6"/>',
  external: '<path d="M14 5h5v5"/><path d="M19 5 11 13"/><path d="M19 14v5H5V5h5"/>',
  link: '<path d="M10 13a5 5 0 0 0 7 0l2-2a5 5 0 0 0-7-7l-1 1"/><path d="M14 11a5 5 0 0 0-7 0l-2 2a5 5 0 0 0 7 7l1-1"/>',
}

const BLOCKED_TAGS = new Set([
  'script', 'style', 'iframe', 'object', 'embed', 'link', 'meta', 'base',
  'form', 'input', 'textarea', 'select', 'option', 'button', 'template', 'noscript',
])

const URL_ATTRIBUTES = new Set(['href', 'src', 'poster', 'xlink:href', 'action'])

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

/** 只放过站内相对地址与明确安全的协议，避免预览里执行脚本。 */
function isSafeUrl(value: string): boolean {
  const url = value.trim().toLowerCase()
  if (!url) return false
  if (url.startsWith('#') || url.startsWith('/') || url.startsWith('./') || url.startsWith('../')) return true
  return /^(https?:|mailto:|tel:|data:image\/(png|jpe?g|gif|webp|svg\+xml);)/.test(url)
}

/** 清洗组件正文里的 HTML：去掉脚本、事件属性与不安全链接。 */
export function sanitizeWidgetHtml(html: string): string {
  const template = document.createElement('template')
  template.innerHTML = html ?? ''
  const walk = (parent: ParentNode): void => {
    for (const child of Array.from(parent.childNodes)) {
      if (child.nodeType === Node.COMMENT_NODE) {
        child.remove()
        continue
      }
      if (child.nodeType !== Node.ELEMENT_NODE) continue
      const element = child as HTMLElement
      if (BLOCKED_TAGS.has(element.tagName.toLowerCase())) {
        element.remove()
        continue
      }
      for (const attribute of Array.from(element.attributes)) {
        const name = attribute.name.toLowerCase()
        if (name.startsWith('on') || name === 'srcdoc') {
          element.removeAttribute(attribute.name)
          continue
        }
        if (name === 'style' && /expression|javascript:|url\s*\(/i.test(attribute.value)) {
          element.removeAttribute(attribute.name)
          continue
        }
        if (URL_ATTRIBUTES.has(name) && !isSafeUrl(attribute.value)) {
          element.removeAttribute(attribute.name)
        }
      }
      walk(element)
    }
  }
  walk(template.content)
  return template.innerHTML
}

function safeColor(value: string | undefined): string {
  const color = (value ?? '').trim()
  if (!color) return ''
  return /^(#[0-9a-f]{3,8}|rgba?\([\d.,\s%]+\)|hsla?\([\d.,\s%]+\)|[a-zA-Z]{3,20})$/.test(color) ? color : ''
}

function safeHref(value: string | undefined): string {
  const href = (value ?? '').trim()
  return isSafeUrl(href) ? href : ''
}

function styleVars(pairs: Record<string, string | undefined>): string {
  const declarations = Object.entries(pairs)
    .map(([name, value]) => [name, safeColor(value)] as const)
    .filter(([, value]) => value)
    .map(([name, value]) => `${name}:${value}`)
  return declarations.length ? ` style="${escapeHtml(declarations.join(';'))}"` : ''
}

function icon(name: string, className = 'cw-icon'): string {
  const path = ICONS[name] ?? ICONS.info
  return `<svg class="${className}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${path}</svg>`
}

/** 自定义图标：支持 SVG 片段、图片地址与 Emoji/字符。 */
function customIcon(value: string | undefined): string {
  const raw = (value ?? '').trim()
  if (!raw) return ''
  if (/^<svg[\s>]/i.test(raw)) {
    const cleaned = sanitizeWidgetHtml(raw)
    return cleaned.includes('<svg') ? `<span class="cw-custom-icon">${cleaned}</span>` : ''
  }
  if (isSafeUrl(raw)) return `<img class="cw-custom-icon" src="${escapeHtml(raw)}" alt="" />`
  return `<span class="cw-custom-icon cw-custom-icon-text">${escapeHtml(raw)}</span>`
}

/** 插件配置里常见图标名（lucide）与预览内置图标的对应关系。 */
const ICON_ALIASES: Record<string, string> = {
  lightbulb: 'bulb',
  'alert-triangle': 'alert',
  'alert-circle': 'alert',
  'check-circle': 'check',
  'help-circle': 'help',
  'x-circle': 'x',
  'flask-conical': 'flask',
  'file-text': 'file',
  'book-open': 'book',
  'external-link': 'external',
  sparkles: 'bulb',
  rocket: 'external',
  heart: 'help',
  star: 'bulb',
}

function withIcon(attrs: Record<string, string>, fallback: string): string {
  const custom = customIcon(attrs.icon)
  if (custom) return custom
  const name = (attrs['icon-name'] ?? '').trim()
  const key = ICON_ALIASES[name] ?? name
  if (key && ICONS[key]) return icon(key)
  return icon(fallback)
}

function body(html: string, emptyText = '（空内容）'): string {
  const cleaned = sanitizeWidgetHtml(html)
  return cleaned.trim() ? `<div class="cw-body">${cleaned}</div>` : `<p class="cw-empty">${emptyText}</p>`
}

function itemsOf(tag: string, attrs: Record<string, string>, html: string): ContentWidgetItemData[] {
  const config = findContentWidget(tag)?.list
  return config ? parseWidgetItems(config, html, attrs) : []
}

function inlineText(html: string): string {
  return contentWidgetText(html)
}

function hasFlag(value: string | undefined): boolean {
  return value !== undefined && value !== 'false'
}

/* ---------------- 块级组件 ---------------- */

function alertPreview(attrs: Record<string, string>, html: string): string {
  const type = attrs.type || 'tip'
  const icons: Record<string, string> = { tip: 'bulb', info: 'info', question: 'help', warning: 'alert', error: 'x' }
  const title = (attrs.title ?? '').trim()
  return [
    `<div class="cw-alert cw-tone--${escapeHtml(type)}">`,
    `<span class="cw-alert-icon">${withIcon(attrs, icons[type] ?? 'info')}</span>`,
    '<div class="cw-alert-main">',
    title ? `<p class="cw-alert-title">${escapeHtml(title)}</p>` : '',
    body(html),
    '</div>',
    '</div>',
  ].join('')
}

const ADMONITION_LABELS: Record<string, string> = {
  tip: '提醒', info: '信息', warning: '警告', danger: '危险', success: '成功',
  question: '问题', example: '示例', quote: '引用', bug: 'Bug',
}

function admonitionPreview(attrs: Record<string, string>, html: string): string {
  const type = attrs.type || 'tip'
  const icons: Record<string, string> = {
    tip: 'bulb', info: 'info', warning: 'alert', danger: 'x', success: 'check',
    question: 'help', example: 'flask', quote: 'quote', bug: 'bug',
  }
  const showTitle = attrs['show-title'] !== 'false'
  const title = (attrs.title ?? '').trim() || ADMONITION_LABELS[type] || '提示'
  const collapsible = attrs.collapsible === 'true'
  const style = styleVars({
    '--cw-accent': attrs['accent-color'],
    '--cw-bg': attrs['background-color'],
    '--cw-text': attrs['text-color'],
  })
  return [
    `<div class="cw-admonition cw-tone--${escapeHtml(type)}"${style}>`,
    showTitle
      ? `<div class="cw-admonition-head"><span class="cw-admonition-icon">${withIcon(attrs, icons[type] ?? 'info')}</span>` +
        `<span class="cw-admonition-title">${escapeHtml(title)}</span>` +
        (collapsible ? `<span class="cw-admonition-chevron">${icon('chevron', 'cw-icon cw-icon--sm')}</span>` : '') +
        '</div>'
      : '',
    body(html),
    '</div>',
  ].join('')
}

function quotePreview(attrs: Record<string, string>, html: string): string {
  return `<blockquote class="cw-quote"><span class="cw-quote-icon">${withIcon(attrs, 'quote')}</span><div class="cw-quote-main">${body(html)}</div></blockquote>`
}

function notePreview(attrs: Record<string, string>, html: string): string {
  const color = attrs.color || 'yellow'
  return [
    `<div class="cw-note cw-note--${escapeHtml(color)}${hasFlag(attrs.rotate) ? ' cw-note--rotate' : ''}">`,
    body(html),
    '</div>',
  ].join('')
}

function resultPreview(attrs: Record<string, string>, html: string): string {
  const type = attrs.type || 'success'
  const icons: Record<string, string> = { success: 'check', info: 'info', warning: 'alert', error: 'x' }
  const title = (attrs.title ?? '').trim()
  return [
    `<div class="cw-result cw-tone--${escapeHtml(type)}">`,
    `<span class="cw-result-icon">${withIcon(attrs, icons[type] ?? 'check')}</span>`,
    '<div class="cw-result-main">',
    title ? `<p class="cw-result-title">${escapeHtml(title)}</p>` : '',
    body(html),
    '</div>',
    '</div>',
  ].join('')
}

function tabPreview(attrs: Record<string, string>, html: string): string {
  const items = itemsOf('xhhao-com-tab', attrs, html)
  if (!items.length) return body(html, '（还没有标签页，点击编辑添加）')
  const active = Math.min(Math.max(Number.parseInt(attrs.active || '1', 10) || 1, 1), items.length) - 1
  return [
    `<div class="cw-tabs${hasFlag(attrs.center) ? ' cw-tabs--center' : ''}">`,
    '<div class="cw-tab-bar">',
    items.map((item, index) => (
      `<span class="cw-tab${index === active ? ' cw-tab--active' : ''}">${escapeHtml(item.attrs.title || `标签 ${index + 1}`)}</span>`
    )).join(''),
    '</div>',
    items.map((item, index) => (
      `<div class="cw-tab-panel${index === active ? ' cw-tab-panel--active' : ''}">${sanitizeWidgetHtml(item.html) || '<p class="cw-empty">（空面板）</p>'}</div>`
    )).join(''),
    '</div>',
  ].join('')
}

function foldingPreview(attrs: Record<string, string>, html: string): string {
  return [
    `<details class="cw-folding"${hasFlag(attrs.open) ? ' open' : ''}>`,
    `<summary class="cw-folding-head">${escapeHtml(attrs.title || '展开查看更多')}${icon('chevron', 'cw-icon cw-icon--sm cw-folding-chevron')}</summary>`,
    `<div class="cw-folding-body">${body(html)}</div>`,
    '</details>',
  ].join('')
}

function splitPreview(attrs: Record<string, string>, html: string): string {
  const items = itemsOf('xhhao-com-split', attrs, html)
  const cols = items.length || Math.max(1, Number.parseInt(attrs.cols || '2', 10) || 2)
  const gap = /^[\d.]+(px|rem|em|%)?$/.test(attrs.gap ?? '') ? attrs.gap : '1rem'
  if (!items.length) return body(html, '（还没有分栏，点击编辑添加）')
  return `<div class="cw-split" style="grid-template-columns:repeat(${cols},minmax(0,1fr));gap:${escapeHtml(gap ?? '1rem')}">${
    items.map((item) => `<div class="cw-split-col">${sanitizeWidgetHtml(item.html) || '<p class="cw-empty">（空栏目）</p>'}</div>`).join('')
  }</div>`
}

function stepperPreview(_attrs: Record<string, string>, html: string): string {
  const items = itemsOf('xhhao-com-stepper', {}, html)
  if (!items.length) return body(html, '（还没有步骤，点击编辑添加）')
  return [
    '<ol class="cw-stepper">',
    items.map((item, index) => [
      '<li class="cw-stepper-item">',
      `<span class="cw-stepper-index">${index + 1}</span>`,
      '<div class="cw-stepper-main">',
      item.attrs.title ? `<p class="cw-stepper-title">${escapeHtml(item.attrs.title)}</p>` : '',
      `<div class="cw-stepper-body">${sanitizeWidgetHtml(item.html) || '<p class="cw-empty">（空说明）</p>'}</div>`,
      '</div>',
      '</li>',
    ].join('')).join(''),
    '</ol>',
  ].join('')
}

function timelinePreview(_attrs: Record<string, string>, html: string): string {
  const items = itemsOf('xhhao-com-timeline', {}, html)
  if (!items.length) return body(html, '（还没有时间线节点，点击编辑添加）')
  return [
    '<ul class="cw-timeline">',
    items.map((item) => [
      '<li class="cw-timeline-item">',
      '<span class="cw-timeline-dot"></span>',
      '<div class="cw-timeline-main">',
      item.attrs.time ? `<p class="cw-timeline-time">${escapeHtml(item.attrs.time)}</p>` : '',
      `<div class="cw-timeline-body">${sanitizeWidgetHtml(item.html) || '<p class="cw-empty">（空内容）</p>'}</div>`,
      '</div>',
      '</li>',
    ].join('')).join(''),
    '</ul>',
  ].join('')
}

function cardListPreview(_attrs: Record<string, string>, html: string): string {
  const items = itemsOf('xhhao-com-card-list', {}, html)
  if (!items.length) return body(html, '（还没有卡片，点击编辑添加）')
  return `<div class="cw-card-list">${
    items.map((item) => `<div class="cw-card">${sanitizeWidgetHtml(item.html) || '<p class="cw-empty">（空卡片）</p>'}</div>`).join('')
  }</div>`
}

const LINK_CARD_PRESETS: Record<string, { label: string; title: string; description: string }> = {
  github: { label: 'GITHUB', title: 'GitHub', description: '全球最大的代码托管与协作平台' },
  bilibili: { label: 'BILIBILI', title: '哔哩哔哩', description: '年轻人的潮流文化社区' },
  behance: { label: 'BEHANCE', title: 'Behance', description: 'Adobe 旗下创意作品展示平台' },
  xiaohongshu: { label: 'RED', title: '小红书', description: '生活方式分享社区' },
  xinpianchang: { label: '新片场', title: '新片场', description: '专业影视创作人社区' },
  dribbble: { label: 'DRIBBBLE', title: 'Dribbble', description: '设计师作品与灵感社区' },
  artstation: { label: 'ARTSTATION', title: 'ArtStation', description: '数字艺术与游戏美术作品集' },
  pinterest: { label: 'PINTEREST', title: 'Pinterest', description: '图片灵感与收藏' },
  website: { label: 'WEBSITE', title: '官方网站', description: '访问这个网站查看更多内容' },
  docs: { label: 'DOCS', title: '文档中心', description: '查阅使用说明与接口文档' },
  download: { label: 'DOWNLOAD', title: '下载页面', description: '获取最新版本安装包' },
  tools: { label: 'TOOLS', title: '在线工具', description: '打开实用在线工具' },
  game: { label: 'GAME', title: '游戏页面', description: '查看游戏介绍与下载' },
  community: { label: 'COMMUNITY', title: '社区论坛', description: '参与讨论与交流' },
  feedback: { label: 'FEEDBACK', title: '问题反馈', description: '提交问题或建议' },
}

function linkCardPreview(attrs: Record<string, string>): string {
  const preset = LINK_CARD_PRESETS[attrs.preset ?? ''] ?? LINK_CARD_PRESETS.website
  const rawHref = (attrs.href ?? '').trim()
  const href = safeHref(attrs.href)
  const label = (attrs.label ?? '').trim() || preset.label
  const title = (attrs.title ?? '').trim() || preset.title
  const description = (attrs.description ?? '').trim() || preset.description
  const image = safeHref(attrs.image)
  const showImage = hasFlag(attrs['show-image']) && Boolean(image)
  const style = styleVars({
    '--cw-accent': attrs['accent-color'],
    '--cw-bg': attrs['background-color'],
    '--cw-text': attrs['text-color'],
  })
  const tag = href ? 'a' : 'div'
  const linkAttrs = href
    ? ` href="${escapeHtml(href)}" target="${escapeHtml(attrs.target || '_self')}" rel="noopener noreferrer"`
    : ''
  return [
    `<${tag} class="cw-link-card"${style}${linkAttrs}>`,
    `<span class="cw-link-card-icon">${withIcon(attrs, 'link')}</span>`,
    '<span class="cw-link-card-main">',
    `<span class="cw-link-card-label">${escapeHtml(label)}</span>`,
    `<span class="cw-link-card-title">${escapeHtml(title)}</span>`,
    `<span class="cw-link-card-desc">${escapeHtml(description)}</span>`,
    `<span class="cw-link-card-host">${escapeHtml(rawHref || '未设置链接')}</span>`,
    '</span>',
    showImage ? `<img class="cw-link-card-image" src="${escapeHtml(image)}" alt="" />` : '',
    icon('external', 'cw-icon cw-icon--sm cw-link-card-arrow'),
    `</${tag}>`,
  ].join('')
}

function comparePreview(attrs: Record<string, string>): string {
  const leftTitle = (attrs['left-title'] ?? '').trim() || '之前'
  const rightTitle = (attrs['right-title'] ?? '').trim() || '之后'
  return [
    '<div class="cw-compare">',
    `<div class="cw-compare-col"><p class="cw-compare-title">${escapeHtml(leftTitle)}</p><div class="cw-compare-body">${escapeHtml(attrs.left ?? '')}</div></div>`,
    `<div class="cw-compare-col cw-compare-col--right"><p class="cw-compare-title">${escapeHtml(rightTitle)}</p><div class="cw-compare-body">${escapeHtml(attrs.right ?? '')}</div></div>`,
    '</div>',
  ].join('')
}

function copyPreview(attrs: Record<string, string>, html: string): string {
  const command = inlineText(html)
  return [
    '<div class="cw-copy">',
    `<code class="cw-copy-code"><span class="cw-copy-prompt">${escapeHtml(attrs.prompt || '$')}</span> ${escapeHtml(command)}</code>`,
    `<span class="cw-copy-action">${icon('copy', 'cw-icon cw-icon--sm')}</span>`,
    '</div>',
  ].join('')
}

function commandGroupPreview(attrs: Record<string, string>, html: string): string {
  const items = itemsOf('xhhao-com-command-group', attrs, html)
  return [
    '<div class="cw-command-group">',
    `<div class="cw-command-group-head"><span class="cw-command-group-title">${escapeHtml(attrs.title || '命令组')}</span>${icon('copy', 'cw-icon cw-icon--sm')}</div>`,
    '<div class="cw-command-group-body">',
    items.length
      ? items.map((item) => `<div class="cw-command"><span class="cw-command-prompt">${escapeHtml(item.attrs.prompt || '$')}</span><code>${escapeHtml(inlineText(item.html))}</code></div>`).join('')
      : `<p class="cw-empty">${escapeHtml(inlineText(html) || '（空命令组）')}</p>`,
    '</div>',
    '</div>',
  ].join('')
}

function chatPreview(_attrs: Record<string, string>, html: string): string {
  const items = itemsOf('xhhao-com-chat', {}, html)
  if (!items.length) return body(html, '（还没有聊天消息，点击编辑添加）')
  return `<div class="cw-chat">${
    items.map((item) => {
      const content = sanitizeWidgetHtml(item.html)
      if (hasFlag(item.attrs.system)) {
        return `<div class="cw-chat-system">${content || '<span class="cw-empty">（空系统消息）</span>'}</div>`
      }
      const self = hasFlag(item.attrs.self)
      const name = (item.attrs.name ?? '').trim() || (self ? '我' : '对方')
      const avatarUrl = safeHref(item.attrs.avatar)
      const avatar = avatarUrl
        ? `<img class="cw-chat-avatar" src="${escapeHtml(avatarUrl)}" alt="" />`
        : `<span class="cw-chat-avatar cw-chat-avatar-text">${escapeHtml(name.slice(0, 1).toUpperCase())}</span>`
      const badge = (item.attrs.badge ?? '').trim()
      return [
        `<div class="cw-chat-row${self ? ' cw-chat-row--self' : ''}">`,
        avatar,
        '<div class="cw-chat-main">',
        `<div class="cw-chat-meta"><span class="cw-chat-name">${escapeHtml(name)}</span>${
          badge ? `<span class="cw-chat-badge">${escapeHtml(badge)}</span>` : ''
        }</div>`,
        `<div class="cw-chat-bubble">${content || '<span class="cw-empty">（空消息）</span>'}</div>`,
        '</div>',
        '</div>',
      ].join('')
    }).join('')
  }</div>`
}

function picPreview(attrs: Record<string, string>): string {
  const src = safeHref(attrs.src)
  const width = /^[\d.]+(px|%|rem|em|vw)?$/.test(attrs.width ?? '') ? attrs.width : '100%'
  const height = /^[\d.]+(px|%|rem|em|vw|auto)?$/.test(attrs.height ?? '') ? attrs.height : 'auto'
  const caption = (attrs.caption ?? '').trim()
  if (!src) return '<div class="cw-pic cw-pic--empty"><span>未设置图片地址</span></div>'
  return [
    '<figure class="cw-pic">',
    `<img src="${escapeHtml(src)}" alt="${escapeHtml(attrs.alt ?? '')}" style="width:${escapeHtml(width ?? '100%')};height:${escapeHtml(height ?? 'auto')}" loading="lazy" />`,
    caption ? `<figcaption>${escapeHtml(caption)}</figcaption>` : '',
    '</figure>',
  ].join('')
}

function pdfPreview(attrs: Record<string, string>): string {
  const src = safeHref(attrs.src)
  return [
    `<a class="cw-pdf"${src ? ` href="${escapeHtml(src)}" target="_blank" rel="noopener noreferrer"` : ''}>`,
    `<span class="cw-pdf-icon">${icon('file', 'cw-icon')}</span>`,
    '<span class="cw-pdf-main">',
    `<span class="cw-pdf-title">${escapeHtml((attrs.title ?? '').trim() || 'PDF 文档')}</span>`,
    `<span class="cw-pdf-src">${escapeHtml(src || '未设置 PDF 地址')}</span>`,
    '</span>',
    '<span class="cw-pdf-action">预览</span>',
    '</a>',
  ].join('')
}

function bilibiliPreview(attrs: Record<string, string>): string {
  const id = (attrs.bvid ?? '').trim() || (attrs.aid ? `av${attrs.aid}` : '')
  return [
    '<div class="cw-bilibili">',
    '<div class="cw-bilibili-cover">',
    `<span class="cw-bilibili-play">${icon('play', 'cw-icon')}</span>`,
    '</div>',
    '<div class="cw-bilibili-meta">',
    `<p class="cw-bilibili-title">${escapeHtml((attrs.title ?? '').trim() || '哔哩哔哩视频')}</p>`,
    `<span class="cw-bilibili-id">${escapeHtml(id || '未填写 BV 号')}</span>`,
    '</div>',
    '</div>',
  ].join('')
}

function progressPreview(attrs: Record<string, string>): string {
  const max = Number.parseFloat(attrs.max || '100') || 100
  const value = Number.parseFloat(attrs.value || '0') || 0
  const percent = Math.min(100, Math.max(0, (value / max) * 100))
  const color = safeColor(attrs.color)
  return [
    '<div class="cw-progress">',
    '<div class="cw-progress-head">',
    `<span>${escapeHtml((attrs.label ?? '').trim() || '进度')}</span>`,
    `<span>${Math.round(percent)}%</span>`,
    '</div>',
    '<div class="cw-progress-track">',
    `<div class="cw-progress-bar" style="width:${percent}%;${color ? `background:${color}` : ''}"></div>`,
    '</div>',
    '</div>',
  ].join('')
}

function taskListPreview(_attrs: Record<string, string>, html: string): string {
  const items = itemsOf('xhhao-com-task-list', {}, html)
  if (!items.length) return body(html, '（还没有任务，点击编辑添加）')
  return `<div class="cw-tasks">${
    items.map((item) => {
      const checked = hasFlag(item.attrs.checked)
      return `<div class="cw-task${checked ? ' cw-task--checked' : ''}"><span class="cw-task-box">${checked ? icon('check', 'cw-icon cw-icon--sm') : ''}</span><span class="cw-task-text">${sanitizeWidgetHtml(item.html) || '<span class="cw-empty">（空任务）</span>'}</span></div>`
    }).join('')
  }</div>`
}

/* ---------------- 行内组件 ---------------- */

function buttonPreview(attrs: Record<string, string>, html: string): string {
  const href = safeHref(attrs.href)
  const tag = href ? 'a' : 'span'
  const linkAttrs = href
    ? ` href="${escapeHtml(href)}" target="${escapeHtml(attrs.target || '_self')}" rel="noopener noreferrer"`
    : ''
  return `<${tag} class="cw-button cw-button--${escapeHtml(attrs.type || 'primary')}"${linkAttrs}>${
    customIcon(attrs.icon)
  }${escapeHtml(inlineText(html) || '按钮')}</${tag}>`
}

function statusPreview(attrs: Record<string, string>, html: string): string {
  const type = attrs.type || 'success'
  const style = styleVars({ '--cw-accent': attrs.color })
  return [
    `<span class="cw-status cw-tone--${escapeHtml(type)}"${style}>`,
    '<span class="cw-status-dot"></span>',
    `<span class="cw-status-label">${escapeHtml((attrs.label ?? '').trim())}</span>`,
    `<span class="cw-status-value">${escapeHtml(inlineText(html) || '—')}</span>`,
    '</span>',
  ].join('')
}

function badgePreview(attrs: Record<string, string>, html: string): string {
  const style = styleVars({ '--cw-accent': attrs.color })
  return `<span class="cw-badge cw-tone--${escapeHtml(attrs.type || 'info')}${hasFlag(attrs.outline) ? ' cw-badge--outline' : ''}"${style}>${escapeHtml(inlineText(html) || '徽标')}</span>`
}

const ACTION_ICON: Record<string, string> = {
  'external-link': 'external', 'arrow-right': 'external', 'link': 'link', download: 'file',
}
const ACTION_ICON_POSITION = new Set(['none', 'before', 'after'])

function actionButtonPreview(attrs: Record<string, string>, html: string): string {
  const position = ACTION_ICON_POSITION.has(attrs['icon-position'] ?? '') ? attrs['icon-position'] : 'after'
  const iconName = ACTION_ICON[attrs['icon-name'] ?? ''] ?? 'external'
  const iconMarkup = position === 'none'
    ? ''
    : customIcon(attrs.icon) || icon(iconName, 'cw-icon cw-icon--sm')
  const href = safeHref(attrs.href)
  const tag = href ? 'a' : 'span'
  const linkAttrs = href
    ? ` href="${escapeHtml(href)}" target="${escapeHtml(attrs.target || '_self')}" rel="noopener noreferrer"`
    : ''
  const style = styleVars({
    '--cw-action-start': attrs['gradient-start'],
    '--cw-action-end': attrs['gradient-end'],
    '--cw-action-text': attrs['text-color'],
  })
  return [
    `<${tag} class="cw-action cw-action--${escapeHtml(attrs.preset || 'blue-solid')} cw-action--${escapeHtml(attrs.shape || 'square')}"${style}${linkAttrs}>`,
    position === 'before' ? iconMarkup : '',
    `<span>${escapeHtml(inlineText(html) || '按钮')}</span>`,
    position === 'after' ? iconMarkup : '',
    `</${tag}>`,
  ].join('')
}

function tipPreview(attrs: Record<string, string>, html: string): string {
  return `<span class="cw-tip" data-tip="${escapeHtml(attrs.tip ?? '')}">${escapeHtml(inlineText(html) || '提示')}</span>`
}

function blurPreview(_attrs: Record<string, string>, html: string): string {
  return `<span class="cw-blur" title="鼠标悬浮查看">${escapeHtml(inlineText(html) || '隐藏内容')}</span>`
}

function annotationPreview(attrs: Record<string, string>, html: string): string {
  const note = (attrs.note ?? '').trim()
  return `<span class="cw-annotation">${escapeHtml(inlineText(html) || '正文')}<sup class="cw-annotation-note">${escapeHtml(note || '注')}</sup></span>`
}

const CLOCK_EMOJI = ['🕛', '🕐', '🕑', '🕒', '🕓', '🕔', '🕕', '🕖', '🕗', '🕘', '🕙', '🕚']

function clockPreview(): string {
  const hour = new Date().getHours() % 12
  return `<span class="cw-clock" title="随时间变化的时钟">${CLOCK_EMOJI[hour]}</span>`
}

function readingTimePreview(attrs: Record<string, string>): string {
  const explicit = Number.parseInt(attrs.minutes ?? '', 10)
  const words = Number.parseInt(attrs.words ?? '', 10)
  const minutes = explicit > 0 ? explicit : Math.max(1, Math.ceil((Number.isFinite(words) ? words : 300) / 300))
  return `<span class="cw-reading">${icon('book', 'cw-icon cw-icon--sm')}<span>${escapeHtml((attrs.label ?? '').trim() || '阅读时间')} 约 ${minutes} 分钟</span></span>`
}

function keyPreview(attrs: Record<string, string>, html: string): string {
  const text = inlineText(html)
  if (text) return `<span class="cw-key">${escapeHtml(text)}</span>`
  const parts: string[] = []
  if (hasFlag(attrs.cmd)) parts.push('⌘')
  if (hasFlag(attrs.ctrl)) parts.push('Ctrl')
  if (hasFlag(attrs.alt)) parts.push('Alt')
  if (hasFlag(attrs.shift)) parts.push('⇧')
  if ((attrs.code ?? '').trim()) parts.push(attrs.code.trim())
  return `<span class="cw-key">${parts.length ? parts.map((part) => `<kbd>${escapeHtml(part)}</kbd>`).join('') : '<kbd>键</kbd>'}</span>`
}

/* ---------------- 分发 ---------------- */

const RENDERERS: Record<string, (attrs: Record<string, string>, html: string) => string> = {
  'xhhao-com-alert': alertPreview,
  'xhhao-com-admonition': admonitionPreview,
  'xhhao-com-quote': quotePreview,
  'xhhao-com-note': notePreview,
  'xhhao-com-result': resultPreview,
  'xhhao-com-tab': tabPreview,
  'xhhao-com-folding': foldingPreview,
  'xhhao-com-split': splitPreview,
  'xhhao-com-stepper': stepperPreview,
  'xhhao-com-timeline': timelinePreview,
  'xhhao-com-card-list': cardListPreview,
  'xhhao-com-link-card': linkCardPreview,
  'xhhao-com-compare': comparePreview,
  'xhhao-com-copy': copyPreview,
  'xhhao-com-command-group': commandGroupPreview,
  'xhhao-com-key': keyPreview,
  'xhhao-com-chat': chatPreview,
  'xhhao-com-pic': picPreview,
  'xhhao-com-pdf': pdfPreview,
  'xhhao-com-bilibili': bilibiliPreview,
  'xhhao-com-progress': progressPreview,
  'xhhao-com-task-list': taskListPreview,
  'xhhao-com-button': buttonPreview,
  'xhhao-com-status': statusPreview,
  'xhhao-com-badge': badgePreview,
  'xhhao-com-action-button': actionButtonPreview,
  'xhhao-com-tip': tipPreview,
  'xhhao-com-blur': blurPreview,
  'xhhao-com-annotation': annotationPreview,
  'xhhao-com-emoji-clock': clockPreview,
  'xhhao-com-reading-time': readingTimePreview,
  'xhhao-com-chat-item': () => '',
  'xhhao-com-tab-panel': () => '',
  'xhhao-com-step': () => '',
  'xhhao-com-timeline-item': () => '',
  'xhhao-com-task': () => '',
  'xhhao-com-command': () => '',
}

/** 生成组件预览 HTML；未知标签回退为「标签 + 正文」。 */
export function renderContentWidgetPreview(
  tag: string,
  attrs: Record<string, string> = {},
  html = '',
): string {
  const renderer = RENDERERS[tag]
  if (renderer) return renderer(attrs ?? {}, html ?? '')
  const definition = findContentWidget(tag)
  return `<div class="cw-fallback"><code>${escapeHtml(tag)}</code>${body(html, definition?.description ?? '未适配的组件')}</div>`
}
