<script setup lang="ts">
/** 小程序 · 全员深渊战报（家族管理视角）：按期切换 + 搜索 + 参与筛选 + 数据概览 */
import { computed, onMounted, ref } from 'vue'
import { useRoute } from 'vue-router'
import MiniHeader from '@/components/MiniHeader.vue'
import StatusTag from '@/components/StatusTag.vue'
import EmptyState from '@/components/EmptyState.vue'
import { getAllAbyssReports } from '@/services/member'
import { can, useSession } from '@/stores/session'
import type { AbyssReport } from '@/types'

interface RawRow {
  uid?: string
  name?: string
  nameDisplay?: string
  rank?: number
  damage?: number
  challenges?: number
  absent?: boolean
  qualified?: boolean
  points?: number
}
interface Row {
  uid: string
  name: string
  rank: number
  damage: number
  challenges: number
  absent: boolean
  qualified: boolean
  points: number
}

const route = useRoute()
const isManager = computed(() => can('records', useSession()))
const reports = ref<AbyssReport[]>([])
const loading = ref(true)
const loadError = ref('')
const activeIndex = ref(0)
const keyword = ref('')
const filter = ref<'全部' | '已参与' | '未参与'>('全部')
const pageSize = 10
const page = ref(1)

onMounted(async () => {
  try {
    reports.value = (await getAllAbyssReports()).slice().sort((a, b) => b.date.localeCompare(a.date))
  } catch (e) {
    loadError.value = e instanceof Error ? e.message : '战报加载失败'
  } finally {
    loading.value = false
  }
})

function shortDate(report: AbyssReport): string {
  const raw = report.date || report.week || report.file || ''
  const matched = raw.match(/(\d{4})[-_/.年]?(\d{1,2})[-_/.月]?(\d{1,2})/)
  return matched ? `${Number(matched[2])}/${Number(matched[3])}` : (report.week || '—')
}

const current = computed(() => reports.value[activeIndex.value] ?? null)

const rows = computed<Row[]>(() => {
  const rawRows = (current.value?.rows ?? []) as unknown as RawRow[]
  return rawRows.map((r) => ({
    uid: String(r.uid ?? ''),
    name: String(r.nameDisplay ?? r.name ?? '战报成员'),
    rank: Number(r.rank ?? 0),
    damage: Number(r.damage ?? 0),
    challenges: Number(r.challenges ?? 0),
    absent: Boolean(r.absent) || (Number(r.damage ?? 0) <= 0 && Number(r.challenges ?? 0) <= 0),
    qualified: Boolean(r.qualified),
    points: Number(r.points ?? 0),
  }))
})

const filtered = computed(() => rows.value.filter((row) => {
  if (filter.value === '已参与' && row.absent) return false
  if (filter.value === '未参与' && !row.absent) return false
  if (keyword.value.trim()) {
    const kw = keyword.value.trim().toLowerCase()
    return `${row.name}${row.uid}`.toLowerCase().includes(kw)
  }
  return true
}))
const paged = computed(() => filtered.value.slice(0, page.value * pageSize))
const hasMore = computed(() => paged.value.length < filtered.value.length)

const joined = computed(() => rows.value.filter((r) => !r.absent).length)
const totalDamage = computed(() => rows.value.reduce((s, r) => s + r.damage, 0))
const avgDamage = computed(() => rows.value.length ? Math.round(totalDamage.value / rows.value.length) : 0)
const totalChallenges = computed(() => rows.value.reduce((s, r) => s + r.challenges, 0))

function fmtDamage(n: number): string {
  return n >= 10000 ? `${(n / 10000).toFixed(1)}万` : String(n)
}
function switchReport(index: number): void {
  activeIndex.value = index
  page.value = 1
  keyword.value = ''
  filter.value = '全部'
}
function setFilter(value: typeof filter.value): void { filter.value = value; page.value = 1 }
</script>

<template>
  <main class="mini-abyss">
    <MiniHeader title="全员深渊战报" subtitle="家族管理 · 全员挑战情况" back />

    <!-- 与「我的战报」同属底部战报 Tab，家族管理可来回切换 -->
    <nav v-if="isManager" class="mini-abyss__switch">
      <router-link to="/records" :class="{ 'is-active': route.name === 'Records' }">我的战报</router-link>
      <router-link to="/abyss" :class="{ 'is-active': route.name === 'Abyss' }">全员战报</router-link>
    </nav>

    <!-- 顶部固定：期次切换 + 数据概览统计，不随列表滚动 -->
    <template v-if="!loading && !loadError && reports.length">
      <nav class="mini-abyss__periods" aria-label="战报期次">
        <button
          v-for="(report, i) in reports"
          :key="i"
          type="button"
          :class="{ 'is-active': i === activeIndex }"
          @click="switchReport(i)"
        >{{ shortDate(report) }}</button>
      </nav>

      <section class="mini-abyss__stats animate-rise-1">
        <div><span>参与人数</span><strong class="number-font">{{ joined }}<small>/{{ rows.length }}</small></strong></div>
        <div><span>总伤害</span><strong class="number-font">{{ fmtDamage(totalDamage) }}</strong></div>
        <div><span>平均伤害</span><strong class="number-font">{{ fmtDamage(avgDamage) }}</strong></div>
        <div><span>挑战次数</span><strong class="number-font">{{ totalChallenges }}</strong></div>
      </section>
    </template>

    <!-- 仅成员战绩列表参与滚动 -->
    <div class="mini-abyss__scroll">
      <p v-if="loading" class="mini-abyss__state">正在加载全员战报…</p>
      <p v-else-if="loadError" class="mini-abyss__state is-error">{{ loadError }}</p>
      <EmptyState v-else-if="!reports.length" title="暂无战报" description="上传深渊挑战战绩表后，全员数据会显示在这里" glyph="◈" />

      <section v-else class="mini-abyss__list animate-rise-2">
        <div class="mini-abyss__list-head">
          <h2><span class="mini-abyss__bar" aria-hidden="true" />成员战绩 <small>共 {{ rows.length }} 人</small></h2>
          <div class="mini-abyss__filters">
            <button
              v-for="f in (['全部', '已参与', '未参与'] as const)"
              :key="f"
              type="button"
              :class="{ 'is-active': filter === f }"
              @click="setFilter(f)"
            >{{ f }}</button>
          </div>
          <input v-model="keyword" type="search" placeholder="搜索昵称 / UID" @input="page = 1" />
        </div>

        <div class="mini-abyss__table">
          <div class="mini-abyss__tr is-head"><span>名次</span><span>成员</span><span>伤害</span><span>挑战</span><span>状态</span></div>
          <div v-for="(row, i) in paged" :key="`${row.uid}-${i}`" class="mini-abyss__tr" :class="{ 'is-absent': row.absent }">
            <span class="number-font">#{{ row.rank || '—' }}</span>
            <span class="mini-abyss__member">
              <strong>{{ row.name }}</strong>
              <small class="number-font">{{ row.uid }}</small>
            </span>
            <span class="number-font">{{ fmtDamage(row.damage) }}</span>
            <span class="number-font">{{ row.challenges }}</span>
            <span><StatusTag :value="row.absent ? 'off' : 'on'" :label="row.absent ? '未参与' : '已结算'" :tone="row.absent ? 'gray' : 'green'" /></span>
          </div>
        </div>
        <EmptyState v-if="!filtered.length" title="没有匹配的成员" description="换个关键词或筛选条件试试" glyph="◈" />
        <button v-if="hasMore" type="button" class="mini-abyss__more" @click="page++">加载更多</button>
      </section>
    </div>
  </main>
</template>

<style scoped lang="scss">
.mini-abyss {
  // 固定视口高度：顶部统计不滚动，仅成员战绩列表在独立容器内滚动
  display: flex;
  flex-direction: column;
  height: calc(100vh - 64px - #{$safe-bottom});
  overflow: hidden;
  @include tablet-up { height: calc(100vh - 80px - #{$safe-bottom}); }
  @media (min-width: $bp-tablet) and (max-height: 500px) { height: calc(100vh - 64px - #{$safe-bottom}); }
  > * { flex-shrink: 0; }
  &__scroll { flex: 1; min-height: 0; overflow-y: auto; -webkit-overflow-scrolling: touch; padding-bottom: $sp-6; }
  &__switch {
    display: flex; gap: $sp-2; padding: $section-gap $sp-4 0;
    a { flex: 1; padding: 8px 0; border-radius: $radius-pill; background: $card-white; color: $text-secondary; font-size: 12px; text-align: center; box-shadow: $shadow-xs; @include pressable;
      &.is-active { background: $grad-brand; color: $text-inverse; font-weight: 600; box-shadow: $shadow-glow-purple; } }
    @include tablet-up { padding: $section-gap-lg $sp-6 0; a { padding: 11px 0; font-size: 13px; } }
  }

  &__state { padding: $sp-10 $sp-4; text-align: center; color: $text-muted; font-size: 12px; &.is-error { color: $color-danger; } }

  // 期次切换：横向滚动胶囊
  &__periods {
    display: flex;
    gap: $sp-2;
    overflow-x: auto;
    padding: $section-gap $sp-4 0;
    button {
      flex-shrink: 0;
      padding: 7px 16px;
      border-radius: $radius-pill;
      background: $card-white;
      color: $text-secondary;
      font-size: 12px;
      box-shadow: $shadow-xs;
      @include pressable;
      &.is-active { background: $grad-brand; color: $text-inverse; font-weight: 600; box-shadow: $shadow-glow-purple; }
    }
  }

  &__stats {
    display: grid;
    grid-template-columns: repeat(2, 1fr);
    gap: $sp-2;
    padding: $section-gap $sp-4 0;
    > div {
      @include flex-center;
      flex-direction: column;
      gap: 5px;
      padding: $sp-3 0;
      border-radius: $radius-md;
      background: $card-white;
      box-shadow: $shadow-sm;
      span { font-size: 11px; color: $text-muted; }
      strong { font-size: 19px; color: $color-primary; small { font-size: 11px; color: $text-muted; font-weight: 400; } }
    }
  }

  &__list { margin: $section-gap $sp-4 0; padding: $sp-4; border-radius: $radius-lg; background: $card-white; box-shadow: $shadow-sm; }
  &__list-head { margin-bottom: $sp-3; h2 { @include title-font; @include flex-center; justify-content: flex-start; gap: $sp-2; font-size: 15px; color: $text-primary; small { font-size: 11px; font-weight: 400; color: $text-muted; } } }
  &__bar { width: 3px; height: 14px; border-radius: $radius-pill; background: $grad-brand; }
  &__filters { display: flex; gap: $sp-2; margin: $sp-3 0; button { padding: 5px 13px; border-radius: $radius-pill; background: $ink-50; color: $text-secondary; font-size: 11px; &.is-active { background: $grad-brand; color: $text-inverse; font-weight: 600; } } }
  &__list-head input { width: 100%; padding: 8px 11px; border: 1px solid $border-color; border-radius: $radius-md; background: $ink-50; font-size: 12px; &:focus { border-color: $brand-purple; } }

  &__table { display: grid; gap: 2px; }
  &__tr {
    display: grid;
    grid-template-columns: .7fr 1.4fr 1.1fr .7fr 1fr;
    align-items: center;
    gap: $sp-1;
    padding: $sp-3 $sp-1;
    border-bottom: 1px solid $border-color;
    font-size: 12px;
    color: $text-secondary;
    text-align: center;
    &.is-head { color: $text-muted; font-weight: 600; background: $ink-50; border-radius: $radius-sm; padding-top: $sp-2; padding-bottom: $sp-2; }
    &.is-absent { opacity: .55; }
    > span { @include ellipsis; }
  }
  &__member { display: flex; flex-direction: column; align-items: flex-start; gap: 2px; strong { font-size: 12px; color: $text-primary; font-weight: 600; max-width: 100%; @include ellipsis; } small { font-size: 10px; color: $text-muted; } }
  &__more { display: block; width: 100%; margin-top: $sp-3; padding: 9px; border-radius: $radius-md; background: $ink-50; color: $text-secondary; font-size: 11px; @include pressable; }
}

@include tablet-up {
  .mini-abyss {
    &__periods { padding: $section-gap-lg $sp-6 0; button { padding: 9px 20px; font-size: 13px; } }
    &__stats { grid-template-columns: repeat(4, 1fr); gap: $sp-4; padding: $section-gap-lg $sp-6 0; > div { padding: $sp-4 0; span { font-size: 12px; } strong { font-size: 24px; } } }
    &__list { margin: $section-gap-lg $sp-6 0; padding: $sp-5; h2 { font-size: 18px; } }
    &__filters button { padding: 7px 18px; font-size: 12px; }
    &__list-head input { font-size: 13px; padding: 11px 14px; }
    &__tr { font-size: 12px; padding: $sp-4 $sp-2; }
    &__member strong { font-size: 13px; }
  }
}
</style>
