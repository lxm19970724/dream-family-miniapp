/**
 * 成员端扩展服务：积分流水 / 申请加分 / 扣分申诉 / 战报历史 / 队伍 / 地域分布 / 公告
 * 契约与 family-manage 后端一致，移动端 request 自动加 /api 前缀并注入 JWT。
 */
import { request } from '@/api/http'
import { fmtTime } from '@/api/adapters'
import type {
  PointDeduction, PointFlowRow, PointApplyItem, PointApplication,
  AbyssReport, TeamView, Announcement, GeoStat, GeoFeatureCollection,
} from '@/types'

interface PageResult<T> { list: T[]; total: number }
export interface ServiceResult { ok: boolean; message: string; data?: unknown }

/** 统一跑请求并包装结果（不在此处强刷全量，页面按需 silentRefresh） */
async function call<T>(promise: Promise<T>, okMessage = '操作成功'): Promise<ServiceResult & { data?: T }> {
  try {
    const data = await promise
    return { ok: true, message: okMessage, data }
  } catch (e) {
    return { ok: false, message: e instanceof Error ? e.message : '操作失败' }
  }
}

/** ===== 积分流水 ===== */
export function getMyLedger(keyword = ''): Promise<PointFlowRow[]> {
  return request<PageResult<Record<string, unknown>>>('/me/point-ledger', {
    params: { keyword, page: 1, size: 500 },
  }).then((res) => (res?.list ?? []).map(adaptLedgerRow))
}

/** 后端自动流水可能把上传人或空值写成字符串 "none"，统一展示为「系统」 */
function displayOperator(raw: Record<string, unknown>): string {
  const value = String(raw.operatorName ?? raw.operator ?? '').trim()
  return !value || /^(none|null|undefined)$/i.test(value) ? '系统' : value
}

function adaptLedgerRow(raw: Record<string, unknown>): PointFlowRow {
  const amount = Number(raw.amount ?? 0)
  const rawType = String(raw.type ?? '')
  const appealStatus = raw.appealStatus ? String(raw.appealStatus) : undefined
  const TYPE_TAG: Record<string, string> = {
    rule: '战报结算', auto: '深渊加分', redeem: '兑换扣减', refund: '积分退回',
    init: '初始积分', apply: '申请加分', deduct: '减分扣分', appeal: '申诉返还', manual: '管理员调整',
  }
  return {
    id: String(raw.id ?? ''),
    time: String(raw.time ?? ''),
    amount,
    reason: String(raw.reason ?? '—'),
    operator: displayOperator(raw),
    kind: amount >= 0 ? 'gain' : 'loss',
    tag: TYPE_TAG[rawType] ?? rawType ?? '积分变动',
    appealStatus,
  }
}

/** 我的减分项记录（用于扣分申诉入口） */
export function getMyDeductions(): Promise<PointDeduction[]> {
  return request<PageResult<PointDeduction>>('/me/point-deductions', {
    params: { page: 1, size: 200 },
  }).then((res) => res?.list ?? [])
}

/** 可申请的加分项 */
export function getMyApplyItems(): Promise<PointApplyItem[]> {
  return request<PointApplyItem[]>('/me/point-apply-items')
}

/** 提交加分申请 */
export function submitApply(itemId: string, reason: string, attachments: string[] = []): Promise<ServiceResult> {
  return call(request('/me/point-applications', {
    method: 'POST', data: { itemId, reason, attachments },
  }), '申请已提交')
}

/** 我的加分申请状态回看（含审核说明与凭证图） */
export function getMyApplications(): Promise<PointApplication[]> {
  return request<PageResult<Record<string, unknown>>>('/me/point-applications', {
    params: { page: 1, size: 100 },
  }).then((res) => (res?.list ?? []).map((raw) => ({
    id: String(raw.id ?? ''),
    memberId: String(raw.memberId ?? ''),
    itemId: String(raw.itemId ?? ''),
    itemName: String(raw.itemName ?? ''),
    points: Number(raw.points ?? 0),
    reason: String(raw.reason ?? ''),
    status: (raw.status ?? 'pending') as PointApplication['status'],
    appliedAt: fmtTime(raw.appliedAt),
    reviewNote: raw.reviewNote ? String(raw.reviewNote) : undefined,
    attachments: Array.isArray(raw.attachments) ? raw.attachments.map(String) : [],
  })))
}

/** 上传申请凭证图片 */
export async function uploadApplyImage(file: File): Promise<string> {
  const form = new FormData()
  form.append('file', file)
  const result = await request<{ url: string }>('/me/point-applications/images', {
    method: 'POST', data: form,
  })
  return result.url
}

/** 对减分项记录申诉 */
export function appealDeduction(id: string, reason: string): Promise<ServiceResult> {
  return call(request(`/me/point-deductions/${encodeURIComponent(id)}/appeal`, {
    method: 'POST', data: { reason },
  }), '申诉已提交')
}

/** 对管理员手动减分（积分流水）申诉 */
export function appealLedger(id: string, reason: string, attachments: string[] = []): Promise<ServiceResult> {
  return call(request(`/me/point-ledger/${encodeURIComponent(id)}/appeal`, {
    method: 'POST', data: { reason, attachments },
  }), '申诉已提交')
}

/** ===== 战报历史 ===== */
export function getMyAbyssReports(): Promise<AbyssReport[]> {
  return request<AbyssReport[]>('/me/abyss-reports')
}

/** 家族管理视角：全员深渊战报（需 records 权限，后端按 UID 隔离租户） */
export function getAllAbyssReports(): Promise<AbyssReport[]> {
  return request<AbyssReport[]>('/abyss/reports')
}

/** ===== 我的队伍 ===== */
export function getMyTeam(): Promise<TeamView | null> {
  return request<TeamView | null>('/abyss/my-team')
}

/** 家族管理视角：全家族深渊队伍列表（需 abyss 权限，后端 require('abyss')） */
export function getAllTeams(): Promise<TeamView[]> {
  return request<TeamView[]>('/abyss/teams')
}

/** ===== 深渊队伍管理（家族管理专属，后端全部 require('abyss')） ===== */
interface BizResult { ok: boolean; message: string }

/** 新增队伍：返回新队伍 id，便于紧接着分配成员 */
export function createTeam(name: string, note: string): Promise<{ id: string }> {
  return request<{ id: string }>('/abyss/teams', { method: 'POST', data: { name, note } })
}

/** 改名 / 改备注 */
export function updateTeam(id: string, name: string, note: string): Promise<{ id: string }> {
  return request<{ id: string }>(`/abyss/teams/${encodeURIComponent(id)}`, {
    method: 'PATCH', data: { name, note },
  })
}

/** 删除队伍：后端同步清空该队成员的队伍归属与队长标记（成员档案保留） */
export function deleteTeam(id: string): Promise<BizResult> {
  return request<BizResult>(`/abyss/teams/${encodeURIComponent(id)}`, { method: 'DELETE' })
}

/** 批量分配成员：成员按 id 传入，重叠队员自动从原队伍移除；每队上限 10 人 */
export function assignTeamMembers(id: string, memberIds: string[]): Promise<BizResult> {
  return request<BizResult>(`/abyss/teams/${encodeURIComponent(id)}/members`, {
    method: 'POST', data: { memberIds },
  })
}

/** 清空队伍成员：保留队伍，仅移除全部成员的队伍归属与队长标记（需 abyss 权限） */
export function clearTeamMembers(id: string): Promise<BizResult> {
  return request<BizResult>(`/abyss/teams/${encodeURIComponent(id)}/members`, { method: 'DELETE' })
}

/** 设置队长：真实变动时后端自动发布「仅本队可见」公告，标题/内容由前端预填可改 */
export function setTeamCaptain(id: string, memberId: string, noticeTitle: string, noticeContent: string): Promise<BizResult> {
  return request<BizResult>(`/abyss/teams/${encodeURIComponent(id)}/captain`, {
    method: 'POST', data: { memberId, noticeTitle, noticeContent },
  })
}

/** 队长变动公告默认文案（与 PC 端一致，家族管理可在弹窗中修改） */
export function defaultCaptainNotice(teamName: string, newCaptainName: string): string {
  return `${teamName}队长本周暂时调整为“${newCaptainName}”，由“${newCaptainName}”建深渊队伍，望周知。`
}

/** ===== 地域分布（聚合，仅人数，不暴露成员姓名） ===== */
// 后端返回 { adcode, count }，组件按 adcode 关联行政区 GeoJSON 着色
export function getGeoStats(level = 1, parent = ''): Promise<GeoStat[]> {
  return request<GeoStat[]>('/geo/stats', {
    params: { level, ...(parent ? { parent } : {}) },
  })
}

/** 行政区 GeoJSON 切片：adcode=100000 为全国省级，省码为其下市级，以此类推 */
export function getGeoGeometry(adcode: string): Promise<GeoFeatureCollection | null> {
  return request<GeoFeatureCollection | null>(`/geo/map/${encodeURIComponent(adcode)}`)
}

/** ===== 公告（成员只读已发布） ===== */
export function getAnnouncements(): Promise<Announcement[]> {
  return request<PageResult<Record<string, unknown>>>('/announcements', {
    params: { status: 'published', page: 1, size: 500 },
  }).then((res) => (res?.list ?? []).map((raw) => {
    const publishedAt = String(raw.publishedAt ?? '')
    return {
      id: String(raw.id ?? ''),
      kind: raw.kind === '通知' ? '通知' : '公告',
      title: String(raw.title ?? ''),
      content: String(raw.content ?? ''),
      image: raw.image ? String(raw.image) : null,
      pinned: Boolean(raw.pinned),
      status: 'published' as const,
      publishedAt,
      publisher: String(raw.publisher ?? ''),
      auto: Boolean(raw.auto),
      tag: raw.tag ? String(raw.tag) : undefined,
    }
  }))
}
