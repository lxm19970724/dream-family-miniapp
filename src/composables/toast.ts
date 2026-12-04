/** 轻量提示（小程序端无 antd，纯 reactive 单例 + 定时器） */
import { reactive } from 'vue'

interface ToastState { visible: boolean; text: string; tone: 'success' | 'error' | 'info' }
export const toast: ToastState = reactive({ visible: false, text: '', tone: 'info' })

let timer: ReturnType<typeof setTimeout> | null = null

/** 弹出提示，ms 毫秒后自动消失 */
export function notify(text: string, tone: ToastState['tone'] = 'success', ms = 2200): void {
  toast.text = text
  toast.tone = tone
  toast.visible = true
  if (timer !== null) clearTimeout(timer)
  timer = setTimeout(() => {
    toast.visible = false
    timer = null
  }, ms)
}
