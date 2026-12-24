<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue'
import {
  AlertTriangle,
  Camera,
  CheckCircle2,
  Copy,
  ExternalLink,
  Globe,
  Info,
  KeyRound,
  Laptop,
  Link2,
  Lock,
  LogOut,
  Mail,
  MessageSquare,
  Phone,
  Plus,
  QrCode,
  RotateCcw,
  Save,
  ShieldCheck,
  Smartphone,
  Trash2,
  User,
  X,
} from 'lucide-vue-next'
import { CrmEmptyState } from '../../../shared/ui'
import { formatNowTimestamp, notifyToast, useCrmStore } from '../../../shared/crmSharedStore'
import type { AdminAccountItem, AvatarThemeKey } from '../adminTypes'
import {
  VERIFY_CODE_TTL_MS,
  computeSimulatedTotpCode,
  crmAuthSession,
  ensurePersonalProfile,
  getAccountAvatarDisplay,
  useAdminState,
} from '../useAdminState'

const props = defineProps<{
  inModal?: boolean
}>()

const emit = defineEmits<{
  (e: 'close'): void
  (e: 'switch-to-login'): void
}>()

const store = useCrmStore()
const { adminState, appendAuditLog } = useAdminState()

type SettingsSectionKey = 'profile_contact' | 'email_binding' | 'social_links' | 'security_sessions'
const activeSection = ref<SettingsSectionKey>('profile_contact')

// 严格锁定操作身份：已登录状态下始终操作已登录本人，绝不随顶栏测试视角漂移，也绝不回退到 accounts[0]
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

const currentProfile = computed(() =>
  currentAccount.value ? ensurePersonalProfile(currentAccount.value.id) : null
)

const avatarThemes: { key: AvatarThemeKey; label: string; bg: string; fg: string; border: string }[] = [
  { key: 'brand', label: '暖阳橙', bg: '#FFF5EC', fg: '#B94A0C', border: '#F2D6BE' },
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

// ==================== 1. 头像上传与配色设置 ====================
const fileInputRef = ref<HTMLInputElement | null>(null)
const customAvatarText = ref('')

const contactForm = reactive({
  englishName: '',
  jobTitleEn: '',
  phone: '',
  officePhone: '',
  backupContact: '',
  officeLocation: '',
  bioNote: '',
})

const socialForm = reactive({
  whatsapp: '',
  linkedin: '',
  wechat: '',
  telegram: '',
  skype: '',
})

function syncFormsFromCurrentAccount() {
  const acc = currentAccount.value
  const prof = currentProfile.value
  if (!acc || !prof) return
  customAvatarText.value = prof.avatarText || acc.name.slice(0, 1)

  contactForm.englishName = prof.englishName
  contactForm.jobTitleEn = prof.jobTitleEn
  contactForm.phone = acc.phone === '-' ? '' : acc.phone
  contactForm.officePhone = prof.officePhone
  contactForm.backupContact = prof.backupContact
  contactForm.officeLocation = prof.officeLocation
  contactForm.bioNote = prof.bioNote

  socialForm.whatsapp = prof.socialLinks.whatsapp
  socialForm.linkedin = prof.socialLinks.linkedin
  socialForm.wechat = prof.socialLinks.wechat
  socialForm.telegram = prof.socialLinks.telegram
  socialForm.skype = prof.socialLinks.skype
}

watch(
  () => currentAccount.value?.id,
  () => {
    syncFormsFromCurrentAccount()
  },
  { immediate: true }
)

function writePersonalAuditLog(summary: string, riskLevel: 'normal' | 'sensitive' = 'normal', before?: string, after?: string) {
  const acc = currentAccount.value
  if (!acc) return
  adminState.auditLogs.unshift({
    id: `log-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    occurredAt: formatNowTimestamp(),
    actorName: acc.name,
    actorRole: acc.roleLabel,
    moduleCode: '07 平台管理',
    actionCategory: '部门与账号管理',
    riskLevel,
    targetLabel: `${acc.name} (${acc.staffCode})`,
    summary,
    beforeSnapshot: before,
    afterSnapshot: after,
    ipAddress: '192.168.10.18',
  })
}

function triggerAvatarUpload() {
  fileInputRef.value?.click()
}

function handleAvatarFileChange(ev: Event) {
  const acc = currentAccount.value
  const prof = currentProfile.value
  const input = ev.target as HTMLInputElement
  const file = input.files?.[0]
  if (!file || !acc || !prof) return
  if (!file.type.startsWith('image/')) {
    notifyToast('请选择 PNG / JPG / WebP 格式的图片文件', 'warning')
    input.value = ''
    return
  }
  if (file.size > 5 * 1024 * 1024) {
    notifyToast('头像原图请控制在 5MB 以内', 'warning')
    input.value = ''
    return
  }

  const reader = new FileReader()
  reader.onload = () => {
    const rawUrl = typeof reader.result === 'string' ? reader.result : ''
    if (!rawUrl) return
    const img = new Image()
    img.onload = () => {
      const size = 160
      const canvas = document.createElement('canvas')
      canvas.width = size
      canvas.height = size
      const ctx = canvas.getContext('2d')
      if (!ctx) {
        prof.avatarDataUrl = rawUrl
      } else {
        const minSide = Math.min(img.width, img.height)
        const sx = (img.width - minSide) / 2
        const sy = (img.height - minSide) / 2
        ctx.drawImage(img, sx, sy, minSide, minSide, 0, 0, size, size)
        prof.avatarDataUrl = canvas.toDataURL('image/jpeg', 0.86)
      }
      prof.updatedAt = formatNowTimestamp()
      writePersonalAuditLog('更新个人自定义图片头像')
      notifyToast('个人头像已上传并实时保存！')
    }
    img.src = rawUrl
  }
  reader.readAsDataURL(file)
  input.value = ''
}

function selectAvatarTheme(theme: AvatarThemeKey) {
  const prof = currentProfile.value
  if (!prof) return
  if (
    prof.avatarDataUrl &&
    !window.confirm('当前已设置自定义图片头像，切换配色将替换为文字头像，确认切换吗？')
  ) {
    return
  }
  prof.avatarTheme = theme
  prof.avatarDataUrl = ''
  prof.updatedAt = formatNowTimestamp()
}

function saveAvatarText() {
  const acc = currentAccount.value
  const prof = currentProfile.value
  if (!acc || !prof) return
  if (
    prof.avatarDataUrl &&
    !window.confirm('当前已设置自定义图片头像，应用文字简称将替换为文字头像，确认应用吗？')
  ) {
    return
  }
  const txt = customAvatarText.value.trim().slice(0, 2) || acc.name.slice(0, 1)
  customAvatarText.value = txt
  prof.avatarText = txt
  prof.avatarDataUrl = ''
  prof.updatedAt = formatNowTimestamp()
  notifyToast('已更新文字头像显示')
}

function clearUploadedAvatar() {
  const prof = currentProfile.value
  if (!prof || !prof.avatarDataUrl) return
  if (!window.confirm('确认移除已上传的图片头像并恢复为文字头像吗？')) return
  prof.avatarDataUrl = ''
  prof.updatedAt = formatNowTimestamp()
  notifyToast('已恢复默认配色文字头像', 'info')
}

async function copyBusinessCard() {
  const acc = currentAccount.value
  const prof = currentProfile.value
  if (!acc || !prof) return
  const lines = [
    `${acc.name}${prof.englishName ? ' (' + prof.englishName + ')' : ''}`,
    `${acc.roleLabel}${prof.jobTitleEn ? ' | ' + prof.jobTitleEn : ''}`,
    `SUNSHINE International Recycling B2B Platform · ${acc.department}`,
    `Email: ${acc.email}`,
    `Mobile: ${acc.phone}`,
    prof.officePhone ? `Tel: ${prof.officePhone}` : '',
    prof.socialLinks.whatsapp ? `WhatsApp: ${prof.socialLinks.whatsapp}` : '',
    prof.socialLinks.linkedin ? `LinkedIn: ${prof.socialLinks.linkedin}` : '',
    prof.socialLinks.wechat ? `WeChat: ${prof.socialLinks.wechat}` : '',
  ].filter(Boolean)
  try {
    await navigator.clipboard.writeText(lines.join('\n'))
    notifyToast('对外双语业务名片已复制到剪贴板！')
  } catch {
    notifyToast('已生成对外业务名片信息', 'info')
  }
}

// ==================== 2. 联系方式保存（含手机号与电话格式校验） ====================
function isValidPhoneFormat(val: string, minDigits = 7): boolean {
  const clean = val.trim()
  if (!/^\+?[\d\s()-]{5,24}$/.test(clean)) return false
  const digits = clean.replace(/\D/g, '')
  return digits.length >= minDigits && digits.length <= 16
}

function handleSaveContactProfile() {
  const acc = currentAccount.value
  const prof = currentProfile.value
  if (!acc || !prof) return

  const phoneVal = contactForm.phone.trim()
  if (!phoneVal || !isValidPhoneFormat(phoneVal, 7)) {
    notifyToast('请输入格式正确的手机号码（7~16 位数字，可含国家区号与连字符）', 'warning')
    return
  }
  if (contactForm.officePhone.trim() && !isValidPhoneFormat(contactForm.officePhone, 5)) {
    notifyToast('办公座机 / 分机号格式不正确，请核对', 'warning')
    return
  }
  if (contactForm.backupContact.trim() && !isValidPhoneFormat(contactForm.backupContact, 7)) {
    notifyToast('备用联系电话格式不正确，请核对', 'warning')
    return
  }

  acc.phone = phoneVal
  prof.englishName = contactForm.englishName.trim()
  prof.jobTitleEn = contactForm.jobTitleEn.trim()
  prof.officePhone = contactForm.officePhone.trim()
  prof.backupContact = contactForm.backupContact.trim()
  prof.officeLocation = contactForm.officeLocation.trim()
  prof.bioNote = contactForm.bioNote.trim()
  prof.updatedAt = formatNowTimestamp()

  writePersonalAuditLog(`更新个人联系方式与对外名片资料（手机：${acc.phone}）`)
  notifyToast('个人资料与联系方式已保存，并已同步至员工账号档案！')
}

// ==================== 3. 邮箱绑定管理（目标地址强绑定 + 5分钟有效期 + 改绑验密 + 主备防重） ====================
interface EmailVerifyTicket {
  targetEmail: string
  code: string
  expiresAt: number
}

const showChangePrimaryBox = ref(false)
const primaryCurrentPwd = ref('')
const nextPrimaryEmail = ref('')
const primaryInputCode = ref('')
const primaryVerifyTicket = ref<EmailVerifyTicket | null>(null)

/** 检查邮箱是否已被全平台任意账号的主邮箱或备用邮箱（含本人备用邮箱）占用 */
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
  prof.primaryEmailVerified = true
  prof.updatedAt = formatNowTimestamp()

  writePersonalAuditLog(`核验密码与邮箱验证码后改绑主登录邮箱：${oldMail} → ${mail}`, 'sensitive', oldMail, mail)
  showChangePrimaryBox.value = false
  primaryCurrentPwd.value = ''
  nextPrimaryEmail.value = ''
  primaryInputCode.value = ''
  primaryVerifyTicket.value = null
  notifyToast(`主登录邮箱已成功改绑为 ${mail}！`)
}

const showAddSecondaryForm = ref(false)
const secEmailForm = reactive({
  email: '',
  label: '外贸业务发信邮箱',
  inputCode: '',
})
const secVerifyTicket = ref<EmailVerifyTicket | null>(null)

function sendSecondaryVerifyCode() {
  const mail = secEmailForm.email.trim().toLowerCase()
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(mail)) {
    notifyToast('请输入有效的备用邮箱地址', 'warning')
    return
  }
  const conflict = checkEmailConflictReason(mail)
  if (conflict) {
    notifyToast(conflict, 'warning')
    return
  }
  const code = String(Math.floor(100000 + Math.random() * 900000))
  secVerifyTicket.value = {
    targetEmail: mail,
    code,
    expiresAt: Date.now() + VERIFY_CODE_TTL_MS,
  }
  secEmailForm.inputCode = ''
  notifyToast(`验证码已发送至 ${mail}（5 分钟内且仅对该邮箱有效）`, 'info')
}

function confirmBindSecondaryEmail() {
  const prof = currentProfile.value
  if (!prof) return
  const mail = secEmailForm.email.trim().toLowerCase()
  const ticket = secVerifyTicket.value
  if (!ticket) {
    notifyToast('请先获取备用邮箱验证码', 'warning')
    return
  }
  if (Date.now() > ticket.expiresAt) {
    secVerifyTicket.value = null
    notifyToast('验证码已超过 5 分钟有效期，请重新获取', 'warning')
    return
  }
  if (ticket.targetEmail !== mail) {
    notifyToast('备用邮箱地址已被修改，原验证码无效，请重新获取新邮箱验证码！', 'warning')
    return
  }
  if (secEmailForm.inputCode.trim() !== ticket.code) {
    notifyToast('验证码不匹配，请重新核对', 'warning')
    return
  }
  const conflict = checkEmailConflictReason(mail)
  if (conflict) {
    notifyToast(conflict, 'warning')
    return
  }

  prof.secondaryEmails.push({
    id: `sec-${Date.now()}`,
    email: mail,
    label: secEmailForm.label.trim() || '备用业务邮箱',
    verified: true,
    boundAt: formatNowTimestamp(),
  })
  prof.updatedAt = formatNowTimestamp()
  writePersonalAuditLog(`新增验证并绑定备用邮箱：${mail}（${secEmailForm.label}）`)
  secEmailForm.email = ''
  secEmailForm.inputCode = ''
  secVerifyTicket.value = null
  showAddSecondaryForm.value = false
  notifyToast(`已成功验证并绑定邮箱 ${mail}！`)
}

function unbindSecondaryEmail(id: string, email: string) {
  const prof = currentProfile.value
  if (!prof) return
  prof.secondaryEmails = prof.secondaryEmails.filter((item) => item.id !== id)
  prof.updatedAt = formatNowTimestamp()
  writePersonalAuditLog(`解除绑定备用邮箱：${email}`)
  notifyToast(`已解绑备用邮箱 ${email}`, 'info')
}

// ==================== 4. 社媒链接保存 ====================
const whatsappQuickUrl = computed(() => {
  const raw = socialForm.whatsapp.trim()
  if (!raw) return ''
  if (/^https?:\/\//i.test(raw)) return raw
  const digits = raw.replace(/[^\d]/g, '')
  return digits.length >= 7 ? `https://wa.me/${digits}` : ''
})

function handleSaveSocialLinks() {
  const prof = currentProfile.value
  if (!prof) return
  const li = socialForm.linkedin.trim()
  if (li && !/^https?:\/\//i.test(li)) {
    notifyToast('LinkedIn 主页链接请以 https:// 开头', 'warning')
    return
  }
  prof.socialLinks = {
    whatsapp: socialForm.whatsapp.trim(),
    linkedin: li,
    wechat: socialForm.wechat.trim(),
    telegram: socialForm.telegram.trim(),
    skype: socialForm.skype.trim(),
  }
  prof.updatedAt = formatNowTimestamp()
  writePersonalAuditLog('更新个人外贸社媒与即时通讯链接（WhatsApp / LinkedIn / 微信等）')
  notifyToast('社媒与外贸即时通讯链接已保存！')
}

// ==================== 5. 账号安全、2FA 绑定与登录会话管理 ====================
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

  const now = formatNowTimestamp()
  const otherDeviceCount = prof.sessions.filter((s) => !s.isCurrent).length
  prof.passwordPlain = pwdForm.newPassword
  prof.passwordUpdatedAt = now
  prof.mustChangePassword = false
  // 改密后自动吊销并下线除当前终端外的全部其他设备会话
  prof.sessions = prof.sessions.filter((s) => s.isCurrent)
  prof.updatedAt = now

  pwdForm.oldPassword = ''
  pwdForm.newPassword = ''
  pwdForm.confirmPassword = ''

  writePersonalAuditLog(
    `自主修改登录密码并自动下线其他 ${otherDeviceCount} 台登录设备`,
    'sensitive'
  )
  notifyToast('密码修改成功，已自动强制下线其他全部登录设备！')
}

// TOTP 手机身份验证器扫码 / 密钥绑定流程
const showTotpBindBox = ref(false)
const totpVerifyInput = ref('')

const currentSimulatedTotp = computed(() =>
  currentProfile.value ? computeSimulatedTotpCode(currentProfile.value.totpSecret) : '000000'
)

function onTwoFactorChannelChange() {
  const prof = currentProfile.value
  if (!prof) return
  if (prof.twoFactorChannel === 'authenticator' && !prof.totpBound) {
    showTotpBindBox.value = true
    if (prof.twoFactorEnabled) {
      // 尚未完成验证器绑定前，暂退回未开启或要求先绑定再激活验证器通道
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
  showTotpBindBox.value = false
  totpVerifyInput.value = ''
  writePersonalAuditLog('完成 TOTP 手机身份验证器密钥绑定并开启登录双因素验证', 'sensitive')
  notifyToast('手机身份验证器绑定成功，已自动开启登录双因素保护！')
}

function handleToggleTwoFactor() {
  const prof = currentProfile.value
  if (!prof) return
  if (!prof.twoFactorEnabled && prof.twoFactorChannel === 'authenticator' && !prof.totpBound) {
    showTotpBindBox.value = true
    notifyToast('请先输入 6 位动态码完成 TOTP 手机身份验证器绑定', 'warning')
    return
  }
  prof.twoFactorEnabled = !prof.twoFactorEnabled
  prof.updatedAt = formatNowTimestamp()
  writePersonalAuditLog(
    `${prof.twoFactorEnabled ? '开启' : '关闭'}个人登录双因素安全验证（通道：${
      prof.twoFactorChannel === 'authenticator' ? 'TOTP验证器' : '企业邮箱'
    }）`,
    'sensitive'
  )
  notifyToast(
    prof.twoFactorEnabled
      ? '已开启登录二次验证保护，下次登录将要求核验 6 位动态码！'
      : '已关闭登录二次验证',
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
</script>

<template>
  <div class="personal-settings-wrap">
    <!-- 顶部弹窗头（仅当作为全局弹窗唤起时展示） -->
    <div v-if="props.inModal" class="modal-top-strip">
      <div>
        <h3>个人账号信息与安全设置</h3>
        <p>维护个人头像、主备绑定邮箱、对外联系方式、外贸社媒名片及登录安全会话</p>
      </div>
      <button type="button" class="crm-btn crm-btn-outline crm-btn-sm" @click="emit('close')">
        <X :size="14" />
        关闭
      </button>
    </div>

    <!-- 异常防护：若账号不存在或已被停用，绝不回退修改管理员账号 -->
    <div v-if="!isAccountUsable || !currentAccount || !currentProfile" class="crm-card panel-card">
      <CrmEmptyState
        title="当前账号不存在或已被停用冻结"
        description="为保护账号安全，系统不会回退至其他账号资料。请前往平台登录页使用有效的在职账号重新登录。"
      />
      <div style="display: flex; justify-content: center">
        <button
          type="button"
          class="crm-btn crm-btn-primary"
          @click="emit('switch-to-login')"
        >
          <KeyRound :size="14" />
          前往平台登录页
        </button>
      </div>
    </div>

    <template v-else>
      <!-- 身份隔离提醒：当已登录身份与顶栏沙盒切换视角不一致时明确告知 -->
      <div v-if="isSandboxPerspectiveDesynced" class="identity-lock-banner">
        <Info :size="16" />
        <span>
          身份隔离保护生效中：当前已登录身份为 <strong>{{ currentAccount.name }}（{{ currentAccount.staffCode }}）</strong>。即使顶栏切换了测试视角，个人隐私、邮箱与密码设置也仅操作已登录本人，防止越权修改他人账号。
        </span>
      </div>

      <!-- 顶部：个人名片与头像定制卡片 -->
      <section class="crm-card profile-hero-card">
        <div class="hero-main">
          <!-- 头像区 -->
          <div class="avatar-editor-block">
            <div class="avatar-preview-ring" :style="currentAvatarStyle">
              <img
                v-if="currentProfile.avatarDataUrl"
                :src="currentProfile.avatarDataUrl"
                :alt="currentAccount.name"
                class="avatar-img"
              />
              <span v-else class="avatar-monogram">
                {{ getAccountAvatarDisplay(currentAccount.id).avatarText }}
              </span>
              <button
                type="button"
                class="avatar-cam-btn"
                title="上传自定义图片头像"
                @click="triggerAvatarUpload"
              >
                <Camera :size="13" />
              </button>
            </div>
            <input
              ref="fileInputRef"
              type="file"
              accept="image/png,image/jpeg,image/webp,image/gif"
              class="sr-hidden-file"
              @change="handleAvatarFileChange"
            />
          </div>

          <!-- 个人核心身份与头像配色工具条 -->
          <div class="hero-info">
            <div class="hero-title-row">
              <h3>{{ currentAccount.name }}</h3>
              <span v-if="currentProfile.englishName" class="en-name">
                {{ currentProfile.englishName }}
              </span>
              <span class="code-pill tabular-nums">{{ currentAccount.staffCode }}</span>
              <span class="crm-badge crm-badge-brand">{{ currentAccount.department }}</span>
              <span class="crm-badge crm-badge-info">{{ currentAccount.roleLabel }}</span>
            </div>

            <p class="hero-sub">
              主登录邮箱：<strong>{{ currentAccount.email }}</strong> · 手机：<span class="tabular-nums">{{ currentAccount.phone }}</span>
              <span v-if="currentProfile.officePhone" class="tabular-nums"> · 座机：{{ currentProfile.officePhone }}</span>
            </p>

            <!-- 头像快捷编辑条 -->
            <div class="avatar-controls-row">
              <button
                type="button"
                class="crm-btn crm-btn-outline crm-btn-sm"
                @click="triggerAvatarUpload"
              >
                <Camera :size="13" />
                上传图片头像
              </button>

              <button
                v-if="currentProfile.avatarDataUrl"
                type="button"
                class="crm-btn crm-btn-outline crm-btn-sm"
                @click="clearUploadedAvatar"
              >
                <RotateCcw :size="13" />
                恢复文字头像
              </button>

              <div class="theme-dots" aria-label="预设头像配色">
                <button
                  v-for="th in avatarThemes"
                  :key="th.key"
                  type="button"
                  class="theme-dot-btn"
                  :class="{
                    active: !currentProfile.avatarDataUrl && currentProfile.avatarTheme === th.key,
                  }"
                  :style="{ backgroundColor: th.bg, borderColor: th.fg, color: th.fg }"
                  :title="`切换${th.label}头像配色`"
                  @click="selectAvatarTheme(th.key)"
                >
                  {{ th.label.slice(0, 1) }}
                </button>
              </div>

              <div class="monogram-edit">
                <input
                  v-model="customAvatarText"
                  maxlength="2"
                  class="crm-input mono-mini-input"
                  placeholder="简称"
                  aria-label="文字头像简称"
                />
                <button
                  type="button"
                  class="crm-btn crm-btn-soft crm-btn-sm"
                  @click="saveAvatarText"
                >
                  应用简称
                </button>
              </div>
            </div>
          </div>
        </div>

        <div class="hero-cta">
          <button type="button" class="crm-btn crm-btn-outline crm-btn-sm" @click="copyBusinessCard">
            <Copy :size="14" />
            复制对外名片
          </button>
          <button
            v-if="!props.inModal"
            type="button"
            class="crm-btn crm-btn-soft crm-btn-sm"
            @click="emit('switch-to-login')"
          >
            <KeyRound :size="14" />
            前往登录页验证
          </button>
        </div>
      </section>

      <!-- 临时密码改密提醒条 -->
      <div v-if="currentProfile.mustChangePassword" class="must-change-banner">
        <AlertTriangle :size="16" />
        <span>管理员近期重置了您的临时密码（下次登录将强制要求改密），建议现在直接设置新的个人专属密码。</span>
        <button
          type="button"
          class="crm-btn crm-btn-outline crm-btn-sm"
          @click="activeSection = 'security_sessions'"
        >
          立即去修改
        </button>
      </div>

      <!-- 4 大个人设置子分区导航 -->
      <nav class="settings-sub-tabs crm-card" aria-label="个人账号设置分区">
        <button
          type="button"
          class="stab-btn"
          :class="{ active: activeSection === 'profile_contact' }"
          @click="activeSection = 'profile_contact'"
        >
          <Phone :size="15" />
          <span>联系方式与名片</span>
        </button>
        <button
          type="button"
          class="stab-btn"
          :class="{ active: activeSection === 'email_binding' }"
          @click="activeSection = 'email_binding'"
        >
          <Mail :size="15" />
          <span>邮箱绑定 ({{ 1 + currentProfile.secondaryEmails.length }})</span>
        </button>
        <button
          type="button"
          class="stab-btn"
          :class="{ active: activeSection === 'social_links' }"
          @click="activeSection = 'social_links'"
        >
          <Globe :size="15" />
          <span>社媒与外贸通讯链接</span>
        </button>
        <button
          type="button"
          class="stab-btn"
          :class="{ active: activeSection === 'security_sessions' }"
          @click="activeSection = 'security_sessions'"
        >
          <ShieldCheck :size="15" />
          <span>账号安全与登录会话</span>
        </button>
      </nav>

      <!-- ==================== 分区 1：联系方式与对外名片 ==================== -->
      <section v-if="activeSection === 'profile_contact'" class="crm-card panel-card">
        <div class="panel-head">
          <div>
            <h4>
              <User :size="16" />
              个人资料与联系方式
            </h4>
            <p>手机号经过格式校验后实时同步至员工账号目录；对外英文名与头衔用于生成海外客户沟通名片。</p>
          </div>
          <button type="button" class="crm-btn crm-btn-primary" @click="handleSaveContactProfile">
            <Save :size="14" />
            保存联系方式
          </button>
        </div>

        <div class="form-grid-2">
          <label class="field-item">
            <span>员工姓名 / 工号（系统归属锁定）</span>
            <input
              :value="`${currentAccount.name}（${currentAccount.staffCode} · ${currentAccount.department}）`"
              disabled
              class="crm-input is-readonly"
            />
          </label>
          <label class="field-item">
            <span>岗位角色</span>
            <input :value="currentAccount.roleLabel" disabled class="crm-input is-readonly" />
          </label>
          <label class="field-item">
            <span>对外英文名 (English Name)</span>
            <input
              v-model="contactForm.englishName"
              class="crm-input"
              placeholder="如：Allan Liu / Qianqian Chen"
            />
          </label>
          <label class="field-item">
            <span>对外英文头衔 (Title)</span>
            <input
              v-model="contactForm.jobTitleEn"
              class="crm-input"
              placeholder="如：Global Trade Specialist"
            />
          </label>
          <label class="field-item">
            <span>手机号码 *</span>
            <input
              v-model="contactForm.phone"
              class="crm-input tabular-nums"
              placeholder="如：138-0013-8001 或 +86 13800138001"
            />
          </label>
          <label class="field-item">
            <span>办公座机 / 分机号</span>
            <input
              v-model="contactForm.officePhone"
              class="crm-input tabular-nums"
              placeholder="如：0574-8790-8001"
            />
          </label>
          <label class="field-item">
            <span>备用联系电话 / 海外漫游号</span>
            <input
              v-model="contactForm.backupContact"
              class="crm-input tabular-nums"
              placeholder="选填，出差或展会期间备用号码"
            />
          </label>
          <label class="field-item">
            <span>常驻办公地点</span>
            <input
              v-model="contactForm.officeLocation"
              class="crm-input"
              placeholder="如：浙江宁波 · 正阳信息总部大厦"
            />
          </label>
          <label class="field-item full-span">
            <span>对外业务简介 / 主营负责再生品类说明</span>
            <textarea
              v-model="contactForm.bioNote"
              rows="3"
              class="crm-textarea"
              placeholder="如：负责欧美无涂层亮铜、废铝及再生塑料大客户对接与会员服务..."
            />
          </label>
        </div>
      </section>

      <!-- ==================== 分区 2：邮箱绑定管理 ==================== -->
      <section v-else-if="activeSection === 'email_binding'" class="crm-card panel-card">
        <div class="panel-head">
          <div>
            <h4>
              <Mail :size="16" />
              企业主邮箱与外贸备用邮箱绑定
            </h4>
            <p>改绑主邮箱须先核验当前登录密码；所有邮箱验证码严格绑定目标邮箱地址且 5 分钟内有效，严禁主备邮箱重复。</p>
          </div>
          <button
            type="button"
            class="crm-btn crm-btn-primary"
            @click="showAddSecondaryForm = !showAddSecondaryForm"
          >
            <Plus :size="14" />
            绑定新备用邮箱
          </button>
        </div>

        <!-- 主登录邮箱卡片 -->
        <div class="email-bind-item is-primary">
          <div class="ebi-main">
            <div class="ebi-top">
              <strong>{{ currentAccount.email }}</strong>
              <span class="crm-badge crm-badge-brand">主登录邮箱</span>
              <span class="crm-badge crm-badge-success">
                <CheckCircle2 :size="12" />
                已验证绑定
              </span>
            </div>
            <span class="ebi-sub">作为平台唯一邮箱登录凭证，改绑后登录页将立即同步采用新邮箱核验。</span>
          </div>
          <button
            type="button"
            class="crm-btn crm-btn-outline crm-btn-sm"
            @click="showChangePrimaryBox = !showChangePrimaryBox"
          >
            {{ showChangePrimaryBox ? '取消改绑' : '更换主邮箱' }}
          </button>
        </div>

        <!-- 更换主登录邮箱内联验证区（须验当前密码 + 绑定目标邮箱验证码） -->
        <div v-if="showChangePrimaryBox" class="inline-verify-box">
          <h5>更换主登录企业邮箱（需验证当前密码 + 新邮箱 5 分钟内有效验证码）</h5>
          <div class="verify-inline-grid">
            <input
              v-model="primaryCurrentPwd"
              type="password"
              autocomplete="current-password"
              class="crm-input"
              placeholder="输入当前登录密码核验身份"
            />
            <input
              v-model="nextPrimaryEmail"
              type="email"
              class="crm-input"
              placeholder="输入新的企业主邮箱地址"
            />
            <button type="button" class="crm-btn crm-btn-soft" @click="sendPrimaryVerifyCode">
              发送验证码
            </button>
            <input
              v-model="primaryInputCode"
              maxlength="6"
              class="crm-input tabular-nums"
              placeholder="输入 6 位验证码"
            />
            <button type="button" class="crm-btn crm-btn-primary" @click="confirmChangePrimaryEmail">
              确认改绑主邮箱
            </button>
          </div>
          <p v-if="primaryVerifyTicket" class="sim-code-tip tabular-nums">
            测试环境模拟发往 <span>{{ primaryVerifyTicket.targetEmail }}</span> 的验证码：<strong>{{ primaryVerifyTicket.code }}</strong>（仅对该邮箱且 5 分钟内有效）
          </p>
        </div>

        <!-- 新增绑定备用邮箱内联表单 -->
        <div v-if="showAddSecondaryForm" class="inline-verify-box">
          <h5>新增外贸业务 / 备用通知邮箱绑定（5 分钟内且仅对目标邮箱有效）</h5>
          <div class="verify-inline-grid">
            <input
              v-model="secEmailForm.email"
              type="email"
              class="crm-input"
              placeholder="输入要绑定的备用邮箱地址"
            />
            <select v-model="secEmailForm.label" class="crm-select">
              <option value="外贸业务发信邮箱">外贸业务发信邮箱</option>
              <option value="海外展会回执邮箱">海外展会回执邮箱</option>
              <option value="安全通知备用邮箱">安全通知备用邮箱</option>
            </select>
            <button type="button" class="crm-btn crm-btn-soft" @click="sendSecondaryVerifyCode">
              获取验证码
            </button>
            <input
              v-model="secEmailForm.inputCode"
              maxlength="6"
              class="crm-input tabular-nums"
              placeholder="6 位验证码"
            />
            <button type="button" class="crm-btn crm-btn-primary" @click="confirmBindSecondaryEmail">
              验证并绑定
            </button>
          </div>
          <p v-if="secVerifyTicket" class="sim-code-tip tabular-nums">
            测试环境模拟发往 <span>{{ secVerifyTicket.targetEmail }}</span> 的验证码：<strong>{{ secVerifyTicket.code }}</strong>
          </p>
        </div>

        <!-- 已绑定备用邮箱列表 -->
        <div class="sec-email-list">
          <div
            v-for="item in currentProfile.secondaryEmails"
            :key="item.id"
            class="email-bind-item"
          >
            <div class="ebi-main">
              <div class="ebi-top">
                <strong>{{ item.email }}</strong>
                <span class="crm-badge crm-badge-info">{{ item.label }}</span>
                <span class="crm-badge crm-badge-success">
                  <CheckCircle2 :size="12" />
                  已验证
                </span>
              </div>
              <span class="ebi-sub tabular-nums">绑定时间：{{ item.boundAt }}</span>
            </div>
            <button
              type="button"
              class="crm-btn crm-btn-danger crm-btn-sm"
              @click="unbindSecondaryEmail(item.id, item.email)"
            >
              <Trash2 :size="13" />
              解绑
            </button>
          </div>

          <div v-if="!currentProfile.secondaryEmails.length" class="empty-hint">
            暂未绑定备用邮箱，可点击右上角【绑定新备用邮箱】添加外贸业务邮箱。
          </div>
        </div>
      </section>

      <!-- ==================== 分区 3：社媒链接与即时通讯 ==================== -->
      <section v-else-if="activeSection === 'social_links'" class="crm-card panel-card">
        <div class="panel-head">
          <div>
            <h4>
              <Link2 :size="16" />
              外贸社媒主页与即时通讯绑定
            </h4>
            <p>配置海外再生资源贸易常用的 WhatsApp、LinkedIn、微信、Telegram 与 Skype 联系链接，便于一键复制对外名片。</p>
          </div>
          <button type="button" class="crm-btn crm-btn-primary" @click="handleSaveSocialLinks">
            <Save :size="14" />
            保存社媒链接
          </button>
        </div>

        <div class="form-grid-2">
          <div class="field-item">
            <div class="field-label-between">
              <span>WhatsApp 号码或直连链接</span>
              <a
                v-if="whatsappQuickUrl"
                :href="whatsappQuickUrl"
                target="_blank"
                rel="noopener noreferrer"
                class="preview-ext-link"
              >
                测试直连 <ExternalLink :size="11" />
              </a>
            </div>
            <input
              v-model="socialForm.whatsapp"
              class="crm-input tabular-nums"
              placeholder="如：+86 138 0013 8001 或 https://wa.me/8613800138001"
            />
          </div>

          <div class="field-item">
            <div class="field-label-between">
              <span>LinkedIn 领英个人主页 URL</span>
              <a
                v-if="/^https?:\/\//i.test(socialForm.linkedin.trim())"
                :href="socialForm.linkedin.trim()"
                target="_blank"
                rel="noopener noreferrer"
                class="preview-ext-link"
              >
                打开主页 <ExternalLink :size="11" />
              </a>
            </div>
            <input
              v-model="socialForm.linkedin"
              class="crm-input"
              placeholder="https://www.linkedin.com/in/your-profile"
            />
          </div>

          <label class="field-item">
            <span>WeChat 微信号（外贸客户常用）</span>
            <input
              v-model="socialForm.wechat"
              class="crm-input"
              placeholder="如：Sunshine_Trade01"
            />
          </label>

          <label class="field-item">
            <span>Telegram 账号 / 链接（中东欧亚买家常用）</span>
            <input
              v-model="socialForm.telegram"
              class="crm-input"
              placeholder="如：@sunshine_scrap 或 https://t.me/..."
            />
          </label>

          <label class="field-item full-span">
            <span>Skype 商务账号 / 其他外贸主页链接</span>
            <input
              v-model="socialForm.skype"
              class="crm-input"
              placeholder="如：live:name_sunshine"
            />
          </label>
        </div>

        <div class="social-card-preview">
          <MessageSquare :size="15" />
          <span>
            名片社媒摘要：
            <strong>WhatsApp:</strong> {{ socialForm.whatsapp || '未填写' }} ·
            <strong>LinkedIn:</strong> {{ socialForm.linkedin || '未填写' }} ·
            <strong>WeChat:</strong> {{ socialForm.wechat || '未填写' }}
          </span>
        </div>
      </section>

      <!-- ==================== 分区 4：账号安全与登录会话管理 ==================== -->
      <div v-else class="security-stack">
        <!-- 修改登录密码 -->
        <section class="crm-card panel-card">
          <div class="panel-head">
            <div>
              <h4>
                <Lock :size="16" />
                修改登录密码
              </h4>
              <p class="tabular-nums">
                上次密码更新时间：{{ currentProfile.passwordUpdatedAt }} · 修改成功后将自动强制下线其他全部登录设备。
              </p>
            </div>
            <button type="button" class="crm-btn crm-btn-primary" @click="handleChangePassword">
              <KeyRound :size="14" />
              确认修改密码
            </button>
          </div>

          <div class="form-grid-3">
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
                <span
                  v-if="pwdForm.newPassword"
                  class="crm-badge"
                  :class="`crm-badge-${pwdStrength.tone}`"
                >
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
          </div>
        </section>

        <!-- 双因素安全验证 (2FA) + TOTP 扫码密钥绑定 -->
        <section class="crm-card panel-card">
          <div class="twofa-row">
            <div class="twofa-left">
              <h4>
                <ShieldCheck :size="16" />
                登录双因素验证（2FA 安全保护）
                <span
                  class="crm-badge"
                  :class="currentProfile.twoFactorEnabled ? 'crm-badge-success' : 'crm-badge-neutral'"
                >
                  {{ currentProfile.twoFactorEnabled ? '已开启保护' : '未开启' }}
                </span>
                <span
                  v-if="currentProfile.totpBound"
                  class="crm-badge crm-badge-teal"
                >
                  已绑定验证器
                </span>
              </h4>
              <p>开启后，每次在【平台登录页】输入密码通过后，均须进入第二步完成 6 位动态验证码核验方可签发会话。</p>
            </div>
            <div class="twofa-right">
              <select
                v-model="currentProfile.twoFactorChannel"
                class="crm-select"
                aria-label="二次验证方式"
                @change="onTwoFactorChannelChange"
              >
                <option value="email">企业主邮箱动态验证码</option>
                <option value="authenticator">TOTP 手机身份验证器</option>
              </select>
              <button
                v-if="currentProfile.twoFactorChannel === 'authenticator'"
                type="button"
                class="crm-btn crm-btn-outline crm-btn-sm"
                @click="showTotpBindBox = !showTotpBindBox"
              >
                <QrCode :size="14" />
                {{ currentProfile.totpBound ? '重新绑定密钥' : '绑定验证器' }}
              </button>
              <button
                type="button"
                class="crm-btn"
                :class="currentProfile.twoFactorEnabled ? 'crm-btn-outline' : 'crm-btn-teal'"
                @click="handleToggleTwoFactor"
              >
                {{ currentProfile.twoFactorEnabled ? '关闭二次验证' : '开启二次验证' }}
              </button>
            </div>
          </div>

          <!-- TOTP 手机身份验证器绑定向导 -->
          <div v-if="showTotpBindBox" class="totp-bind-card">
            <div class="totp-qr-mock" aria-hidden="true">
              <QrCode :size="58" />
              <span>Authenticator</span>
            </div>
            <div class="totp-setup-main">
              <h5>绑定 TOTP 手机身份验证器（Google / Microsoft Authenticator）</h5>
              <p>请在手机身份验证器 App 中扫描左侧绑定码或手动录入下方 Base32 密钥，随后输入当前 6 位动态码完成激活：</p>
              <div class="totp-secret-bar tabular-nums">
                <code>{{ currentProfile.totpSecret }}</code>
                <button type="button" class="crm-btn crm-btn-outline crm-btn-sm" @click="regenerateTotpSecret">
                  更换密钥
                </button>
                <span class="totp-sim-code">
                  测试环境当前 30s 动态码：<strong>{{ currentSimulatedTotp }}</strong>
                </span>
              </div>
              <div class="verify-inline-grid">
                <input
                  v-model="totpVerifyInput"
                  maxlength="6"
                  class="crm-input tabular-nums"
                  placeholder="输入验证器显示的 6 位动态码"
                />
                <button type="button" class="crm-btn crm-btn-primary" @click="confirmBindTotpAuthenticator">
                  验证并开启 2FA
                </button>
                <button type="button" class="crm-btn crm-btn-outline" @click="showTotpBindBox = false">
                  取消
                </button>
              </div>
            </div>
          </div>
        </section>

        <!-- 登录设备与活跃会话管理 -->
        <section class="crm-card panel-card">
          <div class="panel-head">
            <div>
              <h4>
                <Laptop :size="16" />
                登录设备与活跃会话管理（{{ currentProfile.sessions.length }}）
              </h4>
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
      </div>
    </template>
  </div>
</template>

<style scoped>
.personal-settings-wrap {
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.modal-top-strip {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 16px;
  padding-bottom: 12px;
  border-bottom: 1px solid var(--crm-border);
}

.modal-top-strip h3 {
  font-size: 18px;
  color: var(--crm-ink);
}

.modal-top-strip p {
  margin-top: 4px;
  font-size: 12.5px;
  color: var(--crm-text-muted);
}

.identity-lock-banner {
  padding: 10px 14px;
  border-radius: 10px;
  background: var(--crm-info-soft);
  border: 1px solid #cbd9ec;
  color: var(--crm-info);
  display: flex;
  align-items: center;
  gap: 10px;
  font-size: 12.5px;
  line-height: 1.55;
}

.profile-hero-card {
  padding: 20px 22px;
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 18px;
  flex-wrap: wrap;
}

.hero-main {
  display: flex;
  align-items: flex-start;
  gap: 18px;
  flex: 1;
  min-width: 280px;
}

.avatar-editor-block {
  flex: none;
}

.avatar-preview-ring {
  position: relative;
  width: 72px;
  height: 72px;
  border-radius: 50%;
  border: 2px solid transparent;
  display: flex;
  align-items: center;
  justify-content: center;
  overflow: visible;
}

.avatar-img {
  width: 100%;
  height: 100%;
  border-radius: 50%;
  object-fit: cover;
}

.avatar-monogram {
  font-size: 24px;
  font-weight: 700;
  letter-spacing: 0.02em;
}

.avatar-cam-btn {
  position: absolute;
  right: -2px;
  bottom: -2px;
  width: 26px;
  height: 26px;
  border-radius: 50%;
  border: 1px solid var(--crm-border-strong);
  background: #ffffff;
  color: var(--crm-ink);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  box-shadow: var(--crm-shadow-xs);
}

.avatar-cam-btn:hover {
  border-color: var(--crm-brand);
  color: var(--crm-brand);
}

.sr-hidden-file {
  display: none;
}

.hero-info {
  display: flex;
  flex-direction: column;
  gap: 7px;
  min-width: 0;
}

.hero-title-row {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}

.hero-title-row h3 {
  font-size: 18px;
  color: var(--crm-ink);
}

.en-name {
  font-size: 14px;
  font-weight: 500;
  color: var(--crm-text-secondary);
}

.code-pill {
  display: inline-block;
  white-space: nowrap;
  font-family: var(--crm-font-mono);
  font-size: 11px;
  padding: 2px 7px;
  border-radius: 4px;
  background: var(--crm-bg-hover);
  color: var(--crm-text-secondary);
}

.hero-sub {
  font-size: 12.5px;
  color: var(--crm-text-secondary);
}

.hero-sub strong {
  color: var(--crm-ink);
}

.avatar-controls-row {
  margin-top: 4px;
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}

.theme-dots {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 3px 7px;
  border-radius: 8px;
  background: var(--crm-bg-subtle);
  border: 1px solid var(--crm-border);
}

.theme-dot-btn {
  width: 22px;
  height: 22px;
  border-radius: 50%;
  border: 1px solid transparent;
  font-size: 10.5px;
  font-weight: 700;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
}

.theme-dot-btn.active {
  box-shadow: 0 0 0 2px #ffffff, 0 0 0 3.5px var(--crm-brand);
}

.monogram-edit {
  display: inline-flex;
  align-items: center;
  gap: 5px;
}

.mono-mini-input {
  width: 64px;
  height: 30px;
  padding: 0 8px;
  font-size: 12px;
  text-align: center;
}

.hero-cta {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}

.must-change-banner {
  padding: 10px 14px;
  border-radius: 10px;
  background: var(--crm-warning-soft);
  border: 1px solid #f0d7a7;
  color: var(--crm-warning);
  display: flex;
  align-items: center;
  gap: 10px;
  flex-wrap: wrap;
  font-size: 12.5px;
}

.must-change-banner span {
  flex: 1;
  min-width: 220px;
}

.settings-sub-tabs {
  padding: 6px;
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 6px;
}

.stab-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 7px;
  height: 38px;
  padding: 0 10px;
  border-radius: 8px;
  border: 1px solid transparent;
  background: transparent;
  font-size: 13px;
  font-weight: 500;
  color: var(--crm-text-secondary);
  cursor: pointer;
  transition: all 0.14s;
}

.stab-btn:hover {
  background: var(--crm-bg-hover);
  color: var(--crm-ink);
}

.stab-btn.active {
  background: var(--crm-brand-soft);
  border-color: var(--crm-brand-border);
  color: var(--crm-brand-active);
  font-weight: 600;
}

.panel-card {
  padding: 20px 22px;
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.panel-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 14px;
  flex-wrap: wrap;
}

.panel-head > div:first-child {
  flex: 1;
  min-width: 240px;
}

.panel-head h4 {
  display: flex;
  align-items: center;
  gap: 7px;
  font-size: 15.5px;
  color: var(--crm-ink);
}

.panel-head p {
  margin-top: 4px;
  font-size: 12.5px;
  color: var(--crm-text-muted);
  line-height: 1.55;
}

.form-grid-2 {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 14px;
}

.form-grid-3 {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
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

.preview-ext-link {
  display: inline-flex;
  align-items: center;
  gap: 3px;
  font-size: 12px;
  color: var(--crm-brand-active);
  text-decoration: none;
}

.preview-ext-link:hover {
  text-decoration: underline;
}

.is-readonly {
  background: var(--crm-bg-subtle);
  color: var(--crm-text-muted);
}

.email-bind-item {
  padding: 13px 16px;
  border-radius: 10px;
  border: 1px solid var(--crm-border);
  background: var(--crm-bg-subtle);
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  flex-wrap: wrap;
}

.email-bind-item.is-primary {
  background: #fffaf5;
  border-color: var(--crm-brand-border);
}

.ebi-main {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.ebi-top {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}

.ebi-top strong {
  font-size: 14px;
  color: var(--crm-ink);
}

.ebi-sub {
  font-size: 12px;
  color: var(--crm-text-muted);
}

.inline-verify-box {
  padding: 14px 16px;
  border-radius: 10px;
  border: 1px dashed var(--crm-brand-border);
  background: #ffffff;
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.inline-verify-box h5 {
  font-size: 13.5px;
  color: var(--crm-ink);
}

.verify-inline-grid {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}

.verify-inline-grid .crm-input {
  flex: 1;
  min-width: 170px;
}

.sim-code-tip {
  font-size: 12px;
  color: var(--crm-teal);
  background: var(--crm-teal-soft);
  padding: 6px 10px;
  border-radius: 6px;
}

.sec-email-list {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.empty-hint {
  padding: 14px;
  text-align: center;
  font-size: 12.5px;
  color: var(--crm-text-muted);
  border-radius: 8px;
  background: var(--crm-bg-subtle);
}

.social-card-preview {
  padding: 10px 14px;
  border-radius: 8px;
  background: var(--crm-bg-subtle);
  border: 1px solid var(--crm-border);
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 12px;
  color: var(--crm-text-secondary);
}

.security-stack {
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.twofa-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 14px;
  flex-wrap: wrap;
}

.twofa-left {
  flex: 1;
  min-width: 260px;
}

.twofa-left h4 {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
  font-size: 15.5px;
  color: var(--crm-ink);
}

.twofa-left p {
  margin-top: 4px;
  font-size: 12.5px;
  color: var(--crm-text-muted);
}

.twofa-right {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}

.totp-bind-card {
  padding: 16px;
  border-radius: 10px;
  border: 1px dashed var(--crm-teal-border);
  background: #f8fcfb;
  display: flex;
  align-items: flex-start;
  gap: 16px;
  flex-wrap: wrap;
}

.totp-qr-mock {
  width: 96px;
  height: 96px;
  border-radius: 10px;
  border: 1px solid var(--crm-border-strong);
  background: #ffffff;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 4px;
  color: var(--crm-ink);
  font-size: 10px;
  font-weight: 600;
  flex: none;
}

.totp-setup-main {
  flex: 1;
  min-width: 260px;
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.totp-setup-main h5 {
  font-size: 14px;
  color: var(--crm-ink);
}

.totp-setup-main p {
  font-size: 12px;
  color: var(--crm-text-secondary);
  line-height: 1.5;
}

.totp-secret-bar {
  display: flex;
  align-items: center;
  gap: 10px;
  flex-wrap: wrap;
}

.totp-secret-bar code {
  padding: 4px 10px;
  border-radius: 6px;
  background: #ffffff;
  border: 1px solid var(--crm-border-strong);
  font-family: var(--crm-font-mono);
  font-size: 13px;
  font-weight: 700;
  color: var(--crm-ink);
  letter-spacing: 0.06em;
}

.totp-sim-code {
  font-size: 12px;
  color: var(--crm-teal);
}

.session-list {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.session-row {
  padding: 12px 15px;
  border-radius: 10px;
  border: 1px solid var(--crm-border);
  background: var(--crm-bg-subtle);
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

@media (max-width: 960px) {
  .settings-sub-tabs {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }

  .form-grid-3 {
    grid-template-columns: minmax(0, 1fr);
  }
}

@media (max-width: 720px) {
  .form-grid-2 {
    grid-template-columns: minmax(0, 1fr);
  }
}
</style>
