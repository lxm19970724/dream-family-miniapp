/** 内容服务：公告发布/置顶、动态发布/点赞/评论/审核（全部走后端接口） */
import { ref } from 'vue'
import { request } from '@/api/http'
import { refreshData } from './refresh'
import { can, useSession } from '@/stores/session'
import { notify } from '@/composables/toast'

export interface ServiceResult { ok: boolean; message: string }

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

export function reviewMoment(id: string, approved: boolean): Promise<ServiceResult> {
  if (!can('content', useSession())) return Promise.resolve({ ok: false, message: '当前角色无权审核动态' })
  return run(
    () => request(`/moments/${encodeURIComponent(id)}/moderate`, { method: 'POST', data: { approved } }),
    approved ? '动态已通过' : '动态已隐藏', '审核失败',
  )
}

/**
 * 点赞判重：应用账号无数据库 DDL 权限，无法持久化点赞人名单，
 * 故用 localStorage 按「memberId + 动态ID」记录当前账号已赞动态，实现一人一次、再点取消。
 */
const LIKED_KEY = 'family_moment_liked'
/** 点赞状态版本号：写操作后自增，驱动页面 computed 重算（localStorage 本身非响应式） */
export const likedVersion = ref(0)
function likedMap(): Record<string, boolean> {
  try { return JSON.parse(localStorage.getItem(LIKED_KEY) || '{}') as Record<string, boolean> }
  catch { return {} }
}
function likeKey(memberId: string, momentId: string): string { return `${memberId}:${momentId}` }
/** 当前账号是否已赞某条动态 */
export function isLiked(momentId: string, memberId: string | null): boolean {
  if (!memberId) return false
  return likedMap()[likeKey(memberId, momentId)] === true
}

/** 成员点赞/取消点赞动态（toggle）：前端判重传 liked 意图，后端只增减计数 */
export async function likeMoment(id: string): Promise<ServiceResult & { liked?: boolean }> {
  const session = useSession()
  if (!can('my-moments', session)) return { ok: false, message: '当前角色无权点赞' }
  const memberId = session.memberId
  if (!memberId) return { ok: false, message: '当前账号未绑定成员，无法点赞' }
  const liked = !isLiked(id, memberId)
  try {
    const result = await request<{ likes: number; liked: boolean }>(
      `/me/moments/${encodeURIComponent(id)}/like`, { method: 'POST', params: { liked } },
    )
    // 后端成功后才更新本地判重记录，避免失败时状态不一致
    const map = likedMap()
    if (liked) map[likeKey(memberId, id)] = true
    else delete map[likeKey(memberId, id)]
    localStorage.setItem(LIKED_KEY, JSON.stringify(map))
    likedVersion.value++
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
