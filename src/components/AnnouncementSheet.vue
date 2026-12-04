<script setup lang="ts">
/** 公告中心浮层（v2）：底部抽屉滑入 + 精致列表与详情 */
import { computed, ref, watch } from 'vue'
import type { Announcement } from '@/types'

interface Props { open: boolean; announcements: Announcement[] }
const props = defineProps<Props>()
const emit = defineEmits<{ 'update:open': [value: boolean] }>()

const kind = ref<'全部' | '公告' | '通知'>('全部')
const active = ref<Announcement | null>(null)

const visible = computed(() => props.announcements.filter((item) => (
  (kind.value === '全部' || item.kind === kind.value) && item.status === 'published'
)))

watch(() => props.open, (open) => {
  if (!open) active.value = null
})

function close(): void {
  emit('update:open', false)
}
</script>

<template>
  <div v-if="open" class="sheet" role="dialog" aria-label="公告中心">
    <div class="sheet__mask" @click="close" />
    <section class="sheet__panel">
      <div class="sheet__handle" aria-hidden="true" />
      <header class="sheet__header">
        <h2>公告中心</h2>
        <button type="button" aria-label="关闭" @click="close">×</button>
      </header>
      <div class="sheet__tabs">
        <button
          v-for="item in (['全部', '公告', '通知'] as const)"
          :key="item"
          type="button"
          :class="{ 'is-active': kind === item }"
          @click="kind = item"
        >{{ item }}</button>
      </div>
      <ul class="sheet__list">
        <li v-for="item in visible" :key="item.id" @click="active = item">
          <span v-if="item.pinned" class="sheet__pin">置顶</span>
          <div class="sheet__row-main">
            <strong>{{ item.title }}</strong>
            <span class="sheet__chevron">›</span>
          </div>
          <p>{{ item.publishedAt }}</p>
        </li>
      </ul>
      <div v-if="active" class="sheet__detail">
        <h3>{{ active.title }}</h3>
        <p>{{ active.content }}</p>
        <button type="button" @click="active = null">收起详情</button>
      </div>
    </section>
  </div>
</template>

<style scoped lang="scss">
.sheet {
  position: fixed;
  inset: 0;
  z-index: 40;

  &__mask {
    position: absolute;
    inset: 0;
    background: rgba($ink-900, .5);
    backdrop-filter: blur(2px);
    animation: fade-in $dur-base $ease-out both;
  }

  &__panel {
    position: absolute;
    left: 50%;
    bottom: 0;
    transform: translateX(-50%);
    width: 100%;
    max-width: $mini-width;
    max-height: 76vh;
    overflow-y: auto;
    padding: $sp-3 $sp-5 calc($sp-6 + #{$safe-bottom});
    background: $card-white;
    border-radius: $radius-2xl $radius-2xl 0 0;
    box-shadow: 0 -8px 40px rgba($ink-900, .18);
    animation: sheet-up $dur-slow $ease-out both;
    @include scroll-thin;
    @include tablet-dialog(680px);
    @include tablet-up { padding: $sp-6; }
  }

  &__handle {
    width: 36px;
    height: 4px;
    margin: 0 auto $sp-3;
    border-radius: $radius-pill;
    background: $ink-200;
    @include tablet-up { display: none; }
  }

  &__header {
    @include flex-between;
    margin-bottom: $sp-4;
    h2 { @include title-font; font-size: 20px; color: $text-primary; }
    button {
      @include flex-center;
      @include pressable;
      width: 28px; height: 28px;
      border-radius: 50%;
      background: $ink-50;
      color: $text-secondary;
      font-size: 20px;
      line-height: 1;
    }
  }

  &__tabs {
    display: flex;
    gap: $sp-2;
    margin-bottom: $sp-2;
    button {
      padding: 6px 16px;
      border-radius: $radius-pill;
      background: $ink-50;
      color: $text-secondary;
      font-size: 12px;
      @include pressable;
      &.is-active { background: $grad-brand; color: $text-inverse; box-shadow: $shadow-glow-purple; }
    }
  }

  &__list {
    li {
      padding: $sp-3 0;
      border-bottom: 1px solid $border-color;
      cursor: pointer;
      @include pressable(1);
      &:active { background: rgba($brand-purple, .03); }
    }
    strong { font-size: 14px; color: $text-primary; font-weight: 500; }
    p { font-size: 11px; color: $text-muted; margin-top: 3px; }
  }

  &__row-main { @include flex-between; }

  &__chevron { color: $text-muted; font-size: 18px; }

  &__pin {
    display: inline-block;
    margin-right: $sp-2;
    padding: 1px 7px;
    border-radius: $radius-sm;
    background: rgba($brand-coral, .13);
    color: $brand-coral-600;
    font-size: 12px;
    font-weight: 600;
  }

  &__detail {
    margin-top: $sp-4;
    padding: $sp-4;
    border-radius: $radius-md;
    background: linear-gradient(135deg, rgba($brand-purple, .05), rgba($color-info, .03));
    border: 1px solid rgba($brand-purple, .08);
    h3 { font-size: 15px; font-weight: 600; color: $text-primary; margin-bottom: $sp-2; }
    p { font-size: 13px; color: $text-secondary; line-height: $lh-relaxed; }
    button { margin-top: $sp-3; color: $brand-purple; font-size: 12px; font-weight: 500; }
  }
}
</style>
