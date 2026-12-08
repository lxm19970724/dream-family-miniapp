/** 兑换服务：提交申请（后端权威处理积分冻结与扣减） */
import type { RedeemInput } from '@/types'
import { request } from '@/api/http'
import { refreshData } from './refresh'

export interface ServiceResult { ok: boolean; message: string }
interface BizResult { ok: boolean; message: string }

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
