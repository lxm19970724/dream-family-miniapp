<script setup lang="ts">
/** 小程序 · 家族成员名册（家族管理视角，只读）：搜索 + 角色筛选，复用后端 members 权限 */
import { computed, onMounted, ref } from 'vue'
import MiniHeader from '@/components/MiniHeader.vue'
import AvatarBubble from '@/components/AvatarBubble.vue'
import EmptyState from '@/components/EmptyState.vue'
import StatusTag from '@/components/StatusTag.vue'
import { getManageableMembers } from '@/services/pointsAdmin'
import type { Member, FamilyRole } from '@/types'

const members = ref<Member[]>([])
const loading = ref(true)
const loadError = ref('')
const keyword = ref('')
const roleFilter = ref<'全部' | FamilyRole>('全部')

onMounted(async () => {
  try {
    members.value = await getManageableMembers()
  } catch (e) {
    loadError.value = e instanceof Error ? e.message : '成员列表加载失败'
  } finally {
    loading.value = false
  }
})

const ROLE_LABEL: Record<FamilyRole, string> = { leader: '族长', vice: '副族长', elder: '长老', member: '成员' }
const ROLE_TONE: Record<FamilyRole, string> = { leader: 'coral', vice: 'purple', elder: 'blue', member: 'gray' }

// 与 PC 端 members 页一致：管理身份在前，荣誉身份（豪杰/精英/新锐）其次，普通成员最后。
// 荣誉身份的 role 仍是 member，展示身份由 title 决定，排序取 title 优先、role 兜底。
const HONORARY = ['豪杰', '精英', '新锐']
const MANAGEMENT = ['族长', '副族长', '长老']
function identityOf(m: Member): string { return m.title || ROLE_LABEL[m.role] }
function identityRank(m: Member): number {
  const identity = identityOf(m)
  const mgmt = MANAGEMENT.indexOf(identity)
  if (mgmt >= 0) return mgmt
  const honorary = HONORARY.indexOf(identity)
  if (honorary >= 0) return MANAGEMENT.length + honorary
  return MANAGEMENT.length + HONORARY.length
}

const filtered = computed(() => members.value
  .filter((m) => {
    if (roleFilter.value !== '全部' && m.role !== roleFilter.value) return false
    if (keyword.value.trim()) {
      const kw = keyword.value.trim().toLowerCase()
      return `${m.name}${m.account}${m.title}`.toLowerCase().includes(kw)
    }
    return true
  })
  .sort((a, b) => {
    // 在职优先 → 身份优先级 →  nickname 稳定次序
    const activeDiff = (a.status === 'active' ? 0 : 1) - (b.status === 'active' ? 0 : 1)
    if (activeDiff) return activeDiff
    const rankDiff = identityRank(a) - identityRank(b)
    if (rankDiff) return rankDiff
    return a.name.localeCompare(b.name, 'zh-CN')
  }))
const counts = computed(() => ({
  total: members.value.length,
  active: members.value.filter((m) => m.status === 'active').length,
  managers: members.value.filter((m) => m.role !== 'member').length,
}))
function regionOf(m: Member): string {
  return [m.province, m.city].filter(Boolean).join(' · ') || '—'
}
</script>

<template>
  <main class="mini-members">
    <MiniHeader title="家族成员" subtitle="家族管理 · 成员名册（只读）" back />

    <section class="mini-members__stats animate-rise-1">
      <div><span>总人数</span><strong class="number-font">{{ counts.total }}</strong></div>
      <div><span>在职</span><strong class="number-font">{{ counts.active }}</strong></div>
      <div><span>管理团队</span><strong class="number-font">{{ counts.managers }}</strong></div>
    </section>

    <!-- 筛选区固定，仅成员列表滚动 -->
    <section class="mini-members__panel animate-rise-2">
      <div class="mini-members__filters">
        <button
          v-for="r in (['全部', 'leader', 'vice', 'elder', 'member'] as const)"
          :key="r"
          type="button"
          :class="{ 'is-active': roleFilter === r }"
          @click="roleFilter = r"
        >{{ r === '全部' ? r : ROLE_LABEL[r] }}</button>
      </div>
      <input v-model="keyword" type="search" placeholder="搜索昵称 / UID / 称号" class="mini-members__search" />
    </section>

    <div class="mini-members__scroll">
      <section class="mini-members__list">
        <p v-if="loading" class="mini-members__state">正在加载成员名册…</p>
        <p v-else-if="loadError" class="mini-members__state is-error">{{ loadError }}</p>
        <EmptyState v-else-if="!filtered.length" title="没有匹配的成员" description="换个关键词或筛选条件试试" glyph="◈" />

        <article v-for="m in filtered" :key="m.id" class="mini-members__item">
          <AvatarBubble :name="m.name" :avatar="m.avatar" :size="42" />
          <div class="mini-members__info">
            <div class="mini-members__head">
              <strong>{{ m.name }}</strong>
              <StatusTag
                :value="ROLE_TONE[m.role] === 'gray' ? 'off' : 'on'"
                :label="identityOf(m)"
                :tone="(HONORARY.includes(m.title) ? 'yellow' : ROLE_TONE[m.role]) as 'coral' | 'purple' | 'blue' | 'yellow' | 'gray'"
              />
            </div>
            <p class="number-font">UID {{ m.account }}</p>
            <p v-if="m.title && HONORARY.includes(m.title)" class="mini-members__title">家族荣誉身份</p>
            <p class="mini-members__meta">{{ regionOf(m) }}<template v-if="m.team"> · {{ m.team }}</template></p>
          </div>
        </article>
      </section>
    </div>
  </main>
</template>

<style scoped lang="scss">
.mini-members {
  // 固定视口高度：统计 + 筛选固定，仅成员列表在独立容器内滚动
  display: flex;
  flex-direction: column;
  height: calc(100vh - 64px - #{$safe-bottom});
  overflow: hidden;
  @include tablet-up { height: calc(100vh - 80px - #{$safe-bottom}); }
  @media (min-width: $bp-tablet) and (max-height: 500px) { height: calc(100vh - 64px - #{$safe-bottom}); }
  > * { flex-shrink: 0; }
  &__scroll { flex: 1; min-height: 0; overflow-y: auto; -webkit-overflow-scrolling: touch; padding-bottom: $sp-6; }
  &__stats { display: grid; grid-template-columns: repeat(3, 1fr); gap: $sp-2; padding: $section-gap $sp-4 0;
    > div { @include flex-center; flex-direction: column; gap: 4px; padding: $sp-3 0; border-radius: $radius-md; background: $card-white; box-shadow: $shadow-sm;
      span { font-size: 11px; color: $text-muted; } strong { font-size: 18px; color: $color-primary; } }
    @include tablet-up { padding: $section-gap-lg $sp-6 0; strong { font-size: 22px; } }
  }
  &__panel { margin: $section-gap $sp-4 0; padding: $sp-3 $sp-4 0; border-radius: $radius-lg; background: $card-white; box-shadow: $shadow-sm;
    @include tablet-up { margin: $section-gap-lg $sp-6 0; padding: $sp-4 $sp-5 0; }
  }
  &__list { margin: $sp-2 $sp-4 0; padding: 0 $sp-4 $sp-4; border-radius: 0 0 $radius-lg $radius-lg; background: $card-white;
    @include tablet-up { margin: $sp-2 $sp-6 0; padding: 0 $sp-5 $sp-5; }
  }
  &__filters { display: flex; gap: $sp-2; flex-wrap: wrap;
    button { padding: 5px 12px; border-radius: $radius-pill; background: $ink-50; color: $text-secondary; font-size: 11px; &.is-active { background: $grad-brand; color: $text-inverse; font-weight: 600; } }
  }
  &__search { width: 100%; padding: 8px 11px; border: 1px solid $border-color; border-radius: $radius-md; background: $ink-50; font-size: 12px; &:focus { border-color: $brand-purple; } }
  &__state { padding: $sp-8 $sp-4; text-align: center; color: $text-muted; font-size: 12px; &.is-error { color: $color-danger; } }
  &__item { @include flex-center; justify-content: flex-start; gap: $sp-3; padding: $sp-3 0; border-bottom: 1px solid $border-color; &:last-child { border-bottom: none; padding-bottom: 0; } }
  &__info { flex: 1; min-width: 0; }
  &__head { @include flex-between; gap: $sp-2; strong { font-size: 13px; color: $text-primary; font-weight: 600; @include ellipsis; } }
  &__info p { margin: 4px 0 0; font-size: 11px; color: $text-muted; }
  &__title { color: $text-secondary !important; }
  &__meta { @include ellipsis; }
}
</style>
