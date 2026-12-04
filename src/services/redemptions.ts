/** 兑换服务：提交申请 / 审核（后端权威处理积分冻结与扣减） */
import type { RedeemInput } from '@/types'
import { request } from '@/api/http'
import { refreshData } from './refresh'
import { can, useSession } from '@/stores/session'

export interface ServiceResult { ok: boolean; message: string }
interface BizResult { ok: boolean; message: string }

/** 管理端审核：后端按 action 处理冻结/发放/驳回 */
export async function reviewRedemption(id: string, action: 'approve' | 'reject' | 'fulfill', operator: string): Promise<ServiceResult> {
  if (!can('redemptions', useSession())) return { ok: false, message: '当前角色无权审核兑换' }
  try {
    const result = await request<BizResult>(`/redemptions/${encodeURIComponent(id)}/review`, {
      method: 'POST',
      data: { action, operator },
    })
    await refreshData()
    return { ok: result.ok, message: result.message || '审核完成' }
  } catch (e) {
    return { ok: false, message: e instanceof Error ? e.message : '审核失败' }
  }
}

/** 成员提交兑换申请：memberId 由后端从登录态取 */
export async function submitRedemption(input: RedeemInput): Promise<ServiceResult> {
  try {
    const result = await request<BizResult>('/redeem', {
      method: 'POST',
      data: { itemId: input.itemId, note: input.note },
    })
    await refreshData()
    return { ok: result.ok, message: result.message || '兑换申请已提交' }
  } catch (e) {
    return { ok: false, message: e instanceof Error ? e.message : '提交失败' }
  }
}
