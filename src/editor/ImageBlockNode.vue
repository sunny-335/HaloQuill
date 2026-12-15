<template>
  <NodeViewWrapper as="figure" class="image-block" :class="{ 'image-block-empty': !node.attrs.src }">
    <div v-if="node.attrs.src" class="overflow-hidden rounded-xl border border-zinc-200 bg-zinc-50" :style="frameStyle">
      <div class="relative">
        <img :src="node.attrs.src" :alt="node.attrs.alt || ''" class="max-h-[70vh] w-full object-contain" />
        <div v-if="uploading" class="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-white/85 text-xs text-zinc-600 backdrop-blur-sm">
          <van-loading size="18" /> 正在上传 {{ progress }}%
          <div class="h-1 w-32 overflow-hidden rounded-full bg-zinc-200"><div class="h-full bg-zinc-800 transition-[width]" :style="{ width: `${progress}%` }" /></div>
        </div>
      </div>
    </div>
    <div v-else class="rounded-xl border border-dashed border-zinc-300 bg-zinc-50 px-5 py-8 text-center" contenteditable="false">
      <template v-if="uploading">
        <van-loading size="22" class="mx-auto" />
        <p class="mt-3 text-xs text-zinc-500">正在上传 {{ progress }}%</p>
        <div class="mx-auto mt-2 h-1 w-40 overflow-hidden rounded-full bg-zinc-200"><div class="h-full bg-zinc-800 transition-[width]" :style="{ width: `${progress}%` }" /></div>
      </template>
      <template v-else>
        <ImageIcon class="mx-auto text-zinc-400" :size="28" stroke-width="1.5" />
        <p class="mt-3 text-sm font-medium text-zinc-600">图片块</p>
        <p class="mt-1 text-xs text-zinc-400">上传新图片，或从 Halo 附件库选择</p>
        <div class="mt-4 flex flex-wrap justify-center gap-2">
          <button type="button" class="image-action image-action-primary" @click.stop="upload"><Upload :size="15" /> 添加图片</button>
          <button type="button" class="image-action" @click.stop="openLibrary"><Images :size="15" /> 选择图片</button>
        </div>
      </template>
    </div>
  </NodeViewWrapper>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { NodeViewWrapper, nodeViewProps } from '@tiptap/vue-3'
import { showFailToast } from 'vant'
import { ImageIcon, Images, Upload } from 'lucide-vue-next'
import { pickFiles } from '../lib/picker'
import { uploadAttachment } from '../lib/uploader'
import { useSettingsStore } from '../stores/settings'
import { mediaFrameStyle } from './mediaStyles'

const props = defineProps(nodeViewProps)
const settings = useSettingsStore()
const uploading = ref(false)
const progress = ref(0)
const frameStyle = computed(() => mediaFrameStyle(props.node.attrs.size, props.node.attrs.align))

function withPosition(callback: (position: number) => void): void {
  const position = props.getPos()
  if (typeof position === 'number') callback(position)
}

function openLibrary(): void {
  withPosition((position) => props.editor.storage.imageBlock.openLibrary(position))
}

async function upload(): Promise<void> {
  if (!settings.isConfigured) {
    showFailToast('请先在设置中配置 Halo 连接')
    return
  }
  const [file] = await pickFiles('image/*,.heic,.heif')
  if (!file) return
  uploading.value = true
  progress.value = 0
  try {
    const url = await uploadAttachment(file, settings.config, (value) => { progress.value = value })
    props.updateAttributes({ src: url, alt: props.node.attrs.alt || file.name })
  } catch (error) {
    showFailToast(error instanceof Error ? error.message : '图片上传失败')
  } finally {
    uploading.value = false
    progress.value = 0
  }
}
</script>

<style scoped>
.image-block {
  margin: 1.25em 0;
}

.image-block.ProseMirror-selectednode {
  outline: 2px solid #3b82f6;
  outline-offset: 3px;
  border-radius: 12px;
}

.image-action {
  @apply flex h-9 shrink-0 items-center justify-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-3 text-xs font-medium text-zinc-600 transition hover:bg-zinc-100 disabled:opacity-40;
}

.image-action-primary {
  @apply border-zinc-900 bg-zinc-900 text-white hover:bg-zinc-700;
}
</style>
