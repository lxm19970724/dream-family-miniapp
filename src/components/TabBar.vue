<script setup lang="ts">
/** 小程序端底部 4 Tab（375px 适配，内联 SVG 图标，零外部请求 · v2 精致化） */
import { computed } from 'vue'
import { useRoute } from 'vue-router'
import { can, useSession } from '@/stores/session'
import { openQuickPublish } from '@/composables/quickPublish'
import type { PageId } from '@/types'

const route = useRoute()
const session = useSession()
const canPublish = computed(() => can('my-moments', session))
/** 家族管理（leader/vice/elder）持 points 权限，成员侧无；用于同一 Tab 的动态落点 */
const isManager = computed(() => can('points', session))

interface Tab {
  name: string
  label: string
  /** 成员落点 */
  path: string
  /** 家族管理落点（不填则与成员相同） */
  managerPath?: string
  /** 任一权限持有者可见 */
  require: PageId[]
  d: string
}
/**
 * 底部收敛为 4 Tab：首页 / 战报 / 积分 / 我的。
 * 战报：成员进「我的战报」，管理进同一页但可切「全员战报」；
 * 积分：成员进本人积分（含兑换入口），管理进积分管理（含审批入口）。
 */
const tabs: Tab[] = [
  { name: 'Home', label: '首页', path: '/home', require: ['home'], d: 'M2 8 12 2l10 6v11a1 1 0 0 1-1 1h-6v-7H9v7H3a1 1 0 0 1-1-1Z' },
  { name: 'Records', label: '战报', path: '/records', require: ['my-records', 'records'], d: 'M4 20V10m5 10V4m5 16v-7m5 7V8' },
  { name: 'Points', label: '积分', path: '/points', managerPath: '/points-admin', require: ['my-points', 'points'], d: 'M4 4h16v16H4zM8 8h8M8 12h8M8 16h5' },
  { name: 'Profile', label: '我的', path: '/profile', require: ['profile'], d: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8Zm-8 8a8 8 0 0 1 16 0' },
]

function pathOf(tab: Tab): string {
  return isManager.value && tab.managerPath ? tab.managerPath : tab.path
}
/** 子页跳转后仍保持所属 Tab 高亮 */
const ACTIVE_NAMES: Record<string, string[]> = {
  Home: ['Home'],
  Records: ['Records', 'Abyss'],
  Points: ['Points', 'PointsAdmin', 'Approvals', 'Shop', 'Requests'],
  Profile: ['Profile'],
}
function isActive(tab: Tab): boolean {
  return (ACTIVE_NAMES[tab.name] ?? [tab.name]).includes(String(route.name ?? ''))
}
/** 按权限过滤后均分到发布按钮两侧，保持布局对称 */
const visibleTabs = computed(() => tabs.filter((tab) => tab.require.some((id) => can(id, session))))
const midIndex = computed(() => Math.ceil(visibleTabs.value.length / 2))
const leftTabs = computed(() => visibleTabs.value.slice(0, midIndex.value))
const rightTabs = computed(() => visibleTabs.value.slice(midIndex.value))
</script>

<template>
  <nav class="tab-bar" aria-label="底部导航">
    <router-link
      v-for="tab in leftTabs"
      :key="tab.name"
      :to="pathOf(tab)"
      class="tab-bar__item"
      :class="{ 'is-active': isActive(tab) }"
    >
      <span class="tab-bar__icon">
        <span class="tab-bar__indicator" aria-hidden="true" />
        <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path :d="tab.d" /></svg>
      </span>
      <span class="tab-bar__label">{{ tab.label }}</span>
    </router-link>

    <!-- 中间发布（v6 · 青碧点睛，去光晕去凸起，与导航同一水平，克制不抢焦点） -->
    <button v-if="canPublish" type="button" class="tab-bar__publish" aria-label="快捷发布动态" @click="openQuickPublish">
      <span class="tab-bar__publish-circle">
        <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14" /></svg>
      </span>
      <span class="tab-bar__publish-label">发布</span>
    </button>

    <router-link
      v-for="tab in rightTabs"
      :key="tab.name"
      :to="pathOf(tab)"
      class="tab-bar__item"
      :class="{ 'is-active': isActive(tab) }"
    >
      <span class="tab-bar__icon">
        <span class="tab-bar__indicator" aria-hidden="true" />
        <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path :d="tab.d" /></svg>
      </span>
      <span class="tab-bar__label">{{ tab.label }}</span>
    </router-link>
  </nav>
</template>

<style scoped lang="scss">
.tab-bar {
  position: fixed;
  left: 50%;
  bottom: 0;
  transform: translateX(-50%);
  z-index: 20;
  display: flex;
  width: 100%;
  // 手机满宽（修复 16 Pro Max 440px 被锁 375px 的遗留 bug）；
  // 平板与内容容器同宽居中，横向安全区由容器 padding 承担。
  max-width: 100%;
  height: calc(60px + #{$safe-bottom});
  padding-bottom: $safe-bottom;
  padding-left: $safe-left;
  padding-right: $safe-right;
  @include tablet-up {
    max-width: $container-tablet;
    height: calc(72px + #{$safe-bottom});
  }
  @include tablet-wide-up {
    max-width: $container-wide;
  }
  // 横屏低高度：压缩 TabBar 高度，给内容留空间
  @media (min-width: $bp-tablet) and (max-height: 500px) {
    height: calc(56px + #{$safe-bottom});
  }
  background: rgba($card-white, .94);
  backdrop-filter: blur(16px);
  border-top: 1px solid rgba($ink-900, .05);
  box-shadow: 0 -4px 24px rgba($ink-900, .05);

  &__item {
    @include flex-center;
    flex: 1;
    flex-direction: column;
    justify-content: center;
    gap: 3px;
    color: $text-muted;
    -webkit-tap-highlight-color: transparent;
    transition: color $dur-fast $ease-out;
    &:active .tab-bar__icon { transform: scale(.88); }
    &.is-active {
      color: $color-primary;
      .tab-bar__label { font-weight: $fw-semibold; }
      .tab-bar__indicator { opacity: 1; transform: scaleX(1); }
      svg { stroke-width: 2.1; }
    }
  }

  &__icon {
    position: relative;
    @include flex-center;
    width: 30px;
    height: 26px;
    transition: transform $dur-fast $ease-spring;
  }

  &__indicator {
    position: absolute;
    top: -7px;
    left: 50%;
    width: 20px;
    height: 3px;
    margin-left: -10px;
    border-radius: $radius-pill;
    background: $color-primary;
    opacity: 0;
    transform: scaleX(.4);
    transition: opacity $dur-base $ease-out, transform $dur-base $ease-spring;
  }

  &__label {
    font-size: $fs-xs;
    line-height: 1;
    @include tablet-up { font-size: $fs-sm; }
  }

  // —— 中间发布（v6 · 青碧点睛：与导航同高、无凸起无光晕，克制不抢焦点） ——
  &__publish {
    @include flex-center;
    flex: 1;
    flex-direction: column;
    justify-content: center;
    gap: 4px;
    color: $brand-accent;
    -webkit-tap-highlight-color: transparent;
    @include pressable(.94);
  }
  &__publish-circle {
    @include flex-center;
    width: 34px;
    height: 34px;
    border-radius: $radius-pill;
    background: $brand-accent;
    color: $text-inverse;
    box-shadow: 0 2px 8px rgba($brand-teal, .24);
  }
  &__publish-label { font-size: $fs-xs; font-weight: $fw-semibold; line-height: 1; @include tablet-up { font-size: $fs-sm; } }

  // 平板：图标/热区放大，符合触控目标 ≥ 88px 的可访问性下限
  @include tablet-up {
    &__item { gap: 5px; }
    &__icon { width: 36px; height: 32px; svg { width: 26px; height: 26px; } }
    &__indicator { width: 24px; margin-left: -12px; top: -9px; }
    &__publish-circle { width: 42px; height: 42px; svg { width: 24px; height: 24px; } }
  }
}
</style>
