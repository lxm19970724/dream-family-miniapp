<script setup lang="ts">
/** 小程序 · 我的战报：本期战绩 + 6 期趋势 + 挑战历史（对齐 PC my-records） */
import { computed, onMounted, ref } from 'vue'
import { useRoute } from 'vue-router'
import MiniHeader from '@/components/MiniHeader.vue'
import EmptyState from '@/components/EmptyState.vue'
import { can, useSession } from '@/stores/session'
import { useDemo } from '@/stores/demo'
import { getMyAbyssReports, getAllAbyssReports } from '@/services/member'
import type { AbyssReport } from '@/types'

const session = useSession()
const demo = useDemo()
const route = useRoute()
const reports = ref<AbyssReport[]>([])
const loading = ref(true)
const loadError = ref('')
const historyPage = ref(1)
const pageSize = 5

/** 家族管理：用 records 权限看全员战报，再筛出本人维度；成员：用 my-records 看本人接口 */
const isManager = computed(() => can('records', session))

interface HistoryRow {
  date: string
  short: string
  rank: number
  damage: number
  challenges: number
  uploadedAt: string
  absent: boolean
}

onMounted(async () => {
  try {
    if (isManager.value) {
      // 管理账号与游戏 UID 常不一致，优先取成员档案 account 作为本人 UID
      const linkedUid = demo.members.find((m) => m.id === session.memberId)?.account
      const all = await getAllAbyssReports()
      const mine = all.map((report) => ({
        ...report,
        rows: report.rows.filter((row) => row.uid === session.account || (linkedUid && row.uid === linkedUid)),
      })).filter((report) => report.rows.length > 0)
      reports.value = mine.sort((a, b) => b.date.localeCompare(a.date))
    } else {
      reports.value = (await getMyAbyssReports()).slice().sort((a, b) => b.date.localeCompare(a.date))
    }
  } catch (e) {
    loadError.value = e instanceof Error ? e.message : '战报加载失败'
  } finally {
    loading.value = false
  }
})

const uid = computed(() => {
  const linked = demo.members.find((m) => m.id === session.memberId)?.account
  return linked || session.account
})
/** 每期折算到该日期之前（含当天）最近的周五作为横坐标（对齐 PC utils/abyssDate.ts） */
function latestFridayBefore(dateStr: string): Date {
  const datePart = (dateStr || '').slice(0, 10)
  const [year, month, day] = datePart.split('-').map(Number)
  if (!year || !month || !day) return new Date(NaN)
  const d = new Date(year, month - 1, day) // 本地时间解析，避免 toISOString 的 UTC 偏移
  const daysBack = (d.getDay() - 5 + 7) % 7
  d.setDate(d.getDate() - daysBack)
  return d
}
function shortDate(d: Date): string {
  if (Number.isNaN(d.getTime())) return '—'
  return `${d.getMonth() + 1}/${d.getDate()}`
}

/** 取我本人在每期的行 */
const history = computed<HistoryRow[]>(() => reports.value.map((report) => {
  const row = report.rows.find((r) => r.uid === uid.value)
  const friday = latestFridayBefore(report.date || report.uploadedAt || '')
  return {
    date: report.date,
    short: shortDate(friday),
    rank: row?.rank ?? 0,
    damage: row?.damage ?? 0,
    challenges: row?.challenges ?? 0,
    uploadedAt: report.uploadedAt,
    absent: row?.absent === true || !row,
  }
}))

const trend = computed(() => history.value.slice(0, 6).slice().reverse())
const maxDamage = computed(() => Math.max(1, ...trend.value.map((h) => h.damage)))
const minDamage = computed(() => trend.value.length ? Math.min(...trend.value.map((h) => h.damage)) : 0)
const avgDamage = computed(() => trend.value.length ? Math.round(trend.value.reduce((s, h) => s + h.damage, 0) / trend.value.length) : 0)
const latest = computed(() => history.value[0] ?? null)
const previous = computed(() => history.value[1] ?? null)
const delta = computed(() => {
  if (!latest.value || !previous.value || previous.value.damage === 0) return null
  return Math.round(((latest.value.damage - previous.value.damage) / previous.value.damage) * 100)
})

const pagedHistory = computed(() => history.value.slice(0, historyPage.value * pageSize))
const hasMore = computed(() => pagedHistory.value.length < history.value.length)

function fmtDamage(n: number): string {
  return n >= 10000 ? `${(n / 10000).toFixed(1)}万` : String(n)
}
</script>

<template>
  <main class="mini-records">
    <MiniHeader title="我的战报" subtitle="深渊挑战战绩与趋势" back />

    <!-- 家族管理可在同一「战报」Tab 下切换本人维度与全员维度；成员仅有我的战报 -->
    <nav v-if="isManager" class="mini-records__switch">
      <router-link to="/records" :class="{ 'is-active': route.name === 'Records' }">我的战报</router-link>
      <router-link to="/abyss" :class="{ 'is-active': route.name === 'Abyss' }">全员战报</router-link>
    </nav>

    <p v-if="loading" class="mini-records__state">正在加载战报数据…</p>
    <p v-else-if="loadError" class="mini-records__state is-error">{{ loadError }}</p>
    <template v-else-if="history.length">
      <!-- 本期战绩横幅 -->
      <section class="mini-records__hero animate-rise-1">
        <span class="mini-records__hero-glow" aria-hidden="true" />
        <div class="mini-records__hero-top">
          <span>本期战绩 · {{ latest?.short }}</span>
          <strong class="number-font">{{ latest?.rank || '—' }}</strong>
        </div>
        <div class="mini-records__hero-grid">
          <div><span>伤害</span><strong class="number-font">{{ fmtDamage(latest?.damage ?? 0) }}</strong></div>
          <div><span>挑战次数</span><strong class="number-font">{{ latest?.challenges ?? 0 }}</strong></div>
          <div><span>参与状态</span><strong :class="latest?.absent ? 'is-absent' : 'is-ok'">{{ latest?.absent ? '未参与' : '已参与' }}</strong></div>
        </div>
      </section>

      <!-- 趋势图 -->
      <section class="mini-records__trend animate-rise-2">
        <h2><span class="mini-records__bar" aria-hidden="true" />近 {{ trend.length }} 期伤害趋势</h2>
        <div class="mini-records__chart">
          <div v-for="(h, i) in trend" :key="i" class="mini-records__chart-col">
            <span class="mini-records__chart-value number-font">{{ fmtDamage(h.damage) }}</span>
            <div class="mini-records__chart-bar-wrap">
              <div
                class="mini-records__chart-bar"
                :class="{ 'is-max': h.damage === maxDamage && h.damage > 0, 'is-min': h.damage === minDamage && h.damage > 0 }"
                :style="{ height: `${Math.max(4, (h.damage / maxDamage) * 100)}%` }"
              />
            </div>
            <span class="mini-records__chart-label">{{ h.short }}</span>
          </div>
        </div>
        <div class="mini-records__summary">
          <div><span>最高</span><strong class="number-font">{{ fmtDamage(maxDamage) }}</strong></div>
          <div><span>最低</span><strong class="number-font">{{ fmtDamage(minDamage) }}</strong></div>
          <div><span>平均</span><strong class="number-font">{{ fmtDamage(avgDamage) }}</strong></div>
          <div>
            <span>最新环比</span>
            <strong class="number-font" :class="delta === null ? '' : (delta >= 0 ? 'is-up' : 'is-down')">
              {{ delta === null ? '—' : `${delta >= 0 ? '↑' : '↓'}${Math.abs(delta)}%` }}
            </strong>
          </div>
        </div>
      </section>

      <!-- 挑战历史 -->
      <section class="mini-records__history animate-rise-3">
        <h2><span class="mini-records__bar" aria-hidden="true" />挑战历史</h2>
        <div class="mini-records__table">
          <div class="mini-records__tr is-head">
            <span>归属</span><span>名次</span><span>伤害</span><span>次数</span><span>状态</span>
          </div>
          <div v-for="(row, i) in pagedHistory" :key="i" class="mini-records__tr" :class="{ 'is-absent': row.absent }">
            <span>{{ row.short }}</span>
            <span class="number-font">{{ row.rank || '—' }}</span>
            <span class="number-font">{{ fmtDamage(row.damage) }}</span>
            <span class="number-font">{{ row.challenges }}</span>
            <span><i class="mini-records__state-dot" :class="row.absent ? 'is-absent' : 'is-ok'" />{{ row.absent ? '未参与' : '已结算' }}</span>
          </div>
        </div>
        <button v-if="hasMore" type="button" class="mini-records__more" @click="historyPage++">加载更多</button>
      </section>
    </template>
    <EmptyState v-else title="暂无战报" description="战报中未找到当前 UID 的记录，请确认战报已上传且 UID 与登录账号一致" glyph="◈" />
  </main>
</template>

<style scoped lang="scss">
.mini-records {
  padding-bottom: $sp-6;
  &__switch {
    display: flex; gap: $sp-2; padding: $section-gap $sp-4 0;
    a { flex: 1; padding: 8px 0; border-radius: $radius-pill; background: $card-white; color: $text-secondary; font-size: 12px; text-align: center; box-shadow: $shadow-xs; @include pressable;
      &.is-active { background: $grad-brand; color: $text-inverse; font-weight: 600; box-shadow: $shadow-glow-purple; } }
    @include tablet-up { padding: $section-gap-lg $sp-6 0; a { padding: 11px 0; font-size: 13px; } }
  }
  &__state { padding: $sp-10 $sp-4; text-align: center; color: $text-muted; font-size: 12px; &.is-error { color: $color-danger; } }

  &__hero { @include brand-hero; position: relative; margin: $section-gap $sp-4 0; padding: $sp-5 $sp-4; border-radius: $radius-xl; box-shadow: 0 12px 32px rgba($brand-purple-700, .28); overflow: hidden; }
  &__hero-glow { position: absolute; width: 180px; height: 180px; top: -80px; right: -60px; border-radius: 50%; background: radial-gradient(circle, rgba($brand-purple-300, .5), transparent 68%); filter: blur(6px); animation: drift 10s $ease-in-out infinite; }
  &__hero-top { position: relative; z-index: 1; @include flex-between; span { font-size: 11px; color: rgba($text-inverse, .8); } strong { @include title-font; font-size: 28px; color: $brand-yellow; } }
  &__hero-grid { position: relative; z-index: 1; display: grid; grid-template-columns: repeat(3, 1fr); gap: $sp-2; margin-top: $sp-5; > div { @include flex-center; flex-direction: column; gap: 4px; padding: $sp-3 0; border-radius: $radius-md; background: rgba($text-inverse, .1); span { font-size: 12px; color: rgba($text-inverse, .7); } strong { font-size: 16px; color: $text-inverse; &.is-absent { color: $brand-coral-100; } &.is-ok { color: #A8F0C8; } } } }

  &__trend, &__history { margin: $section-gap $sp-4 0; padding: $sp-4; border-radius: $radius-lg; background: $card-white; box-shadow: $shadow-sm; h2 { @include title-font; @include flex-center; justify-content: flex-start; gap: $sp-2; font-size: 15px; margin-bottom: $sp-4; } }
  &__bar { width: 3px; height: 14px; border-radius: $radius-pill; background: $grad-brand; }

  &__chart { display: flex; align-items: flex-end; gap: $sp-2; height: 150px; padding-bottom: $sp-1; }
  &__chart-col { flex: 1; min-width: 0; @include flex-center; flex-direction: column; height: 100%; gap: 4px; }
  &__chart-value { font-size: 11px; color: $text-muted; white-space: nowrap; }
  &__chart-bar-wrap { flex: 1; width: 100%; @include flex-center; align-items: flex-end; }
  &__chart-bar { width: 100%; max-width: 26px; min-height: 4px; border-radius: $radius-xs $radius-xs 0 0; background: $brand-purple-200; transition: height $dur-slow $ease-out; &.is-max { background: $grad-brand; box-shadow: 0 2px 8px rgba($brand-purple, .3); } &.is-min { background: $ink-200; } }
  &__chart-label { font-size: 11px; color: $text-muted; }

  &__summary { display: grid; grid-template-columns: repeat(4, 1fr); gap: $sp-2; margin-top: $sp-4; padding-top: $sp-3; border-top: 1px solid $border-color; > div { @include flex-center; flex-direction: column; gap: 3px; span { font-size: 11px; color: $text-muted; } strong { font-size: 13px; color: $text-primary; &.is-up { color: $color-success; } &.is-down { color: $color-danger; } } } }

  &__table { display: grid; gap: 2px; }
  &__tr { display: grid; grid-template-columns: 1fr .8fr 1.2fr .7fr 1fr; align-items: center; gap: $sp-1; padding: $sp-3 $sp-1; border-bottom: 1px solid $border-color; font-size: 12px; color: $text-secondary; text-align: center; &.is-head { color: $text-muted; font-weight: 600; background: $ink-50; border-radius: $radius-sm; padding-top: $sp-2; padding-bottom: $sp-2; } &.is-absent { opacity: .5; } > span { @include ellipsis; } > span:first-child { text-align: left; } .number-font { color: $text-primary; } > span:last-child { @include flex-center; gap: 3px; } }
  &__state-dot { display: inline-block; width: 6px; height: 6px; border-radius: 50%; flex-shrink: 0; &.is-ok { background: $color-success; } &.is-absent { background: $ink-300; } }
  &__more { display: block; width: 100%; margin-top: $sp-3; padding: 9px; border-radius: $radius-md; background: $ink-50; color: $text-secondary; font-size: 11px; @include pressable; }
}

// —— 平板适配（≥720px）：战报横幅/图表/表格放大（表格本身多列，不做双栏并排） ——
@include tablet-up {
  .mini-records {
    &__hero { margin: $section-gap-lg $sp-6 0; padding: $sp-6; }
    &__hero-top strong { font-size: 36px; } &__hero-top span { font-size: 13px; }
    &__hero-grid { gap: $sp-4; margin-top: $sp-6; > div { padding: $sp-4 0; span { font-size: 12px; } strong { font-size: 20px; } } }
    // 趋势与历史并排
    &__trend, &__history { margin: $section-gap-lg $sp-6 0; padding: $sp-5; h2 { font-size: 18px; } }
    &__chart { height: 200px; gap: $sp-3; }
    &__chart-value { font-size: 11px; }
    &__chart-label { font-size: 11px; }
    &__chart-bar { max-width: 34px; }
    &__summary { gap: $sp-4; > div { span { font-size: 11px; } strong { font-size: 15px; } } }
    &__tr { font-size: 12px; padding: $sp-4 $sp-2; }
  }
}
</style>
