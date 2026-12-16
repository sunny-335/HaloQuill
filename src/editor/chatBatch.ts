/**
 * 聊天组件的批量编辑文本解析与回填。
 *
 * 推荐用分段写法（编辑器会按这个格式回填）：
 *   # 人物
 *   ID,昵称,头像链接,徽标
 *   # 消息
 *   ID,自己(0/1),消息内容
 *   sy,系统消息
 *
 * 人物行支持省略非必要字段：
 *   ID,昵称              -> 只有昵称
 *   ID,昵称,徽标          -> 省略头像（非链接字段自动识别为徽标）
 *   ID,昵称,,徽标         -> 显式留空头像
 *
 * 为兼容旧习惯，也可以不写分段标题：解析器会根据字段自动判断人物、消息和系统消息。
 * 分隔符兼容中英文逗号、竖线、分号与制表符；空行、表头与注释行会被忽略，
 * 消息内容里的分隔符不会被误切，带分隔符的昵称等字段可以用英文双引号包裹。
 */
import type { ContentWidgetItemData } from './contentWidgetItems'
import { isWidgetFlagOn } from './contentWidgetCatalog'

export interface ChatBatchResult {
  items: ContentWidgetItemData[]
  characters: number
  messages: number
  systemMessages: number
  warnings: string[]
  /** 被识别为表头而忽略的行数。 */
  skipped: number
}

interface ChatProfile {
  id: string
  name: string
  avatar: string
  badge: string
}

type ChatSection = 'auto' | 'character' | 'message' | 'system'

type BatchRecord =
  | { kind: 'character'; line: number; profile: ChatProfile }
  | { kind: 'message'; line: number; id: string; self: boolean; content: string }
  | { kind: 'ambiguous'; line: number; id: string; text: string }
  | { kind: 'system'; line: number; content: string }

const SEPARATOR_CHAR = /[,，|｜;；\t]/
const SYSTEM_PATTERN = /^\s*[[【]?\s*(?:sy|sys|system|系统|系统消息)\s*[\]】]?\s*(?:[,，|｜;；:：\t]\s*|\s+|$)([\s\S]*)$/i
const SYSTEM_PREFIX = /^\s*[[【]?\s*(?:sy|sys|system|系统|系统消息)\s*[\]】]?\s*[,，|｜;；:：\t]\s*/i
const COMMENT_PATTERN = /^(?:#|\/\/|\/\*|<!--)/
const TABLE_DIVIDER_PATTERN = /^[-|:,\s]{3,}$/
const SECTION_PATTERN = /^(?:人物|角色|消息|对话|系统消息|系统)\s*[:：]?\s*$/
const HASH_SECTION_PATTERN = /^#\s*(人物|角色|人物列表|消息|对话|聊天记录|系统消息|系统)\s*$/
const COLON_SECTION_PATTERN = /^(人物|角色|人物列表|消息|对话|聊天记录|系统消息|系统)\s*[:：]\s*$/

const HEADER_WORDS = new Set([
  'id', '编号', '标识', '人物', '角色', '昵称', '名称', '名字', 'name', 'nickname',
  '头像', '头像链接', 'logo', 'avatar', '徽标', 'badge', '自己', '是否自己', 'self',
  '内容', '消息内容', '消息', 'message', '系统', 'system', 'sy',
])

const TRUTHY_FLAGS = new Set(['1', 'true', 'yes', 'y', '是', '自己', 'self', 'me', '我', '右边', '右'])
const FALSY_FLAGS = new Set(['0', 'false', 'no', 'n', '否', '对方', 'other', 'left', '左', '左边', ''])
const SYSTEM_KEYWORDS = /^(?:sy|sys|system|系统|系统消息)$/i

/** 按分隔符切分，最多切出 limit 段；引号内的分隔符不切分，消息内容里的逗号也不会被吃掉。 */
function splitLine(line: string, limit: number): string[] {
  const fields: string[] = []
  let current = ''
  let quoted = false

  for (let index = 0; index < line.length; index += 1) {
    const char = line[index]
    if (char === '"') {
      if (quoted && line[index + 1] === '"') {
        current += '"'
        index += 1
        continue
      }
      quoted = !quoted
      current += char
      continue
    }
    if (!quoted && fields.length < limit - 1 && SEPARATOR_CHAR.test(char)) {
      fields.push(current.trim())
      current = ''
      continue
    }
    current += char
  }

  fields.push(current.trim())
  return fields
}

/** 去掉占位符常用的方括号 / 圆括号，并还原用双引号包裹的字段。 */
function cleanField(value: string): string {
  const trimmed = value.trim()
  if (trimmed.length >= 2 && trimmed.startsWith('"') && trimmed.endsWith('"')) {
    return trimmed.slice(1, -1).replace(/""/g, '"').trim()
  }
  const match = /^[[【(（]\s*(.*?)\s*[\]】)）]$/.exec(trimmed)
  return match ? match[1].trim() : trimmed
}

function looksLikeUrl(value: string): boolean {
  return /^(?:https?:\/\/|data:image\/|\/\/|\/)\S+/i.test(value.trim())
}

function parseSelfFlag(value: string): boolean | null {
  const token = cleanField(value).toLowerCase()
  if (TRUTHY_FLAGS.has(token)) return true
  if (FALSY_FLAGS.has(token)) return false
  return null
}

function isHeaderLine(fields: string[]): boolean {
  const hits = fields
    .map((field) => cleanField(field).toLowerCase())
    .filter((field) => HEADER_WORDS.has(field)).length
  return hits >= 2
}

function sectionOf(line: string): ChatSection | null {
  const match = HASH_SECTION_PATTERN.exec(line) ?? COLON_SECTION_PATTERN.exec(line)
  if (!match) return null
  const keyword = match[1]
  if (['人物', '角色', '人物列表'].includes(keyword)) return 'character'
  if (['消息', '对话', '聊天记录'].includes(keyword)) return 'message'
  return 'system'
}

/** 人物行：ID 后面最多三个字段，URL 视为头像，剩下的按昵称、徽标顺序识别。 */
function parseCharacter(fields: string[]): ChatProfile | null {
  const id = cleanField(fields[0] ?? '')
  if (!id) return null
  let name = ''
  let avatar = ''
  let badge = ''
  for (const raw of fields.slice(1)) {
    const field = cleanField(raw)
    if (!field) continue
    if (!avatar && looksLikeUrl(field)) {
      avatar = field
      continue
    }
    if (!name) {
      name = field
      continue
    }
    if (!badge) badge = field
  }
  return { id, name, avatar, badge }
}

/** 消息行：第二个字段是自己标记；兼容「ID,内容,自己」的写法。 */
function parseMessage(line: number, fields: string[]): BatchRecord | null {
  if (fields.length < 3) return null
  const id = cleanField(fields[0])
  if (!id) return null
  const secondFlag = parseSelfFlag(fields[1])
  if (secondFlag !== null) {
    return { kind: 'message', line, id, self: secondFlag, content: fields[2].trim() }
  }
  const thirdFlag = parseSelfFlag(fields[2])
  if (thirdFlag !== null) {
    return { kind: 'message', line, id, self: thirdFlag, content: fields[1].trim() }
  }
  return null
}

/** 消息分段内的行：自己标记可以省略，内容里的分隔符全部保留。 */
function parseSectionMessage(line: number, raw: string): BatchRecord | null {
  const fields = splitLine(raw, 2)
  const id = cleanField(fields[0] ?? '')
  if (!id) return null
  const rest = fields[1] ?? ''
  const flagMatch = /^([^,，|｜;；\t]+)\s*[,，|｜;；\t]\s*([\s\S]*)$/.exec(rest)
  if (flagMatch) {
    const self = parseSelfFlag(flagMatch[1])
    if (self !== null) {
      return { kind: 'message', line, id, self, content: flagMatch[2].trim() }
    }
  }
  return { kind: 'message', line, id, self: false, content: rest.trim() }
}

function keyOf(value: string): string {
  return value.trim().toLowerCase()
}

function registerProfile(profiles: Map<string, ChatProfile>, profile: ChatProfile): void {
  const keys = [profile.id, profile.name].filter(Boolean).map(keyOf)
  const existing = keys.map((key) => profiles.get(key)).find(Boolean)
  if (existing) {
    existing.name = profile.name || existing.name
    existing.avatar = profile.avatar || existing.avatar
    existing.badge = profile.badge || existing.badge
    for (const key of keys) profiles.set(key, existing)
    return
  }
  for (const key of keys) profiles.set(key, profile)
}

function profileOf(profiles: Map<string, ChatProfile>, id: string): ChatProfile | undefined {
  return profiles.get(keyOf(id))
}

/** 解析批量文本；没有识别到任何消息时 items 为空，由调用方提示作者。 */
export function parseChatBatch(text: string): ChatBatchResult {
  const warnings: string[] = []
  const records: BatchRecord[] = []
  let skipped = 0
  let section: ChatSection = 'auto'

  const lines = (text ?? '').replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n').split('\n')
  lines.forEach((raw, index) => {
    const lineNumber = index + 1
    const line = raw.trim()
    if (!line) return

    const nextSection = sectionOf(line)
    if (nextSection) {
      section = nextSection
      return
    }
    if (COMMENT_PATTERN.test(line) || TABLE_DIVIDER_PATTERN.test(line) || SECTION_PATTERN.test(line)) return

    if (section === 'system') {
      const content = line.replace(SYSTEM_PREFIX, '').trim()
      if (!content) {
        warnings.push(`第 ${lineNumber} 行：系统消息内容为空，已跳过`)
        return
      }
      records.push({ kind: 'system', line: lineNumber, content })
      return
    }

    const system = SYSTEM_PATTERN.exec(line)
    if (system) {
      const content = (system[1] ?? '').trim()
      if (!content) {
        warnings.push(`第 ${lineNumber} 行：系统消息内容为空，已跳过`)
        return
      }
      records.push({ kind: 'system', line: lineNumber, content })
      return
    }

    if (section === 'character') {
      const profile = parseCharacter(splitLine(line, 4))
      if (!profile) {
        warnings.push(`第 ${lineNumber} 行：缺少人物 ID，已跳过`)
        return
      }
      records.push({ kind: 'character', line: lineNumber, profile })
      return
    }

    if (section === 'message') {
      const message = parseSectionMessage(lineNumber, line)
      if (!message) {
        warnings.push(`第 ${lineNumber} 行：缺少消息 ID，已跳过`)
        return
      }
      records.push(message)
      return
    }

    const head = splitLine(line, 3)
    if (isHeaderLine(head)) {
      skipped += 1
      return
    }
    const message = parseMessage(lineNumber, head)
    if (message) {
      records.push(message)
      return
    }

    const fields = splitLine(line, 4)
    if (fields.length < 2) {
      warnings.push(`第 ${lineNumber} 行：缺少分隔符，已跳过`)
      return
    }
    const profile = parseCharacter(fields)
    if (!profile) {
      warnings.push(`第 ${lineNumber} 行：无法识别，已跳过`)
      return
    }
    if (fields.length === 2 && !looksLikeUrl(cleanField(fields[1]))) {
      // 两段内容既可能是人物（ID,昵称），也可能是省略自己标记的消息，稍后再判断。
      records.push({ kind: 'ambiguous', line: lineNumber, id: profile.id, text: cleanField(fields[1]) })
      return
    }
    records.push({ kind: 'character', line: lineNumber, profile })
  })

  // 先收集所有明确的人物信息，允许消息或简称写在人物定义之前。
  const profiles = new Map<string, ChatProfile>()
  for (const record of records) {
    if (record.kind === 'character') registerProfile(profiles, record.profile)
  }
  const referencedIds = new Set(records
    .filter((record): record is Extract<BatchRecord, { kind: 'message' }> => record.kind === 'message')
    .map((record) => keyOf(record.id)))

  const items: ContentWidgetItemData[] = []
  let messages = 0
  let systemMessages = 0
  const warnedIds = new Set<string>()

  const pushMessage = (profile: ChatProfile, self: boolean, content: string): void => {
    const attrs: Record<string, string> = { name: profile.name || profile.id }
    if (profile.avatar) attrs.avatar = profile.avatar
    if (profile.badge) attrs.badge = profile.badge
    if (self) attrs.self = 'true'
    items.push({ attrs, html: content })
    messages += 1
  }

  for (const record of records) {
    if (record.kind === 'system') {
      items.push({ attrs: { system: 'true' }, html: record.content })
      messages += 1
      systemMessages += 1
      continue
    }

    if (record.kind === 'character') continue

    let id = ''
    let self = false
    let content = ''
    if (record.kind === 'message') {
      id = record.id
      self = record.self
      content = record.content
    } else {
      // 两段行：字段相同更像人物定义（ID,昵称）；否则在已出现的人物或消息引用里查找。
      const sameText = keyOf(record.id) === keyOf(record.text)
      const known = profiles.has(keyOf(record.id)) || referencedIds.has(keyOf(record.id))
      if (!sameText && known) {
        id = record.id
        content = record.text
      } else {
        const profile = parseCharacter([record.id, record.text])
        if (profile) registerProfile(profiles, profile)
        continue
      }
    }

    if (!content.trim()) {
      warnings.push(`第 ${record.line} 行：消息内容为空，已跳过`)
      continue
    }

    let profile = profileOf(profiles, id)
    if (!profile) {
      profile = { id, name: id, avatar: '', badge: '' }
      registerProfile(profiles, profile)
      if (!warnedIds.has(keyOf(id))) {
        warnedIds.add(keyOf(id))
        warnings.push(`第 ${record.line} 行：没有找到人物「${id}」的资料，已用 ID 作为昵称`)
      }
    }
    pushMessage(profile, self, content.trim())
  }

  const characterCount = new Set(
    Array.from(profiles.values()).map((profile) => keyOf(profile.id)),
  ).size

  return { items, characters: characterCount, messages, systemMessages, warnings, skipped }
}

/** 把现有聊天项回填成可编辑文本，确认后由 parseChatBatch 整体替换。 */
export function formatChatBatch(items: ContentWidgetItemData[]): string {
  const profiles = new Map<string, ChatProfile>()

  for (const item of items) {
    if (isWidgetFlagOn(item.attrs.system)) continue
    const name = (item.attrs.name ?? '').trim()
    if (!name) continue
    const key = keyOf(name)
    const existing = profiles.get(key)
    if (existing) {
      if (!existing.avatar && item.attrs.avatar) existing.avatar = item.attrs.avatar.trim()
      if (!existing.badge && item.attrs.badge) existing.badge = item.attrs.badge.trim()
      continue
    }
    profiles.set(key, {
      id: name,
      name,
      avatar: (item.attrs.avatar ?? '').trim(),
      badge: (item.attrs.badge ?? '').trim(),
    })
  }

  const lines: string[] = []
  if (profiles.size) {
    lines.push('# 人物')
    for (const profile of profiles.values()) lines.push(formatProfile(profile))
    lines.push('')
  }
  lines.push('# 消息')
  for (const item of items) {
    if (isWidgetFlagOn(item.attrs.system)) {
      lines.push(`sy,${formatContent(item.html)}`)
      continue
    }
    const name = (item.attrs.name ?? '').trim() || '访客'
    const self = isWidgetFlagOn(item.attrs.self) ? 1 : 0
    lines.push(`${formatField(name)},${self},${formatContent(item.html)}`)
  }
  return lines.join('\n')
}

function formatProfile(profile: ChatProfile): string {
  const fields = [formatField(profile.id || profile.name), formatField(profile.name || profile.id)]
  if (profile.avatar) {
    fields.push(formatField(profile.avatar))
    if (profile.badge) fields.push(formatField(profile.badge))
  } else if (profile.badge) {
    fields.push('', formatField(profile.badge))
  }
  return fields.join(',')
}

/** 需要保留分隔符、引号或外层括号时用双引号包裹，避免回填后无法解析。 */
function formatField(value: string): string {
  const trimmed = value.trim()
  if (!trimmed) return ''
  const needsQuote = SEPARATOR_CHAR.test(trimmed)
    || trimmed.includes('"')
    || SYSTEM_KEYWORDS.test(trimmed)
    || /^[[【(（].*[\]】)）]$/.test(trimmed)
    || COMMENT_PATTERN.test(trimmed)
    || TABLE_DIVIDER_PATTERN.test(trimmed)
  return needsQuote ? `"${trimmed.replace(/"/g, '""')}"` : trimmed
}

/** 文本行不能包含换行，聊天内容里的换行折叠为空格。 */
function formatContent(value: string): string {
  return (value ?? '').replace(/\r\n?/g, '\n').replace(/\n+/g, ' ').trim()
}
