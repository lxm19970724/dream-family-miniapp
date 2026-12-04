<script setup lang="ts">
/** 小程序 · 成员分布：地域聚合视图（对齐 PC my-overview，仅展示聚合人数，不暴露成员姓名） */
import { computed, onMounted, ref } from 'vue'
import MiniHeader from '@/components/MiniHeader.vue'
import KpiCard from '@/components/KpiCard.vue'
import EmptyState from '@/components/EmptyState.vue'
import { getGeoStats } from '@/services/member'
import type { RegionCount } from '@/types'

const stats = ref<RegionCount[]>([])
const loading = ref(true)

onMounted(async () => {
  try {
    const list = await getGeoStats(1)
    stats.value = list.slice().sort((a, b) => b.count - a.count)
  } catch {
    stats.value = []
  } finally {
    loading.value = false
  }
})

const total = computed(() => stats.value.reduce((sum, s) => sum + s.count, 0))
const provinceCount = computed(() => stats.value.length)
const max = computed(() => Math.max(1, ...stats.value.map((s) => s.count)))
const top = computed(() => stats.value.slice(0, 3))
</script>

<template>
  <main class="mini-map">
    <MiniHeader title="成员分布" subtitle="家族成员地域概览" back />

    <section class="mini-map__kpis animate-rise-1">
      <KpiCard label="覆盖省份" :value="provinceCount" tone="purple" />
      <KpiCard label="统计成员" :value="total" tone="coral" />
      <KpiCard label="最多省份" :value="top[0]?.name ?? '—'" tone="yellow" />
    </section>

    <!-- 可视化面板 -->
    <section class="mini-map__panel animate-rise-2">
      <div class="mini-map__panel-head">
        <h2><span class="mini-map__bar" aria-hidden="true" />地域分布</h2>
        <span>按成员数聚合</span>
      </div>

      <!-- 聚合光点图：每个省份一个光点，大小映射人数 -->
      <div v-if="stats.length" class="mini-map__cloud">
        <span
          v-for="s in stats"
          :key="s.name"
          class="mini-map__dot"
          :class="{ 'is-top': s.count === max }"
          :style="{
            width: `${28 + (s.count / max) * 34}px`,
            height: `${28 + (s.count / max) * 34}px`,
            opacity: 0.45 + (s.count / max) * 0.55,
          }"
          :title="`${s.name} · ${s.count} 人`"
        >
          <em>{{ s.count }}</em>
        </span>
      </div>

      <p v-if="loading" class="mini-map__state">正在加载分布数据…</p>
      <EmptyState v-else-if="!stats.length" title="暂无分布数据" description="成员完善地区信息后即可查看" glyph="◈" />

      <!-- 排行条 -->
      <ul v-else class="mini-map__ranks">
        <li v-for="(s, i) in stats" :key="s.name" class="mini-map__rank">
          <span class="mini-map__rank-no number-font" :class="{ 'is-top': i < 3 }">{{ i + 1 }}</span>
          <span class="mini-map__rank-name">{{ s.name }}</span>
          <div class="mini-map__rank-bar">
            <div :style="{ width: `${(s.count / max) * 100}%` }" />
          </div>
          <strong class="number-font">{{ s.count }}</strong>
        </li>
      </ul>
    </section>

    <p class="mini-map__privacy">
      <svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/></svg>
      仅展示聚合人数，不公开成员姓名与精确地区
    </p>
  </main>
</template>

<style scoped lang="scss">
.mini-map {
  padding-bottom: $sp-6;
  &__kpis { display: grid; grid-template-columns: repeat(3, 1fr); gap: $sp-2; padding: $sp-4 $sp-4 0; }
  :deep(.kpi-card__value) { font-size: 17px; }
  :deep(.kpi-card__label) { font-size: 12px; }

  &__panel { margin: $sp-4 $sp-4 0; padding: $sp-4; border-radius: $radius-lg; background: $card-white; box-shadow: $shadow-sm; }
  &__panel-head { @include flex-between; margin-bottom: $sp-4; h2 { @include title-font; @include flex-center; justify-content: flex-start; gap: $sp-2; font-size: 15px; } > span { font-size: 12px; color: $text-muted; } }
  &__bar { width: 3px; height: 14px; border-radius: $radius-pill; background: $grad-brand; }

  &__cloud { @include flex-center; flex-wrap: wrap; justify-content: center; gap: $sp-2; padding: $sp-4 $sp-2; border-radius: $radius-md; background: linear-gradient(135deg, rgba($brand-purple, .05), rgba($color-info, .04)); }
  &__dot { @include flex-center; border-radius: 50%; background: radial-gradient(circle, $brand-purple-300, $brand-purple); color: $text-inverse; box-shadow: 0 4px 12px rgba($brand-purple, .25); transition: all $dur-base $ease-out; &.is-top { background: radial-gradient(circle, $brand-coral, $brand-coral-600); box-shadow: 0 4px 14px rgba($brand-coral, .35); } em { font-style: normal; font-size: 12px; font-weight: 600; } }

  &__state { padding: $sp-8 $sp-4; text-align: center; color: $text-muted; font-size: 12px; }
  &__ranks { margin-top: $sp-4; }
  &__rank { @include flex-center; gap: $sp-2; padding: $sp-2 0; border-bottom: 1px solid $border-color; &:last-child { border-bottom: none; } }
  &__rank-no { width: 20px; height: 20px; @include flex-center; flex-shrink: 0; border-radius: $radius-sm; background: $ink-50; color: $text-muted; font-size: 12px; &.is-top { background: $grad-brand; color: $text-inverse; } }
  &__rank-name { width: 52px; flex-shrink: 0; font-size: 11px; color: $text-primary; @include ellipsis; }
  &__rank-bar { flex: 1; height: 6px; border-radius: $radius-pill; background: $ink-100; overflow: hidden; div { height: 100%; border-radius: $radius-pill; background: $grad-brand; transition: width $dur-slow $ease-out; } }
  &__rank strong { width: 26px; text-align: right; flex-shrink: 0; font-size: 12px; color: $text-primary; }

  &__privacy { @include flex-center; justify-content: center; gap: 5px; margin: $sp-4 $sp-4 0; font-size: 12px; color: $text-muted; }
}

// —— 平板适配（≥720px）：光点图与排行双栏并排 ——
@include tablet-up {
  .mini-map {
    &__kpis { gap: $sp-4; padding: $sp-6 $sp-6 0; }
    :deep(.kpi-card__value) { font-size: 24px; }
    :deep(.kpi-card__label) { font-size: 12px; }
    // 面板内：标题跨两列，光点图与排行并排
    &__panel {
      margin: $sp-5 $sp-6 0;
      padding: $sp-5;
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: $sp-5;
      align-items: start;
    }
    &__panel-head { grid-column: 1 / -1; }
    &__panel-head h2 { font-size: 18px; }
    &__cloud { padding: $sp-6 $sp-3; }
    &__dot em { font-size: 12px; }
    &__state, :deep(.empty-state) { grid-column: 1 / -1; }
    &__ranks { margin-top: 0; }
    &__rank-name { width: 72px; font-size: 12px; }
    &__rank-no { width: 24px; height: 24px; }
    &__rank-bar { height: 8px; }
    &__rank strong { font-size: 13px; }
    &__privacy { font-size: 11px; margin: $sp-5 $sp-6 0; }
  }
}
</style>
