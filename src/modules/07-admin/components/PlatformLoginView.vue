<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  Crown,
  Eye,
  EyeOff,
  HelpCircle,
  KeyRound,
  LogIn,
  LogOut,
  Mail,
  Maximize2,
  Minimize2,
  RefreshCw,
  ShieldCheck,
  UserCog,
  Zap,
} from 'lucide-vue-next'
import { notifyToast, useCrmStore } from '../../../shared/crmSharedStore'
import type { AdminAccountItem, AvatarThemeKey } from '../adminTypes'
import {
  DEFAULT_DEMO_PASSWORD,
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
const errorMsg = ref('')
const successMsg = ref('')
const previewFullscreen = ref(false)

const isFullOverlay = computed(() => Boolean(props.fullscreen || previewFullscreen.value))

const currentAccount = computed(() =>
  adminState.accounts.find((a) => a.id === store.currentUser.value.id)
)

const avatarThemeColors: Record<AvatarThemeKey, { bg: string; fg: string; border: string }> = {
  brand: { bg: '#FFF5EC', fg: '#B94A0C', border: '#F2D6BE' },
  teal: { bg: '#EDF7F4', fg: '#0F766E', border: '#CDE6DF' },
  navy: { bg: '#EFF4FA', fg: '#2C4C7E', border: '#CBD9EC' },
  amber: { bg: '#FCF6E9', fg: '#996019', border: '#EFE0BD' },
  rose: { bg: '#FDF1EF', fg: '#BF413B', border: '#F3CECA' },
  slate: { bg: '#F0F4F7', fg: '#44546A', border: '#D9DFE7' },
}

function getAvatarStyle(accountId: string) {
  const disp = getAccountAvatarDisplay(accountId)
  const palette = avatarThemeColors[disp.avatarTheme] || avatarThemeColors.brand
  return {
    backgroundColor: palette.bg,
    color: palette.fg,
    borderColor: palette.border,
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
    errorMsg.value = '请输入企业登录邮箱、员工工号或姓名。'
    return
  }
  if (!password.value) {
    errorMsg.value = '请输入登录密码。'
    return
  }
  if (verifyInput.value.trim().toUpperCase() !== verifyCode.value.toUpperCase()) {
    errorMsg.value = '安全验证码填写有误，请核对右侧 4 位字符（不区分大小写）。'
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
  <div class="login-page-host" :class="{ 'is-fullscreen': isFullOverlay }">
    <!-- 模块内嵌态顶部状态控制条（全屏独立登录时不显示） -->
    <div v-if="!isFullOverlay" class="crm-card session-status-bar">
      <div class="ssb-left">
        <span
          class="crm-badge"
          :class="crmAuthSession.isLoggedIn ? 'crm-badge-success' : 'crm-badge-info'"
        >
          <ShieldCheck :size="13" />
          {{ crmAuthSession.isLoggedIn ? '已通过登录鉴权' : '测试环境沙盒视角' }}
        </span>
        <span class="ssb-text">
          当前活跃身份：<strong>{{ store.currentUser.value.name }}</strong>
          （{{ currentAccount?.staffCode || 'SUN' }} · {{ currentAccount?.department || store.currentUser.value.department }} · {{ store.currentUser.value.roleLabel }}）
        </span>
      </div>
      <div class="ssb-actions">
        <button
          type="button"
          class="crm-btn crm-btn-outline crm-btn-sm"
          @click="emit('open-personal-settings')"
        >
          <UserCog :size="14" />
          个人账号设置
        </button>
        <button
          type="button"
          class="crm-btn crm-btn-soft crm-btn-sm"
          @click="previewFullscreen = true"
        >
          <Maximize2 :size="14" />
          全屏预览登录页
        </button>
        <button
          v-if="crmAuthSession.isLoggedIn"
          type="button"
          class="crm-btn crm-btn-outline crm-btn-sm"
          @click="handleLogoutToLogin"
        >
          <LogOut :size="14" />
          退出登录会话
        </button>
      </div>
    </div>

    <!-- 登录主舞台（支持内嵌与全屏两种容器尺寸） -->
    <div class="login-stage">
      <button
        v-if="previewFullscreen && !props.fullscreen"
        type="button"
        class="crm-btn crm-btn-outline crm-btn-sm exit-preview-btn"
        @click="previewFullscreen = false"
      >
        <Minimize2 :size="14" />
        退出全屏预览 (ESC)
      </button>

      <div class="login-shell crm-card">
        <!-- 左侧：SUNSHINE 国际再生资源 B2B 品牌与安全规范面板 -->
        <aside class="login-brand-panel">
          <div>
            <div class="brand-logo-row">
              <img :src="logoUrl" alt="SUNSHINE" class="brand-logo-img" />
              <span class="brand-divider"></span>
              <span class="brand-crm-tag">CRM 业务平台</span>
            </div>

            <h2 class="brand-headline">
              正阳信息 · 全球再生资源<br />B2B 客户关系与交易协同工作台
            </h2>
            <p class="brand-sub">
              打通 SUNSHINE 官网会员认证、供求市场活跃追踪、双主档查重、客群续签回访与 AI 背调评级。
            </p>

            <ul class="brand-points">
              <li>
                <CheckCircle2 :size="16" class="pt-icon" />
                <div>
                  <strong>单账号精细化可见范围</strong>
                  <span>严格区分个人线索、公司客户、公海脱敏与部门管理权限边界</span>
                </div>
              </li>
              <li>
                <CheckCircle2 :size="16" class="pt-icon" />
                <div>
                  <strong>密码与多终端会话实时联动</strong>
                  <span>个人设置改密或管理员重置密码后，登录页即时采用新凭证核验</span>
                </div>
              </li>
              <li>
                <CheckCircle2 :size="16" class="pt-icon" />
                <div>
                  <strong>全链路安全审计留痕</strong>
                  <span>每次登录、权限变更、交接与黑名单风控均自动记入平台操作日志</span>
                </div>
              </li>
            </ul>
          </div>

          <div class="brand-footer-note tabular-nums">
            <span>SUNSHINE International Recycling B2B Platform</span>
            <span>默认测试口令：<code>{{ DEFAULT_DEMO_PASSWORD }}</code></span>
          </div>
        </aside>

        <!-- 右侧：账号/邮箱 + 密码 + 验证码 + 记住状态 + 7人快捷填充 -->
        <section class="login-form-panel">
          <div class="form-head">
            <h3>账号安全登录</h3>
            <p>支持使用企业绑定邮箱、员工工号（如 SUN-001）或姓名登录系统</p>
          </div>

          <div v-if="errorMsg" class="login-alert is-error" role="alert">
            <AlertCircle :size="16" />
            <span>{{ errorMsg }}</span>
          </div>

          <div v-if="successMsg" class="login-alert is-success" role="status">
            <CheckCircle2 :size="16" />
            <span>{{ successMsg }}</span>
          </div>

          <form class="auth-form" @submit.prevent="handleLoginSubmit">
            <label class="auth-field">
              <span>企业邮箱 / 员工工号</span>
              <div class="input-with-icon">
                <Mail :size="15" class="in-icon" />
                <input
                  v-model="identifier"
                  type="text"
                  autocomplete="username"
                  class="crm-input has-left-icon"
                  placeholder="name@sunshinescrap.com 或 SUN-001"
                />
              </div>
            </label>

            <label class="auth-field">
              <span>登录密码</span>
              <div class="input-with-icon">
                <KeyRound :size="15" class="in-icon" />
                <input
                  v-model="password"
                  :type="showPassword ? 'text' : 'password'"
                  autocomplete="current-password"
                  class="crm-input has-left-icon has-right-btn"
                  placeholder="请输入登录密码"
                />
                <button
                  type="button"
                  class="eye-toggle-btn"
                  :aria-label="showPassword ? '隐藏密码' : '显示密码'"
                  @click="showPassword = !showPassword"
                >
                  <EyeOff v-if="showPassword" :size="15" />
                  <Eye v-else :size="15" />
                </button>
              </div>
            </label>

            <div class="auth-field">
              <span>安全验证码</span>
              <div class="verify-row">
                <input
                  v-model="verifyInput"
                  type="text"
                  maxlength="4"
                  class="crm-input tabular-nums verify-input"
                  placeholder="输入右侧 4 位验证码"
                />
                <button
                  type="button"
                  class="verify-code-box tabular-nums"
                  title="点击刷新验证码"
                  @click="generateVerifyCode"
                >
                  <span class="vc-chars">{{ verifyCode }}</span>
                  <RefreshCw :size="13" class="vc-refresh" />
                </button>
              </div>
            </div>

            <div class="remember-row">
              <label class="remember-check">
                <input v-model="rememberMe" type="checkbox" />
                <span>记住登录状态（本机保持会话）</span>
              </label>
              <button
                type="button"
                class="forgot-btn"
                @click="showForgotTip = !showForgotTip"
              >
                <HelpCircle :size="13" />
                忘记密码？
              </button>
            </div>

            <div v-if="showForgotTip" class="forgot-tip-box">
              请联系平台最高管理员 <strong>刘刚（平台总经办）</strong> 在【07 平台管理 → 账号管理】点击对应员工行的「重置密码」生成临时登录口令。
            </div>

            <button type="submit" class="crm-btn crm-btn-primary login-submit-btn">
              <LogIn :size="16" />
              登录 SUNSHINE CRM
              <ArrowRight :size="15" />
            </button>
          </form>

          <!-- 底部：测试环境团队账号一键填充 / 快捷切换 -->
          <div class="demo-quick-section">
            <div class="dqs-head">
              <span>
                <Zap :size="13" />
                测试环境团队账号快捷填充（点击填充表单，点右侧箭头直接登录）
              </span>
            </div>

            <div class="demo-account-grid">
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
                  :title="`填充 ${acc.name} (${acc.email}) 的登录凭证`"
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
                    <strong>
                      {{ acc.name }}
                      <Crown v-if="acc.isSuperAdmin" :size="11" class="crown-inline" />
                    </strong>
                    <small>{{ acc.status === 'active' ? acc.roleLabel : '已停用冻结' }}</small>
                  </span>
                </button>
                <button
                  type="button"
                  class="demo-direct-btn"
                  :title="`一键切换登录为 ${acc.name}`"
                  @click="quickLoginDemoAccount(acc)"
                >
                  <ArrowRight :size="13" />
                </button>
              </div>
            </div>
          </div>
        </section>
      </div>
    </div>
  </div>
</template>

<style scoped>
.login-page-host {
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.login-page-host.is-fullscreen {
  position: fixed;
  inset: 0;
  z-index: 220;
  background:
    radial-gradient(circle at 12% 18%, rgba(237, 109, 30, 0.08), transparent 36%),
    radial-gradient(circle at 88% 82%, rgba(15, 118, 110, 0.07), transparent 38%),
    var(--crm-bg-canvas);
  overflow-y: auto;
  padding: 24px;
  justify-content: center;
}

.session-status-bar {
  padding: 12px 16px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  flex-wrap: wrap;
}

.ssb-left {
  display: flex;
  align-items: center;
  gap: 10px;
  flex-wrap: wrap;
  font-size: 13px;
  color: var(--crm-text-secondary);
}

.ssb-text strong {
  color: var(--crm-ink);
}

.ssb-actions {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}

.login-stage {
  position: relative;
  width: 100%;
  max-width: 1040px;
  margin: 0 auto;
}

.exit-preview-btn {
  position: fixed;
  top: 18px;
  right: 22px;
  z-index: 230;
  background: #ffffff;
}

.login-shell {
  display: grid;
  grid-template-columns: minmax(290px, 0.92fr) minmax(340px, 1.08fr);
  overflow: hidden;
  border: 1px solid var(--crm-border);
  box-shadow: var(--crm-shadow-sm);
}

.login-brand-panel {
  padding: 30px 28px;
  background: linear-gradient(165deg, #fffaf5 0%, #f6f9fb 100%);
  border-right: 1px solid var(--crm-border);
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  gap: 24px;
}

.brand-logo-row {
  display: flex;
  align-items: center;
  gap: 10px;
}

.brand-logo-img {
  height: 32px;
  width: auto;
  object-fit: contain;
}

.brand-divider {
  width: 1px;
  height: 16px;
  background: var(--crm-border-strong);
}

.brand-crm-tag {
  font-size: 13px;
  font-weight: 700;
  color: var(--crm-ink);
  letter-spacing: 0.02em;
}

.brand-headline {
  margin-top: 20px;
  font-size: 20px;
  line-height: 1.45;
  color: var(--crm-ink);
  font-weight: 700;
}

.brand-sub {
  margin-top: 10px;
  font-size: 13px;
  line-height: 1.65;
  color: var(--crm-text-secondary);
}

.brand-points {
  list-style: none;
  padding: 0;
  margin: 22px 0 0;
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.brand-points li {
  display: flex;
  align-items: flex-start;
  gap: 10px;
}

.pt-icon {
  color: var(--crm-brand);
  flex: none;
  margin-top: 2px;
}

.brand-points strong {
  display: block;
  font-size: 13.5px;
  color: var(--crm-ink);
}

.brand-points span {
  display: block;
  margin-top: 2px;
  font-size: 12px;
  line-height: 1.55;
  color: var(--crm-text-muted);
}

.brand-footer-note {
  padding-top: 14px;
  border-top: 1px dashed var(--crm-border-strong);
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  flex-wrap: wrap;
  font-size: 11.5px;
  color: var(--crm-text-muted);
}

.brand-footer-note code {
  padding: 2px 6px;
  border-radius: 4px;
  background: #ffffff;
  border: 1px solid var(--crm-border);
  color: var(--crm-brand-active);
  font-family: var(--crm-font-mono);
}

.login-form-panel {
  padding: 28px 30px;
  background: #ffffff;
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.form-head h3 {
  font-size: 18px;
  color: var(--crm-ink);
}

.form-head p {
  margin-top: 4px;
  font-size: 12.5px;
  color: var(--crm-text-muted);
}

.login-alert {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 9px 12px;
  border-radius: 8px;
  font-size: 12.5px;
  line-height: 1.5;
}

.login-alert.is-error {
  background: var(--crm-danger-soft);
  color: var(--crm-danger);
  border: 1px solid #f1c6c3;
}

.login-alert.is-success {
  background: var(--crm-success-soft);
  color: var(--crm-teal);
  border: 1px solid var(--crm-teal-border);
}

.auth-form {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.auth-field {
  display: flex;
  flex-direction: column;
  gap: 5px;
  font-size: 12.5px;
  font-weight: 500;
  color: var(--crm-text-secondary);
}

.input-with-icon {
  position: relative;
  display: flex;
  align-items: center;
}

.in-icon {
  position: absolute;
  left: 11px;
  color: var(--crm-text-subtle);
  pointer-events: none;
}

.has-left-icon {
  width: 100%;
  padding-left: 34px;
}

.has-right-btn {
  padding-right: 36px;
}

.eye-toggle-btn {
  position: absolute;
  right: 8px;
  border: 0;
  background: none;
  color: var(--crm-text-muted);
  padding: 4px;
  cursor: pointer;
  display: inline-flex;
  align-items: center;
}

.eye-toggle-btn:hover {
  color: var(--crm-ink);
}

.verify-row {
  display: flex;
  align-items: stretch;
  gap: 10px;
}

.verify-input {
  flex: 1;
  letter-spacing: 0.08em;
}

.verify-code-box {
  min-width: 112px;
  padding: 0 12px;
  border-radius: var(--crm-radius-sm);
  border: 1px solid var(--crm-brand-border);
  background: linear-gradient(135deg, #fff5ec 0%, #f4f7fb 100%);
  display: inline-flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  cursor: pointer;
}

.vc-chars {
  font-family: var(--crm-font-mono);
  font-size: 16px;
  font-weight: 800;
  letter-spacing: 0.22em;
  color: var(--crm-brand-active);
  font-style: italic;
}

.vc-refresh {
  color: var(--crm-text-muted);
}

.remember-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  font-size: 12.5px;
}

.remember-check {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  color: var(--crm-text-secondary);
  cursor: pointer;
}

.forgot-btn {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  border: 0;
  background: none;
  padding: 0;
  font-size: 12.5px;
  color: var(--crm-brand-active);
  cursor: pointer;
}

.forgot-btn:hover {
  text-decoration: underline;
}

.forgot-tip-box {
  padding: 9px 12px;
  border-radius: 8px;
  background: var(--crm-bg-subtle);
  border: 1px solid var(--crm-border);
  font-size: 12px;
  color: var(--crm-text-secondary);
  line-height: 1.55;
}

.login-submit-btn {
  width: 100%;
  height: 40px;
  justify-content: center;
  font-size: 14px;
  font-weight: 600;
  margin-top: 2px;
}

.demo-quick-section {
  margin-top: 4px;
  padding-top: 12px;
  border-top: 1px solid var(--crm-divider);
  display: flex;
  flex-direction: column;
  gap: 9px;
}

.dqs-head span {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  font-size: 12px;
  font-weight: 600;
  color: var(--crm-text-secondary);
}

.demo-account-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 7px;
  max-height: 196px;
  overflow-y: auto;
  padding-right: 2px;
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
  border-color: var(--crm-brand-border);
  background: #ffffff;
}

.demo-acc-card.active {
  border-color: var(--crm-brand);
  background: var(--crm-brand-soft);
}

.demo-acc-card.disabled {
  opacity: 0.58;
}

.demo-fill-main {
  flex: 1;
  min-width: 0;
  border: 0;
  background: none;
  padding: 6px 8px;
  display: flex;
  align-items: center;
  gap: 8px;
  text-align: left;
  cursor: pointer;
}

.demo-avatar {
  width: 26px;
  height: 26px;
  border-radius: 50%;
  border: 1px solid transparent;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  font-size: 11.5px;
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
  display: inline-flex;
  align-items: center;
  gap: 4px;
  font-size: 12.5px;
  color: var(--crm-ink);
  white-space: nowrap;
}

.crown-inline {
  color: var(--crm-brand);
}

.demo-meta small {
  font-size: 11px;
  color: var(--crm-text-muted);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.demo-direct-btn {
  border: 0;
  border-left: 1px solid var(--crm-border);
  background: rgba(255, 255, 255, 0.55);
  padding: 0 9px;
  color: var(--crm-text-secondary);
  cursor: pointer;
  display: inline-flex;
  align-items: center;
}

.demo-direct-btn:hover {
  background: var(--crm-brand);
  color: #ffffff;
}

@media (max-width: 960px) {
  .login-shell {
    grid-template-columns: minmax(0, 1fr);
  }

  .login-brand-panel {
    border-right: 0;
    border-bottom: 1px solid var(--crm-border);
    padding: 22px;
  }

  .login-form-panel {
    padding: 22px;
  }
}

@media (max-width: 560px) {
  .demo-account-grid {
    grid-template-columns: minmax(0, 1fr);
  }
}
</style>
