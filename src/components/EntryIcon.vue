<script setup lang="ts">
/**
 * 快捷入口图标（v6 · 语义化内联 SVG）
 * 按入口语义设计，替代原 Unicode 几何符号（≡ ◈ ◇ ▤ ✦ ⚑ ◉ 与 label 不符）。
 * 统一 24×24 视窗、1.8 描边、圆角线帽，继承 currentColor，零外部请求。
 */
import { computed } from 'vue'

export type EntryIconName =
  | 'points'    // 我的积分：宝石
  | 'records'   // 我的战报：柱状趋势
  | 'shop'      // 兑换商城：购物袋
  | 'requests'  // 我的申请：文档勾选
  | 'moments'   // 家族动态：对话气泡
  | 'notices'   // 家族公告：喇叭
  | 'team'      // 我的队伍：多人小组
  | 'map'       // 成员分布：地图定位
  | 'abyss'     // 全员战报：盾牌 + 人群（家族管理视角）
  | 'pointsAdmin' // 积分管理：带加减号的账本（家族管理视角）
  | 'content'   // 内容管理：文档 + 设置线（家族管理视角）

interface Props {
  name: EntryIconName
  size?: number
  stroke?: number
}
const props = withDefaults(defineProps<Props>(), { size: 26, stroke: 1.8 })
const svgStyle = computed(() => ({ width: `${props.size}px`, height: `${props.size}px` }))
</script>

<template>
  <svg
    class="entry-icon"
    :style="svgStyle"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    :stroke-width="stroke"
    stroke-linecap="round"
    stroke-linejoin="round"
    aria-hidden="true"
  >
    <!-- 我的积分：宝石（上宽下尖 + 内切割线） -->
    <g v-if="name === 'points'">
      <path d="M6 4h12l3 5-9 11L3 9l3-5Z" />
      <path d="M3 9h18M9 4 7 9l5 11 5-11-2-5" />
    </g>

    <!-- 我的战报：柱状趋势 + 上升箭头 -->
    <g v-else-if="name === 'records'">
      <path d="M4 20V11M9 20V6M14 20v-7M19 20V4" />
      <path d="m4 9 5-4 5 3 5-5" />
      <path d="M16 3h3v3" />
    </g>

    <!-- 兑换商城：购物袋 -->
    <g v-else-if="name === 'shop'">
      <path d="M5 8h14l-1 12H6L5 8Z" />
      <path d="M9 8V6a3 3 0 0 1 6 0v2" />
      <path d="M9 12h6" />
    </g>

    <!-- 我的申请：文档 + 勾选 -->
    <g v-else-if="name === 'requests'">
      <path d="M7 3h7l4 4v14H7V3Z" />
      <path d="M14 3v4h4" />
      <path d="m10 13 1.5 1.5L14 12M10 17h4" />
    </g>

    <!-- 家族动态：对话气泡（带尾） -->
    <g v-else-if="name === 'moments'">
      <path d="M4 5h16v11H9l-5 4V5Z" />
      <path d="M8 10h8M8 13h5" />
    </g>

    <!-- 家族公告：喇叭 -->
    <g v-else-if="name === 'notices'">
      <path d="M4 10v4h3l8 4V6l-8 4H4Z" />
      <path d="M8 14v3a2 2 0 0 0 4 0" />
      <path d="M18 9a4 4 0 0 1 0 6" />
    </g>

    <!-- 我的队伍：多人小组 -->
    <g v-else-if="name === 'team'">
      <circle cx="9" cy="8" r="3" />
      <path d="M3 20v-2a6 6 0 0 1 12 0v2H3Z" />
      <path d="M16 5a3 3 0 0 1 0 6M18 14a5 5 0 0 1 3 5v1h-3" />
    </g>

    <!-- 成员分布：地图定位 -->
    <g v-else-if="name === 'map'">
      <path d="M12 21s7-6 7-11a7 7 0 1 0-14 0c0 5 7 11 7 11Z" />
      <circle cx="12" cy="10" r="2.5" />
    </g>

    <!-- 积分管理：账本 + 加减号（家族管理视角） -->
    <g v-else-if="name === 'pointsAdmin'">
      <path d="M6 3h10l3 3v15H6V3Z" />
      <path d="M16 3v4h3" />
      <path d="M9 11h3M10.5 9.5v3M14 16h3" />
    </g>

    <!-- 全员战报：盾牌 + 人群（家族管理视角） -->
    <g v-else-if="name === 'abyss'">
      <path d="M12 2 4 5v6c0 5.2 3.4 9.4 8 11 4.6-1.6 8-5.8 8-11V5l-8-3Z" />
      <circle cx="9.5" cy="11" r="1.6" />
      <circle cx="14.5" cy="11" r="1.6" />
      <path d="M6.8 16c.7-1.5 2-2.3 2.7-2.3s2 .8 2.7 2.3M11.8 16c.7-1.5 2-2.3 2.7-2.3s2 .8 2.7 2.3" />
    </g>

    <!-- 内容管理：文档 + 设置线（家族管理视角，与家族公告/动态区分） -->
    <g v-else-if="name === 'content'">
      <path d="M6 3h8l4 4v14H6V3Z" />
      <path d="M14 3v4h4" />
      <path d="M9 11h6M9 14h6M9 17h4" />
    </g>
  </svg>
</template>

<style scoped lang="scss">
.entry-icon {
  display: block;
  flex-shrink: 0;
}
</style>
