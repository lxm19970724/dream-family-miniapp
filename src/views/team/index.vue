<script setup lang="ts">
/** 小程序 · 深渊队伍：家族管理看全队伍（标记我的队伍 + 增删改/分配成员/设队长），成员看自己的队伍 */
import { computed, onMounted, ref } from 'vue'
import MiniHeader from '@/components/MiniHeader.vue'
import AvatarBubble from '@/components/AvatarBubble.vue'
import EmptyState from '@/components/EmptyState.vue'
import StatusTag from '@/components/StatusTag.vue'
import { can, useSession } from '@/stores/session'
import {
  getMyTeam, getAllTeams, createTeam, updateTeam, deleteTeam,
  assignTeamMembers, clearTeamMembers, setTeamCaptain, defaultCaptainNotice,
} from '@/services/member'
import { getManageableMembers } from '@/services/pointsAdmin'
import { notify } from '@/composables/toast'
import type { TeamView, Member } from '@/types'

const session = useSession()
/** 家族管理持 abyss 权限（/abyss/teams require('abyss')），成员无该权限走 my-team */
const isManager = computed(() => can('abyss', session))
const TEAM_LIMIT = 10

const team = ref<TeamView | null>(null)          // 成员视角：我的队伍
const teams = ref<TeamView[]>([])                // 管理视角：全家族队伍
const myTeamId = ref('')                         // 管理视角：我所在队伍 id（来自 /abyss/my-team）
const allMembers = ref<Member[]>([])             // 管理视角：全家族成员（分配成员用）
const expandedId = ref('')
const loading = ref(true)
const busy = ref(false)

onMounted(async () => {
  try {
    if (isManager.value) {
      // my-team 不鉴权，管理角色同样能取到自己的队伍归属
      const [list, mine, roster] = await Promise.all([
        getAllTeams(),
        getMyTeam().catch(() => null),
        getManageableMembers().catch(() => []),
      ])
      myTeamId.value = mine?.id ?? ''
      teams.value = sortWithMine(list)
      allMembers.value = roster
    } else {
      team.value = await getMyTeam()
    }
  } catch {
    team.value = null
    teams.value = []
  } finally {
    loading.value = false
  }
})

function sortWithMine(list: TeamView[]): TeamView[] {
  return [...list].sort((a, b) => {
    if (a.id === myTeamId.value) return -1
    if (b.id === myTeamId.value) return 1
    return 0
  })
}
async function reloadTeams(): Promise<void> {
  const [list, mine] = await Promise.all([getAllTeams(), getMyTeam().catch(() => null)])
  myTeamId.value = mine?.id ?? ''
  teams.value = sortWithMine(list)
}
async function reloadMyTeam(): Promise<void> {
  team.value = await getMyTeam()
}

const members = computed(() => team.value?.members ?? [])
/** 成员视角：当前登录人是否为本队队长（用于放行「转让队长」入口） */
const iAmCaptain = computed(() => {
  const c = team.value?.captain
  if (!c) return false
  return !!(session.memberId && c.id === session.memberId)
    || !!(session.account && c.account === session.account)
})
const totalMembers = computed(() => teams.value.reduce((sum, t) => sum + t.count, 0))
/** 队伍是排班表：统计待补员队伍数（未满 10 人），无「出勤」概念 */
const understaffed = computed(() => teams.value.filter((t) => t.count < TEAM_LIMIT).length)
function toggle(id: string): void { expandedId.value = expandedId.value === id ? '' : id }

/** ===== 新增 / 改名弹窗 ===== */
const formOpen = ref(false)
const editingId = ref('')
const formName = ref('')
const formNote = ref('')
function openCreate(): void {
  editingId.value = ''
  formName.value = ''
  formNote.value = ''
  formOpen.value = true
}
function openEdit(t: TeamView): void {
  editingId.value = t.id
  formName.value = t.name
  formNote.value = t.note
  formOpen.value = true
}
async function saveForm(): Promise<void> {
  const name = formName.value.trim()
  if (!name) return notify('请填写队伍名称', 'error')
  busy.value = true
  try {
    if (editingId.value) {
      await updateTeam(editingId.value, name, formNote.value.trim())
      notify('队伍已更新', 'success')
    } else {
      await createTeam(name, formNote.value.trim())
      notify('队伍已新增', 'success')
    }
    formOpen.value = false
    await reloadTeams()
  } catch (e) {
    notify(e instanceof Error ? e.message : '保存失败', 'error')
  } finally {
    busy.value = false
  }
}

/** ===== 删除确认：后端会清空该队成员的队伍归属 ===== */
const deleteTarget = ref<TeamView | null>(null)
async function confirmDelete(): Promise<void> {
  if (!deleteTarget.value) return
  busy.value = true
  try {
    const res = await deleteTeam(deleteTarget.value.id)
    notify(res.message || '队伍已删除', res.ok ? 'success' : 'error')
    if (res.ok) {
      deleteTarget.value = null
      expandedId.value = ''
      await reloadTeams()
    }
  } catch (e) {
    notify(e instanceof Error ? e.message : '删除失败', 'error')
  } finally {
    busy.value = false
  }
}

/** ===== 清空成员确认：保留队伍，仅移除全部成员的归属与队长标记 ===== */
const clearTarget = ref<TeamView | null>(null)
async function confirmClear(): Promise<void> {
  if (!clearTarget.value) return
  busy.value = true
  try {
    const res = await clearTeamMembers(clearTarget.value.id)
    notify(res.message || '已清空成员', res.ok ? 'success' : 'error')
    if (res.ok) {
      clearTarget.value = null
      await reloadTeams()
    }
  } catch (e) {
    notify(e instanceof Error ? e.message : '清空失败', 'error')
  } finally {
    busy.value = false
  }
}

/** ===== 分配成员弹窗：已归属其他队伍的成员不可选，每队上限 10 ===== */
const pickerOpen = ref(false)
const pickerTeam = ref<TeamView | null>(null)
const selectedIds = ref<string[]>([])
function openPicker(t: TeamView): void {
  pickerTeam.value = t
  selectedIds.value = t.members.map((m) => m.id)
  pickerOpen.value = true
}
function takenByOther(m: Member): boolean {
  return Boolean(m.team && pickerTeam.value && m.team !== pickerTeam.value.id)
}
function togglePick(id: string, taken: boolean): void {
  if (taken) return
  const i = selectedIds.value.indexOf(id)
  if (i >= 0) selectedIds.value.splice(i, 1)
  else if (selectedIds.value.length < TEAM_LIMIT) selectedIds.value.push(id)
  else notify(`每队最多 ${TEAM_LIMIT} 人`, 'error')
}
async function saveMembers(): Promise<void> {
  if (!pickerTeam.value) return
  busy.value = true
  try {
    const res = await assignTeamMembers(pickerTeam.value.id, selectedIds.value)
    notify(res.message || '成员已分配', res.ok ? 'success' : 'error')
    if (res.ok) {
      pickerOpen.value = false
      await reloadTeams()
    }
  } catch (e) {
    notify(e instanceof Error ? e.message : '分配失败', 'error')
  } finally {
    busy.value = false
  }
}

/** ===== 设队长：真实变动会发「仅本队可见」公告，标题/内容可改 ===== */
interface CaptainTarget { team: TeamView; memberId: string; name: string; transfer: boolean }
const captainTarget = ref<CaptainTarget | null>(null)
const noticeTitle = ref('')
const noticeContent = ref('')
function openCaptain(t: TeamView, memberId: string, name: string, transfer = false): void {
  captainTarget.value = { team: t, memberId, name, transfer }
  noticeTitle.value = '深渊队伍队长调整'
  noticeContent.value = defaultCaptainNotice(t.name, name)
}
async function confirmCaptain(): Promise<void> {
  if (!captainTarget.value) return
  busy.value = true
  try {
    const res = await setTeamCaptain(
      captainTarget.value.team.id, captainTarget.value.memberId,
      noticeTitle.value.trim() || '深渊队伍队长调整', noticeContent.value.trim(),
    )
    notify(res.message || '队长已设置', res.ok ? 'success' : 'error')
    if (res.ok) {
      captainTarget.value = null
      if (isManager.value) await reloadTeams()
      else await reloadMyTeam()
    }
  } catch (e) {
    notify(e instanceof Error ? e.message : '设置队长失败', 'error')
  } finally {
    busy.value = false
  }
}
</script>

<template>
  <main class="mini-team">
    <MiniHeader
      :title="isManager ? '深渊队伍' : '我的队伍'"
      :subtitle="isManager ? '家族管理 · 全员队伍与排班' : '队友与深渊排班'"
      back
    />

    <!-- ============ 家族管理：全家族队伍列表 + 编辑 ============ -->
    <template v-if="isManager">
      <p v-if="loading" class="mini-team__state">正在加载队伍信息…</p>
      <template v-else-if="teams.length">
        <section class="mini-team__stats animate-rise-1">
          <div><span>队伍数</span><strong class="number-font">{{ teams.length }}</strong></div>
          <div><span>排班人数</span><strong class="number-font">{{ totalMembers }}</strong></div>
          <div><span>待补员队伍</span><strong class="number-font">{{ understaffed }}</strong></div>
        </section>
        <button type="button" class="mini-team__add" @click="openCreate">＋ 新增队伍</button>

        <div class="mini-team__scroll">
        <section v-for="t in teams" :key="t.id" class="mini-team__card animate-rise-2">
          <button type="button" class="mini-team__card-head" @click="toggle(t.id)">
            <span class="mini-team__seal" aria-hidden="true">{{ t.name.charAt(0) }}</span>
            <span class="mini-team__card-info">
              <span class="mini-team__card-title">
                <strong>{{ t.name }}</strong>
                <StatusTag v-if="t.id === myTeamId" value="mine" label="我的队伍" tone="green" />
              </span>
              <small>{{ t.note || '暂无队伍备注' }}</small>
            </span>
            <span class="mini-team__card-count number-font">{{ t.count }}/{{ TEAM_LIMIT }}</span>
            <svg class="mini-team__chevron" :class="{ 'is-open': expandedId === t.id }" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6" /></svg>
          </button>
          <div v-if="expandedId === t.id" class="mini-team__card-body">
            <div class="mini-team__card-meta">
              <span>队长 <b>{{ t.captain?.name || '未设置' }}</b></span>
              <span>已排 <b class="number-font">{{ t.count }}/{{ TEAM_LIMIT }}</b></span>
            </div>
            <div class="mini-team__grid">
              <article v-for="m in t.members" :key="m.id" class="mini-team__member" :class="{ 'is-captain': m.captain }">
                <AvatarBubble :name="m.name" :size="44" />
                <strong>{{ m.name }}</strong>
                <span class="number-font">UID {{ m.account }}</span>
                <span class="mini-team__member-chal">挑战 {{ m.challengeCount }}</span>
                <i v-if="m.captain" class="mini-team__member-tag is-captain">队长</i>
                <button v-else type="button" class="mini-team__member-set" @click="openCaptain(t, m.id, m.name)">设为队长</button>
              </article>
            </div>
            <p v-if="!t.members.length" class="mini-team__empty">该队伍暂无成员，点击下方「分配成员」添加</p>
            <div class="mini-team__card-actions">
              <button type="button" @click="openPicker(t)">分配成员</button>
              <button type="button" :disabled="!t.members.length" @click="clearTarget = t">清空成员</button>
              <button type="button" @click="openEdit(t)">改名 / 备注</button>
              <button type="button" class="is-danger" @click="deleteTarget = t">删除队伍</button>
            </div>
          </div>
        </section>
        <p class="mini-team__hint">队伍由家族管理统一维护；每队上限 {{ TEAM_LIMIT }} 人，队长变动会自动发布本队公告。</p>
        </div>
      </template>
      <EmptyState v-else title="暂无队伍" description="点击「新增队伍」创建第一支深渊队伍" glyph="◈" />
    </template>

    <!-- ============ 普通成员：仅自己的队伍 ============ -->
    <template v-else>
      <p v-if="loading" class="mini-team__state">正在加载队伍信息…</p>
      <template v-else-if="team">
        <section class="mini-team__hero animate-rise-1">
          <span class="mini-team__hero-glow" aria-hidden="true" />
          <div class="mini-team__hero-main">
            <span class="mini-team__seal" aria-hidden="true">{{ team.name.charAt(0) }}</span>
            <div class="mini-team__hero-info">
              <h2>{{ team.name }}</h2>
              <p>{{ team.note || '暂无队伍备注' }}</p>
            </div>
          </div>
          <div class="mini-team__hero-stats">
            <div><strong class="number-font">{{ team.count }}</strong><span>队员</span></div>
          </div>
        </section>

        <section v-if="team.captain" class="mini-team__captain animate-rise-2">
          <span class="mini-team__label">队长</span>
          <div class="mini-team__captain-body">
            <AvatarBubble :name="team.captain.name" :size="48" />
            <div class="mini-team__captain-info">
              <strong>{{ team.captain.name }}</strong>
              <span class="number-font">UID {{ team.captain.account }}</span>
            </div>
            <span class="mini-team__captain-badge">负责建队与深渊排班</span>
          </div>
        </section>
        <section v-else class="mini-team__captain is-empty animate-rise-2">
          <span class="mini-team__label">队长</span>
          <p>尚未设置队长</p>
        </section>

        <div class="mini-team__scroll">
        <section class="mini-team__members animate-rise-3">
          <div class="mini-team__members-head">
            <h2><span class="mini-team__bar" aria-hidden="true" />队员 <em>{{ members.length }}</em></h2>
            <div class="mini-team__legend">
              <span><i class="is-me" />我</span>
              <span><i class="is-captain" />队长</span>
            </div>
          </div>
          <div class="mini-team__grid">
            <article
              v-for="m in members"
              :key="m.id"
              class="mini-team__member"
              :class="{ 'is-me': m.id === session.memberId || m.account === session.account, 'is-captain': m.captain }"
            >
              <AvatarBubble :name="m.name" :size="44" />
              <strong>{{ m.name }}</strong>
              <span class="number-font">UID {{ m.account }}</span>
              <span class="mini-team__member-chal">挑战 {{ m.challengeCount }}</span>
              <i v-if="m.captain" class="mini-team__member-tag is-captain">队长</i>
              <button
                v-else-if="iAmCaptain"
                type="button"
                class="mini-team__member-set"
                :disabled="busy"
                @click="openCaptain(team!, m.id, m.name, true)"
              >转让队长</button>
              <i v-else-if="m.id === session.memberId || m.account === session.account" class="mini-team__member-tag is-me">我</i>
            </article>
          </div>
        </section>
        <p class="mini-team__hint">{{ iAmCaptain ? '你是本队队长，可将队长转让给队内其他成员；变动会自动发布本队公告。' : '队伍由家族管理统一安排；队长可在本队内转让队长身份。' }}</p>
        </div>
      </template>
      <EmptyState v-else title="尚未加入队伍" description="请联系家族管理安排队伍" glyph="◈" />
    </template>

    <!-- ===== 新增 / 改名弹窗 ===== -->
    <div v-if="formOpen" class="mini-team__overlay" @click.self="formOpen = false">
      <section class="mini-team__modal">
        <h2>{{ editingId ? '修改队伍' : '新增队伍' }}</h2>
        <label class="mini-team__field"><span>队伍名称 <i>（必填）</i></span><input v-model="formName" maxlength="20" placeholder="例如：深渊一队" /></label>
        <label class="mini-team__field"><span>备注</span><input v-model="formNote" maxlength="60" placeholder="选填" /></label>
        <footer class="mini-team__modal-foot">
          <button type="button" class="is-cancel" @click="formOpen = false">取消</button>
          <button type="button" class="is-primary" :disabled="busy" @click="saveForm">{{ busy ? '保存中…' : '保存' }}</button>
        </footer>
      </section>
    </div>

    <!-- ===== 分配成员弹窗 ===== -->
    <div v-if="pickerOpen" class="mini-team__overlay" @click.self="pickerOpen = false">
      <section class="mini-team__modal is-wide">
        <h2>分配成员 <small>已选 {{ selectedIds.length }}/{{ TEAM_LIMIT }}</small></h2>
        <p class="mini-team__modal-note">已归属其他队伍的成员不可重复分配；移出原队需在原队伍中操作。</p>
        <div class="mini-team__pick-list">
          <button
            v-for="m in allMembers"
            :key="m.id"
            type="button"
            class="mini-team__pick"
            :class="{ 'is-checked': selectedIds.includes(m.id), 'is-disabled': takenByOther(m) }"
            :disabled="takenByOther(m)"
            @click="togglePick(m.id, takenByOther(m))"
          >
            <AvatarBubble :name="m.name" :size="30" />
            <span class="mini-team__pick-info"><strong>{{ m.name }}</strong><small>{{ takenByOther(m) ? '已在其他队伍' : `UID ${m.account}` }}</small></span>
            <span class="mini-team__pick-check">{{ selectedIds.includes(m.id) ? '✓' : '' }}</span>
          </button>
        </div>
        <footer class="mini-team__modal-foot">
          <button type="button" class="is-cancel" @click="pickerOpen = false">取消</button>
          <button type="button" class="is-primary" :disabled="busy" @click="saveMembers">{{ busy ? '保存中…' : '保存分配' }}</button>
        </footer>
      </section>
    </div>

    <!-- ===== 设队长公告弹窗 ===== -->
    <div v-if="captainTarget" class="mini-team__overlay" @click.self="captainTarget = null">
      <section class="mini-team__modal">
        <h2>{{ captainTarget.transfer ? '转让队长' : '设队长' }} · {{ captainTarget.name }}</h2>
        <p class="mini-team__modal-note">{{ captainTarget.transfer ? '转让后你将不再担任队长。' : '' }}队长变动会自动发布一条「仅本队可见」公告，确认后生效。</p>
        <label class="mini-team__field"><span>公告标题</span><input v-model="noticeTitle" maxlength="40" /></label>
        <label class="mini-team__field"><span>公告内容</span><textarea v-model="noticeContent" rows="3" maxlength="200" /></label>
        <footer class="mini-team__modal-foot">
          <button type="button" class="is-cancel" @click="captainTarget = null">取消</button>
          <button type="button" class="is-primary" :disabled="busy" @click="confirmCaptain">{{ busy ? '提交中…' : '确认并发布' }}</button>
        </footer>
      </section>
    </div>

    <!-- ===== 清空成员确认弹窗 ===== -->
    <div v-if="clearTarget" class="mini-team__overlay" @click.self="clearTarget = null">
      <section class="mini-team__modal">
        <h2>清空「{{ clearTarget.name }}」的成员？</h2>
        <p class="mini-team__modal-note is-danger">该队伍的 {{ clearTarget.count }} 名成员将被移出排班，队长标记同时清空；队伍本身与成员档案保留。此操作不可撤销，需重新分配。</p>
        <footer class="mini-team__modal-foot">
          <button type="button" class="is-cancel" @click="clearTarget = null">取消</button>
          <button type="button" class="is-danger-btn" :disabled="busy" @click="confirmClear">{{ busy ? '清空中…' : '确认清空' }}</button>
        </footer>
      </section>
    </div>

    <!-- ===== 删除确认弹窗 ===== -->
    <div v-if="deleteTarget" class="mini-team__overlay" @click.self="deleteTarget = null">
      <section class="mini-team__modal">
        <h2>删除「{{ deleteTarget.name }}」？</h2>
        <p class="mini-team__modal-note is-danger">该队伍将被移除，队内成员的队伍归属与队长标记会清空，成员档案保留。此操作不可撤销。</p>
        <footer class="mini-team__modal-foot">
          <button type="button" class="is-cancel" @click="deleteTarget = null">取消</button>
          <button type="button" class="is-danger-btn" :disabled="busy" @click="confirmDelete">{{ busy ? '删除中…' : '确认删除' }}</button>
        </footer>
      </section>
    </div>
  </main>
</template>

<style scoped lang="scss">
.mini-team {
  // 固定视口高度：统计/队伍头固定，仅排班列表在独立容器内滚动
  display: flex;
  flex-direction: column;
  height: calc(100vh - 64px - #{$safe-bottom});
  overflow: hidden;
  @include tablet-up { height: calc(100vh - 80px - #{$safe-bottom}); }
  @media (min-width: $bp-tablet) and (max-height: 500px) { height: calc(100vh - 64px - #{$safe-bottom}); }
  > * { flex-shrink: 0; }
  &__scroll { flex: 1; min-height: 0; overflow-y: auto; -webkit-overflow-scrolling: touch; padding-bottom: $sp-6; }
  &__state { padding: $sp-10 $sp-4; text-align: center; color: $text-muted; font-size: 12px; }

  &__stats { display: grid; grid-template-columns: repeat(3, 1fr); gap: $sp-2; margin: $section-gap $sp-4 0;
    > div { @include flex-center; flex-direction: column; gap: 4px; padding: $sp-3 0; border-radius: $radius-md; background: $card-white; box-shadow: $shadow-sm;
      span { font-size: 11px; color: $text-muted; } strong { font-size: 18px; color: $color-primary; } }
    @include tablet-up { margin: $section-gap-lg $sp-6 0; strong { font-size: 22px; } }
  }
  &__add { display: block; width: calc(100% - #{$sp-8}); margin: $sp-3 $sp-4 0; padding: 10px; border-radius: $radius-md; border: 1px dashed $brand-purple; background: rgba($brand-purple, .04); color: $brand-purple; font-size: 12px; font-weight: 600; @include pressable; }
  &__card { margin: $sp-3 $sp-4 0; border-radius: $radius-lg; background: $card-white; box-shadow: $shadow-sm; overflow: hidden;
    @include tablet-up { margin: $section-gap-lg $sp-6 0; }
  }
  &__card-head { @include flex-center; justify-content: flex-start; gap: $sp-3; width: 100%; padding: $sp-4; text-align: left; @include pressable(1); }
  &__seal { @include flex-center; flex-shrink: 0; width: 44px; height: 44px; border-radius: $radius-md; background: $grad-brand; color: $text-inverse; @include title-font; font-size: 20px; }
  &__card-info { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 4px;
    small { font-size: 11px; color: $text-muted; @include ellipsis; }
  }
  &__card-title { @include flex-center; justify-content: flex-start; gap: $sp-2; min-width: 0;
    strong { font-size: 13px; color: $text-primary; font-weight: 600; @include ellipsis; }
  }
  &__card-count { flex-shrink: 0; font-size: 12px; color: $brand-purple; }
  &__chevron { flex-shrink: 0; color: $text-muted; transition: transform $dur-base $ease-out; &.is-open { transform: rotate(180deg); } }
  &__card-body { padding: 0 $sp-4 $sp-4; border-top: 1px solid $border-color; }
  &__card-meta { @include flex-between; gap: $sp-3; padding: $sp-3 0; font-size: 11px; color: $text-muted;
    b { color: $text-secondary; font-weight: 600; }
  }
  &__empty { padding: $sp-3 0 $sp-4; text-align: center; font-size: 11px; color: $text-muted; }
  &__card-actions { display: flex; flex-wrap: wrap; gap: $sp-2; margin-top: $sp-3; padding-top: $sp-3; border-top: 1px solid $border-color;
    button { flex: 1 1 calc(50% - #{$sp-2}); padding: 7px 0; border-radius: $radius-sm; background: $ink-50; color: $text-secondary; font-size: 11px; @include pressable;
      &.is-danger { color: $color-danger; }
      &:disabled { opacity: .4; }
    }
  }

  &__hero { @include brand-hero; position: relative; margin: $section-gap $sp-4 0; padding: $sp-5 $sp-4; border-radius: $radius-xl; box-shadow: 0 12px 32px rgba($brand-purple-700, .28); overflow: hidden; }
  &__hero-glow { position: absolute; width: 180px; height: 180px; top: -80px; right: -50px; border-radius: 50%; background: radial-gradient(circle, rgba($brand-purple-300, .5), transparent 68%); filter: blur(6px); animation: drift 10s $ease-in-out infinite; }
  &__hero-main { position: relative; z-index: 1; @include flex-center; justify-content: flex-start; gap: $sp-3; }
  &__hero-info { min-width: 0; h2 { @include title-font; font-size: 20px; color: $text-inverse; } p { margin-top: 4px; font-size: 11px; color: rgba($text-inverse, .72); @include ellipsis; } }
  &__hero-stats { position: relative; z-index: 1; display: grid; grid-template-columns: 1fr; gap: $sp-2; margin-top: $sp-4; > div { @include flex-center; gap: $sp-2; padding: $sp-2; border-radius: $radius-md; background: rgba($text-inverse, .1); strong { font-size: 16px; color: $text-inverse; } span { font-size: 12px; color: rgba($text-inverse, .75); } } }

  &__captain { margin: $section-gap $sp-4 0; padding: $sp-4; border-radius: $radius-lg; background: $card-white; box-shadow: $shadow-sm; &.is-empty p { margin-top: $sp-2; font-size: 12px; color: $text-muted; } }
  &__label { display: inline-block; padding: 3px 10px; border-radius: $radius-pill; background: rgba($brand-yellow, .2); color: $brand-yellow-700; font-size: 12px; font-weight: 600; }
  &__captain-body { @include flex-center; justify-content: flex-start; gap: $sp-3; margin-top: $sp-3; }
  &__captain-info { display: flex; flex-direction: column; gap: 3px; min-width: 0; strong { font-size: 13px; color: $text-primary; } span { font-size: 12px; color: $text-muted; } }
  &__captain-badge { margin-left: auto; flex-shrink: 0; padding: 4px 8px; border-radius: $radius-sm; background: $ink-50; color: $text-muted; font-size: 11px; }

  &__members { margin: $section-gap $sp-4 0; padding: $sp-4; border-radius: $radius-lg; background: $card-white; box-shadow: $shadow-sm; }
  &__members-head { @include flex-between; margin-bottom: $sp-3; h2 { @include title-font; @include flex-center; justify-content: flex-start; gap: $sp-2; font-size: 15px; em { font-style: normal; font-size: 11px; color: $text-muted; font-weight: 400; } } }
  &__bar { width: 3px; height: 14px; border-radius: $radius-pill; background: $grad-brand; }
  &__legend { @include flex-center; gap: $sp-3; span { @include flex-center; gap: 4px; font-size: 11px; color: $text-muted; i { width: 8px; height: 8px; border-radius: 50%; &.is-me { background: $color-success; } &.is-captain { background: $brand-yellow; } } } }

  &__grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: $sp-2; }
  &__member { position: relative; @include flex-center; flex-direction: column; gap: 4px; padding: $sp-3 $sp-1; border-radius: $radius-md; background: $ink-50; text-align: center; &.is-me { background: rgba($color-success, .08); box-shadow: inset 0 0 0 1px rgba($color-success, .3); } &.is-captain { background: rgba($brand-yellow, .1); box-shadow: inset 0 0 0 1px rgba($brand-yellow, .35); } strong { font-size: 11px; color: $text-primary; max-width: 100%; @include ellipsis; } > span.number-font { font-size: 11px; color: $text-muted; } }
  &__member-chal { font-size: 11px; color: $brand-purple; }
  &__member-tag { position: absolute; top: 4px; right: 4px; padding: 1px 5px; border-radius: $radius-pill; font-style: normal; font-size: 11px; font-weight: 600; &.is-me { background: $color-success; color: #fff; } &.is-captain { background: $brand-yellow-600; color: #fff; } }
  &__member-set { padding: 2px 6px; border-radius: $radius-pill; background: rgba($brand-purple, .1); color: $brand-purple; font-size: 10px; @include pressable; }
  &__hint { margin: $section-gap $sp-4 0; font-size: 12px; color: $text-muted; text-align: center; line-height: 1.6; }

  // —— 弹窗 ——
  &__overlay { position: fixed; inset: 0; z-index: 100; @include flex-center; padding: $sp-4; background: rgba($ink-800, .5); }
  &__modal { width: 100%; max-width: 360px; max-height: 84vh; overflow-y: auto; padding: $sp-5; border-radius: $radius-lg; background: $card-white; box-shadow: $shadow-elev;
    h2 { @include title-font; font-size: 17px; color: $text-primary; margin-bottom: $sp-3; small { font-size: 11px; color: $text-muted; font-weight: 400; } }
    &.is-wide { max-width: 420px; }
  }
  &__modal-note { font-size: 11px; color: $text-muted; line-height: 1.6; margin-bottom: $sp-3; &.is-danger { color: $color-danger; } }
  &__field { display: block; margin-top: $sp-3;
    span { display: block; font-size: 12px; color: $text-secondary; margin-bottom: 6px; i { color: $color-danger; font-style: normal; } }
    input, textarea { width: 100%; padding: 9px 11px; border: 1px solid $border-color; border-radius: $radius-md; background: $ink-50; font-size: 12px; color: $text-primary; &:focus { border-color: $brand-purple; } }
  }
  &__modal-foot { display: flex; gap: $sp-2; margin-top: $sp-5;
    button { flex: 1; padding: 10px; border-radius: $radius-md; font-size: 12px; font-weight: 600; @include pressable;
      &.is-cancel { background: $ink-50; color: $text-secondary; }
      &.is-primary { background: $grad-brand; color: $text-inverse; }
      &.is-danger-btn { background: $color-danger; color: $text-inverse; }
      &:disabled { opacity: .5; }
    }
  }
  &__pick-list { max-height: 46vh; overflow-y: auto; border: 1px solid $border-color; border-radius: $radius-md; }
  &__pick { @include flex-center; justify-content: flex-start; gap: $sp-2; width: 100%; padding: $sp-2 $sp-3; border-bottom: 1px solid $border-color; text-align: left;
    &:last-child { border-bottom: none; }
    &.is-checked { background: rgba($brand-purple, .06); }
    &.is-disabled { opacity: .5; }
  }
  &__pick-info { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 2px;
    strong { font-size: 12px; color: $text-primary; @include ellipsis; }
    small { font-size: 10px; color: $text-muted; }
  }
  &__pick-check { @include flex-center; width: 20px; height: 20px; border-radius: $radius-pill; border: 1px solid $border-color; color: $brand-purple; font-size: 12px; font-weight: 700; }
}

// —— 平板适配（≥720px）：卡片/队员区双栏 + 网格放大 ——
@include tablet-up {
  .mini-team {
    &__add { margin: $section-gap-lg $sp-6 0; padding: 12px; font-size: 13px; }
    &__card-head { padding: $sp-5; }
    &__seal { width: 52px; height: 52px; font-size: 22px; }
    &__card-info strong { font-size: 15px; } &__card-info small { font-size: 12px; }
    &__card-body { padding: 0 $sp-5 $sp-5; }
    &__hero { margin: $section-gap-lg $sp-6 0; padding: $sp-6; }
    &__hero-info h2 { font-size: 26px; } &__hero-info p { font-size: 13px; }
    &__seal { width: 64px; height: 64px; font-size: 30px; }
    &__hero-stats { gap: $sp-4; margin-top: $sp-5; > div { padding: $sp-3; strong { font-size: 20px; } span { font-size: 12px; } } }
    &__captain { margin: $section-gap-lg $sp-6 0; padding: $sp-5; }
    &__captain-info strong { font-size: 15px; } &__captain-info span { font-size: 11px; }
    &__members { margin: $section-gap-lg $sp-6 0; padding: $sp-5; }
    &__members-head h2 { font-size: 18px; }
    &__legend span { font-size: 11px; }
    &__grid { grid-template-columns: repeat(4, minmax(0, 1fr)); gap: $sp-4; }
    &__member { padding: $sp-4 $sp-2; gap: $sp-2; strong { font-size: 13px; } > span.number-font { font-size: 11px; } }
    &__member-chal { font-size: 11px; }
    &__hint { font-size: 11px; margin: $section-gap-lg $sp-6 0; }
  }
}
</style>
