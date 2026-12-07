/**
 * 业务数据加载：按角色从后端拉取本端页面所需数据，适配后写入 reactive state。
 * 角色无权访问的接口从源头不发起请求，避免 403 噪音。
 */
import { request, API_EVENT } from './http'

// 地区强制守卫命中标记：由 http 派发的 4282 事件置位，本次 loadAllData 读取后清零
let regionBlockedFlag = false
if (typeof window !== 'undefined') {
  window.addEventListener(API_EVENT.REGION_REQUIRED, () => { regionBlockedFlag = true })
}
import {
  adaptAnnouncement, adaptAbyssReport, adaptMember, adaptMoment,
  adaptRedemption, adaptRewardItem, adaptTenant, emptyReport,
} from './adapters'
import type { DemoState } from '@/stores/demo'
import type { RegionNode, Role } from '@/types'

interface PageResult<T> { list: T[]; total: number }

export interface MeOverview {
  me: unknown
  totalMembers: number
  provinceCount: number
  cityCount: number
  fillRate: number
  countByProvince: { province: string; count: number }[]
  registrationRegion: string
}

async function safe<T>(promise: Promise<T>): Promise<T | undefined> {
  try { return await promise } catch { return undefined }
}

/** 不发起请求的占位（按角色跳过无权限接口，避免 403 噪音） */
const skip = <T>(): Promise<T | undefined> => Promise.resolve(undefined)

/** 从后端重新加载本角色可见的业务数据（原地修改 state，保持引用） */
export async function loadAllData(state: DemoState, role: Role): Promise<{ ok: boolean; errors: string[] }> {
  const errors: string[] = []
  state.loading = true
  state.error = ''
  regionBlockedFlag = false

  // 家族管理（leader/vice/elder）无 my-shop / my-overview 权限：
  // 商城商品、本人兑换不展示，从源头不请求（/me/redemptions 会 403）。
  // 审批中心所需的全家族兑换/申诉数据由对应页面按需加载，不塞进全局 state。
  // 注意：/region/tree 是后端白名单公开接口（WebConfig 排除鉴权），任何角色都能取；
  // 家族管理在「我的」页同样要补录地区，必须加载，否则省/市/区联动全为空。
  const isManager = role === 'leader' || role === 'vice' || role === 'elder'
  const [tenantRaw, meOverviewRaw, reportRaw, itemsRaw, announcementsRaw, momentsRaw,
    myRedemptionsRaw, regionTreeRaw] = await Promise.all([
    safe(request<Record<string, unknown>>('/tenant')),
    safe(request<MeOverview>('/me/overview')),
    safe(request<Record<string, unknown>>('/abyss/reports/latest')),
    isManager ? skip<Record<string, unknown>[]>() : safe(request<Record<string, unknown>[]>('/reward-items')),
    safe(request<PageResult<Record<string, unknown>>>('/announcements', { params: { page: 1, size: 500 } })),
    safe(request<PageResult<Record<string, unknown>>>('/moments', { params: { page: 1, size: 500 } })),
    isManager ? skip<PageResult<Record<string, unknown>>>() : safe(request<PageResult<Record<string, unknown>>>('/me/redemptions')),
    safe(request<RegionNode[]>('/region/tree')),
  ])

  if (!tenantRaw) errors.push('tenant')
  if (!meOverviewRaw) errors.push('me/overview')
  if (!reportRaw) errors.push('abyss/report')
  if (!isManager && !itemsRaw) errors.push('reward-items')

  state.tenant = tenantRaw ? adaptTenant(tenantRaw) : state.tenant
  state.members = meOverviewRaw?.me
    ? [adaptMember(meOverviewRaw.me as Record<string, unknown>)]
    : []
  state.abyssReport = reportRaw ? adaptAbyssReport(reportRaw) : emptyReport()
  state.items = (itemsRaw ?? []).map(adaptRewardItem)
  state.announcements = (announcementsRaw?.list ?? []).map(adaptAnnouncement)
  state.moments = (momentsRaw?.list ?? []).map(adaptMoment)
  state.redemptions = (myRedemptionsRaw?.list ?? []).map(adaptRedemption)
  state.regionTree = regionTreeRaw ?? []
  state.meOverview = meOverviewRaw ?? null

  // 成员列表缺失时用战报兜底昵称解析（只展示 UID + 战报昵称，不伪造成员身份）
  if (state.members.length === 0 && state.abyssReport.rows.length > 0) {
    const uid = String(state.meOverview?.me
      ? (state.meOverview.me as Record<string, unknown>).account ?? ''
      : '')
    const row = uid ? state.abyssReport.rows.find((item) => item.uid === uid) : undefined
    if (row) {
      state.members.push({
        id: '', account: uid, name: row.name, role: 'member', job: null, level: null,
        title: '', points: 0, frozen: 0, avatar: '', status: 'active', join: '', lastActive: '',
        team: null, captain: false, province: '', city: '', district: '',
        accountStatus: 'active', lastLogin: '', challengeCount: row.challenges,
      })
    }
  }

  state.loading = false
  state.loaded = true
  // 地区未录入导致业务接口被后端拦截时，给出准确原因，而非误导性的「数据加载失败」
  const regionBlocked = regionBlockedFlag
  regionBlockedFlag = false
  state.error = regionBlocked
    ? '请先录入所在地区，即可查看完整数据'
    : errors.length ? `部分数据加载失败：${errors.join('、')}` : ''
  return { ok: errors.length === 0, errors }
}
