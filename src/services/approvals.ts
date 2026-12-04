/**
 * 审批中心服务：加分申请 / 兑换 / 减分申诉 / 管理员调整申诉。
 * 后端权威：加分、申诉走 points 权限，兑换走 redemptions 权限；
 * 前端 can() 仅为展示层拦截，真正的越权由后端 PermissionService 兜底。
 */
import { request } from '@/api/http'
import { adaptRedemption, fmtTime } from '@/api/adapters'
import { refreshData } from './refresh'
import { can } from '@/stores/session'
import type { PageId, PointApplication, Redemption } from '@/types'

interface PageResult<T> { list: T[]; total: number }

export interface ServiceResult { ok: boolean; message: string }

/** 管理员登记扣分的申诉行（后端 /point-deductions?status=appealed） */
export interface DeductAppealRow {
  id: string
  memberId: string
  itemName: string
  points: number
  reason: string
  appealReason: string
  appealedAt: string
  status: string
  reviewNote: string
}

/** 手动减分流水的申诉行（后端 /point-ledger/appeals） */
export interface LedgerAppealRow {
  id: string
  memberId: string
  amount: number
  reason: string
  operator: string
  appealReason: string
  appealAttachments: string[]
  appealedAt: string
  status: string
  reviewNote: string
}

function str(value: unknown): string { return value === null || value === undefined ? '' : String(value) }

function denied(message: string): ServiceResult { return { ok: false, message } }

/** 待审加分申请（复用同一后端接口） */
export async function fetchPointApplications(): Promise<PointApplication[]> {
  const res = await request<PageResult<Record<string, unknown>>>('/point-applications', {
    params: { status: 'pending', page: 1, size: 100 },
  })
  return (res?.list ?? []).map((raw) => ({
    id: str(raw.id),
    memberId: str(raw.memberId),
    itemId: str(raw.itemId),
    itemName: str(raw.itemName),
    points: Number(raw.points ?? 0),
    reason: str(raw.reason),
    status: (raw.status ?? 'pending') as PointApplication['status'],
    appliedAt: fmtTime(raw.appliedAt),
    reviewNote: raw.reviewNote ? str(raw.reviewNote) : undefined,
    attachments: Array.isArray(raw.attachments) ? raw.attachments.map(str) : [],
  }))
}

/**
 * 待处理兑换申请。后端是两步状态机 pending→approved→fulfilled：
 * 只拉 pending 会导致「通过」后订单从列表消失、无法继续发放，故同时拉 approved。
 */
export async function fetchRedemptions(): Promise<Redemption[]> {
  const [pending, approved] = await Promise.all([
    request<PageResult<Record<string, unknown>>>('/redemptions', {
      params: { status: 'pending', page: 1, size: 100 },
    }).catch(() => ({ list: [], total: 0 })),
    request<PageResult<Record<string, unknown>>>('/redemptions', {
      params: { status: 'approved', page: 1, size: 100 },
    }).catch(() => ({ list: [], total: 0 })),
  ])
  return [...(pending.list ?? []), ...(approved.list ?? [])].map(adaptRedemption)
}

/** 待审减分申诉（管理员登记扣分） */
export async function fetchDeductAppeals(): Promise<DeductAppealRow[]> {
  const res = await request<PageResult<Record<string, unknown>>>('/point-deductions', {
    params: { status: 'appealed', page: 1, size: 100 },
  })
  return (res?.list ?? []).map((raw) => ({
    id: str(raw.id),
    memberId: str(raw.memberId),
    itemName: str(raw.itemName),
    points: Number(raw.points ?? 0),
    reason: str(raw.reason),
    appealReason: str(raw.appealReason),
    appealedAt: fmtTime(raw.appealedAt),
    status: str(raw.status),
    reviewNote: str(raw.reviewNote),
  }))
}

/** 待审管理员调整申诉（后端返回数组，含凭证图） */
export async function fetchLedgerAppeals(): Promise<LedgerAppealRow[]> {
  const res = await request<Record<string, unknown>[]>('/point-ledger/appeals', {
    params: { status: 'appealed' },
  })
  return (res ?? []).map((raw) => ({
    id: str(raw.id),
    memberId: str(raw.memberId),
    amount: Number(raw.amount ?? 0),
    reason: str(raw.reason),
    operator: str(raw.operatorName ?? raw.operator),
    appealReason: str(raw.appealReason),
    appealAttachments: Array.isArray(raw.appealAttachments) ? raw.appealAttachments.map(str) : [],
    appealedAt: fmtTime(raw.appealedAt),
    status: str(raw.appealStatus),
    reviewNote: str(raw.appealReviewNote),
  }))
}

/** 审核加分申请（同意并加分 / 驳回） */
export async function reviewPointApplication(
  id: string, action: 'approve' | 'reject', operator: string, reviewNote = '',
): Promise<ServiceResult> {
  if (!can('points')) return denied('当前角色无权审核加分申请')
  try {
    await request(`/point-applications/${encodeURIComponent(id)}/review`, {
      method: 'POST', data: { action, operator, reviewNote },
    })
    await refreshData()
    return { ok: true, message: action === 'approve' ? '已通过并加分' : '已驳回申请' }
  } catch (e) {
    return { ok: false, message: e instanceof Error ? e.message : '审核失败' }
  }
}

/**
 * 审核兑换申请：approve 通过（进入待发放）/ fulfill 发放 / reject 驳回（返还积分）。
 * 后端 reject 强制要求 reviewNote；积分在提交时已扣除，approve 不再改动积分。
 */
export async function reviewRedemption(
  id: string, action: 'approve' | 'reject' | 'fulfill', operator: string, reviewNote = '',
): Promise<ServiceResult> {
  if (!can('redemptions')) return denied('当前角色无权审核兑换')
  try {
    const result = await request<{ ok: boolean; message: string }>(`/redemptions/${encodeURIComponent(id)}/review`, {
      method: 'POST', data: { action, operator, reviewNote },
    })
    await refreshData()
    return { ok: result.ok, message: result.message || '审核完成' }
  } catch (e) {
    return { ok: false, message: e instanceof Error ? e.message : '审核失败' }
  }
}

/** 审核减分申诉：approve 返还积分 / reject 维持扣分 */
export async function reviewDeductAppeal(
  id: string, action: 'approve' | 'reject', operator: string, note = '',
): Promise<ServiceResult> {
  if (!can('points')) return denied('当前角色无权审核申诉')
  try {
    await request(`/point-deductions/${encodeURIComponent(id)}/review`, {
      method: 'POST', data: { action, note, operator },
    })
    await refreshData()
    return { ok: true, message: action === 'approve' ? '已通过并返还积分' : '已驳回申诉' }
  } catch (e) {
    return { ok: false, message: e instanceof Error ? e.message : '审核失败' }
  }
}

/** 审核管理员调整申诉：approve 返还积分 / reject 维持扣分 */
export async function reviewLedgerAppeal(
  id: string, action: 'approve' | 'reject', operator: string, note = '',
): Promise<ServiceResult> {
  if (!can('points')) return denied('当前角色无权审核申诉')
  try {
    await request(`/point-ledger/appeals/${encodeURIComponent(id)}/review`, {
      method: 'POST', data: { action, note, operator },
    })
    await refreshData()
    return { ok: true, message: action === 'approve' ? '已通过并返还积分' : '已驳回申诉' }
  } catch (e) {
    return { ok: false, message: e instanceof Error ? e.message : '审核失败' }
  }
}

/** 审批中心可见性：任一审核权限即可进入 */
export function canAccessApprovals(): boolean {
  const pageIds: PageId[] = ['points', 'redemptions']
  return pageIds.some((id) => can(id))
}
