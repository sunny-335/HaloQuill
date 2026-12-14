<template>
  <div class="flex h-full flex-col bg-[#fafafa]">
    <header class="flex h-16 shrink-0 items-center justify-between border-b border-zinc-100 bg-white px-4 md:px-8">
      <div class="min-w-0">
        <h1 class="truncate text-base font-semibold">订阅</h1>
        <p class="mt-0.5 truncate text-[11px] text-zinc-400">
          来自链接管理插件的 RSS 订阅{{ feedStore.supported && unreadCount ? ` · ${unreadCount} 条未读` : '' }}
        </p>
      </div>
      <div class="flex items-center gap-1.5">
        <button
          v-if="feedStore.supported"
          type="button"
          class="flex h-9 items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-3 text-xs font-medium text-zinc-600 transition hover:bg-zinc-50 disabled:opacity-40"
          :disabled="feedStore.loading || !unreadCount"
          @click="onMarkAllRead"
        >
          <CheckCheck :size="15" /> {{ feedStore.linkFilter ? '来源已读' : '全部已读' }}
        </button>
        <button type="button" class="icon-button" aria-label="刷新" @click="onReload">
          <RefreshCw :size="17" :class="{ 'animate-spin': feedStore.loading }" />
        </button>
      </div>
    </header>

    <div class="min-h-0 flex-1 overflow-y-auto px-4 py-4 md:px-8">
      <div class="mx-auto max-w-3xl">
        <van-empty v-if="!feedStore.supported" image-size="88" description="当前站点未启用「链接管理」插件，或未开启 RSS 订阅" />

        <template v-else>
          <!-- 筛选：标签页 + 来源 -->
          <div class="mb-3 flex flex-wrap items-center gap-2">
            <div class="flex items-center gap-1 rounded-xl border border-zinc-200/80 bg-white p-1 shadow-sm">
              <button
                v-for="t in tabs"
                :key="t.key"
                type="button"
                class="flex h-8 items-center gap-1 rounded-lg px-3 text-xs font-medium transition"
                :class="feedStore.tab === t.key ? 'bg-zinc-900 text-white' : 'text-zinc-500 hover:bg-zinc-100'"
                @click="feedStore.selectTab(t.key)"
              >
                {{ t.label }}
                <span v-if="countOf(t.key) > 0" class="rounded-full bg-white/20 px-1.5 text-[10px]">{{ countOf(t.key) }}</span>
              </button>
            </div>
            <div class="relative ml-auto">
              <select
                :value="feedStore.linkFilter"
                class="h-9 appearance-none rounded-xl border border-zinc-200/80 bg-white py-1 pl-3 pr-8 text-xs text-zinc-600 shadow-sm outline-none focus:border-zinc-400"
                aria-label="按来源筛选"
                @change="onSelectLink(($event.target as HTMLSelectElement).value)"
              >
                <option value="">全部来源</option>
                <option v-for="link in feedStore.links" :key="link.metadata.name" :value="link.metadata.name">
                  {{ link.spec?.displayName || link.metadata.name }}{{ unreadOf(link.metadata.name) ? `（${unreadOf(link.metadata.name)}）` : '' }}
                </option>
              </select>
              <ChevronDown :size="14" class="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 text-zinc-400" />
            </div>
          </div>

          <div v-if="feedStore.loading && !feedStore.items.length" class="flex justify-center py-12">
            <van-loading size="22" />
          </div>
          <van-empty v-else-if="!feedStore.items.length" image-size="80" :description="emptyText" />

          <section v-else class="space-y-2">
            <article
              v-for="item in feedStore.items"
              :key="item.id"
              class="feed-card rounded-xl border bg-white p-3 shadow-sm transition"
              :class="item.read ? 'border-zinc-100 opacity-80' : 'border-zinc-200/80'"
            >
              <div class="flex items-center gap-2 text-[11px] text-zinc-400">
                <span class="truncate font-medium text-zinc-500">{{ sourceNameOf(item) }}</span>
                <span v-if="item.author" class="truncate">· {{ item.author }}</span>
                <span class="ml-auto shrink-0">{{ formatDate(item.publishedAt || item.fetchedAt) }}</span>
              </div>
              <button
                type="button"
                class="mt-1 block w-full text-left"
                @click="openItem(item)"
              >
                <h3 class="line-clamp-2 text-sm font-semibold leading-6" :class="item.read ? 'text-zinc-500' : 'text-zinc-900'">
                  {{ item.title || '无标题' }}
                </h3>
              </button>
              <div v-if="summaryOf(item)" class="mt-1.5">
                <p class="text-xs leading-5 text-zinc-500" :class="expandedId === item.id ? '' : 'line-clamp-2'">{{ summaryOf(item) }}</p>
                <button
                  v-if="summaryOf(item).length > 60"
                  type="button"
                  class="mt-0.5 text-[11px] font-medium text-zinc-400 hover:text-zinc-600"
                  @click="expandedId = expandedId === item.id ? '' : item.id"
                >
                  {{ expandedId === item.id ? '收起' : '展开' }}
                </button>
              </div>
              <div class="mt-2 flex items-center gap-1 border-t border-zinc-50 pt-2">
                <button type="button" class="feed-action" :class="item.read ? 'text-emerald-600' : 'text-zinc-400'" :aria-pressed="item.read" :title="item.read ? '标为未读' : '标为已读'" @click="feedStore.toggleRead(item.id)">
                  <Eye v-if="item.read" :size="15" /><EyeOff v-else :size="15" />
                </button>
                <button type="button" class="feed-action" :class="item.favorite ? 'text-amber-500' : 'text-zinc-400'" :aria-pressed="item.favorite" title="收藏" @click="feedStore.toggleFavorite(item.id)">
                  <Star :size="15" :fill="item.favorite ? 'currentColor' : 'none'" />
                </button>
                <button type="button" class="feed-action" :class="item.readLater ? 'text-sky-500' : 'text-zinc-400'" :aria-pressed="item.readLater" title="稍后阅读" @click="feedStore.toggleReadLater(item.id)">
                  <Bookmark :size="15" :fill="item.readLater ? 'currentColor' : 'none'" />
                </button>
                <button type="button" class="feed-action text-zinc-400 hover:text-red-500" title="隐藏" @click="onHide(item.id)">
                  <EyeOff :size="15" />
                </button>
                <a
                  v-if="item.url"
                  :href="item.url"
                  target="_blank"
                  rel="noopener noreferrer"
                  class="feed-action ml-auto text-zinc-400 hover:text-zinc-700"
                  title="打开原文"
                  @click="onOpenOriginal(item)"
                >
                  <ExternalLink :size="15" />
                </a>
              </div>
            </article>
          </section>

          <div v-if="feedStore.items.length" class="mt-4 flex justify-center pb-6">
            <button
              v-if="settings.config.loadMode === 'click'"
              type="button"
              class="h-10 rounded-xl border border-zinc-200 bg-white px-5 text-xs font-medium text-zinc-600 shadow-sm transition hover:bg-zinc-50 disabled:opacity-40"
              :disabled="feedStore.loadingMore || !feedStore.hasNext"
              @click="feedStore.loadMore"
            >
              {{ feedStore.loadingMore ? '加载中…' : feedStore.hasNext ? '加载更多' : '没有更多了' }}
            </button>
            <van-loading v-else-if="feedStore.loadingMore" size="20" />
            <span v-else-if="!feedStore.hasNext" class="text-[11px] text-zinc-400">没有更多了</span>
            <div ref="sentinelRef" class="h-4" />
          </div>

          <p v-if="feedStore.error" class="mt-3 text-center text-[11px] text-red-400">{{ feedStore.error }}</p>
        </template>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { Bookmark, CheckCheck, ChevronDown, ExternalLink, Eye, EyeOff, RefreshCw, Star } from 'lucide-vue-next'
import { showFailToast, showSuccessToast } from 'vant'
import { formatDate } from '../lib/utils'
import { useFeedStore, type FeedTab } from '../stores/linkFeed'
import { useSettingsStore } from '../stores/settings'
import type { LinkFeedItem } from '../lib/linkFeed'

const feedStore = useFeedStore()
const settings = useSettingsStore()
const expandedId = ref('')
const sentinelRef = ref<HTMLElement | null>(null)
let observer: IntersectionObserver | null = null

const tabs: { key: FeedTab; label: string }[] = [
  { key: 'all', label: '全部' },
  { key: 'unread', label: '未读' },
  { key: 'favorite', label: '收藏' },
  { key: 'readLater', label: '稍后读' },
]

/** 当前来源的未读数：选中某个订阅源时只统计该来源，避免徽标显示所有人的未读。 */
const unreadCount = computed(() => (
  feedStore.linkFilter
    ? unreadOf(feedStore.linkFilter)
    : feedStore.unread.totalUnreadCount
))

function unreadOf(name: string): number {
  return feedStore.unread.unreadCountsByLinkName?.[name] ?? 0
}

function countOf(key: FeedTab): number {
  if (key === 'unread') return unreadCount.value
  // 收藏 / 稍后读只有全局统计，按来源筛选时不显示，避免展示与列表不一致的数字。
  if (feedStore.linkFilter) return 0
  if (key === 'favorite') return feedStore.summary.favoriteCount
  if (key === 'readLater') return feedStore.summary.readLaterCount
  return 0
}

const emptyText = computed(() => {
  if (feedStore.loading) return '加载中…'
  if (feedStore.tab === 'unread') return '没有未读条目'
  if (feedStore.tab === 'favorite') return '还没有收藏的条目'
  if (feedStore.tab === 'readLater') return '稍后阅读列表为空'
  return '还没有订阅条目，去 Halo 链接管理里添加 RSS 源吧'
})

const sourceNameOf = (item: LinkFeedItem): string => {
  const link = feedStore.links.find((entry) => entry.metadata.name === item.linkName)
  return link?.spec?.displayName || item.author || item.linkName || '未知来源'
}

function stripTags(html?: string): string {
  if (!html) return ''
  return html.replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim()
}

function summaryOf(item: LinkFeedItem): string {
  return stripTags(item.summary)
}

async function onReload(): Promise<void> {
  await feedStore.reload()
}

function onSelectLink(name: string): void {
  feedStore.selectLink(name)
}

function openItem(item: LinkFeedItem): void {
  if (!item.read) void feedStore.toggleRead(item.id)
  if (item.url) window.open(item.url, '_blank', 'noopener,noreferrer')
}

function onOpenOriginal(item: LinkFeedItem): void {
  if (!item.read) void feedStore.toggleRead(item.id)
}

async function onMarkAllRead(): Promise<void> {
  try {
    await feedStore.markAllRead()
    showSuccessToast(feedStore.linkFilter ? '该来源已全部标为已读' : '已全部标为已读')
  } catch (error) {
    showFailToast(error instanceof Error ? error.message : '操作失败')
  }
}

async function onHide(id: string): Promise<void> {
  try {
    await feedStore.hideItem(id)
    showSuccessToast('已隐藏')
  } catch (error) {
    showFailToast(error instanceof Error ? error.message : '隐藏失败')
  }
}

/** 滚动自动加载（仅在 loadMode=scroll 时启用）。 */
function setupScrollLoad(): void {
  if (settings.config.loadMode !== 'scroll') return
  if (!sentinelRef.value || observer) return
  observer = new IntersectionObserver((entries) => {
    if (entries[0]?.isIntersecting && feedStore.hasNext && !feedStore.loadingMore) {
      void feedStore.loadMore()
    }
  }, { rootMargin: '200px' })
  observer.observe(sentinelRef.value)
}

onMounted(async () => {
  if (!feedStore.checked) await feedStore.detect()
  if (feedStore.supported) void feedStore.load()
  await nextTick()
  setupScrollLoad()
})

watch(() => settings.config.loadMode, () => {
  observer?.disconnect()
  observer = null
  void nextTick().then(setupScrollLoad)
})

onBeforeUnmount(() => {
  observer?.disconnect()
  observer = null
})
</script>

<style scoped>
.icon-button {
  @apply flex h-9 w-9 items-center justify-center rounded-xl text-zinc-500 transition hover:bg-zinc-100 hover:text-zinc-900;
}
.feed-card {
  @apply transition hover:border-zinc-300 hover:shadow;
}
.feed-action {
  @apply flex h-8 w-8 items-center justify-center rounded-lg transition hover:bg-zinc-100;
}
</style>
