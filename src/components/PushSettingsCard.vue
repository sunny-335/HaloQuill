<template>
  <section class="rounded-xl border border-zinc-200/80 bg-white p-5 shadow-sm md:p-6">
    <div class="mb-5 flex items-start gap-3">
      <span class="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-zinc-100 text-zinc-600">
        <Bell :size="19" />
      </span>
      <div class="min-w-0 flex-1">
        <h2 class="text-sm font-semibold">消息推送</h2>
        <p class="mt-1 text-xs leading-5 text-zinc-400">
          即使 HaloQuill 关闭或设备离线，也能在系统通知栏收到新评论 / 回复提醒。
          开启时 Halo 个人访问令牌会加密存储到服务器，仅用于只读查询评论。
        </p>
      </div>
      <van-switch
        v-if="supported"
        :model-value="enabled"
        :loading="busy"
        :disabled="busy"
        size="22"
        @update:model-value="onToggle"
      />
    </div>

    <div v-if="!supported" class="rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-700">
      当前浏览器不支持 Web Push（需 Chromium / Firefox，并通过 HTTPS 或 localhost 访问）。
    </div>
    <div v-else class="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
      <span :class="enabled ? 'text-emerald-600' : 'text-zinc-500'">{{ statusText }}</span>
      <button
        v-if="enabled && !busy"
        type="button"
        class="text-emerald-600 underline-offset-2 hover:underline"
        @click="onTest"
      >
        发送测试通知
      </button>
      <span v-if="error" class="text-rose-600">{{ error }}</span>
    </div>

    <div v-if="supported && devices.length" class="mt-4 overflow-hidden rounded-xl border border-zinc-100">
      <div class="flex items-center justify-between bg-zinc-50/70 px-3 py-2">
        <span class="text-[11px] font-medium text-zinc-600">接收设备 · {{ activeDeviceCount }} 台在用</span>
        <button type="button" class="text-[11px] text-zinc-400 transition hover:text-zinc-700" :disabled="refreshingDevices" @click="refreshDevices">
          {{ refreshingDevices ? '刷新中…' : '刷新' }}
        </button>
      </div>
      <ul>
        <li v-for="device in devices" :key="device.id" class="flex items-center gap-3 border-t border-zinc-100 px-3 py-2.5">
          <div class="min-w-0 flex-1">
            <p class="flex flex-wrap items-center gap-1.5 text-xs text-zinc-700">
              <span class="truncate">{{ device.label || '未知设备' }}</span>
              <span v-if="device.current" class="rounded-full bg-emerald-50 px-1.5 py-0.5 text-[9px] font-medium text-emerald-600">本机</span>
              <span v-if="!device.enabled" class="rounded-full bg-zinc-100 px-1.5 py-0.5 text-[9px] text-zinc-400">已失效</span>
            </p>
            <p class="mt-0.5 text-[10px] text-zinc-400">{{ formatDeviceTime(device.createdAt) }}</p>
          </div>
          <span v-if="device.current" class="shrink-0 text-[10px] text-zinc-400">当前使用</span>
          <button
            v-else
            type="button"
            class="shrink-0 rounded-lg border border-zinc-200 px-2.5 py-1 text-[10px] text-zinc-500 transition hover:border-rose-200 hover:text-rose-500 disabled:opacity-40"
            :disabled="removingId === device.id"
            @click="onRemoveDevice(device)"
          >
            {{ removingId === device.id ? '移除中…' : '移除' }}
          </button>
        </li>
      </ul>
      <p class="border-t border-zinc-100 px-3 py-2 text-[10px] leading-4 text-zinc-400">
        换浏览器、清除站点数据或重装应用后可能留下旧设备，可在这里移除，避免数量只增不减。
      </p>
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { showFailToast, showSuccessToast } from 'vant'
import { Bell } from 'lucide-vue-next'
import { useAuthStore } from '../stores/auth'
import { useSettingsStore } from '../stores/settings'
import {
  armPushIfEnabled,
  disablePush,
  enablePush,
  getPushStatus,
  isLocallyEnabled,
  isPushSupported,
  listPushDevices,
  notificationPermission,
  readAccountFingerprint,
  readAccountSiteUrl,
  readCurrentPushEndpoint,
  removePushDevice,
  sendTestPush,
  type PushCredentials,
  type PushDevice,
  type PushStatus,
} from '../lib/push'

const auth = useAuthStore()
const settings = useSettingsStore()

const supported = ref(false)
// 只表示「本机」是否在接收推送，账号下其它设备的状态不能拿来点亮本机开关。
const enabled = ref(false)
const subscriptionCount = ref(0)
const devices = ref<PushDevice[]>([])
const busy = ref(false)
const refreshingDevices = ref(false)
const removingId = ref(0)
const error = ref('')

const activeDeviceCount = computed(() => devices.value.filter((device) => device.enabled).length)

function currentCredentials(): PushCredentials {
  return {
    fingerprint: readAccountFingerprint(),
    siteUrl: readAccountSiteUrl(),
    token: settings.config.token,
    username: auth.username,
  }
}

onMounted(async () => {
  supported.value = isPushSupported()
  if (!supported.value) return
  enabled.value = isLocallyEnabled()
  let registered = false
  try {
    const endpoint = await readCurrentPushEndpoint()
    const status = await getPushStatus(readAccountFingerprint(), endpoint)
    registered = true
    subscriptionCount.value = status.subscriptionCount
    enabled.value = status.deviceEnabled
  } catch {
    // 状态查询失败不阻塞，保留本机标记，用户仍可操作开关。
  }
  // 本机标记为已开启但服务器没有登记（服务端数据被重置、端点被清理）时自动补登记。
  if (registered && !enabled.value && isLocallyEnabled() && auth.loggedIn && settings.config.token) {
    const restored = await armPushIfEnabled(currentCredentials())
    if (restored) {
      enabled.value = true
      await refreshStatus()
    }
  }
  await refreshDevices()
})

const statusText = computed(() => {
  if (!supported.value) return '不支持'
  if (busy.value) return '处理中…'
  if (enabled.value) {
    return subscriptionCount.value > 0
      ? `本机已开启 · 共 ${subscriptionCount.value} 台设备接收`
      : '本机已开启'
  }
  if (subscriptionCount.value > 0) {
    return `本机未开启 · 账号下 ${subscriptionCount.value} 台设备正在接收`
  }
  if (notificationPermission() === 'denied') return '通知权限被拒绝'
  return '已关闭'
})

async function refreshStatus(): Promise<PushStatus | null> {
  try {
    const endpoint = await readCurrentPushEndpoint()
    const status = await getPushStatus(readAccountFingerprint(), endpoint)
    subscriptionCount.value = status.subscriptionCount
    return status
  } catch {
    return null
  }
}

async function refreshDevices(): Promise<void> {
  if (!readAccountFingerprint()) return
  refreshingDevices.value = true
  try {
    const endpoint = await readCurrentPushEndpoint()
    devices.value = await listPushDevices(readAccountFingerprint(), endpoint)
    subscriptionCount.value = devices.value.filter((device) => device.enabled).length
  } catch {
    // 设备列表失败不影响开关状态。
  } finally {
    refreshingDevices.value = false
  }
}

function formatDeviceTime(value: string): string {
  const time = Date.parse(value)
  if (!Number.isFinite(time)) return '登记时间未知'
  return `${new Date(time).toLocaleDateString('zh-CN')} 登记`
}

async function onRemoveDevice(device: PushDevice): Promise<void> {
  if (!auth.loggedIn || !device.id || removingId.value) return
  removingId.value = device.id
  error.value = ''
  try {
    subscriptionCount.value = await removePushDevice(readAccountFingerprint(), device.id)
    await refreshDevices()
    showSuccessToast('已移除该设备')
  } catch (err) {
    error.value = err instanceof Error ? err.message : '移除设备失败'
    showFailToast({ message: error.value, duration: 5000 })
  } finally {
    removingId.value = 0
  }
}

async function onToggle(next: boolean): Promise<void> {
  if (!auth.loggedIn) {
    showFailToast('请先登录')
    return
  }
  const creds = currentCredentials()
  if (next && !creds.token) {
    showFailToast('请先配置 Halo 个人访问令牌')
    return
  }
  busy.value = true
  error.value = ''
  try {
    if (next) {
      const status = await enablePush(creds)
      enabled.value = true
      subscriptionCount.value = status.subscriptionCount
    } else {
      await disablePush(creds.fingerprint)
      enabled.value = false
      const status = await refreshStatus()
      subscriptionCount.value = status?.subscriptionCount ?? 0
    }
  } catch (err) {
    error.value = err instanceof Error ? err.message : '操作失败'
    showFailToast({ message: error.value, duration: 5000 })
    const status = await refreshStatus()
    // 失败时以服务端登记结果为准；查询不到时退回本机标记，绝不用账号总数点亮本机开关。
    enabled.value = status ? status.deviceEnabled : isLocallyEnabled()
  } finally {
    busy.value = false
    await refreshDevices()
  }
}

async function onTest(): Promise<void> {
  busy.value = true
  error.value = ''
  try {
    const endpoint = await readCurrentPushEndpoint()
    await sendTestPush(readAccountFingerprint(), endpoint)
    // 系统通知是否真的显示，网页侧无法读取通知栏确认，只能确认推送已提交给推送服务。
    showSuccessToast({
      message: '已发送测试通知，请查看系统通知栏；若没有出现，请在系统设置中允许 Chrome / HaloQuill 的通知',
      duration: 5000,
    })
  } catch (err) {
    error.value = err instanceof Error ? err.message : '发送测试通知失败'
    showFailToast({ message: error.value, duration: 5000 })
    const status = await refreshStatus()
    enabled.value = status ? status.deviceEnabled : isLocallyEnabled()
  } finally {
    busy.value = false
  }
}
</script>
