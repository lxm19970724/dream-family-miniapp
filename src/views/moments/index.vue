<script setup lang="ts">
/** 小程序 · 家族动态（v3）：家族封面 + KPI + 图文发布 + 九宫格 + 大图预览 + 点赞评论（对齐 PC my-moments） */
import { computed, nextTick, onMounted, onUnmounted, reactive, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import MiniHeader from '@/components/MiniHeader.vue'
import AvatarBubble from '@/components/AvatarBubble.vue'
import EmptyState from '@/components/EmptyState.vue'
import MomentComposer from '@/components/MomentComposer.vue'
import ImageViewer from '@/components/ImageViewer.vue'
import { useDemo } from '@/stores/demo'
import { useSession } from '@/stores/session'
import { commentMoment, deleteMyMoment, fetchMomentsPage, likeMoment, reviewMoment, silentRefresh } from '@/services/content'
import { refreshData } from '@/services/refresh'
import { can } from '@/stores/session'
import { notify } from '@/composables/toast'
import type { Moment } from '@/types'
import { isMomentHidden } from '@/utils/momentHidden'

const demo = useDemo()
const session = useSession()
const route = useRoute()
/** 头像点击进来时按 memberId 只看该成员的动态；无参数时看全部 */
const filterMemberId = ref<string>(typeof route.query.memberId === 'string' ? route.query.memberId : '')
watch(() => route.query.memberId, (v) => { filterMemberId.value = typeof v === 'string' ? v : '' })
const filterName = computed(() => filterMemberId.value ? nameOf(filterMemberId.value) : '')
const openComments = ref<Record<string, boolean>>({})
const commentDraft = ref<Record<string, string>>({})
const viewer = ref<{ images: string[]; index: number } | null>(null)
/** 图片加载失败的 URL 集合：显示降级占位，避免空白格 */
const brokenImages = reactive(new Set<string>())

// —— 懒加载：首屏从全局数据切片，触底按需请求下一页 ——
const PAGE_SIZE = 6
const PULL_THRESHOLD = 64
const byTimeDesc = (a: Moment, b: Moment): number => b.time.localeCompare(a.time)
// 管理端隐藏的动态不进入成员端列表
const visibleMoments = (list: Moment[]): Moment[] => list.filter((m) => !isMomentHidden(m.content))

const pagedMoments = ref<Moment[]>([])
const totalMoments = ref(0)
const currentPage = ref(0)
const loadingMore = ref(false)
const loadError = ref(false)
const scrollRef = ref<HTMLElement | null>(null)
const sentinelRef = ref<HTMLElement | null>(null)
const hasMore = computed(() => pagedMoments.value.length < totalMoments.value)

// —— 触顶下拉刷新 ——
const pullY = ref(0)
const refreshing = ref(false)
let touchStartY = 0
let pulling = false

function resetPaged(): void {
  if (!demo.moments.length) {
    pagedMoments.value = []
    totalMoments.value = 0
    currentPage.value = 0
    loadError.value = false
    return
  }
  const all = visibleMoments([...demo.moments]).sort(byTimeDesc)
  pagedMoments.value = all.slice(0, PAGE_SIZE)
  totalMoments.value = all.length
  currentPage.value = pagedMoments.value.length ? 1 : 0
  loadError.value = false
}

async function loadNextPage(): Promise<void> {
  // currentPage=0 表示尚未加载过，此时即便 hasMore 为 false 也要取第一页
  if (loadingMore.value || refreshing.value || (currentPage.value > 0 && !hasMore.value)) return
  loadingMore.value = true
  try {
    const res = await fetchMomentsPage(currentPage.value + 1, PAGE_SIZE)
    if (!res) { loadError.value = true; return }
    loadError.value = false
    currentPage.value += 1
    totalMoments.value = res.total
    const seen = new Set(pagedMoments.value.map((m) => m.id))
    pagedMoments.value.push(...visibleMoments(res.list).filter((m) => !seen.has(m.id)))
  } finally {
    loadingMore.value = false
  }
}

async function doRefresh(): Promise<void> {
  if (refreshing.value) return
  refreshing.value = true
  try {
    await silentRefresh()
    resetPaged()
  } finally {
    refreshing.value = false
    pullY.value = 0
  }
}

function onTouchStart(e: TouchEvent): void {
  const el = scrollRef.value
  if (!el || el.scrollTop > 0 || refreshing.value) return
  touchStartY = e.touches[0]?.clientY ?? 0
  pulling = true
}
function onTouchMove(e: TouchEvent): void {
  if (!pulling) return
  const delta = (e.touches[0]?.clientY ?? 0) - touchStartY
  if (delta <= 0) { pullY.value = 0; return }
  if (e.cancelable) e.preventDefault() // 仅在顶部下拉时阻止原生回弹
  pullY.value = Math.min(delta * 0.45, 96)
}
function onTouchEnd(): void {
  if (!pulling) return
  pulling = false
  if (pullY.value >= PULL_THRESHOLD) void doRefresh()
  else pullY.value = 0
}

// 写操作（点赞/评论/发布/删除）后 refreshData 更新全量数据，同步已加载的前 N 条
watch(() => demo.moments, (all) => {
  if (!all.length) { resetPaged(); return }
  const keep = Math.max(pagedMoments.value.length, PAGE_SIZE)
  const allSorted = visibleMoments([...all]).sort(byTimeDesc)
  pagedMoments.value = allSorted.slice(0, keep)
  totalMoments.value = allSorted.length
  currentPage.value = Math.ceil(keep / PAGE_SIZE)
})
// 按成员筛选时走全量数据（分页只覆盖已加载页），全局未加载则补一次刷新
watch(filterMemberId, (v) => { if (v && !demo.loaded) void silentRefresh() })

let loadObserver: IntersectionObserver | null = null
onMounted(() => {
  if (demo.loaded && demo.moments.length) resetPaged()
  else void loadNextPage()
  void nextTick(() => {
    if (!scrollRef.value || !sentinelRef.value) return
    loadObserver = new IntersectionObserver(
      (entries) => { if (entries[0]?.isIntersecting) void loadNextPage() },
      { root: scrollRef.value, rootMargin: '160px 0px' },
    )
    loadObserver.observe(sentinelRef.value)
  })
})
onUnmounted(() => loadObserver?.disconnect())

// KPI 与列表同口径：只统计成员端可见（未被隐藏）的动态
const allVisible = computed(() => visibleMoments(demo.moments))
const sorted = computed(() => {
  const source = filterMemberId.value
    ? allVisible.value.filter((m) => m.memberId === filterMemberId.value)
    : pagedMoments.value
  return [...source].sort(byTimeDesc)
})
// 获赞：仅统计当前登录人自己发布的动态收到的赞
const totalLikes = computed(() => allVisible.value
  .filter((m) => m.memberId === session.memberId)
  .reduce((s, m) => s + m.likes, 0))
const myCount = computed(() => allVisible.value.filter((m) => m.memberId === session.memberId).length)
const imageCount = computed(() => allVisible.value.reduce((s, m) => s + m.images.length, 0))

function nameOf(memberId: string): string {
  if (memberId === session.memberId) return session.name || '我'
  return demo.members.find((item) => item.id === memberId)?.name ?? memberId
}
/** 动态作者昵称：后端返回的 memberName 优先，回退本地映射（兼容旧后端） */
function authorName(moment: Moment): string {
  return moment.memberName || nameOf(moment.memberId)
}
/** 动态作者头像：后端返回的 memberAvatar 优先，本人用本地会话头像 */
function authorAvatar(moment: Moment): string {
  if (moment.memberAvatar) return moment.memberAvatar
  return moment.memberId === session.memberId ? session.avatar : ''
}
function gridClass(length: number): string {
  if (length === 1) return 'is-1'
  if (length === 2) return 'is-2'
  if (length === 4) return 'is-4'
  return 'is-many'
}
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

/** 是否为自己发布的动态：可删除 */
function isMine(moment: { memberId: string }): boolean {
  return !!moment.memberId && moment.memberId === session.memberId
}
const canDelete = computed(() => can('my-moments', session))
// 家族管理：在动态页就地隐藏/恢复动态（从公告管理页迁入）
const canModerate = computed(() => can('content', session))
const moderatingId = ref('')
async function toggleHidden(moment: Moment): Promise<void> {
  if (moderatingId.value) return
  moderatingId.value = moment.id
  try {
    const result = await reviewMoment(moment.id, isMomentHidden(moment.content))
    notify(result.message, result.ok ? 'success' : 'error')
    if (result.ok) await refreshData()
  } finally {
    moderatingId.value = ''
  }
}

const deleteTarget = ref<{ id: string; content: string } | null>(null)
const deleting = ref(false)
async function confirmDelete(): Promise<void> {
  if (!deleteTarget.value) return
  deleting.value = true
  try {
    const result = await deleteMyMoment(deleteTarget.value.id)
    notify(result.message, result.ok ? 'success' : 'error')
    if (result.ok) deleteTarget.value = null
  } catch (e) {
    notify(e instanceof Error ? e.message : '删除失败', 'error')
  } finally {
    deleting.value = false
  }
}
</script>

<template>
  <main
    class="mini-moments"
    @touchstart.passive="onTouchStart"
    @touchmove="onTouchMove"
    @touchend.passive="onTouchEnd"
  >
    <!-- 固定区：页头 + 封面 + KPI + 发布器，滚动时保持不动 -->
    <div class="mini-moments__fixed">
      <MiniHeader title="家族动态" subtitle="来自家族成员的最新分享" back />

      <!-- 家族封面条 -->
      <section class="mini-moments__cover animate-rise-1">
        <span class="mini-moments__cover-glow" aria-hidden="true" />
        <div class="mini-moments__cover-info">
          <span>家族圈 · {{ demo.tenant.name || session.familyName || '家族' }}</span>
          <strong>分享此刻，连接彼此</strong>
        </div>
        <AvatarBubble :name="session.name || '成员'" :avatar="session.avatar" :size="38" />
      </section>

      <!-- KPI -->
      <section class="mini-moments__kpis animate-rise-2">
        <div><strong class="number-font">{{ allVisible.length }}</strong><span>动态总数</span></div>
        <div><strong class="number-font">{{ myCount }}</strong><span>我的动态</span></div>
        <div><strong class="number-font">{{ imageCount }}</strong><span>图片</span></div>
        <div><strong class="number-font">{{ totalLikes }}</strong><span>获赞</span></div>
      </section>

      <!-- 发布器 -->
      <section class="mini-moments__composer animate-rise-3">
        <MomentComposer />
      </section>
    </div>

    <!-- 滚动区：仅动态列表，触顶下拉刷新、触底加载更多 -->
    <div ref="scrollRef" class="mini-moments__scroll">
    <!-- 触顶下拉刷新提示 -->
    <div class="mini-moments__pull" :class="{ 'is-refreshing': refreshing, 'is-ready': pullY >= PULL_THRESHOLD }" :style="{ height: `${refreshing ? 52 : pullY}px` }">
      <span class="mini-moments__pull-indicator" aria-hidden="true">↓</span>
      <span>{{ refreshing ? '正在刷新…' : pullY >= PULL_THRESHOLD ? '松开刷新' : '下拉刷新' }}</span>
    </div>

    <!-- 成员筛选条：点头像进来时只看该成员动态，可一键清除 -->
    <div v-if="filterMemberId" class="mini-moments__filter">
      <span>只看 <strong>{{ filterName }}</strong> 的动态（{{ sorted.length }}）</span>
      <button type="button" @click="filterMemberId = ''">查看全部 ×</button>
    </div>

    <!-- 动态流 -->
    <section class="mini-moments__list animate-rise-4">
      <EmptyState v-if="!sorted.length && !loadError" title="还没有动态" description="成为第一个分享家族新鲜事的人" glyph="✦" />
      <div v-if="!sorted.length && loadError" class="mini-moments__load-fail">
        <p>动态加载失败，请检查网络或稍后重试</p>
        <button type="button" @click="loadNextPage">重新加载</button>
      </div>
      <article v-for="moment in sorted" :key="moment.id" class="mini-moments__item">
        <div class="mini-moments__head">
          <AvatarBubble :name="authorName(moment)" :avatar="authorAvatar(moment)" :size="38" />
          <div class="mini-moments__head-info">
            <strong>{{ authorName(moment) }}</strong>
            <small>{{ moment.time }}</small>
          </div>
          <button
            v-if="canModerate"
            type="button"
            class="mini-moments__moderate"
            :class="{ 'is-hidden': isMomentHidden(moment.content) }"
            :disabled="moderatingId === moment.id"
            :aria-label="isMomentHidden(moment.content) ? '恢复展示这条动态' : '隐藏这条动态'"
            @click="toggleHidden(moment)"
          >
            {{ moderatingId === moment.id ? '…' : (isMomentHidden(moment.content) ? '显示' : '隐藏') }}
          </button>
          <button
            v-if="canDelete && isMine(moment)"
            type="button"
            class="mini-moments__del"
            aria-label="删除这条动态"
            @click="deleteTarget = { id: moment.id, content: moment.content }"
          >
            <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 6h18M8 6V4a1 1 0 0 1 1-1h6a1 1 0 0 1 1 1v2M19 6l-1 14a1 1 0 0 1-1 1H7a1 1 0 0 1-1-1L5 6M10 11v6M14 11v6" /></svg>
          </button>
        </div>
        <p v-if="moment.content" class="mini-moments__content">{{ moment.content }}</p>
        <!-- 图片九宫格：微信朋友圈式布局（1 张大图 / 2·4 张两列 / 3·5-9 张三列） -->
        <div v-if="moment.images.length" class="mini-moments__grid" :class="gridClass(moment.images.length)">
          <button
            v-for="(img, i) in moment.images.slice(0, 9)"
            :key="i"
            type="button"
            class="mini-moments__cell"
            :class="{ 'is-broken': brokenImages.has(img) }"
            :aria-label="`查看第 ${i + 1} 张图片`"
            @click="openViewer(moment.images, i)"
          >
            <img
              v-if="!brokenImages.has(img)"
              :src="img"
              :alt="`图片 ${i + 1}`"
              loading="lazy"
              @error="brokenImages.add(img)"
            />
            <span v-else class="mini-moments__img-fallback">图片加载失败</span>
          </button>
          <span v-if="moment.images.length > 9" class="mini-moments__more">+{{ moment.images.length - 9 }}</span>
        </div>
        <div class="mini-moments__actions">
          <button type="button" class="is-like" :class="{ 'is-liked': moment.likedByMe }" :aria-pressed="!!moment.likedByMe" @click="like(moment)">
            <svg viewBox="0 0 24 24" width="17" height="17" :fill="moment.likedByMe ? 'currentColor' : 'none'" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1.1-1.1a5.5 5.5 0 0 0-7.8 7.8l1.1 1.1L12 21l7.8-7.5 1.1-1.1a5.5 5.5 0 0 0-.1-7.8Z" /></svg>
            {{ moment.likes }}
          </button>
          <button type="button" :class="{ 'is-active': openComments[moment.id] }" @click="openComments[moment.id] = !openComments[moment.id]">
            <svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 11.5a8.5 8.5 0 0 1-8.5 8.5 8.4 8.4 0 0 1-4-.9L3 21l1.9-5.5a8.4 8.4 0 0 1-.9-4A8.5 8.5 0 0 1 12.5 3 8.5 8.5 0 0 1 21 11.5Z" /></svg>
            {{ moment.comments.length }}
          </button>
        </div>
        <div v-if="moment.comments.length || moment.likedBy.length || openComments[moment.id]" class="mini-moments__comments">
          <p v-if="moment.likedBy.length" class="is-likers">
            <svg viewBox="0 0 24 24" width="12" height="12" fill="currentColor" aria-hidden="true"><path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1.1-1.1a5.5 5.5 0 0 0-7.8 7.8l1.1 1.1L12 21l7.8-7.5 1.1-1.1a5.5 5.5 0 0 0-.1-7.8Z" /></svg>
            <span v-for="(name, li) in moment.likedBy" :key="li">{{ name }}<template v-if="li < moment.likedBy.length - 1">、</template></span>
          </p>
          <p v-for="(comment, index) in moment.comments" :key="index"><strong>{{ comment.name }}：</strong>{{ comment.text }}</p>
          <p v-if="openComments[moment.id] && !moment.comments.length" class="mini-moments__comments-empty">还没有评论，来说两句吧</p>
          <div v-if="openComments[moment.id]">
            <input v-model="commentDraft[moment.id]" placeholder="写下评论…" @keyup.enter="submitComment(moment.id)" />
            <button type="button" @click="submitComment(moment.id)">发送</button>
          </div>
        </div>
      </article>
      <!-- 触底加载更多：IntersectionObserver 观察此哨兵，进入视口即加载下一页 -->
      <div v-if="!filterMemberId && sorted.length" ref="sentinelRef" class="mini-moments__sentinel">
        <template v-if="loadingMore"><span class="mini-moments__spin" aria-hidden="true" />加载中…</template>
        <button v-else-if="loadError" type="button" @click="loadNextPage">加载失败，点击重试</button>
        <span v-else-if="hasMore">上拉加载更多</span>
        <span v-else>— 没有更多了 —</span>
      </div>
    </section>
    </div>

    <!-- 删除动态确认弹窗 -->
    <div v-if="deleteTarget" class="mini-moments__overlay" @click.self="deleteTarget = null">
      <section class="mini-moments__modal">
        <h2>删除这条动态？</h2>
        <p class="mini-moments__modal-note is-danger">删除后动态及其点赞、评论将无法恢复，请确认后继续。</p>
        <p v-if="deleteTarget.content" class="mini-moments__modal-quote">{{ deleteTarget.content }}</p>
        <footer class="mini-moments__modal-foot">
          <button type="button" class="is-cancel" :disabled="deleting" @click="deleteTarget = null">取消</button>
          <button type="button" class="is-danger-btn" :disabled="deleting" @click="confirmDelete">{{ deleting ? '删除中…' : '确认删除' }}</button>
        </footer>
      </section>
    </div>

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
.mini-moments {
  // 整页锁高为视口可见区（扣除底部 TabBar + 安全区），页面本身不滚动。
  // 固定区（页头 + 发布器）不参与滚动；仅 __scroll 内部滚动。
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

  // 固定区：页头 + 发布器，不收缩不滚动
  &__fixed { flex: 0 0 auto; }

  // 唯一滚动区：封面 / KPI / 动态列表
  &__scroll {
    flex: 1;
    min-height: 0;
    overflow-y: auto;
    overscroll-behavior: contain;
    -webkit-overflow-scrolling: touch;
    padding-bottom: $sp-6;
  }

  // —— 触顶下拉刷新 ——
  &__pull {
    @include flex-center;
    gap: $sp-2;
    overflow: hidden;
    color: $text-muted;
    font-size: $fs-xs;
    transition: height .2s $ease-out;
    &.is-ready { color: $brand-purple; }
    &.is-refreshing { color: $brand-purple; }
  }
  &__pull-indicator { display: inline-block; font-size: 16px; line-height: 1; transition: transform .2s $ease-out; .is-ready & { transform: rotate(180deg); } .is-refreshing & { animation: spin .8s linear infinite; } }

  &__load-fail { @include flex-center; flex-direction: column; gap: $sp-3; padding: $sp-10 $sp-4; text-align: center;
    p { font-size: $fs-sm; color: $text-muted; }
    button { padding: 8px 20px; border-radius: $radius-pill; background: rgba($brand-purple, .1); color: $brand-purple; font-size: $fs-xs; font-weight: $fw-semibold; @include pressable; }
  }

  // —— 触底加载哨兵 ——
  &__sentinel {
    @include flex-center;
    gap: $sp-2;
    min-height: 48px;
    padding: $sp-4 0;
    color: $text-muted;
    font-size: $fs-xs;
    button { color: $brand-purple; font-size: $fs-xs; font-weight: $fw-semibold; @include pressable; }
  }
  &__spin { width: 13px; height: 13px; border: 2px solid $ink-200; border-top-color: $brand-purple; border-radius: 50%; animation: spin .7s linear infinite; }

  // —— 成员筛选条 ——
  &__filter { @include flex-between; margin: $section-gap $sp-4 0; padding: $sp-2 $sp-3; border-radius: $radius-md; background: rgba($brand-accent, .08); font-size: 12px; color: $text-secondary;
    strong { color: $brand-purple; font-weight: $fw-semibold; }
    button { color: $brand-purple; font-size: 12px; font-weight: $fw-semibold; @include pressable; }
  }

  // —— 家族封面 ——
  &__cover { @include brand-hero; position: relative; @include flex-center; justify-content: space-between; margin: $section-gap $sp-4 0; padding: $sp-4; border-radius: $radius-xl; box-shadow: 0 12px 32px rgba($brand-purple-700, .26); overflow: hidden; }
  &__cover-glow { position: absolute; width: 160px; height: 160px; top: -70px; right: -40px; border-radius: 50%; background: radial-gradient(circle, rgba($brand-purple-300, .5), transparent 68%); filter: blur(6px); animation: drift 10s $ease-in-out infinite; }
  &__cover-info { position: relative; z-index: 1; display: flex; flex-direction: column; gap: 4px; span { font-size: 12px; letter-spacing: 1px; color: rgba($brand-yellow, .9); } strong { @include title-font; font-size: 16px; color: $text-inverse; } }
  > :deep(.avatar-bubble) { position: relative; z-index: 1; }

  // —— KPI ——
  &__kpis { display: grid; grid-template-columns: repeat(4, 1fr); gap: $sp-2; padding: $section-gap $sp-4 0; > div { @include flex-center; flex-direction: column; gap: 4px; padding: $sp-3 0; border-radius: $radius-md; background: $card-white; box-shadow: $shadow-sm; strong { font-size: 17px; color: $brand-purple; } span { font-size: 11px; color: $text-muted; } } }

  // —— 发布器（固定区顶部）：贴页头，下方留细缝与滚动区分隔 ——
  &__composer { margin: $sp-2 $sp-4 $sp-2; padding: $sp-3; @include card-elevated; @include tablet-up { margin: $sp-3 $sp-6 $sp-2; } }

  // —— 动态流 ——
  &__list { padding: $section-gap $sp-4 0; display: grid; gap: $sp-3; }
  &__item { @include card-elevated; padding: $sp-4; }
  &__head { @include flex-center; justify-content: flex-start; gap: $sp-3; }
  &__head-info { flex: 1; display: flex; flex-direction: column; gap: 2px; strong { font-size: 13px; color: $text-primary; font-weight: 600; } small { color: $text-muted; font-size: 12px; } }
  &__del { @include flex-center; flex-shrink: 0; width: 30px; height: 30px; border-radius: $radius-sm; color: $text-muted; @include pressable; &:hover { color: $color-danger; background: rgba($color-danger, .08); } }
  &__moderate { flex-shrink: 0; min-width: 40px; height: 30px; padding: 0 8px; border-radius: $radius-pill; background: rgba($color-danger, .1); color: $color-danger; font-size: 12px; @include pressable; &:disabled { opacity: .5; } &.is-hidden { background: rgba($brand-purple, .1); color: $brand-purple; } }
  &__content { margin: $sp-3 0; font-size: 13px; line-height: $lh-relaxed; color: $text-primary; white-space: pre-wrap; }

  // —— 图片九宫格（微信朋友圈式）——
  // 关键：每个格子是独立容器，用 aspect-ratio 撑出高度；img 绝对定位填满。
  // 旧写法 img{height:100%} + aspect-ratio 在 grid 内形成高度循环依赖，部分浏览器算成 0 高导致图不显示。
  &__grid { position: relative; display: grid; gap: 4px; margin: $sp-3 0; border-radius: $radius-md; overflow: hidden;
    // 单张图：按原始比例完整显示（如榜单长图），不裁切内容；max-height 防止超高图撑破页面
    &.is-1 { grid-template-columns: 1fr; max-width: 260px;
      .mini-moments__cell { aspect-ratio: auto; height: auto; background: transparent;
        img { position: static; display: block; width: 100%; height: auto; max-height: 360px; object-fit: contain; border-radius: $radius-sm; }
        &.is-broken { min-height: 96px; background: $ink-50; border-radius: $radius-sm; }
      }
    }
    &.is-2, &.is-4 { grid-template-columns: repeat(2, 1fr); max-width: 340px; }
    &.is-many { grid-template-columns: repeat(3, 1fr); }
  }
  &__cell { position: relative; display: block; width: 100%; aspect-ratio: 1; overflow: hidden; border-radius: $radius-sm; background: $ink-50; @include pressable(1);
    img { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; }
    &.is-broken { @include flex-center; }
  }
  &__img-fallback { font-size: 11px; color: $text-muted; text-align: center; padding: $sp-2; }
  &__more { @include flex-center; position: absolute; right: 4px; bottom: 4px; min-width: 32px; height: 32px; padding: 0 $sp-2; border-radius: $radius-sm; background: rgba($ink-900, .62); color: $text-inverse; font-size: 12px; font-weight: 600; pointer-events: none; }

  &__actions { @include flex-center; justify-content: flex-start; gap: $sp-2; padding-top: $sp-3; border-top: 1px solid $border-color;
    button { @include flex-center; gap: 6px; min-width: 64px; height: 32px; padding: 0 $sp-3; border: 1px solid $border-color; border-radius: $radius-pill; background: $card-white; color: $text-secondary; font-size: 12px; @include pressable(.96); transition: color .15s, background .15s, border-color .15s;
      &.is-like.is-liked { color: $color-danger; background: rgba($color-danger, .1); border-color: rgba($color-danger, .3); }
      &.is-active { color: $brand-purple; background: rgba($brand-purple, .1); border-color: rgba($brand-purple, .3); }
    }
  }

  &__comments { margin-top: $sp-3; padding: $sp-3; border-radius: $radius-md; background: $ink-50; p { font-size: 11px; color: $text-secondary; padding: 3px 0; line-height: 1.5; strong { color: $brand-purple; font-weight: 500; } } &-empty { color: $text-muted !important; } p.is-likers { @include flex-center; justify-content: flex-start; flex-wrap: wrap; gap: 0 4px; padding: 0; margin: 0; line-height: 1; min-height: 14px; color: $brand-purple; font-weight: $fw-medium; transform: translateY(-1px); svg { flex-shrink: 0; width: 12px; height: 12px; color: $color-danger; } } > div { @include flex-center; gap: $sp-2; margin-top: $sp-2; input { flex: 1; padding: 8px 10px; border: 1px solid $border-color; border-radius: $radius-sm; font-size: 11px; background: $card-white; &:focus { border-color: $brand-purple; } } button { color: $brand-purple; font-size: 11px; font-weight: 600; @include pressable; } } }

  // —— 删除确认弹窗 ——
  &__overlay { position: fixed; inset: 0; z-index: 100; @include flex-center; padding: $sp-4; background: rgba($ink-800, .5); }
  &__modal { width: 100%; max-width: 340px; padding: $sp-5; border-radius: $radius-lg; background: $card-white; box-shadow: $shadow-elev;
    h2 { @include title-font; font-size: 17px; color: $text-primary; margin-bottom: $sp-3; }
  }
  &__modal-note { font-size: 11px; color: $text-muted; line-height: 1.6; margin-bottom: $sp-3; &.is-danger { color: $color-danger; } }
  &__modal-quote { font-size: 12px; color: $text-secondary; line-height: 1.5; padding: $sp-2 $sp-3; margin-bottom: $sp-2; border-radius: $radius-sm; background: $ink-50; display: -webkit-box; -webkit-line-clamp: 3; -webkit-box-orient: vertical; overflow: hidden; }
  &__modal-foot { display: flex; gap: $sp-2; margin-top: $sp-5;
    button { flex: 1; padding: 10px; border-radius: $radius-md; font-size: 12px; font-weight: 600; @include pressable;
      &.is-cancel { background: $ink-50; color: $text-secondary; }
      &.is-danger-btn { background: $color-danger; color: $text-inverse; }
      &:disabled { opacity: .5; }
    }
  }
}

@keyframes spin { to { transform: rotate(360deg); } }

// —— 平板适配（≥720px）：双栏动态流 + 放大 KPI/封面 ——
@include tablet-up {
  .mini-moments {
    &__cover { margin: $section-gap-lg $sp-6 0; padding: $sp-6; }
    &__cover-info strong { font-size: 22px; }
    &__cover-info span { font-size: 12px; }
    &__kpis { grid-template-columns: repeat(4, 1fr); gap: $sp-4; padding: $section-gap-lg $sp-6 0; > div { padding: $sp-5 0; strong { font-size: 24px; } span { font-size: 11px; } } }
    &__composer { margin: $section-gap-lg $sp-6 0; padding: $sp-5; }
    // 动态流双栏
    &__list { grid-template-columns: repeat(2, minmax(0, 1fr)); gap: $sp-4; padding: $section-gap-lg $sp-6 0; align-items: start; }
    &__item { padding: $sp-5; }
    &__head-info strong { font-size: 15px; } &__head-info small { font-size: 11px; }
    &__content { font-size: 14px; }
    &__actions button { font-size: 13px; }
  }
}
</style>
