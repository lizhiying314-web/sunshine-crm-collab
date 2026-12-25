<script setup lang="ts">
import { computed, nextTick, reactive, ref, watch } from 'vue'
import {
  Bell,
  Camera,
  ExternalLink,
  Info,
  KeyRound,
  Laptop,
  List,
  Lock,
  LogOut,
  Mail,
  Plus,
  QrCode,
  Save,
  ShieldCheck,
  Smartphone,
  User,
  X,
} from 'lucide-vue-next'
import { CrmEmptyState } from '../../../shared/ui'
import { formatNowTimestamp, notifyToast, useCrmStore } from '../../../shared/crmSharedStore'
import type { AdminAccountItem, AvatarThemeKey, PersonalSubTabKey } from '../adminTypes'
import {
  maskPhoneDisplay, canAccountViewLevel3, canAccountPerform,
  VERIFY_CODE_TTL_MS,
  computeSimulatedTotpCode,
  crmAuthSession,
  ensurePersonalProfile,
  getAccountAvatarDisplay,
  useAdminState,
} from '../useAdminState'
import { useModalEsc } from '../useModalEsc'
import AccountEditor from './AccountEditor.vue'
const props = defineProps<{
  inModal?: boolean
  subTab?: PersonalSubTabKey
}>()

const emit = defineEmits<{
  (e: 'close'): void
  (e: 'switch-to-login'): void
  (e: 'change-sub-tab', tab: PersonalSubTabKey): void
}>()

const store = useCrmStore()
const { adminState } = useAdminState()

const internalSubTab = ref<PersonalSubTabKey>('account_info')
const activeSubTab = computed<PersonalSubTabKey>({
  get: () => props.subTab || internalSubTab.value,
  set: (val) => {
    internalSubTab.value = val
    emit('change-sub-tab', val)
  },
})

// 严格锁定操作身份：已登录状态下始终操作已登录本人，绝不回退到 accounts[0]
const targetAccountId = computed(() =>
  crmAuthSession.isLoggedIn && crmAuthSession.loggedInAccountId
    ? crmAuthSession.loggedInAccountId
    : store.currentUser.value.id
)

const currentAccount = computed<AdminAccountItem | null>(() => {
  const uid = targetAccountId.value
  return adminState.accounts.find((a) => a.id === uid) || null
})

const isAccountUsable = computed(
  () => Boolean(currentAccount.value && currentAccount.value.status === 'active')
)

const isSandboxPerspectiveDesynced = computed(
  () =>
    crmAuthSession.isLoggedIn &&
    Boolean(crmAuthSession.loggedInAccountId) &&
    store.currentUser.value.id !== crmAuthSession.loggedInAccountId
)

const canEditPersonal = computed(() => canAccountPerform(targetAccountId.value,
  activeSubTab.value === 'notification_prefs' ? '07-1-2' : '07-1-1', 'canEdit'))

const currentProfile = computed(() =>
  currentAccount.value ? ensurePersonalProfile(currentAccount.value.id) : null
)

const avatarThemes: { key: AvatarThemeKey; label: string; bg: string; fg: string; border: string }[] = [
  { key: 'brand', label: '暖炭黑', bg: '#292524', fg: '#FAFAF9', border: '#292524' },
  { key: 'teal', label: '青松绿', bg: '#EDF7F4', fg: '#0F766E', border: '#CDE6DF' },
  { key: 'navy', label: '深海蓝', bg: '#EFF4FA', fg: '#2C4C7E', border: '#CBD9EC' },
  { key: 'amber', label: '琥珀金', bg: '#FCF6E9', fg: '#996019', border: '#EFE0BD' },
  { key: 'rose', label: '珊瑚红', bg: '#FDF1EF', fg: '#BF413B', border: '#F3CECA' },
  { key: 'slate', label: '岩石灰', bg: '#F0F4F7', fg: '#44546A', border: '#D9DFE7' },
]

const currentAvatarStyle = computed(() => {
  if (!currentAccount.value) return {}
  const disp = getAccountAvatarDisplay(currentAccount.value.id)
  const found = avatarThemes.find((t) => t.key === disp.avatarTheme) || avatarThemes[0]
  return {
    backgroundColor: found.bg,
    color: found.fg,
    borderColor: found.border,
  }
})

function writePersonalAuditLog(
  summary: string,
  riskLevel: 'normal' | 'sensitive' = 'normal',
  before?: string,
  after?: string
) {
  const acc = currentAccount.value
  if (!acc) return
  adminState.auditLogs.unshift({
    id: `log-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    occurredAt: formatNowTimestamp(),
    actorName: acc.name,
    actorRole: acc.roleLabel,
    moduleCode: '07 平台管理',
    actorId: acc.id, actorDept: acc.department,
    actionCategory: '账号安全与登录', targetEntity: '员工账号',
    actionType: /密码|安全手机/.test(summary) ? '修改密码/安全手机' : /登录|会话|验证器/.test(summary) ? '登录与会话' : '编辑资料',
    resultStatus: '成功',
    riskLevel,
    targetLabel: `${acc.name} (${acc.staffCode})`,
    summary,
    beforeSnapshot: before,
    afterSnapshot: after,
    ipAddress: '192.168.10.18',
  })
}


const showBasicEditModal = ref(false)
const showPhone = ref(false)
const newPhone = ref('')
const phonePassword = ref('')
const inputCode = ref('')
const ticket = ref<{ code: string; phone: string; expires: number; tries: number } | null>(null)
const smsPhone = computed(() => showPhone.value ? newPhone.value.trim() : currentProfile.value?.securityPhone || '')

function sendSms() {
  if (!showPhone.value && !currentProfile.value?.securityPhoneVerified)
    return notifyToast('请先绑定并验证安全手机', 'warning')
  const phone = smsPhone.value
  if (!/^\+?[\d ()-]+$/.test(phone) || !/^\d{7,16}$/.test(phone.replace(/\D/g, '')))
    return notifyToast('请填写有效的安全手机号码', 'warning')
  if (showPhone.value && phonePassword.value !== currentProfile.value?.passwordPlain)
    return notifyToast('请先核对当前密码', 'warning')
  ticket.value = {
    code: String(Math.floor(100000 + Math.random() * 900000)),
    phone, expires: Date.now() + VERIFY_CODE_TTL_MS, tries: 0,
  }
  inputCode.value = ''
}
function verifySms() {
  const t = ticket.value
  if (!t || t.expires < Date.now() || t.phone !== smsPhone.value || t.tries >= 5) {
    ticket.value = null
    notifyToast('请重新获取当前安全手机的验证码', 'warning')
    return false
  }
  if (t.code !== inputCode.value.trim()) {
    t.tries++
    notifyToast('验证码不正确，请重新输入', 'warning')
    return false
  }
  ticket.value = null
  return true
}
function savePhone() {
  const profile = currentProfile.value
  if (!profile || phonePassword.value !== profile.passwordPlain)
    return notifyToast('当前密码验证未通过', 'warning')
  if (!verifySms()) return
  profile.securityPhone = smsPhone.value
  profile.securityPhoneVerified = true
  profile.abnormalLoginSmsGuard = true
  profile.updatedAt = formatNowTimestamp()
  writePersonalAuditLog('已验证并更新安全手机 ' + maskPhoneDisplay(profile.securityPhone), 'sensitive')
  showPhone.value = false
  notifyToast('已更新安全手机，异常登录保护已开启')
}

async function openMailboxBinding() {
  if (!canAccountViewLevel3(targetAccountId.value, '03-1-1'))
    return notifyToast('当前账号没有邮箱绑定权限', 'warning')
  emit('close')
  store.navigateToModule('03-email')
  await nextTick()
  // 邮件模块当前使用功能清单。等待异步组件挂载后定位对应条目。
  const locate = () => {
    const item = Array.from(document.querySelectorAll<HTMLElement>('.subfeature-item'))
      .find(node => node.textContent?.includes('多邮箱绑定'))
    if (!item) return false
    item.scrollIntoView({ block: 'center' })
    notifyToast('邮件模块当前仅展示多邮箱绑定说明，暂未开放实际绑定。', 'info')
    return true
  }
  if (locate()) return
  const observer = new MutationObserver(() => { if (locate()) observer.disconnect() })
  observer.observe(document.body, { childList: true, subtree: true })
  setTimeout(() => observer.disconnect(), 3000)
}
interface EmailVerifyTicket {
  targetEmail: string
  code: string
  expiresAt: number
}

const showPrimaryEmailModal = ref(false)
const primaryCurrentPwd = ref('')
const nextPrimaryEmail = ref('')
const primaryInputCode = ref('')
const primaryVerifyTicket = ref<EmailVerifyTicket | null>(null)

function openPrimaryEmailModal() {
  primaryCurrentPwd.value = ''
  nextPrimaryEmail.value = ''
  primaryInputCode.value = ''
  primaryVerifyTicket.value = null
  showPrimaryEmailModal.value = true
}

function checkEmailConflictReason(candidateLower: string): string | null {
  const acc = currentAccount.value
  const prof = currentProfile.value
  if (!acc || !prof) return '当前账号状态异常'

  if (acc.email.toLowerCase() === candidateLower) {
    return '该邮箱已是您当前的主登录邮箱'
  }
  if (prof.secondaryEmails.some((e) => e.email.toLowerCase() === candidateLower)) {
    return '该邮箱已在您的备用绑定邮箱列表中，请勿与主备邮箱重复绑定'
  }
  if (
    adminState.accounts.some(
      (a) => a.id !== acc.id && a.email.toLowerCase() === candidateLower
    )
  ) {
    return '该邮箱已被平台其他员工账号作为主邮箱占用'
  }
  if (
    adminState.personalProfiles.some(
      (p) =>
        p.accountId !== acc.id &&
        p.secondaryEmails.some((e) => e.email.toLowerCase() === candidateLower)
    )
  ) {
    return '该邮箱已被平台其他员工账号绑定'
  }
  return null
}

function sendPrimaryVerifyCode() {
  const prof = currentProfile.value
  if (!prof) return
  if (!primaryCurrentPwd.value || primaryCurrentPwd.value !== prof.passwordPlain) {
    notifyToast('请先输入正确的当前登录密码以核验本人身份', 'warning')
    return
  }
  const mail = nextPrimaryEmail.value.trim().toLowerCase()
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(mail)) {
    notifyToast('请输入格式正确的企业邮箱地址', 'warning')
    return
  }
  const conflict = checkEmailConflictReason(mail)
  if (conflict) {
    notifyToast(conflict, 'warning')
    return
  }
  const code = String(Math.floor(100000 + Math.random() * 900000))
  primaryVerifyTicket.value = {
    targetEmail: mail,
    code,
    expiresAt: Date.now() + VERIFY_CODE_TTL_MS,
  }
  primaryInputCode.value = ''
  notifyToast(`验证码已发送至 ${mail}（5 分钟内且仅对该邮箱有效）`, 'info')
}

function confirmChangePrimaryEmail() {
  const acc = currentAccount.value
  const prof = currentProfile.value
  if (!acc || !prof) return

  if (!primaryCurrentPwd.value || primaryCurrentPwd.value !== prof.passwordPlain) {
    notifyToast('当前登录密码验证未通过，无法改绑主登录邮箱', 'warning')
    return
  }
  const mail = nextPrimaryEmail.value.trim().toLowerCase()
  const ticket = primaryVerifyTicket.value
  if (!ticket) {
    notifyToast('请先点击发送新邮箱验证码', 'warning')
    return
  }
  if (Date.now() > ticket.expiresAt) {
    primaryVerifyTicket.value = null
    notifyToast('邮箱验证码已超过 5 分钟有效期，请重新获取', 'warning')
    return
  }
  if (ticket.targetEmail !== mail) {
    notifyToast('目标邮箱地址已发生变更，原验证码对新邮箱无效，请重新为新邮箱获取验证码！', 'warning')
    return
  }
  if (primaryInputCode.value.trim() !== ticket.code) {
    notifyToast('6 位邮箱验证码不正确，请重新核对', 'warning')
    return
  }
  const conflict = checkEmailConflictReason(mail)
  if (conflict) {
    notifyToast(conflict, 'warning')
    return
  }

  const oldMail = acc.email
  acc.email = mail
  const primary = prof.boundMailboxes.find(box => box.isPrimary)
  if (primary) primary.email = mail
  prof.primaryEmailVerified = true
  prof.updatedAt = formatNowTimestamp()

  writePersonalAuditLog(
    `核验密码与邮箱验证码后改绑主登录邮箱：${oldMail} → ${mail}`,
    'sensitive',
    oldMail,
    mail
  )
  showPrimaryEmailModal.value = false
  primaryCurrentPwd.value = ''
  nextPrimaryEmail.value = ''
  primaryInputCode.value = ''
  primaryVerifyTicket.value = null
  notifyToast(`主登录邮箱已成功改绑为 ${mail}！`)
}

const showPwdModal = ref(false)
const pwdForm = reactive({
  oldPassword: '',
  newPassword: '',
  confirmPassword: '',
})

const pwdStrength = computed(() => {
  const val = pwdForm.newPassword
  if (!val) return { level: 0, label: '未输入', tone: 'neutral' }
  let score = 0
  if (val.length >= 8) score++
  if (/[A-Z]/.test(val) && /[a-z]/.test(val)) score++
  if (/\d/.test(val)) score++
  if (/[^A-Za-z0-9]/.test(val)) score++
  if (val.length < 6) return { level: 1, label: '过短（至少 6 位）', tone: 'danger' }
  if (score <= 2) return { level: 2, label: '中等强度', tone: 'warning' }
  return { level: 3, label: '高强度安全口令', tone: 'success' }
})

function handleChangePassword() {
  const prof = currentProfile.value
  if (!prof) return
  if (!pwdForm.oldPassword) {
    notifyToast('请输入当前正在使用的登录密码', 'warning')
    return
  }
  if (pwdForm.oldPassword !== prof.passwordPlain) {
    notifyToast('当前登录密码验证未通过，请核对后重试', 'warning')
    return
  }
  if (pwdForm.newPassword.trim().length < 6) {
    notifyToast('新登录密码长度不能少于 6 位字符', 'warning')
    return
  }
  if (pwdForm.newPassword === prof.passwordPlain) {
    notifyToast('新密码不能与当前旧密码完全相同', 'warning')
    return
  }
  if (pwdForm.newPassword !== pwdForm.confirmPassword) {
    notifyToast('两次输入的新密码不一致，请核对', 'warning')
    return
  }
  if (!prof.securityPhoneVerified || !verifySms()) return
  const now = formatNowTimestamp()
  const otherDeviceCount = prof.sessions.filter((s) => !s.isCurrent).length
  prof.passwordPlain = pwdForm.newPassword
  prof.passwordUpdatedAt = now
  prof.mustChangePassword = false
  prof.sessions = prof.sessions.filter((s) => s.isCurrent)
  prof.updatedAt = now

  pwdForm.oldPassword = ''
  pwdForm.newPassword = ''
  pwdForm.confirmPassword = ''
  showPwdModal.value = false

  writePersonalAuditLog(
    `自主修改登录密码并自动下线其他 ${otherDeviceCount} 台登录设备`,
    'sensitive'
  )
  notifyToast('密码修改成功，已自动强制下线其他全部登录设备！')
}

const showTotpBindModal = ref(false)
const totpVerifyInput = ref('')

const currentSimulatedTotp = computed(() =>
  currentProfile.value ? computeSimulatedTotpCode(currentProfile.value.totpSecret) : '000000'
)

function onTwoFactorChannelChange() {
  const prof = currentProfile.value
  if (!prof) return
  if (prof.twoFactorChannel === 'authenticator' && !prof.totpBound) {
    showTotpBindModal.value = true
    if (prof.twoFactorEnabled) {
      prof.twoFactorEnabled = false
      notifyToast('请先扫描密钥并输入 6 位动态码完成手机验证器绑定！', 'info')
    }
  }
}

function regenerateTotpSecret() {
  const prof = currentProfile.value
  if (!prof) return
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'
  const blocks: string[] = []
  for (let b = 0; b < 4; b++) {
    let seg = ''
    for (let i = 0; i < 4; i++) seg += chars[Math.floor(Math.random() * chars.length)]
    blocks.push(seg)
  }
  prof.totpSecret = blocks.join(' ')
  prof.totpBound = false
  totpVerifyInput.value = ''
}

function confirmBindTotpAuthenticator() {
  const prof = currentProfile.value
  if (!prof) return
  const expected = computeSimulatedTotpCode(prof.totpSecret)
  if (totpVerifyInput.value.trim() !== expected) {
    notifyToast('6 位动态口令核验未通过，请核对当前动态码', 'warning')
    return
  }
  prof.totpBound = true
  prof.twoFactorChannel = 'authenticator'
  prof.twoFactorEnabled = true
  prof.updatedAt = formatNowTimestamp()
  showTotpBindModal.value = false
  totpVerifyInput.value = ''
  writePersonalAuditLog('完成 TOTP 手机身份验证器密钥绑定并开启安全登录验证', 'sensitive')
  notifyToast('手机身份验证器绑定成功，已开启安全登录保护！')
}

function handleToggleTwoFactor() {
  const prof = currentProfile.value
  if (!prof) return
  if (!prof.twoFactorEnabled && prof.twoFactorChannel === 'authenticator' && !prof.totpBound) {
    showTotpBindModal.value = true
    notifyToast('请先输入 6 位动态码完成 TOTP 手机身份验证器绑定', 'warning')
    return
  }
  prof.twoFactorEnabled = !prof.twoFactorEnabled
  prof.updatedAt = formatNowTimestamp()
  writePersonalAuditLog(
    `${prof.twoFactorEnabled ? '开启' : '关闭'}个人安全登录双因素验证（通道：${
      prof.twoFactorChannel === 'authenticator' ? 'TOTP验证器' : prof.twoFactorChannel === 'sms' ? '安全手机' : '企业邮箱'
    }）`,
    'sensitive'
  )
  notifyToast(
    prof.twoFactorEnabled
      ? '已开启安全登录验证，下次登录将核验 6 位动态码！'
      : '已关闭安全登录二次验证',
    prof.twoFactorEnabled ? 'success' : 'info'
  )
}

function revokeDeviceSession(sessionId: string, deviceLabel: string) {
  const prof = currentProfile.value
  if (!prof) return
  prof.sessions = prof.sessions.filter((s) => s.id !== sessionId)
  prof.updatedAt = formatNowTimestamp()
  writePersonalAuditLog(`强制下线登录终端会话：${deviceLabel}`, 'sensitive')
  notifyToast(`已强制下线设备：${deviceLabel}`, 'info')
}

function revokeAllOtherSessions() {
  const prof = currentProfile.value
  if (!prof) return
  const others = prof.sessions.filter((s) => !s.isCurrent)
  if (!others.length) {
    notifyToast('当前没有其他在线设备会话', 'info')
    return
  }
  prof.sessions = prof.sessions.filter((s) => s.isCurrent)
  prof.updatedAt = formatNowTimestamp()
  writePersonalAuditLog(`一键强制下线除本机外的其余 ${others.length} 个登录设备会话`, 'sensitive')
  notifyToast(`已一键下线其余 ${others.length} 台登录设备！`)
}

function saveNotificationSettings() {
  const prof = currentProfile.value
  if (!prof) return
  prof.updatedAt = formatNowTimestamp()
  writePersonalAuditLog('更新个人消息与工作台日程通知提醒偏好')
  notifyToast('消息通知设置已保存生效！')
}


watch([showPhone, showPwdModal, targetAccountId], () => {
  ticket.value = null
  inputCode.value = newPhone.value = phonePassword.value = ''
  pwdForm.oldPassword = pwdForm.newPassword = pwdForm.confirmPassword = ''
})
const dialogs = [showBasicEditModal, showPhone, showPwdModal, showPrimaryEmailModal, showTotpBindModal]
watch([activeSubTab, targetAccountId], () => dialogs.forEach(dialog => { dialog.value = false }))
useModalEsc(dialogs.map(dialog => () => {
  if (!dialog.value) return false
  dialog.value = false
  return true
}))
</script>
<template>
  <div class="personal-host" :class="{ 'is-in-modal': props.inModal }">
    <!-- 全局弹窗模式下的顶栏与内部左侧子分类栏 -->
    <div v-if="props.inModal" class="modal-top-strip">
      <h3>个人设置</h3>
      <button type="button" class="crm-btn crm-btn-outline crm-btn-sm" @click="emit('close')">
        <X :size="14" />
        关闭
      </button>
    </div>

    <div class="personal-body-frame">
      <!-- 仅在全局弹窗模式下渲染内部左子菜单（在 07 模块内由左二栏直接呈现此向下子分类） -->
      <aside v-if="props.inModal" class="modal-left-subnav" aria-label="个人设置子分类">
        <button
          type="button"
          class="msub-item"
          :class="{ active: activeSubTab === 'account_info' }"
          @click="activeSubTab = 'account_info'"
        >
          账号信息
        </button>
        <button
          type="button"
          class="msub-item"
          :class="{ active: activeSubTab === 'notification_prefs' }"
          @click="activeSubTab = 'notification_prefs'"
        >
          消息通知设置
        </button>
        <button
          type="button"
          class="msub-item"
          :class="{ active: activeSubTab === 'email_settings' }"
          @click="activeSubTab = 'email_settings'"
        >
          邮箱绑定 <ExternalLink :size="12" />
        </button>
      </aside>

      <!-- 异常防护：账号不存在或已停用，绝不回退管理员资料 -->
      <div v-if="!isAccountUsable || !currentAccount || !currentProfile" class="empty-safe-wrap">
        <CrmEmptyState
          title="当前账号不存在或已被停用冻结"
          description="为保护账号安全，系统不会回退至其他账号资料。请前往平台登录页使用有效的在职账号重新登录。"
        />
        <div style="display: flex; justify-content: center; margin-top: 12px">
          <button type="button" class="crm-btn crm-btn-primary" @click="emit('switch-to-login')">
            <KeyRound :size="14" />
            前往平台登录页
          </button>
        </div>
      </div>

      <div v-else class="personal-main-canvas">
        <!-- 身份隔离提醒条 -->
        <div v-if="isSandboxPerspectiveDesynced" class="identity-lock-banner">
          <Info :size="15" />
          <span>
            身份隔离保护生效中：当前已登录身份为 <strong>{{ currentAccount.name }}（{{ currentAccount.staffCode }}）</strong>，个人设置仅操作已登录本人，不会越权修改顶栏测试视角账号。
          </span>
        </div>

        <fieldset v-if="activeSubTab === 'account_info'" :disabled="!canEditPersonal" class="account-split-layout">
          <!-- 中间主栏（参照截图红框 2） -->
          <section class="account-center-col">
            <!-- 区块头：👤 账号信息 ... 编辑 -->
            <div class="sec-bar">
              <div class="sec-bar-title">
                <User :size="17" class="sec-icon" />
                <h3>账号信息</h3>
              </div>
              <button type="button" class="action-link-btn" @click="canEditPersonal && (showBasicEditModal = true)">
                编辑
              </button>
            </div>

            <!-- 头像 + 姓名行 -->
            <div class="avatar-name-row">
              <div class="avatar-circle" :style="currentAvatarStyle" @click="canEditPersonal && (showBasicEditModal = true)">
                <img
                  v-if="currentProfile.avatarDataUrl"
                  :src="currentProfile.avatarDataUrl"
                  :alt="currentAccount.name"
                  class="avatar-photo"
                />
                <span v-else class="avatar-monogram">
                  {{ getAccountAvatarDisplay(currentAccount.id).avatarText }}
                </span>
                <span class="avatar-dot-badge" title="点击上传自定义图片头像">
                  <Camera :size="10" />
                </span>
              </div>

              <div class="person-name-wrap">
                <strong class="person-name">{{ currentAccount.name }} · {{ currentAccount.englishName }}</strong>
                <span class="code-pill tabular-nums">{{ currentAccount.staffCode }}</span>
              </div>
            </div>

            <!-- 核心字段键值表（登录账号、手机、部门、职位） -->
            <div class="kv-list">
              <div class="kv-row">
                <span class="kv-label">登录账号</span>
                <span class="kv-val">{{ currentAccount.email }}</span>
                <button type="button" class="action-link-btn" @click="openPrimaryEmailModal">
                  更换
                </button>
              </div>

              <div class="kv-row">
                <span class="kv-label">手机</span>
                <span class="kv-val tabular-nums">{{ currentAccount.phone }}</span>
                <button type="button" class="action-link-btn" @click="canEditPersonal && (showBasicEditModal = true)">
                  更换
                </button>
              </div>

              <div class="kv-row is-top-align">
                <span class="kv-label">部门</span>
                <div class="kv-val dept-two-lines">
                  <span>正阳信息 · SUNSHINE</span>
                  <span class="dept-path">正阳信息 &gt; {{ currentAccount.department }}</span>
                </div>
              </div>

              <div class="kv-row">
                <span class="kv-label">职位</span>
                <span class="kv-val">{{ currentAccount.roleLabel }}</span>
              </div>
            </div>

            <hr class="clean-divider" />

            <div class="setting-action-rows">
              <div class="s-row">
                <div class="s-row-left">
                  <Smartphone :size="16" /><strong>安全手机</strong>
                  <span>{{ currentProfile.securityPhoneVerified ? maskPhoneDisplay(currentProfile.securityPhone) : '未验证' }}</span>
                  <span class="s-muted-note">用于修改密码和异常登录验证</span>
                </div>
                <button class="action-link-btn" @click="showPhone = true">{{ currentProfile.securityPhoneVerified ? '更换安全手机' : '绑定安全手机' }}</button>
              </div>
              <!-- 行 2：密码 ******** 修改 -->
              <div class="s-row">
                <div class="s-row-left">
                  <Lock :size="16" class="s-icon" />
                  <strong>密码</strong>
                  <span class="pwd-mask">********</span>
                  <span
                    v-if="currentProfile.mustChangePassword"
                    class="tag-unbound"
                  >
                    临时密码待修改
                  </span>
                </div>
                <button type="button" class="action-link-btn" @click="currentProfile.securityPhoneVerified ? showPwdModal = true : showPhone = true">
                  修改
                </button>
              </div>

              <!-- 行 4：安全登录 (2FA) + 说明文案 + 验证器/会话入口 -->
              <div class="s-row is-security-block">
                <div class="sec-login-top">
                  <div class="s-row-left">
                    <ShieldCheck :size="16" class="s-icon" />
                    <strong>安全登录</strong>
                    <span v-if="currentProfile.totpBound" class="tag-bound">已绑定验证器</span>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    :aria-checked="currentProfile.twoFactorEnabled"
                    class="ios-switch"
                    :class="{ on: currentProfile.twoFactorEnabled }"
                    @click="handleToggleTwoFactor"
                  >
                    <span class="ios-knob"></span>
                  </button>
                </div>

                <p class="sec-login-desc">
                  开启后每次登录都需验证。绑定安全手机后，异常登录将优先使用短信验证。
                </p>

                <div class="sec-login-subbar">
                  <label class="inline-channel-pick">
                    <span>验证方式：</span>
                    <select
                      v-model="currentProfile.twoFactorChannel"
                      class="mini-select"
                      aria-label="二次验证方式"
                      @change="onTwoFactorChannelChange"
                    >
                      <option value="sms" :disabled="!currentProfile.securityPhoneVerified">安全手机短信验证码</option>
                      <option value="email">企业主邮箱动态验证码</option>
                      <option value="authenticator">TOTP 手机身份验证器</option>
                    </select>
                  </label>
                  <button
                    type="button"
                    class="sub-inline-link"
                    @click="showTotpBindModal = true"
                  >
                    <QrCode :size="12" />
                    {{ currentProfile.totpBound ? '重新绑定验证器密钥' : '绑定手机身份验证器' }}
                  </button>
                </div>
              </div>
            </div>
          </section>

          <!-- 在线登录设备与会话管理 -->
          <section class="session-card">
            <div class="subpage-head">
              <div>
                <h3>
                  <Laptop :size="17" />
                  登录设备与活跃会话管理（{{ currentProfile.sessions.length }}）
                </h3>
                <p>仅展示真实登录签发的活跃会话终端；退出登录、改密或账号停用时均会自动清理对应会话。</p>
              </div>
              <button
                type="button"
                class="crm-btn crm-btn-outline crm-btn-sm"
                :disabled="currentProfile.sessions.filter((s) => !s.isCurrent).length === 0"
                @click="revokeAllOtherSessions"
              >
                <LogOut :size="14" />
                一键下线其他全部设备
              </button>
            </div>

            <div v-if="currentProfile.sessions.length" class="session-list">
              <div
                v-for="sess in currentProfile.sessions"
                :key="sess.id"
                class="session-row"
                :class="{ current: sess.isCurrent }"
              >
                <div class="sess-icon">
                  <Smartphone v-if="/iPhone|iOS|Android|移动/i.test(sess.deviceLabel)" :size="18" />
                  <Laptop v-else :size="18" />
                </div>
                <div class="sess-info">
                  <div class="sess-title-line">
                    <strong>{{ sess.deviceLabel }}</strong>
                    <span v-if="sess.isCurrent" class="crm-badge crm-badge-success">当前终端</span>
                    <span class="crm-badge crm-badge-neutral">{{ sess.loginMethod }}</span>
                  </div>
                  <div class="sess-meta tabular-nums">
                    <span>IP：{{ sess.ipAddress }}</span>
                    <span>· 登录时间：{{ sess.loginAt }}</span>
                    <span>· 最近活跃：{{ sess.lastActiveAt }}</span>
                  </div>
                </div>
                <div class="sess-act">
                  <button
                    v-if="!sess.isCurrent"
                    type="button"
                    class="crm-btn crm-btn-danger crm-btn-sm"
                    @click="revokeDeviceSession(sess.id, sess.deviceLabel)"
                  >
                    强制下线
                  </button>
                  <span v-else class="current-tag-hint">本机已认证在线</span>
                </div>
              </div>
            </div>
            <div v-else class="empty-hint">
              当前账号尚未建立正式登录会话（处于测试沙盒浏览态）；通过【平台登录页】登录后将在此记录实时在线终端。
            </div>
          </section>
        </fieldset>
        <!-- ==================== 子分类 2：消息通知设置 ==================== -->
        <fieldset v-else-if="activeSubTab === 'notification_prefs'" :disabled="!canEditPersonal" class="subpage-sheet">
          <div class="subpage-head">
            <div>
              <h3>
                <Bell :size="17" />
                消息通知设置
              </h3>
              <p>配置 01 工作台日程提醒、客户实质回信、30 天会员到期及平台审核状态变更提醒开关。</p>
            </div>
            <button type="button" class="crm-btn crm-btn-primary" @click="saveNotificationSettings">
              <Save :size="14" />
              保存通知设置
            </button>
          </div>

          <div class="notify-rows">
            <div class="s-row">
              <div class="s-row-left">
                <strong>工作台待办日程到期提醒</strong>
                <span class="s-muted-note">提前提醒时长：</span>
                <select
                  v-model.number="currentProfile.notificationPrefs.taskAdvanceMinutes"
                  class="mini-select tabular-nums"
                >
                  <option :value="15">提前 15 分钟</option>
                  <option :value="30">提前 30 分钟</option>
                  <option :value="60">提前 60 分钟</option>
                </select>
              </div>
              <button
                type="button"
                role="switch"
                :aria-checked="currentProfile.notificationPrefs.taskDueRemind"
                class="ios-switch"
                :class="{ on: currentProfile.notificationPrefs.taskDueRemind }"
                @click="currentProfile.notificationPrefs.taskDueRemind = !currentProfile.notificationPrefs.taskDueRemind"
              >
                <span class="ios-knob"></span>
              </button>
            </div>

            <div class="s-row">
              <div class="s-row-left">
                <strong>客户实质回信与有效询盘即时提醒</strong>
                <span class="s-muted-note">当海外买家回复邮件或发起 Direct Chat 时推送通知</span>
              </div>
              <button
                type="button"
                role="switch"
                :aria-checked="currentProfile.notificationPrefs.customerEffectiveReply"
                class="ios-switch"
                :class="{ on: currentProfile.notificationPrefs.customerEffectiveReply }"
                @click="currentProfile.notificationPrefs.customerEffectiveReply = !currentProfile.notificationPrefs.customerEffectiveReply"
              >
                <span class="ios-knob"></span>
              </button>
            </div>

            <div class="s-row">
              <div class="s-row-left">
                <strong>名下付费会员 30 天到期续签预警</strong>
                <span class="s-muted-note">提前 30 天标记待续费客户并同步至工作台提醒</span>
              </div>
              <button
                type="button"
                role="switch"
                :aria-checked="currentProfile.notificationPrefs.membershipExpire30d"
                class="ios-switch"
                :class="{ on: currentProfile.notificationPrefs.membershipExpire30d }"
                @click="currentProfile.notificationPrefs.membershipExpire30d = !currentProfile.notificationPrefs.membershipExpire30d"
              >
                <span class="ios-knob"></span>
              </button>
            </div>

            <div class="s-row">
              <div class="s-row-left">
                <strong>企业认证补件重交与店铺审核结果通知</strong>
                <span class="s-muted-note">当现有平台后台推送审核通过或驳回缺项时即时提醒</span>
              </div>
              <button
                type="button"
                role="switch"
                :aria-checked="currentProfile.notificationPrefs.platformAuditStatusChange"
                class="ios-switch"
                :class="{ on: currentProfile.notificationPrefs.platformAuditStatusChange }"
                @click="currentProfile.notificationPrefs.platformAuditStatusChange = !currentProfile.notificationPrefs.platformAuditStatusChange"
              >
                <span class="ios-knob"></span>
              </button>
            </div>

            <div class="s-row">
              <div class="s-row-left">
                <strong>线索 / 客户超期未联系移除前预警</strong>
                <span class="s-muted-note">在触发公海或总线索库回收阈值前发送保护提醒</span>
              </div>
              <button
                type="button"
                role="switch"
                :aria-checked="currentProfile.notificationPrefs.recycleWarningNotice"
                class="ios-switch"
                :class="{ on: currentProfile.notificationPrefs.recycleWarningNotice }"
                @click="currentProfile.notificationPrefs.recycleWarningNotice = !currentProfile.notificationPrefs.recycleWarningNotice"
              >
                <span class="ios-knob"></span>
              </button>
            </div>
          </div>
        </fieldset>

        <section v-else-if="activeSubTab === 'email_settings'" class="subpage-sheet">
          <div class="subpage-head">
            <div><h3><Mail :size="17" /> 已绑定邮箱</h3><p>查看当前账号的收发状态。添加邮箱请前往邮件模块。</p></div>
            <button class="crm-btn crm-btn-primary" @click="openMailboxBinding"><Plus :size="15" />新增绑定</button>
          </div>
          <div v-for="box in currentProfile.boundMailboxes" :key="box.id" class="mail-row">
            <div><strong>{{ box.email }}</strong><p>{{ box.label }} · {{ box.protocol }}</p></div>
            <span class="crm-badge" :class="box.bindStatus === 'normal' ? 'crm-badge-success' : 'crm-badge-danger'">{{ box.bindStatus === 'normal' ? '正常' : '异常' }}</span>
            <div>{{ box.statusReason }}<p>最近同步 {{ box.lastSyncAt }}</p></div>
          </div>
          <CrmEmptyState v-if="!currentProfile.boundMailboxes.length" title="尚未绑定邮箱" />
        </section>
      </div>
    </div>

    <AccountEditor v-if="showBasicEditModal && currentAccount" :account="currentAccount" @close="showBasicEditModal = false" />
    <!-- ==================== 弹窗 2：更换主登录邮箱（验当前密码 + 目标邮箱 5 分钟验证码） ==================== -->
    <div v-if="showPrimaryEmailModal && currentAccount" class="p-modal-mask" @click.self="showPrimaryEmailModal = false">
      <div class="p-modal-card crm-card" role="dialog" aria-modal="true" aria-label="更换主登录邮箱">
        <div class="p-modal-head">
          <h4>更换主登录企业邮箱</h4>
          <button type="button" class="icon-close-btn" @click="showPrimaryEmailModal = false">
            <X :size="15" />
          </button>
        </div>
        <div class="p-modal-body">
          <label class="field-item">
            <span>当前主登录邮箱</span>
            <input :value="currentAccount.email" disabled class="crm-input is-readonly" />
          </label>
          <label class="field-item">
            <span>当前登录密码（核验本人身份） *</span>
            <input
              v-model="primaryCurrentPwd"
              type="password"
              autocomplete="current-password"
              class="crm-input"
              placeholder="输入当前登录密码核验身份"
            />
          </label>
          <label class="field-item">
            <span>新的企业主邮箱地址 *</span>
            <div class="inline-send-row">
              <input
                v-model="nextPrimaryEmail"
                type="email"
                class="crm-input"
                placeholder="输入新的企业主邮箱地址"
              />
              <button type="button" class="crm-btn crm-btn-soft" @click="sendPrimaryVerifyCode">
                发送验证码
              </button>
            </div>
          </label>
          <label class="field-item">
            <span>6 位邮箱验证码（5 分钟内且仅对该目标邮箱有效） *</span>
            <input
              v-model="primaryInputCode"
              maxlength="6"
              class="crm-input tabular-nums"
              placeholder="输入 6 位验证码"
            />
          </label>
          <p v-if="primaryVerifyTicket" class="sim-code-tip tabular-nums">
            测试环境模拟发往 <span>{{ primaryVerifyTicket.targetEmail }}</span> 的验证码：<strong>{{ primaryVerifyTicket.code }}</strong>
          </p>
        </div>
        <div class="p-modal-foot">
          <button type="button" class="crm-btn crm-btn-outline" @click="showPrimaryEmailModal = false">取消</button>
          <button type="button" class="crm-btn crm-btn-primary" @click="confirmChangePrimaryEmail">确认改绑主邮箱</button>
        </div>
      </div>
    </div>

    <!-- ==================== 弹窗 4：修改登录密码 ==================== -->
    <div v-if="(showPwdModal || showPhone) && currentProfile" class="p-modal-mask" @click.self="showPwdModal = showPhone = false">
      <div class="p-modal-card crm-card" role="dialog" aria-modal="true">
        <div class="p-modal-head">
          <h4>{{ showPhone ? '验证安全手机' : '修改登录密码' }}</h4>
          <button type="button" class="icon-close-btn" @click="showPwdModal = showPhone = false">
            <X :size="15" />
          </button>
        </div>
        <div class="p-modal-body">
          <template v-if="showPhone">
            <label class="field-item">当前登录密码<input class="crm-input" type="password" v-model="phonePassword" /></label>
            <label class="field-item">新安全手机<input class="crm-input" type="tel" v-model="newPhone" /></label>
          </template>
          <template v-else>
          <label class="field-item">
            <span>当前登录密码 *</span>
            <input
              v-model="pwdForm.oldPassword"
              type="password"
              autocomplete="current-password"
              class="crm-input"
              placeholder="输入当前正在使用的密码"
            />
          </label>
          <label class="field-item">
            <div class="field-label-between">
              <span>新登录密码（至少 6 位） *</span>
              <span v-if="pwdForm.newPassword" class="crm-badge" :class="`crm-badge-${pwdStrength.tone}`">
                {{ pwdStrength.label }}
              </span>
            </div>
            <input
              v-model="pwdForm.newPassword"
              type="password"
              autocomplete="new-password"
              class="crm-input"
              placeholder="建议包含大小写字母、数字与符号"
            />
          </label>
          <label class="field-item">
            <span>确认新登录密码 *</span>
            <input
              v-model="pwdForm.confirmPassword"
              type="password"
              autocomplete="new-password"
              class="crm-input"
              placeholder="再次输入新密码"
            />
          </label>
          </template>
          <label class="field-item">短信验证码 {{ maskPhoneDisplay(smsPhone) }}
            <input class="crm-input" v-model="inputCode" inputmode="numeric" maxlength="6" placeholder="输入 6 位短信验证码" />
          </label>
          <button class="crm-btn crm-btn-soft" @click="sendSms">获取验证码</button>
          <p class="sim-code-tip">测试环境模拟短信，5 分钟内有效。<strong v-if="ticket">{{ ticket.code }}</strong></p>
        </div>
        <div class="p-modal-foot">
          <button class="crm-btn crm-btn-outline" @click="showPwdModal = showPhone = false">取消</button>
          <button class="crm-btn crm-btn-primary" @click="showPhone ? savePhone() : handleChangePassword()">{{ showPhone ? '验证并保存' : '确认修改密码' }}</button>
        </div>
      </div>
    </div>

    <!-- ==================== 弹窗 7：TOTP 手机身份验证器扫码密钥绑定 ==================== -->
    <div v-if="showTotpBindModal && currentProfile" class="p-modal-mask" @click.self="showTotpBindModal = false">
      <div class="p-modal-card crm-card" role="dialog" aria-modal="true" aria-label="绑定手机身份验证器">
        <div class="p-modal-head">
          <h4>绑定 TOTP 手机身份验证器</h4>
          <button type="button" class="icon-close-btn" @click="showTotpBindModal = false">
            <X :size="15" />
          </button>
        </div>
        <div class="p-modal-body">
          <div class="totp-bind-card">
            <div class="totp-qr-mock" aria-hidden="true">
              <QrCode :size="54" />
              <span>Authenticator</span>
            </div>
            <div class="totp-setup-main">
              <p>请在手机验证器 App 扫描或录入以下密钥，并输入显示的 6 位动态码激活安全登录：</p>
              <div class="totp-secret-bar tabular-nums">
                <code>{{ currentProfile.totpSecret }}</code>
                <button type="button" class="crm-btn crm-btn-outline crm-btn-sm" @click="regenerateTotpSecret">
                  更换密钥
                </button>
              </div>
              <p class="totp-sim-code tabular-nums">
                测试环境当前 30s 动态码：<strong>{{ currentSimulatedTotp }}</strong>
              </p>
            </div>
          </div>
          <label class="field-item">
            <span>6 位动态验证码 *</span>
            <input
              v-model="totpVerifyInput"
              maxlength="6"
              class="crm-input tabular-nums"
              placeholder="输入验证器显示的 6 位动态码"
            />
          </label>
        </div>
        <div class="p-modal-foot">
          <button type="button" class="crm-btn crm-btn-outline" @click="showTotpBindModal = false">取消</button>
          <button type="button" class="crm-btn crm-btn-primary" @click="confirmBindTotpAuthenticator">验证并开启 2FA</button>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
fieldset { border:0; margin:0; padding:0; min-width:0 }
fieldset:disabled button { opacity:.55; cursor:not-allowed }
.personal-host {
  display: flex;
  flex-direction: column;
  min-height: 100%;
  background: #FAF9F6;
  color: #292524;
}

.personal-host.is-in-modal {
  background: #ffffff;
}

.modal-top-strip {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding-bottom: 12px;
  margin-bottom: 12px;
  border-bottom: 1px solid var(--crm-divider);
}

.modal-top-strip h3 {
  font-size: 17px;
  color: var(--crm-ink);
}

.personal-body-frame {
  display: flex;
  align-items: stretch;
  min-height: 540px;
}

.modal-left-subnav {
  width: 176px;
  flex-shrink: 0;
  padding-right: 14px;
  margin-right: 20px;
  border-right: 1px solid var(--crm-divider);
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.msub-item {
  height: 36px;
  padding: 0 12px;
  border: 0;
  border-radius: 6px;
  background: transparent;
  display: flex;
  align-items: center;
  justify-content: space-between;
  font-size: 13px;
  color: var(--crm-text);
  cursor: pointer;
  text-align: left;
}

.msub-item:hover {
  background: #F5F2EC;
}

.msub-item.active {
  background: #F3EDE6;
  color: #1C1917;
  font-weight: 600;
}

.empty-safe-wrap {
  flex: 1;
  padding: 40px 24px;
}

.personal-main-canvas {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
}

.identity-lock-banner {
  margin: 16px 28px 0;
  padding: 9px 13px;
  border-radius: 8px;
  background: var(--crm-info-soft);
  border: 1px solid #cbd9ec;
  color: var(--crm-info);
  display: flex;
  align-items: center;
  gap: 9px;
  font-size: 12.5px;
}

.account-split-layout {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 16px;
  padding: 20px 24px 28px;
  min-width: 0;
}

.personal-host.is-in-modal .account-split-layout {
  padding: 6px 0 12px;
}

.account-center-col,
.session-card {
  flex: 1;
  min-width: 0;
  background: #FFFFFF;
  border: 1px solid #EAE6DF;
  border-radius: 12px;
  padding: 22px 26px 24px;
  box-shadow: 0 1px 3px rgba(41, 37, 36, 0.03);
}

.personal-host.is-in-modal .account-center-col,
.personal-host.is-in-modal .session-card {
  border-radius: 10px;
  padding: 18px 20px;
}


.sec-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  margin-bottom: 18px;
}

.sec-bar-title {
  display: inline-flex;
  align-items: center;
  gap: 7px;
}

.sec-icon {
  color: #57534E;
}

.sec-bar-title h3 {
  font-size: 15px;
  font-weight: 650;
  color: #1C1917;
}

.action-link-btn {
  border: 0;
  background: none;
  padding: 2px 4px;
  font-size: 13px;
  font-weight: 500;
  color: #D95C12;
  cursor: pointer;
  white-space: nowrap;
}

.action-link-btn:hover {
  color: #B94A0C;
  text-decoration: underline;
}

/* 头像与姓名 */
.avatar-name-row {
  display: flex;
  align-items: center;
  gap: 14px;
  margin-bottom: 20px;
}

.avatar-circle {
  position: relative;
  width: 56px;
  height: 56px;
  border-radius: 50%;
  border: 1.5px solid transparent;
  display: flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  flex-shrink: 0;
}

.avatar-photo {
  width: 100%;
  height: 100%;
  border-radius: 50%;
  object-fit: cover;
}

.avatar-monogram {
  font-size: 20px;
  font-weight: 700;
}

.avatar-dot-badge {
  position: absolute;
  right: -1px;
  bottom: -1px;
  width: 20px;
  height: 20px;
  border-radius: 50%;
  background: #ffffff;
  border: 1px solid var(--crm-border-strong);
  color: var(--crm-text-secondary);
  display: grid;
  place-items: center;
  box-shadow: 0 1px 3px rgba(0, 0, 0, 0.08);
}

.sr-hidden {
  display: none;
}

.person-name-wrap {
  display: flex;
  align-items: center;
  gap: 8px;
}

.person-name {
  font-size: 17px;
  font-weight: 650;
  color: #1C1917;
}

.code-pill {
  font-family: var(--crm-font-mono);
  font-size: 11px;
  padding: 2px 7px;
  border-radius: 5px;
  background: #F5F5F4;
  border: 1px solid #EAE6DF;
  color: #57534E;
}

/* 核心键值列表（对齐参考图：左灰标签 + 中间黑字值 + 右侧操作字） */
.kv-list {
  display: flex;
  flex-direction: column;
  gap: 15px;
}

.kv-row {
  display: flex;
  align-items: center;
  gap: 14px;
  font-size: 13.5px;
  line-height: 1.55;
}

.kv-row.is-top-align {
  align-items: flex-start;
}

.kv-label {
  width: 74px;
  flex-shrink: 0;
  color: #78716C;
}

.kv-val {
  flex: 1;
  min-width: 0;
  color: #292524;
  word-break: break-word;
}

.dept-two-lines {
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.dept-path {
  color: #78716C;
}

.clean-divider {
  border: 0;
  border-top: 1px solid #F0ECE6;
  margin: 22px 0;
}

.setting-action-rows {
  display: flex;
  flex-direction: column;
  gap: 18px;
}

.s-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  font-size: 13.5px;
}

.s-row.is-security-block {
  flex-direction: column;
  align-items: stretch;
  gap: 6px;
}

.sec-login-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.s-row-left {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}

.s-icon {
  color: #57534E;
  flex-shrink: 0;
}

.s-row-left strong {
  font-weight: 600;
  color: #1C1917;
}

.s-muted-note {
  font-size: 12px;
  color: #78716C;
}

.pwd-mask {
  color: #78716C;
  letter-spacing: 0.08em;
  margin-left: 4px;
}

.tag-unbound {
  font-size: 11.5px;
  padding: 1px 7px;
  border-radius: 4px;
  background: #fff4e5;
  color: #c86a14;
}

.tag-bound {
  font-size: 11.5px;
  padding: 1px 7px;
  border-radius: 4px;
  background: var(--crm-teal-soft);
  color: var(--crm-teal);
}

.sec-login-desc {
  padding-left: 24px;
  font-size: 12px;
  color: #78716C;
  line-height: 1.55;
}

.sec-login-subbar {
  padding-left: 24px;
  margin-top: 4px;
  display: flex;
  align-items: center;
  gap: 14px;
  flex-wrap: wrap;
}

.inline-channel-pick {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  font-size: 12px;
  color: #57534E;
}

.mini-select {
  height: 28px;
  padding: 0 8px;
  border-radius: 6px;
  border: 1px solid #D6D3CD;
  background: #ffffff;
  font-size: 12px;
  color: #292524;
}

.sub-inline-link {
  border: 0;
  background: none;
  padding: 0;
  display: inline-flex;
  align-items: center;
  gap: 4px;
  font-size: 12px;
  font-weight: 500;
  color: #D95C12;
  cursor: pointer;
}

.sub-inline-link:hover {
  color: #B94A0C;
  text-decoration: underline;
}

/* iOS 风格开关 */
.ios-switch {
  width: 38px;
  height: 21px;
  border-radius: 999px;
  border: 0;
  padding: 2px;
  background: #cfd7e2;
  cursor: pointer;
  display: inline-flex;
  align-items: center;
  transition: background-color 0.18s;
  flex-shrink: 0;
}

.ios-switch.on {
  background: var(--crm-brand);
}

.ios-knob {
  width: 17px;
  height: 17px;
  border-radius: 50%;
  background: #ffffff;
  box-shadow: 0 1px 3px rgba(0, 0, 0, 0.2);
  transition: transform 0.18s;
}

.ios-switch.on .ios-knob {
  transform: translateX(17px);
}

.subpage-sheet {
  margin: 20px 24px 28px;
  padding: 22px 26px 26px;
  background: #FFFFFF;
  border: 1px solid #EAE6DF;
  border-radius: 12px;
  box-shadow: 0 1px 3px rgba(41, 37, 36, 0.03);
  display: flex;
  flex-direction: column;
  gap: 18px;
}

.personal-host.is-in-modal .subpage-sheet {
  margin: 0;
  border: 0;
  box-shadow: none;
  padding: 14px 4px;
}

.subpage-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 14px;
  flex-wrap: wrap;
  margin-bottom: 10px;
}

.subpage-head > div:first-child {
  flex: 1;
  min-width: 240px;
}

.subpage-head h3 {
  display: flex;
  align-items: center;
  gap: 7px;
  font-size: 15.5px;
  color: #1C1917;
}

.subpage-head p {
  margin-top: 4px;
  font-size: 12.5px;
  color: #78716C;
  line-height: 1.55;
}

.notify-rows {
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.notify-rows .s-row {
  padding: 13px 16px;
  border-radius: 9px;
  border: 1px solid #EAE6DF;
  background: #FAF9F6;
}

.form-grid-2 {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 14px;
}

.field-item {
  display: flex;
  flex-direction: column;
  gap: 6px;
  font-size: 12.5px;
  color: var(--crm-text-secondary);
}

.field-item.full-span {
  grid-column: 1 / -1;
}

.field-label-between {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.is-readonly {
  background: var(--crm-bg-subtle);
  color: var(--crm-text-muted);
}

.sim-code-tip {
  font-size: 12px;
  color: var(--crm-teal);
  background: var(--crm-teal-soft);
  padding: 6px 10px;
  border-radius: 6px;
}

.session-list {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.empty-hint {
  padding: 14px 16px;
  text-align: center;
  font-size: 12.5px;
  color: #78716C;
  border-radius: 9px;
  border: 1px dashed #D6D3CD;
  background: #FAF9F6;
}

.session-row {
  padding: 12px 15px;
  border-radius: 10px;
  border: 1px solid #EAE6DF;
  background: #FAF9F6;
  display: flex;
  align-items: center;
  gap: 12px;
  flex-wrap: wrap;
}

.session-row.current {
  background: #f5fbf9;
  border-color: var(--crm-teal-border);
}

.sess-icon {
  width: 36px;
  height: 36px;
  border-radius: 9px;
  background: #ffffff;
  border: 1px solid var(--crm-border);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  color: var(--crm-text-secondary);
  flex: none;
}

.sess-info {
  flex: 1;
  min-width: 220px;
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.sess-title-line {
  display: flex;
  align-items: center;
  gap: 7px;
  flex-wrap: wrap;
}

.sess-title-line strong {
  font-size: 13.5px;
  color: var(--crm-ink);
}

.sess-meta {
  display: flex;
  gap: 8px;
  flex-wrap: wrap;
  font-size: 12px;
  color: var(--crm-text-muted);
}

.current-tag-hint {
  font-size: 12px;
  font-weight: 500;
  color: var(--crm-teal);
}

/* ==================== 弹窗通用样式 ==================== */
.p-modal-mask {
  position: fixed;
  inset: 0;
  z-index: 240;
  background: var(--crm-overlay);
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 20px;
}

.p-modal-card {
  width: min(460px, 100%);
  max-height: 90vh;
  overflow-y: auto;
  padding: 20px 22px;
  box-shadow: var(--crm-shadow-md);
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.p-modal-card.p-modal-wide {
  width: min(640px, 100%);
}

.p-modal-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
}

.p-modal-head h4 {
  font-size: 16px;
  color: var(--crm-ink);
}

.icon-close-btn {
  border: 0;
  background: none;
  padding: 4px;
  color: var(--crm-text-muted);
  cursor: pointer;
  border-radius: 6px;
}

.icon-close-btn:hover {
  background: var(--crm-bg-hover);
  color: var(--crm-ink);
}

.p-modal-body {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.p-modal-body.form-grid-2 {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 12px;
}

.p-modal-foot {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
  padding-top: 4px;
}

.inline-send-row {
  display: flex;
  gap: 8px;
}

.inline-send-row .crm-input {
  flex: 1;
}

.modal-sub-note {
  font-size: 12px;
  color: var(--crm-text-muted);
}

.totp-bind-card {
  padding: 14px;
  border-radius: 10px;
  border: 1px dashed var(--crm-teal-border);
  background: #f8fcfb;
  display: flex;
  align-items: center;
  gap: 14px;
}

.totp-qr-mock {
  width: 84px;
  height: 84px;
  border-radius: 8px;
  border: 1px solid var(--crm-border-strong);
  background: #ffffff;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 3px;
  font-size: 10px;
  font-weight: 600;
  flex-shrink: 0;
}

.totp-setup-main {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 7px;
  font-size: 12px;
  color: var(--crm-text-secondary);
}

.totp-secret-bar {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}

.totp-secret-bar code {
  padding: 3px 8px;
  border-radius: 5px;
  background: #ffffff;
  border: 1px solid var(--crm-border-strong);
  font-family: var(--crm-font-mono);
  font-weight: 700;
  color: var(--crm-ink);
}

.totp-sim-code {
  color: var(--crm-teal);
}

@media (max-width: 720px) {
  .personal-body-frame {
    flex-direction: column;
  }

  .modal-left-subnav {
    width: 100%;
    border-right: 0;
    border-bottom: 1px solid var(--crm-divider);
    padding-bottom: 10px;
    margin-bottom: 12px;
    flex-direction: row;
    flex-wrap: wrap;
  }

  .form-grid-2,
  .p-modal-body.form-grid-2 {
    grid-template-columns: minmax(0, 1fr);
  }
}
.mail-row { display:grid; grid-template-columns:minmax(0,1fr) auto minmax(0,1.2fr); gap:20px; align-items:center; padding:20px 0; border-bottom:1px solid var(--crm-divider); overflow-wrap:anywhere; font-size:13px }
.mail-row p { margin:6px 0 0; color:#64748b }
</style>
