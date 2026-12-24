<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  ChevronDown,
  Eye,
  EyeOff,
  LogOut,
  Maximize2,
  Minimize2,
  RefreshCw,
} from 'lucide-vue-next'
import { notifyToast, useCrmStore } from '../../../shared/crmSharedStore'
import type { AdminAccountItem, AvatarThemeKey } from '../adminTypes'
import {
  authenticateCrmLogin,
  crmAuthSession,
  ensurePersonalProfile,
  getAccountAvatarDisplay,
  logoutCrmSession,
  useAdminState,
} from '../useAdminState'
import { useModalEsc } from '../useModalEsc'

const props = defineProps<{
  fullscreen?: boolean
}>()

const emit = defineEmits<{
  (e: 'logged-in', account: AdminAccountItem): void
  (e: 'open-personal-settings'): void
}>()

const store = useCrmStore()
const { adminState } = useAdminState()

const logoUrl = `${import.meta.env.BASE_URL}sunshine-logo.png`

const identifier = ref('')
const password = ref('')
const verifyInput = ref('')
const verifyCode = ref('S8K4')
const showPassword = ref(false)
const rememberMe = ref(true)
const showForgotTip = ref(false)
const showDemoQuick = ref(false)
const errorMsg = ref('')
const successMsg = ref('')
const previewFullscreen = ref(false)

const isFullOverlay = computed(() => Boolean(props.fullscreen || previewFullscreen.value))

const currentAccount = computed(() =>
  adminState.accounts.find((a) => a.id === store.currentUser.value.id)
)

const avatarThemeColors: Record<AvatarThemeKey, { bg: string; fg: string }> = {
  brand: { bg: '#FFF5EC', fg: '#B94A0C' },
  teal: { bg: '#EDF7F4', fg: '#0F766E' },
  navy: { bg: '#EFF4FA', fg: '#2C4C7E' },
  amber: { bg: '#FCF6E9', fg: '#996019' },
  rose: { bg: '#FDF1EF', fg: '#BF413B' },
  slate: { bg: '#F0F4F7', fg: '#44546A' },
}

function getAvatarStyle(accountId: string) {
  const disp = getAccountAvatarDisplay(accountId)
  const palette = avatarThemeColors[disp.avatarTheme] || avatarThemeColors.brand
  return {
    backgroundColor: palette.bg,
    color: palette.fg,
  }
}

function generateVerifyCode() {
  const chars = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ'
  let next = ''
  for (let i = 0; i < 4; i++) {
    next += chars[Math.floor(Math.random() * chars.length)]
  }
  verifyCode.value = next
}

onMounted(() => {
  generateVerifyCode()
  if (currentAccount.value) {
    identifier.value = currentAccount.value.email
  }
})

function fillDemoAccount(acc: AdminAccountItem) {
  errorMsg.value = ''
  successMsg.value = ''
  const prof = ensurePersonalProfile(acc.id)
  identifier.value = acc.email
  password.value = prof.passwordPlain
  verifyInput.value = verifyCode.value
}

function quickLoginDemoAccount(acc: AdminAccountItem) {
  fillDemoAccount(acc)
  const res = authenticateCrmLogin({
    identifier: acc.email,
    password: ensurePersonalProfile(acc.id).passwordPlain,
    rememberMe: rememberMe.value,
    method: '测试快捷登录',
  })
  if (!res.ok) {
    errorMsg.value = res.message
    generateVerifyCode()
    verifyInput.value = ''
    return
  }
  errorMsg.value = ''
  successMsg.value = res.message
  previewFullscreen.value = false
  notifyToast(res.message, 'success')
  if (res.account) emit('logged-in', res.account)
}

function handleLoginSubmit() {
  errorMsg.value = ''
  successMsg.value = ''
  if (!identifier.value.trim()) {
    errorMsg.value = '请输入企业邮箱或员工工号'
    return
  }
  if (!password.value) {
    errorMsg.value = '请输入登录密码'
    return
  }
  if (verifyInput.value.trim().toUpperCase() !== verifyCode.value.toUpperCase()) {
    errorMsg.value = '验证码不正确，请重新输入'
    generateVerifyCode()
    verifyInput.value = ''
    return
  }

  const res = authenticateCrmLogin({
    identifier: identifier.value,
    password: password.value,
    rememberMe: rememberMe.value,
    method: '密码登录',
  })
  if (!res.ok) {
    errorMsg.value = res.message
    generateVerifyCode()
    verifyInput.value = ''
    return
  }

  successMsg.value = res.message
  previewFullscreen.value = false
  notifyToast(res.message, 'success')
  if (res.account) emit('logged-in', res.account)
}

function handleLogoutToLogin() {
  logoutCrmSession()
  password.value = ''
  verifyInput.value = ''
  successMsg.value = ''
  errorMsg.value = ''
  generateVerifyCode()
}

useModalEsc([
  () => {
    if (previewFullscreen.value && !props.fullscreen) {
      previewFullscreen.value = false
      return true
    }
    return false
  },
])
</script>

<template>
  <div class="login-canvas" :class="{ 'is-fullscreen': isFullOverlay }">
    <!-- 右上角极简悬浮工具（不抢视觉焦点） -->
    <div v-if="!props.fullscreen" class="canvas-corner-tools">
      <span class="current-pill">
        当前：<strong>{{ store.currentUser.value.name }}</strong>
      </span>
      <button
        v-if="crmAuthSession.isLoggedIn && !isFullOverlay"
        type="button"
        class="ghost-tool-btn"
        @click="handleLogoutToLogin"
      >
        <LogOut :size="13" />
        退出会话
      </button>
      <button
        type="button"
        class="ghost-tool-btn"
        @click="previewFullscreen = !previewFullscreen"
      >
        <Minimize2 v-if="previewFullscreen" :size="13" />
        <Maximize2 v-else :size="13" />
        {{ previewFullscreen ? '退出全屏 (ESC)' : '全屏预览' }}
      </button>
    </div>

    <!-- 居中极简大气登录主体 -->
    <div class="login-center-wrap">
      <div class="login-card">
        <!-- 品牌头 -->
        <header class="login-header">
          <img :src="logoUrl" alt="SUNSHINE" class="login-logo" />
          <h1>欢迎登录 SUNSHINE CRM</h1>
          <p>正阳信息 · 国际再生资源 B2B 客户关系管理平台</p>
        </header>

        <!-- 状态反馈 -->
        <div v-if="errorMsg" class="login-notice is-error" role="alert">
          <AlertCircle :size="15" />
          <span>{{ errorMsg }}</span>
        </div>

        <div v-if="successMsg" class="login-notice is-success" role="status">
          <CheckCircle2 :size="15" />
          <span>{{ successMsg }}</span>
        </div>

        <!-- 核心表单 -->
        <form class="login-form" @submit.prevent="handleLoginSubmit">
          <label class="form-item">
            <span>账号</span>
            <input
              v-model="identifier"
              type="text"
              autocomplete="username"
              class="login-input"
              placeholder="请输入企业邮箱或工号"
            />
          </label>

          <label class="form-item">
            <div class="label-row">
              <span>密码</span>
              <button
                type="button"
                class="text-link-btn"
                @click="showForgotTip = !showForgotTip"
              >
                忘记密码？
              </button>
            </div>
            <div class="pwd-box">
              <input
                v-model="password"
                :type="showPassword ? 'text' : 'password'"
                autocomplete="current-password"
                class="login-input has-eye"
                placeholder="请输入登录密码"
              />
              <button
                type="button"
                class="eye-btn"
                :aria-label="showPassword ? '隐藏密码' : '显示密码'"
                @click="showPassword = !showPassword"
              >
                <EyeOff v-if="showPassword" :size="16" />
                <Eye v-else :size="16" />
              </button>
            </div>
          </label>

          <div v-if="showForgotTip" class="forgot-inline">
            请联系系统管理员（刘刚）在「平台管理 → 账号管理」中重置登录密码。
          </div>

          <div class="form-item">
            <span>验证码</span>
            <div class="captcha-row">
              <input
                v-model="verifyInput"
                type="text"
                maxlength="4"
                class="login-input captcha-input tabular-nums"
                placeholder="输入 4 位验证码"
              />
              <button
                type="button"
                class="captcha-pill tabular-nums"
                title="点击换一张"
                @click="generateVerifyCode"
              >
                <span class="vc-chars">{{ verifyCode }}</span>
                <RefreshCw :size="13" class="vc-icon" />
              </button>
            </div>
          </div>

          <label class="remember-line">
            <input v-model="rememberMe" type="checkbox" />
            <span>记住登录状态</span>
          </label>

          <button type="submit" class="login-primary-btn login-submit-btn">
            登 录
          </button>
        </form>

        <!-- 底部收敛式测试环境快捷填充（默认收起，保持主界面极简纯粹） -->
        <div class="quick-demo-drawer">
          <button
            type="button"
            class="quick-demo-toggle"
            :class="{ open: showDemoQuick }"
            @click="showDemoQuick = !showDemoQuick"
          >
            <span>测试环境团队账号快捷登录</span>
            <ChevronDown :size="14" class="qd-chevron" />
          </button>

          <div v-if="showDemoQuick" class="demo-account-grid">
            <div
              v-for="acc in adminState.accounts"
              :key="acc.id"
              class="demo-acc-card"
              :class="{
                active: store.currentUser.value.id === acc.id,
                disabled: acc.status !== 'active',
              }"
            >
              <button
                type="button"
                class="demo-fill-main"
                :title="`填充 ${acc.name} (${acc.email})`"
                @click="fillDemoAccount(acc)"
              >
                <span class="demo-avatar" :style="getAvatarStyle(acc.id)">
                  <img
                    v-if="getAccountAvatarDisplay(acc.id).avatarDataUrl"
                    :src="getAccountAvatarDisplay(acc.id).avatarDataUrl"
                    :alt="acc.name"
                  />
                  <template v-else>{{ getAccountAvatarDisplay(acc.id).avatarText }}</template>
                </span>
                <span class="demo-meta">
                  <strong>{{ acc.name }}</strong>
                  <small>{{ acc.status === 'active' ? acc.roleLabel : '已停用' }}</small>
                </span>
              </button>
              <button
                type="button"
                class="demo-direct-btn"
                :title="`直接以 ${acc.name} 登录`"
                @click="quickLoginDemoAccount(acc)"
              >
                <ArrowRight :size="13" />
              </button>
            </div>
          </div>
        </div>
      </div>

      <footer class="login-copyright">
        © 2026 正阳信息 · SUNSHINE International Recycling B2B Platform
      </footer>
    </div>
  </div>
</template>

<style scoped>
.login-canvas {
  position: relative;
  min-height: calc(100vh - 190px);
  padding: 44px 20px 36px;
  border-radius: 16px;
  background:
    radial-gradient(640px circle at 50% 0%, rgba(237, 109, 30, 0.06), transparent 70%),
    #f7f9fb;
  border: 1px solid var(--crm-border);
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
}

.login-canvas.is-fullscreen {
  position: fixed;
  inset: 0;
  z-index: 220;
  min-height: 100vh;
  border: 0;
  border-radius: 0;
  padding: 36px 20px;
  overflow-y: auto;
  background:
    radial-gradient(820px circle at 50% -6%, rgba(237, 109, 30, 0.07), transparent 68%),
    #f6f8fa;
}

.canvas-corner-tools {
  position: absolute;
  top: 16px;
  right: 18px;
  display: flex;
  align-items: center;
  gap: 8px;
}

.current-pill {
  font-size: 12px;
  color: var(--crm-text-muted);
  padding: 5px 10px;
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.85);
  border: 1px solid var(--crm-border);
}

.current-pill strong {
  color: var(--crm-ink);
  font-weight: 600;
}

.ghost-tool-btn {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  height: 30px;
  padding: 0 11px;
  border-radius: 999px;
  border: 1px solid var(--crm-border);
  background: #ffffff;
  font-size: 12px;
  color: var(--crm-text-secondary);
  cursor: pointer;
  transition: border-color 0.15s, color 0.15s;
}

.ghost-tool-btn:hover {
  border-color: var(--crm-border-strong);
  color: var(--crm-ink);
}

.login-center-wrap {
  width: 100%;
  max-width: 428px;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 20px;
}

.login-card {
  width: 100%;
  background: #ffffff;
  border: 1px solid #e6eaf0;
  border-radius: 18px;
  padding: 40px 38px 30px;
  box-shadow:
    0 2px 6px rgba(24, 39, 60, 0.03),
    0 18px 48px rgba(24, 39, 60, 0.06);
  display: flex;
  flex-direction: column;
  gap: 22px;
}

.login-header {
  text-align: center;
  display: flex;
  flex-direction: column;
  align-items: center;
}

.login-logo {
  height: 36px;
  width: auto;
  object-fit: contain;
  margin-bottom: 16px;
}

.login-header h1 {
  font-size: 21px;
  font-weight: 650;
  color: var(--crm-ink);
  letter-spacing: -0.01em;
}

.login-header p {
  margin-top: 6px;
  font-size: 13px;
  color: var(--crm-text-muted);
}

.login-notice {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 10px 12px;
  border-radius: 10px;
  font-size: 12.5px;
  line-height: 1.5;
}

.login-notice.is-error {
  background: var(--crm-danger-soft);
  color: var(--crm-danger);
  border: 1px solid #f2cbc8;
}

.login-notice.is-success {
  background: var(--crm-success-soft);
  color: var(--crm-teal);
  border: 1px solid var(--crm-teal-border);
}

.login-form {
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.form-item {
  display: flex;
  flex-direction: column;
  gap: 7px;
  font-size: 13px;
  font-weight: 500;
  color: var(--crm-ink);
}

.label-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.text-link-btn {
  border: 0;
  background: none;
  padding: 0;
  font-size: 12px;
  font-weight: 400;
  color: var(--crm-text-muted);
  cursor: pointer;
}

.text-link-btn:hover {
  color: var(--crm-brand-active);
}

.login-input {
  width: 100%;
  height: 42px;
  padding: 0 13px;
  border-radius: 10px;
  border: 1px solid var(--crm-border-strong);
  background: #ffffff;
  font-size: 13.5px;
  color: var(--crm-ink);
  transition: border-color 0.15s, box-shadow 0.15s;
}

.login-input::placeholder {
  color: #98a4b5;
}

.login-input:focus {
  outline: none;
  border-color: var(--crm-brand);
  box-shadow: var(--crm-focus-ring);
}

.pwd-box {
  position: relative;
  display: flex;
  align-items: center;
}

.login-input.has-eye {
  padding-right: 38px;
}

.eye-btn {
  position: absolute;
  right: 10px;
  border: 0;
  background: none;
  padding: 4px;
  color: var(--crm-text-subtle);
  cursor: pointer;
  display: inline-flex;
  align-items: center;
}

.eye-btn:hover {
  color: var(--crm-ink);
}

.forgot-inline {
  margin-top: -6px;
  padding: 9px 12px;
  border-radius: 9px;
  background: var(--crm-bg-subtle);
  font-size: 12px;
  color: var(--crm-text-secondary);
  line-height: 1.5;
}

.captcha-row {
  display: flex;
  align-items: stretch;
  gap: 10px;
}

.captcha-input {
  flex: 1;
  letter-spacing: 0.06em;
}

.captcha-pill {
  min-width: 110px;
  padding: 0 13px;
  border-radius: 10px;
  border: 1px solid var(--crm-border-strong);
  background: #f6f8fa;
  display: inline-flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  cursor: pointer;
  transition: border-color 0.15s, background 0.15s;
}

.captcha-pill:hover {
  background: #eef2f6;
  border-color: #c5ced9;
}

.vc-chars {
  font-family: var(--crm-font-mono);
  font-size: 15.5px;
  font-weight: 700;
  letter-spacing: 0.2em;
  color: var(--crm-ink);
}

.vc-icon {
  color: var(--crm-text-subtle);
}

.remember-line {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  font-size: 12.5px;
  color: var(--crm-text-secondary);
  cursor: pointer;
  user-select: none;
}

.login-primary-btn {
  margin-top: 4px;
  width: 100%;
  height: 44px;
  border: 0;
  border-radius: 10px;
  background: var(--crm-brand);
  color: #ffffff;
  font-size: 14.5px;
  font-weight: 600;
  letter-spacing: 0.04em;
  cursor: pointer;
  transition: background-color 0.16s, transform 0.08s;
}

.login-primary-btn:hover {
  background: var(--crm-brand-hover);
}

.login-primary-btn:active {
  transform: translateY(1px);
}

.quick-demo-drawer {
  padding-top: 14px;
  border-top: 1px solid var(--crm-divider);
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.quick-demo-toggle {
  width: 100%;
  border: 0;
  background: none;
  padding: 2px 0;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 5px;
  font-size: 12px;
  color: var(--crm-text-muted);
  cursor: pointer;
  transition: color 0.15s;
}

.quick-demo-toggle:hover {
  color: var(--crm-ink);
}

.qd-chevron {
  transition: transform 0.18s;
}

.quick-demo-toggle.open .qd-chevron {
  transform: rotate(180deg);
}

.demo-account-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 6px;
}

.demo-acc-card {
  display: flex;
  align-items: stretch;
  border-radius: 8px;
  border: 1px solid var(--crm-border);
  background: var(--crm-bg-subtle);
  overflow: hidden;
  transition: border-color 0.15s, background 0.15s;
}

.demo-acc-card:hover {
  border-color: var(--crm-border-strong);
  background: #ffffff;
}

.demo-acc-card.active {
  border-color: var(--crm-brand-border);
  background: var(--crm-brand-soft);
}

.demo-acc-card.disabled {
  opacity: 0.55;
}

.demo-fill-main {
  flex: 1;
  min-width: 0;
  border: 0;
  background: none;
  padding: 6px 8px;
  display: flex;
  align-items: center;
  gap: 7px;
  text-align: left;
  cursor: pointer;
}

.demo-avatar {
  width: 24px;
  height: 24px;
  border-radius: 50%;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  font-size: 11px;
  font-weight: 700;
  flex: none;
  overflow: hidden;
}

.demo-avatar img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.demo-meta {
  display: flex;
  flex-direction: column;
  min-width: 0;
}

.demo-meta strong {
  font-size: 12px;
  color: var(--crm-ink);
  white-space: nowrap;
}

.demo-meta small {
  font-size: 10.5px;
  color: var(--crm-text-muted);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.demo-direct-btn {
  border: 0;
  border-left: 1px solid var(--crm-border);
  background: transparent;
  padding: 0 8px;
  color: var(--crm-text-muted);
  cursor: pointer;
  display: inline-flex;
  align-items: center;
}

.demo-direct-btn:hover {
  background: var(--crm-brand);
  color: #ffffff;
}

.login-copyright {
  font-size: 12px;
  color: var(--crm-text-subtle);
  text-align: center;
}

@media (max-width: 560px) {
  .login-card {
    padding: 30px 22px 24px;
  }

  .canvas-corner-tools {
    position: static;
    margin-bottom: 14px;
  }

  .demo-account-grid {
    grid-template-columns: minmax(0, 1fr);
  }
}
</style>
