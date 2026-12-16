import { Node } from '@tiptap/core'
import { VueNodeViewRenderer } from '@tiptap/vue-3'
import HyperlinkCardNode from './HyperlinkCardNode.vue'

export interface HyperlinkCardStorage {
  openEditor: (position: number) => void
}

function createCard(tag: 'hyperlink-card' | 'hyperlink-inline-card', attrs: Record<string, unknown>): HTMLElement {
  const element = document.createElement(tag)
  const href = String(attrs.href ?? '')
  if (href) element.setAttribute('href', href)
  element.setAttribute('target', String(attrs.target || '_self'))
  if (tag === 'hyperlink-card') element.setAttribute('theme', String(attrs.theme || 'regular'))
  return element
}

/** 链接卡片只保存 href / target / theme，标题与描述由插件在前台请求，不在正文里。 */
export const HyperlinkCard = Node.create<Record<string, never>, HyperlinkCardStorage>({
  name: 'hyperlinkCard',
  group: 'block',
  atom: true,
  draggable: true,
  selectable: true,
  addAttributes() {
    return {
      href: {
        default: '',
        rendered: false,
        parseHTML: (element: HTMLElement) => element.getAttribute('href') ?? '',
      },
      target: {
        default: '_self',
        rendered: false,
        parseHTML: (element: HTMLElement) => element.getAttribute('target') || '_self',
      },
      theme: {
        default: 'regular',
        rendered: false,
        parseHTML: (element: HTMLElement) => element.getAttribute('theme') || 'regular',
      },
    }
  },
  parseHTML: () => [{ tag: 'hyperlink-card' }],
  renderHTML: ({ node }) => ({
    dom: createCard('hyperlink-card', node.attrs as Record<string, unknown>),
  }),
  addNodeView: () => VueNodeViewRenderer(HyperlinkCardNode),
  addStorage() {
    return { openEditor: () => {} }
  },
})

export const HyperlinkInlineCard = Node.create<Record<string, never>, HyperlinkCardStorage>({
  name: 'hyperlinkInlineCard',
  group: 'inline',
  inline: true,
  atom: true,
  selectable: true,
  addAttributes() {
    return {
      href: {
        default: '',
        rendered: false,
        parseHTML: (element: HTMLElement) => element.getAttribute('href') ?? '',
      },
      target: {
        default: '_self',
        rendered: false,
        parseHTML: (element: HTMLElement) => element.getAttribute('target') || '_self',
      },
    }
  },
  parseHTML: () => [{ tag: 'hyperlink-inline-card' }],
  renderHTML: ({ node }) => ({
    dom: createCard('hyperlink-inline-card', node.attrs as Record<string, unknown>),
  }),
  addNodeView: () => VueNodeViewRenderer(HyperlinkCardNode),
  addStorage() {
    return { openEditor: () => {} }
  },
})
