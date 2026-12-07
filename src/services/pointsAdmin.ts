/**
 * 家族管理端积分服务：成员选择 / 手动加减分 / 待审加分申请 / 积分流水。
 * 全部复用后端 points 与 members 权限接口，成员身份由后端 JWT 租户隔离。
 */
import { request } from '@/api/http'
import { adaptMember, fmtTime } from '@/api/adapters'
import { refreshData } from './refresh'
import type { Member, PointApplication } from '@/types'

interface PageResult<T> { list: T[]; total: number }

/** 后端自动流水可能把上传人或空值写成字符串 "none"，统一展示为「系统」 */
function displayOperator(raw: Record<string, unknown>): string {
  const value = String(raw.operatorName ?? raw.operator ?? '').trim()
  return !value || /^(none|null|undefined)$/i.test(value) ? '系统' : value
}

/** 预设加分项/减分项（后端 /point-apply-items、/point-deduct-items 返回同构） */
export interface AdjustRuleItem {
  id: string
  name: string
  description?: string
  points: number
}

export interface AdminLedgerRow {
  id: string
  memberId: string
  memberName: string
  time: string
  amount: number
  type: string
  reason: string
  operator: string
  appealStatus?: string
}

/** 成员列表（供选择加减分对象） */
export async function getManageableMembers(): Promise<Member[]> {
  const res = await request<PageResult<Record<string, unknown>>>('/members', {
    params: { page: 1, size: 300 },
  })
  return (res?.list ?? []).map(adaptMember)
}

/** 全家族积分流水（管理端） */
export async function getAdminLedger(): Promise<AdminLedgerRow[]> {
  const res = await request<PageResult<Record<string, unknown>>>('/points/ledger', {
    params: { page: 1, size: 200 },
  })
  return (res?.list ?? []).map((raw) => ({
    id: String(raw.id ?? ''),
    memberId: String(raw.memberId ?? ''),
    memberName: String(raw.memberName ?? ''),
    time: fmtTime(raw.time),
    amount: Number(raw.amount ?? 0),
    type: String(raw.type ?? ''),
    reason: String(raw.reason ?? ''),
    operator: displayOperator(raw),
    appealStatus: raw.appealStatus ? String(raw.appealStatus) : undefined,
  }))
}

/** 待审核的加分申请 */
export async function getPendingApplications(): Promise<PointApplication[]> {
  const res = await request<PageResult<Record<string, unknown>>>('/point-applications', {
    params: { status: 'pending', page: 1, size: 100 },
  })
  return (res?.list ?? []).map((raw) => ({
    id: String(raw.id ?? ''),
    memberId: String(raw.memberId ?? ''),
    itemId: String(raw.itemId ?? ''),
    itemName: String(raw.itemName ?? ''),
    points: Number(raw.points ?? 0),
    reason: String(raw.reason ?? ''),
    status: (raw.status ?? 'pending') as PointApplication['status'],
    appliedAt: fmtTime(raw.appliedAt),
    reviewNote: raw.reviewNote ? String(raw.reviewNote) : undefined,
  }))
}

/** 生效中的预设加分项 / 减分项（与 PC 端积分管理弹窗同源，需 rules 权限） */
export async function getAdjustRules(mode: 'gain' | 'loss'): Promise<AdjustRuleItem[]> {
  const url = mode === 'gain' ? '/point-apply-items' : '/point-deduct-items'
  const res = await request<AdjustRuleItem[]>(url, { params: { enabledOnly: true } })
  return (res ?? []).map((item) => ({
    id: String(item.id ?? ''),
    name: String(item.name ?? ''),
    description: item.description ? String(item.description) : undefined,
    points: Math.abs(Number(item.points ?? 0)),
  }))
}

/** 手动加减分：amount 为正加分、为负扣分（后端 points/adjust 幂等按次写流水） */
export async function adjustMemberPoints(
  memberId: string, amount: number, reason: string, operator: string,
): Promise<number> {
  const res = await request<{ count: number }>('/points/adjust', {
    method: 'POST',
    data: { memberIds: [memberId], amount, reason, operator },
  })
  await refreshData()
  return Number(res?.count ?? 0)
}

/** 审核加分申请：approve 通过并加分，reject 驳回（需填写原因） */
export async function reviewApplication(
  id: string, action: 'approve' | 'reject', operator: string, reviewNote = '',
): Promise<void> {
  await request(`/point-applications/${encodeURIComponent(id)}/review`, {
    method: 'POST',
    data: { action, operator, reviewNote },
  })
  await refreshData()
}
