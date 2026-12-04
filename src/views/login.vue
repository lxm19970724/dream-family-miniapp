<script setup lang="ts">
/** 登录页：调用后端 /api/auth/login，JWT 由 API 层保存 */
import { reactive, ref } from 'vue'
import { useRouter } from 'vue-router'
import { login, homePathOf, loadRemember, saveRemember, clearRemember, useSession } from '@/stores/session'
import { notify } from '@/composables/toast'

const router = useRouter()
const session = useSession()
const remembered = loadRemember()
const form = reactive({ account: remembered?.account ?? '', password: remembered?.password ?? '' })
const remember = ref(Boolean(remembered?.account && remembered?.password))
const submitting = ref(false)
const error = ref('')

async function submit(): Promise<void> {
  if (!form.account.trim() || !form.password) {
    error.value = '请输入账号和密码'
    return
  }
  submitting.value = true
  error.value = ''
  try {
    await login(form.account.trim(), form.password)
    if (remember.value) saveRemember(form.account.trim(), form.password)
    else clearRemember()
    notify(`欢迎回来，${session.name || session.account}`, 'success')
    await router.replace(homePathOf(session.role))
  } catch (e) {
    error.value = e instanceof Error ? e.message : '登录失败，请稍后重试'
  } finally {
    submitting.value = false
  }
}
</script>

<template>
  <main class="mini-login">
    <!-- 背景氛围装饰 -->
    <div class="mini-login__bg" aria-hidden="true">
      <span class="mini-login__orb" />
      <span class="mini-login__ring" />
    </div>

    <!-- 品牌区：家族名沿用后端返回值 -->
    <section class="mini-login__brand">
      <span class="mini-login__mark" aria-hidden="true">
        <!-- 家族徽章：六边形轮廓 + 中心星（延续品牌星元素，寓意家族聚合） -->
        <svg viewBox="0 0 32 32" width="28" height="28" fill="none">
          <path d="M16 3 27 9.5v13L16 29 5 22.5v-13z" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round" opacity=".9" />
          <path d="m16 10 1.8 4.2L22 16l-4.2 1.8L16 22l-1.8-4.2L10 16l4.2-1.8z" fill="currentColor" />
        </svg>
      </span>
      <span class="mini-login__kicker">FAMILY SERVICE</span>
      <h1 class="mini-login__name">{{ session.familyName || '家族管理' }}</h1>
      <!-- 二级标题：欢迎语 + 下方品牌渐变短线 -->
      <h2 class="mini-login__tagline">
        <span>欢迎回来，忍者</span>
        <span class="mini-login__tagline-line" aria-hidden="true" />
      </h2>
    </section>

    <!-- 登录表单 -->
    <form class="mini-login__form" @submit.prevent="submit">

      <label class="mini-login__field">
        <span class="mini-login__label">账号</span>
        <span class="mini-login__input">
          <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true">
            <circle cx="12" cy="8" r="4" />
            <path d="M4 21c0-4 3.6-6 8-6s8 2 8 6" />
          </svg>
          <input v-model="form.account" type="text" autocomplete="username" placeholder="请输入 UID 或登录账号" />
        </span>
      </label>

      <label class="mini-login__field">
        <span class="mini-login__label">密码</span>
        <span class="mini-login__input">
          <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true">
            <rect x="5" y="10" width="14" height="11" rx="2" />
            <path d="M8 10V7a4 4 0 0 1 8 0v3" />
          </svg>
          <input v-model="form.password" type="password" autocomplete="current-password" placeholder="请输入密码" />
        </span>
      </label>

      <label class="mini-login__remember">
        <input v-model="remember" type="checkbox" />
        <span class="mini-login__checkbox" aria-hidden="true" />
        <span>记住账号密码</span>
      </label>

      <p v-if="error" class="mini-login__error">{{ error }}</p>

      <button type="submit" :disabled="submitting" class="mini-login__submit">
        <span>{{ submitting ? '登录中…' : '登录' }}</span>
        <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
          <path d="M5 12h14M13 6l6 6-6 6" />
        </svg>
      </button>
    </form>

    <p class="mini-login__hint">账号由家族管理员分发，忘记密码请联系族长</p>
  </main>
</template>

<style scoped lang="scss">
.mini-login {
  position: relative;
  min-height: 100vh;
  overflow: hidden;
  padding: $sp-10 $sp-6 $sp-8;
  background: $bg-page;

  /* 背景氛围 */
  &__bg {
    position: absolute;
    inset: 0;
    pointer-events: none;
  }
  &__orb {
    position: absolute;
    top: -140px;
    right: -110px;
    width: 340px;
    height: 340px;
    border-radius: 50%;
    background: $grad-brand;
    opacity: .14;
    filter: blur(6px);
  }
  &__ring {
    position: absolute;
    top: -60px;
    right: -30px;
    width: 220px;
    height: 220px;
    border: 1px solid rgba($brand-purple, .16);
    border-radius: 50%;
    &::after {
      content: '';
      position: absolute;
      inset: 22px;
      border: 1px solid rgba($brand-purple, .1);
      border-radius: 50%;
    }
  }

  /* 品牌区 */
  &__brand {
    position: relative;
    text-align: center;
    margin-top: $sp-10;
  }
  &__mark {
    @include flex-center;
    width: 64px; height: 64px;
    margin: 0 auto;
    border-radius: 20px;
    background: $grad-brand;
    color: $text-inverse;
    box-shadow: $shadow-glow-purple;
  }
  &__kicker {
    display: inline-block;
    margin-top: $sp-5;
    font-size: 12px;
    font-weight: 700;
    letter-spacing: .18em;
    color: $brand-purple;
  }
  &__name {
    @include title-font;
    margin: $sp-2 0 $sp-1;
    font-size: 26px;
    font-weight: 700;
    letter-spacing: -.02em;
    line-height: 1.3;
    color: $text-primary;
  }
  /* 二级标题：欢迎语 + 下方品牌渐变短线 */
  &__tagline {
    @include flex-center;
    flex-direction: column;
    gap: $sp-2;
    margin: $sp-3 0 0;
    font-family: $font-title;
    font-size: 12px;
    font-weight: 500;
    letter-spacing: .1em;
    color: $text-secondary;
  }
  &__tagline-line {
    width: 32px;
    height: 2px;
    border-radius: $radius-pill;
    background: $grad-brand;
  }

  /* 表单 */
  &__form {
    position: relative;
    @include card-elevated;
    margin-top: $sp-8;
    padding: $sp-6;
  }
  &__field { display: block; margin-bottom: $sp-4; }
  &__label {
    display: block;
    margin-bottom: $sp-2;
    font-size: 12px;
    font-weight: 600;
    color: $text-secondary;
  }
  &__input {
    display: flex;
    align-items: center;
    gap: $sp-2;
    padding: 0 $sp-4;
    border: 1px solid $border-color;
    border-radius: $radius-md;
    background: $bg-page;
    color: $text-muted;
    transition: border-color .2s ease, box-shadow .2s ease, background .2s ease;
    &:focus-within {
      border-color: $brand-purple;
      background: #fff;
      box-shadow: 0 0 0 3px rgba($brand-purple, .1);
      color: $brand-purple;
    }
    input {
      flex: 1;
      min-width: 0;
      padding: 13px 0;
      border: 0;
      outline: none;
      background: transparent;
      color: $text-primary;
      font-size: 13px;
      &::placeholder { color: $text-muted; }
    }
  }
  &__remember {
    display: flex;
    align-items: center;
    gap: $sp-2;
    font-size: 12px;
    color: $text-secondary;
    cursor: pointer;
    input {
      position: absolute;
      width: 0; height: 0;
      opacity: 0;
    }
    input:checked + .mini-login__checkbox {
      background: $brand-purple;
      border-color: $brand-purple;
      &::after { opacity: 1; transform: rotate(45deg) scale(1); }
    }
    input:focus-visible + .mini-login__checkbox {
      box-shadow: 0 0 0 3px rgba($brand-purple, .2);
    }
  }
  &__checkbox {
    position: relative;
    flex: none;
    width: 16px; height: 16px;
    border: 1px solid $border-color;
    border-radius: 5px;
    background: #fff;
    transition: background .2s ease, border-color .2s ease;
    &::after {
      content: '';
      position: absolute;
      left: 4px; top: 1px;
      width: 5px; height: 9px;
      border: solid #fff;
      border-width: 0 2px 2px 0;
      transform: rotate(45deg) scale(.6);
      opacity: 0;
      transition: opacity .15s ease, transform .15s ease;
    }
  }
  &__error {
    margin: -$sp-1 0 $sp-3;
    padding: 8px 10px;
    border-radius: $radius-md;
    background: rgba($color-danger, .08);
    color: $color-danger;
    font-size: 12px;
  }
  &__submit {
    @include pressable;
    display: flex;
    align-items: center;
    justify-content: center;
    gap: $sp-2;
    width: 100%;
    margin-top: $sp-2;
    padding: 14px;
    border-radius: $radius-md;
    background: $grad-brand;
    color: $text-inverse;
    font-size: 14px;
    font-weight: 600;
    box-shadow: $shadow-glow-purple;
    &:disabled { opacity: .6; box-shadow: none; }
  }
  &__hint {
    position: relative;
    margin-top: $sp-6;
    text-align: center;
    font-size: 11px;
    color: $text-muted;
  }
}

// —— 平板适配（≥720px）：品牌区与表单居中限宽，灵动岛顶部避让 ——
@include tablet-up {
  .mini-login {
    // 灵动岛 / 刘海：顶部安全区叠加到既有 padding
    padding: calc($sp-10 + #{$safe-top}) $sp-6 calc($sp-8 + #{$safe-bottom});
    &__orb { width: 480px; height: 480px; top: -200px; right: -160px; }
    &__ring { width: 320px; height: 320px; top: -100px; right: -60px; }
    &__brand { max-width: 520px; margin: $sp-10 auto 0; }
    &__mark { width: 80px; height: 80px; border-radius: 24px; svg { width: 36px; height: 36px; } }
    &__kicker { font-size: 12px; }
    &__name { font-size: 34px; }
    &__tagline { font-size: 14px; }
    &__form { max-width: 520px; margin: $sp-10 auto 0; padding: $sp-8; }
    &__label { font-size: 13px; }
    &__input input { font-size: 15px; padding: 15px 0; }
    &__submit { font-size: 15px; padding: 16px; }
    &__remember { font-size: 13px; }
    &__hint { font-size: 12px; }
  }
}
</style>
