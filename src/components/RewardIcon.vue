<script setup lang="ts">
/**
 * 兑换商品图标（v7 · 游戏道具徽章）
 * 每枚 = 玄黑徽章底座 + 双层香槟金环 + 品类符号（粗描边 + 半透明色块），
 * 朱砂/青碧点睛，像《忍者必须死3》里的真实奖励道具，一眼可辨。
 * 未知/空标识回退为文字，零外部请求。
 *
 * 标识约定（与后端 DataSeeder / 后台 saveItem 一致）：
 *   dragon    神龙契约（小月卡）   —— 龙首 + 龙珠
 *   pass      战令（赛季通行证）   —— 卷轴令牌 + 朱砂印
 *   monthcard 大月卡·露月之礼      —— 月牙 + 礼盒
 *   frame     头像框 / 帧位        —— 盾形段位框 + 星
 *   title     称号                 —— 勋章绶带
 *   gift      礼包                 —— 礼盒蝴蝶结
 *   coin      积分 / 其他          —— 金币 + 勾玉
 */
import { computed } from 'vue'

export type RewardGlyph = 'dragon' | 'pass' | 'monthcard' | 'frame' | 'title' | 'gift' | 'coin'

interface Props {
  glyph?: string
  label?: string
  size?: number
}
const props = withDefaults(defineProps<Props>(), { glyph: '', label: '', size: 32 })

const KNOWN: RewardGlyph[] = ['dragon', 'pass', 'monthcard', 'frame', 'title', 'gift', 'coin']

/** 商品名关键词 → 图标标识：后端 glyph 可能是旧值"新"，此处按名称兜底，前端立即生效 */
const NAME_RULES: Array<[RewardGlyph, string[]]> = [
  ['dragon', ['神龙', '契约', '龙']],
  ['pass', ['战令', '通行证', '赛季']],
  ['monthcard', ['月卡', '露月', '大月']],
  ['frame', ['帧位', '头像框', '边框']],
  ['title', ['称号']],
  ['gift', ['礼包', '资源', '福利']],
  ['coin', ['积分', '勾玉', '金币']],
]
function inferFromName(name: string): RewardGlyph | '' {
  for (const [glyph, keywords] of NAME_RULES) {
    if (keywords.some((kw) => name.includes(kw))) return glyph
  }
  return ''
}
const icon = computed<RewardGlyph | ''>(() => {
  if (KNOWN.includes(props.glyph as RewardGlyph)) return props.glyph as RewardGlyph
  return inferFromName(props.label || '')
})
const svgStyle = computed(() => ({ width: `${props.size}px`, height: `${props.size}px` }))
const fallbackText = computed(() => props.label?.trim().charAt(0) || props.glyph?.trim().charAt(0) || '礼')
</script>

<template>
  <svg v-if="icon" class="reward-icon" :style="svgStyle" viewBox="0 0 40 40" fill="none" aria-hidden="true">
    <!-- 玄黑徽章底座（所有道具共用） -->
    <circle cx="20" cy="20" r="18" fill="#151C2E" stroke="#7A5F33" stroke-width="1.4" />
    <circle cx="20" cy="20" r="15" fill="none" stroke="#DCBC72" stroke-width="1" />
    <path d="M8.5 14.5a12.5 12.5 0 0 1 23 0" fill="none" stroke="#F2DFA8" stroke-width="1" opacity=".45" />

    <!-- 神龙契约：对称龙首 + 龙角 + 朱砂眼 + 龙珠 -->
    <g v-if="icon === 'dragon'">
      <path d="M14 15c-1-3-3-5-6-5 2 2 3 4 3 6M26 15c1-3 3-5 6-5-2 2-3 4-3 6"
        stroke="#DCBC72" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" />
      <path d="M20 12c-4.6 0-8 3.1-8 7.6 0 3.6 2 6.6 5 8.1l3 3 3-3c3-1.5 5-4.5 5-8.1 0-4.5-3.4-7.6-8-7.6Z"
        fill="#DCBC72" fill-opacity=".16" stroke="#DCBC72" stroke-width="1.8" stroke-linejoin="round" />
      <circle cx="16.6" cy="19.6" r="1.6" fill="#C05248" />
      <circle cx="23.4" cy="19.6" r="1.6" fill="#C05248" />
      <path d="M15.5 25.5c-1.8 1-2.8 2.8-3 4.8M24.5 25.5c1.8 1 2.8 2.8 3 4.8"
        stroke="#DCBC72" stroke-width="1.6" stroke-linecap="round" />
      <circle cx="20" cy="7.5" r="3.2" fill="#C05248" stroke="#F2DFA8" stroke-width="1" />
    </g>

    <!-- 战令：展开卷轴 + 文字线 + 朱砂印 -->
    <g v-else-if="icon === 'pass'">
      <rect x="13" y="10" width="14" height="18" rx="1.2" fill="#DCBC72" fill-opacity=".12"
        stroke="#DCBC72" stroke-width="1.6" />
      <path d="M10.5 10h19M10.5 28h19" stroke="#DCBC72" stroke-width="2.4" stroke-linecap="round" />
      <path d="M16 15h8M16 19h8M16 23h5" stroke="#DCBC72" stroke-width="1.3" stroke-linecap="round" />
      <circle cx="23" cy="24.5" r="2.8" fill="#C05248" stroke="#F2DFA8" stroke-width="1" />
      <path d="M21.6 24.5h2.8M23 23.1v2.8" stroke="#F4E4DD" stroke-width="1" stroke-linecap="round" />
    </g>

    <!-- 大月卡·露月之礼：月牙 + 星光 + 礼盒 -->
    <g v-else-if="icon === 'monthcard'">
      <path d="M20 7.5a7.6 7.6 0 1 0 6.6 11.4A7.6 7.6 0 0 1 20 7.5Z"
        fill="#DCBC72" fill-opacity=".3" stroke="#DCBC72" stroke-width="1.4" stroke-linejoin="round" />
      <path d="m29 10 .8 1.7 1.8.3-1.3 1.3.3 1.8-1.6-.9-1.6.9.3-1.8-1.3-1.3 1.8-.3Z"
        fill="#F2DFA8" />
      <rect x="13" y="21" width="14" height="9" rx="1.5" fill="#DCBC72" fill-opacity=".14"
        stroke="#DCBC72" stroke-width="1.5" />
      <path d="M13 24.5h14M20 21v9" stroke="#DCBC72" stroke-width="1.2" />
    </g>

    <!-- 头像框 / 帧位：盾形段位框 + 内层框 + 星 -->
    <g v-else-if="icon === 'frame'">
      <path d="M20 5.5 32 10v9c0 7-5 11-12 14-7-3-12-7-12-14v-9l12-4.5Z"
        fill="#DCBC72" fill-opacity=".1" stroke="#DCBC72" stroke-width="1.8" stroke-linejoin="round" />
      <path d="M20 10.5 27.5 13v6c0 4.5-3.2 7.5-7.5 9.5-4.3-2-7.5-5-7.5-9.5v-6L20 10.5Z"
        fill="none" stroke="#DCBC72" stroke-width="1" stroke-linejoin="round" />
      <path d="m20 14 1.4 2.8 3.1.5-2.2 2.2.5 3.1-2.8-1.5-2.8 1.5.5-3.1-2.2-2.2 3.1-.5L20 14Z"
        fill="#DCBC72" />
    </g>

    <!-- 称号：勋章 + 绶带 + 星 -->
    <g v-else-if="icon === 'title'">
      <path d="m14 22-3 10 6-3 3 3 3-3 6 3-3-10"
        fill="#C05248" fill-opacity=".28" stroke="#DCBC72" stroke-width="1.4" stroke-linejoin="round" />
      <circle cx="20" cy="16.5" r="8.5" fill="#DCBC72" fill-opacity=".16" stroke="#DCBC72" stroke-width="1.8" />
      <circle cx="20" cy="16.5" r="6" fill="none" stroke="#DCBC72" stroke-width="1" />
      <path d="m20 11.5 1.3 2.7 3 .4-2.2 2.1.5 3-2.6-1.4-2.6 1.4.5-3-2.2-2.1 3-.4L20 11.5Z"
        fill="#F2DFA8" />
    </g>

    <!-- 礼包：礼盒 + 蝴蝶结 -->
    <g v-else-if="icon === 'gift'">
      <path d="M20 18c-5.5 0-8-1.8-8-4.5a3.2 3.2 0 0 1 6.4-.8 3.2 3.2 0 0 1 6.4 0 3.2 3.2 0 0 1 6.4.8C31.2 16.2 28.7 18 23.2 18H20Z"
        fill="#C05248" fill-opacity=".32" stroke="#DCBC72" stroke-width="1.4" stroke-linejoin="round" />
      <rect x="11" y="18" width="18" height="14" rx="2" fill="#DCBC72" fill-opacity=".12"
        stroke="#DCBC72" stroke-width="1.8" />
      <path d="M11 23h18M20 18v14" stroke="#DCBC72" stroke-width="1.5" />
    </g>

    <!-- 积分 / 其他：金币 + 勾玉 -->
    <g v-else-if="icon === 'coin'">
      <circle cx="20" cy="20" r="12" fill="#DCBC72" fill-opacity=".22" stroke="#DCBC72" stroke-width="1.8" />
      <circle cx="20" cy="20" r="9" fill="none" stroke="#DCBC72" stroke-width="1" />
      <path d="M23.5 14a6 6 0 1 0 1 8 4.5 4.5 0 1 1-1-8Z" fill="#F2DFA8" />
    </g>
  </svg>

  <!-- 未知标识：回退首字，保证存量/自定义商品不空白 -->
  <span v-else class="reward-icon reward-icon--fallback" :style="svgStyle">{{ fallbackText }}</span>
</template>

<style scoped lang="scss">
.reward-icon {
  display: block;
  flex-shrink: 0;
  &--fallback {
    @include flex-center;
    color: $brand-gold;
    font-family: $font-title;
    font-weight: $fw-bold;
    font-size: .62em;
  }
}
</style>
