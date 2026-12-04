<script setup lang="ts">
/** 小程序端页头（v6 · 深靛夜空）：浅色纸面 + 深色文字，青碧点睛短线 */
import { useRouter } from 'vue-router'

interface Props { title: string; subtitle?: string; back?: boolean }
withDefaults(defineProps<Props>(), { subtitle: '', back: false })
const router = useRouter()
function goBack(): void {
  if (window.history.length > 1) router.back()
  else router.replace('/home')
}
</script>

<template>
  <header class="mini-header">
    <div class="mini-header__inner">
      <button v-if="back" type="button" class="mini-header__back" aria-label="返回" @click="goBack">
        <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m15 18-6-6 6-6" /></svg>
      </button>
      <div class="mini-header__brand">
        <h1>{{ title }}</h1>
        <p v-if="subtitle">{{ subtitle }}</p>
      </div>
      <div class="mini-header__right"><slot name="right" /></div>
    </div>
  </header>
</template>

<style scoped lang="scss">
.mini-header {
  @include surface-header;
  // 滚动时顶部保持不动：吸顶在视口顶部，层级低于 TabBar(20)、高于内容
  position: sticky;
  top: 0;
  z-index: 15;
  // 灵动岛：顶部叠加 safe-area-inset-top；横屏刘海：左右叠加安全区
  padding: calc($sp-3 + #{$safe-top}) calc($sp-4 + #{$safe-right}) $sp-3 calc($sp-4 + #{$safe-left});
  @include tablet-up {
    padding: calc($sp-4 + #{$safe-top}) calc($sp-6 + #{$safe-right}) $sp-4 calc($sp-6 + #{$safe-left});
  }
  // 横屏低高度：压缩头部，给内容留更多垂直空间
  @media (min-width: $bp-tablet) and (max-height: 500px) {
    padding: calc($sp-2 + #{$safe-top}) calc($sp-5 + #{$safe-right}) $sp-2 calc($sp-5 + #{$safe-left});
  }

  &__inner {
    @include flex-between;
    position: relative;
    z-index: 1;
    gap: $sp-3;
  }

  &__back {
    @include flex-center;
    flex-shrink: 0;
    width: 34px;
    height: 34px;
    margin-left: -6px;
    border-radius: $radius-pill;
    background: $ink-50;
    border: 1px solid $border-color;
    color: $text-primary;
    @include pressable(.92);
    @include tablet-up { width: 44px; height: 44px; }
  }

  &__brand {
    flex: 1;
    min-width: 0;
    h1 {
      @include title-font;
      @include flex-center;
      justify-content: flex-start;
      gap: $sp-2;
      font-size: $fs-xl;
      font-weight: $fw-bold;
      line-height: 1.25;
      letter-spacing: -.01em;
      @include tablet-up { font-size: $fs-2xl; }
      // v6 青碧点睛短线：唯一高饱和元素，建立品牌记忆点
      &::before {
        content: '';
        flex-shrink: 0;
        width: 3px;
        height: 17px;
        border-radius: $radius-pill;
        background: $brand-accent;
        @include tablet-up { height: 21px; }
      }
    }
    p {
      margin-top: 4px;
      margin-left: 11px;
      font-size: $fs-xs;
      color: $text-muted;
      letter-spacing: .2px;
      @include tablet-up { font-size: $fs-sm; margin-top: 6px; }
    }
  }

  &__right {
    flex-shrink: 0;
    font-size: $fs-xs;
    color: $text-secondary;
  }
}
</style>
