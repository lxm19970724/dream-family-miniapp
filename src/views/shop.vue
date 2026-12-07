<script setup lang="ts">
/** 小程序商城（v2·品牌精致升级）：积分 / 全部在架商品 / 热门兑换 / 发起兑换（不做道具类型筛选） */
import { computed, reactive, ref } from 'vue'
import MiniHeader from '@/components/MiniHeader.vue'
import StatusTag from '@/components/StatusTag.vue'
import EmptyState from '@/components/EmptyState.vue'
import RewardIcon from '@/components/RewardIcon.vue'
import { useDemo } from '@/stores/demo'
import { useSession } from '@/stores/session'
import { submitRedemption } from '@/services/redemptions'
import { notify } from '@/composables/toast'

const demo = useDemo()
const session = useSession()
const applyItemId = ref('')
const form = reactive({ note: '' })

const me = computed(() => demo.members.find((item) => item.account === session.account) ?? null)

const onSale = computed(() => demo.items.filter((item) => item.status === 'on'))
const hotItems = computed(() => [...onSale.value].sort((a, b) => b.cost - a.cost).slice(0, 3))

const submitting = ref(false)
function openApply(itemId: string): void {
  applyItemId.value = itemId
  form.note = ''
}
async function submit(): Promise<void> {
  if (!session.memberId) { notify('成员身份未登记', 'error'); return }
  submitting.value = true
  try {
    const result = await submitRedemption({
      memberId: session.memberId,
      itemId: applyItemId.value,
      note: form.note,
    })
    notify(result.message, result.ok ? 'success' : 'error')
    if (result.ok) applyItemId.value = ''
  } finally {
    submitting.value = false
  }
}
</script>

<template>
  <main class="mini-shop">
    <MiniHeader title="兑换商城" subtitle="用积分兑换家族专属福利">
      <template #right><span class="mini-shop__points number-font">◇ {{ me?.points ?? 0 }}</span></template>
    </MiniHeader>

    <!-- 积分余额卡 -->
    <section class="mini-shop__balance animate-rise-1">
      <div class="mini-shop__balance-main">
        <span class="mini-shop__balance-label">可用积分</span>
        <strong class="number-font">{{ me?.points ?? 0 }}</strong>
      </div>
      <div class="mini-shop__balance-divider" aria-hidden="true" />
      <div class="mini-shop__balance-side">
        <span>冻结积分</span>
        <strong class="number-font">{{ me?.frozen ?? 0 }}</strong>
      </div>
      <router-link to="/requests" class="mini-shop__balance-link">我的申请 ›</router-link>
      <span class="mini-shop__balance-spark" aria-hidden="true">✦</span>
    </section>

    <!-- 热门兑换 -->
    <section class="mini-shop__hot animate-rise-2">
      <div class="mini-shop__section-head">
        <h2><span class="mini-shop__section-bar" aria-hidden="true" />热门兑换</h2>
        <span class="mini-shop__hot-hint">HOT</span>
      </div>
      <div class="mini-shop__hot-row">
        <div v-for="item in hotItems" :key="item.id" class="mini-shop__hot-card" :style="{ background: `linear-gradient(135deg, ${item.g1}, ${item.g2})` }">
          <span class="mini-shop__hot-shine" aria-hidden="true" />
          <span class="mini-shop__hot-glyph"><RewardIcon :glyph="item.glyph" :label="item.name" :size="34" /></span>
          <strong>{{ item.name }}</strong>
          <small class="number-font">{{ item.cost }} 积分</small>
        </div>
      </div>
    </section>

    <!-- 商品列表（不按道具类型做筛选，全部在架商品统一展示） -->
    <section v-if="onSale.length" class="mini-shop__list">
      <article v-for="item in onSale" :key="item.id" class="mini-shop__item">
        <div class="mini-shop__glyph" :style="{ background: `linear-gradient(135deg, ${item.g1}, ${item.g2})` }"><RewardIcon :glyph="item.glyph" :label="item.name" :size="30" /></div>
        <div class="mini-shop__info">
          <strong>{{ item.name }}</strong>
          <p>{{ item.desc }}</p>
          <StatusTag :value="item.stock > 0 ? 'on' : 'off'" :label="item.stock > 0 ? `库存 ${item.stock}` : '已兑完'" :tone="item.stock > 0 ? 'green' : 'gray'" />
        </div>
        <div class="mini-shop__action">
          <span class="number-font">{{ item.cost }}<small> 积分</small></span>
          <button type="button" :disabled="item.stock <= 0 || (me?.points ?? 0) < item.cost" @click="openApply(item.id)">兑换</button>
        </div>
      </article>
    </section>
    <EmptyState v-else title="暂无在架商品" description="商品上架后会显示在这里" glyph="◇" />

    <!-- 兑换申请浮层 -->
    <div v-if="applyItemId" class="apply-sheet">
      <div class="apply-sheet__mask" @click="applyItemId = ''" />
      <section class="apply-sheet__panel">
        <div class="apply-sheet__handle" aria-hidden="true" />
        <header><h3>发起兑换申请</h3><button type="button" aria-label="关闭" @click="applyItemId = ''">×</button></header>
        <div class="apply-sheet__product">
          <span><RewardIcon :glyph="demo.items.find((item) => item.id === applyItemId)?.glyph || ''" :label="demo.items.find((item) => item.id === applyItemId)?.name || ''" :size="26" /></span>
          <p>商品：<strong>{{ demo.items.find((item) => item.id === applyItemId)?.name }}</strong></p>
        </div>
        <label>备注<textarea v-model="form.note" rows="2" placeholder="可选，补充说明兑换用途" /></label>
        <button type="button" class="apply-sheet__submit" :disabled="submitting" @click="submit">{{ submitting ? '提交中…' : '提交申请' }}</button>
      </section>
    </div>
  </main>
</template>

<style scoped lang="scss">
.mini-shop {
  padding-bottom: $sp-6;

  &__points { color: $brand-yellow-700; font-weight: $fw-bold; font-size: $fs-sm; }

  // —— 余额 ——
  &__balance {
    @include flex-center;
    position: relative;
    gap: $sp-4;
    margin: $section-gap $sp-4 0;
    padding: $sp-4;
    overflow: hidden;
    border-radius: $radius-lg;
    background: $grad-brand;
    box-shadow: $shadow-glow-purple;
    color: $text-inverse;
  }
  &__balance-main { display: flex; flex-direction: column; gap: 2px; strong { font-size: 28px; font-weight: 650; line-height: 1; } }
  &__balance-label { font-size: 11px; color: rgba($text-inverse, .82); }
  &__balance-divider { width: 1px; height: 34px; background: rgba($text-inverse, .22); }
  &__balance-side { display: flex; flex-direction: column; gap: 4px; span { font-size: 12px; color: rgba($text-inverse, .72); } strong { font-size: 15px; font-weight: 600; } }
  &__balance-link {
    margin-left: auto;
    padding: 6px 12px;
    border-radius: $radius-pill;
    background: rgba($text-inverse, .16);
    font-size: 12px;
    white-space: nowrap;
    @include pressable;
  }
  &__balance-spark { position: absolute; right: -12px; top: -20px; font-size: 70px; color: rgba($text-inverse, .08); line-height: 1; }

  // —— 热门 ——
  &__hot { margin: $section-gap $sp-4 0; }
  &__section-head { @include flex-between; margin-bottom: $sp-3; h2 { @include title-font; @include flex-center; justify-content: flex-start; gap: $sp-2; font-size: 16px; color: $text-primary; } }
  &__section-bar { width: 3px; height: 15px; border-radius: $radius-pill; background: $grad-brand; }
  &__hot-hint { font-family: $font-number; font-size: 11px; font-weight: 700; letter-spacing: 1.5px; color: $brand-coral; }
  &__hot-row { display: grid; grid-template-columns: repeat(3, 1fr); gap: $sp-2; }
  &__hot-card {
    @include flex-center;
    @include pressable;
    position: relative;
    flex-direction: column;
    gap: 4px;
    padding: $sp-4 4px;
    border-radius: $radius-md;
    color: $text-inverse;
    overflow: hidden;
    box-shadow: $shadow-sm;
    strong { font-size: 11px; @include ellipsis; max-width: 100%; font-weight: 600; }
    small { font-size: 12px; opacity: .9; }
  }
  &__hot-shine { position: absolute; top: -20px; right: -20px; width: 60px; height: 60px; border-radius: 50%; background: rgba($text-inverse, .12); }
  &__hot-glyph { font-size: 26px; line-height: 1; filter: drop-shadow(0 2px 4px rgba($ink-900, .15)); }

  // —— 商品列表 ——
  &__list { padding: $sp-2 $sp-4; display: grid; gap: $sp-3; }
  &__item {
    @include flex-center;
    @include card-elevated;
    gap: $sp-3;
    padding: $sp-3;
  }
  &__glyph { @include flex-center; width: 48px; height: 48px; border-radius: $radius-md; color: $text-inverse; font-size: 22px; flex-shrink: 0; box-shadow: $shadow-sm; }
  &__info { flex: 1; min-width: 0; strong { font-size: 13px; color: $text-primary; font-weight: 600; } p { font-size: 12px; color: $text-muted; margin: 3px 0 6px; @include ellipsis; } }
  &__action { display: flex; flex-direction: column; align-items: flex-end; gap: 8px; span { color: $brand-purple; font-weight: 650; font-size: 16px; small { font-size: 12px; font-weight: 400; } } button { padding: 6px 14px; border-radius: $radius-pill; background: $grad-brand; color: $text-inverse; font-size: 11px; font-weight: 500; box-shadow: $shadow-glow-purple; @include pressable; &:disabled { background: $ink-200; color: $text-muted; box-shadow: none; } } }
}

// —— 兑换浮层 ——
.apply-sheet {
  position: fixed;
  inset: 0;
  z-index: 50;
  &__mask { position: absolute; inset: 0; background: rgba($ink-900, .5); backdrop-filter: blur(2px); animation: fade-in $dur-base $ease-out both; }
  &__panel {
    position: absolute;
    left: 50%;
    bottom: 0;
    transform: translateX(-50%);
    width: 100%;
    max-width: $mini-width;
    padding: $sp-3 $sp-5 $sp-6;
    border-radius: $radius-2xl $radius-2xl 0 0;
    background: $card-white;
    box-shadow: 0 -8px 40px rgba($ink-900, .18);
    animation: sheet-up-centered $dur-slow $ease-out both;
    header { @include flex-between; margin-bottom: $sp-3; h3 { @include title-font; font-size: 19px; color: $text-primary; } button { @include flex-center; @include pressable; width: 28px; height: 28px; border-radius: 50%; background: $ink-50; color: $text-secondary; font-size: 20px; } }
    label { display: grid; gap: 5px; margin-bottom: $sp-3; font-size: 11px; color: $text-secondary; input, textarea { padding: 10px 12px; border: 1px solid $border-color; border-radius: $radius-md; font-size: 12px; background: $ink-50; transition: border-color $dur-fast $ease-out; &:focus { border-color: $brand-purple; } } }
  }
  &__handle { width: 36px; height: 4px; margin: 0 auto $sp-3; border-radius: $radius-pill; background: $ink-200; }
  &__product { @include flex-center; justify-content: flex-start; gap: $sp-3; margin-bottom: $sp-4; padding: $sp-3; border-radius: $radius-md; background: linear-gradient(135deg, rgba($brand-purple, .06), rgba($color-info, .04)); span { @include flex-center; width: 38px; height: 38px; border-radius: $radius-sm; background: $grad-brand; color: $text-inverse; font-size: 18px; } p { font-size: 12px; color: $text-secondary; strong { color: $text-primary; } } }
  &__submit { width: 100%; padding: 13px; border-radius: $radius-md; background: $grad-brand; color: $text-inverse; font-size: 14px; font-weight: 600; box-shadow: $shadow-glow-purple; @include pressable; }
}

// —— 平板适配（≥720px）：双栏商品列表 + 放大卡片 + 居中对话框 ——
@include tablet-up {
  .mini-shop {
    &__balance { margin: $section-gap-lg $sp-6 0; padding: $sp-6; }
    &__balance-main strong { font-size: 36px; }
    &__hot { margin: $section-gap-lg $sp-6 0; }
    &__section-head h2 { font-size: 20px; }
    &__hot-row { gap: $sp-4; }
    &__hot-card { padding: $sp-6 4px; gap: $sp-2; strong { font-size: 14px; } small { font-size: 12px; } }
    &__hot-glyph { font-size: 34px; }
    // 商品双栏
    &__list { grid-template-columns: repeat(2, minmax(0, 1fr)); gap: $sp-4; padding: $sp-4 $sp-6; }
    &__item { padding: $sp-4; gap: $sp-4; }
    &__glyph { width: 56px; height: 56px; font-size: 26px; }
    &__info strong { font-size: 15px; } &__info p { font-size: 12px; }
    &__action span { font-size: 18px; } &__action button { padding: 8px 16px; font-size: 12px; }
  }
  .apply-sheet__panel {
    @include tablet-dialog(640px);
    padding: $sp-6;
    header h3 { font-size: 22px; }
    label { font-size: 12px; input, textarea { font-size: 14px; padding: 12px 14px; } }
  }
  .apply-sheet__handle { display: none; }
}
</style>
