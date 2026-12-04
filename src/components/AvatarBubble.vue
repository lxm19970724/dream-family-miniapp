<script setup lang="ts">
/** 成员头像（v2·对齐 PC 端）：姓名哈希渐变 / 内置预设 / 上传图片，零图片请求回退到首字母 */
import { computed, ref, watch } from 'vue'
import { hashUid } from '@/utils/hash'

interface Props {
  name: string
  size?: number
  /** preset:N（内置预设）或 /api/files/avatars/...、data:image/...（上传图片） */
  avatar?: string
}
const props = withDefaults(defineProps<Props>(), { size: 36, avatar: '' })

// v6 · 统一色感：6 套同明度、同饱和度的深色单色（靛/青/碧/陶/金/紫），
// 去掉高饱和撞色渐变，头像在列表中呈现一致的沉稳质感。
const GRADIENTS: readonly [string, string][] = [
  ['#3B4A72', '#2F3A5E'],
  ['#A85E44', '#8F4C36'],
  ['#2F7C72', '#256760'],
  ['#4A5680', '#39436A'],
  ['#9A7A3F', '#7F6230'],
  ['#5B5480', '#463F6B'],
]
/** 与「头像设置」预设列表一一对应：preset:1 ~ preset:6（v6 统一色感） */
const PRESETS: readonly [string, string][] = GRADIENTS

const imageFailed = ref(false)
watch(() => props.avatar, () => { imageFailed.value = false })

const presetIndex = computed(() => {
  const match = /^preset:(\d+)$/.exec(props.avatar.trim())
  return match ? (Number(match[1]) - 1) % PRESETS.length : -1
})
const imageSrc = computed(() => {
  const value = props.avatar.trim()
  if (!value || presetIndex.value >= 0 || imageFailed.value) return ''
  if (/^https?:\/\//i.test(value) || value.startsWith('/api/files/') || value.startsWith('data:image/')) return value
  return ''
})
const gradient = computed<[string, string]>(() => {
  if (presetIndex.value >= 0) return PRESETS[presetIndex.value] as [string, string]
  const [from, to] = GRADIENTS[hashUid(props.name) % GRADIENTS.length] as [string, string]
  return [from, to]
})
const style = computed(() => ({
  width: `${props.size}px`,
  height: `${props.size}px`,
  fontSize: `${Math.round(props.size * 0.42)}px`,
  background: `linear-gradient(140deg, ${gradient.value[0]}, ${gradient.value[1]})`,
  boxShadow: '0 1px 4px rgba(0, 0, 0, .12), inset 0 0 0 1px rgba(255, 255, 255, .12)',
}))
const initial = computed(() => (props.name.trim().charAt(0) || '?').toUpperCase())
</script>

<template>
  <span class="avatar-bubble" :style="style" :title="name">
    <img v-if="imageSrc" :src="imageSrc" :alt="name" class="avatar-bubble__img" @error="imageFailed = true" />
    <span v-else>{{ initial }}</span>
  </span>
</template>

<style scoped lang="scss">
.avatar-bubble {
  @include flex-center;
  flex-shrink: 0;
  overflow: hidden;
  color: $text-inverse;
  border-radius: 50%;
  font-weight: 600;
  line-height: 1;
  text-shadow: 0 1px 2px rgba($ink-900, .15);

  &__img { width: 100%; height: 100%; object-fit: cover; border-radius: 50%; }
}
</style>
