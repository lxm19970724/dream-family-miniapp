/**
 * 业务数据 store：所有数据来自后端接口，本地只保留 reactive 镜像。
 * 保持 useDemo() 名称与既有字段结构，页面无需感知数据来源变化。
 */
import { reactive } from 'vue'
import type {
  AbyssReport, Announcement, AuditRecord, ChangeRecord, ImportRecord,
  Member, Moment, PointLedger, Redemption, RegionNode, RewardItem, Tenant,
} from '@/types'
import type { MeOverview } from '@/api/data'
import { adaptTenant, emptyReport } from '@/api/adapters'

export interface DemoState {
  tenant: Tenant
  tenants: Tenant[]
  members: Member[]
  abyssReport: AbyssReport
  ledger: PointLedger[]
  items: RewardItem[]
  redemptions: Redemption[]
  announcements: Announcement[]
  moments: Moment[]
  changes: ChangeRecord[]
  imports: ImportRecord[]
  audit: AuditRecord[]
  settledWeeks: string[]
  /** 地区树（后端 /region/tree） */
  regionTree: RegionNode[]
  /** 概览接口原始数据 */
  meOverview: MeOverview | null
  /** 加载状态 */
  loading: boolean
  loaded: boolean
  error: string
}

function emptyState(): DemoState {
  return {
    tenant: adaptTenant({}),
    tenants: [],
    members: [],
    abyssReport: emptyReport(),
    ledger: [],
    items: [],
    redemptions: [],
    announcements: [],
    moments: [],
    changes: [],
    imports: [],
    audit: [],
    settledWeeks: [],
    regionTree: [],
    meOverview: null,
    loading: false,
    loaded: false,
    error: '',
  }
}

const state = reactive<DemoState>(emptyState())

export function useDemo(): DemoState {
  return state
}

/** 清空数据（退出登录时调用） */
export function resetDemo(): void {
  Object.assign(state, emptyState())
}

export default useDemo
