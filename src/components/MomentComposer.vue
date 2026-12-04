<script setup lang="ts">
/** 动态发布器（图文）：文本 + 最多 9 张图片，页面与全局快捷发布共用 */
import { computed, ref } from 'vue'
import AvatarBubble from '@/components/AvatarBubble.vue'
import { useSession } from '@/stores/session'
import { can } from '@/stores/session'
import { publishMoment, uploadMomentImage, silentRefresh } from '@/services/content'
import { notify } from '@/composables/toast'

interface Props { autofocus?: boolean; compact?: boolean }
withDefaults(defineProps<Props>(), { autofocus: false, compact: false })
const emit = defineEmits<{ published: [] }>()

const session = useSession()
const canPublish = computed(() => can('my-moments', session))
const draft = ref('')
const images = ref<string[]>([])
const uploading = ref(false)
const publishing = ref(false)
const MAX_IMAGES = 9
const MAX_SIZE = 5 * 1024 * 1024

async function onPick(event: Event): Promise<void> {
  const input = event.target as HTMLInputElement
  const files = Array.from(input.files ?? [])
  input.value = ''
  if (!files.length) return
  const room = MAX_IMAGES - images.value.length
  if (room <= 0) { notify('最多添加 9 张图片', 'error'); return }
  const picked = files.slice(0, room)
  if (files.length > room) notify(`最多 9 张，已保留前 ${room} 张`, 'error')

  uploading.value = true
  for (const file of picked) {
    if (!['image/jpeg', 'image/png', 'image/gif', 'image/webp'].includes(file.type)) {
      notify('仅支持 jpg/png/gif/webp', 'error')
      continue
    }
    if (file.size > MAX_SIZE) { notify('单张图片不超过 5MB', 'error'); continue }
    try {
      const url = await uploadMomentImage(file)
      images.value.push(url)
    } catch {
      notify('图片上传失败，请重试', 'error')
    }
  }
  uploading.value = false
}
function removeImage(index: number): void { images.value.splice(index, 1) }

async function publish(): Promise<void> {
  if (uploading.value) return notify('图片还在上传中，请稍候', 'error')
  if (!draft.value.trim() && images.value.length === 0) return notify('写点什么或添加图片再发布', 'error')
  publishing.value = true
  try {
    const result = await publishMoment(draft.value, [...images.value])
    notify(result.message, result.ok ? 'success' : 'error')
    if (result.ok) {
      draft.value = ''
      images.value = []
      await silentRefresh()
      emit('published')
    }
  } finally {
    publishing.value = false
  }
}
</script>

<template>
  <section class="composer" :class="{ 'is-compact': compact }" v-if="canPublish">
    <AvatarBubble :name="session.name || '成员'" :avatar="session.avatar" :size="compact ? 34 : 38" />
    <div class="composer__body">
      <textarea
        v-model="draft"
        :rows="compact ? 2 : 3"
        placeholder="这一刻的想法…"
        :disabled="publishing"
        :autofocus="autofocus"
      />
      <div v-if="images.length" class="composer__thumbs">
        <div v-for="(url, i) in images" :key="i" class="composer__thumb">
          <img :src="url" :alt="`图片 ${i + 1}`" />
          <button type="button" aria-label="移除" @click="removeImage(i)">×</button>
        </div>
      </div>
      <div class="composer__foot">
        <label class="composer__add" :class="{ 'is-disabled': uploading || images.length >= MAX_IMAGES }">
          <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="8.5" cy="8.5" r="1.5"/><path d="m21 15-5-5L5 21"/></svg>
          <span>{{ uploading ? '上传中…' : `图片 ${images.length}/${MAX_IMAGES}` }}</span>
          <input type="file" multiple accept="image/jpeg,image/png,image/gif,image/webp" :disabled="uploading || images.length >= MAX_IMAGES" @change="onPick" />
        </label>
        <button type="button" class="composer__submit" :disabled="publishing || uploading" @click="publish">{{ publishing ? '发布中…' : '发布' }}</button>
      </div>
    </div>
  </section>
</template>

<style scoped lang="scss">
.composer {
  @include flex-center;
  align-items: flex-start;
  gap: $sp-3;
  padding: $sp-3;
  &.is-compact { padding: 0; background: transparent; box-shadow: none; }
  &__body { flex: 1; min-width: 0; }
  textarea { width: 100%; padding: $sp-2 $sp-3; border: 1px solid $border-color; border-radius: $radius-md; font-size: 12px; line-height: 1.6; background: $ink-50; resize: vertical; &:focus { border-color: $brand-purple; background: $card-white; } }
  &__thumbs { @include flex-center; flex-wrap: wrap; gap: $sp-2; margin-top: $sp-2; }
  &__thumb { position: relative; width: 60px; height: 60px; border-radius: $radius-sm; overflow: hidden; img { width: 100%; height: 100%; object-fit: cover; } button { position: absolute; top: 0; right: 0; width: 18px; height: 18px; border-radius: 0 0 0 8px; background: rgba($ink-900, .6); color: #fff; font-size: 12px; line-height: 1; } }
  &__foot { @include flex-between; margin-top: $sp-2; }
  &__add { @include flex-center; gap: 5px; padding: 6px 10px; border-radius: $radius-pill; background: $ink-50; color: $text-secondary; font-size: 12px; cursor: pointer; @include pressable; &.is-disabled { opacity: .5; } input { display: none; } }
  &__submit { padding: 7px 18px; border-radius: $radius-pill; background: $grad-brand; color: $text-inverse; font-size: 11px; font-weight: 600; box-shadow: $shadow-glow-purple; @include pressable; &:disabled { background: $ink-200; color: $text-muted; box-shadow: none; } }
}
</style>
