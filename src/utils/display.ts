/**
 * 后端历史数据里的占位字面量 → 展示口径。
 * 典型来源：Excel 导入的「none」、数据库 appeal_status 默认值 'none'、空字符串。
 * 统一在此归一，避免字面量 none/null/undefined 出现在 UI 上。
 */

/** 需要按「无值」处理的字面量（大小写不敏感） */
const EMPTY_TOKENS = new Set(['', 'none', 'null', 'undefined'])

/** 原样保留文本；命中占位字面量时返回空串 */
export function cleanText(value: unknown): string {
  if (value === null || value === undefined) return ''
  const text = String(value).trim()
  return EMPTY_TOKENS.has(text.toLowerCase()) ? '' : text
}

/** 可选文本：空占位转成 undefined，便于调用方用 v-if / ?? 控制渲染 */
export function optionalText(value: unknown): string | undefined {
  return cleanText(value) || undefined
}

/** 操作人：空占位统一展示为「系统」 */
export function operatorText(value: unknown, fallback = '系统'): string {
  return cleanText(value) || fallback
}

