<script setup lang="ts">
/** KPI 卡（v5 · 墨金）：弱化标签 + 突出数字 + 克制色条，建立数值层级 */
import { computed } from 'vue'

type Tone = 'purple' | 'coral' | 'yellow' | 'success'
interface Props {
  label: string
  value: string | number
  trend?: string
  hint?: string
  tone?: Tone
  /** v6：裸数据项（用于悬浮数据条内，自身无卡片背景/边框/阴影） */
  bare?: boolean
}
const props = withDefaults(defineProps<Props>(), { trend: '', hint: '', tone: 'purple', bare: false })
const toneClass = computed(() => `tone-${props.tone}`)
</script>

<template>
  <article class="kpi-card" :class="[toneClass, { 'is-bare': bare }]">
    <span class="kpi-card__accent" aria-hidden="true" />
    <p class="kpi-card__label">{{ label }}</p>
    <p class="kpi-card__value number-font">{{ value }}</p>
    <p v-if="trend || hint" class="kpi-card__foot">
      <span v-if="trend" class="kpi-card__trend">{{ trend }}</span>
      <span v-if="hint" class="kpi-card__hint">{{ hint }}</span>
    </p>
    <slot />
  </article>
</template>

<style scoped lang="scss">
.kpi-card {
  @include card-elevated;
  position: relative;
  padding: $sp-4 $sp-3;
  overflow: hidden;

  // v6 裸数据项：悬浮数据条内，标签在上数字在下，去除卡片外壳
  &.is-bare {
    padding: 0;
    background: transparent;
    border: none;
    box-shadow: none;
    text-align: center;
    .kpi-card__accent { display: none; }
    .kpi-card__value { font-size: 26px; }
  }

  &__accent {
    position: absolute;
    inset: 0 0 auto 0;
    height: 3px;
    border-radius: $radius-lg $radius-lg 0 0;
    background: $color-primary;
  }
  &.tone-coral &__accent { background: $brand-coral; }
  &.tone-yellow &__accent { background: $brand-gold; }
  &.tone-success &__accent { background: $color-success; }

  &__label { color: $text-muted; font-size: $fs-xs; font-weight: $fw-medium; }
  &__value {
    @include number-font;
    margin-top: 6px;
    font-size: 26px;
    font-weight: $fw-bold;
    line-height: 1.1;
    letter-spacing: -.03em;
    color: $text-primary;
  }
  &__foot { margin-top: $sp-2; display: flex; gap: $sp-2; font-size: $fs-xs; }
  &__trend { color: $color-success; }
  &__hint { color: $text-muted; }
}
</style>
