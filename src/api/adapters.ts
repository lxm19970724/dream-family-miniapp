/**
 * 后端实体 → 小程序前端类型适配。
 * 后端字段命名与历史 mock 类型有差异，统一在此转换，页面继续按原字段名读取。
 */
import type {
  AbyssReport, Announcement, Member, Moment, Redemption, RewardItem, Tenant,
} from '@/types'

export function displayName(raw: unknown): string {
  if (!raw) return ''
  return String(raw)
    .replace(/\p{M}/gu, '')
    .replace(/[\u0F00-\u0FFF]/gu, '')
    .trim()
}

export function splitNameUid(raw: unknown): { name: string; uid: string } {
  if (raw === null || raw === undefined) return { name: '', uid: '' }
  const s = String(raw).trim()
  if (!s) return { name: '', uid: '' }
  const bracket = s.match(/^(.*?)[（(]\s*(\d{5,})\s*[）)]\s*$/)
  if (bracket) return { name: displayName(bracket[1]), uid: bracket[2] }
  const digits = s.match(/\d{5,}/)
  if (digits) return { name: displayName(s.replace(digits[0], '').replace(/[（()）\s、,，]/g, '')), uid: digits[0] }
  return { name: displayName(s), uid: '' }
}

export function fmtTime(value: unknown): string {
  if (!value) return ''
  return String(value).replace('T', ' ').slice(0, 16)
}

export function fmtDate(value: unknown): string {
  return value ? String(value).slice(0, 10) : ''
}

export function adaptMember(raw: Record<string, unknown>): Member {
  return {
    id: String(raw.id ?? ''),
    account: String(raw.account ?? ''),
    name: displayName(raw.nameDisplay ?? raw.name ?? ''),
    role: (raw.role ?? 'member') as Member['role'],
    job: (raw.job as string | null) ?? null,
    level: (raw.level as number | null) ?? null,
    title: String(raw.title ?? ''),
    points: Number(raw.points ?? 0),
    frozen: Number(raw.frozen ?? 0),
    avatar: String(raw.avatar ?? ''),
    status: (raw.status ?? 'active') as Member['status'],
    join: fmtDate(raw.joinDate ?? raw.join),
    lastActive: String(raw.lastActive ?? ''),
    team: (raw.team as string | null) ?? null,
    captain: Boolean(raw.captain),
    province: String(raw.province ?? ''),
    city: String(raw.city ?? ''),
    district: String(raw.district ?? ''),
    accountStatus: (raw.accountStatus ?? 'active') as Member['accountStatus'],
    lastLogin: fmtTime(raw.lastLogin),
    challengeCount: Number(raw.challengeCount ?? 0),
  }
}

export function adaptAbyssReport(raw: Record<string, unknown>): AbyssReport {
  const rows = (Array.isArray(raw.rows) ? raw.rows : []) as Record<string, unknown>[]
  return {
    title: String(raw.title ?? ''),
    file: String(raw.file ?? ''),
    week: String(raw.week ?? ''),
    date: String(raw.date ?? ''),
    uploadedAt: fmtTime(raw.uploadedAt),
    uploadedBy: String(raw.uploadedBy ?? ''),
    rows: rows.map((row) => {
      const parts = splitNameUid(row.uid)
      const uid = parts.uid || String(row.uid ?? '')
      const name = displayName(row.nameDisplay ?? row.name ?? '') || parts.name
      return {
        rank: Number(row.rank ?? 0),
        name,
        uid,
        damage: Number(row.damage ?? 0),
        challenges: Number(row.challenges ?? 0),
        qualified: row.qualified as boolean | undefined,
        unregistered: row.unregistered as boolean | undefined,
        points: row.points as number | undefined,
        absent: row.absent as boolean | undefined,
      }
    }),
  }
}

export function adaptRewardItem(raw: Record<string, unknown>): RewardItem {
  return {
    id: String(raw.id ?? ''),
    name: String(raw.name ?? ''),
    desc: String(raw.description ?? raw.desc ?? ''),
    cost: Number(raw.cost ?? 0),
    stock: Number(raw.stock ?? 0),
    limit: Number(raw.limitCount ?? raw.limit ?? 0),
    status: (raw.status ?? 'on') as RewardItem['status'],
    glyph: String(raw.glyph ?? ''),
    g1: String(raw.g1 ?? ''),
    g2: String(raw.g2 ?? ''),
  }
}

export function adaptRedemption(raw: Record<string, unknown>): Redemption {
  return {
    id: String(raw.id ?? ''),
    memberId: String(raw.memberId ?? ''),
    itemId: String(raw.itemId ?? ''),
    itemName: String(raw.itemName ?? ''),
    cost: Number(raw.cost ?? 0),
    status: (raw.status ?? 'pending') as Redemption['status'],
    applied: fmtTime(raw.applied),
    contact: String(raw.contact ?? ''),
    note: String(raw.note ?? ''),
    reviewer: String(raw.reviewer ?? ''),
    timeline: (Array.isArray(raw.timeline) ? raw.timeline : []) as Redemption['timeline'],
  }
}

export function adaptAnnouncement(raw: Record<string, unknown>): Announcement {
  return {
    id: String(raw.id ?? ''),
    kind: (raw.kind ?? '公告') as Announcement['kind'],
    title: String(raw.title ?? ''),
    content: String(raw.content ?? ''),
    image: (raw.image as string | null) ?? null,
    pinned: Boolean(raw.pinned),
    status: (raw.status ?? 'published') as Announcement['status'],
    publishedAt: fmtTime(raw.publishedAt),
    publisher: String(raw.publisher ?? ''),
    auto: raw.auto as boolean | undefined,
    tag: raw.tag as string | undefined,
  }
}

/** 动态图片 URL 归一：后端返回 /api/files/... 绝对站点路径，直传 <img> 即可；
 *  兼容误带的重复 /api 前缀与空值，避免部署到子路径时图裂。 */
function normalizeMomentImage(value: unknown): string | null {
  if (typeof value !== 'string') return null
  const url = value.trim()
  if (!url) return null
  if (/^https?:\/\//i.test(url) || url.startsWith('data:')) return url
  // 去掉可能重复的 /api 前缀，统一保留一个
  const path = url.startsWith('/') ? url : `/${url}`
  return path.startsWith('/api/') ? path : `/api${path}`
}

export function adaptMoment(raw: Record<string, unknown>): Moment {
  const images = Array.isArray(raw.images)
    ? (raw.images as unknown[]).map(normalizeMomentImage).filter((u): u is string => u !== null)
    : []
  return {
    id: String(raw.id ?? ''),
    memberId: String(raw.memberId ?? ''),
    memberName: raw.memberName ? String(raw.memberName) : undefined,
    memberAvatar: raw.memberAvatar ? String(raw.memberAvatar) : undefined,
    content: String(raw.content ?? ''),
    images,
    time: fmtTime(raw.time),
    likes: Number(raw.likes ?? 0),
    likedBy: (Array.isArray(raw.likedBy) ? raw.likedBy : []) as string[],
    likedByMe: raw.likedByMe === true,
    comments: (Array.isArray(raw.comments) ? raw.comments : []) as Moment['comments'],
  }
}

/** 后端租户 → 小程序 Tenant（只保留本端页面用到的字段） */
export function adaptTenant(raw: Record<string, unknown>): Tenant {
  return {
    id: String(raw.id ?? ''),
    name: String(raw.name ?? ''),
    short: String(raw.shortName ?? raw.short ?? ''),
    server: String(raw.server ?? ''),
    level: Number(raw.level ?? 0),
    leader: String(raw.leader ?? ''),
    cap: Number(raw.cap ?? 0),
    founded: fmtDate(raw.founded),
    motto: String(raw.motto ?? ''),
    createdAt: fmtTime(raw.createdAt),
    plan: (raw.plan ?? '标准版') as Tenant['plan'],
    seats: Number(raw.seats ?? 0),
    expireAt: fmtDate(raw.expireAt),
    status: (raw.status ?? 'active') as Tenant['status'],
    admin: { account: '', name: String(raw.leader ?? ''), status: 'active', createdAt: '', lastLogin: '', issuer: '' },
    titles: [], teams: [], members: [], abyssReport: emptyReport(),
    announcements: [], moments: [], items: [], redemptions: [], rules: [], ledger: [],
    changes: [], imports: [], audit: [],
  }
}

export function emptyReport(): AbyssReport {
  return { title: '', file: '', week: '', date: '', uploadedAt: '', uploadedBy: '', rows: [] }
}
