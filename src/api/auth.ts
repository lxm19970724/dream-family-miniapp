/** 认证接口：登录 / 当前用户 / 退出 */
import { request } from './http'
import { setToken, clearToken } from './token'
import type { BackendRole } from '@/types'

export interface LoginResult {
  token: string
  account: string
  name: string
  familyName?: string | null
  /** 后端原始角色码；admin/dev 由 session 层拦截，不进移动端 */
  role: BackendRole
  identity?: string | null
  tenantId: string
  memberId: string | null
  avatar?: string | null
  homePath: string
  plan?: string
  expireAt?: string
  regionRequired?: boolean
}

export interface MeResult {
  account: string
  name: string
  familyName?: string | null
  /** 后端原始角色码；admin/dev 由 session 层拦截，不进移动端 */
  role: BackendRole
  identity?: string | null
  tenantId: string
  memberId: string | null
  status?: string
  avatar?: string | null
  regionRequired?: boolean
}

/** 登录：成功后写入 JWT */
export async function login(account: string, password: string): Promise<LoginResult> {
  const result = await request<LoginResult>('/auth/login', {
    method: 'POST',
    data: { account, password },
  })
  setToken(result.token)
  return result
}

/** 恢复会话：后端权威角色与租户 */
export function fetchMe(): Promise<MeResult> {
  return request<MeResult>('/auth/me')
}

export async function logout(): Promise<void> {
  try {
    await request('/auth/logout', { method: 'POST' })
  } catch {
    // 退出无需强依赖后端
  } finally {
    clearToken()
  }
}
