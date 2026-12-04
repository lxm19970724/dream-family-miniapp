<script setup lang="ts">
/** 小程序 · 我的申请（v2）：兑换申请进度时间线 */
import { computed, ref } from 'vue'
import MiniHeader from '@/components/MiniHeader.vue'
import StatusTag from '@/components/StatusTag.vue'
import EmptyState from '@/components/EmptyState.vue'
import { useDemo } from '@/stores/demo'
import { useSession } from '@/stores/session'

const demo = useDemo()
const session = useSession()
const activeStatus = ref('全部')

const myRequests = computed(() => demo.redemptions
  .filter((item) => !session.memberId || item.memberId === session.memberId)
  .sort((a, b) => b.applied.localeCompare(a.applied)))
const visible = computed(() => myRequests.value.filter((item) => (
  activeStatus.value === '全部' || item.status === activeStatus.value
)))

const LABEL: Record<string, string> = { pending: '待审核', approved: '已通过', fulfilled: '已发放', rejected: '已驳回' }
const TONE: Record<string, 'coral' | 'purple' | 'green' | 'gray'> = { pending: 'coral', approved: 'purple', fulfilled: 'green', rejected: 'gray' }
const tabs = ['全部', 'pending', 'approved', 'fulfilled', 'rejected']
</script>

<template>
  <main class="mini-requests">
    <MiniHeader title="我的申请" subtitle="兑换申请进度与历史" />
    <div class="mini-requests__tabs">
      <button v-for="tab in tabs" :key="tab" type="button" :class="{ 'is-active': activeStatus === tab }" @click="activeStatus = tab">{{ tab === '全部' ? '全部' : LABEL[tab] }}</button>
    </div>

    <div v-if="visible.length" class="mini-requests__list">
      <article v-for="item in visible" :key="item.id" class="mini-requests__item">
        <div class="mini-requests__top">
          <strong>{{ item.itemName }}</strong>
          <StatusTag :value="item.status" :label="LABEL[item.status] ?? item.status" :tone="TONE[item.status] ?? 'gray'" />
        </div>
        <p class="mini-requests__meta">
          <span class="mini-requests__meta-dot" aria-hidden="true" />
          申请时间 {{ item.applied }} · {{ item.cost }} 积分
        </p>
        <ol class="mini-requests__timeline">
          <li v-for="(step, index) in item.timeline" :key="index" :class="{ 'is-current': index === item.timeline.length - 1 }">
            <span class="mini-requests__dot" />
            <div class="mini-requests__step">
              <p>{{ step.text }}</p>
              <small>{{ step.t }} · {{ step.who }}</small>
            </div>
          </li>
        </ol>
      </article>
    </div>
    <EmptyState v-else title="暂无兑换申请" description="去商城挑选喜欢的福利吧" glyph="▤">
      <router-link to="/shop" class="mini-requests__go">去商城看看</router-link>
    </EmptyState>
  </main>
</template>

<style scoped lang="scss">
.mini-requests {
  padding-bottom: $sp-6;

  &__tabs {
    display: flex;
    gap: $sp-2;
    overflow-x: auto;
    padding: $sp-5 $sp-4 $sp-2;
    @include scroll-hidden;
    button {
      white-space: nowrap;
      padding: 7px 15px;
      border-radius: $radius-pill;
      background: $card-white;
      color: $text-secondary;
      font-size: 12px;
      box-shadow: $shadow-xs;
      @include pressable;
      &.is-active { background: $grad-brand; color: $text-inverse; font-weight: 500; box-shadow: $shadow-glow-purple; }
    }
  }

  &__list { padding: $sp-2 $sp-4; display: grid; gap: $sp-3; }
  &__item {
    @include card-elevated;
    padding: $sp-4;
  }
  &__top { @include flex-between; strong { font-size: 14px; color: $text-primary; font-weight: 600; } }
  &__meta {
    @include flex-center;
    justify-content: flex-start;
    gap: 6px;
    margin-top: $sp-2;
    font-size: 11px;
    color: $text-secondary;
  }
  &__meta-dot { width: 4px; height: 4px; border-radius: 50%; background: $text-muted; }

  &__timeline {
    position: relative;
    margin-top: $sp-4;
    padding: $sp-3 $sp-3 0;
    border-radius: $radius-md;
    background: $ink-50;
    li {
      position: relative;
      display: flex;
      gap: $sp-3;
      padding-bottom: $sp-4;
      &:not(:last-child)::before {
        content: '';
        position: absolute;
        left: 5px; top: 13px; bottom: 0;
        width: 2px;
        background: $ink-200;
      }
      &:last-child { padding-bottom: 0; }
    }
  }
  &__dot {
    position: relative;
    z-index: 1;
    flex-shrink: 0;
    width: 12px; height: 12px;
    margin-top: 2px;
    border-radius: 50%;
    background: $ink-300;
    border: 2px solid $ink-50;
    box-shadow: 0 0 0 1px $ink-200;
  }
  li.is-current &__dot {
    background: $grad-brand;
    box-shadow: 0 0 0 2px rgba($brand-purple, .18);
    animation: breathe 2.4s $ease-in-out infinite;
  }
  &__step {
    p { font-size: 12px; color: $text-secondary; }
    li.is-current & p { color: $text-primary; font-weight: 600; }
    small { display: block; margin-top: 2px; font-size: 12px; color: $text-muted; }
  }

  &__go {
    display: inline-block;
    margin-top: $sp-4;
    padding: 10px 24px;
    border-radius: $radius-pill;
    background: $grad-brand;
    color: $text-inverse;
    font-size: 12px;
    font-weight: 600;
    box-shadow: $shadow-glow-purple;
    @include pressable;
  }
}

// —— 平板适配（≥720px）：申请卡片双栏 + 放大字号 ——
@include tablet-up {
  .mini-requests {
    &__tabs { padding: $sp-6 $sp-6 $sp-2; button { padding: 9px 20px; font-size: 13px; } }
    // 申请卡片双栏
    &__list { grid-template-columns: repeat(2, minmax(0, 1fr)); gap: $sp-4; padding: $sp-4 $sp-6; }
    &__item { padding: $sp-5; }
    &__top strong { font-size: 16px; }
    &__meta { font-size: 12px; }
    &__step p { font-size: 13px; } &__step small { font-size: 11px; }
  }
}
</style>
