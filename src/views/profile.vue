<script setup lang="ts">
/** 小程序 · 我的（v2）：资料卡 / 积分 / 常用功能 / 地区补录 */
import { computed, reactive, ref, watch } from 'vue'
import MiniHeader from '@/components/MiniHeader.vue'
import AvatarBubble from '@/components/AvatarBubble.vue'
import StatusTag from '@/components/StatusTag.vue'
import EntryIcon, { type EntryIconName } from '@/components/EntryIcon.vue'
import { useDemo } from '@/stores/demo'
import { useSession } from '@/stores/session'
import { ROLE_LABEL, can, logout, applyMyAvatar } from '@/stores/session'
import type { PageId } from '@/types'
import { citiesOf, districtsOf, updateMyRegion, updateMyAvatar, uploadMyAvatar } from '@/services/profile'
import { notify } from '@/composables/toast'
import { useRouter } from 'vue-router'

const demo = useDemo()
const session = useSession()
const router = useRouter()
const me = computed(() => demo.members.find((item) => item.account === session.account) ?? null)

/** 唯一身份：title 是权威展示值，未设置时按 role 兜底 */
const displayBadge = computed(() => {
  const member = me.value
  if (!member) return '家族成员'
  return member.title || ROLE_LABEL[member.role as keyof typeof ROLE_LABEL] || member.role
})
const myRank = computed(() => demo.abyssReport.rows.find((row) => row.uid === session.account)?.rank ?? '—')
/** 头像真值：优先成员档案（后端 /me 权威），回退会话头像 */
const avatarValue = computed(() => me.value?.avatar || session.avatar || '')
const displayName = computed(() => me.value?.name ?? session.name ?? '家族成员')

// v6 · 常用功能：语义化 SVG 图标 + 放大；「我的申请」与「我的队伍」互换，与首页顺序一致
interface Feature {
  label: string
  path: string
  tone: string
  icon: EntryIconName
  require: PageId | PageId[]
}
function allowed(require: PageId | PageId[]): boolean {
  return Array.isArray(require) ? require.some((id) => can(id, session)) : can(require, session)
}
// 与后端权限矩阵一致：成员侧入口仅 my-* 权限者可见，管理入口仅管理角色可见。
const features: Feature[] = [
  { label: '我的积分', path: '/points', icon: 'points', tone: 'purple', require: 'my-points' },
  // 本人战报：成员走 my-records，家族管理走 records（在全员战报中筛本人维度）
  { label: '我的战报', path: '/records', icon: 'records', tone: 'coral', require: ['my-records', 'records'] },
  { label: '家族公告', path: '/notices', icon: 'notices', tone: 'yellow', require: 'my-notices' },
  { label: '我的申请', path: '/requests', icon: 'requests', tone: 'blue', require: 'my-requests' },
  { label: '兑换商城', path: '/shop', icon: 'shop', tone: 'purple', require: 'my-shop' },
  { label: '我的队伍', path: '/team', icon: 'team', tone: 'coral', require: 'my-team' },
  { label: '全员战报', path: '/abyss', icon: 'abyss', tone: 'blue', require: 'abyss' },
  { label: '积分管理', path: '/points-admin', icon: 'pointsAdmin', tone: 'purple', require: 'points' },
  { label: '家族动态', path: '/moments', icon: 'moments', tone: 'yellow', require: 'my-moments' },
  { label: '成员分布', path: '/map', icon: 'map', tone: 'blue', require: 'my-overview' },
]
const visibleFeatures = computed(() => features.filter((item) => allowed(item.require)))

const form = reactive({ province: '', city: '', district: '' })
const provinces = computed(() => demo.regionTree.map((item) => item.name))
watch(me, (member) => {
  form.province = member?.province ?? ''
  form.city = member?.city ?? ''
  form.district = member?.district ?? ''
}, { immediate: true })
const cities = computed(() => citiesOf(form.province).map((item) => item.name))
const districts = computed(() => districtsOf(form.province, form.city).map((item) => item.name))
function onProvinceChange(): void { form.city = ''; form.district = '' }
function onCityChange(): void { form.district = '' }
const saving = ref(false)
async function saveRegion(): Promise<void> {
  saving.value = true
  try {
    const result = await updateMyRegion(session.memberId ?? '', form.province, form.city, form.district)
    notify(result.message, result.ok ? 'success' : 'error')
  } finally {
    saving.value = false
  }
}
/** 头像：6 款内置预设 + 本地上传 + 恢复默认（对齐 PC 端个人中心） */
const PRESET_AVATARS = [1, 2, 3, 4, 5, 6]
const avatarInput = ref<HTMLInputElement | null>(null)
const avatarSaving = ref(false)

function pickFile(): void {
  if (!avatarSaving.value) avatarInput.value?.click()
}
function onAvatarInput(e: Event): void {
  void uploadAvatar((e.target as HTMLInputElement).files?.[0])
}
async function uploadAvatar(file?: File): Promise<void> {
  if (!file || avatarSaving.value) return
  if (!/^image\/(jpeg|png|gif|webp)$/i.test(file.type)) { notify('仅支持 jpg/png/gif/webp 图片', 'error'); return }
  if (file.size > 2 * 1024 * 1024) { notify('图片不能超过 2MB', 'error'); return }
  avatarSaving.value = true
  try {
    const result = await uploadMyAvatar(file)
    if (me.value) me.value.avatar = result.avatar
    applyMyAvatar(result.avatar)
    notify('头像已更新', 'success')
  } catch (e) {
    notify(e instanceof Error ? e.message : '头像上传失败', 'error')
  } finally {
    avatarSaving.value = false
    if (avatarInput.value) avatarInput.value.value = ''
  }
}
async function choosePreset(index: number): Promise<void> {
  if (avatarSaving.value) return
  const value = `preset:${index}`
  if (avatarValue.value === value) return
  avatarSaving.value = true
  try {
    const result = await updateMyAvatar(value)
    if (me.value) me.value.avatar = result.avatar
    applyMyAvatar(result.avatar)
    notify('头像已更新', 'success')
  } catch (e) {
    notify(e instanceof Error ? e.message : '头像保存失败', 'error')
  } finally {
    avatarSaving.value = false
  }
}
async function resetAvatar(): Promise<void> {
  if (avatarSaving.value || !avatarValue.value) return
  avatarSaving.value = true
  try {
    const result = await updateMyAvatar('')
    if (me.value) me.value.avatar = result.avatar
    applyMyAvatar(result.avatar)
    notify('已恢复默认头像', 'success')
  } catch (e) {
    notify(e instanceof Error ? e.message : '头像重置失败', 'error')
  } finally {
    avatarSaving.value = false
  }
}

async function doLogout(): Promise<void> {
  await logout()
  await router.replace('/login')
}
function orDash(value: string | number | null | undefined): string {
  return value === null || value === undefined || value === '' ? '—' : String(value)
}
</script>

<template>
  <main class="mini-profile">
    <MiniHeader title="我的" subtitle="家族成员资料与积分" />

    <!-- 资料卡 -->
    <section class="mini-profile__user animate-rise-1">
      <span class="mini-profile__user-glow" aria-hidden="true" />
      <div class="mini-profile__user-top">
        <div
          class="mini-profile__avatar"
          :class="{ 'is-saving': avatarSaving }"
          role="button"
          tabindex="0"
          :aria-label="avatarSaving ? '头像保存中' : '点击更换头像'"
          @click="pickFile"
          @keydown.enter="pickFile"
        >
          <AvatarBubble :name="displayName" :avatar="avatarValue" :size="56" />
          <span class="mini-profile__camera">{{ avatarSaving ? '…' : '+' }}</span>
        </div>
        <div class="mini-profile__user-info">
          <strong>{{ me?.name ?? '演示成员' }}</strong>
          <p>{{ displayBadge }}</p>
          <StatusTag :value="me?.status ?? 'active'" :label="me?.status === 'active' ? '在家族' : '已离开'" />
        </div>
        <span class="mini-profile__uid number-font">UID {{ session.account || '—' }}</span>
      </div>
    </section>

    <!-- 头像设置 -->
    <section class="mini-profile__avatar-editor animate-rise-2">
      <div class="mini-profile__avatar-head">
        <strong>头像设置</strong>
        <button type="button" :disabled="!avatarValue || avatarSaving" @click="resetAvatar">恢复默认</button>
      </div>
      <p class="mini-profile__avatar-hint">点击上方头像上传图片（jpg/png/gif/webp，≤2MB），或选择一款预设头像。</p>
      <div class="mini-profile__presets">
        <button
          v-for="index in PRESET_AVATARS"
          :key="index"
          type="button"
          :class="{ 'is-active': avatarValue === `preset:${index}` }"
          :disabled="avatarSaving"
          :aria-label="`选择预设头像 ${index}`"
          @click="choosePreset(index)"
        >
          <AvatarBubble :name="displayName" :avatar="`preset:${index}`" :size="38" />
        </button>
      </div>
      <input ref="avatarInput" type="file" accept="image/jpeg,image/png,image/gif,image/webp" class="mini-profile__avatar-file" @change="onAvatarInput" />
    </section>

    <!-- 统计 -->
    <section class="mini-profile__stats animate-rise-3">
      <div><span>可用积分</span><strong class="number-font">{{ me?.points ?? 0 }}</strong></div>
      <div><span>冻结积分</span><strong class="number-font">{{ me?.frozen ?? 0 }}</strong></div>
      <div><span>战报名次</span><strong class="number-font">{{ myRank }}</strong></div>
    </section>

    <!-- 常用功能 -->
    <section class="mini-profile__features animate-rise-4">
      <h2><span class="mini-profile__bar" aria-hidden="true" />常用功能</h2>
      <div class="mini-profile__feature-grid">
        <router-link v-for="feature in visibleFeatures" :key="feature.label" :to="feature.path" class="mini-profile__feature" :class="`tone-${feature.tone}`">
          <span class="mini-profile__feature-glyph">
            <EntryIcon :name="feature.icon" :size="26" />
          </span>
          <span>{{ feature.label }}</span>
        </router-link>
      </div>
    </section>

    <!-- 地区补录 -->
    <section class="mini-profile__region animate-rise-4">
      <h2><span class="mini-profile__bar" aria-hidden="true" />地区补录</h2>
      <p class="mini-profile__region-note">完善地区信息，方便家族活动就近组织</p>
      <div class="mini-profile__region-form">
        <label>省<select v-model="form.province" @change="onProvinceChange"><option value="">请选择</option><option v-for="p in provinces" :key="p" :value="p">{{ p }}</option></select></label>
        <label>市<select v-model="form.city" :disabled="!form.province" @change="onCityChange"><option value="">请选择</option><option v-for="c in cities" :key="c" :value="c">{{ c }}</option></select></label>
        <label>区县<select v-model="form.district" :disabled="!form.city"><option value="">请选择</option><option v-for="d in districts" :key="d" :value="d">{{ d }}</option></select></label>
        <button type="button" :disabled="saving" @click="saveRegion">{{ saving ? '保存中…' : '保存地区' }}</button>
      </div>
      <p class="mini-profile__region-current">当前：<span>{{ [me?.province, me?.city, me?.district].filter(Boolean).join(' / ') || orDash(null) }}</span></p>
    </section>
    <button type="button" class="mini-profile__logout" @click="doLogout">退出登录</button>
  </main>
</template>

<style scoped lang="scss">
.mini-profile {
  padding-bottom: $sp-6;

  // —— 资料卡 ——
  &__user {
    @include card-elevated;
    position: relative;
    overflow: hidden;
    margin: $sp-4 $sp-4 0;
    padding: $sp-5 $sp-4;
  }
  &__user-glow {
    position: absolute;
    width: 160px; height: 160px;
    top: -80px; right: -40px;
    border-radius: 50%;
    background: radial-gradient(circle, rgba($brand-purple, .12), transparent 70%);
  }
  &__user-top { @include flex-center; position: relative; z-index: 1; justify-content: flex-start; gap: $sp-3; }
  &__avatar { @include flex-center; position: relative; flex-shrink: 0; border-radius: 50%; cursor: pointer; transition: transform .18s; &:active { transform: scale(.96); } &.is-saving { opacity: .7; cursor: wait; } }
  &__camera { @include flex-center; position: absolute; right: -2px; bottom: -2px; width: 20px; height: 20px; border-radius: 50%; background: $brand-purple; color: $text-inverse; font-size: 13px; font-weight: 700; border: 2px solid $card-white; }
  &__user-info { flex: 1; min-width: 0; strong { font-size: 16px; color: $text-primary; font-weight: 600; } p { color: $text-muted; font-size: 11px; margin: 3px 0 6px; } }
  &__uid { align-self: flex-start; font-size: 12px; color: $text-muted; }

  // —— 头像设置 ——
  &__avatar-editor {
    margin: $sp-3 $sp-4 0;
    padding: $sp-4;
    border-radius: $radius-lg;
    background: $card-white;
    box-shadow: $shadow-sm;
  }
  &__avatar-head { @include flex-between; strong { @include title-font; font-size: 14px; color: $text-primary; } button { padding: 3px 10px; border: 1px solid $border-color; border-radius: $radius-sm; background: $card-white; color: $text-secondary; font-size: 12px; &:disabled { opacity: .5; } } }
  &__avatar-hint { margin: $sp-2 0 $sp-3; font-size: 12px; line-height: 1.6; color: $text-muted; }
  &__presets { display: flex; gap: $sp-2; flex-wrap: wrap; button { @include flex-center; padding: 2px; border: 2px solid transparent; border-radius: 50%; transition: border-color .16s, transform .16s; &.is-active { border-color: $brand-purple; } &:disabled { opacity: .6; } } }
  &__avatar-file { display: none; }

  // —— 统计 ——
  &__stats {
    display: grid;
    grid-template-columns: repeat(3, 1fr);
    gap: $sp-2;
    padding: $sp-4 $sp-4 0;
    div {
      @include flex-center;
      flex-direction: column;
      gap: 5px;
      padding: $sp-4 0;
      border-radius: $radius-md;
      background: $card-white;
      box-shadow: $shadow-sm;
      span { font-size: 12px; color: $text-muted; }
      strong { font-size: 20px; font-weight: 650; color: $brand-purple; }
    }
  }

  // —— 功能 / 地区 ——
  &__features, &__region {
    margin: $sp-4 $sp-4 0;
    padding: $sp-4;
    border-radius: $radius-lg;
    background: $card-white;
    box-shadow: $shadow-sm;
    h2 { @include title-font; @include flex-center; justify-content: flex-start; gap: $sp-2; font-size: 16px; color: $text-primary; margin-bottom: $sp-4; }
  }
  &__bar { width: 3px; height: 15px; border-radius: $radius-pill; background: $grad-brand; }

  &__feature-grid { display: grid; grid-template-columns: repeat(4, 1fr); gap: $sp-2; }
  &__feature {
    @include flex-center;
    @include pressable;
    flex-direction: column;
    gap: $sp-2;
    padding: $sp-3 0;
    border-radius: $radius-md;
    background: $ink-50;
    color: $text-secondary;
    font-size: 12px;
  }
  &__feature-glyph { @include flex-center; width: 50px; height: 50px; border-radius: $radius-md; background: $card-white; color: $color-primary; box-shadow: $shadow-xs; }
  .tone-coral &__feature-glyph { color: $brand-coral; }
  .tone-yellow &__feature-glyph { color: $brand-yellow-700; }
  .tone-blue &__feature-glyph { color: $color-info; }

  &__region-note { margin: -$sp-2 0 $sp-3; font-size: 11px; color: $text-muted; }
  &__region-form {
    display: grid;
    grid-template-columns: repeat(3, 1fr);
    gap: $sp-2;
    label { display: grid; gap: 5px; font-size: 12px; color: $text-secondary; select { width: 100%; padding: 8px 6px; border: 1px solid $border-color; border-radius: $radius-sm; font-size: 11px; background: $ink-50; &:disabled { opacity: .55; } &:focus { border-color: $brand-purple; } } }
    button { grid-column: 1 / -1; margin-top: $sp-1; padding: 11px; border-radius: $radius-md; background: $grad-brand; color: $text-inverse; font-size: 12px; font-weight: 600; box-shadow: $shadow-glow-purple; @include pressable; }
  }
  &__region-current { margin-top: $sp-3; font-size: 11px; color: $text-secondary; span { color: $brand-purple; font-weight: 500; } }

  &__foot { margin: $sp-4 $sp-4 0; font-size: 12px; color: $text-muted; text-align: center; }
  &__logout { display: block; width: calc(100% - #{$sp-8}); margin: $sp-5 $sp-4 0; padding: 11px; border-radius: $radius-md; background: $card-white; color: $color-danger; font-size: 12px; box-shadow: $shadow-sm; }
}

// —— 平板适配（≥720px）：资料区双栏 + 放大触控 ——
@include tablet-up {
  .mini-profile {
    &__user { margin: $sp-6 $sp-6 0; padding: $sp-6; }
    &__user-info strong { font-size: 20px; } &__user-info p { font-size: 13px; }
    &__uid { font-size: 12px; }
    &__avatar-editor { margin: $sp-4 $sp-6 0; padding: $sp-5; }
    &__avatar-head strong { font-size: 16px; }
    &__avatar-hint { font-size: 12px; }
    &__stats { gap: $sp-4; padding: $sp-5 $sp-6 0; div { padding: $sp-5 0; span { font-size: 12px; } strong { font-size: 26px; } } }
    &__features, &__region { margin: $sp-5 $sp-6 0; padding: $sp-5; h2 { font-size: 20px; } }
    &__feature-grid { gap: $sp-4; }
    &__feature { padding: $sp-4 0; font-size: 12px; }
    &__feature-glyph { width: 60px; height: 60px; }
    &__region-note { font-size: 12px; }
    &__region-form label { font-size: 12px; select { padding: 11px 10px; font-size: 13px; } }
    &__foot { font-size: 11px; }
    &__logout { width: calc(100% - #{$sp-12}); margin: $sp-6 $sp-6 0; font-size: 14px; }
  }
}
</style>
