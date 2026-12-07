<script setup lang="ts">
/** 小程序 · 审批中心（家族管理）：加分申请 / 兑换 / 减分申诉 / 管理员调整申诉，四类待办一处处理 */
import { computed, onMounted, ref } from 'vue'
import MiniHeader from '@/components/MiniHeader.vue'
import EmptyState from '@/components/EmptyState.vue'
import StatusTag from '@/components/StatusTag.vue'
import ImageViewer from '@/components/ImageViewer.vue'
import { useSession } from '@/stores/session'
import { notify } from '@/composables/toast'
import { getManageableMembers } from '@/services/pointsAdmin'
import {
  fetchPointApplications, fetchRedemptions, fetchDeductAppeals, fetchLedgerAppeals,
  reviewPointApplication, reviewRedemption, reviewDeductAppeal, reviewLedgerAppeal,
  type DeductAppealRow, type LedgerAppealRow,
} from '@/services/approvals'
import type { Member, PointApplication, Redemption } from '@/types'

type TabKey = 'apply' | 'redeem' | 'deduct' | 'ledger'
type ReviewAction = 'approve' | 'reject' | 'fulfill'

const session = useSession()
const tab = ref<TabKey>('apply')
const loading = ref(true)
const members = ref<Member[]>([])
const applications = ref<PointApplication[]>([])
const redemptions = ref<Redemption[]>([])
const deductAppeals = ref<DeductAppealRow[]>([])
const ledgerAppeals = ref<LedgerAppealRow[]>([])

const totals = computed(() => ({
  apply: applications.value.length,
  redeem: redemptions.value.length,
  deduct: deductAppeals.value.length,
  ledger: ledgerAppeals.value.length,
}))
const allTotal = computed(() => Object.values(totals.value).reduce((sum, n) => sum + n, 0))
const tabs: { key: TabKey; label: string }[] = [
  { key: 'apply', label: '加分申请' },
  { key: 'redeem', label: '兑换审批' },
  { key: 'deduct', label: '减分申诉' },
  { key: 'ledger', label: '调整申诉' },
]
const operator = computed(() => session.name || session.account)

async function load(): Promise<void> {
  loading.value = true
  const [memberList, appList, redeemList, deductList, ledgerList] = await Promise.all([
    getManageableMembers().catch(() => []),
    fetchPointApplications().catch(() => []),
    fetchRedemptions().catch(() => []),
    fetchDeductAppeals().catch(() => []),
    fetchLedgerAppeals().catch(() => []),
  ])
  members.value = memberList
  applications.value = appList
  redemptions.value = redeemList
  deductAppeals.value = deductList
  ledgerAppeals.value = ledgerList
  loading.value = false
}
onMounted(load)

function nameOf(memberId: string): string {
  return members.value.find((m) => m.id === memberId)?.name ?? memberId
}

/** —— 审核动作：通过直接执行，驳回走原因浮层 —— */
const rejecting = ref<{ kind: TabKey; id: string; title: string } | null>(null)
const rejectNote = ref('')
const processingId = ref('')

async function doReview(kind: TabKey, id: string, action: ReviewAction, note = ''): Promise<void> {
  processingId.value = `${kind}:${id}`
  try {
    let result: { ok: boolean; message: string }
    if (kind === 'apply') {
      result = await reviewPointApplication(id, action === 'approve' ? 'approve' : 'reject', operator.value, note)
    } else if (kind === 'redeem') {
      result = await reviewRedemption(id, action, operator.value, note)
    } else if (kind === 'deduct') {
      result = await reviewDeductAppeal(id, action === 'approve' ? 'approve' : 'reject', operator.value, note)
    } else {
      result = await reviewLedgerAppeal(id, action === 'approve' ? 'approve' : 'reject', operator.value, note)
    }
    notify(result.message, result.ok ? 'success' : 'error')
    if (result.ok) {
      rejecting.value = null
      rejectNote.value = ''
      await load()
    }
  } finally {
    processingId.value = ''
  }
}

function openReject(kind: TabKey, id: string, title: string): void {
  rejecting.value = { kind, id, title }
  rejectNote.value = ''
}
function confirmReject(): void {
  if (!rejecting.value) return
  if (!rejectNote.value.trim()) return notify('请填写驳回原因', 'error')
  void doReview(rejecting.value.kind, rejecting.value.id, 'reject', rejectNote.value.trim())
}

/** —— 凭证图预览 —— */
const viewer = ref<{ images: string[]; index: number } | null>(null)
function openViewer(images: string[], index: number): void { viewer.value = { images, index } }

function busy(kind: TabKey, id: string): boolean { return processingId.value === `${kind}:${id}` }
</script>

<template>
  <main class="mini-approvals">
    <MiniHeader title="审批中心" subtitle="家族管理 · 四类待办一处处理" back>
      <template #right><span class="mini-approvals__total number-font">待办 {{ allTotal }}</span></template>
    </MiniHeader>

    <div class="mini-approvals__tabs">
      <button
        v-for="item in tabs"
        :key="item.key"
        type="button"
        :class="{ 'is-active': tab === item.key }"
        @click="tab = item.key"
      >{{ item.label }}<i v-if="totals[item.key]">{{ totals[item.key] }}</i></button>
    </div>

    <p v-if="loading" class="mini-approvals__state">正在加载待审事项…</p>

    <!-- 加分申请 -->
    <template v-else-if="tab === 'apply'">
      <section class="mini-approvals__card animate-rise-1">
        <h2><span class="mini-approvals__bar" aria-hidden="true" />待审加分申请 <small>{{ applications.length }} 条</small></h2>
        <EmptyState v-if="!applications.length" title="暂无待审申请" description="成员提交加分申请后会出现在这里" glyph="≡" />
        <article v-for="app in applications" :key="app.id" class="mini-approvals__item">
          <div class="mini-approvals__head">
            <strong>{{ nameOf(app.memberId) }}</strong>
            <span class="number-font is-gain">+{{ app.points }}</span>
          </div>
          <p>{{ app.itemName }}<template v-if="app.reason"> · {{ app.reason }}</template></p>
          <small>{{ app.appliedAt }}</small>
          <div v-if="app.attachments?.length" class="mini-approvals__thumbs">
            <img v-for="(img, i) in app.attachments" :key="i" :src="img" alt="申请凭证" @click="openViewer(app.attachments!, i)" />
          </div>
          <div class="mini-approvals__actions">
            <button type="button" class="is-reject" :disabled="!!processingId" @click="openReject('apply', app.id, nameOf(app.memberId))">驳回</button>
            <button type="button" class="is-approve" :disabled="!!processingId" @click="doReview('apply', app.id, 'approve')">{{ busy('apply', app.id) ? '处理中…' : '通过并加分' }}</button>
          </div>
        </article>
      </section>
    </template>

    <!-- 兑换审批 -->
    <template v-else-if="tab === 'redeem'">
      <section class="mini-approvals__card animate-rise-1">
        <h2><span class="mini-approvals__bar" aria-hidden="true" />待处理兑换申请 <small>{{ redemptions.length }} 条</small></h2>
        <p class="mini-approvals__hint">通过 = 进入待发放（积分已在申请时扣除）；驳回会返还积分；发放后订单完成。</p>
        <EmptyState v-if="!redemptions.length" title="暂无待处理兑换" description="成员提交兑换后会出现在这里" glyph="▤" />
        <article v-for="item in redemptions" :key="item.id" class="mini-approvals__item">
          <div class="mini-approvals__head">
            <strong>{{ item.itemName }}</strong>
            <StatusTag :value="item.status" :label="item.status === 'approved' ? '待发放' : '待审核'" :tone="item.status === 'approved' ? 'purple' : 'coral'" />
          </div>
          <p>{{ nameOf(item.memberId) }} · <span class="number-font is-loss">-{{ item.cost }}</span> 积分</p>
          <p v-if="item.note" class="mini-approvals__note">备注：{{ item.note }}</p>
          <small>{{ item.applied }}</small>
          <div class="mini-approvals__actions" :class="{ 'is-three': item.status === 'pending' }">
            <template v-if="item.status === 'pending'">
              <button type="button" class="is-reject" :disabled="!!processingId" @click="openReject('redeem', item.id, item.itemName)">驳回</button>
              <button type="button" class="is-approve" :disabled="!!processingId" @click="doReview('redeem', item.id, 'approve')">{{ busy('redeem', item.id) ? '处理中…' : '通过' }}</button>
            </template>
            <button v-else type="button" class="is-approve" :disabled="!!processingId" @click="doReview('redeem', item.id, 'fulfill')">{{ busy('redeem', item.id) ? '处理中…' : '确认发放' }}</button>
          </div>
        </article>
      </section>
    </template>

    <!-- 减分申诉 -->
    <template v-else-if="tab === 'deduct'">
      <section class="mini-approvals__card animate-rise-1">
        <h2><span class="mini-approvals__bar" aria-hidden="true" />待审减分申诉 <small>{{ deductAppeals.length }} 条</small></h2>
        <EmptyState v-if="!deductAppeals.length" title="暂无待审申诉" description="成员对减分登记提出申诉后会出现在这里" glyph="≡" />
        <article v-for="row in deductAppeals" :key="row.id" class="mini-approvals__item">
          <div class="mini-approvals__head">
            <strong>{{ nameOf(row.memberId) }}</strong>
            <span class="number-font is-loss">-{{ row.points }}</span>
          </div>
          <p>{{ row.itemName }} · {{ row.reason || '—' }}</p>
          <p class="mini-approvals__appeal">申诉理由：{{ row.appealReason || '—' }}</p>
          <small>{{ row.appealedAt }}</small>
          <div class="mini-approvals__actions">
            <button type="button" class="is-reject" :disabled="!!processingId" @click="openReject('deduct', row.id, nameOf(row.memberId))">维持扣分</button>
            <button type="button" class="is-approve" :disabled="!!processingId" @click="doReview('deduct', row.id, 'approve')">{{ busy('deduct', row.id) ? '处理中…' : '通过并返还' }}</button>
          </div>
        </article>
      </section>
    </template>

    <!-- 管理员调整申诉 -->
    <template v-else>
      <section class="mini-approvals__card animate-rise-1">
        <h2><span class="mini-approvals__bar" aria-hidden="true" />待审调整申诉 <small>{{ ledgerAppeals.length }} 条</small></h2>
        <EmptyState v-if="!ledgerAppeals.length" title="暂无待审申诉" description="成员对管理员手动减分提出申诉后会出现在这里" glyph="≡" />
        <article v-for="row in ledgerAppeals" :key="row.id" class="mini-approvals__item">
          <div class="mini-approvals__head">
            <strong>{{ nameOf(row.memberId) }}</strong>
            <span class="number-font is-loss">{{ row.amount }}</span>
          </div>
          <p>{{ row.reason || '管理员调整' }} · {{ row.operator || '系统' }}</p>
          <p class="mini-approvals__appeal">申诉理由：{{ row.appealReason || '—' }}</p>
          <div v-if="row.appealAttachments.length" class="mini-approvals__thumbs">
            <img v-for="(img, i) in row.appealAttachments" :key="i" :src="img" alt="申诉凭证" @click="openViewer(row.appealAttachments, i)" />
          </div>
          <small>{{ row.appealedAt }}</small>
          <div class="mini-approvals__actions">
            <button type="button" class="is-reject" :disabled="!!processingId" @click="openReject('ledger', row.id, nameOf(row.memberId))">维持扣分</button>
            <button type="button" class="is-approve" :disabled="!!processingId" @click="doReview('ledger', row.id, 'approve')">{{ busy('ledger', row.id) ? '处理中…' : '通过并返还' }}</button>
          </div>
        </article>
      </section>
    </template>

    <!-- 驳回原因浮层 -->
    <div v-if="rejecting" class="mini-approvals__modal">
      <div class="mini-approvals__modal-mask" @click="rejecting = null" />
      <section class="mini-approvals__modal-panel">
        <header><h3>驳回 / 维持原判</h3><button type="button" @click="rejecting = null">×</button></header>
        <p>{{ rejecting.title }}</p>
        <label class="mini-approvals__field">
          <span>处理说明 <i>（必填）</i></span>
          <textarea v-model="rejectNote" rows="3" maxlength="200" placeholder="请说明驳回原因，成员端可见…" />
        </label>
        <button type="button" class="mini-approvals__submit is-reject" :disabled="!!processingId" @click="confirmReject">{{ processingId ? '提交中…' : '确认提交' }}</button>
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
.mini-approvals {
  padding-bottom: $sp-6;

  &__total { padding: 5px 12px; border-radius: $radius-pill; background: rgba($brand-purple, .1); color: $brand-purple; font-size: 12px; font-weight: 600; }
  &__tabs {
    display: flex; gap: $sp-2; overflow-x: auto; padding: $section-gap $sp-4 0;
    button {
      flex-shrink: 0; display: flex; align-items: center; gap: 4px;
      padding: 8px 14px; border-radius: $radius-pill; background: $card-white;
      color: $text-secondary; font-size: 12px; box-shadow: $shadow-xs; @include pressable;
      i { font-style: normal; font-size: 11px; font-weight: 700; color: $brand-purple; }
      &.is-active { background: $grad-brand; color: $text-inverse; font-weight: 600; box-shadow: $shadow-glow-purple; i { color: $text-inverse; } }
    }
  }
  &__state { padding: $sp-10 $sp-4; text-align: center; color: $text-muted; font-size: 12px; }
  &__hint { margin: -$sp-1 0 $sp-3; padding: $sp-2 $sp-3; border-radius: $radius-sm; background: rgba($brand-gold, .1); color: $text-secondary; font-size: 11px; line-height: 1.5; }
  &__card {
    margin: $section-gap $sp-4 0; padding: $sp-4; border-radius: $radius-lg;
    background: $card-white; box-shadow: $shadow-sm;
    h2 { @include title-font; @include flex-center; justify-content: flex-start; gap: $sp-2; font-size: 15px; margin-bottom: $sp-3; small { font-size: 11px; font-weight: 400; color: $text-muted; } }
  }
  &__bar { width: 3px; height: 14px; border-radius: $radius-pill; background: $grad-brand; }

  &__item {
    padding: $sp-3 0; border-bottom: 1px solid $border-color;
    &:last-child { border-bottom: none; padding-bottom: 0; }
  }
  &__head { @include flex-between; strong { font-size: 13px; color: $text-primary; font-weight: 600; } .number-font { font-size: 15px; font-weight: 650; } }
  &__item p { margin: 5px 0; font-size: 12px; color: $text-secondary; line-height: 1.5; }
  &__item small { font-size: 11px; color: $text-muted; }
  &__note, &__appeal { color: $text-muted !important; font-size: 11px !important; }
  &__appeal { padding: $sp-2; border-radius: $radius-sm; background: $ink-50; }
  &__thumbs { display: flex; gap: $sp-2; flex-wrap: wrap; margin: $sp-2 0; img { width: 52px; height: 52px; border-radius: $radius-sm; object-fit: cover; } }
  &__actions {
    display: flex; gap: $sp-2; margin-top: $sp-3;
    button { flex: 1; padding: 8px 0; border-radius: $radius-md; font-size: 12px; font-weight: 600; @include pressable; &:disabled { opacity: .6; } }
    .is-reject { background: rgba($color-danger, .1); color: $color-danger; }
    .is-plain { background: $ink-50; color: $text-secondary; }
    .is-approve { background: $grad-brand; color: $text-inverse; }
    &.is-three button { font-size: 11px; }
  }
  .is-gain { color: $color-success; }
  .is-loss { color: $color-danger; }

  &__modal { position: fixed; inset: 0; z-index: 60; @include flex-center; align-items: flex-end; }
  &__modal-mask { position: absolute; inset: 0; background: rgba($ink-900, .45); }
  &__modal-panel {
    position: relative; width: 100%; max-width: $mini-width; padding: $sp-4;
    border-radius: $radius-2xl $radius-2xl 0 0; background: $card-white;
    box-shadow: $shadow-modal; animation: sheet-up $dur-base $ease-out both;
    header { @include flex-between; margin-bottom: $sp-3; h3 { @include title-font; font-size: 16px; } button { font-size: 24px; color: $text-muted; line-height: 1; } }
    > p { font-size: 12px; color: $text-secondary; margin-bottom: $sp-3; }
  }
  &__field { display: grid; gap: $sp-2; margin-bottom: $sp-3; > span { font-size: 12px; color: $text-primary; font-weight: 500; i { font-style: normal; color: $text-muted; font-weight: 400; } } textarea { width: 100%; padding: 9px 11px; border: 1px solid $border-color; border-radius: $radius-md; background: $ink-50; font-size: 12px; resize: vertical; line-height: 1.6; } }
  &__submit { width: 100%; padding: 12px; border-radius: $radius-md; background: $grad-brand; color: $text-inverse; font-size: 13px; font-weight: 600; &.is-reject { background: $color-danger; } &:disabled { opacity: .6; } }
}

@include tablet-up {
  .mini-approvals {
    &__tabs { padding: $section-gap-lg $sp-6 0; button { padding: 10px 20px; font-size: 13px; } }
    &__card { margin: $section-gap-lg $sp-6 0; padding: $sp-5; h2 { font-size: 18px; } }
    &__item p { font-size: 13px; }
  }
  .mini-approvals__modal-panel { @include tablet-dialog(640px); padding: $sp-6; }
}
</style>
