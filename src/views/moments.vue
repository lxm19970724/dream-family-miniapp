<script setup lang="ts">
/** 小程序 · 家族动态（v3）：家族封面 + KPI + 图文发布 + 九宫格 + 大图预览 + 点赞评论（对齐 PC my-moments） */
import { computed, reactive, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import MiniHeader from '@/components/MiniHeader.vue'
import AvatarBubble from '@/components/AvatarBubble.vue'
import EmptyState from '@/components/EmptyState.vue'
import MomentComposer from '@/components/MomentComposer.vue'
import ImageViewer from '@/components/ImageViewer.vue'
import { useDemo } from '@/stores/demo'
import { useSession } from '@/stores/session'
import { commentMoment, deleteMyMoment, likeMoment, isLiked, likedVersion } from '@/services/content'
import { can } from '@/stores/session'
import { notify } from '@/composables/toast'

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

const sorted = computed(() => [...demo.moments]
  .filter((m) => !filterMemberId.value || m.memberId === filterMemberId.value)
  .sort((a, b) => b.time.localeCompare(a.time)))
const totalLikes = computed(() => demo.moments.reduce((s, m) => s + m.likes, 0))
const myCount = computed(() => demo.moments.filter((m) => m.memberId === session.memberId).length)
const imageCount = computed(() => demo.moments.reduce((s, m) => s + m.images.length, 0))

function nameOf(memberId: string): string {
  if (memberId === session.memberId) return session.name || '我'
  return demo.members.find((item) => item.id === memberId)?.name ?? memberId
}
function gridClass(length: number): string {
  if (length === 1) return 'is-1'
  if (length === 2) return 'is-2'
  if (length === 4) return 'is-4'
  return 'is-many'
}
function openViewer(images: string[], index: number): void { viewer.value = { images, index } }

function likedByMe(moment: { id: string }): boolean {
  void likedVersion.value
  return isLiked(moment.id, session.memberId)
}
async function like(id: string): Promise<void> {
  const result = await likeMoment(id)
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
  <main class="mini-moments">
    <MiniHeader title="家族动态" subtitle="来自家族成员的最新分享" back />

    <!-- 成员筛选条：点头像进来时只看该成员动态，可一键清除 -->
    <div v-if="filterMemberId" class="mini-moments__filter">
      <span>只看 <strong>{{ filterName }}</strong> 的动态（{{ sorted.length }}）</span>
      <button type="button" @click="filterMemberId = ''">查看全部 ×</button>
    </div>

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
      <div><strong class="number-font">{{ demo.moments.length }}</strong><span>动态总数</span></div>
      <div><strong class="number-font">{{ myCount }}</strong><span>我的动态</span></div>
      <div><strong class="number-font">{{ imageCount }}</strong><span>图片</span></div>
      <div><strong class="number-font">{{ totalLikes }}</strong><span>获赞</span></div>
    </section>

    <!-- 发布器 -->
    <section class="mini-moments__composer animate-rise-3">
      <MomentComposer />
    </section>

    <!-- 动态流 -->
    <section class="mini-moments__list animate-rise-4">
      <EmptyState v-if="!sorted.length" title="还没有动态" description="成为第一个分享家族新鲜事的人" glyph="✦" />
      <article v-for="moment in sorted" :key="moment.id" class="mini-moments__item">
        <div class="mini-moments__head">
          <AvatarBubble :name="nameOf(moment.memberId)" :avatar="moment.memberId === session.memberId ? session.avatar : ''" :size="38" />
          <div class="mini-moments__head-info">
            <strong>{{ nameOf(moment.memberId) }}</strong>
            <small>{{ moment.time }}</small>
          </div>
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
          <button type="button" class="is-like" :class="{ 'is-liked': likedByMe(moment) }" :aria-pressed="likedByMe(moment)" @click="like(moment.id)">
            <svg viewBox="0 0 24 24" width="17" height="17" :fill="likedByMe(moment) ? 'currentColor' : 'none'" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1.1-1.1a5.5 5.5 0 0 0-7.8 7.8l1.1 1.1L12 21l7.8-7.5 1.1-1.1a5.5 5.5 0 0 0-.1-7.8Z" /></svg>
            {{ moment.likes }}
          </button>
          <button type="button" :class="{ 'is-active': openComments[moment.id] }" @click="openComments[moment.id] = !openComments[moment.id]">
            <svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 11.5a8.5 8.5 0 0 1-8.5 8.5 8.4 8.4 0 0 1-4-.9L3 21l1.9-5.5a8.4 8.4 0 0 1-.9-4A8.5 8.5 0 0 1 12.5 3 8.5 8.5 0 0 1 21 11.5Z" /></svg>
            {{ moment.comments.length }}
          </button>
        </div>
        <div v-if="openComments[moment.id]" class="mini-moments__comments">
          <p v-for="(comment, index) in moment.comments" :key="index"><strong>{{ comment.name }}：</strong>{{ comment.text }}</p>
          <p v-if="!moment.comments.length" class="mini-moments__comments-empty">还没有评论，来说两句吧</p>
          <div>
            <input v-model="commentDraft[moment.id]" placeholder="写下评论…" @keyup.enter="submitComment(moment.id)" />
            <button type="button" @click="submitComment(moment.id)">发送</button>
          </div>
        </div>
      </article>
    </section>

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
  padding-bottom: $sp-6;

  // —— 成员筛选条 ——
  &__filter { @include flex-between; margin: $sp-4 $sp-4 0; padding: $sp-2 $sp-3; border-radius: $radius-md; background: rgba($brand-accent, .08); font-size: 12px; color: $text-secondary;
    strong { color: $brand-purple; font-weight: $fw-semibold; }
    button { color: $brand-purple; font-size: 12px; font-weight: $fw-semibold; @include pressable; }
  }

  // —— 家族封面 ——
  &__cover { @include brand-hero; position: relative; @include flex-center; justify-content: space-between; margin: $sp-4 $sp-4 0; padding: $sp-4; border-radius: $radius-xl; box-shadow: 0 12px 32px rgba($brand-purple-700, .26); overflow: hidden; }
  &__cover-glow { position: absolute; width: 160px; height: 160px; top: -70px; right: -40px; border-radius: 50%; background: radial-gradient(circle, rgba($brand-purple-300, .5), transparent 68%); filter: blur(6px); animation: drift 10s $ease-in-out infinite; }
  &__cover-info { position: relative; z-index: 1; display: flex; flex-direction: column; gap: 4px; span { font-size: 12px; letter-spacing: 1px; color: rgba($brand-yellow, .9); } strong { @include title-font; font-size: 16px; color: $text-inverse; } }
  > :deep(.avatar-bubble) { position: relative; z-index: 1; }

  // —— KPI ——
  &__kpis { display: grid; grid-template-columns: repeat(4, 1fr); gap: $sp-2; padding: $sp-4 $sp-4 0; > div { @include flex-center; flex-direction: column; gap: 4px; padding: $sp-3 0; border-radius: $radius-md; background: $card-white; box-shadow: $shadow-sm; strong { font-size: 17px; color: $brand-purple; } span { font-size: 11px; color: $text-muted; } } }

  // —— 发布器 ——
  &__composer { margin: $sp-4 $sp-4 0; padding: $sp-3; @include card-elevated; }

  // —— 动态流 ——
  &__list { padding: $sp-4 $sp-4 0; display: grid; gap: $sp-3; }
  &__item { @include card-elevated; padding: $sp-4; }
  &__head { @include flex-center; justify-content: flex-start; gap: $sp-3; }
  &__head-info { flex: 1; display: flex; flex-direction: column; gap: 2px; strong { font-size: 13px; color: $text-primary; font-weight: 600; } small { color: $text-muted; font-size: 12px; } }
  &__del { @include flex-center; flex-shrink: 0; width: 30px; height: 30px; border-radius: $radius-sm; color: $text-muted; @include pressable; &:hover { color: $color-danger; background: rgba($color-danger, .08); } }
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

  &__comments { margin-top: $sp-3; padding: $sp-3; border-radius: $radius-md; background: $ink-50; p { font-size: 11px; color: $text-secondary; padding: 3px 0; line-height: 1.5; strong { color: $brand-purple; font-weight: 500; } } &-empty { color: $text-muted !important; } > div { @include flex-center; gap: $sp-2; margin-top: $sp-2; input { flex: 1; padding: 8px 10px; border: 1px solid $border-color; border-radius: $radius-sm; font-size: 11px; background: $card-white; &:focus { border-color: $brand-purple; } } button { color: $brand-purple; font-size: 11px; font-weight: 600; @include pressable; } } }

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

// —— 平板适配（≥720px）：双栏动态流 + 放大 KPI/封面 ——
@include tablet-up {
  .mini-moments {
    &__cover { margin: $sp-6 $sp-6 0; padding: $sp-6; }
    &__cover-info strong { font-size: 22px; }
    &__cover-info span { font-size: 12px; }
    &__kpis { grid-template-columns: repeat(4, 1fr); gap: $sp-4; padding: $sp-6 $sp-6 0; > div { padding: $sp-5 0; strong { font-size: 24px; } span { font-size: 11px; } } }
    &__composer { margin: $sp-5 $sp-6 0; padding: $sp-5; }
    // 动态流双栏
    &__list { grid-template-columns: repeat(2, minmax(0, 1fr)); gap: $sp-4; padding: $sp-5 $sp-6 0; align-items: start; }
    &__item { padding: $sp-5; }
    &__head-info strong { font-size: 15px; } &__head-info small { font-size: 11px; }
    &__content { font-size: 14px; }
    &__actions button { font-size: 13px; }
  }
}
</style>
