/**
 * 三端共享类型定义（规范源 · 三端同步）
 * 约定：UID 一律 string；日期 YYYY-MM-DD；时间 YYYY-MM-DD HH:mm。
 */

/** ===== 基础联合类型 ===== */
export type AppMode = 'dev' | 'family'
/**
 * 移动端登录角色：仅家族管理与普通成员。
 * 账号分发 / 租户建档（admin）与平台角色（dev）只在 PC 端使用，不进移动端。
 */
export type Role = 'leader' | 'vice' | 'elder' | 'member'
/** 后端原始角色码，仅用于承接 /auth/login 与 /auth/me 的返回值；登录时须校验为 Role 才放行 */
export type BackendRole = Role | 'dev' | 'admin'
/** 家族成员角色（移动端角色即家族角色） */
export type FamilyRole = Role
export type MemberStatus = 'active' | 'left' | 'removed'
export type TenantStatus = 'active' | 'expiring' | 'expired' | 'locked'
export type LedgerType = 'rule' | 'manual' | 'redeem' | 'refund' | 'init'
export type RuleType = 'tier' | 'damage' | 'abyss' | 'manual'
export type ChangeType = 'join' | 'left' | 'removed' | 'role' | 'info' | 'redeem' | 'init'
export type SourceType = 'import-user' | 'import-abyss' | 'import-points' | 'manual' | 'system' | 'member'
export type RedeemStatus = 'pending' | 'approved' | 'fulfilled' | 'rejected'
export type ItemStatus = 'on' | 'off'

/** 字段来源标注（PRD v1.3 §0.1.2）：真实 Excel 值 vs 前端演示合成 */
export type FieldSource = 'excel' | 'synthetic'
/** 逐字段来源元数据，供 UI 展示「来源：…」与审计说明 */
export type FieldSourceMap<T> = Partial<Record<keyof T, FieldSource>>

/**
 * 移动端页面 ID（与路由 meta.pageId 一一对应）。
 * 仅保留本端真实使用的项：dev 系列、leader-appoint、admin 系列等 PC 专属页不在此端路由中；
 * 已移除移动端无任何消费方的 dashboard/members/changes/rules/rewards/subscription/settings/audit/my-map。
 */
export type PageId =
  | 'abyss' | 'records' | 'points' | 'redemptions' | 'content' | 'members'
  | 'my-overview' | 'my-records' | 'my-points' | 'my-shop'
  | 'my-requests' | 'my-notices' | 'my-moments' | 'my-team' | 'my-profile' | 'mobile'
  | 'home' | 'shop' | 'requests' | 'profile' | 'moments'

/** ===== 核心实体 ===== */
export interface Member {
  /** M001...（前端演示合成） */
  id: string
  /** Excel「UID」，字符串，防精度丢失（真实 Excel） */
  account: string
  /** Excel「昵称」，可含 emoji / 组合字符（真实 Excel） */
  name: string
  /** 前端演示合成；种子账号除外 */
  role: FamilyRole
  /** 原 Excel 缺失 → null，UI 显示「—」 */
  job: string | null
  level: number | null
  /** 家族称号（前端演示合成） */
  title: string
  /** 可用积分（前端演示合成） */
  points: number
  /** 冻结积分（前端演示合成） */
  frozen: number
  /** 成员头像：preset:N / /api/files/avatars/... / data:image/...，空=默认渐变头像 */
  avatar: string
  status: MemberStatus
  /** YYYY-MM-DD，截取自 Excel「成员加入时间」 */
  join: string
  lastActive: string
  /** T1..T10（前端演示合成） */
  team: string | null
  captain: boolean
  province: string
  city: string
  district: string
  accountStatus: 'active' | 'disabled'
  lastLogin: string
  /** 来自深渊战报「挑战次数」（真实 Excel） */
  challengeCount: number
  /** 逐字段来源标注；渲染层可据此显示「来源：前端演示合成」 */
  source?: FieldSourceMap<Member>
}

export interface AbyssReportRow {
  rank: number
  name: string
  uid: string
  damage: number
  challenges: number
  /** 由桥接计算，不来自 Excel */
  qualified?: boolean
  unregistered?: boolean
  points?: number
  /** 伤害=0 且 挑战=0 的真实未参与记录（第 93–100 名），UI 灰显保留、不得过滤 */
  absent?: boolean
}

export interface AbyssReport {
  title: string
  file: string
  week: string
  date: string
  uploadedAt: string
  uploadedBy: string
  rows: AbyssReportRow[]
}

export interface Tier { from: number; to: number; points: number }
export interface OverRule { rank: number; minChallenges: number; points: number }

export interface PointRule {
  id: string
  name: string
  desc: string
  type: RuleType
  cond: string
  formula: string
  points: number
  cap: number
  priority: number
  enabled: boolean
  tiers?: Tier[]
  over?: OverRule
  threshold?: number
}

export interface PointLedger {
  id: string
  memberId: string
  time: string
  amount: number
  type: LedgerType
  reason: string
  operator: string
}

export interface RewardItem {
  id: string
  name: string
  desc: string
  cost: number
  stock: number
  limit: number
  status: ItemStatus
  glyph: string
  g1: string
  g2: string
}

export interface TimelineEntry { t: string; text: string; who: string }

export interface Redemption {
  id: string
  memberId: string
  itemId: string
  itemName: string
  cost: number
  status: RedeemStatus
  applied: string
  contact: string
  note: string
  reviewer: string
  timeline: TimelineEntry[]
}

export interface Announcement {
  id: string
  kind: '公告' | '通知'
  title: string
  content: string
  image: string | null
  pinned: boolean
  status: 'published' | 'draft'
  publishedAt: string
  publisher: string
  auto?: boolean
  tag?: string
}

export interface Comment {
  /** 评论人 memberId（历史数据可能为空） */
  memberId?: string
  name: string
  text: string
  /** 评论时间 yyyy-MM-dd HH:mm */
  time?: string
}

export interface Moment {
  id: string
  memberId: string
  /** 作者昵称 / 头像：后端从成员表填充，避免只拿到 memberId */
  memberName?: string
  memberAvatar?: string
  content: string
  images: string[]
  time: string
  likes: number
  /** 点赞人昵称列表：后端从点赞明细表填充 */
  likedBy: string[]
  /** 当前登录成员是否已赞：后端权威判定 */
  likedByMe?: boolean
  comments: Comment[]
}

export interface ChangeRecord {
  id: string
  date: string
  time: string
  memberId: string | null
  name: string
  type: ChangeType
  desc: string
  source: SourceType
  operator: string
}

export interface ImportRecord {
  id: string
  type: 'user' | 'abyss' | 'points'
  file: string
  rows: number
  ok: number
  warn: number
  err: number
  time: string
  status: 'success' | 'partial' | 'failed'
}

export interface AuditRecord {
  id: string
  time: string
  who: string
  role: string
  action: string
  target: string
  ip: string
}

export interface Team { id: string; name: string; note: string }
export interface Title { id: string; name: string; color: string; desc: string }
export interface AdminAccount {
  account: string
  name: string
  status: 'active' | 'disabled'
  createdAt: string
  lastLogin: string
  issuer: string
}

export interface Tenant {
  id: string
  name: string
  short: string
  server: string
  level: number
  leader: string
  cap: number
  founded: string
  motto: string
  createdAt: string
  plan: '旗舰版' | '标准版' | '基础版'
  seats: number
  expireAt: string
  status: TenantStatus
  admin: AdminAccount
  titles: Title[]
  teams: Team[]
  members: Member[]
  abyssReport: AbyssReport
  announcements: Announcement[]
  moments: Moment[]
  items: RewardItem[]
  redemptions: Redemption[]
  rules: PointRule[]
  ledger: PointLedger[]
  changes: ChangeRecord[]
  imports: ImportRecord[]
  audit: AuditRecord[]
}

/** 后端 RegionService.RegionNode：仅 name + children，级联按 name 匹配（code 由后端按名称解析） */
export interface RegionNode { name: string; children?: RegionNode[] }

/** ===== 成员端扩展实体（对齐 family-manage 后端契约） ===== */
export interface PointApplyItem { id: string; name: string; points: number; desc?: string; enabled?: boolean }
export interface PointApplication {
  id: string
  memberId: string
  itemId: string
  itemName: string
  points: number
  reason: string
  attachments?: string[]
  status: 'pending' | 'approved' | 'rejected'
  appliedAt: string
  reviewNote?: string
}
export type DeductStatus = 'active' | 'appealed' | 'revoked' | 'rejected'
export interface PointDeduction {
  id: string
  itemName: string
  points: number
  reason: string
  operator: string
  status: DeductStatus
  deductedAt: string
  appealedAt?: string
  appealReason?: string
  reviewNote?: string
}
export interface TeamView {
  id: string
  name: string
  note: string
  count: number
  captain: { id: string; name: string; account: string } | null
  members: { id: string; name: string; account: string; captain: boolean; challengeCount: number }[]
}
export interface RegionCount { name: string; count: number; code?: string }

/** 后端 /geo/stats 原始聚合：只有 adcode + 人数，无成员身份 */
export interface GeoStat { adcode: string; count: number }

/** 行政区 GeoJSON（后端 /geo/map/{adcode} 返回） */
export interface GeoFeatureCollection {
  type: 'FeatureCollection'
  features: {
    type: 'Feature'
    geometry: { type: string; coordinates: unknown }
    properties: {
      name: string
      adcode: number
      center?: number[]
      centroid?: number[]
      level?: string
      [key: string]: unknown
    }
  }[]
}

/** 积分流水统一展示行（合并 ledger / deduction / application） */
export interface PointFlowRow {
  id: string
  time: string
  amount: number
  reason: string
  operator: string
  kind: 'gain' | 'loss'
  tag: string
  appealStatus?: string
}

/** ===== 会话 / 菜单 / 响应 ===== */
export interface AppSession {
  authed: boolean
  role: Role
  tenantId: string
  account: string
  /** 后端返回的用户信息 */
  name: string
  memberId: string | null
  familyName: string
  identity: string
  avatar: string
  /** 会话恢复中 */
  restoring: boolean
}

export interface MenuItem { id: PageId; name: string; icon: string; badge?: 'pending' | 'myPending' | 'content' }
export interface MenuGroup { label: string; items: MenuItem[] }

/** Mock 服务层统一响应，便于未来替换真实 API */
export interface MockResult<T> { code: 0 | 1; data: T; message: string }

/** ===== 关键操作入参 / 出参 ===== */
export interface SettleInput { week: string; operator: string; createMissing: boolean }
export interface SettleIssue {
  kind: 'unregistered' | 'over-cap' | 'zero-damage' | 'duplicate'
  uid?: string
  message: string
}
export interface SettleDetail extends AbyssReportRow { memberId: string | null; ruleHit: string }
export interface SettleResult {
  ok: boolean
  issues: SettleIssue[]
  details: SettleDetail[]
  granted: { memberId: string; points: number }[]
  ledger: PointLedger[]
}
export interface RedeemInput { memberId: string; itemId: string; note: string }
