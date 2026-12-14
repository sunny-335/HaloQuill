import { ref } from 'vue'
import { defineStore } from 'pinia'
import { detectLinksSupport } from '../lib/links'
import { currentAccountOwner } from '../lib/utils'
import { useSettingsStore } from './settings'

const CACHE_PREFIX = 'halo-quill-links-support'

function cacheKey(): string {
  const settings = useSettingsStore()
  const owner = currentAccountOwner() || settings.config.siteUrl
  return owner ? `${CACHE_PREFIX}:${owner}` : ''
}

function readCache(): boolean {
  try {
    const key = cacheKey()
    return key ? localStorage.getItem(key) === '1' : false
  } catch {
    return false
  }
}

function writeCache(supported: boolean): void {
  try {
    const key = cacheKey()
    if (!key) return
    if (supported) localStorage.setItem(key, '1')
    else localStorage.removeItem(key)
  } catch {
    // 本地存储不可用时忽略，只影响首屏菜单的出现时机。
  }
}

/** 「友情链接」依赖链接管理插件，检测不到时导航中不显示。 */
export const useLinksStore = defineStore('links', () => {
  const supported = ref(readCache())
  const checked = ref(false)
  const checking = ref(false)

  async function detect(force = false): Promise<void> {
    if (checking.value) return
    if (checked.value && !force) return
    const settings = useSettingsStore()
    if (!settings.isConfigured) {
      supported.value = false
      checked.value = true
      return
    }
    checking.value = true
    try {
      const result = await detectLinksSupport(settings.config)
      supported.value = result
      writeCache(result)
    } finally {
      checked.value = true
      checking.value = false
    }
  }

  function reset(): void {
    supported.value = false
    checked.value = false
  }

  return { supported, checked, checking, detect, reset }
})
