/**
 * 文章组件里「列表类」子项的解析与序列化。
 *
 * 插件的列表组件（聊天、标签页、步骤、时间线、任务清单、命令组等）在正文里
 * 是一串自定义元素，作者需要逐项编辑而不是直接改 HTML。这里负责在
 * 「子项数据」与「原始 HTML」之间转换，编辑弹窗和节点预览共用。
 */
import type { ContentWidgetListConfig } from './contentWidgetCatalog'
import { isWidgetFlagOn } from './contentWidgetCatalog'

export interface ContentWidgetItemData {
  attrs: Record<string, string>
  html: string
}

const SYNC_FIELD_PLACEHOLDER = ''

/** 新建一项时使用的初始数据。 */
export function createWidgetItem(config: ContentWidgetListConfig): ContentWidgetItemData {
  return {
    attrs: { ...(config.defaults ?? {}) },
    html: config.contentDefault ?? '',
  }
}

function isSyncedField(config: ContentWidgetListConfig, name: string): boolean {
  return config.syncAttribute?.field === name
}

/** 从组件的内部 HTML 中读出全部子项；父级同步属性（如 tab 的 tabs）会回填到子项。 */
export function parseWidgetItems(
  config: ContentWidgetListConfig,
  html: string,
  parentAttrs: Record<string, string> = {},
): ContentWidgetItemData[] {
  const template = document.createElement('template')
  template.innerHTML = html ?? ''
  // 只认直接子项：分栏的 div、卡片的 li 内部还可能有同名标签，不能被当成分栏/卡片。
  const scope: ParentNode = config.wrapperTag
    ? (template.content.querySelector(config.wrapperTag) ?? template.content)
    : template.content
  const direct = Array.from(scope.children)
    .filter((element) => element.tagName.toLowerCase() === config.childTag.toLowerCase()) as HTMLElement[]
  const elements = direct.length
    ? direct
    : (Array.from(scope.querySelectorAll(config.childTag)) as HTMLElement[])
  const items = elements.map((element) => {
    const attrs: Record<string, string> = {}
    for (const attribute of Array.from(element.attributes)) attrs[attribute.name] = attribute.value
    return { attrs, html: element.innerHTML }
  })
  if (config.syncAttribute && items.length) {
    const raw = parentAttrs[config.syncAttribute.attribute] ?? ''
    const values = raw.split(config.syncAttribute.separator ?? ',')
    items.forEach((item, index) => {
      item.attrs[config.syncAttribute!.field] = (values[index] ?? '').trim() || SYNC_FIELD_PLACEHOLDER
    })
  }
  return items
}

/** 把子项写回组件 HTML，并返回需要同步到父元素的属性。 */
export function serializeWidgetItems(
  config: ContentWidgetListConfig,
  items: ContentWidgetItemData[],
): { html: string; attrs: Record<string, string> } {
  const host = document.createElement('div')
  const parent = config.wrapperTag ? document.createElement(config.wrapperTag) : host
  const knownFields = new Set(config.fields.map((field) => field.name))

  for (const item of items) {
    const element = document.createElement(config.childTag)
    for (const field of config.fields) {
      if (isSyncedField(config, field.name)) continue
      const value = item.attrs[field.name]
      if (value === undefined) continue
      if (field.type === 'checkbox') {
        if (isWidgetFlagOn(value)) element.setAttribute(field.name, 'true')
        continue
      }
      if (value === '') continue
      element.setAttribute(field.name, value)
    }
    // 表单之外、但原内容里已有的属性继续保留，避免编辑后丢配置。
    for (const [name, value] of Object.entries(item.attrs)) {
      if (knownFields.has(name) || isSyncedField(config, name)) continue
      if (value === '') continue
      element.setAttribute(name, value)
    }
    element.innerHTML = item.html ?? ''
    parent.appendChild(element)
  }

  const attrs: Record<string, string> = {}
  if (config.syncAttribute) {
    attrs[config.syncAttribute.attribute] = items
      .map((item) => item.attrs[config.syncAttribute!.field] ?? '')
      .join(config.syncAttribute.separator ?? ',')
  }

  if (config.wrapperTag) {
    host.appendChild(parent)
    return { html: parent.outerHTML, attrs }
  }
  return { html: host.innerHTML, attrs }
}

/** 某项的展示标题：优先标题类属性，其次用内容文本兜底。 */
export function widgetItemTitle(item: ContentWidgetItemData): string {
  const title = item.attrs.title || item.attrs.name || item.attrs.time
  if (title) return title
  const text = (item.html ?? '')
    .replace(/<[^>]*>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
  return text.length > 24 ? `${text.slice(0, 24)}…` : text
}
