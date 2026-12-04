/** 路由守卫：JWT 恢复会话 → 未登录跳登录页 → 按后端角色校验页面权限 */
import type { Router } from 'vue-router'
import { hasToken } from '@/api/token'
import { can, restoreSession, useSession, ALL_ROLES } from '@/stores/session'
import type { PageId } from '@/types'

let restoring: Promise<boolean> | null = null

export function installGuard(router: Router): void {
  router.beforeEach(async (to) => {
    const session = useSession()

    if (!session.authed && hasToken()) {
      restoring ??= restoreSession().finally(() => { restoring = null })
      await restoring
    }

    if (to.path === '/login') {
      return session.authed ? { path: '/home' } : true
    }
    if (!session.authed) return { path: '/login' }

    // 纵深防御：会话角色须在移动端家族角色白名单内。
    // 正常路径已在 session.applyUser 拦截；此处防止异常构造的会话绕过登录层。
    if (!ALL_ROLES.includes(session.role)) {
      return { path: '/login' }
    }

    const pageId = to.meta.pageId as PageId | PageId[] | undefined
    // 数组表示「任一权限即可」：如本人战报既要让成员（my-records）进，
    // 也要让家族管理（records）进，但后端权限矩阵不变。
    if (pageId) {
      const ok = Array.isArray(pageId) ? pageId.some((id) => can(id, session)) : can(pageId, session)
      if (!ok) return { path: '/home' }
    }
    return true
  })
}
