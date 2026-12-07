<script setup lang="ts">
/** 小程序 · 家族公告：分类筛选 + 详情浮层（对齐 PC my-notices） */
import { computed, onMounted, ref } from 'vue'
import MiniHeader from '@/components/MiniHeader.vue'
import KpiCard from '@/components/KpiCard.vue'
import EmptyState from '@/components/EmptyState.vue'
import StatusTag from '@/components/StatusTag.vue'
import { getAnnouncements } from '@/services/member'
import type { Announcement } from '@/types'

const announcements = ref<Announcement[]>([])
const loading = ref(true)
const kind = ref<'全部' | '公告' | '通知'>('全部')
const active = ref<Announcement | null>(null)

onMounted(async () => {
  try {
    const list = await getAnnouncements()
    announcements.value = list.slice().sort((a, b) => {
      if (a.pinned !== b.pinned) return a.pinned ? -1 : 1
      return b.publishedAt.localeCompare(a.publishedAt)
    })
  } catch {
    announcements.value = []
  } finally {
    loading.value = false
  }
})

const pinnedCount = computed(() => announcements.value.filter((a) => a.pinned).length)
const noticeCount = computed(() => announcements.value.filter((a) => a.kind === '通知').length)
const announceCount = computed(() => announcements.value.filter((a) => a.kind === '公告').length)
const filtered = computed(() => announcements.value.filter((a) => kind.value === '全部' || a.kind === kind.value))

function open(a: Announcement): void { active.value = a }
</script>

<template>
  <main class="mini-notices">
    <MiniHeader title="家族公告" subtitle="家族通知与重要信息" back />

    <section class="mini-notices__kpis animate-rise-1">
      <KpiCard label="已发布" :value="announcements.length" tone="purple" />
      <KpiCard label="置顶" :value="pinnedCount" tone="coral" />
      <KpiCard label="公告" :value="announceCount" tone="yellow" />
      <KpiCard label="通知" :value="noticeCount" tone="purple" />
    </section>

    <section class="mini-notices__list animate-rise-2">
      <div class="mini-notices__tabs">
        <button
          v-for="k in (['全部', '公告', '通知'] as const)"
          :key="k"
          type="button"
          :class="{ 'is-active': kind === k }"
          @click="kind = k"
        >{{ k }}</button>
      </div>

      <p v-if="loading" class="mini-notices__state">正在加载公告…</p>
      <EmptyState v-else-if="!filtered.length" title="暂无公告" description="家族公告会显示在这里" glyph="◈" />

      <article
        v-for="a in filtered"
        :key="a.id"
        class="mini-notices__item"
        :class="{ 'is-pinned': a.pinned }"
        @click="open(a)"
      >
        <div class="mini-notices__item-head">
          <span class="mini-notices__type" :class="a.kind === '公告' ? 'is-announce' : 'is-notice'">{{ a.kind }}</span>
          <StatusTag v-if="a.pinned" value="published" label="置顶" tone="coral" />
          <span v-if="a.auto" class="mini-notices__auto">自动公告</span>
          <time class="mini-notices__time">{{ a.publishedAt }}</time>
        </div>
        <h3>{{ a.title }}</h3>
        <p class="mini-notices__summary">{{ a.content }}</p>
        <div class="mini-notices__item-foot">
          <span>发布人 · {{ a.publisher || '家族管理' }}</span>
          <span class="mini-notices__more">查看详情 ›</span>
        </div>
      </article>
    </section>

    <!-- 详情浮层 -->
    <div v-if="active" class="mini-notices__modal" role="dialog" aria-label="公告详情">
      <div class="mini-notices__modal-mask" @click="active = null" />
      <section class="mini-notices__modal-panel">
        <header class="mini-notices__modal-head">
          <span class="mini-notices__type" :class="active.kind === '公告' ? 'is-announce' : 'is-notice'">{{ active.kind }}</span>
          <button type="button" aria-label="关闭" @click="active = null">×</button>
        </header>
        <h2>{{ active.title }}</h2>
        <div class="mini-notices__modal-meta">
          <span>{{ active.publisher || '家族管理' }}</span>
          <time>{{ active.publishedAt }}</time>
          <StatusTag v-if="active.pinned" value="published" label="置顶" tone="coral" />
          <span v-if="active.auto" class="mini-notices__auto">重大变更自动公告</span>
        </div>
        <img v-if="active.image" :src="active.image" alt="公告图片" class="mini-notices__modal-img" />
        <p class="mini-notices__modal-content">{{ active.content }}</p>
      </section>
    </div>
  </main>
</template>

<style scoped lang="scss">
.mini-notices {
  padding-bottom: $sp-6;
  &__kpis { display: grid; grid-template-columns: repeat(4, 1fr); gap: $sp-2; padding: $section-gap $sp-4 0; }
  :deep(.kpi-card) { padding: $sp-3 $sp-1; }
  :deep(.kpi-card__value) { font-size: 18px; }
  :deep(.kpi-card__label) { font-size: 12px; }

  &__list { margin: $section-gap $sp-4 0; }
  &__tabs { @include flex-center; gap: $sp-2; margin-bottom: $sp-3; button { flex: 1; padding: 8px; border-radius: $radius-pill; background: $card-white; color: $text-secondary; font-size: 12px; box-shadow: $shadow-xs; transition: all $dur-base $ease-out; &.is-active { background: $grad-brand; color: $text-inverse; font-weight: 600; box-shadow: $shadow-glow-purple; } } }
  &__state { padding: $sp-10 $sp-4; text-align: center; color: $text-muted; font-size: 12px; }

  &__item { @include card-elevated; padding: $sp-4; margin-bottom: $sp-3; cursor: pointer; @include pressable(1); &.is-pinned { border-left: 3px solid $brand-coral; } }
  &__item-head { @include flex-center; justify-content: flex-start; gap: $sp-2; }
  &__type { flex-shrink: 0; padding: 2px 8px; border-radius: $radius-pill; font-size: 12px; font-weight: 600; &.is-announce { background: rgba($brand-purple, .1); color: $brand-purple-600; } &.is-notice { background: rgba($color-info, .1); color: $color-info; } }
  &__auto { flex-shrink: 0; padding: 2px 7px; border-radius: $radius-pill; background: rgba($brand-yellow, .2); color: $brand-yellow-700; font-size: 11px; }
  &__time { margin-left: auto; font-size: 12px; color: $text-muted; flex-shrink: 0; }
  &__item h3 { margin: $sp-3 0 $sp-2; font-size: 14px; color: $text-primary; font-weight: 600; line-height: 1.4; }
  &__summary { @include ellipsis-lines(2); font-size: 11px; color: $text-secondary; line-height: 1.6; }
  &__item-foot { @include flex-between; margin-top: $sp-3; padding-top: $sp-2; border-top: 1px solid $border-color; span { font-size: 12px; color: $text-muted; } }
  &__more { color: $brand-purple !important; font-weight: 500; }

  &__modal { position: fixed; inset: 0; z-index: 60; @include flex-center; align-items: flex-end; }
  &__modal-mask { position: absolute; inset: 0; background: rgba($ink-900, .45); }
  &__modal-panel { position: relative; width: 100%; max-width: $mini-width; max-height: 80vh; overflow-y: auto; padding: $sp-5 $sp-4; border-radius: $radius-2xl $radius-2xl 0 0; background: $card-white; box-shadow: $shadow-modal; animation: sheet-up $dur-base $ease-out both; }
  &__modal-head { @include flex-between; margin-bottom: $sp-3; button { font-size: 24px; color: $text-muted; line-height: 1; } }
  &__modal-panel h2 { @include title-font; font-size: 18px; color: $text-primary; line-height: 1.4; margin-bottom: $sp-3; }
  &__modal-meta { @include flex-center; justify-content: flex-start; flex-wrap: wrap; gap: $sp-2; padding-bottom: $sp-3; border-bottom: 1px solid $border-color; span, time { font-size: 12px; color: $text-muted; } }
  &__modal-img { width: 100%; border-radius: $radius-md; margin-top: $sp-3; }
  &__modal-content { margin-top: $sp-4; font-size: 13px; color: $text-secondary; line-height: 1.8; white-space: pre-wrap; }
}

// —— 平板适配（≥720px）：公告双栏 + 居中对话框 ——
@include tablet-up {
  .mini-notices {
    &__kpis { gap: $sp-4; padding: $section-gap-lg $sp-6 0; }
    :deep(.kpi-card) { padding: $sp-5 $sp-2; }
    :deep(.kpi-card__value) { font-size: 24px; }
    :deep(.kpi-card__label) { font-size: 12px; }
    // 公告双栏
    &__list { margin: $section-gap-lg $sp-6 0; display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: $sp-4; align-content: start; }
    &__tabs button { padding: 10px; font-size: 13px; }
    &__item { margin-bottom: 0; padding: $sp-5; }
    &__item h3 { font-size: 16px; }
    &__summary { font-size: 12px; }
    &__type { font-size: 11px; } &__time { font-size: 11px; }
    &__state { font-size: 13px; }
  }
  .mini-notices__modal-panel {
    @include tablet-dialog(720px);
    padding: $sp-6;
    h2 { font-size: 22px; }
    .mini-notices__modal-content { font-size: 14px; }
  }
}
</style>
