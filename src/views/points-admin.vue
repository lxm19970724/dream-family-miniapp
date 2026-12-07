<script setup lang="ts">
/** 小程序 · 积分管理（家族管理视角）：手动加减分 / 加分申请审核 / 全家族积分流水 */
import { computed, onMounted, reactive, ref, watch } from 'vue'
import MiniHeader from '@/components/MiniHeader.vue'
import EmptyState from '@/components/EmptyState.vue'
import StatusTag from '@/components/StatusTag.vue'
import { useSession } from '@/stores/session'
import { notify } from '@/composables/toast'
import {
  getManageableMembers, getAdminLedger, getPendingApplications, getAdjustRules,
  adjustMemberPoints, reviewApplication, type AdminLedgerRow, type AdjustRuleItem,
} from '@/services/pointsAdmin'
import type { Member, PointApplication } from '@/types'

const session = useSession()
const tab = ref<'adjust' | 'review' | 'ledger'>('adjust')
const loading = ref(true)
const members = ref<Member[]>([])
const ledger = ref<AdminLedgerRow[]>([])
const applications = ref<PointApplication[]>([])

const TYPE_TAG: Record<string, string> = {
  manual: '管理员调整', rule: '战报结算', auto: '深渊加分', redeem: '兑换扣减',
  refund: '积分退回', init: '初始积分', apply: '申请加分', deduct: '减分扣分', appeal: '申诉返还',
}

async function load(): Promise<void> {
  loading.value = true
  const [memberList, ledgerList, appList] = await Promise.all([
    getManageableMembers().catch(() => []),
    getAdminLedger().catch(() => []),
    getPendingApplications().catch(() => []),
  ])
  members.value = memberList
  ledger.value = ledgerList
  applications.value = appList
  await loadRules()
  loading.value = false
}
onMounted(load)

const memberKeyword = ref('')
const filteredMembers = computed(() => {
  const kw = memberKeyword.value.trim().toLowerCase()
  return members.value
    .filter((m) => !kw || `${m.name}${m.account}${m.id}`.toLowerCase().includes(kw))
    .slice(0, 60)
})

/** —— 手动加减分（对齐 PC：优先选预设规则，也可自定义） —— */
const form = reactive({ memberId: '', mode: 'gain' as 'gain' | 'loss', ruleId: '', amount: 1, reason: '' })
const selected = computed(() => members.value.find((m) => m.id === form.memberId) ?? null)
const submitting = ref(false)
const rules = ref<AdjustRuleItem[]>([])
const ruleItems = computed(() => rules.value)
const selectedRule = computed(() => rules.value.find((r) => r.id === form.ruleId) ?? null)

async function loadRules(): Promise<void> {
  rules.value = await getAdjustRules(form.mode).catch(() => [])
}
watch(() => form.mode, () => {
  form.ruleId = ''
  form.amount = 1
  form.reason = ''
  void loadRules()
})
/** 选中预设规则：自动带出分值与事由，和 PC 端 adjustItemId watcher 一致 */
watch(() => form.ruleId, (id) => {
  const item = ruleItems.value.find((r) => r.id === id)
  if (!item) return
  form.amount = item.points || 1
  form.reason = item.description ? `${item.name}（${item.description}）` : item.name
})

function pickMember(id: string): void { form.memberId = id }

async function submitAdjust(): Promise<void> {
  if (!form.memberId) return notify('请选择成员', 'error')
  const amount = Math.trunc(Number(form.amount))
  if (!Number.isFinite(amount) || amount <= 0) return notify('请输入大于 0 的分数', 'error')
  submitting.value = true
  try {
    const signed = form.mode === 'gain' ? amount : -amount
    const reason = form.reason.trim() || (form.mode === 'gain' ? '管理员加分' : '管理员扣分')
    const count = await adjustMemberPoints(form.memberId, signed, reason, session.name || session.account)
    if (count > 0) {
      notify(`${selected.value?.name ?? '成员'} 已${form.mode === 'gain' ? '加' : '扣'} ${amount} 积分`, 'success')
      form.reason = ''
      await load()
    } else {
      notify('操作未生效，请检查成员身份', 'error')
    }
  } catch (e) {
    notify(e instanceof Error ? e.message : '操作失败', 'error')
  } finally {
    submitting.value = false
  }
}

/** —— 加分申请审核 —— */
const rejecting = ref<PointApplication | null>(null)
const rejectNote = ref('')
const reviewingId = ref('')

function nameOf(memberId: string): string {
  return members.value.find((m) => m.id === memberId)?.name ?? memberId
}

async function doReview(app: PointApplication, action: 'approve' | 'reject', note = ''): Promise<void> {
  reviewingId.value = app.id
  try {
    await reviewApplication(app.id, action, session.name || session.account, note)
    notify(action === 'approve' ? '已通过并加分' : '已驳回申请', 'success')
    rejecting.value = null
    rejectNote.value = ''
    await load()
  } catch (e) {
    notify(e instanceof Error ? e.message : '审核失败', 'error')
  } finally {
    reviewingId.value = ''
  }
}
function confirmReject(): void {
  if (!rejectNote.value.trim()) return notify('请填写驳回原因', 'error')
  void doReview(rejecting.value!, 'reject', rejectNote.value.trim())
}
</script>

<template>
  <main class="mini-points-admin">
    <MiniHeader title="积分管理" subtitle="家族管理 · 加减分与审批" back />

    <!-- 底部「积分」Tab 的管理侧聚合入口：审批中心独立于加减分，避免重复实现 -->
    <router-link to="/approvals" class="mini-points-admin__approval-entry">
      <span class="mini-points-admin__approval-icon" aria-hidden="true">✓</span>
      <span><strong>审批中心</strong><small>加分 / 兑换 / 两类申诉</small></span>
      <span class="mini-points-admin__approval-arrow">›</span>
    </router-link>

    <div class="mini-points-admin__tabs">
      <button v-for="t in ([['adjust', '加减分'], ['review', `待审 ${applications.length}`], ['ledger', '积分流水']] as const)" :key="t[0]" type="button" :class="{ 'is-active': tab === t[0] }" @click="tab = t[0]">{{ t[1] }}</button>
    </div>

    <!-- 仅 tab 内容参与滚动：审批入口与 tabs 固定不动 -->
    <div class="mini-points-admin__scroll">
    <p v-if="loading" class="mini-points-admin__state">正在加载积分管理数据…</p>

    <!-- 手动加减分 -->
    <template v-else-if="tab === 'adjust'">
      <section class="mini-points-admin__card animate-rise-1">
        <h2><span class="mini-points-admin__bar" aria-hidden="true" />选择成员</h2>
        <input v-model="memberKeyword" type="search" placeholder="搜索昵称 / UID" />
        <div class="mini-points-admin__members">
          <button
            v-for="member in filteredMembers"
            :key="member.id"
            type="button"
            :class="{ 'is-active': form.memberId === member.id }"
            @click="pickMember(member.id)"
          >
            <strong>{{ member.name }}</strong>
            <small class="number-font">UID {{ member.account }} · {{ member.points }} 积分</small>
          </button>
        </div>
        <EmptyState v-if="!filteredMembers.length" title="没有匹配的成员" description="换个关键词试试" glyph="◈" />
      </section>

      <section class="mini-points-admin__card animate-rise-2">
        <h2><span class="mini-points-admin__bar" aria-hidden="true" />调整积分</h2>
        <p v-if="selected" class="mini-points-admin__target">当前成员：<strong>{{ selected.name }}</strong>（UID {{ selected.account }}）</p>
        <div class="mini-points-admin__segment">
          <button type="button" :class="{ 'is-active': form.mode === 'gain' }" @click="form.mode = 'gain'">加分</button>
          <button type="button" :class="{ 'is-active': form.mode === 'loss' }" @click="form.mode = 'loss'">扣分</button>
        </div>
        <label class="mini-points-admin__field">
          <span>{{ form.mode === 'gain' ? '加分项' : '减分项' }} <i>（预设规则，选填）</i></span>
          <select v-model="form.ruleId" class="mini-points-admin__select">
            <option value="">自定义（手动填写）</option>
            <option v-for="rule in ruleItems" :key="rule.id" :value="rule.id">{{ rule.name }} · {{ rule.points }} 分</option>
          </select>
        </label>
        <p v-if="selectedRule" class="mini-points-admin__rule-hint">已套用「{{ selectedRule.name }}」规则，分数与事由已自动填入</p>
        <label class="mini-points-admin__field">
          <span>分数</span>
          <input v-model.number="form.amount" type="number" min="1" step="1" />
        </label>
        <label class="mini-points-admin__field">
          <span>事由 <i>（选填）</i></span>
          <input v-model="form.reason" type="text" placeholder="如：本周深渊全勤奖励" />
        </label>
        <button type="button" class="mini-points-admin__submit" :disabled="submitting || !form.memberId" @click="submitAdjust">
          {{ submitting ? '提交中…' : `确认${form.mode === 'gain' ? '加' : '扣'}分` }}
        </button>
      </section>
    </template>

    <!-- 加分申请审核 -->
    <template v-else-if="tab === 'review'">
      <section class="mini-points-admin__card animate-rise-1">
        <h2><span class="mini-points-admin__bar" aria-hidden="true" />待审加分申请 <small>{{ applications.length }} 条</small></h2>
        <EmptyState v-if="!applications.length" title="暂无待审申请" description="成员提交加分申请后会出现在这里" glyph="≡" />
        <article v-for="app in applications" :key="app.id" class="mini-points-admin__application">
          <div class="mini-points-admin__application-head">
            <strong>{{ nameOf(app.memberId) }}</strong>
            <span class="number-font is-gain">+{{ app.points }}</span>
          </div>
          <p>{{ app.itemName }}<template v-if="app.reason"> · {{ app.reason }}</template></p>
          <small>{{ app.appliedAt }}</small>
          <div class="mini-points-admin__application-actions">
            <button type="button" class="is-reject" :disabled="!!reviewingId" @click="rejecting = app; rejectNote = ''">驳回</button>
            <button type="button" class="is-approve" :disabled="!!reviewingId" @click="doReview(app, 'approve')">{{ reviewingId === app.id ? '处理中…' : '通过并加分' }}</button>
          </div>
        </article>
      </section>
    </template>

    <!-- 积分流水 -->
    <template v-else>
      <section class="mini-points-admin__card animate-rise-1">
        <h2><span class="mini-points-admin__bar" aria-hidden="true" />全家族积分流水 <small>{{ ledger.length }} 笔</small></h2>
        <EmptyState v-if="!ledger.length" title="暂无流水" description="积分变动会记录在这里" glyph="≡" />
        <div v-for="row in ledger" :key="row.id" class="mini-points-admin__flow">
          <div class="mini-points-admin__flow-main">
            <div class="mini-points-admin__flow-head">
              <strong>{{ row.memberName || nameOf(row.memberId) }}</strong>
              <span class="number-font" :class="row.amount >= 0 ? 'is-gain' : 'is-loss'">{{ row.amount >= 0 ? '+' : '' }}{{ row.amount }}</span>
            </div>
            <p>{{ TYPE_TAG[row.type] ?? row.type }} · {{ row.reason || '—' }}</p>
            <small>{{ row.time }} · {{ row.operator }}</small>
          </div>
          <StatusTag v-if="row.appealStatus" :value="row.appealStatus" :label="row.appealStatus === 'appealed' ? '申诉中' : row.appealStatus" />
        </div>
      </section>
    </template>
    </div>

    <!-- 驳回原因浮层 -->
    <div v-if="rejecting" class="mini-points-admin__modal">
      <div class="mini-points-admin__modal-mask" @click="rejecting = null" />
      <section class="mini-points-admin__modal-panel">
        <header><h3>驳回申请</h3><button type="button" @click="rejecting = null">×</button></header>
        <p>成员：<strong>{{ nameOf(rejecting.memberId) }}</strong> · {{ rejecting.itemName }}</p>
        <label class="mini-points-admin__field">
          <span>驳回原因 <i>（必填）</i></span>
          <textarea v-model="rejectNote" rows="3" maxlength="200" placeholder="请说明驳回原因…" />
        </label>
        <button type="button" class="mini-points-admin__submit is-reject" :disabled="!!reviewingId" @click="confirmReject">{{ reviewingId ? '提交中…' : '确认驳回' }}</button>
      </section>
    </div>
  </main>
</template>

<style scoped lang="scss">
.mini-points-admin {
  // 固定视口高度：审批入口与 tabs 固定，下方 tab 内容独立滚动
  display: flex;
  flex-direction: column;
  height: calc(100vh - 64px - #{$safe-bottom});
  overflow: hidden;
  @include tablet-up { height: calc(100vh - 80px - #{$safe-bottom}); }
  @media (min-width: $bp-tablet) and (max-height: 500px) { height: calc(100vh - 64px - #{$safe-bottom}); }
  > * { flex-shrink: 0; }
  &__scroll { flex: 1; min-height: 0; overflow-y: auto; -webkit-overflow-scrolling: touch; padding-bottom: $sp-6; }

  &__approval-entry { @include flex-center; justify-content: flex-start; gap: $sp-3; margin: $section-gap $sp-4 0; padding: $sp-3 $sp-4; border-radius: $radius-lg; background: $grad-brand; color: $text-inverse; box-shadow: $shadow-glow-purple; @include pressable;
    > span:nth-child(2) { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 2px; strong { font-size: 13px; font-weight: 600; } small { font-size: 11px; opacity: .8; } }
    &-icon { @include flex-center; flex-shrink: 0; width: 30px; height: 30px; border-radius: $radius-pill; background: rgba($text-inverse, .18); font-size: 15px; font-weight: 700; }
    &-arrow { font-size: 18px; opacity: .8; }
    @include tablet-up { margin: $section-gap-lg $sp-6 0; padding: $sp-4 $sp-5; }
  }
  &__tabs { display: flex; gap: $sp-2; padding: $section-gap $sp-4 0; button { flex: 1; padding: 8px 0; border-radius: $radius-pill; background: $card-white; color: $text-secondary; font-size: 12px; box-shadow: $shadow-xs; @include pressable; &.is-active { background: $grad-brand; color: $text-inverse; font-weight: 600; box-shadow: $shadow-glow-purple; } } }
  &__state { padding: $sp-10 $sp-4; text-align: center; color: $text-muted; font-size: 12px; }
  &__card { margin: $section-gap $sp-4 0; padding: $sp-4; border-radius: $radius-lg; background: $card-white; box-shadow: $shadow-sm; h2 { @include title-font; @include flex-center; justify-content: flex-start; gap: $sp-2; font-size: 15px; margin-bottom: $sp-3; small { font-size: 11px; font-weight: 400; color: $text-muted; } } > input[type='search'] { width: 100%; padding: 9px 12px; border: 1px solid $border-color; border-radius: $radius-md; background: $ink-50; font-size: 12px; &:focus { border-color: $brand-purple; } } }
  &__bar { width: 3px; height: 14px; border-radius: $radius-pill; background: $grad-brand; }

  &__members { max-height: 220px; overflow-y: auto; margin-top: $sp-3; display: grid; gap: 2px; button { display: flex; flex-direction: column; align-items: flex-start; gap: 3px; padding: $sp-2 $sp-3; border-radius: $radius-sm; text-align: left; strong { font-size: 12px; color: $text-primary; } small { font-size: 11px; color: $text-muted; } &.is-active { background: rgba($color-primary, .08); box-shadow: inset 2px 0 0 $color-primary; } } }
  &__target { margin-bottom: $sp-3; padding: $sp-2 $sp-3; border-radius: $radius-sm; background: $ink-50; font-size: 12px; color: $text-secondary; strong { color: $text-primary; } }
  &__segment { display: flex; gap: $sp-2; margin-bottom: $sp-3; button { flex: 1; padding: 8px 0; border-radius: $radius-md; background: $ink-50; color: $text-secondary; font-size: 12px; &.is-active { background: $grad-brand; color: $text-inverse; font-weight: 600; } } }
  &__field { display: grid; gap: $sp-2; margin-bottom: $sp-3; > span { font-size: 12px; color: $text-primary; font-weight: 500; i { font-style: normal; color: $text-muted; font-weight: 400; } } input, textarea, select { width: 100%; padding: 9px 11px; border: 1px solid $border-color; border-radius: $radius-md; background: $ink-50; font-size: 12px; &:focus { border-color: $brand-purple; } } textarea { resize: vertical; line-height: 1.6; } }
  &__select { appearance: none; background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='12' height='12' viewBox='0 0 24 24' fill='none' stroke='%236B7280' stroke-width='2'%3E%3Cpath d='m6 9 6 6 6-6'/%3E%3C/svg%3E"); background-repeat: no-repeat; background-position: right 11px center; padding-right: 30px !important; }
  &__rule-hint { margin: -$sp-2 0 $sp-3; font-size: 11px; color: $color-success; }
  &__submit { width: 100%; padding: 12px; border-radius: $radius-md; background: $grad-brand; color: $text-inverse; font-size: 13px; font-weight: 600; box-shadow: $shadow-glow-purple; @include pressable; &:disabled { background: $ink-200; color: $text-muted; box-shadow: none; } &.is-reject { background: $color-danger; box-shadow: none; } }

  &__application { padding: $sp-3 0; border-bottom: 1px solid $border-color; &:last-child { border-bottom: none; padding-bottom: 0; } }
  &__application-head { @include flex-between; strong { font-size: 13px; color: $text-primary; font-weight: 600; } .is-gain { font-size: 15px; font-weight: 650; } }
  &__application p { margin: 5px 0; font-size: 12px; color: $text-secondary; }
  &__application small { font-size: 11px; color: $text-muted; }
  &__application-actions { display: flex; gap: $sp-2; margin-top: $sp-3; button { flex: 1; padding: 8px 0; border-radius: $radius-md; font-size: 12px; font-weight: 600; &.is-reject { background: rgba($color-danger, .1); color: $color-danger; } &.is-approve { background: $grad-brand; color: $text-inverse; } &:disabled { opacity: .6; } } }
  .is-gain { color: $color-success; }
  .is-loss { color: $color-danger; }

  &__flow { display: flex; align-items: flex-start; justify-content: space-between; gap: $sp-2; padding: $sp-3 0; border-bottom: 1px solid $border-color; &:last-child { border-bottom: none; padding-bottom: 0; } }
  &__flow-main { flex: 1; min-width: 0; }
  &__flow-head { @include flex-between; strong { font-size: 12px; color: $text-primary; font-weight: 600; } .number-font { font-size: 14px; font-weight: 650; } }
  &__flow-main p { margin: 4px 0; font-size: 11px; color: $text-secondary; @include ellipsis; }
  &__flow-main small { font-size: 11px; color: $text-muted; }

  &__modal { position: fixed; inset: 0; z-index: 60; @include flex-center; align-items: flex-end; }
  &__modal-mask { position: absolute; inset: 0; background: rgba($ink-900, .45); }
  &__modal-panel { position: relative; width: 100%; max-width: $mini-width; padding: $sp-4; border-radius: $radius-2xl $radius-2xl 0 0; background: $card-white; box-shadow: $shadow-modal; animation: sheet-up $dur-base $ease-out both; header { @include flex-between; margin-bottom: $sp-3; h3 { @include title-font; font-size: 16px; } button { font-size: 24px; color: $text-muted; line-height: 1; } } > p { font-size: 12px; color: $text-secondary; margin-bottom: $sp-3; strong { color: $text-primary; } } }
}

@include tablet-up {
  .mini-points-admin {
    &__tabs { padding: $section-gap-lg $sp-6 0; button { padding: 11px 0; font-size: 13px; } }
    &__card { margin: $section-gap-lg $sp-6 0; padding: $sp-5; h2 { font-size: 18px; } }
    &__members { grid-template-columns: repeat(2, minmax(0, 1fr)); max-height: 280px; }
    &__field input, &__field textarea { font-size: 13px; padding: 11px 13px; }
    &__submit { font-size: 14px; padding: 14px; }
    &__application-head strong, &__flow-head strong { font-size: 13px; }
  }
  .mini-points-admin__modal-panel { @include tablet-dialog(640px); padding: $sp-6; }
}
</style>
