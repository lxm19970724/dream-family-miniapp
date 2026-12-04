/** 全局快捷发布面板状态（单一事实源） */
import { ref } from 'vue'

export const quickPublishOpen = ref(false)
export function openQuickPublish(): void { quickPublishOpen.value = true }
export function closeQuickPublish(): void { quickPublishOpen.value = false }
