import { Node } from '@tiptap/core'
import { VueNodeViewRenderer } from '@tiptap/vue-3'
import ContentWidgetNode from './ContentWidgetNode.vue'
import ContentWidgetInlineNode from './ContentWidgetInlineNode.vue'
import {
  BLOCK_CONTENT_WIDGET_TAGS,
  INLINE_CONTENT_WIDGET_TAGS,
  findContentWidget,
} from './contentWidgetCatalog'

export interface ContentWidgetStorage {
  openEditor: (position: number) => void
}

/** 读取元素上的全部属性：文章组件靠属性存储配置，未知属性也必须原样保留。 */
function elementAttributes(element: HTMLElement): Record<string, string> {
  const result: Record<string, string> = {}
  for (const attribute of Array.from(element.attributes)) {
    result[attribute.name] = attribute.value
  }
  return result
}

function widgetAttributes() {
  return {
    tag: {
      default: '',
      rendered: false,
      parseHTML: (element: HTMLElement) => element.tagName.toLowerCase(),
    },
    attrs: {
      default: {},
      rendered: false,
      parseHTML: (element: HTMLElement) => elementAttributes(element),
    },
    html: {
      default: '',
      rendered: false,
      parseHTML: (element: HTMLElement) => element.innerHTML,
    },
  }
}

/** 用标签名重建自定义元素，属性与内部 HTML 原样写回。 */
export function createWidgetElement(tag: string, attrs: Record<string, unknown>, html: string): HTMLElement {
  const definition = findContentWidget(tag)
  const element = document.createElement(definition?.tag ?? 'div')
  for (const [name, value] of Object.entries(attrs ?? {})) {
    if (value === null || value === undefined) continue
    element.setAttribute(name, String(value))
  }
  element.innerHTML = html ?? ''
  return element
}

function renderWidget({ node }: { node: { attrs: Record<string, unknown> } }) {
  return {
    dom: createWidgetElement(String(node.attrs.tag ?? ''), (node.attrs.attrs ?? {}) as Record<string, unknown>, String(node.attrs.html ?? '')),
  }
}

export const ContentWidgetBlock = Node.create<Record<string, never>, ContentWidgetStorage>({
  name: 'contentWidgetBlock',
  group: 'block',
  atom: true,
  draggable: true,
  selectable: true,
  addAttributes: widgetAttributes,
  parseHTML: () => BLOCK_CONTENT_WIDGET_TAGS.map((tag) => ({ tag })),
  renderHTML: renderWidget,
  addNodeView: () => VueNodeViewRenderer(ContentWidgetNode),
  addStorage() {
    return { openEditor: () => {} }
  },
})

export const ContentWidgetInline = Node.create<Record<string, never>, ContentWidgetStorage>({
  name: 'contentWidgetInline',
  group: 'inline',
  inline: true,
  atom: true,
  selectable: true,
  addAttributes: widgetAttributes,
  parseHTML: () => INLINE_CONTENT_WIDGET_TAGS.map((tag) => ({ tag })),
  renderHTML: renderWidget,
  addNodeView: () => VueNodeViewRenderer(ContentWidgetInlineNode),
  addStorage() {
    return { openEditor: () => {} }
  },
})
