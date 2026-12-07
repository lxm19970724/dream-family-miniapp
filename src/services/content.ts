/** 内容服务：公告发布/置顶、动态发布/点赞/评论/审核（全部走后端接口） */
import { request } from '@/api/http'
import { adaptMoment } from '@/api/adapters'
import type { Moment } from '@/types'
import { refreshData } from './refresh'
import { can, useSession } from '@/stores/session'
import { notify } from '@/composables/toast'

export interface ServiceResult { ok: boolean; message: string }

/** 按页加载动态列表（懒加载用）；返回 null 表示本次请求失败 */
export async function fetchMomentsPage(page: number, size: number): Promise<{ list: Moment[]; total: number } | null> {
  try {
    const raw = await request<{ list: Record<string, unknown>[]; total: number }>('/moments', { params: { page, size } })
    return { list: (raw?.list ?? []).map(adaptMoment), total: Number(raw?.total ?? 0) }
  } catch {
    return null
  }
}

async function run(action: () => Promise<unknown>, okMessage: string, failMessage: string): Promise<ServiceResult> {
  try {
    await action()
    await refreshData()
    return { ok: true, message: okMessage }
  } catch (e) {
    return { ok: false, message: e instanceof Error ? e.message : failMessage }
  }
}

export function publishAnnouncement(title: string, content: string, pinned: boolean): Promise<ServiceResult> {
  if (!can('content', useSession())) return Promise.resolve({ ok: false, message: '当前角色无权发布公告' })
  return run(
    () => request('/announcements', { method: 'POST', data: { title, content, pinned, kind: '公告' } }),
    '公告已发布', '发布失败',
  )
}

export function togglePinned(id: string, pinned: boolean): Promise<ServiceResult> {
  if (!can('content', useSession())) return Promise.resolve({ ok: false, message: '当前角色无权置顶公告' })
  return run(
    () => request(`/announcements/${encodeURIComponent(id)}/pin`, { method: 'PATCH', data: { pinned } }),
    pinned ? '已置顶' : '已取消置顶', '操作失败',
  )
}

/** 动态展示开关：approved=false 隐藏，approved=true 恢复展示（点赞走独立接口） */
export function reviewMoment(id: string, approved: boolean): Promise<ServiceResult> {
  if (!can('content', useSession())) return Promise.resolve({ ok: false, message: '当前角色无权审核动态' })
  return run(
    () => request(`/moments/${encodeURIComponent(id)}/moderate`, { method: 'POST', data: { approved } }),
    approved ? '动态已恢复展示' : '动态已隐藏', '操作失败',
  )
}

/**
 * 点赞状态由后端权威判定：动态列表返回 likedByMe（当前成员是否已赞），
 * 点赞明细表 t_moment_like 以唯一键防重复，跨设备一致。前端不再依赖 localStorage。
 */
/** 成员点赞/取消点赞动态：liked 意图由页面按后端返回的 likedByMe 取反后传入 */
export async function likeMoment(id: string, liked: boolean): Promise<ServiceResult & { liked?: boolean }> {
  const session = useSession()
  if (!can('my-moments', session)) return { ok: false, message: '当前角色无权点赞' }
  if (!session.memberId) return { ok: false, message: '当前账号未绑定成员，无法点赞' }
  try {
    const result = await request<{ likes: number; liked: boolean }>(
      `/me/moments/${encodeURIComponent(id)}/like`, { method: 'POST', params: { liked } },
    )
    await refreshData()
    return { ok: true, liked: result?.liked ?? liked, message: liked ? '已点赞' : '已取消点赞' }
  } catch (e) {
    return { ok: false, message: e instanceof Error ? e.message : '操作失败' }
  }
}

/** 成员评论动态 */
export function commentMoment(id: string, text: string): Promise<ServiceResult> {
  if (!can('my-moments', useSession())) return Promise.resolve({ ok: false, message: '当前角色无权评论' })
  const trimmed = text.trim()
  if (!trimmed) return Promise.resolve({ ok: false, message: '评论内容不能为空' })
  return run(
    () => request(`/me/moments/${encodeURIComponent(id)}/comments`, { method: 'POST', data: { text: trimmed } }),
    '评论已发布', '评论失败',
  )
}

/** 成员发布动态：纯文本 / 图文 */
export function publishMoment(text: string, images: string[] = []): Promise<ServiceResult> {
  if (!can('my-moments', useSession())) return Promise.resolve({ ok: false, message: '当前角色无权发布动态' })
  const trimmed = text.trim()
  if (!trimmed && images.length === 0) return Promise.resolve({ ok: false, message: '请输入动态内容' })
  return run(
    () => request('/me/moments', { method: 'POST', data: { text: trimmed, images } }),
    '动态已发布', '发布失败',
  )
}

/** 删除自己发布的动态：后端严格按 memberId 校验归属，他人动态返回 false */
export async function deleteMyMoment(id: string): Promise<ServiceResult> {
  if (!can('my-moments', useSession())) return { ok: false, message: '当前角色无权删除动态' }
  try {
    const removed = await request<boolean>(`/me/moments/${encodeURIComponent(id)}`, { method: 'DELETE' })
    if (!removed) return { ok: false, message: '仅可删除自己发布的动态' }
    await refreshData()
    return { ok: true, message: '动态已删除' }
  } catch (e) {
    return { ok: false, message: e instanceof Error ? e.message : '删除失败' }
  }
}

/** 上传动态图片（后端落 uploads/moments，返回 /api/files/moments/...） */
export async function uploadMomentImage(file: File): Promise<string> {
  const form = new FormData()
  form.append('file', file)
  const result = await request<{ url: string }>('/me/moments/images', { method: 'POST', data: form })
  return result.url
}

/** 静默刷新（供页面手动调用） */
export async function silentRefresh(): Promise<void> {
  try { await refreshData() } catch { notify('数据刷新失败', 'error') }
}
