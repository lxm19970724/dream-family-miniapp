<script setup lang="ts">
/** 公告中心浮层（v2）：底部抽屉滑入 + 精致列表与详情 */
import { computed, ref, watch } from 'vue'
import type { Announcement } from '@/types'

interface Props { open: boolean; announcements: Announcement[] }
const props = defineProps<Props>()
const emit = defineEmits<{ 'update:open': [value: boolean] }>()

const kind = ref<'全部' | '公告' | '通知'>('全部')
/** 当前展开的公告 id（手风琴）：详情就地展开在条目下方，点击有即时反馈 */
const activeId = ref<string | null>(null)

const visible = computed(() => props.announcements.filter((item) => (
  (kind.value === '全部' || item.kind === kind.value) && item.status === 'published'
)))

watch(() => props.open, (open) => {
  if (!open) activeId.value = null
})

function toggle(id: string): void {
  activeId.value = activeId.value === id ? null : id
}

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
        <li v-for="item in visible" :key="item.id" :class="{ 'is-open': activeId === item.id }">
          <button
            type="button"
            class="sheet__row-btn"
            :aria-expanded="activeId === item.id"
            @click="toggle(item.id)"
          >
            <span class="sheet__row-main">
              <span class="sheet__row-title">
                <span v-if="item.pinned" class="sheet__pin">置顶</span>
                <strong>{{ item.title }}</strong>
              </span>
              <span class="sheet__chevron" aria-hidden="true">›</span>
            </span>
            <span class="sheet__date">{{ item.publishedAt }}</span>
          </button>
          <div v-if="activeId === item.id" class="sheet__detail">
            <p>{{ item.content }}</p>
          </div>
        </li>
      </ul>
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
    // 固定高度 + 内部列表滚动：展开/收起详情时面板不再忽高忽低
    height: 76dvh;
    display: flex;
    flex-direction: column;
    overflow: hidden;
    padding: $sp-3 $sp-5 calc($sp-6 + #{$safe-bottom});
    background: $card-white;
    border-radius: $radius-2xl $radius-2xl 0 0;
    box-shadow: 0 -8px 40px rgba($ink-900, .18);
    animation: sheet-up-centered $dur-slow $ease-out both;
    @include tablet-dialog(680px);
    @include tablet-up { height: min(80dvh, 720px); padding: $sp-6; }
  }

  &__handle {
    flex-shrink: 0;
    width: 36px;
    height: 4px;
    margin: 0 auto $sp-3;
    border-radius: $radius-pill;
    background: $ink-200;
    @include tablet-up { display: none; }
  }

  &__header {
    @include flex-between;
    flex-shrink: 0;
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
    flex-shrink: 0;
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
    flex: 1;
    min-height: 0;
    overflow-y: auto;
    overscroll-behavior: contain;
    -webkit-overflow-scrolling: touch;
    @include scroll-hidden; // 列表内部滚动，隐藏滚动条
    li { border-bottom: 1px solid $border-color; }
  }

  &__row-btn {
    @include pressable;
    display: block;
    width: 100%;
    padding: $sp-3 0;
    text-align: left;
  }
  &__row-main { @include flex-between; gap: $sp-2; }
  &__row-title { @include flex-center; justify-content: flex-start; gap: $sp-2; min-width: 0; flex: 1; }
  strong { font-size: 14px; color: $text-primary; font-weight: 500; }
  &__date { display: block; font-size: 11px; color: $text-muted; margin-top: 3px; }

  &__chevron {
    flex-shrink: 0;
    color: $text-muted;
    font-size: 18px;
    line-height: 1;
    transition: transform $dur-base $ease-out;
    li.is-open & { transform: rotate(90deg); color: $brand-purple; }
  }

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
    padding: 0 0 $sp-3;
    p { font-size: 13px; color: $text-secondary; line-height: $lh-relaxed; white-space: pre-wrap; }
  }
}
</style>
