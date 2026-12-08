/** 动态隐藏状态：协议约定 content 以该前缀开头即为「已隐藏」 */
export const HIDDEN_PREFIX = '[已隐藏] '

/** 是否已隐藏（兼容历史上重复叠加的多层前缀） */
export function isMomentHidden(content: string | null | undefined): boolean {
  return !!content && content.startsWith(HIDDEN_PREFIX)
}

