<script setup lang="ts">
/**
 * 小程序 · 公告管理（家族管理）：公告发布/置顶。
 * 动态隐藏/展示已迁至家族动态页（moments.vue），管理者在动态卡片上就地操作。
 */
import { computed, reactive, ref } from 'vue'
import MiniHeader from '@/components/MiniHeader.vue'
import EmptyState from '@/components/EmptyState.vue'
import StatusTag from '@/components/StatusTag.vue'
import { useDemo } from '@/stores/demo'
import { notify } from '@/composables/toast'
import { publishAnnouncement, togglePinned } from '@/services/content'
import type { Announcement } from '@/types'

const demo = useDemo()
const showPublish = ref(false)
const publishing = ref(false)
const form = reactive({ title: '', content: '', kind: '公告' as Announcement['kind'], pinned: false })
const kinds: Announcement['kind'][] = ['公告', '通知']
const processingId = ref('')

const notices = computed(() => [...demo.announcements].sort((a, b) => (
  Number(b.pinned) - Number(a.pinned) || b.publishedAt.localeCompare(a.publishedAt)
)))

async function publish(): Promise<void> {
  if (!form.title.trim()) return notify('请填写公告标题', 'error')
  if (!form.content.trim()) return notify('请填写公告内容', 'error')
  publishing.value = true
  try {
    const result = await publishAnnouncement(form.title.trim(), form.content.trim(), form.pinned)
    notify(result.message, result.ok ? 'success' : 'error')
    if (result.ok) {
      showPublish.value = false
      form.title = ''
      form.content = ''
      form.pinned = false
    }
  } finally {
    publishing.value = false
  }
}

async function doPin(item: Announcement): Promise<void> {
  processingId.value = item.id
  try {
    const result = await togglePinned(item.id, !item.pinned)
    notify(result.message, result.ok ? 'success' : 'error')
  } finally {
    processingId.value = ''
  }
}
</script>

<template>
  <main class="mini-content-admin">
    <MiniHeader title="公告管理" subtitle="家族管理 · 发布与置顶公告" back>
      <template #right>
        <button type="button" class="mini-content-admin__add" @click="showPublish = true">+ 发布</button>
      </template>
    </MiniHeader>

    <section class="mini-content-admin__card animate-rise-1">
        <h2><span class="mini-content-admin__bar" aria-hidden="true" />公告列表 <small>共 {{ notices.length }} 条</small></h2>
        <EmptyState v-if="!notices.length" title="暂无公告" description="点击右上角发布第一条家族公告" glyph="◈" />
        <article v-for="item in notices" :key="item.id" class="mini-content-admin__item">
          <div class="mini-content-admin__head">
            <strong>{{ item.title }}</strong>
            <StatusTag :value="item.pinned ? 'pinned' : 'normal'" :label="item.pinned ? '已置顶' : '普通'" :tone="item.pinned ? 'coral' : 'gray'" />
          </div>
          <p class="mini-content-admin__content">{{ item.content }}</p>
          <div class="mini-content-admin__foot">
            <small>{{ item.kind }} · {{ item.publisher }} · {{ item.publishedAt }}</small>
            <button type="button" :disabled="processingId === item.id" @click="doPin(item)">{{ processingId === item.id ? '处理中…' : (item.pinned ? '取消置顶' : '置顶') }}</button>
          </div>
        </article>
    </section>

    <!-- 发布公告浮层 -->
    <div v-if="showPublish" class="mini-content-admin__modal">
      <div class="mini-content-admin__modal-mask" @click="showPublish = false" />
      <section class="mini-content-admin__modal-panel">
        <header><h3>发布公告</h3><button type="button" @click="showPublish = false">×</button></header>
        <label class="mini-content-admin__field">
          <span>标题 <i>（必填）</i></span>
          <input v-model="form.title" type="text" maxlength="60" placeholder="如：本周家族活动安排" />
        </label>
        <label class="mini-content-admin__field">
          <span>内容 <i>（必填）</i></span>
          <textarea v-model="form.content" rows="5" maxlength="1000" placeholder="输入公告正文…" />
        </label>
        <div class="mini-content-admin__field">
          <span>类型</span>
          <div class="mini-content-admin__kinds" role="group" aria-label="公告类型">
            <button
              v-for="item in kinds"
              :key="item"
              type="button"
              :class="{ 'is-active': form.kind === item }"
              :aria-pressed="form.kind === item"
              @click="form.kind = item"
            >{{ item }}</button>
          </div>
        </div>
        <label class="mini-content-admin__check">
          <input v-model="form.pinned" type="checkbox" /> 发布后置顶到首页
        </label>
        <button type="button" class="mini-content-admin__submit" :disabled="publishing" @click="publish">{{ publishing ? '发布中…' : '确认发布' }}</button>
      </section>
    </div>
  </main>
</template>

<style scoped lang="scss">
.mini-content-admin {
  padding-bottom: $sp-6;

  &__add { padding: 5px 12px; border-radius: $radius-pill; background: $grad-brand; color: $text-inverse; font-size: 12px; font-weight: 600; @include pressable; }
  &__card { margin: $section-gap $sp-4 0; padding: $sp-4; border-radius: $radius-lg; background: $card-white; box-shadow: $shadow-sm; h2 { @include title-font; @include flex-center; justify-content: flex-start; gap: $sp-2; font-size: 15px; margin-bottom: $sp-3; small { font-size: 11px; font-weight: 400; color: $text-muted; } } }
  &__bar { width: 3px; height: 14px; border-radius: $radius-pill; background: $grad-brand; }
  &__item { padding: $sp-3 0; border-bottom: 1px solid $border-color; &:last-child { border-bottom: none; padding-bottom: 0; } }
  &__head { @include flex-between; gap: $sp-2; strong { flex: 1; min-width: 0; font-size: 13px; color: $text-primary; font-weight: 600; @include ellipsis; } }
  &__content { margin: 6px 0; font-size: 12px; color: $text-secondary; line-height: 1.6; display: -webkit-box; -webkit-line-clamp: 3; -webkit-box-orient: vertical; overflow: hidden; }
  &__foot { @include flex-between; gap: $sp-2; small { font-size: 11px; color: $text-muted; } button { flex-shrink: 0; padding: 5px 12px; border-radius: $radius-pill; background: rgba($brand-purple, .1); color: $brand-purple; font-size: 11px; font-weight: 600; @include pressable; &:disabled { background: $ink-50; color: $text-muted; } } }

  &__modal { position: fixed; inset: 0; z-index: 60; @include flex-center; align-items: flex-end; }
  &__modal-mask { position: absolute; inset: 0; background: rgba($ink-900, .45); }
  &__modal-panel { position: relative; width: 100%; max-width: $mini-width; max-height: 85vh; overflow-y: auto; padding: $sp-4; border-radius: $radius-2xl $radius-2xl 0 0; background: $card-white; box-shadow: $shadow-modal; animation: sheet-up $dur-base $ease-out both; header { @include flex-between; margin-bottom: $sp-3; h3 { @include title-font; font-size: 16px; } button { font-size: 24px; color: $text-muted; line-height: 1; } } }
  &__field { display: grid; gap: $sp-2; margin-bottom: $sp-3; > span { font-size: 12px; color: $text-primary; font-weight: 500; i { font-style: normal; color: $text-muted; font-weight: 400; } } input, textarea { width: 100%; padding: 9px 11px; border: 1px solid $border-color; border-radius: $radius-md; background: $ink-50; font-size: 12px; &:focus { border-color: $brand-purple; } } textarea { resize: vertical; line-height: 1.6; } }
  &__kinds { display: grid; grid-template-columns: repeat(2, 1fr); gap: $sp-2; button { min-height: 38px; border: 1px solid $border-color; border-radius: $radius-md; background: $ink-50; color: $text-secondary; font-size: 12px; font-weight: 500; @include pressable; &.is-active { border-color: $brand-purple; background: rgba($brand-purple, .1); color: $brand-purple; font-weight: 600; } } }
  &__check { @include flex-center; justify-content: flex-start; gap: $sp-2; margin-bottom: $sp-4; font-size: 12px; color: $text-secondary; input { width: 16px; height: 16px; accent-color: $brand-purple; } }
  &__submit { width: 100%; padding: 12px; border-radius: $radius-md; background: $grad-brand; color: $text-inverse; font-size: 13px; font-weight: 600; box-shadow: $shadow-glow-purple; &:disabled { background: $ink-200; color: $text-muted; box-shadow: none; } }
}

@include tablet-up {
  .mini-content-admin {
    &__card { margin: $section-gap-lg $sp-6 0; padding: $sp-5; h2 { font-size: 18px; } }
    &__content { font-size: 13px; }
  }
  .mini-content-admin__modal-panel { @include tablet-dialog(640px); padding: $sp-6; }
}
</style>
