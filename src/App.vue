<script setup lang="ts">
/** H5 根容器：手机满宽 / 平板双栏居中；TabBar 由路由 meta 控制显隐；内置轻量 toast */
import { computed } from 'vue'
import { useRoute } from 'vue-router'
import TabBar from '@/components/TabBar.vue'
import QuickPublishSheet from '@/components/QuickPublishSheet.vue'
import RegionGuideSheet from '@/components/RegionGuideSheet.vue'
import { toast } from '@/composables/toast'

const route = useRoute()
const showTabBar = computed(() => route.meta.hideTab !== true)
</script>

<template>
  <div class="mini-shell">
    <router-view v-slot="{ Component, route: currentRoute }">
      <transition name="page" mode="out-in">
        <component :is="Component" :key="currentRoute.path" />
      </transition>
    </router-view>
    <TabBar v-if="showTabBar" />
    <QuickPublishSheet />
    <RegionGuideSheet />
    <transition name="toast">
      <div v-if="toast.visible" class="mini-toast" :class="`is-${toast.tone}`" role="status">
        <span class="mini-toast__icon" aria-hidden="true">{{ toast.tone === 'error' ? '!' : toast.tone === 'success' ? '✓' : 'i' }}</span>
        <span>{{ toast.text }}</span>
      </div>
    </transition>
  </div>
</template>

<style scoped lang="scss">
.mini-shell {
  position: relative;
  width: 100%;
  min-height: 100vh;
  margin: 0 auto;
  background: $bg-page;
  // 灵动岛 / Home Indicator：底部预留 TabBar 高度 + 安全区
  padding-bottom: calc(64px + #{$safe-bottom});
  // 横屏刘海：左右安全区避让
  padding-left: $safe-left;
  padding-right: $safe-right;
  @include tablet-up {
    // 平板 TabBar 高 72px，底部留白同步放大，避免末行内容被遮挡
    padding-bottom: calc(80px + #{$safe-bottom});
  }
  @media (min-width: $bp-tablet) and (max-height: 500px) {
    padding-bottom: calc(64px + #{$safe-bottom});
  }
}

// 平板（≥720px）：容器扩展为双栏宽度并居中，取消手机壳阴影；
// 手机视口（含 16 Pro Max 的 440px）完整撑满，两侧不留白。
@include tablet-up {
  .mini-shell {
    max-width: $container-tablet;
    box-shadow: 0 0 48px rgba($ink-900, .08);
  }
}
@include tablet-wide-up {
  .mini-shell { max-width: $container-wide; }
}
// 桌面预览：页面背景与容器分离，呈现「画布」感
@include desktop-up {
  .mini-shell { box-shadow: 0 0 64px rgba($ink-900, .12); }
}

// 页面切换：轻微淡入平移
.page-enter-active { transition: opacity $dur-base $ease-out, transform $dur-base $ease-out; }
.page-leave-active { transition: opacity $dur-fast $ease-out; }
.page-enter-from { opacity: 0; transform: translateY(8px); }
.page-leave-to { opacity: 0; }

.mini-toast {
  position: fixed;
  left: 50%;
  bottom: calc(84px + #{$safe-bottom});
  z-index: 80;
  display: inline-flex;
  align-items: center;
  gap: $sp-2;
  transform: translateX(-50%);
  max-width: calc(min(100vw - #{$sp-10}, #{$mini-width} - #{$sp-10}));
  @include tablet-up {
    max-width: calc(min(100vw - #{$sp-10}, #{$container-tablet} - #{$sp-10}));
  }
  padding: 10px 16px 10px 10px;
  border-radius: $radius-pill;
  background: rgba($ink-900, .92);
  backdrop-filter: blur(8px);
  color: $text-inverse;
  font-size: 12px;
  line-height: 1.4;
  text-align: center;
  box-shadow: $shadow-modal;
  white-space: nowrap;
  &__icon {
    @include flex-center;
    flex-shrink: 0;
    width: 20px;
    height: 20px;
    border-radius: 50%;
    background: rgba($text-inverse, .16);
    font-weight: 700;
    font-size: 12px;
  }
  &.is-error { background: rgba($color-danger, .95); }
  &.is-success { background: rgba($color-success, .95); }
}

.toast-enter-active { animation: toast-in $dur-base $ease-spring both; }
.toast-leave-active { transition: opacity $dur-fast $ease-out, transform $dur-fast $ease-out; }
.toast-leave-to { opacity: 0; transform: translateX(-50%) translateY(6px); }
</style>
