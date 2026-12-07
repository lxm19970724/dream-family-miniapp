<script setup lang="ts">
/**
 * 行政区 choropleth 地图（MapLibre GL JS）
 * 合规：底图与边界全部来自后端自有行政区划 GeoJSON，不加载任何境外瓦片源；
 *      仅渲染聚合人数，不含成员姓名/精确坐标。
 */
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import {
  Map as MapLibreMap, Marker, NavigationControl, setWorkerUrl,
  type MapLayerMouseEvent,
} from 'maplibre-gl'
import 'maplibre-gl/dist/maplibre-gl.css'
import type { FeatureCollection } from 'geojson'
import type { GeoFeatureCollection, GeoStat } from '@/types'

// Vite 会把 maplibre-gl 预打包到 .vite/deps，导致其 worker 默认相对路径失效
// （报错 "Worker failed to load"→ geojson 无法切片 → 图层无边界，只剩人数标签）。
// 用复制到 public/ 的自包含 worker 显式指定，兼容根路径与子路径部署。
setWorkerUrl(`${import.meta.env.BASE_URL}maplibre-gl-worker.mjs`)

const props = defineProps<{
  geojson: GeoFeatureCollection | null
  stats: GeoStat[]
  level: number
}>()
const emit = defineEmits<{
  (e: 'select', payload: { adcode: string; name: string }): void
}>()

const mapEl = ref<HTMLDivElement | null>(null)
let map: MapLibreMap | null = null
const markers: { marker: Marker; el: HTMLElement; lngLat: [number, number]; cnt: number }[] = []
let ready = false

/** 把聚合人数合并进 feature.properties.cnt，供着色与标签使用 */
const enriched = computed(() => {
  const g = props.geojson
  if (!g) return null
  const countMap = new Map(props.stats.map((s) => [String(s.adcode), s.count]))
  const features = g.features.map((f) => ({
    ...f,
    // 顶层 id 供 feature-state hover 高亮使用（数值 id 兼容性最好）
    id: Number(f.properties.adcode),
    properties: {
      ...f.properties,
      cnt: countMap.get(String(f.properties.adcode)) ?? 0,
    },
  }))
  const max = Math.max(1, ...features.map((f) => f.properties.cnt as number))
  return { features, max }
})

// —— v6「深靛夜空」choropleth 色带（[品牌] 取自 _tokens.scss，勿再硬编码旧墨紫）——
// 单色明度序列是分级统计地图的最佳实践；香槟金/青碧为点睛色（≤5%），不用于大面积填充。
const CHOROPLETH = {
  empty: '#C7CCE1', // brand-purple-200 · 无数据：加深到可见，但仍明显浅于任何有数据区块
  low:   '#6E79A6', // brand-purple-400 · 低（跳过 300，避免与 empty 撞色）
  mid:   '#2F3A5E', // brand-purple 500 主色 · 中
  high:  '#1E253D', // brand-purple-700 · 高
} as const

function fillColor(max: number): unknown[] {
  const base: unknown[] = ['interpolate', ['linear'], ['coalesce', ['get', 'cnt'], 0]]
  // MapLibre 的 interpolate 要求 stop 严格递增。max 很小时（如家族只有 1~2 个地区），
  // 0/1/max(mid)/max 会产生重复 stop（[0,1,1,1]），导致 addLayer 抛错、整个图层不渲染。
  // 因此 max<=2 时退化为两点色带；max>=3 时补一个真正的中间点。
  const mid = Math.max(2, Math.ceil(max / 2))
  if (mid >= max) return [...base, 0, CHOROPLETH.empty, max, CHOROPLETH.high]
  return [...base, 0, CHOROPLETH.empty, 1, CHOROPLETH.low, mid, CHOROPLETH.mid, max, CHOROPLETH.high]
}

function escapeHtml(s: string): string {
  return s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c] ?? c))
}

/** 全国视角固定值：从下级返回时恢复，与初始化保持一致 */
const NATIONAL_VIEW = { center: [105, 36] as [number, number], zoom: 2 }

/** 递归提取 GeoJSON 几何坐标极值，供下钻 fitBounds 缩放到当前行政区 */
function geometryBounds(features: { geometry?: { coordinates?: unknown } }[]): [[number, number], [number, number]] | null {
  let minLng = Infinity, minLat = Infinity, maxLng = -Infinity, maxLat = -Infinity
  const walk = (node: unknown): void => {
    if (!Array.isArray(node) || node.length === 0) return
    if (typeof node[0] === 'number' && typeof node[1] === 'number') {
      minLng = Math.min(minLng, node[0] as number)
      maxLng = Math.max(maxLng, node[0] as number)
      minLat = Math.min(minLat, node[1] as number)
      maxLat = Math.max(maxLat, node[1] as number)
      return
    }
    for (const child of node) walk(child)
  }
  features.forEach((f) => walk(f.geometry?.coordinates))
  return Number.isFinite(minLng) ? [[minLng, minLat], [maxLng, maxLat]] : null
}

function clearMarkers(): void {
  markers.forEach((m) => m.marker.remove())
  markers.length = 0
}

/**
 * 标签碰撞避让：移动端画布小，所有地区都出标签会糊成一片。
 * 按人数降序优先占位，屏幕投影距离过近的低优先级标签隐藏。
 */
function layoutLabels(): void {
  if (!map) return
  const placed: { x: number; y: number }[] = []
  const sorted = [...markers].sort((a, b) => b.cnt - a.cnt)
  for (const m of sorted) {
    const p = map.project(m.lngLat)
    const minDist = m.cnt > 0 ? 44 : 32
    const collide = placed.some((q) => Math.hypot(q.x - p.x, q.y - p.y) < minDist)
    m.el.style.visibility = collide ? 'hidden' : 'visible'
    if (!collide) placed.push({ x: p.x, y: p.y })
  }
}

/** 重建数据源与图层（数据量小，层级切换时整体刷新最稳妥） */
function render(): void {
  if (!map || !ready) return
  clearMarkers()

  if (map.getLayer('region-fill')) map.removeLayer('region-fill')
  if (map.getLayer('region-line')) map.removeLayer('region-line')
  if (map.getSource('regions')) map.removeSource('regions')

  const data = enriched.value
  if (!data || !data.features.length) return

  const fc = { type: 'FeatureCollection', features: data.features } as unknown as FeatureCollection
  map.addSource('regions', { type: 'geojson', data: fc })
  map.addLayer({
    id: 'region-fill',
    type: 'fill',
    source: 'regions',
    paint: {
      'fill-color': fillColor(data.max) as never,
      // hover 高亮：命中区加深，未命中保持较高不透明度（底图不能发灰）
      'fill-opacity': [
        'case', ['boolean', ['feature-state', 'hover'], false], 1, 0.94,
      ] as never,
    },
  })
  map.addLayer({
    id: 'region-line',
    type: 'line',
    source: 'regions',
    paint: { 'line-color': '#2F3A5E', 'line-width': 1, 'line-opacity': 0.45 },
  })

  // 视角随层级联动：全国回固定视角；省/市按当前切片几何边界自适应缩放到完整区域
  if (props.level <= 1) {
    map.easeTo({ center: NATIONAL_VIEW.center, zoom: NATIONAL_VIEW.zoom, duration: 500 })
  } else {
    const bounds = geometryBounds(data.features)
    if (bounds) {
      map.fitBounds(bounds, { padding: 28, duration: 500, maxZoom: 9 })
    }
  }

  // 人数标签：HTML Marker，避免引入境外 glyphs 字体服务。
  // 全部地区显示名称；有人的地区追加人数，无人的弱化显示；屏幕空间做碰撞避让。
  data.features.forEach((f) => {
    const c = f.properties.centroid ?? f.properties.center
    if (!c || !Array.isArray(c) || c.length < 2) return
    const cnt = f.properties.cnt as number
    const el = document.createElement('div')
    el.className = 'geo-map__label is-empty'
    el.innerHTML = `<b>${escapeHtml(String(f.properties.name))}</b>`
    const marker = new Marker({ element: el, anchor: 'center' }).setLngLat([c[0], c[1]]).addTo(map!)
    markers.push({ marker, el, lngLat: [c[0], c[1]], cnt })
  })
  layoutLabels()
}

onMounted(() => {
  if (!mapEl.value) return
  map = new MapLibreMap({
    container: mapEl.value,
    // 仅纯色背景 + 自有行政区 GeoJSON，无任何外部瓦片
    style: {
      version: 8,
      sources: {},
      layers: [{ id: 'bg', type: 'background', paint: { 'background-color': '#E9ECF5' } }],
    } as never,
    center: [105, 36],
    zoom: 2,
    attributionControl: false,
    dragRotate: false,
    pitchWithRotate: false,
    touchZoomRotate: true,
  })
  map.addControl(new NavigationControl({ showCompass: false }), 'bottom-right')
  // 事件只注册一次（render 重建图层时不会重复绑定）
  map.on('click', 'region-fill', (e: MapLayerMouseEvent) => {
    const f = e.features?.[0]
    if (!f) return
    const p = f.properties as Record<string, unknown>
    emit('select', { adcode: String(p.adcode), name: String(p.name ?? '') })
  })
  let hoveredId: string | number | null = null
  map.on('mousemove', 'region-fill', (e: MapLayerMouseEvent) => {
    if (!map) return
    map.getCanvas().style.cursor = 'pointer'
    const id = e.features?.[0]?.id ?? null
    if (id === hoveredId) return
    if (hoveredId !== null) map.setFeatureState({ source: 'regions', id: hoveredId }, { hover: false })
    hoveredId = id
    if (id !== null) map.setFeatureState({ source: 'regions', id }, { hover: true })
  })
  map.on('mouseleave', 'region-fill', () => {
    if (!map) return
    map.getCanvas().style.cursor = ''
    if (hoveredId !== null) map.setFeatureState({ source: 'regions', id: hoveredId }, { hover: false })
    hoveredId = null
  })
  // 平移/缩放后重新排布标签，避免移动后重叠
  map.on('moveend', layoutLabels)
  map.on('load', () => {
    ready = true
    render()
  })
})

onBeforeUnmount(() => {
  clearMarkers()
  map?.remove()
  map = null
})

// level 与 geojson 一起列入依赖：层级切换时确保视角跟随重算
watch([enriched, () => props.level], () => render())
</script>

<template>
  <div ref="mapEl" class="geo-map" />
</template>

<style scoped lang="scss">
.geo-map {
  width: 100%;
  height: 100%;
  min-height: 240px;
  border-radius: 10px;
  overflow: hidden;
}
.geo-map :deep(.maplibregl-ctrl-group) {
  border-radius: 8px;
  box-shadow: 0 2px 8px rgba(30, 24, 60, .12);
}
.geo-map :deep(.geo-map__label) {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 1px;
  padding: 3px 7px;
  border: 1px solid rgba($brand-purple, .08);
  border-radius: 7px;
  background: rgba(255, 255, 255, .94);
  box-shadow: 0 2px 8px rgba($brand-purple-700, .14);
  font-family: $font-body;
  font-size: 11px;
  line-height: 1.25;
  white-space: nowrap;
  pointer-events: none;
  backdrop-filter: blur(2px);
}
.geo-map :deep(.geo-map__label.is-empty) {
  padding: 1px 4px;
  border-color: transparent;
  background: rgba(255, 255, 255, .72);
  box-shadow: none;
  font-size: 10px;
  color: $ink-500;
  backdrop-filter: none;
}
.geo-map :deep(.geo-map__label b) { color: $brand-purple; font-weight: 600; }
.geo-map :deep(.geo-map__label.is-empty b) { color: $ink-500; font-weight: 400; }
.geo-map :deep(.geo-map__label span) {
  color: $brand-coral;
  font-family: $font-number;
  font-size: 10px;
  font-weight: 600;
}
</style>
