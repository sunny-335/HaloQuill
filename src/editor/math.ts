import { InputRule, Node, nodeInputRule } from '@tiptap/core'
import { VueNodeViewRenderer } from '@tiptap/vue-3'
import katex from 'katex'
import FormulaNode from './FormulaNode.vue'
import { pluginAvailability } from '../lib/haloPlugins'

/** KMath 未启用时不再把 $...$ 自动转成公式节点，避免输出前台无法渲染的内容。 */
function gateMathInputRule(rule: InputRule): InputRule {
  const run = rule.handler
  rule.handler = (props) => (pluginAvailability.kmath ? run(props) : null)
  return rule
}

export interface MathStorage {
  openEditor: (position: number, inline: boolean) => void
}

/**
 * plugin-kmath 在正文里保存的是：
 *   行内：<span class="katex-inline" math-inline data-content="LaTeX" content="LaTeX">…KaTeX…</span>
 *   块级：<div class="katex-block" math-display data-content="LaTeX" content="LaTeX">…KaTeX…</div>
 * 原始 LaTeX 放在 data-content / content / <annotation> 里，前台脚本会读取它重新渲染。
 */
function readLatex(element: HTMLElement): string {
  const dataContent = element.getAttribute('data-content')
  if (dataContent) return dataContent
  const content = element.getAttribute('content')
  if (content) return content
  const annotation = element.querySelector('annotation')
  if (annotation?.textContent) return annotation.textContent
  return element.textContent ?? ''
}

/** 渲染为 KaTeX HTML；公式有语法错误时保留 KaTeX 的红色提示，而不是让编辑器崩溃。 */
export function renderMathHtml(content: string, displayMode: boolean): string {
  if (!content) return ''
  try {
    return katex.renderToString(content, {
      throwOnError: false,
      strict: false,
      displayMode,
      maxSize: 300,
      output: 'htmlAndMathml',
    })
  } catch {
    return ''
  }
}

export function createMathElement(content: string, displayMode: boolean): HTMLElement {
  const element = document.createElement(displayMode ? 'div' : 'span')
  element.setAttribute('class', displayMode ? 'katex-block' : 'katex-inline')
  element.setAttribute(displayMode ? 'math-display' : 'math-inline', '')
  element.setAttribute('data-content', content)
  element.setAttribute('content', content)
  // 与 Halo 编辑器序列化出的样式保持一致，主题端即使不加载额外样式也能正常排版。
  element.setAttribute('style', displayMode ? 'text-align: center; display: block; margin: 1em 0;' : 'margin: 0 0.05em;')
  element.innerHTML = renderMathHtml(content, displayMode)
  return element
}

export const FormulaInline = Node.create<Record<string, never>, MathStorage>({
  name: 'formulaInline',
  group: 'inline',
  inline: true,
  atom: true,
  selectable: true,
  addAttributes() {
    return {
      content: {
        default: '',
        rendered: false,
        parseHTML: (element: HTMLElement) => readLatex(element),
      },
    }
  },
  parseHTML: () => [
    { tag: 'span[math-inline]' },
    { tag: 'span.katex-inline' },
  ],
  renderHTML: ({ node }) => ({
    dom: createMathElement(String(node.attrs.content ?? ''), false),
  }),
  addNodeView: () => VueNodeViewRenderer(FormulaNode),
  addStorage() {
    return { openEditor: () => {} }
  },
  addInputRules() {
    return [
      gateMathInputRule(nodeInputRule({
        find: /(?:^|\s)((?:\$)((?:[^$]+))(?:\$))$/,
        type: this.type,
        getAttributes: (match) => ({ content: match[2] }),
      })),
    ]
  },
})

export const FormulaBlock = Node.create<Record<string, never>, MathStorage>({
  name: 'formulaBlock',
  group: 'block',
  atom: true,
  draggable: true,
  selectable: true,
  addAttributes() {
    return {
      content: {
        default: '',
        rendered: false,
        parseHTML: (element: HTMLElement) => readLatex(element),
      },
    }
  },
  parseHTML: () => [
    { tag: 'div[math-display]' },
    { tag: 'div.katex-block' },
  ],
  renderHTML: ({ node }) => ({
    dom: createMathElement(String(node.attrs.content ?? ''), true),
  }),
  addNodeView: () => VueNodeViewRenderer(FormulaNode),
  addStorage() {
    return { openEditor: () => {} }
  },
  // 输入 $$E = mc^2$$ 后回车前自动转成块级公式，和 Halo 编辑器保持一致。
  addInputRules() {
    return [
      gateMathInputRule(nodeInputRule({
        find: /(?:^|\s)((?:\$\$)([^$]+)(?:\$\$))$/,
        type: this.type,
        getAttributes: (match) => ({ content: match[2] }),
      })),
    ]
  },
})
