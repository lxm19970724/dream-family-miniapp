<script setup lang="ts">
/**
 * 地区补录弹窗：登录后检测到本人档案未填省/市/区县时提示一次。
 * 对齐 PC 端 RegionRequiredModal —— 弹窗内直接三级联动录入并当场保存，
 * 不跳转其它页面。选填、可关闭、不阻塞：× / 遮罩 /「稍后再说」均可关闭，
 * 关闭后本次会话不再弹，后续仍可在「我的」页补录。
 */
import { computed, reactive, ref, watch } from 'vue'
import { useDemo } from '@/stores/demo'
import { useSession, clearRegionRequired } from '@/stores/session'
import { citiesOf, districtsOf, updateMyRegion } from '@/services/profile'
import { notify } from '@/composables/toast'
import {
  regionGuideVisible,
  dismissRegionGuide,
} from '@/composables/regionGuide'

const demo = useDemo()
const session = useSession()

const saving = ref(false)
const form = reactive({ province: '', city: '', district: '' })

const provinces = computed(() => demo.regionTree.map((item) => item.name))
const cities = computed(() => citiesOf(form.province).map((item) => item.name))
const districts = computed(() => districtsOf(form.province, form.city).map((item) => item.name))

/** 已录入过的部分回填（校验失败重进不丢失） */
const me = computed(() => demo.members.find((item) => item.account === session.account) ?? null)
watch(
  me,
  (member) => {
    if (!member) return
    form.province = member.province ?? ''
    form.city = member.city ?? ''
    form.district = member.district ?? ''
  },
  { immediate: true },
)

function onProvinceChange(): void {
  form.city = ''
  form.district = ''
}
function onCityChange(): void {
  form.district = ''
}

/** 稍后再说 / 关闭：本次会话不再弹，不影响任何功能 */
function later(): void {
  dismissRegionGuide()
}

/** 弹窗内直接保存，对齐 PC 端行为 */
async function submit(): Promise<void> {
  if (saving.value) return
  if (!form.province || !form.city || !form.district) {
    notify('请选择完整的省 / 市 / 区县', 'error')
    return
  }
  saving.value = true
  try {
    const result = await updateMyRegion(session.memberId ?? '', form.province, form.city, form.district)
    notify(result.message, result.ok ? 'success' : 'error')
    if (result.ok) {
      clearRegionRequired()
      dismissRegionGuide()
    }
  } catch (e) {
    notify(e instanceof Error ? e.message : '地区资料保存失败', 'error')
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <Transition name="rg">
    <div v-if="regionGuideVisible" class="rg" role="dialog" aria-label="完善所在地区">
      <div class="rg__mask" @click="later" />
      <section class="rg__panel">
        <div class="rg__handle" aria-hidden="true" />
        <button type="button" class="rg__close" aria-label="关闭" @click="later">×</button>
        <span class="rg__icon" aria-hidden="true">
          <svg viewBox="0 0 24 24" width="28" height="28" fill="none" stroke="currentColor" stroke-width="1.8">
            <path d="M12 21s7-5.5 7-11a7 7 0 1 0-14 0c0 5.5 7 11 7 11Z" stroke-linejoin="round" />
            <circle cx="12" cy="10" r="2.5" />
          </svg>
        </span>
        <h2 class="rg__title">完善所在地区</h2>
        <p class="rg__desc">地区信息仅用于地图展示与地区排名，不影响系统使用。可现在填写，也可稍后在「我的」页补录。</p>
        <p class="rg__account">当前账号：{{ session.account }}<span v-if="session.name"> · {{ session.name }}</span></p>

        <div class="rg__fields">
          <label>
            <span>省份</span>
            <select v-model="form.province" @change="onProvinceChange">
              <option value="">请选择省份</option>
              <option v-for="p in provinces" :key="p" :value="p">{{ p }}</option>
            </select>
          </label>
          <label>
            <span>城市</span>
            <select v-model="form.city" :disabled="!form.province" @change="onCityChange">
              <option value="">请选择城市</option>
              <option v-for="c in cities" :key="c" :value="c">{{ c }}</option>
            </select>
          </label>
          <label>
            <span>区县</span>
            <select v-model="form.district" :disabled="!form.city">
              <option value="">请选择区县</option>
              <option v-for="d in districts" :key="d" :value="d">{{ d }}</option>
            </select>
          </label>
        </div>

        <button type="button" class="rg__btn rg__btn--primary" :disabled="saving" @click="submit">
          {{ saving ? '保存中…' : '保存地区资料' }}
        </button>
      </section>
    </div>
  </Transition>
</template>

<style scoped lang="scss">
.rg {
  position: fixed;
  inset: 0;
  z-index: 60;
  @include flex-center;
  align-items: flex-end;

  &__mask {
    position: absolute;
    inset: 0;
    background: rgba($ink-900, .5);
    backdrop-filter: blur(2px);
  }

  &__panel {
    position: relative;
    width: 100%;
    max-width: $mini-width;
    padding: $sp-3 $sp-5 calc($sp-5 + #{$safe-bottom});
    border-radius: $radius-2xl $radius-2xl 0 0;
    background: $card-white;
    box-shadow: $shadow-modal;
    text-align: center;
    @include tablet-dialog(680px);
    @include tablet-up { padding: $sp-6; }
  }

  &__handle {
    width: 36px;
    height: 4px;
    margin: 0 auto $sp-4;
    border-radius: $radius-pill;
    background: $ink-200;
    @include tablet-up { display: none; }
  }

  &__close {
    position: absolute;
    top: $sp-3;
    right: $sp-4;
    @include flex-center;
    @include pressable;
    width: 28px;
    height: 28px;
    border-radius: 50%;
    background: $ink-50;
    color: $text-secondary;
    font-size: 20px;
    line-height: 1;
  }

  &__icon {
    @include flex-center;
    width: 52px;
    height: 52px;
    margin: $sp-1 auto $sp-2;
    border-radius: 50%;
    background: rgba($brand-purple, .08);
    color: $brand-purple;
  }

  &__title {
    @include title-font;
    margin: 0 0 $sp-2;
    font-size: 19px;
    color: $text-primary;
  }

  &__desc {
    margin: 0 auto;
    max-width: 360px;
    font-size: 12px;
    line-height: $lh-relaxed;
    color: $text-secondary;
    text-align: left;
  }

  &__account {
    margin: $sp-2 0 0;
    font-size: 11px;
    color: $text-muted;
    text-align: left;
    span { color: $text-secondary; }
  }

  &__fields {
    display: grid;
    grid-template-columns: repeat(3, 1fr);
    gap: $sp-2;
    margin: $sp-4 0;
    text-align: left;

    label {
      display: flex;
      flex-direction: column;
      gap: 5px;
      font-size: 12px;
      color: $text-secondary;
    }
    select {
      width: 100%;
      padding: 9px 6px;
      border: 1px solid $border-color;
      border-radius: $radius-sm;
      font-size: 12px;
      background: $ink-50;
      color: $text-primary;
      outline: none;
      &:focus { border-color: $brand-purple; }
      &:disabled { opacity: .55; }
    }
    @include phone-only {
      grid-template-columns: 1fr;
    }
  }

  &__btn {
    @include pressable;
    width: 100%;
    padding: 13px 0;
    border-radius: $radius-md;
    font-size: 14px;
    font-weight: 600;

    &--primary {
      background: $grad-brand;
      color: $text-inverse;
      box-shadow: $shadow-glow-purple;
      &:disabled { opacity: .6; }
    }
  }

  &__skip {
    @include pressable;
    display: block;
    margin: $sp-3 auto 0;
    padding: 4px;
    background: transparent;
    color: $brand-purple;
    font-size: 12px;
    text-decoration: underline;
  }
}

.rg-enter-active, .rg-leave-active { transition: opacity $dur-base $ease-out; .rg__panel { transition: transform $dur-slow $ease-out; } }
.rg-enter-from, .rg-leave-to { opacity: 0; .rg__panel { transform: translateY(100%); } }
</style>
