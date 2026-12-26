<script setup lang="ts">
import { computed, nextTick, reactive, ref, watch } from 'vue'
import {
  Bell,
  Camera,
  Copy,
  ExternalLink,
  Info,
  KeyRound,
  Laptop,
  Lock,
  LogOut,
  Mail,
  MapPin,
  Plus,
  QrCode,
  RefreshCw,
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

// ==================== 更换/绑定安全手机（两步向导：第1步验原安全手机 -> 下一步 -> 第2步验新安全手机） ====================
const showSecurityPhoneModal = ref(false)
const secPhoneStep = ref<1 | 2>(1)
const oldSecSmsInput = ref('')
const oldSecSmsTicket = ref<{ code: string; phone: string; expiresAt: number } | null>(null)
const nextSecPhone = ref('')
const newSecSmsInput = ref('')
const newSecSmsTicket = ref<{ code: string; phone: string; expiresAt: number } | null>(null)

function openSecurityPhoneModal() {
  const prof = currentProfile.value
  secPhoneStep.value = prof?.securityPhoneVerified ? 1 : 2
  oldSecSmsInput.value = ''
  oldSecSmsTicket.value = null
  nextSecPhone.value = ''
  newSecSmsInput.value = ''
  newSecSmsTicket.value = null
  showSecurityPhoneModal.value = true
}

function sendOldSecPhoneCode() {
  const prof = currentProfile.value
  if (!prof?.securityPhoneVerified) return notifyToast('当前未绑定安全手机', 'warning')
  oldSecSmsTicket.value = {
    code: String(Math.floor(100000 + Math.random() * 900000)),
    phone: prof.securityPhone,
    expiresAt: Date.now() + VERIFY_CODE_TTL_MS,
  }
  oldSecSmsInput.value = ''
  notifyToast(`验证码已发送至当前安全手机 ${maskPhoneDisplay(prof.securityPhone)}`, 'info')
}

function goNextSecurityPhoneStep() {
  const tk = oldSecSmsTicket.value
  if (!tk || Date.now() > tk.expiresAt) {
    oldSecSmsTicket.value = null
    return notifyToast('请先获取当前安全手机的验证码', 'warning')
  }
  if (oldSecSmsInput.value.trim() !== tk.code) {
    return notifyToast('安全手机验证码不正确，请重新核对', 'warning')
  }
  secPhoneStep.value = 2
}

function sendNewSecPhoneCode() {
  const phone = nextSecPhone.value.trim()
  if (!/^\+?[\d ()-]+$/.test(phone) || !/^\d{7,16}$/.test(phone.replace(/\D/g, ''))) {
    return notifyToast('请填写有效的新安全手机号码（7~16 位数字）', 'warning')
  }
  newSecSmsTicket.value = {
    code: String(Math.floor(100000 + Math.random() * 900000)),
    phone,
    expiresAt: Date.now() + VERIFY_CODE_TTL_MS,
  }
  newSecSmsInput.value = ''
  notifyToast(`验证码已发送至新安全手机 ${maskPhoneDisplay(phone)}`, 'info')
}

function confirmSaveSecurityPhone() {
  const prof = currentProfile.value
  if (!prof) return
  const phone = nextSecPhone.value.trim()
  const tk = newSecSmsTicket.value
  if (!tk || Date.now() > tk.expiresAt) {
    newSecSmsTicket.value = null
    return notifyToast('请先获取新安全手机验证码', 'warning')
  }
  if (tk.phone !== phone) {
    return notifyToast('新安全手机号已变更，请重新获取验证码', 'warning')
  }
  if (newSecSmsInput.value.trim() !== tk.code) {
    return notifyToast('新安全手机验证码不正确，请重新核对', 'warning')
  }
  const prev = prof.securityPhone
  prof.securityPhone = phone
  prof.securityPhoneVerified = true
  prof.abnormalLoginSmsGuard = true
  prof.updatedAt = formatNowTimestamp()
  writePersonalAuditLog(
    `更换安全手机：${prev ? maskPhoneDisplay(prev) + ' → ' : ''}${maskPhoneDisplay(phone)}`,
    'sensitive'
  )
  showSecurityPhoneModal.value = false
  notifyToast('安全手机已完成更换并生效！')
}

async function openMailboxBinding() {
  if (!canAccountViewLevel3(targetAccountId.value, '03-1-1'))
    return notifyToast('当前账号没有邮箱绑定权限', 'warning')
  emit('close')
  store.navigateToModule('03-email')
  await nextTick()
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
const emailDropdownOpen = ref(false)
const nextPrimaryEmail = ref('')
const primaryInputCode = ref('')
const primaryVerifyTicket = ref<EmailVerifyTicket | null>(null)

// 可供更换为主登录账号的「其他已绑定邮箱」列表
const boundCandidateEmails = computed(() => {
  const acc = currentAccount.value
  const prof = currentProfile.value
  if (!acc || !prof) return []
  return prof.boundMailboxes.filter(
    (box) => box.email.toLowerCase() !== acc.email.toLowerCase()
  )
})

function pickBoundEmailForLogin(email: string) {
  nextPrimaryEmail.value = email
  emailDropdownOpen.value = false
}

function jumpToEmailBindingTab() {
  emailDropdownOpen.value = false
  showPrimaryEmailModal.value = false
  activeSubTab.value = 'email_settings'
}

// ==================== 更换手机号（两步向导：第1步验安全验证手机号 -> 下一步 -> 第2步填新手机号+新手机号验证码） ====================
const showChangeContactPhoneModal = ref(false)
const contactPhoneStep = ref<1 | 2>(1)
const nextContactPhone = ref('')
const oldPhoneSmsInput = ref('')
const oldPhoneSmsTicket = ref<{ code: string; phone: string; expiresAt: number } | null>(null)
const newPhoneSmsInput = ref('')
const newPhoneSmsTicket = ref<{ code: string; targetPhone: string; expiresAt: number } | null>(null)

function openChangeContactPhoneModal() {
  const prof = currentProfile.value
  if (!prof?.securityPhoneVerified) {
    notifyToast('更换手机号须先通过安全验证手机号核验，请先绑定安全手机', 'warning')
    openSecurityPhoneModal()
    return
  }
  contactPhoneStep.value = 1
  nextContactPhone.value = ''
  oldPhoneSmsInput.value = ''
  oldPhoneSmsTicket.value = null
  newPhoneSmsInput.value = ''
  newPhoneSmsTicket.value = null
  showChangeContactPhoneModal.value = true
}

function sendOldPhoneSmsCode() {
  const prof = currentProfile.value
  if (!prof?.securityPhoneVerified) return notifyToast('请先绑定安全手机', 'warning')
  oldPhoneSmsTicket.value = {
    code: String(Math.floor(100000 + Math.random() * 900000)),
    phone: prof.securityPhone,
    expiresAt: Date.now() + VERIFY_CODE_TTL_MS,
  }
  oldPhoneSmsInput.value = ''
  notifyToast(`6 位验证码已发送至安全验证手机 ${maskPhoneDisplay(prof.securityPhone)}`, 'info')
}

function goNextContactPhoneStep() {
  const oldTk = oldPhoneSmsTicket.value
  if (!oldTk || Date.now() > oldTk.expiresAt) {
    oldPhoneSmsTicket.value = null
    return notifyToast('请先获取并输入安全验证手机号的验证码', 'warning')
  }
  if (oldPhoneSmsInput.value.trim() !== oldTk.code) {
    return notifyToast('安全验证手机号验证码不正确，请重新核对', 'warning')
  }
  contactPhoneStep.value = 2
}

function sendNewPhoneSmsCode() {
  const phone = nextContactPhone.value.trim()
  if (!/^\+?[\d ()-]+$/.test(phone) || !/^\d{7,16}$/.test(phone.replace(/\D/g, ''))) {
    return notifyToast('请先输入有效的新手机号码（7~16 位数字）', 'warning')
  }
  if (currentAccount.value && phone === currentAccount.value.phone.trim()) {
    return notifyToast('新手机号不能与当前手机号相同', 'warning')
  }
  newPhoneSmsTicket.value = {
    code: String(Math.floor(100000 + Math.random() * 900000)),
    targetPhone: phone,
    expiresAt: Date.now() + VERIFY_CODE_TTL_MS,
  }
  newPhoneSmsInput.value = ''
  notifyToast(`6 位验证码已发送至新手机号 ${maskPhoneDisplay(phone)}`, 'info')
}

function confirmChangeContactPhone() {
  const acc = currentAccount.value
  const prof = currentProfile.value
  if (!acc || !prof) return
  const phone = nextContactPhone.value.trim()
  if (!/^\+?[\d ()-]+$/.test(phone) || !/^\d{7,16}$/.test(phone.replace(/\D/g, ''))) {
    return notifyToast('请输入有效的新手机号码', 'warning')
  }
  const newTk = newPhoneSmsTicket.value
  if (!newTk || Date.now() > newTk.expiresAt) {
    newPhoneSmsTicket.value = null
    return notifyToast('请先获取并输入新手机号验证码', 'warning')
  }
  if (newTk.targetPhone !== phone) {
    return notifyToast('新手机号已修改，请重新获取新手机号验证码', 'warning')
  }
  if (newPhoneSmsInput.value.trim() !== newTk.code) {
    return notifyToast('新手机号验证码不正确，请重新核对', 'warning')
  }
  const oldPhone = acc.phone
  acc.phone = phone
  prof.updatedAt = formatNowTimestamp()
  writePersonalAuditLog(
    `通过安全验证手机与新手机号两步核验更换手机号：${maskPhoneDisplay(oldPhone)} → ${maskPhoneDisplay(phone)}`,
    'sensitive',
    maskPhoneDisplay(oldPhone),
    maskPhoneDisplay(phone)
  )
  showChangeContactPhoneModal.value = false
  notifyToast(`手机号已成功更换为 ${phone}！`)
}

function openPrimaryEmailModal() {
  const prof = currentProfile.value
  if (!prof?.securityPhoneVerified) {
    notifyToast('更换登录账号邮箱须通过安全手机获取验证码，请先绑定并验证安全手机', 'warning')
    openSecurityPhoneModal()
    return
  }
  emailDropdownOpen.value = false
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
  if (!prof.securityPhoneVerified) {
    notifyToast('请先绑定并验证安全手机后再更换登录账号', 'warning')
    return
  }
  const mail = nextPrimaryEmail.value.trim().toLowerCase()
  const matchedBox = boundCandidateEmails.value.find((b) => b.email.toLowerCase() === mail)
  if (!matchedBox) {
    notifyToast('请从已绑定的邮箱中选择目标登录邮箱', 'warning')
    return
  }
  const code = String(Math.floor(100000 + Math.random() * 900000))
  primaryVerifyTicket.value = {
    targetEmail: mail,
    code,
    expiresAt: Date.now() + VERIFY_CODE_TTL_MS,
  }
  primaryInputCode.value = ''
  notifyToast(`6 位安全手机验证码已发送至 ${maskPhoneDisplay(prof.securityPhone)}（5 分钟内有效）`, 'info')
}

function confirmChangePrimaryEmail() {
  const acc = currentAccount.value
  const prof = currentProfile.value
  if (!acc || !prof) return

  const mail = nextPrimaryEmail.value.trim().toLowerCase()
  const matchedBox = boundCandidateEmails.value.find((b) => b.email.toLowerCase() === mail)
  if (!matchedBox) {
    notifyToast('仅允许选择已绑定的邮箱作为登录账号', 'warning')
    return
  }
  const ticket = primaryVerifyTicket.value
  if (!ticket) {
    notifyToast('请先点击获取验证码', 'warning')
    return
  }
  if (Date.now() > ticket.expiresAt) {
    primaryVerifyTicket.value = null
    notifyToast('验证码已超过 5 分钟有效期，请重新获取', 'warning')
    return
  }
  if (ticket.targetEmail !== mail) {
    notifyToast('所选邮箱已变更，请重新获取验证码！', 'warning')
    return
  }
  if (primaryInputCode.value.trim() !== ticket.code) {
    notifyToast('6 位验证码不正确，请重新核对', 'warning')
    return
  }

  const oldMail = acc.email
  acc.email = mail
  prof.boundMailboxes.forEach((box) => {
    box.isPrimary = box.email.toLowerCase() === mail
  })
  prof.primaryEmailVerified = true
  prof.updatedAt = formatNowTimestamp()

  writePersonalAuditLog(
    `通过安全手机验证码切换主登录邮箱：${oldMail} → ${mail}`,
    'sensitive',
    oldMail,
    mail
  )
  showPrimaryEmailModal.value = false
  nextPrimaryEmail.value = ''
  primaryInputCode.value = ''
  primaryVerifyTicket.value = null
  notifyToast(`登录账号邮箱已成功更换为 ${mail}！`)
}

// ==================== 修改登录密码（安全手机验证码 + 新密码 + 确认密码） ====================
const showPwdModal = ref(false)
const pwdSmsInput = ref('')
const pwdSmsTicket = ref<{ code: string; phone: string; expiresAt: number } | null>(null)
const pwdForm = reactive({
  newPassword: '',
  confirmPassword: '',
})

function openChangePasswordModal() {
  const prof = currentProfile.value
  if (!prof?.securityPhoneVerified) {
    notifyToast('修改登录密码需通过安全手机获取验证码，请先绑定安全手机', 'warning')
    openSecurityPhoneModal()
    return
  }
  pwdSmsInput.value = ''
  pwdSmsTicket.value = null
  pwdForm.newPassword = ''
  pwdForm.confirmPassword = ''
  showPwdModal.value = true
}

function sendPwdSmsCode() {
  const prof = currentProfile.value
  if (!prof?.securityPhoneVerified) return notifyToast('请先绑定安全手机', 'warning')
  pwdSmsTicket.value = {
    code: String(Math.floor(100000 + Math.random() * 900000)),
    phone: prof.securityPhone,
    expiresAt: Date.now() + VERIFY_CODE_TTL_MS,
  }
  pwdSmsInput.value = ''
  notifyToast(`6 位验证码已发送至安全手机 ${maskPhoneDisplay(prof.securityPhone)}`, 'info')
}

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
  const tk = pwdSmsTicket.value
  if (!tk || Date.now() > tk.expiresAt) {
    pwdSmsTicket.value = null
    notifyToast('请先获取并输入安全手机验证码', 'warning')
    return
  }
  if (pwdSmsInput.value.trim() !== tk.code) {
    notifyToast('安全手机验证码不正确，请重新核对', 'warning')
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
  const now = formatNowTimestamp()
  const otherDeviceCount = prof.sessions.filter((s) => !s.isCurrent).length
  prof.passwordPlain = pwdForm.newPassword
  prof.passwordUpdatedAt = now
  prof.mustChangePassword = false
  prof.sessions = prof.sessions.filter((s) => s.isCurrent)
  prof.updatedAt = now

  pwdSmsInput.value = ''
  pwdSmsTicket.value = null
  pwdForm.newPassword = ''
  pwdForm.confirmPassword = ''
  showPwdModal.value = false

  writePersonalAuditLog(
    `通过安全手机验证修改登录密码并自动下线其他 ${otherDeviceCount} 台登录设备`,
    'sensitive'
  )
  notifyToast('登录密码修改成功，已自动强制下线其他全部登录设备！')
}

const showTotpBindModal = ref(false)
const totpVerifyInput = ref('')

const googleAuthOtpUri = computed(() => {
  const acc = currentAccount.value
  const prof = currentProfile.value
  if (!acc || !prof) return ''
  const secretClean = prof.totpSecret.replace(/\s+/g, '').toUpperCase()
  const label = encodeURIComponent(`SUNSHINE CRM:${acc.email}`)
  const issuer = encodeURIComponent('SUNSHINE CRM')
  return `otpauth://totp/${label}?secret=${secretClean}&issuer=${issuer}&algorithm=SHA1&digits=6&period=30`
})

async function copyTotpSecret() {
  const raw = currentProfile.value?.totpSecret.replace(/\s+/g, '') || ''
  if (!raw) return
  try {
    await navigator.clipboard.writeText(raw)
    notifyToast('已复制谷歌身份验证器 Base32 密钥！')
  } catch {
    notifyToast(`密钥：${raw}`, 'info')
  }
}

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

// 电脑桌面通知权限状态与测试弹框
const desktopPermState = ref<'default' | 'granted' | 'denied' | 'unsupported'>(
  typeof window !== 'undefined' && 'Notification' in window
    ? (window.Notification.permission as 'default' | 'granted' | 'denied')
    : 'unsupported'
)

async function requestDesktopNotificationPermission() {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    notifyToast('当前浏览器环境不支持系统桌面通知 API，已切换为站内浮窗提醒', 'info')
    return
  }
  try {
    const res = await window.Notification.requestPermission()
    desktopPermState.value = res
    notifyToast(
      res === 'granted' ? '已获得电脑系统桌面通知授权！' : '桌面通知授权未开启，请在浏览器地址栏设置中允许通知',
      res === 'granted' ? 'success' : 'warning'
    )
  } catch {
    notifyToast('无法调起浏览器桌面通知授权框', 'warning')
  }
}

function sendTestDesktopNotification() {
  if (typeof window !== 'undefined' && 'Notification' in window && window.Notification.permission === 'granted') {
    new window.Notification('SUNSHINE CRM · 桌面系统通知测试', {
      body: '您已开启电脑系统通知弹框：收到新邮件、新消息或数据导入完成时将第一时间提醒。',
    })
    notifyToast('已向电脑系统发送测试通知弹框！')
    return
  }
  notifyToast('【系统通知弹框预览】收到 1 封海外买家新邮件回复，点击可直达会话查看！', 'info')
}

function toggleMailboxEnabled(boxId: string) {
  const prof = currentProfile.value
  if (!prof) return
  const target = prof.boundMailboxes.find((b) => b.id === boxId)
  if (!target) return
  target.enabled = !target.enabled
  prof.updatedAt = formatNowTimestamp()
  writePersonalAuditLog(`${target.enabled ? '启用' : '停用'}已绑定邮箱：${target.email}`)
  notifyToast(`邮箱 ${target.email} 已${target.enabled ? '启用' : '停用'}`)
}

function recheckMailboxStatus(boxId: string) {
  const prof = currentProfile.value
  if (!prof) return
  const target = prof.boundMailboxes.find((b) => b.id === boxId)
  if (!target) return
  const now = formatNowTimestamp()
  target.lastCheckedAt = now
  target.lastSyncAt = now
  if (target.bindStatus === 'normal') {
    target.verified = true
    notifyToast(`检测通过：${target.email}（${target.protocol}）收发通道正常！`)
  } else {
    notifyToast(`检测完成：${target.email} 授权异常，请前往【03 邮件】重新验证授权码`, 'warning')
  }
}

function toggleAllNotifyItems(enabled: boolean) {
  const prof = currentProfile.value
  if (!prof) return
  const p = prof.notificationPrefs
  p.newEmailNotice = enabled
  p.newCustomerInquiryNotice = enabled
  p.emailBounceNotice = enabled
  p.taskDueRemind = enabled
  p.taskAssignedNotice = enabled
  p.taskStatusChangeNotice = enabled
  p.newLeadAssignedNotice = enabled
  p.newCustomerAssignedNotice = enabled
  p.recycleWarningNotice = enabled
  p.leadRecycleWarningNotice = enabled
  p.poolClaimReturnNotice = enabled
  p.importExportResultNotice = enabled
  p.orderCreatedNotice = enabled
  p.mailboxAnomalyNotice = enabled
  p.abnormalLoginNotice = enabled
  p.securityPolicyChangeNotice = enabled
  p.exportRiskNotice = enabled
}

function saveNotificationSettings() {
  const prof = currentProfile.value
  if (!prof) return
  prof.updatedAt = formatNowTimestamp()
  writePersonalAuditLog('更新个人电脑系统通知弹框触发状态配置')
  notifyToast('电脑系统通知弹框设置已保存生效！')
}

const dialogs = [showBasicEditModal, showSecurityPhoneModal, showPwdModal, showPrimaryEmailModal, showChangeContactPhoneModal, showTotpBindModal]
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
                <button type="button" class="action-link-btn" @click="openChangeContactPhoneModal">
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
                <button class="action-link-btn" @click="openSecurityPhoneModal">{{ currentProfile.securityPhoneVerified ? '更换安全手机' : '绑定安全手机' }}</button>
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
                <button type="button" class="action-link-btn" @click="openChangePasswordModal">
                  修改
                </button>
              </div>

              <!-- 行 4：安全登录 (2FA) + 谷歌身份验证器入口 -->
              <div class="s-row is-security-block">
                <div class="sec-login-top">
                  <div class="s-row-left">
                    <ShieldCheck :size="16" class="s-icon" />
                    <strong>安全登录</strong>
                    <span v-if="currentProfile.totpBound" class="tag-bound">已绑定谷歌验证器</span>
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
                  开启后每次登录都需验证。绑定安全手机后，异常登录将优先使用短信验证；也可免费绑定谷歌身份验证器 (Google Authenticator)。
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
                      <option value="authenticator">谷歌身份验证器 (Google Authenticator)</option>
                    </select>
                  </label>
                  <button
                    type="button"
                    class="sub-inline-link"
                    @click="showTotpBindModal = true"
                  >
                    <QrCode :size="12" />
                    {{ currentProfile.totpBound ? '重新绑定谷歌身份验证器' : '绑定谷歌身份验证器' }}
                  </button>
                </div>
              </div>
            </div>
          </section>

          <!-- 登录设备管理 -->
          <section class="session-card">
            <div class="subpage-head">
              <div>
                <h3>
                  <Laptop :size="17" />
                  登录设备管理（{{ currentProfile.sessions.length }}）
                </h3>
                <p>查看当前账号目前在哪些终端与地点有登录记录，可随时在后台点击「强制退出」下线指定设备。</p>
              </div>
              <button
                type="button"
                class="crm-btn crm-btn-outline crm-btn-sm"
                :disabled="currentProfile.sessions.filter((s) => !s.isCurrent).length === 0"
                @click="revokeAllOtherSessions"
              >
                <LogOut :size="14" />
                一键下线其他设备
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
                    <span v-if="sess.isCurrent" class="crm-badge crm-badge-success">当前设备</span>
                    <span class="crm-badge crm-badge-neutral">{{ sess.loginMethod }}</span>
                  </div>
                  <div class="sess-meta tabular-nums">
                    <span class="sess-loc"><MapPin :size="12" /> {{ sess.location || '中国 · 正阳信息办公网' }}</span>
                    <span>· IP：{{ sess.ipAddress }}</span>
                    <span>· 登录时间：{{ sess.loginAt }}</span>
                    <span>· 最近活跃：{{ sess.lastActiveAt }}</span>
                  </div>
                </div>
                <div class="sess-act">
                  <button
                    type="button"
                    class="crm-btn crm-btn-danger crm-btn-sm"
                    @click="revokeDeviceSession(sess.id, sess.deviceLabel)"
                  >
                    <LogOut :size="13" />
                    {{ sess.isCurrent ? '强制退出本机' : '强制退出' }}
                  </button>
                </div>
              </div>
            </div>
            <div v-else class="empty-hint">
              当前账号暂无在线登录设备记录；通过【平台登录页】登录后将实时显示登录地点与设备终端。
            </div>
          </section>
        </fieldset>
        <!-- ==================== 子分类 2：消息通知设置（电脑系统通知弹框） ==================== -->
        <fieldset v-else-if="activeSubTab === 'notification_prefs'" :disabled="!canEditPersonal" class="subpage-sheet">
          <div class="subpage-head">
            <div>
              <h3>
                <Bell :size="17" />
                消息通知设置（电脑系统通知弹框）
              </h3>
              <p>选择在哪些业务状态下向电脑桌面推送系统通知弹框（如收到新邮件、新消息、批量导入/导出结果、日程到期等）。</p>
            </div>
            <div style="display: flex; gap: 8px; flex-wrap: wrap">
              <button type="button" class="crm-btn crm-btn-outline crm-btn-sm" @click="sendTestDesktopNotification">
                测试桌面弹框
              </button>
              <button type="button" class="crm-btn crm-btn-primary" @click="saveNotificationSettings">
                <Save :size="14" />
                保存通知设置
              </button>
            </div>
          </div>

          <div class="desktop-perm-bar">
            <div class="dpb-left">
              <strong>电脑系统桌面通知总开关</strong>
              <span class="s-muted-note">
                浏览器权限：{{
                  desktopPermState === 'granted'
                    ? '已授权允许弹窗'
                    : desktopPermState === 'denied'
                      ? '已被浏览器拦截（请在地址栏解锁）'
                      : '尚未授权'
                }}
              </span>
            </div>
            <div class="dpb-right">
              <button type="button" class="crm-btn crm-btn-outline crm-btn-sm" @click="toggleAllNotifyItems(true)">全部开启</button>
              <button type="button" class="crm-btn crm-btn-outline crm-btn-sm" @click="toggleAllNotifyItems(false)">全部关闭</button>
              <button
                v-if="desktopPermState !== 'granted'"
                type="button"
                class="crm-btn crm-btn-soft crm-btn-sm"
                @click="requestDesktopNotificationPermission"
              >
                开启桌面通知授权
              </button>
              <button
                type="button"
                role="switch"
                :aria-checked="currentProfile.notificationPrefs.desktopEnabled"
                class="ios-switch"
                :class="{ on: currentProfile.notificationPrefs.desktopEnabled }"
                @click="currentProfile.notificationPrefs.desktopEnabled = !currentProfile.notificationPrefs.desktopEnabled"
              >
                <span class="ios-knob"></span>
              </button>
            </div>
          </div>

          <div class="notify-group-title">一、客户消息通知</div>
          <div class="notify-rows">
            <div class="s-row">
              <div class="s-row-left">
                <strong>新邮件到达提醒</strong>
                <span class="s-muted-note">已绑定工作邮箱收到新邮件时弹出电脑系统通知</span>
              </div>
              <button type="button" role="switch" :aria-checked="currentProfile.notificationPrefs.newEmailNotice" class="ios-switch" :class="{ on: currentProfile.notificationPrefs.newEmailNotice }" @click="currentProfile.notificationPrefs.newEmailNotice = !currentProfile.notificationPrefs.newEmailNotice"><span class="ios-knob"></span></button>
            </div>

            <div class="s-row">
              <div class="s-row-left">
                <strong>新客户留言 / 站内询盘提醒</strong>
                <span class="s-muted-note">官网或交易平台买家提交新询盘、报价请求或留言时即时弹出通知</span>
              </div>
              <button type="button" role="switch" :aria-checked="currentProfile.notificationPrefs.newCustomerInquiryNotice" class="ios-switch" :class="{ on: currentProfile.notificationPrefs.newCustomerInquiryNotice }" @click="currentProfile.notificationPrefs.newCustomerInquiryNotice = !currentProfile.notificationPrefs.newCustomerInquiryNotice"><span class="ios-knob"></span></button>
            </div>

            <div class="s-row">
              <div class="s-row-left">
                <strong>邮件退信 / 发送失败提醒</strong>
                <span class="s-muted-note">外发跟进邮件被对方拒收退信或投递失败时弹出桌面提醒</span>
              </div>
              <button type="button" role="switch" :aria-checked="currentProfile.notificationPrefs.emailBounceNotice" class="ios-switch" :class="{ on: currentProfile.notificationPrefs.emailBounceNotice }" @click="currentProfile.notificationPrefs.emailBounceNotice = !currentProfile.notificationPrefs.emailBounceNotice"><span class="ios-knob"></span></button>
            </div>
          </div>

          <div class="notify-group-title">二、任务提醒</div>
          <div class="notify-rows">
            <div class="s-row">
              <div class="s-row-left">
                <strong>工作台待办日程到期提醒</strong>
                <span class="s-muted-note">提前提醒时长：</span>
                <select v-model.number="currentProfile.notificationPrefs.taskAdvanceMinutes" class="mini-select tabular-nums">
                  <option :value="15">提前 15 分钟</option>
                  <option :value="30">提前 30 分钟</option>
                  <option :value="60">提前 60 分钟</option>
                </select>
              </div>
              <button type="button" role="switch" :aria-checked="currentProfile.notificationPrefs.taskDueRemind" class="ios-switch" :class="{ on: currentProfile.notificationPrefs.taskDueRemind }" @click="currentProfile.notificationPrefs.taskDueRemind = !currentProfile.notificationPrefs.taskDueRemind"><span class="ios-knob"></span></button>
            </div>

            <div class="s-row">
              <div class="s-row-left">
                <strong>新建 / 协同任务指派提醒</strong>
                <span class="s-muted-note">主管或同事为你分配新的客户跟进待办或协同任务时弹窗提醒</span>
              </div>
              <button type="button" role="switch" :aria-checked="currentProfile.notificationPrefs.taskAssignedNotice" class="ios-switch" :class="{ on: currentProfile.notificationPrefs.taskAssignedNotice }" @click="currentProfile.notificationPrefs.taskAssignedNotice = !currentProfile.notificationPrefs.taskAssignedNotice"><span class="ios-knob"></span></button>
            </div>

            <div class="s-row">
              <div class="s-row-left">
                <strong>任务改期与完成状态变更提醒</strong>
                <span class="s-muted-note">你创建或协办的任务被修改承诺日期、批注或标记办结时弹出通知</span>
              </div>
              <button type="button" role="switch" :aria-checked="currentProfile.notificationPrefs.taskStatusChangeNotice" class="ios-switch" :class="{ on: currentProfile.notificationPrefs.taskStatusChangeNotice }" @click="currentProfile.notificationPrefs.taskStatusChangeNotice = !currentProfile.notificationPrefs.taskStatusChangeNotice"><span class="ios-knob"></span></button>
            </div>
          </div>

          <div class="notify-group-title">三、客户提醒</div>
          <div class="notify-rows">
            <div class="s-row">
              <div class="s-row-left">
                <strong>新线索指派与交接提醒</strong>
                <span class="s-muted-note">有新线索被主管指派或业务交接转入本人名下时弹出桌面通知</span>
              </div>
              <button type="button" role="switch" :aria-checked="currentProfile.notificationPrefs.newLeadAssignedNotice" class="ios-switch" :class="{ on: currentProfile.notificationPrefs.newLeadAssignedNotice }" @click="currentProfile.notificationPrefs.newLeadAssignedNotice = !currentProfile.notificationPrefs.newLeadAssignedNotice"><span class="ios-knob"></span></button>
            </div>

            <div class="s-row">
              <div class="s-row-left">
                <strong>新客户指派与交接提醒</strong>
                <span class="s-muted-note">有公司客户被指派或业务交接转入本人名下时弹出桌面通知</span>
              </div>
              <button type="button" role="switch" :aria-checked="currentProfile.notificationPrefs.newCustomerAssignedNotice" class="ios-switch" :class="{ on: currentProfile.notificationPrefs.newCustomerAssignedNotice }" @click="currentProfile.notificationPrefs.newCustomerAssignedNotice = !currentProfile.notificationPrefs.newCustomerAssignedNotice"><span class="ios-knob"></span></button>
            </div>

            <div class="s-row">
              <div class="s-row-left">
                <strong>客户超期回收预警</strong>
                <span class="s-muted-note">名下公司客户即将触达回收规则移入公海前发送保护预警弹框</span>
              </div>
              <button type="button" role="switch" :aria-checked="currentProfile.notificationPrefs.recycleWarningNotice" class="ios-switch" :class="{ on: currentProfile.notificationPrefs.recycleWarningNotice }" @click="currentProfile.notificationPrefs.recycleWarningNotice = !currentProfile.notificationPrefs.recycleWarningNotice"><span class="ios-knob"></span></button>
            </div>

            <div class="s-row">
              <div class="s-row-left">
                <strong>线索超期回收预警</strong>
                <span class="s-muted-note">名下未转化线索即将超期移回总线索库前发送保护预警弹框</span>
              </div>
              <button type="button" role="switch" :aria-checked="currentProfile.notificationPrefs.leadRecycleWarningNotice" class="ios-switch" :class="{ on: currentProfile.notificationPrefs.leadRecycleWarningNotice }" @click="currentProfile.notificationPrefs.leadRecycleWarningNotice = !currentProfile.notificationPrefs.leadRecycleWarningNotice"><span class="ios-knob"></span></button>
            </div>

            <div class="s-row">
              <div class="s-row-left">
                <strong>客户公海认领 / 退回变更提醒</strong>
                <span class="s-muted-note">公海认领成功、或名下客户被管理员手工移入公海时即时通知</span>
              </div>
              <button type="button" role="switch" :aria-checked="currentProfile.notificationPrefs.poolClaimReturnNotice" class="ios-switch" :class="{ on: currentProfile.notificationPrefs.poolClaimReturnNotice }" @click="currentProfile.notificationPrefs.poolClaimReturnNotice = !currentProfile.notificationPrefs.poolClaimReturnNotice"><span class="ios-knob"></span></button>
            </div>

            <div class="s-row">
              <div class="s-row-left">
                <strong>批量导入 / 查重结果提醒</strong>
                <span class="s-muted-note">批量导入线索或客户完成、生成查重去重报告时弹出结果通知</span>
              </div>
              <button type="button" role="switch" :aria-checked="currentProfile.notificationPrefs.importExportResultNotice" class="ios-switch" :class="{ on: currentProfile.notificationPrefs.importExportResultNotice }" @click="currentProfile.notificationPrefs.importExportResultNotice = !currentProfile.notificationPrefs.importExportResultNotice"><span class="ios-knob"></span></button>
            </div>
          </div>

          <div class="notify-group-title">四、订单提醒</div>
          <div class="notify-rows">
            <div class="s-row">
              <div class="s-row-left">
                <strong>客户创建订单提醒</strong>
                <span class="s-muted-note">客户在平台提交创建新会员订单或系统同步新订单时第一时间弹出通知</span>
              </div>
              <button type="button" role="switch" :aria-checked="currentProfile.notificationPrefs.orderCreatedNotice" class="ios-switch" :class="{ on: currentProfile.notificationPrefs.orderCreatedNotice }" @click="currentProfile.notificationPrefs.orderCreatedNotice = !currentProfile.notificationPrefs.orderCreatedNotice"><span class="ios-knob"></span></button>
            </div>
          </div>

          <div class="notify-group-title">五、账号安全</div>
          <div class="notify-rows">
            <div class="s-row">
              <div class="s-row-left">
                <strong>绑定邮箱收发异常提醒</strong>
                <span class="s-muted-note">已绑定工作邮箱的 IMAP/SMTP 授权过期、密码失效或连接中断时及时预警</span>
              </div>
              <button type="button" role="switch" :aria-checked="currentProfile.notificationPrefs.mailboxAnomalyNotice" class="ios-switch" :class="{ on: currentProfile.notificationPrefs.mailboxAnomalyNotice }" @click="currentProfile.notificationPrefs.mailboxAnomalyNotice = !currentProfile.notificationPrefs.mailboxAnomalyNotice"><span class="ios-knob"></span></button>
            </div>

            <div class="s-row">
              <div class="s-row-left">
                <strong>异地 / 新设备异常登录预警</strong>
                <span class="s-muted-note">当前账号在异地或陌生终端成功登录时立即弹出安全预警</span>
              </div>
              <button type="button" role="switch" :aria-checked="currentProfile.notificationPrefs.abnormalLoginNotice" class="ios-switch" :class="{ on: currentProfile.notificationPrefs.abnormalLoginNotice }" @click="currentProfile.notificationPrefs.abnormalLoginNotice = !currentProfile.notificationPrefs.abnormalLoginNotice"><span class="ios-knob"></span></button>
            </div>

            <div class="s-row">
              <div class="s-row-left">
                <strong>密码、安全手机或权限变更提醒</strong>
                <span class="s-muted-note">登录密码被重置、安全手机变更或账号模块权限被管理员调整时即时提醒</span>
              </div>
              <button type="button" role="switch" :aria-checked="currentProfile.notificationPrefs.securityPolicyChangeNotice" class="ios-switch" :class="{ on: currentProfile.notificationPrefs.securityPolicyChangeNotice }" @click="currentProfile.notificationPrefs.securityPolicyChangeNotice = !currentProfile.notificationPrefs.securityPolicyChangeNotice"><span class="ios-knob"></span></button>
            </div>

            <div class="s-row">
              <div class="s-row-left">
                <strong>数据导出完成与黑名单风控拦截提醒</strong>
                <span class="s-muted-note">大批量报表导出完成、或操作触发黑名单禁联风控拦截时弹出提醒</span>
              </div>
              <button type="button" role="switch" :aria-checked="currentProfile.notificationPrefs.exportRiskNotice" class="ios-switch" :class="{ on: currentProfile.notificationPrefs.exportRiskNotice }" @click="currentProfile.notificationPrefs.exportRiskNotice = !currentProfile.notificationPrefs.exportRiskNotice"><span class="ios-knob"></span></button>
            </div>
          </div>
        </fieldset>

        <!-- ==================== 子分类 3：邮箱绑定（完整字段表格） ==================== -->
        <section v-else-if="activeSubTab === 'email_settings'" class="subpage-sheet">
          <div class="subpage-head">
            <div>
              <h3><Mail :size="17" /> 邮箱绑定</h3>
              <p>展示当前账号已绑定邮箱的收发信状态（正常/异常）、绑定形式、账号密码与服务器登录验证结果、启用开关及最近检测时间；新增绑定请前往【03 邮件】模块。</p>
            </div>
            <button class="crm-btn crm-btn-primary" @click="openMailboxBinding"><Plus :size="15" />新增绑定</button>
          </div>

          <div v-if="currentProfile.boundMailboxes.length" class="crm-table-wrap">
            <table class="crm-table">
              <thead>
                <tr>
                  <th>邮箱</th>
                  <th title="指收发信是否异常">状态（收发信）</th>
                  <th>绑定的形式</th>
                  <th title="指账号、密码及收发信服务器无误并已正常登录">是否验证</th>
                  <th>是否启用</th>
                  <th>最近检测时间</th>
                  <th>操作</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="box in currentProfile.boundMailboxes" :key="box.id">
                  <td>
                    <div class="mail-cell-main">
                      <strong>{{ box.email }}</strong>
                      <span v-if="box.isPrimary" class="crm-badge crm-badge-brand">主邮箱</span>
                    </div>
                    <div class="s-muted-note">{{ box.label }}</div>
                  </td>
                  <td>
                    <span class="crm-badge" :class="box.bindStatus === 'normal' ? 'crm-badge-success' : 'crm-badge-danger'">
                      {{ box.bindStatus === 'normal' ? '收发正常' : '收发异常' }}
                    </span>
                    <div class="mail-reason-note">{{ box.statusReason }}</div>
                  </td>
                  <td>
                    <span class="proto-pill">{{ box.protocol }}</span>
                  </td>
                  <td>
                    <span class="crm-badge" :class="box.verified ? 'crm-badge-teal' : 'crm-badge-warning'">
                      {{ box.verified ? '已验证' : '未验证' }}
                    </span>
                    <div class="mail-verify-sub">
                      {{ box.verified ? '账密与服务器无误已正常登录' : '登录鉴权失败或待验证' }}
                    </div>
                  </td>
                  <td>
                    <button
                      type="button"
                      role="switch"
                      :aria-checked="box.enabled"
                      class="ios-switch"
                      :class="{ on: box.enabled }"
                      @click="toggleMailboxEnabled(box.id)"
                    >
                      <span class="ios-knob"></span>
                    </button>
                  </td>
                  <td class="tabular-nums">{{ box.lastCheckedAt || box.lastSyncAt }}</td>
                  <td>
                    <button
                      type="button"
                      class="crm-btn crm-btn-outline crm-btn-sm"
                      @click="recheckMailboxStatus(box.id)"
                    >
                      <RefreshCw :size="12" />
                      重新检测
                    </button>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
          <CrmEmptyState v-else title="尚未绑定邮箱" />
        </section>
      </div>
    </div>

    <AccountEditor
      v-if="showBasicEditModal && currentAccount"
      :account="currentAccount"
      @close="showBasicEditModal = false"
      @request-change-email="showBasicEditModal = false; openPrimaryEmailModal()"
      @request-change-phone="showBasicEditModal = false; openChangeContactPhoneModal()"
    />
    <!-- ==================== 弹窗 2：更换主登录邮箱（自定义下拉：默认提示“选择已绑定邮箱”+纯邮箱列表+底部“去绑定邮箱”入口） ==================== -->
    <div v-if="showPrimaryEmailModal && currentAccount && currentProfile" class="p-modal-mask" @click.self="showPrimaryEmailModal = false">
      <div class="p-modal-card crm-card" role="dialog" aria-modal="true" aria-label="更换主登录邮箱">
        <div class="p-modal-head">
          <h4>更换登录账号邮箱</h4>
          <button type="button" class="icon-close-btn" @click="showPrimaryEmailModal = false">
            <X :size="15" />
          </button>
        </div>
        <div class="p-modal-body">
          <label class="field-item">
            <span>当前登录账号</span>
            <input :value="currentAccount.email" disabled class="crm-input is-readonly" />
          </label>
          <div class="field-item">
            <span>更换为已绑定邮箱 *</span>
            <div class="email-picker">
              <button
                type="button"
                class="crm-input email-picker-trigger"
                @click="emailDropdownOpen = !emailDropdownOpen"
              >
                <span v-if="nextPrimaryEmail">{{ nextPrimaryEmail }}</span>
                <span v-else class="ep-placeholder">选择已绑定邮箱</span>
                <span class="ep-caret">▾</span>
              </button>
              <div v-if="emailDropdownOpen" class="email-picker-menu">
                <button
                  v-for="box in boundCandidateEmails"
                  :key="box.id"
                  type="button"
                  class="ep-opt"
                  :class="{ selected: nextPrimaryEmail === box.email }"
                  @click="pickBoundEmailForLogin(box.email)"
                >
                  {{ box.email }}
                </button>
                <div v-if="!boundCandidateEmails.length" class="ep-empty">暂无其他已绑定邮箱</div>
                <button
                  type="button"
                  class="ep-go-bind"
                  @click="jumpToEmailBindingTab"
                >
                  <Plus :size="13" />
                  去绑定邮箱
                </button>
              </div>
            </div>
          </div>
          <label class="field-item">
            <span>安全验证手机验证码（{{ maskPhoneDisplay(currentProfile.securityPhone) }}） *</span>
            <div class="inline-send-row">
              <input
                v-model="primaryInputCode"
                maxlength="6"
                inputmode="numeric"
                class="crm-input tabular-nums"
                placeholder="输入 6 位短信验证码"
              />
              <button
                type="button"
                class="crm-btn crm-btn-soft"
                :disabled="!nextPrimaryEmail"
                @click="sendPrimaryVerifyCode"
              >
                获取验证码
              </button>
            </div>
          </label>
          <p v-if="primaryVerifyTicket" class="sim-code-tip tabular-nums">
            测试环境发往安全手机 {{ maskPhoneDisplay(currentProfile.securityPhone) }} 的验证码：<strong>{{ primaryVerifyTicket.code }}</strong>
          </p>
        </div>
        <div class="p-modal-foot">
          <button type="button" class="crm-btn crm-btn-outline" @click="showPrimaryEmailModal = false">取消</button>
          <button
            type="button"
            class="crm-btn crm-btn-primary"
            :disabled="!nextPrimaryEmail"
            @click="confirmChangePrimaryEmail"
          >
            确认更换邮箱
          </button>
        </div>
      </div>
    </div>

    <!-- ==================== 弹窗 2B：更换手机号（两步向导：第1步验安全验证手机 -> 下一步 -> 第2步新手机号+新手机号验证码） ==================== -->
    <div v-if="showChangeContactPhoneModal && currentAccount && currentProfile" class="p-modal-mask" @click.self="showChangeContactPhoneModal = false">
      <div class="p-modal-card crm-card" role="dialog" aria-modal="true" aria-label="更换手机号">
        <div class="p-modal-head">
          <h4>更换手机号（第 {{ contactPhoneStep }}/2 步）</h4>
          <button type="button" class="icon-close-btn" @click="showChangeContactPhoneModal = false">
            <X :size="15" />
          </button>
        </div>
        <div class="p-modal-body">
          <div class="step-pills">
            <span :class="{ active: contactPhoneStep === 1, done: contactPhoneStep > 1 }">1. 安全手机验证</span>
            <span class="sp-sep">→</span>
            <span :class="{ active: contactPhoneStep === 2 }">2. 绑定新手机号</span>
          </div>

          <template v-if="contactPhoneStep === 1">
            <label class="field-item">
              <span>当前安全验证手机号</span>
              <input :value="maskPhoneDisplay(currentProfile.securityPhone)" disabled class="crm-input is-readonly tabular-nums" />
            </label>
            <label class="field-item">
              <span>安全验证手机验证码 *</span>
              <div class="inline-send-row">
                <input
                  v-model="oldPhoneSmsInput"
                  maxlength="6"
                  inputmode="numeric"
                  class="crm-input tabular-nums"
                  placeholder="输入 6 位安全手机验证码"
                />
                <button type="button" class="crm-btn crm-btn-soft" @click="sendOldPhoneSmsCode">
                  获取验证码
                </button>
              </div>
            </label>
            <p v-if="oldPhoneSmsTicket" class="sim-code-tip tabular-nums">
              测试环境发往安全手机 {{ maskPhoneDisplay(currentProfile.securityPhone) }} 的验证码：<strong>{{ oldPhoneSmsTicket.code }}</strong>
            </p>
          </template>

          <template v-else>
            <label class="field-item">
              <span>新手机号码 *</span>
              <input
                v-model="nextContactPhone"
                type="tel"
                class="crm-input tabular-nums"
                placeholder="输入新的手机号码"
              />
            </label>
            <label class="field-item">
              <span>新手机号验证码 *</span>
              <div class="inline-send-row">
                <input
                  v-model="newPhoneSmsInput"
                  maxlength="6"
                  inputmode="numeric"
                  class="crm-input tabular-nums"
                  placeholder="输入新手机号 6 位验证码"
                />
                <button type="button" class="crm-btn crm-btn-soft" @click="sendNewPhoneSmsCode">
                  获取验证码
                </button>
              </div>
            </label>
            <p v-if="newPhoneSmsTicket" class="sim-code-tip tabular-nums">
              测试环境发往新手机号 {{ maskPhoneDisplay(newPhoneSmsTicket.targetPhone) }} 的验证码：<strong>{{ newPhoneSmsTicket.code }}</strong>
            </p>
          </template>
        </div>
        <div class="p-modal-foot">
          <button type="button" class="crm-btn crm-btn-outline" @click="showChangeContactPhoneModal = false">取消</button>
          <button v-if="contactPhoneStep === 1" type="button" class="crm-btn crm-btn-primary" @click="goNextContactPhoneStep">下一步</button>
          <button v-else type="button" class="crm-btn crm-btn-primary" @click="confirmChangeContactPhone">完成</button>
        </div>
      </div>
    </div>

    <!-- ==================== 弹窗 3：更换 / 绑定安全手机号（两步向导：第1步脱敏验原安全手机 -> 下一步 -> 第2步填新安全手机+验证码） ==================== -->
    <div v-if="showSecurityPhoneModal && currentProfile" class="p-modal-mask" @click.self="showSecurityPhoneModal = false">
      <div class="p-modal-card crm-card" role="dialog" aria-modal="true" aria-label="更换安全手机号">
        <div class="p-modal-head">
          <h4>{{ currentProfile.securityPhoneVerified ? `更换安全手机号（第 ${secPhoneStep}/2 步）` : '绑定安全手机号' }}</h4>
          <button type="button" class="icon-close-btn" @click="showSecurityPhoneModal = false">
            <X :size="15" />
          </button>
        </div>
        <div class="p-modal-body">
          <div v-if="currentProfile.securityPhoneVerified" class="step-pills">
            <span :class="{ active: secPhoneStep === 1, done: secPhoneStep > 1 }">1. 验证当前安全手机</span>
            <span class="sp-sep">→</span>
            <span :class="{ active: secPhoneStep === 2 }">2. 绑定新安全手机</span>
          </div>

          <template v-if="secPhoneStep === 1 && currentProfile.securityPhoneVerified">
            <label class="field-item">
              <span>当前安全手机号</span>
              <input :value="maskPhoneDisplay(currentProfile.securityPhone)" disabled class="crm-input is-readonly tabular-nums" />
            </label>
            <label class="field-item">
              <span>安全验证手机验证码 *</span>
              <div class="inline-send-row">
                <input
                  v-model="oldSecSmsInput"
                  maxlength="6"
                  inputmode="numeric"
                  class="crm-input tabular-nums"
                  placeholder="输入 6 位安全手机验证码"
                />
                <button type="button" class="crm-btn crm-btn-soft" @click="sendOldSecPhoneCode">
                  获取验证码
                </button>
              </div>
            </label>
            <p v-if="oldSecSmsTicket" class="sim-code-tip tabular-nums">
              测试环境发往当前安全手机 {{ maskPhoneDisplay(currentProfile.securityPhone) }} 的验证码：<strong>{{ oldSecSmsTicket.code }}</strong>
            </p>
          </template>

          <template v-else>
            <label class="field-item">
              <span>新安全手机号 *</span>
              <input
                v-model="nextSecPhone"
                type="tel"
                class="crm-input tabular-nums"
                placeholder="输入新的安全手机号"
              />
            </label>
            <label class="field-item">
              <span>新手机号验证码 *</span>
              <div class="inline-send-row">
                <input
                  v-model="newSecSmsInput"
                  maxlength="6"
                  inputmode="numeric"
                  class="crm-input tabular-nums"
                  placeholder="输入新手机号 6 位验证码"
                />
                <button type="button" class="crm-btn crm-btn-soft" @click="sendNewSecPhoneCode">
                  获取验证码
                </button>
              </div>
            </label>
            <p v-if="newSecSmsTicket" class="sim-code-tip tabular-nums">
              测试环境发往新安全手机 {{ maskPhoneDisplay(newSecSmsTicket.phone) }} 的验证码：<strong>{{ newSecSmsTicket.code }}</strong>
            </p>
          </template>
        </div>
        <div class="p-modal-foot">
          <button type="button" class="crm-btn crm-btn-outline" @click="showSecurityPhoneModal = false">取消</button>
          <button v-if="secPhoneStep === 1 && currentProfile.securityPhoneVerified" type="button" class="crm-btn crm-btn-primary" @click="goNextSecurityPhoneStep">下一步</button>
          <button v-else type="button" class="crm-btn crm-btn-primary" @click="confirmSaveSecurityPhone">完成</button>
        </div>
      </div>
    </div>

    <!-- ==================== 弹窗 4：修改登录密码（安全手机号脱敏 + 验证码 + 新密码 + 确认密码） ==================== -->
    <div v-if="showPwdModal && currentProfile" class="p-modal-mask" @click.self="showPwdModal = false">
      <div class="p-modal-card crm-card" role="dialog" aria-modal="true" aria-label="修改登录密码">
        <div class="p-modal-head">
          <h4>修改登录密码</h4>
          <button type="button" class="icon-close-btn" @click="showPwdModal = false">
            <X :size="15" />
          </button>
        </div>
        <div class="p-modal-body">
          <label class="field-item">
            <span>当前安全手机号</span>
            <input :value="maskPhoneDisplay(currentProfile.securityPhone)" disabled class="crm-input is-readonly tabular-nums" />
          </label>
          <label class="field-item">
            <span>安全验证手机验证码 *</span>
            <div class="inline-send-row">
              <input
                v-model="pwdSmsInput"
                maxlength="6"
                inputmode="numeric"
                class="crm-input tabular-nums"
                placeholder="输入 6 位安全手机验证码"
              />
              <button type="button" class="crm-btn crm-btn-soft" @click="sendPwdSmsCode">
                获取验证码
              </button>
            </div>
          </label>
          <p v-if="pwdSmsTicket" class="sim-code-tip tabular-nums">
            测试环境发往安全手机 {{ maskPhoneDisplay(currentProfile.securityPhone) }} 的验证码：<strong>{{ pwdSmsTicket.code }}</strong>
          </p>
          <label class="field-item">
            <div class="field-label-between">
              <span>新密码（至少 6 位） *</span>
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
            <span>确认密码 *</span>
            <input
              v-model="pwdForm.confirmPassword"
              type="password"
              autocomplete="new-password"
              class="crm-input"
              placeholder="再次输入新密码"
            />
          </label>
        </div>
        <div class="p-modal-foot">
          <button type="button" class="crm-btn crm-btn-outline" @click="showPwdModal = false">取消</button>
          <button type="button" class="crm-btn crm-btn-primary" @click="handleChangePassword">完成</button>
        </div>
      </div>
    </div>

    <!-- ==================== 弹窗 7：谷歌身份验证器 (Google Authenticator · RFC 6238 免费标准) ==================== -->
    <div v-if="showTotpBindModal && currentProfile" class="p-modal-mask" @click.self="showTotpBindModal = false">
      <div class="p-modal-card crm-card p-modal-wide" role="dialog" aria-modal="true" aria-label="绑定谷歌身份验证器">
        <div class="p-modal-head">
          <h4>绑定谷歌身份验证器 (Google Authenticator)</h4>
          <button type="button" class="icon-close-btn" @click="showTotpBindModal = false">
            <X :size="15" />
          </button>
        </div>
        <div class="p-modal-body">
          <div class="ga-free-badge">
            <ShieldCheck :size="15" />
            <span>基于 RFC 6238 开放 TOTP 标准，支持 <strong>Google Authenticator 免费商用接入</strong>（无需任何 API 费用或授权费）。</span>
          </div>
          <div class="totp-bind-card">
            <div class="totp-qr-mock" aria-hidden="true">
              <QrCode :size="58" />
              <span>Google Auth</span>
            </div>
            <div class="totp-setup-main">
              <p>打开手机 <strong>Google Authenticator</strong> App，点击右下角「+」选择「扫描二维码」或「输入设置密钥」：</p>
              <div class="totp-secret-bar tabular-nums">
                <code>{{ currentProfile.totpSecret }}</code>
                <button type="button" class="crm-btn crm-btn-soft crm-btn-sm" @click="copyTotpSecret">
                  <Copy :size="12" />
                  复制密钥
                </button>
                <button type="button" class="crm-btn crm-btn-outline crm-btn-sm" @click="regenerateTotpSecret">
                  更换密钥
                </button>
              </div>
              <div class="ga-links-row">
                <a :href="googleAuthOtpUri" class="crm-btn crm-btn-outline crm-btn-sm" style="text-decoration: none">
                  <ExternalLink :size="12" />
                  唤起本机谷歌验证器 (otpauth://)
                </a>
              </div>
              <p class="totp-sim-code tabular-nums">
                测试环境当前 30s 动态码：<strong>{{ currentSimulatedTotp }}</strong>
              </p>
            </div>
          </div>
          <label class="field-item">
            <span>输入 Google Authenticator 显示的 6 位动态验证码 *</span>
            <input
              v-model="totpVerifyInput"
              maxlength="6"
              inputmode="numeric"
              class="crm-input tabular-nums"
              placeholder="输入 6 位动态验证码"
            />
          </label>
        </div>
        <div class="p-modal-foot">
          <button type="button" class="crm-btn crm-btn-outline" @click="showTotpBindModal = false">取消</button>
          <button type="button" class="crm-btn crm-btn-primary" @click="confirmBindTotpAuthenticator">验证并绑定谷歌验证器</button>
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
.desktop-perm-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  flex-wrap: wrap;
  padding: 13px 16px;
  border-radius: 10px;
  background: #F5F2EC;
  border: 1px solid #E5E0D8;
}
.dpb-left { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; font-size: 13.5px; color: #1C1917; }
.dpb-right { display: flex; align-items: center; gap: 10px; }
.sess-loc { display: inline-flex; align-items: center; gap: 3px; color: #57534E; font-weight: 500; }
.mail-cell-main { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; }
.mail-reason-note { margin-top: 4px; font-size: 11.5px; color: #78716C; max-width: 260px; line-height: 1.45; }
.mail-verify-sub { margin-top: 4px; font-size: 11px; color: #78716C; }
.notify-group-title { font-size: 13px; font-weight: 700; color: #1C1917; margin-top: 6px; padding-left: 8px; border-left: 3px solid var(--crm-brand); }
.proto-pill { font-size: 11.5px; padding: 2px 8px; border-radius: 5px; background: #F5F2EC; border: 1px solid #E5E0D8; color: #57534E; white-space: nowrap; }
.email-picker { position: relative; }
.email-picker-trigger { width: 100%; display: flex; align-items: center; justify-content: space-between; cursor: pointer; text-align: left; background: #FFFFFF; }
.ep-placeholder { color: #A8A29E; }
.ep-caret { color: #78716C; }
.email-picker-menu {
  position: absolute; left: 0; right: 0; top: calc(100% + 4px); z-index: 30;
  background: #FFFFFF; border: 1px solid #E5E0D8; border-radius: 9px;
  box-shadow: 0 10px 26px rgba(41, 37, 36, 0.14); padding: 6px;
  display: flex; flex-direction: column; gap: 2px;
}
.ep-opt {
  border: 0; background: transparent; width: 100%; text-align: left;
  padding: 8px 10px; border-radius: 6px; font-size: 13px; color: #1C1917; cursor: pointer;
}
.ep-opt:hover { background: #F5F2EC; }
.ep-opt.selected { background: #FFF5EC; color: #C25311; font-weight: 600; }
.ep-empty { padding: 8px 10px; font-size: 12px; color: #78716C; }
.ep-go-bind {
  margin-top: 4px; padding: 8px 10px; border: 0; border-top: 1px solid #EFECE6;
  background: transparent; color: #D95C12; font-size: 12.5px; font-weight: 600;
  display: flex; align-items: center; justify-content: center; gap: 5px; cursor: pointer;
}
.ep-go-bind:hover { background: #FFF5EC; border-radius: 6px; }
.step-pills { display: flex; align-items: center; gap: 8px; font-size: 12px; color: #78716C; padding: 6px 10px; border-radius: 8px; background: #FAF9F6; border: 1px solid #EAE6DF; }
.step-pills span.active { color: #D95C12; font-weight: 700; }
.step-pills span.done { color: var(--crm-teal); font-weight: 600; }
.sp-sep { color: #CBD5E1; }
.ga-free-badge {
  display: flex; align-items: center; gap: 8px; padding: 9px 12px; border-radius: 8px;
  background: var(--crm-teal-soft); border: 1px solid var(--crm-teal-border);
  color: var(--crm-teal); font-size: 12px; line-height: 1.5;
}
.ga-links-row { display: flex; gap: 8px; flex-wrap: wrap; }
</style>
