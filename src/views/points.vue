<script setup lang="ts">
/** 小程序 · 我的积分：流水时间线 + 申请加分 + 扣分申诉（对齐 PC my-points） */
import { computed, onMounted, reactive, ref } from 'vue'
import MiniHeader from '@/components/MiniHeader.vue'
import KpiCard from '@/components/KpiCard.vue'
import EmptyState from '@/components/EmptyState.vue'
import StatusTag from '@/components/StatusTag.vue'
import ImageViewer from '@/components/ImageViewer.vue'
import { useDemo } from '@/stores/demo'
import { useSession } from '@/stores/session'
import { notify } from '@/composables/toast'
import {
  getMyLedger, getMyDeductions, getMyApplyItems, getMyApplications, submitApply,
  uploadApplyImage, appealDeduction, appealLedger,
} from '@/services/member'
import { silentRefresh } from '@/services/content'
import type { PointFlowRow, PointDeduction, PointApplyItem, PointApplication } from '@/types'

const demo = useDemo()
const session = useSession()
const me = computed(() => demo.members.find((item) => item.account === session.account) ?? null)

const flows = ref<PointFlowRow[]>([])
const deductions = ref<PointDeduction[]>([])
const applyItems = ref<PointApplyItem[]>([])
const applications = ref<PointApplication[]>([])
const loading = ref(true)
const keyword = ref('')
const filter = ref<'全部' | '加分' | '减分'>('全部')
const pageSize = 6
const page = ref(1)

const gainCount = computed(() => flows.value.filter((r) => r.kind === 'gain').length)
const lossCount = computed(() => flows.value.filter((r) => r.kind === 'loss').length)
const totalChange = computed(() => flows.value.reduce((sum, r) => sum + r.amount, 0))
const redeemed = computed(() => flows.value.filter((r) => r.tag === '兑换扣减').reduce((s, r) => s + Math.abs(r.amount), 0))

const filtered = computed(() => flows.value.filter((r) => {
  if (filter.value === '加分' && r.kind !== 'gain') return false
  if (filter.value === '减分' && r.kind !== 'loss') return false
  if (keyword.value.trim()) {
    const kw = keyword.value.trim().toLowerCase()
    return `${r.reason}${r.operator}${r.tag}`.toLowerCase().includes(kw)
  }
  return true
}))
const paged = computed(() => filtered.value.slice(0, page.value * pageSize))
const hasMore = computed(() => paged.value.length < filtered.value.length)

function setFilter(value: typeof filter.value): void { filter.value = value; page.value = 1 }

async function load(): Promise<void> {
  loading.value = true
  const [ledger, deds, items, apps] = await Promise.all([
    getMyLedger().catch(() => []),
    getMyDeductions().catch(() => []),
    getMyApplyItems().catch(() => []),
    getMyApplications().catch(() => []),
  ])
  flows.value = ledger
  deductions.value = deds
  applyItems.value = items
  applications.value = apps
  loading.value = false
}
onMounted(load)

/** —— 申请加分弹窗 —— */
const showApply = ref(false)
const applyForm = reactive({ itemId: '', reason: '', attachments: [] as string[] })
const applyUploading = ref(false)
const applying = ref(false)
function openApply(): void {
  applyForm.itemId = applyItems.value[0]?.id ?? ''
  applyForm.reason = ''
  applyForm.attachments = []
  showApply.value = true
}
async function onApplyImage(file: File): Promise<void> {
  if (!file) return
  if (file.size > 2 * 1024 * 1024) return notify('单张图片不超过 2MB', 'error')
  if (applyForm.attachments.length >= 3) return notify('最多上传 3 张凭证', 'error')
  applyUploading.value = true
  try {
    const url = await uploadApplyImage(file)
    applyForm.attachments.push(url)
  } catch {
    notify('上传失败，请重试', 'error')
  } finally {
    applyUploading.value = false
  }
}
function removeApplyImage(index: number): void { applyForm.attachments.splice(index, 1) }
async function submitApplyNow(): Promise<void> {
  if (!applyForm.itemId) return notify('请选择加分项', 'error')
  applying.value = true
  try {
    const result = await submitApply(applyForm.itemId, applyForm.reason, applyForm.attachments)
    notify(result.message, result.ok ? 'success' : 'error')
    if (result.ok) {
      showApply.value = false
      await silentRefresh()
      await load()
    }
  } finally {
    applying.value = false
  }
}

/** —— 申诉弹窗（减分项 / 手动减分） ——
 * 后端契约：仅「管理员手动减分流水」支持凭证图（LedgerAppealReq.attachments）；
 * 减分项申诉 PointAppealReq 只有 reason，故该类不展示上传入口。
 */
const showAppeal = ref(false)
const appealTarget = ref<{ kind: 'deduction' | 'ledger'; id: string; name: string } | null>(null)
const appealReason = ref('')
const appealAttachments = ref<string[]>([])
const appealing = ref(false)
const appealUploading = ref(false)
function openAppeal(kind: 'deduction' | 'ledger', id: string, name: string): void {
  appealTarget.value = { kind, id, name }
  appealReason.value = ''
  appealAttachments.value = []
  showAppeal.value = true
}
async function onAppealImage(file: File): Promise<void> {
  if (!file) return
  if (file.size > 2 * 1024 * 1024) return notify('单张图片不超过 2MB', 'error')
  if (appealAttachments.value.length >= 3) return notify('最多上传 3 张凭证', 'error')
  appealUploading.value = true
  try {
    appealAttachments.value.push(await uploadApplyImage(file))
  } catch {
    notify('上传失败，请重试', 'error')
  } finally {
    appealUploading.value = false
  }
}
function removeAppealImage(index: number): void { appealAttachments.value.splice(index, 1) }
async function submitAppealNow(): Promise<void> {
  if (!appealTarget.value) return
  if (!appealReason.value.trim()) return notify('请填写申诉理由', 'error')
  appealing.value = true
  try {
    const result = appealTarget.value.kind === 'deduction'
      ? await appealDeduction(appealTarget.value.id, appealReason.value.trim())
      : await appealLedger(appealTarget.value.id, appealReason.value.trim(), appealAttachments.value)
    notify(result.message, result.ok ? 'success' : 'error')
    if (result.ok) {
      showAppeal.value = false
      await load()
    }
  } finally {
    appealing.value = false
  }
}

/** 申请状态 / 凭证图预览 */
const STATUS_LABEL: Record<string, string> = { pending: '审核中', approved: '已通过', rejected: '已驳回' }
const STATUS_TONE: Record<string, 'coral' | 'green' | 'gray'> = { pending: 'coral', approved: 'green', rejected: 'gray' }
const viewer = ref<{ images: string[]; index: number } | null>(null)
function openViewer(images: string[], index: number): void { viewer.value = { images, index } }

/** 可申诉的手动减分流水（manual 且扣减、未申诉） */
const appealableManual = computed(() => new Set(
  flows.value.filter((r) => r.tag === '管理员调整' && r.kind === 'loss' && !r.appealStatus).map((r) => r.id),
))
const activeDeductions = computed(() => deductions.value.filter((d) => d.status === 'active'))
</script>

<template>
  <main class="mini-points">
    <MiniHeader title="我的积分" subtitle="流水明细与积分维护" back>
      <template #right>
        <button type="button" class="mini-points__apply-btn" @click="openApply">申请加分</button>
      </template>
    </MiniHeader>

    <section class="mini-points__kpis animate-rise-1">
      <KpiCard label="可用积分" :value="me?.points ?? 0" tone="purple" hint="可兑换" />
      <KpiCard label="冻结积分" :value="me?.frozen ?? 0" tone="yellow" hint="审核中" />
      <KpiCard label="累计兑换" :value="redeemed" tone="coral" />
      <KpiCard label="变动合计" :value="totalChange" tone="purple" />
    </section>

    <!-- 成员常用入口：底部「积分」Tab 已承载积分与兑换，不再占用两个独立 Tab -->
    <nav class="mini-points__links animate-rise-2">
      <router-link to="/shop">
        <span class="mini-points__link-glyph" aria-hidden="true">◇</span>
        <span><strong>物品兑换</strong><small>用积分换福利</small></span>
        <span class="mini-points__link-arrow">›</span>
      </router-link>
      <router-link to="/requests">
        <span class="mini-points__link-glyph" aria-hidden="true">▤</span>
        <span><strong>我的申请</strong><small>兑换进度追踪</small></span>
        <span class="mini-points__link-arrow">›</span>
      </router-link>
    </nav>

    <!-- 仅列表区滚动：顶部 KPI 统计与快捷入口固定不动 -->
    <div class="mini-points__scroll">
    <!-- 我的加分申请状态回看 -->
    <section v-if="applications.length" class="mini-points__deduct animate-rise-2">
      <h2><span class="mini-points__bar" aria-hidden="true" />我的加分申请 <small>{{ applications.length }} 条</small></h2>
      <article v-for="app in applications" :key="app.id" class="mini-points__app">
        <div class="mini-points__app-head">
          <strong>{{ app.itemName }}</strong>
          <span class="number-font is-gain">+{{ app.points }}</span>
          <StatusTag :value="app.status" :label="STATUS_LABEL[app.status] ?? app.status" :tone="STATUS_TONE[app.status] ?? 'gray'" />
        </div>
        <small>{{ app.appliedAt }}<template v-if="app.reason"> · {{ app.reason }}</template></small>
        <p v-if="app.reviewNote" class="mini-points__app-note">审核说明：{{ app.reviewNote }}</p>
        <div v-if="app.attachments?.length" class="mini-points__app-thumbs">
          <img v-for="(img, i) in app.attachments" :key="i" :src="img" alt="申请凭证" @click="openViewer(app.attachments!, i)" />
        </div>
      </article>
    </section>

    <!-- 减分申诉入口 -->
    <section v-if="activeDeductions.length" class="mini-points__deduct animate-rise-2">
      <h2><span class="mini-points__bar" aria-hidden="true" />待处理减分</h2>
      <div v-for="d in activeDeductions" :key="d.id" class="mini-points__deduct-row">
        <div class="mini-points__deduct-info">
          <strong>{{ d.itemName }}</strong>
          <span class="number-font is-loss">-{{ d.points }}</span>
          <small>{{ d.reason }} · {{ d.operator }} · {{ d.deductedAt }}</small>
        </div>
        <button type="button" :disabled="d.status !== 'active'" @click="openAppeal('deduction', d.id, d.itemName)">
          {{ d.status === 'appealed' ? '审核中' : '申诉' }}
        </button>
      </div>
    </section>

    <!-- 流水 -->
    <section class="mini-points__flows animate-rise-3">
      <h2><span class="mini-points__bar" aria-hidden="true" />积分流水 <small>共 {{ flows.length }} 笔</small></h2>
      <div class="mini-points__filters">
        <button
          v-for="f in (['全部', '加分', '减分'] as const)"
          :key="f"
          type="button"
          :class="{ 'is-active': filter === f }"
          @click="setFilter(f)"
        >{{ f }}<i v-if="f === '加分'">{{ gainCount }}</i><i v-if="f === '减分'">{{ lossCount }}</i></button>
      </div>
      <input v-model="keyword" class="mini-points__search" type="search" placeholder="搜索事由 / 操作人" @input="page = 1" />

      <p v-if="loading" class="mini-points__state">正在加载积分流水…</p>
      <EmptyState v-else-if="!filtered.length" title="暂无流水" description="积分变动会记录在这里" glyph="≡" />

      <ul v-else class="mini-points__timeline">
        <li v-for="row in paged" :key="row.id" class="mini-points__flow" :class="row.kind === 'gain' ? 'is-gain' : 'is-loss'">
          <span class="mini-points__flow-dot" aria-hidden="true" />
          <div class="mini-points__flow-main">
            <div class="mini-points__flow-head">
              <strong>{{ row.tag }}</strong>
              <span class="number-font" :class="row.kind === 'gain' ? 'is-gain' : 'is-loss'">
                {{ row.kind === 'gain' ? '+' : '' }}{{ row.amount }}
              </span>
            </div>
            <p>{{ row.reason }}</p>
            <div class="mini-points__flow-foot">
              <small>{{ row.time }} · {{ row.operator }}</small>
              <button
                v-if="appealableManual.has(row.id)"
                type="button"
                class="mini-points__flow-appeal"
                @click="openAppeal('ledger', row.id, row.tag)"
              >申诉</button>
              <StatusTag v-else-if="row.appealStatus" :value="row.appealStatus" :label="row.appealStatus === 'appealed' ? '审核中' : row.appealStatus" />
            </div>
          </div>
        </li>
      </ul>
      <button v-if="hasMore" type="button" class="mini-points__more" @click="page++">加载更多</button>
    </section>
    </div>

    <!-- 申请加分弹窗 -->
    <div v-if="showApply" class="mini-points__modal" role="dialog" aria-label="申请加分">
      <div class="mini-points__modal-mask" @click="showApply = false" />
      <section class="mini-points__modal-panel">
        <header class="mini-points__modal-head"><h3>申请加分</h3><button type="button" @click="showApply = false">×</button></header>
        <div class="mini-points__modal-body">
          <label class="mini-points__field">
            <span>加分项</span>
            <select v-model="applyForm.itemId">
              <option v-for="item in applyItems" :key="item.id" :value="item.id">{{ item.name }}（+{{ item.points }} 分）</option>
            </select>
          </label>
          <label class="mini-points__field">
            <span>申请理由 <i>（选填）</i></span>
            <textarea v-model="applyForm.reason" rows="3" placeholder="简要说明加分事由…" />
          </label>
          <div class="mini-points__field">
            <span>凭证图片 <i>（选填，最多 3 张）</i></span>
            <div class="mini-points__uploads">
              <label v-for="(_, i) in applyForm.attachments" :key="i" class="mini-points__thumb">
                <img :src="applyForm.attachments[i]" alt="凭证" />
                <button type="button" @click="removeApplyImage(i)">×</button>
              </label>
              <label v-if="applyForm.attachments.length < 3" class="mini-points__upload">
                <span>{{ applyUploading ? '上传中…' : '+' }}</span>
                <input type="file" accept="image/jpeg,image/png,image/gif,image/webp" @change="(e) => { const f = (e.target as HTMLInputElement).files?.[0]; if (f) onApplyImage(f); (e.target as HTMLInputElement).value = '' }" />
              </label>
            </div>
          </div>
        </div>
        <footer class="mini-points__modal-foot">
          <button type="button" class="is-cancel" @click="showApply = false">取消</button>
          <button type="button" class="is-primary" :disabled="applying || applyUploading" @click="submitApplyNow">{{ applying ? '提交中…' : '提交申请' }}</button>
        </footer>
      </section>
    </div>

    <!-- 申诉弹窗 -->
    <div v-if="showAppeal" class="mini-points__modal" role="dialog" aria-label="扣分申诉">
      <div class="mini-points__modal-mask" @click="showAppeal = false" />
      <section class="mini-points__modal-panel">
        <header class="mini-points__modal-head"><h3>扣分申诉</h3><button type="button" @click="showAppeal = false">×</button></header>
        <div class="mini-points__modal-body">
          <p class="mini-points__appeal-target">申诉对象：<strong>{{ appealTarget?.name }}</strong></p>
          <label class="mini-points__field">
            <span>申诉理由 <i>（必填）</i></span>
            <textarea v-model="appealReason" rows="4" maxlength="500" placeholder="请说明申诉理由…" />
          </label>
          <div v-if="appealTarget?.kind === 'ledger'" class="mini-points__field">
            <span>凭证图片 <i>（选填，最多 3 张）</i></span>
            <div class="mini-points__uploads">
              <label v-for="(_, i) in appealAttachments" :key="i" class="mini-points__thumb">
                <img :src="appealAttachments[i]" alt="申诉凭证" />
                <button type="button" @click="removeAppealImage(i)">×</button>
              </label>
              <label v-if="appealAttachments.length < 3" class="mini-points__upload">
                <span>{{ appealUploading ? '上传中…' : '+' }}</span>
                <input type="file" accept="image/jpeg,image/png,image/gif,image/webp" @change="(e) => { const f = (e.target as HTMLInputElement).files?.[0]; if (f) onAppealImage(f); (e.target as HTMLInputElement).value = '' }" />
              </label>
            </div>
          </div>
        </div>
        <footer class="mini-points__modal-foot">
          <button type="button" class="is-cancel" @click="showAppeal = false">取消</button>
          <button type="button" class="is-primary" :disabled="appealing || appealUploading" @click="submitAppealNow">{{ appealing ? '提交中…' : '提交申诉' }}</button>
        </footer>
      </section>
    </div>

    <ImageViewer
      v-if="viewer"
      :images="viewer.images"
      :index="viewer.index"
      @update:index="viewer!.index = $event"
      @close="viewer = null"
    />
  </main>
</template>

<style scoped lang="scss">
.mini-points {
  // 固定视口高度：顶部 KPI 与快捷入口固定，下方列表区独立滚动
  display: flex;
  flex-direction: column;
  height: calc(100vh - 64px - #{$safe-bottom});
  overflow: hidden;
  @include tablet-up { height: calc(100vh - 80px - #{$safe-bottom}); }
  @media (min-width: $bp-tablet) and (max-height: 500px) { height: calc(100vh - 64px - #{$safe-bottom}); }
  > * { flex-shrink: 0; }
  &__scroll { flex: 1; min-height: 0; overflow-y: auto; -webkit-overflow-scrolling: touch; padding-bottom: $sp-6; }
  &__apply-btn { padding: 6px 14px; border-radius: $radius-pill; background: $brand-purple; color: $text-inverse; font-size: $fs-xs; font-weight: $fw-semibold; @include pressable; }
  &__kpis { display: grid; grid-template-columns: repeat(2, 1fr); gap: $sp-2; padding: $section-gap $sp-4 0; }
  &__links { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: $sp-2; padding: $section-gap $sp-4 0;
    a { @include flex-center; justify-content: flex-start; gap: $sp-2; padding: $sp-3; border-radius: $radius-md; background: $card-white; box-shadow: $shadow-sm; @include pressable;
      > span:nth-child(2) { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 2px; strong { font-size: 12px; color: $text-primary; font-weight: 600; } small { font-size: 11px; color: $text-muted; } } }
    &-glyph { @include flex-center; flex-shrink: 0; width: 30px; height: 30px; border-radius: $radius-sm; background: rgba($brand-purple, .1); color: $brand-purple; font-size: 16px; }
    &-arrow { color: $text-muted; font-size: 16px; }
    @include tablet-up { padding: $section-gap-lg $sp-6 0; a { padding: $sp-4; } }
  }
  &__deduct, &__flows { margin: $section-gap $sp-4 0; padding: $sp-4; border-radius: $radius-lg; background: $card-white; box-shadow: $shadow-sm; h2 { @include title-font; @include flex-center; justify-content: flex-start; gap: $sp-2; font-size: 15px; margin-bottom: $sp-3; small { font-size: 12px; font-weight: 400; color: $text-muted; } } }
  &__bar { width: 3px; height: 14px; border-radius: $radius-pill; background: $grad-brand; }
  &__app { padding: $sp-3 0; border-bottom: 1px solid $border-color; &:last-child { border-bottom: none; padding-bottom: 0; }
    &-head { @include flex-between; gap: $sp-2; strong { flex: 1; min-width: 0; font-size: 12px; color: $text-primary; font-weight: 600; @include ellipsis; } .number-font { font-size: 13px; font-weight: 650; color: $color-success; } }
    > small { display: block; margin-top: 4px; font-size: 11px; color: $text-muted; }
    &-note { margin: 5px 0 0; padding: $sp-2; border-radius: $radius-sm; background: $ink-50; font-size: 11px; color: $text-secondary; }
    &-thumbs { display: flex; gap: $sp-2; flex-wrap: wrap; margin-top: $sp-2; img { width: 48px; height: 48px; border-radius: $radius-sm; object-fit: cover; } }
  }
  &__deduct-row { @include flex-center; justify-content: space-between; gap: $sp-2; padding: $sp-3 0; border-bottom: 1px solid $border-color; &:last-child { border-bottom: none; padding-bottom: 0; } }
  &__deduct-info { flex: 1; min-width: 0; display: flex; flex-wrap: wrap; align-items: baseline; gap: $sp-1 $sp-2; strong { font-size: 12px; color: $text-primary; } .is-loss { color: $color-danger; font-size: 13px; font-weight: 600; } small { flex-basis: 100%; font-size: 12px; color: $text-muted; } }
  &__deduct-row button { flex-shrink: 0; padding: 5px 12px; border-radius: $radius-pill; background: rgba($color-danger, .1); color: $color-danger; font-size: 11px; font-weight: 600; @include pressable; &:disabled { background: $ink-50; color: $text-muted; } }

  &__filters { display: flex; gap: $sp-2; margin-bottom: $sp-3; button { @include flex-center; gap: 4px; padding: 6px 14px; border-radius: $radius-pill; background: $ink-50; color: $text-secondary; font-size: 11px; transition: all $dur-base $ease-out; i { font-style: normal; font-size: 11px; opacity: .7; } &.is-active { background: $grad-brand; color: $text-inverse; font-weight: 600; box-shadow: $shadow-glow-purple; } } }
  &__search { width: 100%; padding: 9px 12px; border: 1px solid $border-color; border-radius: $radius-md; font-size: 12px; background: $ink-50; &:focus { border-color: $brand-purple; } }
  &__state { padding: $sp-8 $sp-4; text-align: center; color: $text-muted; font-size: 12px; }
  &__timeline { margin-top: $sp-3; }
  &__flow { position: relative; display: flex; gap: $sp-3; padding: 0 0 $sp-4 $sp-2; &::before { content: ''; position: absolute; left: 5px; top: 12px; bottom: 0; width: 1px; background: $border-color; } &:last-child::before { display: none; } }
  &__flow-dot { flex-shrink: 0; width: 11px; height: 11px; margin-top: 3px; border-radius: 50%; border: 2px solid $card-white; box-shadow: 0 0 0 1px currentColor; &.is-gain, .is-gain & { color: $color-success; background: $color-success; } &.is-loss, .is-loss & { color: $color-danger; background: $color-danger; } }
  &__flow-main { flex: 1; min-width: 0; }
  &__flow-head { @include flex-between; strong { font-size: 12px; color: $text-primary; font-weight: 600; } .number-font { font-size: 14px; font-weight: 650; &.is-gain { color: $color-success; } &.is-loss { color: $color-danger; } } }
  &__flow-main p { margin: 3px 0; font-size: 11px; color: $text-secondary; line-height: 1.5; }
  &__flow-foot { @include flex-between; small { font-size: 12px; color: $text-muted; } }
  &__flow-appeal { padding: 3px 9px; border-radius: $radius-pill; background: rgba($color-danger, .1); color: $color-danger; font-size: 12px; font-weight: 600; }
  &__more { display: block; width: 100%; margin-top: $sp-2; padding: 9px; border-radius: $radius-md; background: $ink-50; color: $text-secondary; font-size: 11px; @include pressable; }

  &__modal { position: fixed; inset: 0; z-index: 60; @include flex-center; align-items: flex-end; }
  &__modal-mask { position: absolute; inset: 0; background: rgba($ink-900, .45); }
  &__modal-panel { position: relative; width: 100%; max-width: $mini-width; max-height: 85vh; overflow-y: auto; border-radius: $radius-2xl $radius-2xl 0 0; background: $card-white; box-shadow: $shadow-modal; animation: sheet-up $dur-base $ease-out both; }
  &__modal-head { @include flex-between; padding: $sp-4; border-bottom: 1px solid $border-color; h3 { @include title-font; font-size: 16px; } button { font-size: 24px; color: $text-muted; line-height: 1; } }
  &__modal-body { padding: $sp-4; display: grid; gap: $sp-4; }
  &__field { display: grid; gap: $sp-2; > span { font-size: 12px; color: $text-primary; font-weight: 500; i { font-style: normal; color: $text-muted; font-weight: 400; } } select, textarea { width: 100%; padding: 9px 11px; border: 1px solid $border-color; border-radius: $radius-md; font-size: 12px; background: $ink-50; &:focus { border-color: $brand-purple; } } textarea { resize: vertical; line-height: 1.6; } }
  &__uploads { display: flex; gap: $sp-2; flex-wrap: wrap; }
  &__thumb, &__upload { position: relative; @include flex-center; width: 62px; height: 62px; border-radius: $radius-md; overflow: hidden; }
  &__thumb { img { width: 100%; height: 100%; object-fit: cover; } button { position: absolute; top: 0; right: 0; width: 18px; height: 18px; border-radius: 0 0 0 8px; background: rgba($ink-900, .6); color: #fff; font-size: 12px; line-height: 1; } }
  &__upload { border: 1px dashed $brand-purple-200; background: $brand-purple-50; color: $brand-purple; font-size: 22px; span { pointer-events: none; } input { position: absolute; inset: 0; opacity: 0; cursor: pointer; } }
  &__appeal-target { padding: $sp-3; border-radius: $radius-md; background: $ink-50; font-size: 12px; color: $text-secondary; strong { color: $text-primary; } }
  &__modal-foot { @include flex-center; gap: $sp-2; padding: $sp-4; border-top: 1px solid $border-color; button { flex: 1; padding: 11px; border-radius: $radius-md; font-size: 12px; font-weight: 600; @include pressable; &.is-cancel { background: $ink-50; color: $text-secondary; } &.is-primary { background: $grad-brand; color: $text-inverse; box-shadow: $shadow-glow-purple; &:disabled { background: $ink-200; color: $text-muted; box-shadow: none; } } } }
}

// —— 平板适配（≥720px）：流水双栏 + 居中对话框 ——
@include tablet-up {
  .mini-points {
    &__apply-btn { font-size: 12px; padding: 8px 14px; }
    &__kpis { grid-template-columns: repeat(4, 1fr); gap: $sp-4; padding: $section-gap-lg $sp-6 0; }
    &__deduct, &__flows { margin: $section-gap-lg $sp-6 0; padding: $sp-5; h2 { font-size: 18px; } }
    &__filters button { padding: 8px 18px; font-size: 12px; }
    &__search { font-size: 13px; padding: 11px 14px; }
    // 时间线双栏
    &__timeline { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 0 $sp-6; }
    &__flow-head strong { font-size: 13px; }
    &__flow-main p { font-size: 12px; }
    &__state { font-size: 13px; }
  }
  .mini-points__modal-panel {
    @include tablet-dialog(680px);
    padding-bottom: 0;
    .mini-points__modal-head { padding: $sp-5 $sp-6; h3 { font-size: 19px; } }
    .mini-points__modal-body { padding: $sp-6; }
    .mini-points__modal-foot { padding: $sp-5 $sp-6; }
  }
}
</style>
