/**
 * 会话与权限：登录后由后端 /auth/me 权威确定角色；ACCESS 表是页面权限事实源。
 * 移动端仅家族内部使用：只放行 leader/vice/elder/member 四类家族角色；
 * admin（账号分发/租户建档）与 dev 全部在 PC 端完成，移动端登录层直接拒绝。
 */
import { reactive } from 'vue'
import type { AppSession, BackendRole, PageId, Role } from '@/types'
import { login as apiLogin, fetchMe, logout as apiLogout, type LoginResult, type MeResult } from '@/api/auth'
import { hasToken, isTokenExpired, clearToken } from '@/api/token'
import { loadAllData } from '@/api/data'
import { openRegionGuide, resetRegionGuide } from '@/composables/regionGuide'
import { cleanText } from '@/utils/display'
import { useDemo, resetDemo } from './demo'

/** 移动端允许登录的家族角色（白名单） */
const MOBILE_ROLES: BackendRole[] = ['leader', 'vice', 'elder', 'member']
/** 非家族角色的登录提示 */
const PC_ONLY_TIP = '该账号请在 PC 端登录：移动端仅供家族管理与成员使用'

function isMobileRole(role: BackendRole): role is Role {
  return MOBILE_ROLES.includes(role)
}

/** 角色—页面权限矩阵（仅移动端真实页面，与后端 AccessControl 对家族角色的判定一致） */
export const ACCESS: Record<Role, PageId[]> = {
  // 家族管理：全员战报、积分管理、家族成员名册（只读）、本人战报、动态/个人中心；外壳页全员可进
  leader: ['abyss', 'records', 'points', 'redemptions', 'content', 'members', 'my-moments', 'my-profile', 'home', 'shop', 'requests', 'profile', 'moments', 'mobile'],
  vice: ['abyss', 'records', 'points', 'redemptions', 'content', 'members', 'my-moments', 'my-profile', 'home', 'shop', 'requests', 'profile', 'moments', 'mobile'],
  elder: ['abyss', 'records', 'points', 'redemptions', 'content', 'members', 'my-moments', 'my-profile', 'home', 'shop', 'requests', 'profile', 'moments', 'mobile'],
  // 普通成员：成员侧页面 + 外壳页
  member: ['my-overview', 'my-records', 'my-points', 'my-shop', 'my-requests', 'my-notices', 'my-moments', 'my-profile', 'my-team', 'home', 'shop', 'requests', 'profile', 'moments', 'mobile'],
}

export const ALL_ROLES: Role[] = ['leader', 'vice', 'elder', 'member']
export const ROLE_LABEL: Record<Role, string> = {
  leader: '族长',
  vice: '副族长',
  elder: '长老',
  member: '成员',
}

export const REMEMBER_KEY = 'family_remember'

/**
 * 统一权限判断（单层角色矩阵）。
 * 分发账号拦截与 pointRoles 兑换开关属 PC 端租户配置，移动端仅家族角色登录、无该数据源，故不需要。
 * 真正的越权拦截在后端 PermissionService（403 兜底），前端仅作展示层过滤。
 */
export function can(pageId: PageId, session: AppSession = useSession()): boolean {
  if (!session.authed) return false
  return ACCESS[session.role]?.includes(pageId) ?? false
}

function emptySession(): AppSession {
  return {
    authed: false, role: 'member', tenantId: '', account: '',
    name: '', memberId: null, familyName: '', identity: '', avatar: '', regionRequired: false, restoring: false,
  }
}

const session = reactive<AppSession>(emptySession())

export function useSession(): AppSession {
  return session
}

/** 头像更新后同步会话头像，供顶栏 / 动态发布器等全局展示一致 */
export function applyMyAvatar(avatar: string): void {
  session.avatar = avatar
}

/** 写入会话；非家族角色在此拒绝（登录态写入的唯一收口） */
function applyUser(user: LoginResult | MeResult): void {
  if (!isMobileRole(user.role)) {
    throw new Error(PC_ONLY_TIP)
  }
  session.authed = true
  session.account = user.account
  session.role = user.role
  session.tenantId = user.tenantId
  session.name = cleanText(user.name)
  session.memberId = user.memberId ?? null
  session.familyName = cleanText((user as LoginResult).familyName)
  session.identity = cleanText((user as LoginResult).identity)
  session.avatar = cleanText(user.avatar)
  session.regionRequired = user.regionRequired === true
}

/** 地区补录成功后清除引导标记，避免下次登录/恢复再弹 */
export function clearRegionRequired(): void {
  session.regionRequired = false
}

/** 登录：后端校验账号密码 → 校验角色白名单 → 设置会话 → 加载业务数据 */
export async function login(account: string, password: string): Promise<void> {
  const result = await apiLogin(account, password)
  try {
    applyUser(result)
  } catch (e) {
    // 角色校验失败时 apiLogin 已写入 JWT，必须清除，避免脏 token 残留导致反复跳登录
    clearToken()
    throw e
  }
  session.restoring = true
  try {
    await loadAllData(useDemo(), session.role)
  } finally {
    session.restoring = false
  }
  // 数据就绪后再弹地区补录引导，避免遮挡加载态
  openRegionGuide(session.regionRequired)
}

/** 刷新页面后用 JWT 恢复会话；非家族角色或请求失败则回到未登录态 */
export async function restoreSession(): Promise<boolean> {
  if (!hasToken() || isTokenExpired()) {
    clearToken()
    return false
  }
  session.restoring = true
  try {
    const me = await fetchMe()
    applyUser(me)
    await loadAllData(useDemo(), session.role)
    openRegionGuide(session.regionRequired)
    return true
  } catch {
    clearToken()
    Object.assign(session, emptySession())
    return false
  } finally {
    session.restoring = false
  }
}

export async function logout(): Promise<void> {
  try { await apiLogout() } catch { /* 忽略 */ }
  clearToken()
  Object.assign(session, emptySession())
  resetDemo()
  resetRegionGuide()
}

/** 移动端仅提供家族内部空间 */
export function homePathOf(_role: Role): string {
  return '/home'
}

export function saveRemember(account: string, password: string): void {
  try { localStorage.setItem(REMEMBER_KEY, JSON.stringify({ account, password })) } catch { /* 忽略 */ }
}

export function loadRemember(): { account: string; password: string } | null {
  try {
    const raw = localStorage.getItem(REMEMBER_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as { account?: string; password?: string }
    return { account: parsed.account ?? '', password: parsed.password ?? '' }
  } catch {
    return null
  }
}

export function clearRemember(): void {
  try { localStorage.removeItem(REMEMBER_KEY) } catch { /* 忽略 */ }
}
