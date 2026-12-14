import { haloRequest } from './halo'
import type { HaloListResult, HaloSettings } from '../types'

/**
 * 链接管理插件（plugin-links）的友情链接能力。
 * Link / LinkGroup 是标准扩展资源（core.halo.run/v1alpha1），增删改走通用扩展接口；
 * 列表 / 站点信息 / 友链申请使用插件提供的控制台接口。
 */
const LINK_API = '/apis/core.halo.run/v1alpha1/links'
const LINK_GROUP_API = '/apis/core.halo.run/v1alpha1/linkgroups'
const CONSOLE_API = '/apis/console.api.link.halo.run/v1alpha1'

export interface HaloLinkGroup {
  apiVersion?: string
  kind?: string
  metadata: { name: string; creationTimestamp?: string; version?: number; [key: string]: unknown }
  spec: {
    displayName: string
    priority?: number
    [key: string]: unknown
  }
}

export interface LinkRssSpec {
  enabled?: boolean
  feedUrls?: string[]
}

export interface HaloLinkStatus {
  rss?: {
    lastFetchedAt?: string
    lastSuccessAt?: string
    lastError?: string
    itemCount?: number
  }
  verification?: {
    lastCheckedAt?: string
    access?: { state?: string; statusCode?: number; finalUrl?: string; error?: string }
    backlink?: { state?: string; matchedUrl?: string; error?: string }
  }
}

export interface HaloLink {
  apiVersion?: string
  kind?: string
  metadata: { name: string; creationTimestamp?: string; version?: number; [key: string]: unknown }
  spec: {
    displayName: string
    url: string
    logo?: string
    description?: string
    priority?: number
    groupName?: string
    rss?: LinkRssSpec
    verification?: { backlinkScanUrl?: string }
    [key: string]: unknown
  }
  status?: HaloLinkStatus
}

export interface LinkInput {
  displayName: string
  url: string
  logo: string
  description: string
  groupName: string
  priority: number
  rssEnabled: boolean
  feedUrls: string[]
  backlinkScanUrl: string
}

export interface LinkDetail {
  title: string
  description?: string
  icon?: string
  image?: string
}

export interface LinkApplication {
  apiVersion?: string
  kind?: string
  metadata: { name: string; creationTimestamp?: string; [key: string]: unknown }
  spec: {
    url: string
    displayName: string
    logo?: string
    description?: string
    email?: string
    backlink?: string
    feedUrls?: string[]
    status: 'PENDING' | 'APPROVING' | 'APPROVED' | 'REJECTED'
    origin?: { type?: 'FORM' | 'COMMENT'; comment?: { name?: string } }
    approval?: { linkName?: string }
    [key: string]: unknown
  }
}

export interface ApproveOverrides {
  url?: string
  displayName?: string
  logo?: string
  description?: string
  groupName?: string
  backlink?: string
  feedUrls?: string[]
}

/** 插件是否可用：直接探测链接扩展接口，失败后再看插件清单，避免误判。 */
export async function detectLinksSupport(settings: HaloSettings): Promise<boolean> {
  try {
    await haloRequest(`${LINK_API}?page=1&size=1`, settings)
    return true
  } catch {
    try {
      const result = await haloRequest<HaloListResult<{
        metadata: { name: string }
        spec?: { enabled?: boolean }
      }>>('/apis/plugin.halo.run/v1alpha1/plugins?page=1&size=200', settings)
      const plugin = result.items?.find((item) => item.metadata.name === 'plugin-links')
      return Boolean(plugin && plugin.spec?.enabled !== false)
    } catch {
      return false
    }
  }
}

export async function fetchLinkGroups(settings: HaloSettings): Promise<HaloLinkGroup[]> {
  const result = await haloRequest<HaloListResult<HaloLinkGroup>>(
    `${LINK_GROUP_API}?page=1&size=100&sort=spec.priority,asc&sort=metadata.creationTimestamp,asc`,
    settings,
  )
  return result.items ?? []
}

export async function fetchLinks(
  settings: HaloSettings,
  options: { groupName?: string; keyword?: string } = {},
): Promise<HaloLink[]> {
  const params = new URLSearchParams({ page: '1', size: '200' })
  if (options.groupName) params.set('groupName', options.groupName)
  if (options.keyword) params.set('keyword', options.keyword)
  try {
    const result = await haloRequest<HaloListResult<HaloLink>>(
      `${CONSOLE_API}/links?${params.toString()}`,
      settings,
    )
    return result.items ?? []
  } catch {
    // 旧版插件没有控制台列表接口时，退回通用扩展资源列表。
    const result = await haloRequest<HaloListResult<HaloLink>>(
      `${LINK_API}?page=1&size=200&sort=spec.priority,asc`,
      settings,
    )
    return result.items ?? []
  }
}

function nextName(prefix: string): string {
  const random = Array.from(crypto.getRandomValues(new Uint8Array(8)), (byte) => (
    'abcdefghijklmnopqrstuvwxyz0123456789'[byte % 36]
  )).join('')
  return `${prefix}-${random}`
}

function toLinkSpec(input: LinkInput): HaloLink['spec'] {
  const feedUrls = input.feedUrls.map((url) => url.trim()).filter(Boolean)
  return {
    displayName: input.displayName.trim(),
    url: input.url.trim(),
    logo: input.logo.trim(),
    description: input.description.trim(),
    groupName: input.groupName || undefined,
    priority: input.priority,
    // 未配置订阅地址时不写 rss 字段：插件要求 feedUrls 至少一项。
    rss: feedUrls.length ? { enabled: input.rssEnabled, feedUrls } : undefined,
    verification: input.backlinkScanUrl.trim()
      ? { backlinkScanUrl: input.backlinkScanUrl.trim() }
      : undefined,
  }
}

export async function createLink(settings: HaloSettings, input: LinkInput): Promise<HaloLink> {
  return haloRequest<HaloLink>(LINK_API, settings, {
    method: 'POST',
    body: {
      apiVersion: 'core.halo.run/v1alpha1',
      kind: 'Link',
      metadata: { name: nextName('link') },
      spec: toLinkSpec(input),
    },
  })
}

export async function updateLink(
  settings: HaloSettings,
  link: HaloLink,
  input: LinkInput,
): Promise<HaloLink> {
  return haloRequest<HaloLink>(`${LINK_API}/${encodeURIComponent(link.metadata.name)}`, settings, {
    method: 'PUT',
    body: { ...link, spec: { ...link.spec, ...toLinkSpec(input) } },
  })
}

export async function deleteLink(settings: HaloSettings, name: string): Promise<void> {
  await haloRequest(`${LINK_API}/${encodeURIComponent(name)}`, settings, { method: 'DELETE' })
}

export async function createLinkGroup(
  settings: HaloSettings,
  displayName: string,
  priority: number,
): Promise<HaloLinkGroup> {
  return haloRequest<HaloLinkGroup>(LINK_GROUP_API, settings, {
    method: 'POST',
    body: {
      apiVersion: 'core.halo.run/v1alpha1',
      kind: 'LinkGroup',
      metadata: { name: nextName('linkgroup') },
      spec: { displayName: displayName.trim(), priority },
    },
  })
}

export async function updateLinkGroup(
  settings: HaloSettings,
  group: HaloLinkGroup,
  displayName: string,
  priority: number,
): Promise<HaloLinkGroup> {
  return haloRequest<HaloLinkGroup>(
    `${LINK_GROUP_API}/${encodeURIComponent(group.metadata.name)}`,
    settings,
    {
      method: 'PUT',
      body: { ...group, spec: { ...group.spec, displayName: displayName.trim(), priority } },
    },
  )
}

export async function deleteLinkGroup(settings: HaloSettings, name: string): Promise<void> {
  await haloRequest(`${LINK_GROUP_API}/${encodeURIComponent(name)}`, settings, { method: 'DELETE' })
}

/** 根据 URL 抓取对方站点的标题、描述与图标，用于快速录入友链。 */
export async function fetchLinkDetail(settings: HaloSettings, url: string): Promise<LinkDetail> {
  return haloRequest<LinkDetail>(
    `${CONSOLE_API}/links/-/detail?url=${encodeURIComponent(url.trim())}`,
    settings,
  )
}

export async function fetchLinkApplications(
  settings: HaloSettings,
  status?: LinkApplication['spec']['status'],
): Promise<LinkApplication[]> {
  const params = new URLSearchParams({ page: '1', size: '50' })
  if (status) params.set('status', status)
  const result = await haloRequest<HaloListResult<LinkApplication>>(
    `${CONSOLE_API}/linkapplications?${params.toString()}`,
    settings,
  )
  return result.items ?? []
}

export async function approveLinkApplication(
  settings: HaloSettings,
  name: string,
  overrides: ApproveOverrides = {},
): Promise<HaloLink> {
  return haloRequest<HaloLink>(
    `${CONSOLE_API}/linkapplications/${encodeURIComponent(name)}/approve`,
    settings,
    { method: 'POST', body: overrides },
  )
}

export async function rejectLinkApplication(settings: HaloSettings, name: string): Promise<void> {
  await haloRequest(
    `${CONSOLE_API}/linkapplications/${encodeURIComponent(name)}/reject`,
    settings,
    { method: 'POST' },
  )
}

export async function deleteLinkApplication(settings: HaloSettings, name: string): Promise<void> {
  await haloRequest(
    `${CONSOLE_API}/linkapplications/${encodeURIComponent(name)}`,
    settings,
    { method: 'DELETE' },
  )
}
