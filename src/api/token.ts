/** JWT 存取：localStorage 只保存 token 与「记住密码」，不保存业务数据。 */
const TOKEN_KEY = 'family_jwt_token'

export function setToken(token: string): void {
  try { localStorage.setItem(TOKEN_KEY, token) } catch { /* 隐私模式忽略 */ }
}

export function getToken(): string {
  try { return localStorage.getItem(TOKEN_KEY) ?? '' } catch { return '' }
}

export function clearToken(): void {
  try { localStorage.removeItem(TOKEN_KEY) } catch { /* 忽略 */ }
}

export function hasToken(): boolean {
  return getToken().length > 0
}

/** JWT payload 解析（不验签，仅用于过期判断与展示，权威以 /auth/me 为准） */
export interface JwtPayload {
  sub?: string
  name?: string
  role?: string
  tenantId?: string
  exp?: number
  [key: string]: unknown
}

export function parseToken(token: string = getToken()): JwtPayload | null {
  if (!token) return null
  const parts = token.split('.')
  if (parts.length < 2) return null
  try {
    const base64 = parts[1].replace(/-/g, '+').replace(/_/g, '/')
    const json = decodeURIComponent(
      atob(base64).split('').map((c) => `%${c.charCodeAt(0).toString(16).padStart(2, '0')}`).join(''),
    )
    return JSON.parse(json) as JwtPayload
  } catch {
    return null
  }
}

export function isTokenExpired(): boolean {
  const payload = parseToken()
  if (!payload?.exp) return false
  return payload.exp * 1000 <= Date.now()
}
