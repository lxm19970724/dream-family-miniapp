<script setup lang="ts">
/** 空态占位（v2）：柔和渐变图标底盘 + 层级文案 */
interface Props { title?: string; description?: string; glyph?: string }
withDefaults(defineProps<Props>(), { title: '暂无数据', description: '', glyph: '◇' })
</script>

<template>
  <div class="empty-state">
    <div class="empty-state__glyph" aria-hidden="true">
      <span>{{ glyph }}</span>
    </div>
    <p class="empty-state__title">{{ title }}</p>
    <p v-if="description" class="empty-state__desc">{{ description }}</p>
    <slot />
  </div>
</template>

<style scoped lang="scss">
.empty-state {
  @include flex-center;
  flex-direction: column;
  gap: $sp-2;
  padding: $sp-10 $sp-4;
  text-align: center;

  &__glyph {
    @include flex-center;
    width: 68px;
    height: 68px;
    margin-bottom: $sp-1;
    border-radius: $radius-xl;
    background: linear-gradient(135deg, rgba($brand-purple, .08), rgba($color-info, .06));
    color: $brand-purple-300;
    span { font-size: 32px; line-height: 1; }
  }
  &__title { color: $text-primary; font-size: 14px; font-weight: 500; }
  &__desc { color: $text-muted; font-size: 12px; }
}
</style>
