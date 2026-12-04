<script setup lang="ts">
/** 大图预览：全屏 + 左右循环切换 + 键盘 + 锁滚动 */
import { computed, onMounted, onUnmounted, watch } from 'vue'

interface Props { images: string[]; index: number }
const props = defineProps<Props>()
const emit = defineEmits<{ close: []; 'update:index': [value: number] }>()

const current = computed(() => props.images[props.index] ?? '')
function move(delta: number): void {
  if (!props.images.length) return
  emit('update:index', (props.index + delta + props.images.length) % props.images.length)
}
function onKey(e: KeyboardEvent): void {
  if (e.key === 'Escape') emit('close')
  else if (e.key === 'ArrowLeft') move(-1)
  else if (e.key === 'ArrowRight') move(1)
}
watch(() => props.images.length, (n) => { if (n === 0) emit('close') })
onMounted(() => {
  window.addEventListener('keydown', onKey)
  document.body.style.overflow = 'hidden'
})
onUnmounted(() => {
  window.removeEventListener('keydown', onKey)
  document.body.style.overflow = ''
})
</script>

<template>
  <div class="viewer" role="dialog" aria-label="图片预览">
    <div class="viewer__mask" @click="emit('close')" />
    <button type="button" class="viewer__close" aria-label="关闭" @click="emit('close')">×</button>
    <img :src="current" alt="预览图" class="viewer__img" @click.stop />
    <div v-if="images.length > 1" class="viewer__nav">
      <button type="button" aria-label="上一张" @click.stop="move(-1)">‹</button>
      <span class="number-font">{{ index + 1 }} / {{ images.length }}</span>
      <button type="button" aria-label="下一张" @click.stop="move(1)">›</button>
    </div>
  </div>
</template>

<style scoped lang="scss">
.viewer { position: fixed; inset: 0; z-index: 90; @include flex-center; }
.viewer__mask { position: absolute; inset: 0; background: rgba($ink-900, .92); }
.viewer__close { position: absolute; top: calc(env(safe-area-inset-top, 0px) + 16px); right: 18px; z-index: 2; width: 36px; height: 36px; border-radius: 50%; background: rgba($text-inverse, .12); color: $text-inverse; font-size: 24px; line-height: 1; }
.viewer__img { position: relative; z-index: 1; max-width: 100%; max-height: 78vh; object-fit: contain; }
.viewer__nav { position: absolute; bottom: calc(env(safe-area-inset-bottom, 0px) + 28px); z-index: 2; @include flex-center; gap: $sp-6; color: $text-inverse; span { font-size: 12px; } button { width: 40px; height: 40px; border-radius: 50%; background: rgba($text-inverse, .12); color: $text-inverse; font-size: 24px; line-height: 1; } }
</style>
