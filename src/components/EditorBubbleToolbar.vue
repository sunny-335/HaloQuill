<template>
  <Teleport to="body">
    <div
      v-if="visible"
      ref="root"
      class="bubble-bar"
      :class="{ 'bubble-bar-mobile': isMobile }"
      :style="{ left: `${position.left}px`, top: `${position.top}px` }"
      role="toolbar"
      aria-label="选中内容属性"
    >
      <div class="bubble-scroll no-scrollbar">
        <!-- 媒体块被选中时：替换、尺寸、对齐、链接与删除 -->
        <template v-if="mediaType">
          <template v-if="mediaType === 'galleryBlock'">
            <button type="button" class="bubble-button bubble-wide" title="从附件库添加图片" @mousedown.prevent @click="addGalleryImages">
              <Images :size="16" /> 添加图片
            </button>
            <button type="button" class="bubble-button bubble-wide" title="图片集排版" @mousedown.prevent @click="toggleMenu('mediaMore')">
              <LayoutGrid :size="15" /> 排版<ChevronDown :size="12" />
            </button>
          </template>
          <template v-else>
            <button v-if="canReplaceMedia" type="button" class="bubble-button bubble-wide" title="从附件库替换" @mousedown.prevent @click="replaceMedia">替换</button>
            <button v-if="supportsSize" type="button" class="bubble-button" title="尺寸" @mousedown.prevent @click="toggleMenu('size')">
              {{ sizeLabel }}<ChevronDown :size="12" />
            </button>
            <button type="button" class="bubble-button" title="对齐方式" @mousedown.prevent @click="toggleMenu('imageAlign')">
              <component :is="imageAlignIcon" :size="16" /><ChevronDown :size="12" />
            </button>
            <span class="bubble-divider" />
            <button type="button" class="bubble-button" :class="{ 'bubble-active': mediaLinkActive }" :title="linkLabel" @mousedown.prevent @click="openLinkMenu">
              <Link2 :size="16" />
            </button>
            <button type="button" class="bubble-button bubble-wide" title="更多设置" @mousedown.prevent @click="toggleMenu('mediaMore')">
              <SlidersHorizontal :size="15" /> 设置
            </button>
          </template>
          <span class="bubble-divider" />
          <button type="button" class="bubble-button bubble-danger" title="删除该内容块" @mousedown.prevent @click="removeNode"><Trash2 :size="16" /></button>
        </template>

        <!-- 其他块级节点被选中 -->
        <template v-else-if="nodeInfo">
          <button type="button" class="bubble-button bubble-danger" title="删除该内容块" @mousedown.prevent @click="removeNode"><Trash2 :size="16" /></button>
        </template>

        <!-- 表格单元格选区 -->
        <template v-else-if="cellSelection">
          <span class="bubble-label-text">表格</span>
          <button type="button" class="bubble-button bubble-wide" :disabled="!canMerge" @mousedown.prevent @click="run(() => command('mergeCells'))"><Merge :size="16" /> 合并</button>
          <button type="button" class="bubble-button bubble-wide" :disabled="!canSplit" @mousedown.prevent @click="run(() => command('splitCell'))"><Split :size="16" /> 拆分</button>
          <span class="bubble-divider" />
          <button type="button" class="bubble-button bubble-wide" @mousedown.prevent @click="run(() => command('deleteRow'))">删行</button>
          <button type="button" class="bubble-button bubble-wide" @mousedown.prevent @click="run(() => command('deleteColumn'))">删列</button>
          <button type="button" class="bubble-button bubble-danger" title="删除表格" @mousedown.prevent @click="run(() => command('deleteTable'))"><Trash2 :size="16" /></button>
        </template>

        <!-- 文本选区 -->
        <template v-else>
          <button type="button" class="bubble-button bubble-wide" title="段落格式" @mousedown.prevent @click="toggleMenu('type')">
            {{ headingLabel }}<ChevronDown :size="12" />
          </button>
          <button type="button" class="bubble-button" title="对齐方式" @mousedown.prevent @click="toggleMenu('align')">
            <component :is="alignmentIcon" :size="16" /><ChevronDown :size="12" />
          </button>
          <span class="bubble-divider" />

          <button type="button" class="bubble-button" :class="{ 'bubble-active': state.bold }" title="加粗" @mousedown.prevent @click="run(() => command('bold'))"><Bold :size="16" /></button>
          <button type="button" class="bubble-button" :class="{ 'bubble-active': state.italic }" title="倾斜" @mousedown.prevent @click="run(() => command('italic'))"><Italic :size="16" /></button>
          <button type="button" class="bubble-button" :class="{ 'bubble-active': state.underline }" title="下划线" @mousedown.prevent @click="run(() => command('underline'))"><Underline :size="16" /></button>
          <button type="button" class="bubble-button" :class="{ 'bubble-active': state.strike }" title="删除线" @mousedown.prevent @click="run(() => command('strike'))"><Strikethrough :size="16" /></button>
          <button type="button" class="bubble-button" :class="{ 'bubble-active': state.inlineCode }" title="行内代码" @mousedown.prevent @click="run(() => command('inlineCode'))"><Code :size="16" /></button>

          <button type="button" class="bubble-button" title="字体颜色" @mousedown.prevent @click="toggleMenu('color')">
            <Palette :size="16" /><span class="bubble-color-dot" :style="{ backgroundColor: state.color || '#18181b' }" />
          </button>
          <button type="button" class="bubble-button" :class="{ 'bubble-active': state.highlight }" title="高亮颜色" @mousedown.prevent @click="toggleMenu('highlight')"><Highlighter :size="16" /></button>
          <button type="button" class="bubble-button" :class="{ 'bubble-active': state.superscript }" title="上标" @mousedown.prevent @click="run(() => command('superscript'))"><Superscript :size="16" /></button>
          <button type="button" class="bubble-button" :class="{ 'bubble-active': state.subscript }" title="下标" @mousedown.prevent @click="run(() => command('subscript'))"><Subscript :size="16" /></button>
          <span class="bubble-divider" />

          <button type="button" class="bubble-button" :class="{ 'bubble-active': state.link }" title="链接" @mousedown.prevent @click="openLinkMenu"><Link2 :size="16" /></button>
          <button type="button" class="bubble-button" :class="{ 'bubble-active': state.quote }" title="引用" @mousedown.prevent @click="run(() => command('quote'))"><TextQuote :size="16" /></button>
          <button type="button" class="bubble-button" title="清除格式" @mousedown.prevent @click="run(() => command('clear'))"><RemoveFormatting :size="16" /></button>
        </template>
      </div>

      <!-- 下拉面板 -->
      <div
        v-if="menu"
        ref="panel"
        class="bubble-panel"
        :style="{ left: `${panelPosition.left}px`, top: `${panelPosition.top}px`, width: `${menuWidth}px` }"
        @mousedown.stop
        @contextmenu.prevent
      >
        <template v-if="menu === 'type'">
          <button
            v-for="option in headingOptions"
            :key="option.value"
            type="button"
            class="bubble-option"
            :class="{ 'bubble-option-active': (state.heading || 0) === option.value }"
            @mousedown.prevent
            @click="setHeading(option.value)"
          >{{ option.label }}</button>
        </template>

        <template v-else-if="menu === 'align'">
          <button v-for="option in alignOptions" :key="option.value" type="button" class="bubble-option" @mousedown.prevent @click="alignText(option.value)">
            <component :is="option.icon" :size="15" /> {{ option.label }}
          </button>
        </template>

        <template v-else-if="menu === 'imageAlign'">
          <button v-for="option in imageAlignOptions" :key="option.value" type="button" class="bubble-option" @mousedown.prevent @click="chooseNodeOption('align', option.value)">
            <component :is="option.icon" :size="15" /> {{ option.label }}
          </button>
        </template>

        <template v-else-if="menu === 'size'">
          <button v-for="option in sizeOptions" :key="option.value" type="button" class="bubble-option" :class="{ 'bubble-option-active': (nodeInfo?.attrs.size || 'large') === option.value }" @mousedown.prevent @click="chooseNodeOption('size', option.value)">
            {{ option.label }}
          </button>
        </template>

        <template v-else-if="menu === 'color' || menu === 'highlight'">
          <div class="bubble-colors">
            <button
              v-for="color in (menu === 'color' ? TEXT_COLORS : HIGHLIGHT_COLORS)"
              :key="color"
              type="button"
              class="bubble-swatch"
              :style="{ backgroundColor: color }"
              :title="color"
              @mousedown.prevent
              @click="applyColor(color)"
            />
          </div>
          <button type="button" class="bubble-option bubble-option-reset" @mousedown.prevent @click="applyColor('')">清除{{ menu === 'color' ? '字体颜色' : '高亮' }}</button>
        </template>

        <template v-else-if="menu === 'link'">
          <p class="bubble-panel-title">{{ nodeInfo ? (mediaType === 'imageBlock' ? '图片跳转链接' : '媒体链接') : (state.link ? '编辑链接' : '插入链接') }}</p>
          <input
            ref="linkInput"
            v-model="linkHref"
            class="bubble-link-input"
            placeholder="https://example.com"
            spellcheck="false"
            aria-label="链接地址"
            @keydown.enter.prevent="applyLink"
          />
          <label v-if="!nodeInfo || mediaType === 'imageBlock'" class="bubble-checkbox">
            <input v-model="linkNewWindow" type="checkbox" /> 在新窗口中打开
          </label>
          <div class="bubble-panel-actions">
            <button v-if="nodeInfo ? mediaType === 'imageBlock' && Boolean(nodeInfo.attrs.href) : state.link" type="button" class="bubble-link-remove" @mousedown.prevent @click="removeLink">移除</button>
            <button type="button" class="bubble-link-apply" @mousedown.prevent @click="applyLink">完成</button>
          </div>
        </template>

        <template v-else-if="menu === 'mediaMore'">
          <template v-if="mediaType === 'galleryBlock'">
            <p class="bubble-panel-title">每行图片数</p>
            <select class="bubble-select" :value="Number(nodeInfo?.attrs.groupSize) || 3" aria-label="每行图片数" @change="setNodeNumber('groupSize', $event, 1, 10)">
              <option v-for="count in 10" :key="count" :value="count">{{ count }} 张</option>
            </select>
            <p class="bubble-panel-title">布局</p>
            <select class="bubble-select" :value="String(nodeInfo?.attrs.layout || 'auto')" aria-label="图片集布局" @change="setNodeAttr('layout', inputValue($event))">
              <option value="auto">自适应比例</option>
              <option value="square">等比矩形</option>
            </select>
            <p class="bubble-panel-title">间距</p>
            <input class="bubble-number" type="number" min="4" max="64" :value="Number(nodeInfo?.attrs.gap ?? 8)" aria-label="图片间距" @change="setNodeNumber('gap', $event, 4, 64)" />
          </template>

          <template v-else-if="mediaType === 'embedBlock'">
            <p class="bubble-panel-title">嵌入高度（px）</p>
            <input class="bubble-number" type="number" min="120" max="1200" :value="Number(nodeInfo?.attrs.height) || 480" aria-label="嵌入高度" @change="setNodeNumber('height', $event, 120, 1200)" />
          </template>

          <template v-else>
            <p class="bubble-panel-title">{{ mediaType === 'imageBlock' ? '图片描述' : '媒体描述' }}</p>
            <input class="bubble-link-input" :value="String(nodeInfo?.attrs.caption ?? '')" placeholder="留空则不显示" aria-label="媒体描述" @change="setNodeAttr('caption', inputValue($event))" />
            <template v-if="mediaType === 'imageBlock'">
              <p class="bubble-panel-title">alt 文本</p>
              <input class="bubble-link-input" :value="String(nodeInfo?.attrs.alt ?? '')" placeholder="图片替代文本" aria-label="图片 alt 文本" @change="setNodeAttr('alt', inputValue($event))" />
            </template>
            <template v-if="mediaType === 'videoBlock' || mediaType === 'audioBlock'">
              <label class="bubble-checkbox"><input type="checkbox" :checked="Boolean(nodeInfo?.attrs.autoplay)" @change="setNodeChecked('autoplay', $event)" /> 自动播放（静音）</label>
              <label class="bubble-checkbox"><input type="checkbox" :checked="Boolean(nodeInfo?.attrs.loop)" @change="setNodeChecked('loop', $event)" /> 循环播放</label>
              <label v-if="mediaType === 'videoBlock'" class="bubble-checkbox"><input type="checkbox" :checked="nodeInfo?.attrs.controls !== false" @change="setNodeChecked('controls', $event)" /> 显示控制面板</label>
            </template>
          </template>
        </template>
      </div>
    </div>
  </Teleport>
</template>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue'
import type { Editor } from '@tiptap/core'
import { NodeSelection } from '@tiptap/pm/state'
import { CellSelection } from '@tiptap/pm/tables'
import {
  AlignCenter, AlignJustify, AlignLeft, AlignRight, Bold, ChevronDown, Code, Highlighter,
  Images, Italic, LayoutGrid, Link2, Merge, Palette, RemoveFormatting, SlidersHorizontal, Split,
  Strikethrough, Subscript, Superscript, TextQuote, Trash2, Underline,
} from 'lucide-vue-next'
import { showToast } from 'vant'
import type { EditorCommand, EditorToolbarState } from '../types'
import { normalizeLink } from '../lib/utils'

const props = defineProps<{ editor: Editor; state: EditorToolbarState }>()

const MEDIA_NODE_TYPES = new Set(['imageBlock', 'videoBlock', 'audioBlock', 'embedBlock', 'galleryBlock'])
const REPLACEABLE_TYPES = new Set(['imageBlock', 'videoBlock', 'audioBlock'])
const SIZE_TYPES = new Set(['imageBlock', 'videoBlock', 'embedBlock'])
/** 移动端底部常驻工具栏（52px）+ 外边距，浮动条固定在其上方。 */
const MOBILE_BOTTOM_GAP = 68

const root = ref<HTMLElement | null>(null)
const panel = ref<HTMLElement | null>(null)
const linkInput = ref<HTMLInputElement | null>(null)
const visible = ref(false)
const isMobile = ref(false)
const menu = ref<'type' | 'align' | 'imageAlign' | 'size' | 'color' | 'highlight' | 'link' | 'mediaMore' | null>(null)
const nodeInfo = ref<{ type: string; pos: number; attrs: Record<string, unknown> } | null>(null)
const cellSelection = ref(false)
const canMerge = ref(false)
const canSplit = ref(false)
const dismissed = ref(false)
const position = reactive({ left: 0, top: 0 })
const panelPosition = reactive({ left: 0, top: 0 })
const linkHref = ref('')
const linkNewWindow = ref(true)

const TEXT_COLORS = ['#18181b', '#dc2626', '#ea580c', '#ca8a04', '#16a34a', '#0891b2', '#2563eb', '#7c3aed', '#db2777', '#71717a']
const HIGHLIGHT_COLORS = ['#fef08a', '#bbf7d0', '#bae6fd', '#fbcfe8', '#ddd6fe', '#fed7aa', '#e5e7eb']

const headingOptions = [
  { value: 0, label: '正文' },
  { value: 1, label: '标题 1' },
  { value: 2, label: '标题 2' },
  { value: 3, label: '标题 3' },
  { value: 4, label: '标题 4' },
  { value: 5, label: '标题 5' },
  { value: 6, label: '标题 6' },
]
const alignOptions = [
  { value: 'alignLeft', label: '左对齐', icon: AlignLeft },
  { value: 'alignCenter', label: '居中', icon: AlignCenter },
  { value: 'alignRight', label: '右对齐', icon: AlignRight },
  { value: 'alignJustify', label: '两端对齐', icon: AlignJustify },
] as const
const imageAlignOptions = [
  { value: 'left', label: '左对齐', icon: AlignLeft },
  { value: 'center', label: '居中', icon: AlignCenter },
  { value: 'right', label: '右对齐', icon: AlignRight },
] as const
const sizeOptions = [
  { value: 'large', label: '大尺寸' },
  { value: 'medium', label: '中尺寸' },
  { value: 'small', label: '小尺寸' },
]

const mediaType = computed(() => (nodeInfo.value && MEDIA_NODE_TYPES.has(nodeInfo.value.type) ? nodeInfo.value.type : ''))
const canReplaceMedia = computed(() => Boolean(mediaType.value) && REPLACEABLE_TYPES.has(mediaType.value))
const supportsSize = computed(() => Boolean(mediaType.value) && SIZE_TYPES.has(mediaType.value))
const mediaLinkActive = computed(() => {
  if (!nodeInfo.value) return false
  return mediaType.value === 'imageBlock'
    ? Boolean(nodeInfo.value.attrs.href)
    : Boolean(nodeInfo.value.attrs.src)
})
const linkLabel = computed(() => (mediaType.value === 'imageBlock' ? '图片跳转链接' : '媒体链接'))
const headingLabel = computed(() => (props.state.heading ? `标题 ${props.state.heading}` : '正文'))
const alignmentIcon = computed(() => {
  if (props.state.alignCenter) return AlignCenter
  if (props.state.alignRight) return AlignRight
  if (props.state.alignJustify) return AlignJustify
  return AlignLeft
})
const imageAlignIcon = computed(() => {
  const align = nodeInfo.value?.attrs.align
  if (align === 'left') return AlignLeft
  if (align === 'right') return AlignRight
  return AlignCenter
})
const sizeLabel = computed(() => {
  const size = nodeInfo.value?.attrs.size
  if (size === 'small') return '小'
  if (size === 'medium') return '中'
  return '大'
})
const menuWidth = computed(() => {
  if (menu.value === 'type') return 176
  if (menu.value === 'link') return 300
  if (menu.value === 'mediaMore') return 240
  if (menu.value === 'color' || menu.value === 'highlight') return 220
  return 168
})

function isCoarsePointer(): boolean {
  return typeof window !== 'undefined'
    && typeof window.matchMedia === 'function'
    && window.matchMedia('(hover: none) and (pointer: coarse)').matches
}

function viewportHeight(): number {
  return window.visualViewport?.height ?? window.innerHeight
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), Math.max(min, max))
}

/** 根据当前选区重新计算是否显示、锚点以及节点信息。 */
function refresh(): void {
  const editor = props.editor
  const selection = editor.state.selection
  const isNode = selection instanceof NodeSelection
  const isCell = selection instanceof CellSelection
  const expanded = selection.from !== selection.to
  isMobile.value = isCoarsePointer()
  const mediaSelected = isNode && MEDIA_NODE_TYPES.has(selection.node.type.name)
  // 触摸设备只给媒体块弹出底部工具条，避免与系统选词菜单抢位置。
  if (dismissed.value || (!isNode && !isCell && !expanded) || (isMobile.value && !mediaSelected)) {
    visible.value = false
    menu.value = null
    return
  }
  cellSelection.value = isCell
  const nextType = isNode ? selection.node.type.name : ''
  // 选区从某个节点切到文本（或另一类节点）时收起旧面板，避免面板内容与当前选中对象不符。
  if (menu.value && nextType !== (nodeInfo.value?.type ?? '')) menu.value = null
  nodeInfo.value = isNode
    ? { type: selection.node.type.name, pos: selection.from, attrs: { ...selection.node.attrs } }
    : null
  canMerge.value = isCell && editor.can().mergeCells()
  canSplit.value = isCell && editor.can().splitCell()
  let anchor: { left: number; right: number; top: number; bottom: number }
  if (isNode) {
    const dom = editor.view.nodeDOM(selection.from)
    const rect = dom instanceof HTMLElement ? dom.getBoundingClientRect() : null
    anchor = rect ?? fallbackAnchor(selection.from)
  } else {
    const start = editor.view.coordsAtPos(selection.from)
    const end = editor.view.coordsAtPos(selection.to)
    anchor = {
      left: Math.min(start.left, end.left),
      right: Math.max(start.right, end.right),
      top: Math.min(start.top, end.top),
      bottom: Math.max(start.bottom, end.bottom),
    }
  }
  visible.value = true
  if (isMobile.value && mediaSelected) nextTick(() => placeMobile())
  else nextTick(() => place(anchor))
}

function fallbackAnchor(pos: number): { left: number; right: number; top: number; bottom: number } {
  const coords = props.editor.view.coordsAtPos(pos)
  return { left: coords.left, right: coords.right, top: coords.top, bottom: coords.bottom }
}

function place(anchor: { left: number; right: number; top: number; bottom: number }): void {
  const width = root.value?.offsetWidth ?? 420
  const height = root.value?.offsetHeight ?? 36
  const vw = window.innerWidth
  const vh = viewportHeight()
  let left: number
  if (cellSelection.value || !nodeInfo.value) left = anchor.left
  else left = (anchor.left + anchor.right) / 2 - width / 2
  left = clamp(left, 8, vw - width - 8)
  let top = anchor.top - height - 10
  if (top < 8) top = anchor.bottom + 10
  top = clamp(top, 8, vh - height - 8)
  position.left = Math.round(left)
  position.top = Math.round(top)
  if (menu.value) positionPanel()
}

/** 触摸设备把媒体块工具条固定在底部常驻工具栏上方，避免两排按钮重叠。 */
function placeMobile(): void {
  const vv = window.visualViewport
  const height = root.value?.offsetHeight ?? 40
  position.left = 8
  position.top = Math.round(clamp(
    (vv?.offsetTop ?? 0) + (vv?.height ?? window.innerHeight) - height - MOBILE_BOTTOM_GAP,
    8,
    window.innerHeight - height - 8,
  ))
  if (menu.value) positionPanel()
}

function panelHeight(): number {
  switch (menu.value) {
    case 'type': return 248
    case 'align': case 'imageAlign': return 152
    case 'size': return 122
    case 'color': case 'highlight': return 112
    case 'link': return 178
    case 'mediaMore': return 200
    default: return 140
  }
}

function positionPanel(): void {
  if (!menu.value) return
  const rootRect = root.value?.getBoundingClientRect()
  if (!rootRect) return
  const panelWidth = menuWidth.value
  const height = panel.value?.offsetHeight || panelHeight()
  const vw = window.innerWidth
  const vh = viewportHeight()
  let left = rootRect.left + rootRect.width / 2 - panelWidth / 2
  left = clamp(left, 8, vw - panelWidth - 8)
  let top = rootRect.bottom + 8
  if (top + height > vh - 8) top = Math.max(8, rootRect.top - height - 8)
  panelPosition.left = Math.round(left)
  panelPosition.top = Math.round(top)
}

function toggleMenu(next: typeof menu.value): void {
  menu.value = menu.value === next ? null : next
}

function openLinkMenu(): void {
  menu.value = 'link'
  if (nodeInfo.value) {
    const isImage = mediaType.value === 'imageBlock'
    linkHref.value = String((isImage ? nodeInfo.value.attrs.href : nodeInfo.value.attrs.src) ?? '')
    linkNewWindow.value = isImage ? (nodeInfo.value.attrs.hrefTarget ?? '_blank') !== '_self' : false
  } else {
    const attrs = props.editor.getAttributes('link')
    linkHref.value = String(attrs.href ?? '')
    linkNewWindow.value = attrs.target === '_blank'
  }
  nextTick(() => {
    positionPanel()
    linkInput.value?.focus()
    linkInput.value?.select()
  })
}

watch(menu, () => {
  if (!menu.value) return
  nextTick(() => positionPanel())
})

function closeMenu(): void {
  menu.value = null
}

function command(name: EditorCommand): void {
  const chain = props.editor.chain().focus()
  switch (name) {
    case 'bold': chain.toggleBold().run(); break
    case 'italic': chain.toggleItalic().run(); break
    case 'underline': chain.toggleUnderline().run(); break
    case 'strike': chain.toggleStrike().run(); break
    case 'highlight': chain.toggleHighlight().run(); break
    case 'inlineCode': chain.toggleCode().run(); break
    case 'quote': chain.toggleBlockquote().run(); break
    case 'clear': chain.unsetAllMarks().clearNodes().run(); break
    case 'superscript': chain.toggleSuperscript().run(); break
    case 'subscript': chain.toggleSubscript().run(); break
    case 'mergeCells': chain.mergeCells().run(); break
    case 'splitCell': chain.splitCell().run(); break
    case 'deleteRow': chain.deleteRow().run(); break
    case 'deleteColumn': chain.deleteColumn().run(); break
    case 'deleteTable': chain.deleteTable().run(); break
    default: break
  }
}

function run(action: () => void): void {
  closeMenu()
  action()
}

function setHeading(level: number): void {
  closeMenu()
  const chain = props.editor.chain().focus()
  if (level === 0) chain.setParagraph().run()
  else chain.setHeading({ level: level as 1 | 2 | 3 | 4 | 5 | 6 }).run()
}

function alignText(value: string): void {
  closeMenu()
  const align = value.replace('align', '').toLowerCase() as 'left' | 'center' | 'right' | 'justify'
  props.editor.chain().focus().setTextAlign(align).run()
}

function applyColor(color: string): void {
  const isHighlight = menu.value === 'highlight'
  closeMenu()
  if (isHighlight) {
    if (color) props.editor.chain().focus().setHighlight({ color }).run()
    else props.editor.chain().focus().unsetHighlight().run()
    return
  }
  if (color) props.editor.chain().focus().setColor(color).run()
  else props.editor.chain().focus().unsetColor().run()
}

/** 触摸设备不主动 focus，避免收起属性面板时弹出系统键盘。 */
function nodeChain() {
  return isCoarsePointer() ? props.editor.chain() : props.editor.chain().focus()
}

function updateNodeAttrs(attrs: Record<string, unknown>): void {
  const info = nodeInfo.value
  if (!info) return
  nodeChain().updateAttributes(info.type, attrs).run()
  nodeInfo.value = { ...info, attrs: { ...info.attrs, ...attrs } }
}

function chooseNodeOption(key: string, value: string): void {
  closeMenu()
  updateNodeAttrs({ [key]: value })
}

function inputValue(event: Event): string {
  return (event.target as HTMLInputElement).value
}

function setNodeAttr(key: string, value: string): void {
  updateNodeAttrs({ [key]: value })
}

function setNodeChecked(key: string, event: Event): void {
  updateNodeAttrs({ [key]: (event.target as HTMLInputElement).checked })
}

function setNodeNumber(key: string, event: Event, min: number, max: number): void {
  const raw = Number((event.target as HTMLInputElement).value)
  updateNodeAttrs({ [key]: Math.min(max, Math.max(min, Number.isNaN(raw) ? min : raw)) })
}

function replaceMedia(): void {
  const info = nodeInfo.value
  if (!info) return
  closeMenu()
  const storage = props.editor.storage[info.type] as { openLibrary?: (position: number) => void } | undefined
  storage?.openLibrary?.(info.pos)
}

function addGalleryImages(): void {
  const info = nodeInfo.value
  if (!info) return
  closeMenu()
  props.editor.storage.galleryBlock.openLibrary(info.pos)
}

function removeNode(): void {
  closeMenu()
  props.editor.chain().focus().deleteSelection().run()
}

function applyLink(): void {
  const href = normalizeLink(linkHref.value)
  if (!href) {
    showToast('请输入有效的链接地址')
    return
  }
  if (nodeInfo.value) {
    if (mediaType.value === 'imageBlock') {
      updateNodeAttrs({
        href,
        hrefTarget: linkNewWindow.value ? '_blank' : '_self',
      })
    } else {
      updateNodeAttrs({ src: href })
    }
    closeMenu()
    return
  }
  const target = linkNewWindow.value ? '_blank' : null
  const rel = linkNewWindow.value ? 'noopener noreferrer' : null
  const chain = props.editor.chain().focus()
  if (props.state.link) chain.extendMarkRange('link').setLink({ href, target, rel }).run()
  else chain.setLink({ href, target, rel }).run()
  closeMenu()
}

function removeLink(): void {
  if (nodeInfo.value) {
    updateNodeAttrs({ href: '' })
  } else {
    props.editor.chain().focus().extendMarkRange('link').unsetLink().run()
  }
  closeMenu()
}

function onSelectionUpdate(): void {
  dismissed.value = false
  refresh()
}

function onDocumentMouseDown(event: MouseEvent): void {
  if (!visible.value) return
  const target = event.target as Node | null
  if (!target) return
  if (root.value?.contains(target)) return
  if (props.editor.view.dom.contains(target)) return
  dismissed.value = true
  visible.value = false
  menu.value = null
}

function onKeydown(event: KeyboardEvent): void {
  if (event.key !== 'Escape') return
  if (menu.value) {
    menu.value = null
    return
  }
  if (visible.value) {
    dismissed.value = true
    visible.value = false
  }
}

function onScrollOrResize(): void {
  isMobile.value = isCoarsePointer()
  if (!visible.value) return
  refresh()
}

function onEditorContextMenu(): void {
  // 右键菜单出现时收起浮动工具条，避免两个浮层叠在一起。
  dismissed.value = true
  visible.value = false
  menu.value = null
}

onMounted(() => {
  props.editor.on('selectionUpdate', onSelectionUpdate)
  props.editor.on('transaction', refresh)
  props.editor.on('update', refresh)
  props.editor.view.dom.addEventListener('contextmenu', onEditorContextMenu)
  document.addEventListener('mousedown', onDocumentMouseDown, true)
  document.addEventListener('keydown', onKeydown)
  document.addEventListener('scroll', onScrollOrResize, { capture: true, passive: true })
  window.addEventListener('resize', onScrollOrResize)
  window.visualViewport?.addEventListener('resize', onScrollOrResize)
  window.visualViewport?.addEventListener('scroll', onScrollOrResize)
})

onBeforeUnmount(() => {
  props.editor.off('selectionUpdate', onSelectionUpdate)
  props.editor.off('transaction', refresh)
  props.editor.off('update', refresh)
  props.editor.view.dom.removeEventListener('contextmenu', onEditorContextMenu)
  document.removeEventListener('mousedown', onDocumentMouseDown, true)
  document.removeEventListener('keydown', onKeydown)
  document.removeEventListener('scroll', onScrollOrResize, { capture: true })
  window.removeEventListener('resize', onScrollOrResize)
  window.visualViewport?.removeEventListener('resize', onScrollOrResize)
  window.visualViewport?.removeEventListener('scroll', onScrollOrResize)
})
</script>

<style scoped>
.bubble-bar {
  position: fixed;
  z-index: 65;
  display: flex;
  max-width: calc(100vw - 16px);
  align-items: center;
  border: 1px solid #e4e4e7;
  border-radius: 11px;
  background: #fff;
  box-shadow: 0 8px 24px rgb(24 24 27 / 12%);
  animation: bubble-in 120ms ease-out;
}

.bubble-bar-mobile {
  width: calc(100vw - 16px);
}

.bubble-scroll {
  display: flex;
  min-width: 0;
  align-items: center;
  gap: 1px;
  overflow-x: auto;
  padding: 3px;
}

.bubble-button {
  display: flex;
  height: 30px;
  min-width: 30px;
  flex-shrink: 0;
  align-items: center;
  justify-content: center;
  gap: 2px;
  border-radius: 7px;
  padding: 0 5px;
  color: #52525b;
  font-size: 11px;
  font-weight: 500;
  transition: background 120ms ease, color 120ms ease;
}

.bubble-button:hover:not(:disabled) {
  background: #f4f4f5;
  color: #18181b;
}

.bubble-button:disabled {
  opacity: 0.35;
}

.bubble-wide {
  padding: 0 8px;
}

.bubble-active {
  background: #18181b;
  color: #fff;
}

.bubble-active:hover {
  background: #18181b;
  color: #fff;
}

.bubble-danger {
  color: #dc2626;
}

.bubble-danger:hover {
  background: #fef2f2;
  color: #dc2626;
}

.bubble-divider {
  width: 1px;
  height: 18px;
  margin: 0 3px;
  flex-shrink: 0;
  background: #e4e4e7;
}

.bubble-color-dot {
  width: 12px;
  height: 2px;
  border-radius: 999px;
}

.bubble-label-text {
  padding: 0 6px;
  color: #a1a1aa;
  font-size: 10px;
  font-weight: 600;
}

.bubble-panel {
  position: fixed;
  z-index: 66;
  max-height: min(70vh, 420px);
  overflow-y: auto;
  padding: 5px;
  border: 1px solid #e4e4e7;
  border-radius: 10px;
  background: #fff;
  box-shadow: 0 12px 32px rgb(24 24 27 / 16%);
}

.bubble-panel-title {
  padding: 4px 8px 6px;
  color: #71717a;
  font-size: 10px;
  font-weight: 600;
}

.bubble-option {
  display: flex;
  width: 100%;
  height: 30px;
  align-items: center;
  gap: 6px;
  border-radius: 7px;
  padding: 0 8px;
  color: #52525b;
  font-size: 11px;
}

.bubble-option:hover {
  background: #f4f4f5;
  color: #18181b;
}

.bubble-option-active {
  background: #f4f4f5;
  color: #18181b;
  font-weight: 600;
}

.bubble-option-reset {
  justify-content: center;
  color: #a1a1aa;
  font-size: 10px;
}

.bubble-colors {
  display: grid;
  grid-template-columns: repeat(6, 1fr);
  gap: 5px;
  padding: 4px;
}

.bubble-swatch {
  height: 24px;
  border: 1px solid rgb(0 0 0 / 8%);
  border-radius: 6px;
}

.bubble-link-input,
.bubble-select,
.bubble-number {
  width: calc(100% - 10px);
  height: 32px;
  margin: 0 5px;
  border: 1px solid #e4e4e7;
  border-radius: 7px;
  padding: 0 8px;
  background: #fff;
  color: #27272a;
  font-size: 11px;
  outline: none;
}

.bubble-link-input:focus,
.bubble-select:focus,
.bubble-number:focus {
  border-color: #a1a1aa;
}

.bubble-checkbox {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 8px 9px 4px;
  color: #71717a;
  font-size: 10px;
}

.bubble-panel-actions {
  display: flex;
  justify-content: flex-end;
  gap: 6px;
  padding: 6px 5px 2px;
}

.bubble-link-remove {
  height: 28px;
  border-radius: 7px;
  padding: 0 8px;
  color: #dc2626;
  font-size: 10px;
}

.bubble-link-remove:hover {
  background: #fef2f2;
}

.bubble-link-apply {
  height: 28px;
  border-radius: 7px;
  background: #18181b;
  padding: 0 12px;
  color: #fff;
  font-size: 10px;
  font-weight: 500;
}

@keyframes bubble-in {
  from { opacity: 0; }
  to { opacity: 1; }
}
</style>
