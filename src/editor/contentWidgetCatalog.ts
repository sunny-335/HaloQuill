/**
 * 「文章组件」（plugin-content-widgets）的组件目录。
 *
 * 插件在文章中输出的是自定义元素（xhhao-com-*）+ 属性 + 内部 HTML，
 * 编辑器只需要原样解析、保存这些标签，同时为作者提供可编辑的属性表单。
 * 这里集中维护标签名、默认值与可编辑字段，供节点、选择器和编辑弹窗复用。
 */

export type ContentWidgetKind = 'block' | 'inline'
export type ContentWidgetFieldType = 'text' | 'textarea' | 'select' | 'checkbox'

export interface ContentWidgetOption {
  value: string
  label: string
}

export interface ContentWidgetField {
  name: string
  label: string
  type: ContentWidgetFieldType
  options?: ContentWidgetOption[]
  placeholder?: string
}

/** 列表类组件的子项配置：聊天消息、标签页、步骤、时间线等都按「一项一条」编辑。 */
export interface ContentWidgetListConfig {
  /** 子项标签，如 xhhao-com-chat-item。 */
  childTag: string
  /** 子项外层容器标签（如 ul）；为空表示直接把子项拼在一起。 */
  wrapperTag?: string
  /** 新建子项时的默认属性。 */
  defaults?: Record<string, string>
  /** 新建子项时的默认内容。 */
  contentDefault?: string
  /** 子项可编辑字段。 */
  fields: ContentWidgetField[]
  contentLabel?: string
  contentPlaceholder?: string
  /** 把子项字段同步成父元素属性（如标签页的 tabs）。 */
  syncAttribute?: {
    attribute: string
    field: string
    separator?: string
  }
}

export interface ContentWidgetDefinition {
  tag: string
  title: string
  category: string
  kind: ContentWidgetKind
  description: string
  attributes: Record<string, string>
  /** 插入时的默认内部 HTML；为空表示组件没有正文。 */
  innerHTML?: string
  /** 正文输入框标题，只有带正文的组件才显示。 */
  contentLabel?: string
  contentPlaceholder?: string
  fields: ContentWidgetField[]
  /** 列表类组件的子项配置，存在时编辑弹窗按子项逐条编辑。 */
  list?: ContentWidgetListConfig
  /** 子元素标签：只在解析旧文章时识别，不出现在组件选择器里。 */
  nested?: boolean
}

const options = (...pairs: [string, string][]): ContentWidgetOption[] => pairs.map(([value, label]) => ({ value, label }))

const STATUS_OPTIONS = options(
  ['tip', '提示'], ['info', '信息'], ['question', '问题'], ['warning', '警告'], ['error', '错误'],
)

const ADMONITION_OPTIONS = options(
  ['tip', '提醒'], ['info', '信息'], ['warning', '警告'], ['danger', '危险'], ['success', '成功'],
  ['question', '问题'], ['example', '示例'], ['quote', '引用'], ['bug', 'Bug'],
)

const RESULT_OPTIONS = options(['success', '成功'], ['info', '信息'], ['warning', '警告'], ['error', '错误'])

const NOTE_COLOR_OPTIONS = options(
  ['yellow', '黄色'], ['green', '绿色'], ['blue', '蓝色'], ['pink', '粉色'], ['purple', '紫色'],
)

const BADGE_STATUS_OPTIONS = options(
  ['info', '默认'], ['success', '成功'], ['warning', '警告'], ['error', '错误'],
)

const BUTTON_TYPE_OPTIONS = options(['primary', '主要'], ['secondary', '次要'], ['ghost', '幽灵'])

const TARGET_OPTIONS = options(['_self', '当前窗口'], ['_blank', '新窗口'])

const APPEARANCE_OPTIONS = options(
  ['auto', '跟随博客主题'], ['light', '始终浅色'], ['dark', '始终暗色'],
  ['custom', '自定义'], ['', '保持当前配色（旧内容）'],
)

const LINK_CARD_PRESET_OPTIONS = options(
  ['github', 'GitHub'], ['bilibili', 'Bilibili'], ['behance', 'Behance'], ['xiaohongshu', '小红书'],
  ['xinpianchang', '新片场'], ['dribbble', 'Dribbble'], ['artstation', 'ArtStation'],
  ['pinterest', 'Pinterest'], ['website', '官方网站'], ['docs', '文档中心'], ['download', '下载页面'],
  ['tools', '在线工具'], ['game', '游戏页面'], ['community', '社区论坛'], ['feedback', '问题反馈'],
)

const ACTION_BUTTON_PRESET_OPTIONS = options(
  ['blue-gradient', '渐变 · 经典蓝'], ['ocean-gradient', '渐变 · 海洋蓝'], ['violet-gradient', '渐变 · 紫罗兰'],
  ['aurora-gradient', '渐变 · 极光'], ['sunset-gradient', '渐变 · 日落橙'], ['rose-gradient', '渐变 · 玫瑰红'],
  ['blue-solid', '纯色 · 蓝'], ['green-solid', '纯色 · 绿'], ['red-solid', '纯色 · 红'], ['dark-solid', '纯色 · 深灰'],
)

const ACTION_BUTTON_SHAPE_OPTIONS = options(['square', '小圆角'], ['rounded', '圆角'], ['pill', '胶囊'])

const ICON_POSITION_OPTIONS = options(['none', '不显示'], ['before', '文字前'], ['after', '文字后'])

const ICON_NAME_OPTIONS = options(
  ['', '跟随默认'], ['info', '信息'], ['lightbulb', '灯泡'], ['alert-triangle', '警告三角'],
  ['alert-circle', '警告圆形'], ['check-circle', '勾选'], ['help-circle', '问号'], ['x-circle', '叉号'],
  ['bug', 'Bug'], ['quote', '引用'], ['flask-conical', '实验'], ['copy', '复制'], ['play', '播放'],
  ['file-text', '文档'], ['image', '图片'], ['book-open', '书本'], ['external-link', '外链'],
  ['link', '链接'], ['sparkles', '闪光'], ['rocket', '火箭'], ['heart', '爱心'], ['star', '星标'],
)

const text = (name: string, label: string, placeholder?: string): ContentWidgetField => (
  { name, label, type: 'text', placeholder }
)
const textarea = (name: string, label: string, placeholder?: string): ContentWidgetField => (
  { name, label, type: 'textarea', placeholder }
)
const select = (name: string, label: string, opts: ContentWidgetOption[]): ContentWidgetField => (
  { name, label, type: 'select', options: opts }
)
const checkbox = (name: string, label: string): ContentWidgetField => ({ name, label, type: 'checkbox' })

export const CONTENT_WIDGETS: ContentWidgetDefinition[] = [
  /* ---------------- 提示 ---------------- */
  {
    tag: 'xhhao-com-alert',
    title: '提示框',
    category: '提示',
    kind: 'block',
    description: '带状态图标和标题的内容提示。',
    attributes: { type: 'tip', title: '提醒' },
    innerHTML: '这里写提示内容。',
    contentLabel: '正文',
    contentPlaceholder: '这里写提示内容。',
    fields: [
      select('type', '状态', STATUS_OPTIONS),
      text('title', '标题', '提醒'),
      textarea('icon', '自定义图标', 'SVG 字符串或图片 URL'),
    ],
  },
  {
    tag: 'xhhao-com-admonition',
    title: '增强提示框',
    category: '提示',
    kind: 'block',
    description: '支持折叠、配色和图标的提示框。',
    attributes: {
      type: 'success', 'show-title': 'true', collapsible: 'false', 'default-open': 'true', appearance: 'auto',
    },
    innerHTML: '这里写提示内容。',
    contentLabel: '正文（支持 Markdown）',
    contentPlaceholder: '支持标题、列表、链接、引用、代码块等 Markdown 语法',
    fields: [
      select('type', '类型', ADMONITION_OPTIONS),
      select('appearance', '外观模式', APPEARANCE_OPTIONS),
      text('title', '自定义标题', '留空时跟随类型'),
      checkbox('show-title', '显示标题'),
      checkbox('collapsible', '允许折叠'),
      checkbox('default-open', '默认展开'),
      text('accent-color', '强调色', '留空时跟随类型'),
      text('background-color', '背景色', '留空时跟随类型'),
      text('text-color', '文字色', '留空时跟随类型'),
      select('icon-name', '常用图标', ICON_NAME_OPTIONS),
      text('icon', '自定义图标', 'SVG、Emoji 或图片 URL'),
    ],
  },
  {
    tag: 'xhhao-com-quote',
    title: '引用',
    category: '提示',
    kind: 'block',
    description: '用于醒目展示引用或摘录。',
    attributes: {},
    innerHTML: '保持清醒，保持热爱。',
    contentLabel: '引用内容',
    fields: [text('icon', '图标', '可填 SVG、图片 URL 或字符')],
  },
  {
    tag: 'xhhao-com-note',
    title: '便签',
    category: '提示',
    kind: 'block',
    description: '纸条式重点记录。',
    attributes: { color: 'yellow' },
    innerHTML: '这里写便签内容。',
    contentLabel: '便签内容',
    fields: [select('color', '颜色', NOTE_COLOR_OPTIONS), checkbox('rotate', '旋转')],
  },
  {
    tag: 'xhhao-com-result',
    title: '结果',
    category: '提示',
    kind: 'block',
    description: '展示操作结果或阶段结论。',
    attributes: { type: 'success', title: '完成' },
    innerHTML: '这里写结果说明。',
    contentLabel: '结果说明',
    fields: [select('type', '状态', RESULT_OPTIONS), text('title', '标题', '完成')],
  },

  /* ---------------- 布局 ---------------- */
  {
    tag: 'xhhao-com-tab',
    title: '标签页',
    category: '布局',
    kind: 'block',
    description: '将内容切分到多个页签中。',
    attributes: { tabs: '介绍,示例', active: '1' },
    innerHTML: '<xhhao-com-tab-panel>这里写第一个标签页内容。</xhhao-com-tab-panel><xhhao-com-tab-panel>这里写第二个标签页内容。</xhhao-com-tab-panel>',
    contentLabel: '面板 HTML',
    contentPlaceholder: '每个 <xhhao-com-tab-panel> 是一个页签，标签名由 tabs 属性用英文逗号分隔',
    fields: [
      text('active', '默认激活序号', '1'),
      checkbox('center', '居中显示'),
    ],
    list: {
      childTag: 'xhhao-com-tab-panel',
      contentDefault: '这里写标签页内容。',
      fields: [text('title', '页签名称', '介绍')],
      contentLabel: '面板内容',
      syncAttribute: { attribute: 'tabs', field: 'title', separator: ',' },
    },
  },
  {
    tag: 'xhhao-com-tab-panel',
    title: '标签页面板',
    category: '布局',
    kind: 'block',
    description: '标签页内的单个面板。',
    attributes: {},
    innerHTML: '这里写标签页内容。',
    contentLabel: '面板内容',
    fields: [],
    nested: true,
  },
  {
    tag: 'xhhao-com-folding',
    title: '折叠面板',
    category: '布局',
    kind: 'block',
    description: '默认收起一段补充内容。',
    attributes: { title: '展开查看更多' },
    innerHTML: '这里写折叠内容。',
    contentLabel: '折叠内容',
    fields: [text('title', '标题', '展开查看更多'), checkbox('open', '默认展开')],
  },
  {
    tag: 'xhhao-com-split',
    title: '分栏',
    category: '布局',
    kind: 'block',
    description: '把内容横向拆成多个栏。',
    attributes: { cols: '2', gap: '1rem' },
    innerHTML: '<div>左侧内容</div><div>右侧内容</div>',
    contentLabel: '分栏 HTML',
    contentPlaceholder: '每个 <div> 是一栏',
    fields: [text('cols', '列数', '2'), text('gap', '间距', '1rem')],
    list: {
      childTag: 'div',
      contentDefault: '这里写这一栏的内容。',
      fields: [],
      contentLabel: '栏目内容',
    },
  },
  {
    tag: 'xhhao-com-stepper',
    title: '步骤',
    category: '布局',
    kind: 'block',
    description: '展示流程步骤。',
    attributes: {},
    innerHTML: '<xhhao-com-step title="第一步">说明第一步要做什么。</xhhao-com-step><xhhao-com-step title="第二步">说明第二步要做什么。</xhhao-com-step>',
    contentLabel: '步骤 HTML',
    contentPlaceholder: '每个 <xhhao-com-step title="标题"> 是一个步骤',
    fields: [],
    list: {
      childTag: 'xhhao-com-step',
      contentDefault: '说明这个步骤要做什么。',
      fields: [text('title', '步骤标题', '第一步')],
      contentLabel: '步骤说明',
    },
  },
  {
    tag: 'xhhao-com-step',
    title: '步骤项',
    category: '布局',
    kind: 'block',
    description: '步骤内的单个节点。',
    attributes: { title: '第一步' },
    innerHTML: '说明这个步骤要做什么。',
    contentLabel: '说明',
    fields: [text('title', '标题', '第一步')],
    nested: true,
  },
  {
    tag: 'xhhao-com-timeline',
    title: '时间线',
    category: '布局',
    kind: 'block',
    description: '按时间顺序展示事件。',
    attributes: {},
    innerHTML: '<xhhao-com-timeline-item time="09:00">开始准备。</xhhao-com-timeline-item><xhhao-com-timeline-item time="10:30">完成关键节点。</xhhao-com-timeline-item>',
    contentLabel: '时间线 HTML',
    contentPlaceholder: '每个 <xhhao-com-timeline-item time="时间"> 是一个节点',
    fields: [],
    list: {
      childTag: 'xhhao-com-timeline-item',
      contentDefault: '这里写事件内容。',
      fields: [text('time', '时间', '09:00')],
      contentLabel: '事件内容',
    },
  },
  {
    tag: 'xhhao-com-timeline-item',
    title: '时间线节点',
    category: '布局',
    kind: 'block',
    description: '时间线内的单个事件。',
    attributes: { time: '现在' },
    innerHTML: '这里写事件内容。',
    contentLabel: '事件内容',
    fields: [text('time', '时间', '09:00')],
    nested: true,
  },
  {
    tag: 'xhhao-com-card-list',
    title: '卡片列表',
    category: '布局',
    kind: 'block',
    description: '把列表内容呈现为卡片网格。',
    attributes: {},
    innerHTML: '<ul><li>卡片一</li><li>卡片二</li><li>卡片三</li></ul>',
    contentLabel: '列表 HTML',
    contentPlaceholder: '使用 <ul><li>…</li></ul> 书写卡片',
    fields: [],
    list: {
      childTag: 'li',
      wrapperTag: 'ul',
      contentDefault: '这里写卡片内容。',
      fields: [],
      contentLabel: '卡片内容',
    },
  },
  {
    tag: 'xhhao-com-link-card',
    title: '外链卡片',
    category: '布局',
    kind: 'block',
    description: '带常用网站预设的静态外部链接卡片。',
    attributes: {
      preset: 'website', href: 'https://example.com', target: '_blank', 'show-image': 'false', 'auto-metadata': 'true',
    },
    fields: [
      select('preset', '常用预设', LINK_CARD_PRESET_OPTIONS),
      select('appearance', '外观模式', APPEARANCE_OPTIONS),
      select('target', '打开方式', TARGET_OPTIONS),
      text('label', '顶部标签', '留空时跟随预设'),
      text('title', '标题', '留空时跟随预设'),
      textarea('description', '说明', '留空时跟随预设'),
      text('href', '链接', 'https://example.com'),
      checkbox('auto-metadata', '链接变化后自动读取'),
      text('accent-color', '强调色'),
      text('background-color', '背景色'),
      text('text-color', '文字色'),
      checkbox('show-image', '显示右侧预览图'),
      text('image', '预览图 URL'),
      select('icon-name', '常用图标', ICON_NAME_OPTIONS),
      text('icon', '自定义图标', 'SVG、Emoji 或图片 URL'),
    ],
  },
  {
    tag: 'xhhao-com-compare',
    title: '对比',
    category: '布局',
    kind: 'block',
    description: '并排展示前后或左右内容。',
    attributes: { 'left-title': '之前', 'right-title': '之后', left: '之前的内容', right: '之后的内容' },
    fields: [
      text('left-title', '左侧标题', '之前'),
      text('right-title', '右侧标题', '之后'),
      textarea('left', '左侧内容', '之前的内容'),
      textarea('right', '右侧内容', '之后的内容'),
    ],
  },

  /* ---------------- 代码 ---------------- */
  {
    tag: 'xhhao-com-copy',
    title: '复制命令',
    category: '代码',
    kind: 'block',
    description: '可一键复制的命令行片段。',
    attributes: { prompt: '$' },
    innerHTML: 'pnpm install',
    contentLabel: '命令',
    contentPlaceholder: 'pnpm install',
    fields: [text('prompt', '提示符', '$')],
  },
  {
    tag: 'xhhao-com-command-group',
    title: '命令组',
    category: '代码',
    kind: 'block',
    description: '展示多条命令并支持整体复制。',
    attributes: { title: '部署命令' },
    innerHTML: '<xhhao-com-command prompt="$">pnpm install</xhhao-com-command><xhhao-com-command prompt="$">pnpm build</xhhao-com-command>',
    contentLabel: '命令 HTML',
    contentPlaceholder: '每个 <xhhao-com-command prompt="$"> 是一条命令',
    fields: [text('title', '标题', '部署命令')],
    list: {
      childTag: 'xhhao-com-command',
      defaults: { prompt: '$' },
      contentDefault: 'pnpm install',
      fields: [text('prompt', '提示符', '$')],
      contentLabel: '命令',
      contentPlaceholder: 'pnpm install',
    },
  },
  {
    tag: 'xhhao-com-key',
    title: '快捷键',
    category: '代码',
    kind: 'inline',
    description: '展示键盘按键或组合键。',
    attributes: { cmd: 'true', code: 'K' },
    fields: [
      text('text', '显示文本', '⌘K'),
      checkbox('cmd', 'Command'),
      checkbox('shift', 'Shift'),
      checkbox('alt', 'Alt'),
      checkbox('ctrl', 'Ctrl'),
      text('code', '按键', 'K'),
    ],
  },

  /* ---------------- 展示 ---------------- */
  {
    tag: 'xhhao-com-chat',
    title: '聊天',
    category: '展示',
    kind: 'block',
    description: 'QQ 风格对话内容。',
    attributes: {},
    innerHTML: '<xhhao-com-chat-item name="小明" avatar="">你好呀。</xhhao-com-chat-item><xhhao-com-chat-item name="我" self>欢迎使用文章组件。</xhhao-com-chat-item>',
    contentLabel: '消息 HTML',
    contentPlaceholder: '每个 <xhhao-com-chat-item name="昵称"> 是一条消息',
    fields: [],
    list: {
      childTag: 'xhhao-com-chat-item',
      defaults: { name: '我' },
      contentDefault: '这里写消息内容。',
      fields: [
        text('name', '昵称', '小明'),
        text('avatar', '头像 URL', 'https://...'),
        text('badge', '徽标', '作者'),
        checkbox('self', '自己'),
        checkbox('system', '系统消息'),
      ],
      contentLabel: '消息内容',
      contentPlaceholder: '这里写消息内容。',
    },
  },
  {
    tag: 'xhhao-com-chat-item',
    title: '聊天消息',
    category: '展示',
    kind: 'block',
    description: '聊天组件内的单条消息。',
    attributes: { name: '我' },
    innerHTML: '这里写消息内容。',
    contentLabel: '消息内容',
    fields: [
      text('name', '昵称', '小明'),
      text('avatar', '头像 URL', 'https://...'),
      text('badge', '徽标', '作者'),
      checkbox('self', '自己'),
      checkbox('system', '系统消息'),
    ],
    nested: true,
  },
  {
    tag: 'xhhao-com-pic',
    title: '图片',
    category: '展示',
    kind: 'block',
    description: '带说明文字的图片。',
    attributes: { src: '', caption: '图片说明' },
    fields: [
      text('src', '图片地址', 'https://picsum.photos/960/540'),
      text('caption', '说明文字', '图片说明'),
      text('alt', '替代文本', '图片'),
      text('width', '宽度', '100%'),
      text('height', '高度', 'auto'),
    ],
  },
  {
    tag: 'xhhao-com-pdf',
    title: 'PDF 预览',
    category: '展示',
    kind: 'block',
    description: '嵌入并预览 PDF 文件。',
    attributes: { src: '', title: 'PDF 文档' },
    fields: [
      text('src', 'PDF 地址', 'https://example.com/document.pdf'),
      text('title', '标题', 'PDF 文档'),
      text('width', '宽度', '100%'),
      text('height', '高度', '500px'),
    ],
  },
  {
    tag: 'xhhao-com-bilibili',
    title: '哔哩哔哩视频',
    category: '展示',
    kind: 'block',
    description: '嵌入哔哩哔哩视频播放器。',
    attributes: { bvid: '', title: '视频标题' },
    fields: [
      text('bvid', 'BV 号', 'BV1xx411c7mD'),
      text('aid', 'AV 号', '与 BV 号二选一'),
      text('title', '标题', '视频标题'),
      text('page', '分 P', '1'),
      checkbox('autoplay', '自动播放'),
      text('width', '宽度', '100%'),
      text('height', '高度', '默认 16:9'),
    ],
  },
  {
    tag: 'xhhao-com-progress',
    title: '进度条',
    category: '展示',
    kind: 'block',
    description: '展示百分比或任务进度。',
    attributes: { value: '70', max: '100', label: '进度' },
    fields: [
      text('label', '标签', '进度'),
      text('value', '当前值', '70'),
      text('max', '最大值', '100'),
      text('color', '颜色', '#3b82f6'),
    ],
  },
  {
    tag: 'xhhao-com-task-list',
    title: '任务清单',
    category: '展示',
    kind: 'block',
    description: '展示已完成和待完成事项。',
    attributes: {},
    innerHTML: '<xhhao-com-task checked>已完成事项</xhhao-com-task><xhhao-com-task>待完成事项</xhhao-com-task>',
    contentLabel: '任务 HTML',
    contentPlaceholder: '每个 <xhhao-com-task> 是一项任务，勾选状态用 checked 属性',
    fields: [],
    list: {
      childTag: 'xhhao-com-task',
      contentDefault: '待完成事项',
      fields: [checkbox('checked', '已完成')],
      contentLabel: '任务内容',
    },
  },
  {
    tag: 'xhhao-com-task',
    title: '任务项',
    category: '展示',
    kind: 'inline',
    description: '任务清单内的单项任务。',
    attributes: {},
    innerHTML: '待完成事项',
    contentLabel: '任务内容',
    fields: [checkbox('checked', '已完成')],
    nested: true,
  },
  {
    tag: 'xhhao-com-command',
    title: '命令',
    category: '代码',
    kind: 'inline',
    description: '命令组内的单条命令。',
    attributes: { prompt: '$' },
    innerHTML: 'pnpm install',
    contentLabel: '命令',
    fields: [text('prompt', '提示符', '$')],
    nested: true,
  },
  {
    tag: 'xhhao-com-button',
    title: '按钮',
    category: '展示',
    kind: 'inline',
    description: '行内按钮链接。',
    attributes: { href: 'https://www.halo.run', target: '_blank' },
    innerHTML: '访问链接',
    contentLabel: '按钮文本',
    fields: [
      select('type', '类型', BUTTON_TYPE_OPTIONS),
      text('href', '链接', 'https://www.halo.run'),
      select('target', '打开方式', TARGET_OPTIONS),
      textarea('icon', '图标', 'SVG 字符串或图片 URL'),
    ],
  },
  {
    tag: 'xhhao-com-status',
    title: '状态',
    category: '展示',
    kind: 'inline',
    description: '展示轻量状态值。',
    attributes: { label: '状态', type: 'success' },
    innerHTML: '正常',
    contentLabel: '状态值',
    fields: [
      text('label', '标签', '状态'),
      select('type', '状态', BADGE_STATUS_OPTIONS),
      text('color', '自定义颜色', '#2fb579'),
    ],
  },
  {
    tag: 'xhhao-com-badge',
    title: '徽标',
    category: '展示',
    kind: 'inline',
    description: '行内短标签。',
    attributes: { type: 'info' },
    innerHTML: 'Beta',
    contentLabel: '徽标文本',
    fields: [
      select('type', '类型', BADGE_STATUS_OPTIONS),
      text('color', '自定义颜色', '#2f8df4'),
      checkbox('outline', '描边'),
    ],
  },
  {
    tag: 'xhhao-com-action-button',
    title: '增强按钮',
    category: '展示',
    kind: 'inline',
    description: '可配置配色、圆角和图标的行内按钮。',
    attributes: {
      href: 'https://example.com', target: '_blank', shape: 'square', preset: 'blue-solid',
      'text-color': '#ffffff', 'icon-name': 'external-link', 'icon-position': 'after', appearance: 'auto',
    },
    innerHTML: '前往访问',
    contentLabel: '按钮文字',
    fields: [
      select('preset', '配色预设', ACTION_BUTTON_PRESET_OPTIONS),
      select('appearance', '外观模式', APPEARANCE_OPTIONS),
      select('shape', '圆角', ACTION_BUTTON_SHAPE_OPTIONS),
      select('target', '打开方式', TARGET_OPTIONS),
      text('href', '链接', 'https://example.com'),
      text('gradient-start', '渐变起始色'),
      text('gradient-end', '渐变结束色'),
      text('text-color', '文字与图标色'),
      select('icon-position', '图标位置', ICON_POSITION_OPTIONS),
      select('icon-name', '常用图标', ICON_NAME_OPTIONS),
      text('icon', '自定义图标'),
    ],
  },

  /* ---------------- 行内 ---------------- */
  {
    tag: 'xhhao-com-tip',
    title: '悬浮提示',
    category: '行内',
    kind: 'inline',
    description: '鼠标悬浮时显示补充说明。',
    attributes: { tip: '这里是提示内容' },
    innerHTML: '提示文本',
    contentLabel: '触发文本',
    fields: [text('tip', '悬浮提示', '这里是提示内容')],
  },
  {
    tag: 'xhhao-com-blur',
    title: '模糊文本',
    category: '行内',
    kind: 'inline',
    description: '鼠标悬浮后显示隐藏内容。',
    attributes: {},
    innerHTML: '隐藏内容',
    contentLabel: '隐藏内容',
    fields: [],
  },
  {
    tag: 'xhhao-com-annotation',
    title: '批注',
    category: '行内',
    kind: 'inline',
    description: '给行内文本加小注释。',
    attributes: { note: '说明' },
    innerHTML: '需要批注的文本',
    contentLabel: '正文',
    fields: [text('note', '批注', '说明')],
  },
  {
    tag: 'xhhao-com-emoji-clock',
    title: '表情时钟',
    category: '行内',
    kind: 'inline',
    description: '显示随时间变化的时钟表情。',
    attributes: {},
    fields: [],
  },
  {
    tag: 'xhhao-com-reading-time',
    title: '阅读时间',
    category: '行内',
    kind: 'inline',
    description: '展示估算阅读时间。',
    attributes: { words: '1200' },
    fields: [
      text('label', '标签', '阅读时间'),
      text('words', '字数', '1200'),
      text('minutes', '分钟'),
    ],
  },
]

const definitionMap = new Map(CONTENT_WIDGETS.map((definition) => [definition.tag, definition]))

export function findContentWidget(tag: string): ContentWidgetDefinition | undefined {
  return definitionMap.get(tag)
}

export const BLOCK_CONTENT_WIDGET_TAGS = CONTENT_WIDGETS
  .filter((definition) => definition.kind === 'block')
  .map((definition) => definition.tag)

export const INLINE_CONTENT_WIDGET_TAGS = CONTENT_WIDGETS
  .filter((definition) => definition.kind === 'inline')
  .map((definition) => definition.tag)

/** 组件选择器里展示的组件（排除只用于解析的子元素标签）。 */
export const INSERTABLE_CONTENT_WIDGETS = CONTENT_WIDGETS.filter((definition) => !definition.nested)

const CATEGORY_ORDER = ['提示', '布局', '代码', '展示', '行内']

export const CONTENT_WIDGET_CATEGORIES = [...new Set(INSERTABLE_CONTENT_WIDGETS.map((item) => item.category))]
  .sort((a, b) => {
    const indexA = CATEGORY_ORDER.indexOf(a)
    const indexB = CATEGORY_ORDER.indexOf(b)
    return (indexA < 0 ? CATEGORY_ORDER.length : indexA) - (indexB < 0 ? CATEGORY_ORDER.length : indexB)
  })

/** 去掉标签、还原常见实体，用于组件卡片的摘要预览。 */
export function contentWidgetText(html: string): string {
  return (html || '')
    .replace(/<br\s*\/?>/gi, ' ')
    .replace(/<[^>]*>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&')
    .replace(/\s+/g, ' ')
    .trim()
}

/** 布尔属性：插件用「属性存在」表示 true，部分组件也会显式写 true。 */
export function isWidgetFlagOn(value: string | undefined): boolean {
  return value !== undefined && value !== 'false'
}
