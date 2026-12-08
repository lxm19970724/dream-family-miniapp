<script setup lang="ts">
/** 状态 / 职位 / 来源标签（v2）：前置小圆点 + 精致 pill，口径与原型一致 */
import { computed } from 'vue'
import { cleanText } from '@/utils/display'

type Tone = 'purple' | 'coral' | 'yellow' | 'green' | 'gray' | 'blue'
interface Props {
  value: string
  label?: string
  tone?: Tone
}
const props = withDefaults(defineProps<Props>(), { label: '', tone: 'gray' })

const TONE_BY_VALUE: Record<string, Tone> = {
  active: 'green',
  published: 'green',
  approved: 'green',
  fulfilled: 'green',
  success: 'green',
  leader: 'purple',
  admin: 'purple',
  vice: 'blue',
  pending: 'coral',
  expiring: 'coral',
  rejected: 'coral',
  left: 'gray',
  removed: 'gray',
  draft: 'gray',
  locked: 'gray',
  expired: 'gray',
  elder: 'yellow',
  member: 'gray',
}
const resolvedTone = computed<Tone>(() => props.tone === 'gray' ? (TONE_BY_VALUE[props.value] ?? 'gray') : props.tone)
/** none/null/undefined 等占位值不渲染标签，避免出现 `• none` */
const text = computed(() => cleanText(props.label) || cleanText(props.value))
</script>

<template>
  <span v-if="text" class="status-tag" :class="`tone-${resolvedTone}`">
    <i class="status-tag__dot" aria-hidden="true" />
    {{ text }}
  </span>
</template>

<style scoped lang="scss">
@use 'sass:color' as sc;

.status-tag {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 3px 10px;
  border-radius: $radius-pill;
  font-size: $fs-xs;
  line-height: 17px;
  font-weight: $fw-medium;
  white-space: nowrap;

  &__dot {
    width: 6px;
    height: 6px;
    border-radius: 50%;
    background: currentColor;
  }

  &.tone-purple { background: rgba($brand-purple, .08); color: $brand-purple-600; }
  &.tone-coral  { background: rgba($brand-coral, .1); color: $brand-coral-600; }
  &.tone-yellow { background: rgba($brand-gold, .13); color: $brand-yellow-700; }
  &.tone-green  { background: rgba($color-success, .1); color: sc.adjust($color-success, $lightness: -8%); }
  &.tone-blue   { background: rgba($color-info, .1); color: $color-info; }
  &.tone-gray   { background: rgba($ink-500, .08); color: $text-secondary; }
}
</style>
