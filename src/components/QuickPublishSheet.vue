<script setup lang="ts">
/** 全局快捷发布面板：从底部滑入，任意页面可发布图文动态 */
import { watch } from 'vue'
import MomentComposer from '@/components/MomentComposer.vue'
import { quickPublishOpen, closeQuickPublish } from '@/composables/quickPublish'

function onPublished(): void { closeQuickPublish() }
watch(quickPublishOpen, (open) => {
  document.body.style.overflow = open ? 'hidden' : ''
})
</script>

<template>
  <Transition name="qp">
    <div v-if="quickPublishOpen" class="qp" role="dialog" aria-label="快捷发布动态">
      <div class="qp__mask" @click="closeQuickPublish" />
      <section class="qp__panel">
        <div class="qp__handle" aria-hidden="true" />
        <header class="qp__header">
          <h2>发布动态</h2>
          <button type="button" aria-label="关闭" @click="closeQuickPublish">×</button>
        </header>
        <p class="qp__subtitle">分享此刻，让家族看见</p>
        <MomentComposer autofocus @published="onPublished" />
      </section>
    </div>
  </Transition>
</template>

<style scoped lang="scss">
.qp { position: fixed; inset: 0; z-index: 70; @include flex-center; align-items: flex-end; }
.qp__mask { position: absolute; inset: 0; background: rgba($ink-900, .5); }
.qp__panel {
  position: relative;
  width: 100%;
  max-width: $mini-width;
  padding: $sp-3 $sp-4 calc($sp-6 + #{$safe-bottom});
  border-radius: $radius-2xl $radius-2xl 0 0;
  background: $card-white;
  box-shadow: $shadow-modal;
  @include tablet-dialog(680px);
  @include tablet-up { padding: $sp-6; max-height: min(86vh, 760px); overflow-y: auto; }
}
.qp__handle { width: 36px; height: 4px; margin: 0 auto $sp-3; border-radius: $radius-pill; background: $ink-200; @include tablet-up { display: none; } }
.qp__header { @include flex-between; h2 { @include title-font; font-size: 17px; } button { font-size: 24px; color: $text-muted; line-height: 1; } }
.qp__subtitle { margin: 2px 0 $sp-4; font-size: 11px; color: $text-muted; }
.qp-enter-active, .qp-leave-active { transition: opacity $dur-base $ease-out; .qp__panel { transition: transform $dur-base $ease-spring; } }
.qp-enter-from, .qp-leave-to { opacity: 0; .qp__panel { transform: translateY(100%); } }
</style>
