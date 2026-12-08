/**
 * 地区补录弹窗：登录/会话恢复后，若后端判定需录入（regionRequired）则弹一次。
 * 弹窗内直接三级联动录入并当场保存，不跳转其它页面。
 * 不阻塞功能：可「稍后再说」关闭，本次会话不再重复弹；补录成功后由 session 清除标记。
 */
import { ref } from 'vue'

export const regionGuideVisible = ref(false)

/** 本次会话是否已手动关闭；关闭后不再弹，直到重新登录或退出登录 */
let dismissedThisSession = false

/** 登录成功后按需触发；非必录或本次已关闭则跳过 */
export function openRegionGuide(required: boolean): void {
  if (!required || dismissedThisSession) return
  regionGuideVisible.value = true
}

/** 「稍后再说」/ 关闭：本次会话不再弹 */
export function dismissRegionGuide(): void {
  regionGuideVisible.value = false
  dismissedThisSession = true
}

/** 退出登录时重置，下次登录可重新提示 */
export function resetRegionGuide(): void {
  regionGuideVisible.value = false
  dismissedThisSession = false
}
