<script setup lang="ts">
/** 小程序 · 成员分布：MapLibre 行政区 choropleth（仅聚合人数，不暴露成员姓名） */
import { computed, onMounted, ref } from 'vue'
import MiniHeader from '@/components/MiniHeader.vue'
import KpiCard from '@/components/KpiCard.vue'
import EmptyState from '@/components/EmptyState.vue'
import AvatarBubble from '@/components/AvatarBubble.vue'
import GeoMap from '@/components/GeoMap.vue'
import { getGeoGeometry, getGeoMembers, getGeoStats } from '@/services/member'
import { useDemo } from '@/stores/demo'
import { can, useSession } from '@/stores/session'
import type { GeoFeatureCollection, GeoMember, GeoStat } from '@/types'

const stats = ref<GeoStat[]>([])
const geojson = ref<GeoFeatureCollection | null>(null)
const loading = ref(true)
const mapError = ref('')
const ranksRef = ref<HTMLElement | null>(null)

// 家族管理可见成员名单；普通成员仅有聚合人数（后端 /geo/members 也会 403 兜底）
const canViewMembers = computed(() => can('members'))
const members = ref<GeoMember[]>([])
const memberLoading = ref(false)
const memberError = ref('')
let memberSeq = 0

// 下钻路径：全国 → 省 → 市 → 区。每项含 adcode（下钻用）与 title（标题用）
const trail = ref<{ adcode: string; title: string }[]>([{ adcode: '100000', title: '全国' }])
const level = computed(() => trail.value.length)
const current = computed(() => trail.value[trail.value.length - 1])

/** 加载某级：GeoJSON 切片 + 聚合人数 + 该级成员名单并行拉取（口径一致） */
async function load(adcode: string, statLevel: number, parent?: string): Promise<void> {
  loading.value = true
  mapError.value = ''
  const seq = ++memberSeq
  try {
    const [geo, list] = await Promise.all([
      getGeoGeometry(adcode),
      getGeoStats(statLevel, parent),
    ])
    geojson.value = geo
    // 后端 /geo/stats 返回 { adcode, count }；按 adcode 关联 GeoJSON 着色
    stats.value = list.slice().sort((a, b) => b.count - a.count)
    if (!geo) mapError.value = '暂无法加载该区域的地图边界'
  } catch {
    geojson.value = null
    stats.value = []
    mapError.value = '地图数据加载失败，请稍后重试'
  } finally {
    loading.value = false
  }

  // 名单独立加载：失败不影响地图；用序号丢弃下钻过程中的过期响应
  if (!canViewMembers.value) { members.value = []; return }
  memberLoading.value = true
  memberError.value = ''
  try {
    const list = await getGeoMembers(statLevel, parent)
    if (seq !== memberSeq) return
    members.value = list
  } catch {
    if (seq !== memberSeq) return
    members.value = []
    memberError.value = '成员名单加载失败，请确认家族管理权限'
  } finally {
    if (seq === memberSeq) memberLoading.value = false
  }
}

onMounted(() => void load('100000', 1))

/** 点击行政区下钻：省 → 市（level 2）→ 区（level 3） */
function onSelect(payload: { adcode: string; name: string }): void {
  if (level.value >= 3) return
  const nextLevel = level.value + 1
  trail.value.push({ adcode: payload.adcode, title: payload.name })
  // 下钻同样传目标节点自身：GeoService 会按当前层级取前 2/4 位作为父级前缀
  void load(payload.adcode, nextLevel, payload.adcode)
}

/** 返回上一级 */
function back(): void {
  if (trail.value.length <= 1) return
  trail.value.pop()
  const node = current.value
  // GeoService 按 parent 的相应位数截取前缀过滤，回退时要传目标节点自身（不是上一级）
  void load(node.adcode, level.value, node.adcode)
}

/** 点击面包屑节点：回到该级 */
function jumpTo(index: number): void {
  if (index >= trail.value.length - 1) return
  trail.value = trail.value.slice(0, index + 1)
  const node = current.value
  void load(node.adcode, level.value, node.adcode)
}

/** 后端用非数字 adcode 标识未录入地区的成员，仅在统计中出现，无对应地图边界 */
const UNASSIGNED = 'unassigned'
const isUnassigned = (adcode: string): boolean => adcode === UNASSIGNED
const total = computed(() => stats.value.reduce((sum, s) => sum + s.count, 0))
// 覆盖地区只数真实行政区，未录入不计入地区数
const regionCount = computed(() => stats.value.filter((s) => !isUnassigned(s.adcode)).length)
const max = computed(() => Math.max(1, ...stats.value.map((s) => s.count)))
/** 当前登录人所在地区：完整显示 省 / 市 / 县 三级 */
const demo = useDemo()
const session = useSession()
const me = computed(() => demo.members.find((m) => m.account === session.account) ?? null)
const myRegion = computed(() =>
  [me.value?.province, me.value?.city, me.value?.district].filter(Boolean).join(' / ') || '尚未填写地区',
)
/** 排行榜显示名称：从 GeoJSON 按 adcode 反查，未录入单独命名 */
const nameOf = (adcode: string): string =>
  isUnassigned(adcode)
    ? '未录入'
    : geojson.value?.features.find((f) => String(f.properties.adcode) === adcode)?.properties.name ?? adcode

/** 点击排行榜下钻：与地图点选共用同一逻辑，并把地图滚回视野内 */
function drillFromRank(adcode: string): void {
  if (level.value >= 3 || isUnassigned(adcode)) return // 未录入无地图边界，不可下钻
  onSelect({ adcode, name: nameOf(adcode) })
  // 下钻后列表回到顶部；整页固定，只有排行列表内部滚动
  ranksRef.value?.scrollTo({ top: 0, behavior: 'smooth' })
}

/** 一键定位我所在省：全国视角 GeoJSON 里按省名反查 adcode，直接下钻并联动名单 */
const myProvinceAdcode = computed(() => {
  if (level.value !== 1 || !me.value?.province || !geojson.value) return ''
  const target = me.value.province.replace(/(省|市|自治区|特别行政区|壮族|回族|维吾尔|自治州)$/g, '')
  const hit = geojson.value.features.find((f) => {
    const n = String(f.properties.name ?? '').replace(/(省|市|自治区|特别行政区|壮族|回族|维吾尔|自治州)$/g, '')
    return n === target || n.includes(target) || target.includes(n)
  })
  return hit ? String(hit.properties.adcode) : ''
})
function jumpToMyProvince(): void {
  if (!myProvinceAdcode.value) return
  drillFromRank(myProvinceAdcode.value)
}
</script>

<template>
  <main class="mini-map">
    <MiniHeader title="成员分布" subtitle="家族成员地域概览" back />

    <section class="mini-map__kpis animate-rise-1">
      <KpiCard label="覆盖地区" :value="regionCount" tone="purple" />
      <KpiCard label="统计成员" :value="total" tone="coral" />
      <KpiCard class="mini-map__region-card" label="我所在地区" :value="myRegion" tone="yellow" />
    </section>

    <!-- 可视化面板 -->
    <section class="mini-map__panel animate-rise-2">
      <div class="mini-map__panel-head">
        <h2><span class="mini-map__bar" aria-hidden="true" />地域分布</h2>
        <span>按成员数聚合</span>
      </div>

      <!-- 下钻导航条：全国 / 省 / 市，可点击回退 -->
      <nav class="mini-map__crumb">
        <template v-for="(node, i) in trail" :key="node.adcode">
          <span v-if="i > 0" class="mini-map__crumb-sep">›</span>
          <button type="button" :class="{ 'is-current': i === trail.length - 1 }" :disabled="i === trail.length - 1" @click="jumpTo(i)">
            {{ node.title }}
          </button>
        </template>
        <button v-if="level > 1" type="button" class="mini-map__crumb-back" @click="back">返回上级</button>
      </nav>

      <!-- MapLibre 行政区 choropleth：自有 GeoJSON，无境外瓦片 -->
      <div class="mini-map__canvas">
        <GeoMap
          v-if="geojson && !mapError"
          :geojson="geojson"
          :stats="stats"
          :level="level"
          @select="onSelect"
        />
        <p v-if="loading" class="mini-map__state">正在加载地图…</p>
        <p v-else-if="mapError" class="mini-map__state is-error">{{ mapError }}</p>
        <EmptyState v-else-if="!stats.length" title="暂无分布数据" description="成员完善地区信息后即可查看" glyph="◈" />
      </div>

      <!-- 排行条：点击下钻到对应省/市（level 3 已是最末级，禁用） -->
      <ul v-if="stats.length" ref="ranksRef" class="mini-map__ranks">
        <li v-for="(s, i) in stats" :key="s.adcode" class="mini-map__rank">
          <button
            type="button"
            class="mini-map__rank-btn"
            :class="{ 'is-unassigned': isUnassigned(s.adcode) }"
            :disabled="level >= 3 || isUnassigned(s.adcode)"
            :title="isUnassigned(s.adcode) ? '尚未录入所在地区的成员' : level >= 3 ? '区级暂无地图边界，已是末级' : `下钻到${nameOf(s.adcode)}`"
            :aria-label="isUnassigned(s.adcode) ? '未录入地区的成员，无地图可下钻' : level >= 3 ? `${nameOf(s.adcode)}：区级暂无地图边界` : `查看${nameOf(s.adcode)}的下级地图`"
            @click="drillFromRank(s.adcode)"
          >
            <span class="mini-map__rank-no number-font" :class="{ 'is-top': i < 3 }">{{ i + 1 }}</span>
            <span class="mini-map__rank-name">{{ nameOf(s.adcode) }}</span>
            <div class="mini-map__rank-bar">
              <div :style="{ width: `${(s.count / max) * 100}%` }" />
            </div>
            <strong class="number-font">{{ s.count }}</strong>
            <span class="mini-map__rank-arrow" aria-hidden="true">›</span>
          </button>
        </li>
      </ul>
    </section>

    <!-- 成员名单面板：仅家族管理可见，随地图下钻联动刷新 -->
    <section v-if="canViewMembers" class="mini-map__roster animate-rise-3">
      <div class="mini-map__roster-head">
        <h2><span class="mini-map__bar" aria-hidden="true" />{{ current.title }} · 成员名单</h2>
        <span class="number-font">{{ members.length }} 人</span>
      </div>

      <button v-if="myProvinceAdcode" type="button" class="mini-map__quick" @click="jumpToMyProvince">
        <svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M12 21s7-6.3 7-11a7 7 0 1 0-14 0c0 4.7 7 11 7 11Z"/><circle cx="12" cy="10" r="2.5"/></svg>
        查看我所在省（{{ me?.province }}）
      </button>

      <p v-if="memberLoading" class="mini-map__state">正在加载成员名单…</p>
      <p v-else-if="memberError" class="mini-map__state is-error">{{ memberError }}</p>
      <EmptyState v-else-if="!members.length" title="该地区暂无成员" description="切换地区看看" glyph="◈" />
      <ul v-else class="mini-map__roster-list">
        <li v-for="m in members" :key="m.memberId || m.account" class="mini-map__roster-item">
          <AvatarBubble :name="m.name" :avatar="m.avatar" :size="36" />
          <div class="mini-map__roster-info">
            <div class="mini-map__roster-line">
              <strong>{{ m.name }}</strong>
              <span class="mini-map__roster-uid number-font">UID {{ m.account }}</span>
            </div>
            <p v-if="level === 1 && (m.city || m.district)" class="mini-map__roster-region">{{ m.province }} · {{ m.city }}{{ m.district ? ` · ${m.district}` : '' }}</p>
          </div>
        </li>
      </ul>
    </section>

    <p class="mini-map__privacy">
      <svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/></svg>
      {{ canViewMembers ? '成员名单仅家族管理可见，请妥善保管' : '仅展示聚合人数，不公开成员姓名与精确地区' }}
    </p>
  </main>
</template>

<style scoped lang="scss">
.mini-map {
  // 页面按内容自然排布：卡片多高就占多高，不强行撑满视口，避免底部留大片空白
  &__kpis { display: grid; grid-template-columns: repeat(2, 1fr); gap: $sp-2; padding: $section-gap $sp-4 0; }
  :deep(.kpi-card__value) { font-size: 17px; }
  :deep(.kpi-card__label) { font-size: 12px; }
  // 我所在地区：独占整行，容纳「省 / 市 / 县」三级完整文字
  &__region-card {
    grid-column: 1 / -1;
    :deep(.kpi-card__value) { font-size: 14px; line-height: 1.4; letter-spacing: 0; overflow-wrap: anywhere; }
  }

  &__panel { display: flex; flex-direction: column; overflow: hidden; margin: $section-gap $sp-4 0; padding: $sp-4; border-radius: $radius-lg; background: $card-white; box-shadow: $shadow-sm; }
  &__panel-head { @include flex-between; margin-bottom: $sp-4; h2 { @include title-font; @include flex-center; justify-content: flex-start; gap: $sp-2; font-size: 15px; } > span { font-size: 12px; color: $text-muted; } }
  &__bar { width: 3px; height: 14px; border-radius: $radius-pill; background: $grad-brand; }

  // 下钻导航条
  &__crumb { @include flex-center; flex-wrap: wrap; gap: 4px; margin-bottom: $sp-3;
    button { padding: 3px 8px; border-radius: $radius-pill; font-size: 11px; color: $brand-purple; background: rgba($brand-purple, .08); @include pressable; &.is-current { color: $text-primary; background: $ink-50; cursor: default; } &:disabled { cursor: default; } }
    &-sep { color: $text-muted; font-size: 11px; }
    &-back { margin-left: auto; background: transparent !important; color: $text-muted !important; text-decoration: underline; }
  }

  // 地图画布：固定适中高度，MapLibre 容器必须有明确尺寸
  &__canvas { position: relative; height: clamp(180px, 28dvh, 260px); border-radius: $radius-md; overflow: hidden; background: #E9ECF5; }
  &__state { padding: $sp-8 $sp-4; text-align: center; color: $text-muted; font-size: 12px; position: absolute; inset: 0; @include flex-center; &.is-error { color: $color-danger; } }
  // 排行列表：条目多时到上限后内部滚动，条目少时卡片自然收缩；滚动条视觉隐藏
  &__ranks {
    max-height: min(48dvh, 360px); margin-top: $sp-3;
    overflow-y: auto; overscroll-behavior: contain; -webkit-overflow-scrolling: touch;
    scrollbar-width: none; -ms-overflow-style: none;
    &::-webkit-scrollbar { display: none; }
  }
  &__rank { padding: 0; border-bottom: 1px solid $border-color; &:last-child { border-bottom: none; } }
  &__rank-btn {
    width: 100%; min-height: 44px; @include flex-center; justify-content: flex-start; gap: $sp-2;
    padding: $sp-2 0; border: 0; background: transparent; text-align: left;
    @include pressable;
    &:disabled { cursor: default; &:active { transform: none; } }
    &:disabled .mini-map__rank-arrow { visibility: hidden; }
  }
  &__rank-no { width: 20px; height: 20px; @include flex-center; flex-shrink: 0; border-radius: $radius-sm; background: $ink-50; color: $text-muted; font-size: 12px; &.is-top { background: $grad-brand; color: $text-inverse; } }
  &__rank-name { width: 52px; flex-shrink: 0; font-size: 11px; color: $text-primary; @include ellipsis; }
  // 进度条用浅品牌色，避免单项 100% 时被误认成深色滚动条
  &__rank-bar { flex: 1; height: 5px; border-radius: $radius-pill; background: $ink-50; overflow: hidden; div { height: 100%; border-radius: $radius-pill; background: linear-gradient(90deg, rgba($brand-purple, .55), rgba($brand-purple, .28)); transition: width $dur-slow $ease-out; } }
  // 数字与箭头同处 flex 行：两者都显式 line-height:1，避免 strong 继承全局行高
  // 导致字形 ink 中心比箭头偏高/偏低（红框处的「1 ›」不齐即为该原因）
  &__rank strong { width: 26px; text-align: right; flex-shrink: 0; font-size: 12px; line-height: 1; color: $text-primary; }
  // › 字形在 16px 字体下 ink 偏下约 2px（实测），上移使其与数字视觉中心重合
  &__rank-arrow { flex-shrink: 0; width: 12px; text-align: center; color: $brand-purple; font-size: 16px; line-height: 1; transform: translateY(-2px); }
  // 未录入地区项：弱化、隐藏下钻箭头
  &__rank-btn.is-unassigned {
    .mini-map__rank-name { color: $text-muted; }
    .mini-map__rank-no { background: $ink-100; color: $text-muted; }
    .mini-map__rank-bar > div { background: $ink-300; }
    .mini-map__rank-arrow { visibility: hidden; }
  }

  // 成员名单：与地图同页联动，随下钻层级刷新；仅家族管理渲染
  &__roster { margin: $section-gap $sp-4 0; padding: $sp-4; border-radius: $radius-lg; background: $card-white; box-shadow: $shadow-sm; }
  &__roster-head { @include flex-between; margin-bottom: $sp-3; h2 { @include title-font; @include flex-center; justify-content: flex-start; gap: $sp-2; font-size: 15px; } > span { font-size: 12px; color: $text-muted; } }
  &__quick { @include flex-center; gap: 5px; width: 100%; margin-bottom: $sp-3; padding: 8px 10px; border: 1px solid rgba($brand-purple, .22); border-radius: $radius-md; background: rgba($brand-purple, .06); color: $brand-purple; font-size: 12px; @include pressable; }
  &__roster-list { max-height: min(46dvh, 340px); overflow-y: auto; overscroll-behavior: contain; -webkit-overflow-scrolling: touch; scrollbar-width: none; &::-webkit-scrollbar { display: none; } }
  &__roster-item { @include flex-center; justify-content: flex-start; gap: $sp-3; padding: $sp-2 0; border-bottom: 1px solid $border-color; &:last-child { border-bottom: none; } }
  &__roster-info { flex: 1; min-width: 0; }
  &__roster-line { @include flex-between; gap: $sp-2; strong { font-size: 13px; color: $text-primary; font-weight: 600; @include ellipsis; } }
  &__roster-uid { flex-shrink: 0; font-size: 11px; color: $text-muted; }
  &__roster-info p { margin: 3px 0 0; font-size: 11px; color: $text-muted; }
  &__roster-region { @include ellipsis; }

  &__privacy { @include flex-center; justify-content: center; gap: 5px; margin: $section-gap $sp-4 0; font-size: 12px; color: $text-muted; }
}

// —— 平板适配（≥720px）：地图与排行双栏并排 ——
@include tablet-up {
  .mini-map {
    &__kpis { gap: $sp-4; padding: $section-gap-lg $sp-6 0; }
    :deep(.kpi-card__value) { font-size: 24px; }
    :deep(.kpi-card__label) { font-size: 12px; }
    &__region-card :deep(.kpi-card__value) { font-size: 17px; }
    // 面板内：标题和面包屑跨两列，地图与排行并排
    &__panel {
      margin: $section-gap-lg $sp-6 0;
      padding: $sp-5;
      display: grid;
      grid-template-columns: minmax(0, 1.6fr) minmax(0, 1fr);
      grid-template-rows: auto auto minmax(0, 1fr);
      gap: $sp-5;
      align-items: stretch;
    }
    &__panel-head { grid-column: 1 / -1; }
    &__panel-head h2 { font-size: 18px; }
    &__crumb { grid-column: 1 / -1; }
    &__canvas { height: min(420px, 52dvh); }
    &__ranks { margin-top: 0; max-height: min(420px, 52dvh); }
    &__rank-name { width: 72px; font-size: 12px; }
    &__rank-no { width: 24px; height: 24px; }
    &__rank-bar { height: 8px; }
    &__rank strong { font-size: 13px; }
    &__roster { margin: $section-gap-lg $sp-6 0; padding: $sp-5; }
    &__roster-head h2 { font-size: 18px; }
    &__roster-list { max-height: min(420px, 52dvh); }
    &__roster-item { padding: $sp-3 0; }
    &__privacy { font-size: 11px; margin: $section-gap-lg $sp-6 0; }
  }
}
</style>
