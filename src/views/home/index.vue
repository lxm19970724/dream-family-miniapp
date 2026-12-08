<script setup lang="ts">
/** 小程序首页（v2·品牌精致升级）：品牌头部 + 氛围 Hero + 公告 + 快捷入口 + 动态首屏 */
import { computed, nextTick, onMounted, onUnmounted, reactive, ref } from 'vue'
import MiniHeader from '@/components/MiniHeader.vue'
import KpiCard from '@/components/KpiCard.vue'
import AvatarBubble from '@/components/AvatarBubble.vue'
import AnnouncementSheet from '@/components/AnnouncementSheet.vue'
import EntryIcon, { type EntryIconName } from '@/components/EntryIcon.vue'
import ImageViewer from '@/components/ImageViewer.vue'
import { likeMoment, commentMoment, silentRefresh } from '@/services/content'
import { notify } from '@/composables/toast'
import { useDemo } from '@/stores/demo'
import { can, useSession } from '@/stores/session'
import { getMyTeam, getAllTeams } from '@/services/member'
import type { Moment, PageId, TeamView } from '@/types'
import { isMomentHidden } from '@/utils/momentHidden'

const demo = useDemo()
const session = useSession()
const sheetOpen = ref(false)
const carouselIndex = ref(0)

const me = computed(() => demo.members.find((item) => item.account === session.account) ?? null)
/** 当前登录人昵称：后端 /auth/me 权威，回退本地成员表（数据未就绪时也有值） */
const myNickname = computed(() => session.name || me.value?.name || '家族成员')
const myRank = computed(() => demo.abyssReport.rows.find((row) => row.uid === session.account)?.rank ?? '—')
const published = computed(() => demo.announcements.filter((item) => item.status === 'published'))
const carousel = computed(() => published.value.filter((item) => item.pinned).concat(published.value.filter((item) => !item.pinned)).slice(0, 5))
const currentNotice = computed(() => carousel.value[carouselIndex.value % Math.max(1, carousel.value.length)])
/** 首页动态预览：按发布时间倒序（time 即后端发布时间，定长字符串可直接 localeCompare） */
const PAGE_STEP = 5
const PULL_THRESHOLD = 64
const byTimeDesc = (a: Moment, b: Moment): number => b.time.localeCompare(a.time)
// 管理端隐藏的动态不进入成员端列表
const sortedMoments = computed(() => demo.moments.filter((m) => !isMomentHidden(m.content)).sort(byTimeDesc))
const visibleCount = ref(PAGE_STEP)
const recentMoments = computed(() => sortedMoments.value.slice(0, visibleCount.value))
const hasMoreMoments = computed(() => visibleCount.value < sortedMoments.value.length)

// 触底加载更多
const momentsScrollRef = ref<HTMLElement | null>(null)
const momentsSentinel = ref<HTMLElement | null>(null)
let loadObserver: IntersectionObserver | null = null
function loadMoreMoments(): void {
  if (!hasMoreMoments.value) return
  visibleCount.value += PAGE_STEP
}

// 触顶下拉刷新
const pullY = ref(0)
const refreshing = ref(false)
let touchStartY = 0
let pulling = false
function onTouchStart(e: TouchEvent): void {
  const el = momentsScrollRef.value
  if (!el || el.scrollTop > 0 || refreshing.value) return
  touchStartY = e.touches[0]?.clientY ?? 0
  pulling = true
}
function onTouchMove(e: TouchEvent): void {
  if (!pulling) return
  const delta = (e.touches[0]?.clientY ?? 0) - touchStartY
  if (delta <= 0) { pullY.value = 0; return }
  if (e.cancelable) e.preventDefault()
  pullY.value = Math.min(delta * 0.45, 96)
}
function onTouchEnd(): void {
  if (!pulling) return
  pulling = false
  if (pullY.value >= PULL_THRESHOLD) void doRefresh()
  else pullY.value = 0
}
async function doRefresh(): Promise<void> {
  if (refreshing.value) return
  refreshing.value = true
  try {
    await silentRefresh()
    visibleCount.value = PAGE_STEP
  } finally {
    refreshing.value = false
    pullY.value = 0
  }
}

onMounted(() => {
  void nextTick(() => {
    if (!momentsScrollRef.value || !momentsSentinel.value) return
    loadObserver = new IntersectionObserver(
      (entries) => { if (entries[0]?.isIntersecting) loadMoreMoments() },
      { root: momentsScrollRef.value, rootMargin: '80px 0px' },
    )
    loadObserver.observe(momentsSentinel.value)
  })
})
onUnmounted(() => loadObserver?.disconnect())

/** 首页动态缩略图加载失败的 URL：降级占位，避免空白 */
const brokenImages = reactive(new Set<string>())

// —— 首页动态卡片交互：点赞 / 评论 / 图片放大（不跳详情页）——
const openComments = ref<Record<string, boolean>>({})
const commentDraft = ref<Record<string, string>>({})
const viewer = ref<{ images: string[]; index: number } | null>(null)
function openViewer(images: string[], index: number): void { viewer.value = { images, index } }
async function like(moment: { id: string; likedByMe?: boolean }): Promise<void> {
  // 按后端权威的 likedByMe 取反传意图，由后端点赞明细表判重
  const result = await likeMoment(moment.id, !moment.likedByMe)
  notify(result.message, result.ok ? 'success' : 'error')
}
async function submitComment(id: string): Promise<void> {
  const result = await commentMoment(id, commentDraft.value[id] ?? '')
  notify(result.message, result.ok ? 'success' : 'error')
  if (result.ok) commentDraft.value[id] = ''
}

// 深渊队伍概览：家族管理看全队伍数量，成员看自己所在队伍；点击进 /team 详情
const isManager = computed(() => can('abyss', session))
const myTeam = ref<TeamView | null>(null)
const teamCount = ref(0)
async function loadTeamSummary(): Promise<void> {
  try {
    if (isManager.value) {
      teamCount.value = (await getAllTeams()).length
    } else {
      myTeam.value = await getMyTeam()
    }
  } catch {
    // 首页非关键数据，失败静默
  }
}

const timer = setInterval(() => {
  if (carousel.value.length > 1) carouselIndex.value = (carouselIndex.value + 1) % carousel.value.length
}, 4000)
onUnmounted(() => clearInterval(timer))

// v7 · 去除与底部 Tab 重复的入口：战报（我的/全员）由「战报」Tab 页内切换，
// 积分（本人/管理）由「积分」Tab 按角色落点；首页只保留 Tab 之外的功能。
// 入口顺序：队伍进首屏，申请移入折叠区。图标为语义化 SVG（EntryIcon）。
interface Entry {
  label: string
  sub: string
  path: string
  tone: string
  icon: EntryIconName
  require?: PageId | PageId[]
}
function allowed(require: PageId | PageId[] | undefined): boolean {
  if (!require) return true
  return Array.isArray(require) ? require.some((id) => can(id, session)) : can(require, session)
}
// 入口按后端权限矩阵显示，不为移动端单独开权限。
// 与底部 Tab 重复的入口已移除：我的战报/全员战报 → 战报 Tab，我的积分/积分管理 → 积分 Tab。
// 管理侧高频动作前置：审批中心 / 内容管理 / 家族成员只对家族管理可见，不挤占成员首屏 4 格。
const entries: Entry[] = [
  { label: '审批中心', sub: '待办一站式', path: '/approvals', tone: 'coral', icon: 'requests', require: 'points' },
  { label: '家族成员', sub: '名册与角色', path: '/members', tone: 'blue', icon: 'team', require: 'members' },
  { label: '公告管理', sub: '发布·置顶公告', path: '/content-admin', tone: 'purple', icon: 'content', require: 'content' },
  { label: '兑换商城', sub: '积分换好礼', path: '/shop', tone: 'yellow', icon: 'shop', require: 'my-shop' },
  { label: '我的队伍', sub: '队友排班', path: '/team', tone: 'yellow', icon: 'team', require: 'my-team' },
  { label: '家族动态', sub: '最新分享', path: '/moments', tone: 'purple', icon: 'moments', require: 'my-moments' },
  { label: '家族公告', sub: '通知中心', path: '/notices', tone: 'coral', icon: 'notices', require: 'my-notices' },
  { label: '我的申请', sub: '进度追踪', path: '/requests', tone: 'blue', icon: 'requests', require: 'my-requests' },
  { label: '成员分布', sub: '地域概览', path: '/map', tone: 'blue', icon: 'map', require: ['my-overview', 'members'] },
]
onMounted(() => { void loadTeamSummary() })
// 快捷入口：仅在入口区内横向分页滚动，一屏 4 栏，滑一屏显示剩余入口。
// 每 4 个一组作为一屏，scroll-snap 整屏吸附；页面其余部分（Hero/KPI/公告/队伍/动态）不动。
const ENTRY_PER_PAGE = 4
const availableEntries = computed(() => entries.filter((entry) => allowed(entry.require)))
const entryChunks = computed(() => {
  const chunks: Entry[][] = []
  for (let i = 0; i < availableEntries.value.length; i += ENTRY_PER_PAGE) {
    chunks.push(availableEntries.value.slice(i, i + ENTRY_PER_PAGE))
  }
  return chunks
})
const entryPage = ref(1)
function onEntriesScroll(e: Event): void {
  const el = e.target as HTMLElement
  if (!el.clientWidth) return
  entryPage.value = Math.min(entryChunks.value.length, Math.round(el.scrollLeft / el.clientWidth) + 1)
}
function nameOf(memberId: string): string {
  if (memberId === session.memberId) return session.name || me.value?.name || '我'
  return demo.members.find((item) => item.id === memberId)?.name ?? memberId
}
/** 动态作者昵称 / 头像：后端 memberName/memberAvatar 优先，回退本地映射（兼容旧后端） */
function authorName(moment: Moment): string { return moment.memberName || nameOf(moment.memberId) }
function authorAvatar(moment: Moment): string {
  if (moment.memberAvatar) return moment.memberAvatar
  return moment.memberId === session.memberId ? session.avatar : ''
}
</script>

<template>
  <main class="mini-home">
    <MiniHeader :title="session.familyName || demo.tenant.short || '家族管理'" subtitle="家族成员空间">
      <template #right><span class="mini-home__uid number-font">家族编号 · {{ demo.tenant.short || '—' }}</span></template>
    </MiniHeader>

    <div class="mini-home__fixed">
      <p v-if="demo.loading" class="mini-home__state">正在加载家族数据…</p>
      <p v-else-if="demo.error" class="mini-home__state is-error">{{ demo.error }}</p>

      <!-- 品牌 Hero（v6 · 深靛夜空）：紧凑、单一焦点、青碧点睛 -->
      <section class="mini-home__hero">
        <div class="mini-home__hero-text">
          <div class="mini-home__hero-identity">
            <strong>{{ myNickname }}</strong>
            <span class="number-font">UID {{ session.account || '—' }}</span>
          </div>
          <p v-if="demo.tenant.motto" class="mini-home__hero-motto">{{ demo.tenant.motto }}</p>
        </div>
        <span class="mini-home__hero-sigil" aria-hidden="true">
          <svg viewBox="0 0 32 32" width="26" height="26"><path d="m16 3 3 9.7L29 16l-10 3.3L16 29l-3-9.7L3 16l10-3.3Z" fill="currentColor" /></svg>
        </span>
      </section>

      <!-- 悬浮数据条（v6）：叠在 Hero 下沿，深色焦点延伸至数据，建立唯一视觉落点 -->
      <section class="mini-home__kpis animate-rise-1">
        <KpiCard label="可用积分" :value="me?.points ?? 0" tone="purple" bare />
        <KpiCard label="冻结积分" :value="me?.frozen ?? 0" tone="coral" bare />
        <KpiCard label="本周排名" :value="myRank" tone="yellow" bare />
      </section>

      <!-- 公告 -->
      <button class="mini-home__notice animate-rise-2" type="button" @click="sheetOpen = true">
        <span class="mini-home__notice-tag">公告</span>
        <span class="mini-home__notice-body">
          <strong :key="carouselIndex">{{ currentNotice?.title ?? '暂无公告' }}</strong>
        </span>
      </button>

      <!-- 快捷入口：区内横向分页，一屏 4 栏，滑一屏显示剩余入口 -->
      <nav class="mini-home__entries animate-rise-3" aria-label="快捷入口" @scroll="onEntriesScroll">
        <div v-for="(chunk, ci) in entryChunks" :key="ci" class="mini-home__entry-chunk">
          <router-link v-for="entry in chunk" :key="entry.label" :to="entry.path" class="mini-home__entry" :class="`tone-${entry.tone}`">
            <span class="mini-home__entry-glyph">
              <EntryIcon :name="entry.icon" :size="30" />
            </span>
            <span class="mini-home__entry-label">{{ entry.label }}</span>
            <span class="mini-home__entry-sub">{{ entry.sub }}</span>
          </router-link>
        </div>
      </nav>
      <!-- 入口分页点：随横向滚动高亮当前屏 -->
      <div v-if="entryChunks.length > 1" class="mini-home__entry-dots" aria-hidden="true">
        <span v-for="n in entryChunks.length" :key="n" :class="{ 'is-active': entryPage === n }" />
      </div>

      <!-- 深渊队伍概览：点击进 /team 查看详情 -->
      <router-link to="/team" class="mini-home__team animate-rise-4">
        <span class="mini-home__team-glyph" aria-hidden="true">
          <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3 3 7.5v9L12 21l9-4.5v-9L12 3Z" /><path d="m3 7.5 9 4.5 9-4.5M12 12v9" /></svg>
        </span>
        <span class="mini-home__team-body">
          <strong>深渊队伍</strong>
          <small v-if="isManager">{{ teamCount ? `全家族 ${teamCount} 支队伍` : '查看队伍与排班' }}</small>
          <small v-else-if="myTeam">{{ myTeam.name }} · {{ myTeam.count }} 人 · 队长 {{ myTeam.captain?.name || '未设置' }}</small>
          <small v-else>查看我的队伍</small>
        </span>
        <span class="mini-home__team-more">查看 ›</span>
      </router-link>

      <!-- 家族动态标题：固定在滚动区上方 -->
      <div class="mini-home__section-head">
        <h2><span class="mini-home__section-bar" aria-hidden="true" />家族动态</h2>
        <router-link to="/moments">查看全部 ›</router-link>
      </div>
    </div>

    <!-- 唯一滚动区：家族动态卡片列表（触顶刷新 / 触底加载更多） -->
    <section
      ref="momentsScrollRef"
      class="mini-home__moments"
      @touchstart.passive="onTouchStart"
      @touchmove="onTouchMove"
      @touchend.passive="onTouchEnd"
    >
      <!-- 触顶下拉刷新提示 -->
      <div
        class="mini-home__pull"
        :class="{ 'is-refreshing': refreshing, 'is-ready': pullY >= PULL_THRESHOLD }"
        :style="{ height: `${refreshing ? 44 : pullY}px` }"
      >
        <span class="mini-home__pull-icon" aria-hidden="true">↓</span>
        <span>{{ refreshing ? '正在刷新…' : pullY >= PULL_THRESHOLD ? '松开刷新' : '下拉刷新' }}</span>
      </div>

      <article v-for="moment in recentMoments" :key="moment.id" class="mini-home__moment">
        <!-- 头像 / 昵称点击：跳动态页只看该成员 -->
        <router-link :to="{ path: '/moments', query: { memberId: moment.memberId } }" class="mini-home__moment-author" :aria-label="`查看 ${authorName(moment)} 的动态`">
          <AvatarBubble :name="authorName(moment)" :avatar="authorAvatar(moment)" :size="34" />
        </router-link>
        <div class="mini-home__moment-body">
          <div class="mini-home__moment-meta">
            <router-link :to="{ path: '/moments', query: { memberId: moment.memberId } }">{{ authorName(moment) }}</router-link>
            <time>{{ moment.time }}</time>
          </div>
          <p v-if="moment.content">{{ moment.content }}</p>
          <!-- 朋友圈式缩略图：最多 3 张，点击就地放大（不跳详情页） -->
          <div v-if="moment.images.length" class="mini-home__moment-thumbs" :class="{ 'is-single': moment.images.length === 1 }">
            <button
              v-for="(img, i) in moment.images.slice(0, 3)"
              :key="i"
              type="button"
              class="mini-home__moment-thumb"
              :class="{ 'is-broken': brokenImages.has(img), 'is-single': moment.images.length === 1 }"
              :aria-label="`放大查看第 ${i + 1} 张图片`"
              @click="openViewer(moment.images, i)"
            >
              <img v-if="!brokenImages.has(img)" :src="img" :alt="`图片 ${i + 1}`" loading="lazy" @error="brokenImages.add(img)" />
              <span v-else>图片</span>
              <span v-if="i === 2 && moment.images.length > 3" class="mini-home__moment-thumb-more">+{{ moment.images.length - 3 }}</span>
            </button>
          </div>
          <div v-if="moment.comments.length || moment.likedBy.length || openComments[moment.id]" class="mini-home__moment-comments">
            <p v-if="moment.likedBy.length" class="is-likers">
              <svg viewBox="0 0 24 24" width="12" height="12" fill="currentColor" aria-hidden="true"><path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1.1-1.1a5.5 5.5 0 0 0-7.8 7.8l1.1 1.1L12 21l7.8-7.5 1.1-1.1a5.5 5.5 0 0 0-.1-7.8Z" /></svg>
              <span v-for="(name, li) in moment.likedBy" :key="li">{{ name }}<template v-if="li < moment.likedBy.length - 1">、</template></span>
            </p>
            <p v-for="(comment, ci) in moment.comments" :key="ci"><strong>{{ comment.name }}：</strong>{{ comment.text }}</p>
            <p v-if="openComments[moment.id] && !moment.comments.length" class="is-empty">还没有评论，来说两句吧</p>
            <div v-if="openComments[moment.id]">
              <input v-model="commentDraft[moment.id]" placeholder="写下评论…" @keyup.enter="submitComment(moment.id)" />
              <button type="button" @click="submitComment(moment.id)">发送</button>
            </div>
          </div>
        </div>
        <!-- 点赞 / 评论：卡片右下角，独立于头像列宽度 -->
        <div class="mini-home__moment-actions">
          <button type="button" class="is-like" :class="{ 'is-liked': moment.likedByMe }" :aria-pressed="!!moment.likedByMe" @click="like(moment)">
            <svg viewBox="0 0 24 24" width="15" height="15" :fill="moment.likedByMe ? 'currentColor' : 'none'" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1.1-1.1a5.5 5.5 0 0 0-7.8 7.8l1.1 1.1L12 21l7.8-7.5 1.1-1.1a5.5 5.5 0 0 0-.1-7.8Z" /></svg>
            {{ moment.likes }}
          </button>
          <button type="button" :class="{ 'is-active': openComments[moment.id] }" @click="openComments[moment.id] = !openComments[moment.id]">
            <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 11.5a8.5 8.5 0 0 1-8.5 8.5 8.4 8.4 0 0 1-4-.9L3 21l1.9-5.5a8.4 8.4 0 0 1-.9-4A8.5 8.5 0 0 1 12.5 3 8.5 8.5 0 0 1 21 11.5Z" /></svg>
            {{ moment.comments.length }}
          </button>
        </div>
      </article>
      <!-- 触底加载哨兵 -->
      <div ref="momentsSentinel" class="mini-home__load-more">
        <span v-if="refreshing">正在刷新…</span>
        <span v-else-if="hasMoreMoments">上拉加载更多</span>
        <span v-else-if="recentMoments.length">已显示全部动态</span>
      </div>
    </section>

    <AnnouncementSheet v-model:open="sheetOpen" :announcements="demo.announcements" />

    <ImageViewer
      v-if="viewer"
      :images="viewer.images"
      :index="viewer.index"
      @update:index="viewer!.index = $event"
      @close="viewer = null"
    />
  </main>
</template>

<style scoped lang="scss">
.mini-home {
  // 整页锁高为视口可见区（扣除底部 TabBar + 安全区），禁止 window 滚动；
  // 仅下方 &__moments 独立滚动，顶部区块全部保持不动。
  display: flex;
  flex-direction: column;
  height: calc(100vh - 64px - #{$safe-bottom});
  height: calc(100dvh - 64px - #{$safe-bottom});
  overflow: hidden;
  @include tablet-up {
    height: calc(100vh - 80px - #{$safe-bottom});
    height: calc(100dvh - 80px - #{$safe-bottom});
  }
  @media (min-width: $bp-tablet) and (max-height: 500px) {
    height: calc(100vh - 64px - #{$safe-bottom});
    height: calc(100dvh - 64px - #{$safe-bottom});
  }

  // 固定区：页头 → 动态标题，不收缩不滚动
  &__fixed { flex: 0 0 auto; }

  &__uid { font-size: $fs-xs; color: $text-muted; letter-spacing: .3px; }
  &__state { margin: $sp-3 $sp-4 0; padding: $sp-3; border-radius: $radius-md; background: rgba($brand-purple, .07); color: $text-secondary; font-size: 11px; &.is-error { background: rgba($color-danger, .08); color: $color-danger; } }

  // —— Hero（v6 · 深靛夜空）：紧凑、单一焦点、青碧点睛，为 KPI 数据条留出叠压空间 ——
  &__hero {
    @include brand-hero;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: $sp-4;
    margin: $section-gap $sp-4 0;
    padding: $sp-5 $sp-5 $sp-8;
    border-radius: $radius-lg;
    box-shadow: $shadow-elev;
    @include tablet-up { margin: $section-gap-lg $sp-6 0; padding: $sp-6 $sp-8 $sp-10; }
  }
  &__hero-text { position: relative; z-index: 1; min-width: 0; }
  // 身份行：替换原 FAMILY SPACE，昵称 + UID 占同一行，卡片高度不变
  &__hero-identity {
    display: flex;
    align-items: center;
    gap: $sp-2;
    min-width: 0;
    strong {
      @include ellipsis;
      max-width: 118px;
      font-size: $fs-lg;
      font-weight: $fw-semibold;
      color: $text-inverse;
    }
    .number-font {
      flex-shrink: 0;
      font-size: $fs-sm;
      letter-spacing: .4px;
      color: $brand-accent; // v6 青碧点睛
    }
    @include tablet-up { strong { max-width: 260px; font-size: $fs-xl; } .number-font { font-size: $fs-base; } }
  }
  &__hero-motto {
    @include title-font;
    margin: $sp-2 0 0;
    font-size: $fs-xl;
    line-height: 1.4;
    max-width: 240px;
    color: $text-inverse;
    @include tablet-up { font-size: $fs-3xl; max-width: 520px; }
  }
  &__hero-sigil {
    @include flex-center;
    flex-shrink: 0;
    width: 52px; height: 52px;
    border-radius: $radius-pill;
    color: rgba($brand-gold, .85);
    border: 1px solid rgba($brand-gold, .28);
    background: rgba($brand-gold, .06);
    @include tablet-up { width: 72px; height: 72px; svg { width: 34px; height: 34px; } }
  }

  // —— 悬浮数据条（v6）：上提叠压 Hero 下沿，白底 + 3 栏 + 竖线分隔，唯一视觉落点 ——
  &__kpis {
    position: relative;
    z-index: 2;
    display: grid;
    grid-template-columns: repeat(3, 1fr);
    margin: -22px $sp-6 0;
    padding: $sp-4 0;
    background: $card-white;
    border-radius: $radius-lg;
    box-shadow: $shadow-elev;
    > * + * { border-left: 1px solid $ink-100; }
    @include tablet-up { margin: -28px $sp-8 0; padding: $sp-5 0; }
  }

  // —— 公告（v6 · 轻量横条，取消白卡外壳，靠留白和细线呼吸） ——
  &__notice {
    @include flex-center;
    @include pressable(1);
    gap: $sp-3;
    width: calc(100% - #{$sp-8});
    margin: $section-gap $sp-4 0;
    @include tablet-up { width: calc(100% - #{$sp-12}); margin: $section-gap-lg $sp-6 0; padding: $sp-3 $sp-4; }
    padding: $sp-2 $sp-1;
    background: transparent;
    border-bottom: 1px solid $border-color;
    text-align: left;
  }
  &__notice-tag {
    flex-shrink: 0;
    color: $brand-terracotta;
    font-weight: $fw-bold;
    font-size: $fs-2xs;
    letter-spacing: .5px;
  }
  &__notice-body { flex: 1; min-width: 0; }
  &__notice-body strong {
    @include ellipsis;
    display: block;
    color: $text-secondary;
    font-size: $fs-sm;
    font-weight: $fw-regular;
    animation: rise-in $dur-base $ease-out both;
  }

  // —— 快捷入口（v6 · 去卡化）：纸面上的图标 + 文字，无边框无阴影，减负透气 ——
  // 入口区内横向分页：一屏 4 栏，每次滑动整屏吸附，滑一屏显示剩余入口
  &__entries {
    display: flex;
    overflow-x: auto;
    scroll-snap-type: x mandatory;
    -webkit-overflow-scrolling: touch;
  }
  &__entry-chunk {
    display: grid;
    grid-template-columns: repeat(4, 1fr);
    gap: $sp-3 $sp-2;
    flex: 0 0 100%;
    width: 100%;
    padding: $section-gap $sp-5 0;
    scroll-snap-align: start;
    @include tablet-up { gap: $sp-5 $sp-4; padding: $section-gap-lg $sp-6 0; }
  }
  &__entry {
    @include flex-center;
    @include pressable;
    flex-direction: column;
    gap: $sp-2;
    background: transparent;
  }
  // 入口分页点
  &__entry-dots {
    @include flex-center;
    gap: 5px;
    margin-top: $sp-2;
    span { width: 5px; height: 5px; border-radius: $radius-pill; background: $ink-200; transition: width $dur-base $ease-out, background $dur-base $ease-out;
      &.is-active { width: 14px; background: $brand-purple; }
    }
  }
  &__entry-glyph {
    @include flex-center;
    width: 58px; height: 58px;
    border-radius: $radius-lg;
    background: $ink-100;
    color: $color-primary;
    @include tablet-up { width: 70px; height: 70px; }
  }
  .tone-coral &__entry-glyph { background: rgba($brand-coral, .09); color: $brand-coral; }
  .tone-yellow &__entry-glyph { background: rgba($brand-gold, .13); color: $brand-yellow-700; }
  .tone-blue &__entry-glyph { background: rgba($color-info, .09); color: $color-info; }
  &__entry-label { color: $text-primary; font-size: $fs-sm; font-weight: $fw-semibold; @include tablet-up { font-size: $fs-base; } }
  &__entry-sub { display: none; } // v6 克制：副标题去除，图标 + 标签足够，减少视觉噪音
  // —— 深渊队伍概览：轻量横条，点击进队伍详情 ——
  &__team {
    @include flex-center;
    @include pressable(1);
    justify-content: flex-start;
    gap: $sp-3;
    margin: $section-gap $sp-5 0;
    padding: $sp-3 $sp-4;
    border-radius: $radius-lg;
    background: $card-white;
    box-shadow: $shadow-sm;
    text-align: left;
    @include tablet-up { margin: $section-gap-lg $sp-6 0; padding: $sp-4 $sp-5; }
  }
  &__team-glyph { @include flex-center; flex-shrink: 0; width: 40px; height: 40px; border-radius: $radius-md; background: rgba($brand-purple, .08); color: $brand-purple;
    @include tablet-up { width: 48px; height: 48px; }
  }
  &__team-body { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 3px;
    strong { font-size: $fs-base; font-weight: $fw-semibold; color: $text-primary; }
    small { font-size: $fs-xs; color: $text-muted; @include ellipsis; }
  }
  &__team-more { flex-shrink: 0; font-size: $fs-xs; color: $brand-purple; }

  // —— 动态（轻卡片）：纸面标题 + 白底圆角细描边卡片，保留质感又分组清晰 ——
  // 唯一滚动区：动态列表，flex:1 吃掉剩余高度，内部 overflow-y 滚动
  &__moments {
    display: grid;
    gap: $sp-3;
    flex: 1;
    min-height: 0;
    margin: 0 $sp-5;
    padding: 0 0 $sp-8;
    overflow-y: auto;
    overscroll-behavior: contain;
    -webkit-overflow-scrolling: touch;
    @include tablet-up {
      gap: $sp-4 $sp-6;
      margin: 0 $sp-6;
      padding: 0 0 $sp-10;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      align-items: start;
    }
  }
  // 触顶下拉刷新提示
  &__pull {
    grid-column: 1 / -1;
    @include flex-center;
    gap: $sp-2;
    overflow: hidden;
    color: $text-muted;
    font-size: $fs-xs;
    transition: height $dur-base $ease-out;
    &.is-ready { color: $brand-purple; }
    &.is-refreshing { color: $brand-purple; }
  }
  &__pull-icon { display: inline-block; font-size: 16px; line-height: 1; transition: transform $dur-base $ease-out;
    .is-ready & { transform: rotate(180deg); }
    .is-refreshing & { animation: home-spin .8s linear infinite; }
  }
  // 触底加载更多 / 已全部显示
  &__load-more {
    grid-column: 1 / -1;
    @include flex-center;
    padding: $sp-3 0 $sp-2;
    color: $text-muted;
    font-size: $fs-xs;
  }
  &__section-head {
    @include flex-between;
    margin: $section-gap $sp-5 0;
    padding-bottom: $sp-3;
    border-bottom: 2px solid $ink-800;
    @include tablet-up { margin: $section-gap-lg $sp-6 0; }
    h2 { @include title-font; @include flex-center; justify-content: flex-start; gap: $sp-2; font-size: $fs-lg; color: $text-primary; @include tablet-up { font-size: $fs-xl; } }
    a { color: $text-muted; font-size: $fs-xs; @include tablet-up { font-size: $fs-sm; } }
  }
  &__section-bar { width: 3px; height: 15px; border-radius: $radius-pill; background: $brand-accent; }
  &__moment {
    display: flex;
    flex-wrap: wrap;
    justify-content: flex-start;
    align-items: flex-start;
    gap: $sp-3;
    padding: $sp-4;
    border: 1px solid $border-color;
    border-radius: $radius-lg;
    background: $card-white;
    box-shadow: $shadow-xs;
  }
  &__moment-author { flex-shrink: 0; @include pressable(.95); }
  &__moment-body { flex: 1; min-width: 0; }
  &__moment-meta { @include flex-between; a { font-size: $fs-base; font-weight: $fw-semibold; color: $text-primary; } time { font-size: $fs-2xs; color: $text-muted; } }
  &__moment-body p { @include ellipsis; font-size: $fs-xs; color: $text-secondary; margin-top: 5px; }
  // 动态缩略图：单张横图按比例展示，多张三列方形裁切
  &__moment-thumbs { display: grid; grid-template-columns: repeat(3, 64px); gap: 4px; margin-top: $sp-2; max-width: 200px;
    &.is-single { grid-template-columns: minmax(0, 112px); max-width: 112px; }
  }
  &__moment-thumb { position: relative; display: block; width: 100%; aspect-ratio: 1; overflow: hidden; border-radius: $radius-sm; background: $ink-50; @include pressable(.98);
    img { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; }
    &.is-single { aspect-ratio: 4 / 3; }
    &.is-broken { @include flex-center; span { font-size: 10px; color: $text-muted; } }
  }
  &__moment-thumb-more { @include flex-center; position: absolute; inset: 0; background: rgba($ink-900, .55); color: $text-inverse; font-size: 14px; font-weight: $fw-semibold; pointer-events: none; }
  // 点赞 / 评论：卡片右下角，胶囊热区 + 描边更明显，点赞高亮（红心）
  &__moment-actions { display: flex; justify-content: flex-end; gap: $sp-2; width: 100%; margin-top: $sp-1;
    button { @include flex-center; gap: 5px; min-width: 56px; height: 30px; padding: 0 $sp-3; border: 1px solid $border-color; border-radius: $radius-pill; background: $card-white; color: $text-secondary; font-size: $fs-xs; @include pressable(.96); transition: color .15s, background .15s, border-color .15s;
      &.is-like.is-liked { color: $color-danger; background: rgba($color-danger, .1); border-color: rgba($color-danger, .3); }
      &.is-active { color: $brand-purple; background: rgba($brand-purple, .1); border-color: rgba($brand-purple, .3); }
    }
  }
  &__moment-comments { margin-top: $sp-2; padding: $sp-2; border-radius: $radius-sm; background: $ink-50;
    p { font-size: $fs-xs; color: $text-secondary; padding: 2px 0; line-height: 1.5; strong { color: $brand-purple; font-weight: $fw-medium; } &.is-empty { color: $text-muted; } }
    // 朋友圈式点赞昵称行：红心 + 蓝色昵称、顿号分隔，仅本机可追溯的点赞人
    p.is-likers { @include flex-center; justify-content: flex-start; flex-wrap: wrap; gap: 0 4px; padding: 0; margin: 0; line-height: 1; min-height: 14px; color: $brand-purple; font-weight: $fw-medium; transform: translateY(-1px);
      svg { flex-shrink: 0; width: 12px; height: 12px; color: $color-danger; }
    }
    > div { @include flex-center; gap: $sp-2; margin-top: $sp-2;
      input { flex: 1; min-width: 0; padding: 6px 8px; border: 1px solid $border-color; border-radius: $radius-sm; font-size: $fs-xs; background: $card-white; &:focus { border-color: $brand-purple; } }
      button { flex-shrink: 0; color: $brand-purple; font-size: $fs-xs; font-weight: $fw-semibold; @include pressable; }
    }
  }
}
@keyframes home-spin { to { transform: rotate(360deg); } }
:deep(.kpi-card.is-bare) { padding: 0; }
:deep(.kpi-card__value) { font-size: 25px; @include tablet-up { font-size: 30px; } }
:deep(.kpi-card__label) { font-size: $fs-xs; @include tablet-up { font-size: $fs-sm; } }
</style>
