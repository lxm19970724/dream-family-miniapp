/** 动态隐藏状态：协议约定 content 以该前缀开头即为「已隐藏」 */
export const HIDDEN_PREFIX = '[已隐藏] '

/** 是否已隐藏（兼容历史上重复叠加的多层前缀） */
export function isMomentHidden(content: string | null | undefined): boolean {
  return !!content && content.startsWith(HIDDEN_PREFIX)
}

/** 成员端展示用正文：已隐藏的动态不展示正文，返回空串 */
export function visibleMomentContent(content: string | null | undefined): string {
  return isMomentHidden(content) ? '' : (content ?? '')
}

/** 管理端展示用正文：剥掉所有历史叠加的前缀，露出原文 */
export function rawMomentContent(content: string | null | undefined): string {
  let text = content ?? ''
  while (text.startsWith(HIDDEN_PREFIX)) text = text.slice(HIDDEN_PREFIX.length)
  return text
}
