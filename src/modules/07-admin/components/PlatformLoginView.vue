<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from 'vue'
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  ChevronDown,
  Eye,
  EyeOff,
  KeyRound,
  LogOut,
  Mail,
  Maximize2,
  Minimize2,
  RefreshCw,
  ShieldCheck,
  Smartphone,
} from 'lucide-vue-next'
import { notifyToast, useCrmStore } from '../../../shared/crmSharedStore'
import loginBgUrl from '../assets/login-hero-photo.jpg'
import type { AdminAccountItem, AvatarThemeKey } from '../adminTypes'
import {
  DEFAULT_DEMO_PASSWORD,
  type LoginResultPayload,
  authenticateCrmLogin,
  completeMandatoryPasswordChange,
  crmAuthSession,
  getAccountAvatarDisplay,
  logoutCrmSession,
  requestForgotPasswordCode,
  resetPasswordByForgotCode,
  useAdminState,
  verifyTwoFactorChallenge,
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

type LoginStep = 'credentials' | '2fa' | 'force_pwd' | 'forgot_pwd'
const loginStep = ref<LoginStep>('credentials')

const identifier = ref('')
const password = ref('')
const verifyInput = ref('')
const verifyCode = ref('S8K4')
const showPassword = ref(false)
const simulateAbnormal = ref(false)
const rememberMe = ref(true)
const showDemoQuick = ref(false)
const errorMsg = ref('')
const successMsg = ref('')
const previewFullscreen = ref(false)

// 忘记密码（找回密码）状态
const forgotIdentifier = ref('')
const forgotChannel = ref<'sms' | 'email'>('sms')
const forgotCodeInput = ref('')
const forgotNewPwd = ref('')
const forgotConfirmPwd = ref('')
const showForgotNewPwd = ref(false)
const forgotResendSeconds = ref(0)
let forgotCountdownTimer: ReturnType<typeof setInterval> | null = null
const pendingForgotTicket = ref<{
  resetId: string
  accountName: string
  accountEmail: string
  channel: 'sms' | 'email'
  targetLabel: string
  demoCodeHint: string
} | null>(null)

function clearForgotCountdown() {
  if (forgotCountdownTimer) {
    clearInterval(forgotCountdownTimer)
    forgotCountdownTimer = null
  }
  forgotResendSeconds.value = 0
}

function startForgotCountdown() {
  clearForgotCountdown()
  forgotResendSeconds.value = 60
  forgotCountdownTimer = setInterval(() => {
    if (forgotResendSeconds.value <= 1) {
      clearForgotCountdown()
    } else {
      forgotResendSeconds.value -= 1
    }
  }, 1000)
}

onUnmounted(() => {
  clearForgotCountdown()
})

const notices = [
  {
    title: '使用条款',
    text: '本测试站供正阳信息团队演示和联调。请使用测试账号和示例数据，勿录入真实客户资料、付款凭证或业务密钥。',
  },
  {
    title: '隐私说明',
    text: '本测试站在当前浏览器中保存账号资料、测试密码和操作记录。勾选“记住登录状态”后，重新打开浏览器仍可恢复会话。请勿使用真实密码。',
  },
  {
    title: '安全提示',
    text: '短信验证码和快捷登录仅用于测试。在共用设备上，请取消勾选“记住登录状态”，并在使用后退出登录。',
  },
]
const noticeDialog = ref<HTMLDialogElement>()
const activeNotice = ref(notices[0])
function openNotice(item: typeof notices[number]) {
  activeNotice.value = item
  noticeDialog.value?.showModal()
}

// 第二步：2FA 双因素挑战状态
const pending2fa = ref<{
  challengeId: string
  channel: 'sms' | 'email' | 'authenticator'
  reasonLabel: string
  targetLabel: string
  demoCodeHint: string
  accountName: string
} | null>(null)
const twoFactorInput = ref('')

// 第三步：首次登录 / 重置密码后强制改密状态
const pendingReset = ref<{
  resetToken: string
  accountName: string
} | null>(null)
const forceNewPwd = ref('')
const forceConfirmPwd = ref('')

const isFullOverlay = computed(() => Boolean(props.fullscreen || previewFullscreen.value))

const authenticatedAccount = computed(() =>
  crmAuthSession.isLoggedIn && crmAuthSession.loggedInAccountId
    ? adminState.accounts.find((a) => a.id === crmAuthSession.loggedInAccountId) || null
    : null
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
  const initAcc =
    authenticatedAccount.value ||
    adminState.accounts.find((a) => a.id === store.currentUser.value.id)
  if (initAcc) {
    identifier.value = initAcc.email
  }
})

function backToCredentialsStep() {
  loginStep.value = 'credentials'
  pending2fa.value = null
  pendingReset.value = null
  pendingForgotTicket.value = null
  clearForgotCountdown()
  twoFactorInput.value = ''
  forceNewPwd.value = ''
  forceConfirmPwd.value = ''
  forgotCodeInput.value = ''
  forgotNewPwd.value = ''
  forgotConfirmPwd.value = ''
  errorMsg.value = ''
  generateVerifyCode()
  verifyInput.value = ''
}

function openForgotPasswordStep() {
  errorMsg.value = ''
  successMsg.value = ''
  forgotIdentifier.value = identifier.value.trim()
  forgotChannel.value = 'sms'
  forgotCodeInput.value = ''
  forgotNewPwd.value = ''
  forgotConfirmPwd.value = ''
  showForgotNewPwd.value = false
  pendingForgotTicket.value = null
  clearForgotCountdown()
  loginStep.value = 'forgot_pwd'
}

function handleSendForgotCode() {
  errorMsg.value = ''
  successMsg.value = ''
  if (forgotResendSeconds.value > 0) return
  const res = requestForgotPasswordCode({
    identifier: forgotIdentifier.value,
    channel: forgotChannel.value,
  })
  if (!res.ok) {
    errorMsg.value = res.message
    return
  }
  pendingForgotTicket.value = {
    resetId: res.resetId,
    accountName: res.accountName,
    accountEmail: res.accountEmail,
    channel: res.channel,
    targetLabel: res.targetLabel,
    demoCodeHint: res.demoCodeHint,
  }
  forgotCodeInput.value = ''
  successMsg.value = res.message
  startForgotCountdown()
}

function handleForgotPasswordSubmit() {
  errorMsg.value = ''
  successMsg.value = ''
  if (!pendingForgotTicket.value) {
    errorMsg.value = '请先输入账号并点击「获取验证码」验证身份。'
    return
  }
  if (!/^\d{6}$/.test(forgotCodeInput.value.trim())) {
    errorMsg.value = '请输入 6 位数字验证码。'
    return
  }
  const res = resetPasswordByForgotCode({
    resetId: pendingForgotTicket.value.resetId,
    code: forgotCodeInput.value,
    newPassword: forgotNewPwd.value,
    confirmPassword: forgotConfirmPwd.value,
  })
  if (!res.ok) {
    errorMsg.value = res.message
    if (res.message.includes('已过期') || res.message.includes('已失效')) {
      pendingForgotTicket.value = null
      clearForgotCountdown()
    }
    return
  }
  const emailToFill = res.accountEmail || forgotIdentifier.value.trim()
  backToCredentialsStep()
  identifier.value = emailToFill
  password.value = ''
  successMsg.value = res.message
  notifyToast(res.message, 'success')
}

function fillDemoAccount(acc: AdminAccountItem) {
  errorMsg.value = ''
  successMsg.value = ''
  loginStep.value = 'credentials'
  identifier.value = acc.email
  password.value = ''
  verifyInput.value = verifyCode.value
}

function handleLoginOutcome(res: LoginResultPayload) {
  if (res.ok) {
    errorMsg.value = ''
    successMsg.value = res.message
    loginStep.value = 'credentials'
    pending2fa.value = null
    pendingReset.value = null
    password.value = ''
    twoFactorInput.value = ''
    forceNewPwd.value = ''
    forceConfirmPwd.value = ''
    previewFullscreen.value = false
    notifyToast(res.message, 'success')
    emit('logged-in', res.account)
    return
  }

  if (res.stage === 'require_2fa') {
    errorMsg.value = ''
    successMsg.value = ''
    pending2fa.value = {
      challengeId: res.challengeId,
      channel: res.channel,
      reasonLabel: res.reasonLabel,
      targetLabel: res.targetLabel,
      demoCodeHint: res.demoCodeHint,
      accountName: res.accountName,
    }
    twoFactorInput.value = ''
    loginStep.value = '2fa'
    return
  }

  if (res.stage === 'require_password_change') {
    errorMsg.value = ''
    successMsg.value = ''
    pendingReset.value = {
      resetToken: res.resetToken,
      accountName: res.accountName,
    }
    forceNewPwd.value = ''
    forceConfirmPwd.value = ''
    loginStep.value = 'force_pwd'
    return
  }

  errorMsg.value = res.message
  if (loginStep.value === 'credentials') {
    generateVerifyCode()
    verifyInput.value = ''
  }
}

function quickLoginDemoAccount(acc: AdminAccountItem) {
  errorMsg.value = ''
  successMsg.value = ''
  identifier.value = acc.email
  const res = authenticateCrmLogin({
    identifier: acc.email,
    rememberMe: rememberMe.value,
    method: '测试快捷登录',
  })
  handleLoginOutcome(res)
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
    simulateAbnormalEnvironment: simulateAbnormal.value,
    method: '密码登录',
  })
  handleLoginOutcome(res)
}

function handleVerify2faSubmit() {
  if (!pending2fa.value) return
  if (!/^\d{6}$/.test(twoFactorInput.value.trim())) {
    errorMsg.value = '请输入 6 位数字动态验证码'
    return
  }
  const res = verifyTwoFactorChallenge({
    challengeId: pending2fa.value.challengeId,
    code: twoFactorInput.value.trim(),
  })
  handleLoginOutcome(res)
}

function handleForcePasswordSubmit() {
  if (!pendingReset.value) return
  const res = completeMandatoryPasswordChange({
    resetToken: pendingReset.value.resetToken,
    newPassword: forceNewPwd.value,
    confirmPassword: forceConfirmPwd.value,
  })
  handleLoginOutcome(res)
}

function handleLogoutToLogin() {
  logoutCrmSession()
  backToCredentialsStep()
  successMsg.value = ''
}

useModalEsc([
  () => {
    if (noticeDialog.value?.open) {
      noticeDialog.value.close()
      return true
    }
    if (previewFullscreen.value && !props.fullscreen) {
      previewFullscreen.value = false
      return true
    }
    return false
  },
])
</script>

<template>
  <div
    class="login-canvas"
    :class="{ 'is-fullscreen': isFullOverlay }"
  >
    <header class="brand-bar">
      <div class="brand">
        <img :src="logoUrl" alt="SUNSHINE" />
        <span>以真实与专业，链接全球循环贸易</span>
      </div>
      <div v-if="!props.fullscreen" class="preview-tools">
        <span v-if="authenticatedAccount && !isFullOverlay" class="session-label">
          已登录 · {{ authenticatedAccount.name }}
        </span>
        <button v-if="crmAuthSession.isLoggedIn && !isFullOverlay" type="button" @click="handleLogoutToLogin">
          <LogOut :size="14" /> 退出登录
        </button>
        <button type="button" @click="previewFullscreen = !previewFullscreen">
          <Minimize2 v-if="previewFullscreen" :size="14" />
          <Maximize2 v-else :size="14" />
          {{ previewFullscreen ? '退出全屏 (Esc)' : '全屏预览' }}
        </button>
      </div>
    </header>

    <div class="login-stage-row">
      <div class="login-visual-stage">
        <img class="login-visual" :src="loginBgUrl" alt="SUNSHINE 国际再生资源港口、再生金属与全球供应链平台视觉" />
        <div class="visual-brand-overlay">
          <span class="vbo-pill">SUNSHINE · 全球再生资源 B2B 平台</span>
          <h2>正阳信息 SUNSHINE CRM</h2>
          <div class="vbo-tags">
            <span>客户跟进追踪</span>
            <span>360 客户档案</span>
            <span>背调与信用评级</span>
          </div>
        </div>
      </div>
      <section class="login-right-anchor" aria-labelledby="login-heading">
        <div class="login-card">
          <header class="login-header" id="login-heading">
            <template v-if="loginStep === 'credentials'">
              <h1>账号登录</h1>
              <p>欢迎使用正阳信息 SUNSHINE CRM</p>
            </template>
            <template v-else-if="loginStep === '2fa' && pending2fa">
              <h1>
                <ShieldCheck :size="20" class="step-inline-icon" />
                双因素安全验证
              </h1>
              <p>
                {{ pending2fa.accountName }} ·
                {{
                  pending2fa.channel === 'authenticator'
                    ? '请输入手机身份验证器上的 6 位动态码'
                    : `验证码已发往 ${pending2fa.targetLabel}（5分钟内有效）`
                }}
              </p>
            </template>
            <template v-else-if="loginStep === 'force_pwd' && pendingReset">
              <h1>
                <KeyRound :size="20" class="step-inline-icon" />
                首次登录请修改临时密码
              </h1>
              <p>{{ pendingReset.accountName }} · 为保障账号安全，请设置新的个人专属密码后进入系统</p>
            </template>
            <template v-else-if="loginStep === 'forgot_pwd'">
              <h1>
                <KeyRound :size="20" class="step-inline-icon" />
                找回密码
              </h1>
              <p>通过安全手机或绑定企业邮箱核验身份后重置登录密码</p>
            </template>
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

          <!-- ==================== 步骤 1：账号 + 密码 + 验证码 ==================== -->
          <form
            v-if="loginStep === 'credentials'"
            class="login-form"
            @submit.prevent="handleLoginSubmit"
          >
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
                  @click="openForgotPasswordStep"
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

            <div class="form-item">
              <label for="login-captcha">验证码</label>
              <div class="captcha-row">
                <input
                  id="login-captcha"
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

            <div class="login-options">
              <label class="remember-line">
                <input v-model="rememberMe" type="checkbox" /> 记住登录状态
              </label>
              <label class="remember-line">
                <input v-model="simulateAbnormal" type="checkbox" /> 模拟异地登录（测试）
              </label>
            </div>

            <button type="submit" class="login-primary-btn login-submit-btn">
              登录
            </button>
          </form>

          <!-- ==================== 步骤 2：2FA 双因素动态验证码核验 ==================== -->
          <form
            v-else-if="loginStep === '2fa' && pending2fa"
            class="login-form"
            @submit.prevent="handleVerify2faSubmit"
          >
            <label class="form-item">
              <span>{{ pending2fa.reasonLabel }} · {{ pending2fa.channel === 'sms' ? '安全手机短信验证码' : '动态安全码' }}</span>
              <input
                v-model="twoFactorInput"
                type="text"
                maxlength="6"
                inputmode="numeric"
                autocomplete="one-time-code"
                class="login-input tabular-nums otp-code-input"
                placeholder="请输入 6 位数字验证码"
              />
            </label>

            <div class="sim-2fa-hint tabular-nums">
              测试环境模拟动态码：<strong>{{ pending2fa.demoCodeHint }}</strong>
            </div>

            <button type="submit" class="login-primary-btn">
              验证并完成登录
            </button>

            <button type="button" class="back-step-btn" @click="backToCredentialsStep">
              <ArrowLeft :size="14" />
              返回账号密码登录
            </button>
          </form>

          <!-- ==================== 步骤 3：首次登录 / 重置后强制修改密码 ==================== -->
          <form
            v-else-if="loginStep === 'force_pwd' && pendingReset"
            class="login-form"
            @submit.prevent="handleForcePasswordSubmit"
          >
            <label class="form-item">
              <span>设置新登录密码（至少 6 位，不可与临时密码相同）</span>
              <input
                v-model="forceNewPwd"
                type="password"
                autocomplete="new-password"
                class="login-input"
                placeholder="请输入新的个人专属密码"
              />
            </label>

            <label class="form-item">
              <span>确认新登录密码</span>
              <input
                v-model="forceConfirmPwd"
                type="password"
                autocomplete="new-password"
                class="login-input"
                placeholder="请再次输入新密码"
              />
            </label>

            <button type="submit" class="login-primary-btn">
              保存新密码并进入系统
            </button>

            <button type="button" class="back-step-btn" @click="backToCredentialsStep">
              <ArrowLeft :size="14" />
              返回重新登录
            </button>
          </form>

          <!-- ==================== 步骤 4：忘记密码（手机/邮箱验证重置） ==================== -->
          <form
            v-else-if="loginStep === 'forgot_pwd'"
            class="login-form"
            @submit.prevent="handleForgotPasswordSubmit"
          >
            <label class="form-item">
              <span>员工账号（企业邮箱或工号）</span>
              <input
                v-model="forgotIdentifier"
                type="text"
                autocomplete="username"
                class="login-input"
                placeholder="请输入企业邮箱或员工工号（如 SUN-001）"
              />
            </label>

            <div class="form-item">
              <span>身份验证方式</span>
              <div class="forgot-channel-tabs">
                <button
                  type="button"
                  class="forgot-channel-btn"
                  :class="{ active: forgotChannel === 'sms' }"
                  @click="forgotChannel = 'sms'"
                >
                  <Smartphone :size="14" />
                  安全手机短信
                </button>
                <button
                  type="button"
                  class="forgot-channel-btn"
                  :class="{ active: forgotChannel === 'email' }"
                  @click="forgotChannel = 'email'"
                >
                  <Mail :size="14" />
                  企业邮箱验证码
                </button>
              </div>
            </div>

            <div class="form-item">
              <label for="forgot-otp-input">6 位安全验证码</label>
              <div class="captcha-row">
                <input
                  id="forgot-otp-input"
                  v-model="forgotCodeInput"
                  type="text"
                  maxlength="6"
                  inputmode="numeric"
                  autocomplete="one-time-code"
                  class="login-input captcha-input tabular-nums"
                  placeholder="请输入 6 位验证码"
                />
                <button
                  type="button"
                  class="forgot-send-btn tabular-nums"
                  :disabled="forgotResendSeconds > 0"
                  @click="handleSendForgotCode"
                >
                  {{ forgotResendSeconds > 0 ? `${forgotResendSeconds}s 后重发` : (pendingForgotTicket ? '重新获取' : '获取验证码') }}
                </button>
              </div>
            </div>

            <div v-if="pendingForgotTicket" class="sim-2fa-hint tabular-nums">
              已发往 {{ pendingForgotTicket.accountName }}（{{ pendingForgotTicket.targetLabel }}），测试环境模拟码：<strong>{{ pendingForgotTicket.demoCodeHint }}</strong>
            </div>

            <template v-if="pendingForgotTicket">
              <label class="form-item">
                <span>设置新密码（至少 6 位，需包含字母与数字）</span>
                <div class="pwd-box">
                  <input
                    v-model="forgotNewPwd"
                    :type="showForgotNewPwd ? 'text' : 'password'"
                    autocomplete="new-password"
                    class="login-input has-eye"
                    placeholder="请输入新的登录密码"
                  />
                  <button
                    type="button"
                    class="eye-btn"
                    :aria-label="showForgotNewPwd ? '隐藏新密码' : '显示新密码'"
                    @click="showForgotNewPwd = !showForgotNewPwd"
                  >
                    <EyeOff v-if="showForgotNewPwd" :size="16" />
                    <Eye v-else :size="16" />
                  </button>
                </div>
              </label>

              <label class="form-item">
                <span>确认新密码</span>
                <input
                  v-model="forgotConfirmPwd"
                  :type="showForgotNewPwd ? 'text' : 'password'"
                  autocomplete="new-password"
                  class="login-input"
                  placeholder="请再次输入新密码"
                />
              </label>
            </template>

            <button
              type="submit"
              class="login-primary-btn"
              :disabled="!pendingForgotTicket"
            >
              确认重置密码
            </button>

            <p class="forgot-fallback-tip">
              如安全手机与邮箱均无法接收验证码，请联系系统管理员（刘刚）在「平台管理 → 成员信息」中人工重置密码。
            </p>

            <button type="button" class="back-step-btn" @click="backToCredentialsStep">
              <ArrowLeft :size="14" />
              返回账号密码登录
            </button>
          </form>

          <!-- 底部收敛式测试环境快捷入口（默认收起） -->
          <div v-if="loginStep === 'credentials'" class="quick-demo-drawer">
            <button
              type="button"
              class="quick-demo-toggle"
              :class="{ open: showDemoQuick }"
              :aria-expanded="showDemoQuick"
              @click="showDemoQuick = !showDemoQuick"
            >
              <span>测试账号快捷登录</span>
              <ChevronDown :size="14" class="qd-chevron" />
            </button>

            <div v-if="showDemoQuick" class="demo-drawer-body">
              <p class="demo-hint-line tabular-nums">
                点击姓名填充邮箱（默认初始口令 <code>{{ DEFAULT_DEMO_PASSWORD }}</code>）；点右侧箭头联调切入。
              </p>
              <div class="demo-account-grid">
                <div
                  v-for="acc in adminState.accounts"
                  :key="acc.id"
                  class="demo-acc-card"
                  :class="{
                    active: authenticatedAccount?.id === acc.id,
                    disabled: acc.status !== 'active',
                  }"
                >
                  <button
                    type="button"
                    class="demo-fill-main"
                    :title="`填充 ${acc.name} (${acc.email}) 邮箱账号`"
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
                    :title="`测试环境联调登录 ${acc.name}`"
                    @click="quickLoginDemoAccount(acc)"
                  >
                    <ArrowRight :size="13" />
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>
    </div>

    <footer class="login-footer">
      <nav aria-label="条款与声明">
        <button v-for="item in notices" :key="item.title" type="button" @click="openNotice(item)">
          {{ item.title }}
        </button>
      </nav>
      <span>© 2026 正阳信息 · SUNSHINE CRM</span>
    </footer>

    <dialog ref="noticeDialog" class="notice-dialog" aria-labelledby="notice-title">
      <h2 id="notice-title">{{ activeNotice.title }}</h2>
      <p>{{ activeNotice.text }}</p>
      <form method="dialog"><button class="crm-btn crm-btn-primary">关闭</button></form>
    </dialog>
  </div>
</template>

<style scoped>
.login-canvas {
  container-type: inline-size;
  min-height: 100%;
  display: grid;
  grid-template-rows: auto 1fr auto;
  min-width: 0;
  background: #f5f7fa;
  color: var(--crm-ink);
  --bar-padding: 24px;
}

.login-canvas.is-fullscreen {
  position: fixed;
  inset: 0;
  z-index: 220;
  overflow-y: auto;
  overscroll-behavior: contain;
  --bar-padding: clamp(24px, 4vw, 80px);
}

.brand-bar, .brand, .preview-tools, .preview-tools button,
.login-footer, .login-footer nav, .login-options {
  display: flex;
  align-items: center;
}

.brand-bar {
  background: #fff;
  justify-content: space-between;
  gap: 14px;
  padding: 10px var(--bar-padding);
  border-bottom: 1px solid var(--crm-divider);
  flex-wrap: wrap;
}

.brand {
  gap: 20px;
  font-size: 15px;
  font-weight: 500;
  color: var(--crm-text-secondary);
  letter-spacing: .04em;
}

.brand img {
  width: 116px;
  height: auto;
  flex: none;
}

.is-fullscreen .brand img { width: 144px; }
.brand span {
  padding-left: 20px;
  border-left: 1px solid var(--crm-border-strong);
}

.preview-tools {
  gap: 12px;
  font-size: 12px;
  color: var(--crm-text-muted);
}

.preview-tools button, .login-footer button {
  cursor: pointer;
  background: transparent;
  border: 0;
  color: var(--crm-text-secondary);
  font-size: inherit;
  gap: 6px;
  padding: 6px 0;
}

.preview-tools button:hover, .login-footer button:hover {
  color: var(--crm-brand-active);
}

.login-stage-row {
  width: min(100%, 1440px);
  margin: auto;
  display: grid;
  grid-template-columns: minmax(0, 1.1fr) minmax(340px, 1fr);
  align-items: stretch;
  padding: 20px var(--bar-padding);
  gap: clamp(24px, 4cqw, 70px);
}

.login-visual-stage {
  position: relative;
  /* 由登录框决定行高，视觉容器严格等高填充所在的网格。 */
  contain: size;
  min-height: 0;
  height: 100%;
  border-radius: 16px;
  overflow: hidden;
  background: #0F1E36;
  box-shadow: 0 10px 28px rgb(15 30 54 / 14%);
}

.login-visual {
  display: block;
  width: 100%;
  height: 100%;
  object-fit: cover;
  object-position: center 55%;
}

.visual-brand-overlay {
  position: absolute;
  inset: auto 0 0 0;
  padding: 28px 24px 20px;
  background: linear-gradient(180deg, rgba(11, 23, 42, 0) 0%, rgba(11, 23, 42, 0.78) 54%, rgba(11, 23, 42, 0.92) 100%);
  color: #FFFFFF;
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.vbo-pill {
  align-self: flex-start;
  padding: 3px 10px;
  border-radius: 999px;
  font-size: 11px;
  font-weight: 600;
  letter-spacing: 0.04em;
  background: rgba(237, 109, 30, 0.24);
  border: 1px solid rgba(246, 172, 29, 0.45);
  color: #FFD7B5;
}

.visual-brand-overlay h2 {
  font-size: clamp(17px, 1.8cqw, 22px);
  font-weight: 700;
  letter-spacing: -0.01em;
  color: #FFFFFF;
  margin: 0;
}

.vbo-tags {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.vbo-tags span {
  padding: 3px 9px;
  border-radius: 6px;
  font-size: 11px;
  color: rgba(241, 245, 249, 0.92);
  background: rgba(255, 255, 255, 0.11);
  border: 1px solid rgba(255, 255, 255, 0.16);
  backdrop-filter: blur(6px);
}

.login-right-anchor {
  width: 100%;
  max-width: 452px;
  justify-self: center;
}

.login-card {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  min-height: min(48cqw, 540px);
  align-content: center;
  gap: 18px;
  padding: clamp(24px, 2.6cqw, 36px);
  border: 1px solid var(--crm-border);
  border-radius: 16px;
  background: #fff;
  box-shadow: 0 3px 8px rgb(32 45 64 / 3%), 0 14px 36px rgb(32 45 64 / 7%);
}

.login-options {
  flex-wrap: wrap;
  justify-content: space-between;
  gap: 8px;
}

.remember-line input { accent-color: var(--crm-brand); }

.login-header {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
}

.login-header h1 {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  font-size: 26px;
  font-weight: 650;
  color: var(--crm-ink);
  letter-spacing: -0.01em;
}

.step-inline-icon {
  color: var(--crm-brand);
}

.login-header p {
  margin-top: 5px;
  font-size: 14px;
  color: var(--crm-text-muted);
  line-height: 1.55;
}

.login-notice {
  display: flex;
  align-items: flex-start;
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
  gap: 15px;
}

.form-item {
  display: flex;
  flex-direction: column;
  gap: 6px;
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
  min-width: 0;
  width: 100%;
  height: 44px;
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

.otp-code-input {
  text-align: center;
  font-size: 18px;
  font-weight: 700;
  letter-spacing: 0.35em;
}

.sim-2fa-hint {
  padding: 8px 11px;
  border-radius: 8px;
  background: var(--crm-teal-soft);
  color: var(--crm-teal);
  font-size: 12px;
  text-align: center;
}

.back-step-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 5px;
  border: 0;
  background: none;
  padding: 4px 0;
  font-size: 12.5px;
  color: var(--crm-text-muted);
  cursor: pointer;
}

.back-step-btn:hover {
  color: var(--crm-ink);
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
  margin-top: 2px;
  width: 100%;
  height: 46px;
  border: 0;
  border-radius: 24px;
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
  padding-top: 12px;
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

.demo-drawer-body {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.demo-hint-line {
  font-size: 11px;
  color: var(--crm-text-muted);
  line-height: 1.5;
  text-align: center;
}

.demo-hint-line code {
  padding: 1px 5px;
  border-radius: 4px;
  background: var(--crm-bg-subtle);
  border: 1px solid var(--crm-border);
  color: var(--crm-ink);
  font-family: var(--crm-font-mono);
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

.forgot-channel-tabs {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 8px;
}

.forgot-channel-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  height: 36px;
  border-radius: 8px;
  border: 1px solid var(--crm-border-strong);
  background: #ffffff;
  color: var(--crm-text-secondary);
  font-size: 12.5px;
  font-weight: 500;
  cursor: pointer;
  transition: border-color 0.15s, background-color 0.15s, color 0.15s;
}

.forgot-channel-btn:hover {
  border-color: var(--crm-brand);
  color: var(--crm-brand-active);
}

.forgot-channel-btn.active {
  border-color: var(--crm-brand);
  background: #fff6ee;
  color: var(--crm-brand-active);
  font-weight: 600;
}

.forgot-send-btn {
  flex-shrink: 0;
  min-width: 112px;
  height: 40px;
  padding: 0 12px;
  border-radius: 8px;
  border: 1px solid var(--crm-brand-border);
  background: #fff6ee;
  color: var(--crm-brand-active);
  font-size: 12.5px;
  font-weight: 600;
  cursor: pointer;
  transition: background-color 0.15s, opacity 0.15s;
}

.forgot-send-btn:hover:not(:disabled) {
  background: #ffebd8;
}

.forgot-send-btn:disabled {
  opacity: 0.6;
  cursor: not-allowed;
}

.forgot-fallback-tip {
  margin: 0;
  font-size: 11.5px;
  line-height: 1.55;
  color: var(--crm-text-muted);
}

.login-primary-btn:disabled {
  opacity: 0.55;
  cursor: not-allowed;
}

.login-footer {
  flex-wrap: wrap;
  justify-content: center;
  gap: 4px 24px;
  background: #eff2f6;
  border-top: 1px solid var(--crm-border);
  color: var(--crm-text-muted);
  font-size: 12px;
  padding: 13px 16px;
}

.login-footer button { padding-inline: 14px; }
.login-footer button + button { box-shadow: -1px 0 var(--crm-border); }

.notice-dialog {
  margin: auto;
  padding: 28px;
  width: min(420px, 90vw);
  border: none;
  border-radius: 16px;
  color: var(--crm-ink);
}

.notice-dialog::backdrop { background: rgb(24 39 60 / 38%); }
.notice-dialog h2 { font-size: 18px; }
.notice-dialog p { margin: 16px 0 24px; line-height: 1.8; font-size: 14px; }
.notice-dialog form { text-align: right; }

@media (max-height: 830px) {
  .login-canvas:not(.is-fullscreen) .login-stage-row { padding-block: 14px; }
  .login-canvas:not(.is-fullscreen) .login-card { gap: 14px; padding-block: 18px; }
  .login-canvas:not(.is-fullscreen) .login-form { gap: 12px; }
  .login-canvas:not(.is-fullscreen) .login-footer { padding-block: 8px; }
}

@container (max-width: 860px) {
  .brand { font-size: 13px; gap: 12px; }
  .brand span { padding-left: 12px; }
  .session-label { display: none; }
}

@container (max-width: 700px) {
  .brand-bar { justify-content: center; padding-inline: 12px; }
  .brand { flex-direction: column; gap: 6px; }
  .brand span { padding: 0; border: none; }
  .login-stage-row { grid-template-columns: minmax(0, 1fr); padding: 20px 12px; }
  .login-visual-stage { contain: none; width: min(100%, 452px); height: 220px; justify-self: center; }
  .login-card { padding: 20px; }
  .login-header h1 { font-size: 22px; }
  .login-footer { flex-direction: column; }
  .demo-account-grid { grid-template-columns: minmax(0, 1fr); }
}
</style>
