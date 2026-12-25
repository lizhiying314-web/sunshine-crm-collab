<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue'
import {
  Bell,
  Camera,
  CheckCircle2,
  ChevronDown,
  Clock,
  Copy,
  Edit3,
  ExternalLink,
  Globe,
  HelpCircle,
  Info,
  KeyRound,
  Laptop,
  List,
  Lock,
  LogOut,
  Mail,
  MessageCircle,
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
import type { AdminAccountItem, AvatarThemeKey, PersonalSubTabKey } from '../adminTypes'
import {
  VERIFY_CODE_TTL_MS,
  computeSimulatedTotpCode,
  crmAuthSession,
  ensurePersonalProfile,
  getAccountAvatarDisplay,
  useAdminState,
} from '../useAdminState'
import { useModalEsc } from '../useModalEsc'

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
    actionCategory: '部门与账号管理',
    riskLevel,
    targetLabel: `${acc.name} (${acc.staffCode})`,
    summary,
    beforeSnapshot: before,
    afterSnapshot: after,
    ipAddress: '192.168.10.18',
  })
}

// ==================== 1. 头像与基础账号编辑弹窗 ====================
const fileInputRef = ref<HTMLInputElement | null>(null)
const showBasicEditModal = ref(false)
const basicEditForm = reactive({
  avatarText: '',
  phone: '',
})

function openBasicEditModal() {
  const acc = currentAccount.value
  const prof = currentProfile.value
  if (!acc || !prof) return
  basicEditForm.avatarText = prof.avatarText || acc.name.slice(0, 1)
  basicEditForm.phone = acc.phone === '-' ? '' : acc.phone
  showBasicEditModal.value = true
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

function clearUploadedAvatar() {
  const prof = currentProfile.value
  if (!prof || !prof.avatarDataUrl) return
  if (!window.confirm('确认移除已上传的图片头像并恢复为文字头像吗？')) return
  prof.avatarDataUrl = ''
  prof.updatedAt = formatNowTimestamp()
  notifyToast('已恢复默认配色文字头像', 'info')
}

function isValidPhoneFormat(val: string, minDigits = 7): boolean {
  const clean = val.trim()
  if (!/^\+?[\d\s()-]{5,24}$/.test(clean)) return false
  const digits = clean.replace(/\D/g, '')
  return digits.length >= minDigits && digits.length <= 16
}

function saveBasicAccountEdit() {
  const acc = currentAccount.value
  const prof = currentProfile.value
  if (!acc || !prof) return
  const phoneVal = basicEditForm.phone.trim()
  if (!phoneVal || !isValidPhoneFormat(phoneVal, 7)) {
    notifyToast('请输入格式正确的手机号码（7~16 位数字，可含国家区号与连字符）', 'warning')
    return
  }
  const nextMono = basicEditForm.avatarText.trim().slice(0, 2) || acc.name.slice(0, 1)
  if (prof.avatarDataUrl && nextMono !== prof.avatarText) {
    if (!window.confirm('当前已设置自定义图片头像，应用文字简称将替换为文字头像，确认继续吗？')) {
      return
    }
    prof.avatarDataUrl = ''
  }
  prof.avatarText = nextMono
  acc.phone = phoneVal
  prof.updatedAt = formatNowTimestamp()
  writePersonalAuditLog(`更新个人账号基础信息（手机：${acc.phone}，头像简称：${nextMono}）`)
  showBasicEditModal.value = false
  notifyToast('账号信息与手机号已保存！')
}

// ==================== 2. 对外信息编辑弹窗（对应截图右侧「对外信息 ✎」） ====================
const showPublicInfoModal = ref(false)
const publicForm = reactive({
  publicEmail: '',
  officePhone: '',
  faxNumber: '',
  officeLocation: '',
  englishName: '',
  jobTitleEn: '',
  bioNote: '',
  whatsapp: '',
  linkedin: '',
  telegram: '',
  skype: '',
})

function openPublicInfoModal() {
  const acc = currentAccount.value
  const prof = currentProfile.value
  if (!acc || !prof) return
  publicForm.publicEmail = prof.publicEmail || acc.email
  publicForm.officePhone = prof.officePhone
  publicForm.faxNumber = prof.faxNumber
  publicForm.officeLocation = prof.officeLocation
  publicForm.englishName = prof.englishName
  publicForm.jobTitleEn = prof.jobTitleEn
  publicForm.bioNote = prof.bioNote
  publicForm.whatsapp = prof.socialLinks.whatsapp
  publicForm.linkedin = prof.socialLinks.linkedin
  publicForm.telegram = prof.socialLinks.telegram
  publicForm.skype = prof.socialLinks.skype
  showPublicInfoModal.value = true
}

function savePublicInfoModal() {
  const prof = currentProfile.value
  if (!prof) return
  const pubMail = publicForm.publicEmail.trim()
  if (pubMail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(pubMail)) {
    notifyToast('对外邮箱格式不正确，请核对', 'warning')
    return
  }
  if (publicForm.officePhone.trim() && !isValidPhoneFormat(publicForm.officePhone, 5)) {
    notifyToast('对外电话号码格式不正确，请核对', 'warning')
    return
  }
  if (publicForm.faxNumber.trim() && !isValidPhoneFormat(publicForm.faxNumber, 5)) {
    notifyToast('传真号码格式不正确，请核对', 'warning')
    return
  }
  const li = publicForm.linkedin.trim()
  if (li && !/^https?:\/\//i.test(li)) {
    notifyToast('LinkedIn 主页链接请以 https:// 开头', 'warning')
    return
  }

  prof.publicEmail = pubMail
  prof.officePhone = publicForm.officePhone.trim()
  prof.faxNumber = publicForm.faxNumber.trim()
  prof.officeLocation = publicForm.officeLocation.trim()
  prof.englishName = publicForm.englishName.trim()
  prof.jobTitleEn = publicForm.jobTitleEn.trim()
  prof.bioNote = publicForm.bioNote.trim()
  prof.socialLinks.whatsapp = publicForm.whatsapp.trim()
  prof.socialLinks.linkedin = li
  prof.socialLinks.telegram = publicForm.telegram.trim()
  prof.socialLinks.skype = publicForm.skype.trim()
  prof.updatedAt = formatNowTimestamp()

  writePersonalAuditLog('更新个人对外名片信息（对外邮箱、电话、传真、地址与外贸社媒链接）')
  showPublicInfoModal.value = false
  notifyToast('对外信息与社媒名片已更新！')
}

const formattedOtherInfo = computed(() => {
  const prof = currentProfile.value
  if (!prof) return ''
  const parts = [
    [prof.englishName, prof.jobTitleEn].filter(Boolean).join(' · '),
    prof.bioNote,
  ].filter(Boolean)
  return parts.join(' — ')
})

const hasSocialLinks = computed(() => {
  const s = currentProfile.value?.socialLinks
  if (!s) return false
  return Boolean(s.whatsapp || s.linkedin || s.telegram || s.skype)
})

const whatsappQuickUrl = computed(() => {
  const raw = currentProfile.value?.socialLinks.whatsapp?.trim() || ''
  if (!raw) return ''
  if (/^https?:\/\//i.test(raw)) return raw
  const digits = raw.replace(/[^\d]/g, '')
  return digits.length >= 7 ? `https://wa.me/${digits}` : ''
})

async function copyBusinessCard() {
  const acc = currentAccount.value
  const prof = currentProfile.value
  if (!acc || !prof) return
  const lines = [
    `${acc.name}${prof.englishName ? ' (' + prof.englishName + ')' : ''}`,
    `${acc.roleLabel}${prof.jobTitleEn ? ' | ' + prof.jobTitleEn : ''}`,
    `SUNSHINE International Recycling B2B Platform · ${acc.department}`,
    `Email: ${prof.publicEmail || acc.email}`,
    `Mobile: ${acc.phone}`,
    prof.officePhone ? `Tel: ${prof.officePhone}` : '',
    prof.faxNumber ? `Fax: ${prof.faxNumber}` : '',
    prof.socialLinks.whatsapp ? `WhatsApp: ${prof.socialLinks.whatsapp}` : '',
    prof.socialLinks.linkedin ? `LinkedIn: ${prof.socialLinks.linkedin}` : '',
    prof.socialLinks.wechat ? `WeChat: ${prof.socialLinks.wechat}` : '',
    prof.officeLocation ? `Address: ${prof.officeLocation}` : '',
  ].filter(Boolean)
  try {
    await navigator.clipboard.writeText(lines.join('\n'))
    notifyToast('对外双语业务名片已复制到剪贴板！')
  } catch {
    notifyToast('已生成对外业务名片信息', 'info')
  }
}

// ==================== 3. SUNSHINE 国际站平台账号与微信绑定 ====================
const platformExpandOpen = ref(true)
const showPlatformBindModal = ref(false)
const platformAccInput = ref('')

function openPlatformBindModal() {
  platformAccInput.value = currentProfile.value?.sunshinePlatformAccount || ''
  showPlatformBindModal.value = true
}

function savePlatformAccountBind() {
  const prof = currentProfile.value
  if (!prof) return
  prof.sunshinePlatformAccount = platformAccInput.value.trim()
  prof.updatedAt = formatNowTimestamp()
  writePersonalAuditLog(
    prof.sunshinePlatformAccount
      ? `绑定 SUNSHINE 国际站官网后台账号：${prof.sunshinePlatformAccount}`
      : '解除绑定 SUNSHINE 国际站官网后台账号'
  )
  showPlatformBindModal.value = false
  notifyToast(
    prof.sunshinePlatformAccount
      ? `已绑定官网后台账号：${prof.sunshinePlatformAccount}`
      : '已解除官网后台账号绑定'
  )
}

const showWechatBindModal = ref(false)
const wechatInput = ref('')

function openWechatBindModal() {
  wechatInput.value = currentProfile.value?.socialLinks.wechat || ''
  showWechatBindModal.value = true
}

function saveWechatBind() {
  const prof = currentProfile.value
  if (!prof) return
  prof.socialLinks.wechat = wechatInput.value.trim()
  prof.updatedAt = formatNowTimestamp()
  writePersonalAuditLog(
    prof.socialLinks.wechat
      ? `绑定个人微信账号：${prof.socialLinks.wechat}`
      : '解除个人微信账号绑定'
  )
  showWechatBindModal.value = false
  notifyToast(prof.socialLinks.wechat ? '微信账号已保存绑定！' : '已解除微信绑定', 'info')
}

function toggleDesktopAutoLaunch() {
  const prof = currentProfile.value
  if (!prof) return
  prof.autoLaunchDesktopClient = !prof.autoLaunchDesktopClient
  prof.updatedAt = formatNowTimestamp()
}

// ==================== 4. 邮箱绑定管理（目标地址强绑定 + 5分钟有效期 + 改绑验密 + 主备防重） ====================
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
  if (!prof.publicEmail || prof.publicEmail === oldMail) {
    prof.publicEmail = mail
  }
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

// ==================== 5. 密码修改、安全登录 (2FA / TOTP) 与会话管理 ====================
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
      prof.twoFactorChannel === 'authenticator' ? 'TOTP验证器' : '企业邮箱'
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

// ==================== 6. 消息通知与语言时区设置保存 ====================
function saveNotificationSettings() {
  const prof = currentProfile.value
  if (!prof) return
  prof.updatedAt = formatNowTimestamp()
  writePersonalAuditLog('更新个人消息与工作台日程通知提醒偏好')
  notifyToast('消息通知设置已保存生效！')
}

function saveLocaleSettings() {
  const prof = currentProfile.value
  if (!prof) return
  prof.updatedAt = formatNowTimestamp()
  writePersonalAuditLog(
    `更新个人语言与时区偏好（${prof.localePrefs.uiLanguage} · ${prof.localePrefs.localTimezone}）`
  )
  notifyToast('语言与跨国时区设置已保存生效！')
}

watch(
  () => props.subTab,
  (val) => {
    if (val) internalSubTab.value = val
  },
  { immediate: true }
)

useModalEsc([
  () => {
    if (showTotpBindModal.value) {
      showTotpBindModal.value = false
      return true
    }
    return false
  },
  () => {
    if (showPwdModal.value) {
      showPwdModal.value = false
      return true
    }
    return false
  },
  () => {
    if (showPrimaryEmailModal.value) {
      showPrimaryEmailModal.value = false
      return true
    }
    return false
  },
  () => {
    if (showWechatBindModal.value) {
      showWechatBindModal.value = false
      return true
    }
    return false
  },
  () => {
    if (showPlatformBindModal.value) {
      showPlatformBindModal.value = false
      return true
    }
    return false
  },
  () => {
    if (showPublicInfoModal.value) {
      showPublicInfoModal.value = false
      return true
    }
    return false
  },
  () => {
    if (showBasicEditModal.value) {
      showBasicEditModal.value = false
      return true
    }
    return false
  },
])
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
          :class="{ active: activeSubTab === 'locale_timezone' }"
          @click="activeSubTab = 'locale_timezone'"
        >
          语言/时区设置
        </button>
        <button
          type="button"
          class="msub-item"
          :class="{ active: activeSubTab === 'email_settings' }"
          @click="activeSubTab = 'email_settings'"
        >
          邮箱设置 <ExternalLink :size="12" />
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

        <!-- ==================== 子分类 1：账号信息（严格参照上传截图两栏排布：主区账号信息+安全绑定 | 右侧对外信息） ==================== -->
        <div v-if="activeSubTab === 'account_info'" class="account-split-layout">
          <!-- 中间主栏（参照截图红框 2） -->
          <section class="account-center-col">
            <!-- 区块头：👤 账号信息 ... 编辑 -->
            <div class="sec-bar">
              <div class="sec-bar-title">
                <User :size="17" class="sec-icon" />
                <h3>账号信息</h3>
              </div>
              <button type="button" class="action-link-btn" @click="openBasicEditModal">
                编辑
              </button>
            </div>

            <!-- 头像 + 姓名行 -->
            <div class="avatar-name-row">
              <div class="avatar-circle" :style="currentAvatarStyle" @click="triggerAvatarUpload">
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
              <input
                ref="fileInputRef"
                type="file"
                accept="image/png,image/jpeg,image/webp,image/gif"
                class="sr-hidden"
                @change="handleAvatarFileChange"
              />

              <div class="person-name-wrap">
                <strong class="person-name">{{ currentAccount.name }}</strong>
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
                <button type="button" class="action-link-btn" @click="openBasicEditModal">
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

            <!-- 可折叠平台绑定区（参照截图：⌄ 平台国际站 ... 绑定 + 灰底未绑定框） -->
            <div class="platform-bind-section">
              <div class="bind-row-head">
                <button
                  type="button"
                  class="collapse-platform-trigger"
                  @click="platformExpandOpen = !platformExpandOpen"
                >
                  <ChevronDown
                    :size="15"
                    class="plat-chev"
                    :class="{ folded: !platformExpandOpen }"
                  />
                  <span class="sun-mini-mark">S</span>
                  <strong>SUNSHINE 国际站后台账号</strong>
                  <span title="关联现有 SUNSHINE 平台企业认证与会员店铺运营工号">
                    <HelpCircle :size="13" class="muted-q-icon" />
                  </span>
                </button>
                <button type="button" class="action-link-btn" @click="openPlatformBindModal">
                  {{ currentProfile.sunshinePlatformAccount ? '修改' : '绑定' }}
                </button>
              </div>

              <div v-if="platformExpandOpen" class="platform-status-box">
                <template v-if="currentProfile.sunshinePlatformAccount">
                  <span class="bound-plat-text">
                    <CheckCircle2 :size="14" />
                    已绑定国际站运营账号：<strong>{{ currentProfile.sunshinePlatformAccount }}</strong>
                  </span>
                </template>
                <span v-else class="unbound-placeholder">未绑定</span>
              </div>
            </div>

            <!-- 下方功能与安全行列表（参照截图：默认唤起开关、密码修改、微信绑定、安全登录开关） -->
            <div class="setting-action-rows">
              <!-- 行 1：默认唤起桌面端开关 -->
              <div class="s-row">
                <div class="s-row-left">
                  <Clock :size="16" class="s-icon" />
                  <strong>默认唤起 SUNSHINE 卖家桌面工作台</strong>
                  <span class="s-muted-note">（仅支持 Windows / macOS）</span>
                </div>
                <button
                  type="button"
                  role="switch"
                  :aria-checked="currentProfile.autoLaunchDesktopClient"
                  class="ios-switch"
                  :class="{ on: currentProfile.autoLaunchDesktopClient }"
                  @click="toggleDesktopAutoLaunch"
                >
                  <span class="ios-knob"></span>
                </button>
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
                <button type="button" class="action-link-btn" @click="showPwdModal = true">
                  修改
                </button>
              </div>

              <!-- 行 3：微信 未绑定 / 已绑定 -->
              <div class="s-row">
                <div class="s-row-left">
                  <MessageCircle :size="16" class="s-icon" />
                  <strong>微信</strong>
                  <span v-if="currentProfile.socialLinks.wechat" class="tag-bound">
                    已绑定：{{ currentProfile.socialLinks.wechat }}
                  </span>
                  <span v-else class="tag-unbound">未绑定</span>
                </div>
                <button type="button" class="action-link-btn" @click="openWechatBindModal">
                  {{ currentProfile.socialLinks.wechat ? '修改' : '绑定' }}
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
                  开启安全登录后，登录时必须进行验证，验证方式为：输入绑定企业邮箱收到的动态验证码或用手机身份验证器 App 动态码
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
                  <button
                    type="button"
                    class="sub-inline-link tabular-nums"
                    @click="activeSubTab = 'email_settings'"
                  >
                    <Laptop :size="12" />
                    在线登录设备（{{ currentProfile.sessions.length }} 台）
                  </button>
                </div>
              </div>
            </div>
          </section>

          <!-- 右侧对外信息栏（严格参照截图右侧「☷ 对外信息 ✎」） -->
          <aside class="public-right-col">
            <div class="sec-bar">
              <div class="sec-bar-title">
                <List :size="16" class="sec-icon" />
                <h3>对外信息</h3>
                <button
                  type="button"
                  class="icon-edit-pen"
                  title="编辑对外信息与外贸社媒链接"
                  aria-label="编辑对外信息"
                  @click="openPublicInfoModal"
                >
                  <Edit3 :size="14" />
                </button>
              </div>
              <button
                type="button"
                class="copy-mini-btn"
                title="复制对外双语业务名片"
                @click="copyBusinessCard"
              >
                <Copy :size="12" />
                复制名片
              </button>
            </div>

            <div class="pub-kv-list">
              <div class="pub-kv-row">
                <span class="pub-label">邮箱</span>
                <span class="pub-val" :class="{ empty: !currentProfile.publicEmail }">
                  {{ currentProfile.publicEmail || '暂无邮箱' }}
                </span>
              </div>

              <div class="pub-kv-row">
                <span class="pub-label">电话</span>
                <span class="pub-val tabular-nums" :class="{ empty: !currentProfile.officePhone }">
                  {{ currentProfile.officePhone || '暂无电话' }}
                </span>
              </div>

              <div class="pub-kv-row">
                <span class="pub-label">传真</span>
                <span class="pub-val tabular-nums" :class="{ empty: !currentProfile.faxNumber }">
                  {{ currentProfile.faxNumber || '暂无传真' }}
                </span>
              </div>

              <div class="pub-kv-row">
                <span class="pub-label">社媒链接</span>
                <div v-if="hasSocialLinks" class="pub-social-stack">
                  <a
                    v-if="whatsappQuickUrl"
                    :href="whatsappQuickUrl"
                    target="_blank"
                    rel="noopener noreferrer"
                    class="pub-social-link tabular-nums"
                  >
                    WhatsApp: {{ currentProfile.socialLinks.whatsapp }}
                  </a>
                  <span v-else-if="currentProfile.socialLinks.whatsapp" class="pub-val">
                    WhatsApp: {{ currentProfile.socialLinks.whatsapp }}
                  </span>
                  <a
                    v-if="currentProfile.socialLinks.linkedin"
                    :href="currentProfile.socialLinks.linkedin"
                    target="_blank"
                    rel="noopener noreferrer"
                    class="pub-social-link"
                  >
                    LinkedIn 主页 <ExternalLink :size="11" />
                  </a>
                  <span v-if="currentProfile.socialLinks.telegram" class="pub-val">
                    Telegram: {{ currentProfile.socialLinks.telegram }}
                  </span>
                  <span v-if="currentProfile.socialLinks.skype" class="pub-val">
                    Skype: {{ currentProfile.socialLinks.skype }}
                  </span>
                </div>
                <span v-else class="pub-val empty">暂无社媒链接</span>
              </div>

              <div class="pub-kv-row">
                <span class="pub-label">联系地址</span>
                <span class="pub-val" :class="{ empty: !currentProfile.officeLocation }">
                  {{ currentProfile.officeLocation || '暂无联系地址' }}
                </span>
              </div>

              <div class="pub-kv-row">
                <span class="pub-label">其他信息</span>
                <span class="pub-val" :class="{ empty: !formattedOtherInfo }">
                  {{ formattedOtherInfo || '暂无其他信息' }}
                </span>
              </div>
            </div>
          </aside>
        </div>

        <!-- ==================== 子分类 2：消息通知设置 ==================== -->
        <section v-else-if="activeSubTab === 'notification_prefs'" class="subpage-sheet">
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
        </section>

        <!-- ==================== 子分类 3：语言/时区设置 ==================== -->
        <section v-else-if="activeSubTab === 'locale_timezone'" class="subpage-sheet">
          <div class="subpage-head">
            <div>
              <h3>
                <Globe :size="17" />
                语言 / 时区设置
              </h3>
              <p>适配跨国再生金属与塑料外贸沟通场景，设置个人工作时区与目标市场客户参考时区。</p>
            </div>
            <button type="button" class="crm-btn crm-btn-primary" @click="saveLocaleSettings">
              <Save :size="14" />
              保存语言与时区
            </button>
          </div>

          <div class="form-grid-2">
            <label class="field-item">
              <span>界面显示语言</span>
              <select v-model="currentProfile.localePrefs.uiLanguage" class="crm-select">
                <option value="zh-CN">简体中文 (Simplified Chinese)</option>
                <option value="en-US">English (International)</option>
              </select>
            </label>

            <label class="field-item">
              <span>日期展示格式</span>
              <select v-model="currentProfile.localePrefs.dateFormat" class="crm-select tabular-nums">
                <option value="YYYY-MM-DD">YYYY-MM-DD（2026-12-25）</option>
                <option value="DD/MM/YYYY">DD/MM/YYYY（25/12/2026 · 欧洲常用）</option>
                <option value="MM/DD/YYYY">MM/DD/YYYY（12/25/2026 · 北美常用）</option>
              </select>
            </label>

            <label class="field-item">
              <span>个人所在本地时区</span>
              <select v-model="currentProfile.localePrefs.localTimezone" class="crm-select">
                <option value="UTC+08:00 中国标准时间 (北京 / 宁波)">UTC+08:00 中国标准时间 (北京 / 宁波)</option>
                <option value="UTC+08:00 新加坡 / 吉隆坡时间">UTC+08:00 新加坡 / 吉隆坡时间</option>
                <option value="UTC+09:00 东京 / 首尔时间">UTC+09:00 东京 / 首尔时间</option>
              </select>
            </label>

            <label class="field-item">
              <span>常驻海外客户参考时区（排程辅助显示）</span>
              <select v-model="currentProfile.localePrefs.customerRefTimezone" class="crm-select">
                <option value="UTC-05:00 北美东部时间 (纽约 / 休斯顿)">UTC-05:00 北美东部时间 (纽约 / 休斯顿)</option>
                <option value="UTC-08:00 北美太平洋时间 (洛杉矶)">UTC-08:00 北美太平洋时间 (洛杉矶)</option>
                <option value="UTC+01:00 欧洲中部时间 (汉堡 / 鹿特丹)">UTC+01:00 欧洲中部时间 (汉堡 / 鹿特丹)</option>
                <option value="UTC+04:00 海湾标准时间 (迪拜)">UTC+04:00 海湾标准时间 (迪拜)</option>
                <option value="UTC+07:00 东南亚时间 (曼谷 / 胡志明)">UTC+07:00 东南亚时间 (曼谷 / 胡志明)</option>
              </select>
            </label>
          </div>
        </section>

        <!-- ==================== 子分类 4：邮箱设置 & 在线登录设备管理 ==================== -->
        <div v-else class="subpage-sheet email-session-stack">
          <div>
            <div class="subpage-head">
              <div>
                <h3>
                  <Mail :size="17" />
                  企业主邮箱与外贸备用邮箱设置
                </h3>
                <p>主登录邮箱改绑须先验当前密码；验证码严格绑定目标邮箱地址且 5 分钟内有效，严禁主备邮箱重复。</p>
              </div>
              <button
                type="button"
                class="crm-btn crm-btn-primary crm-btn-sm"
                @click="showAddSecondaryForm = !showAddSecondaryForm"
              >
                <Plus :size="14" />
                绑定新备用邮箱
              </button>
            </div>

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
                <span class="ebi-sub">平台唯一邮箱登录凭证，改绑后登录页即刻同步按新邮箱核验。</span>
              </div>
              <button
                type="button"
                class="crm-btn crm-btn-outline crm-btn-sm"
                @click="openPrimaryEmailModal"
              >
                更换主邮箱
              </button>
            </div>

            <!-- 新增绑定备用邮箱内联表单 -->
            <div v-if="showAddSecondaryForm" class="inline-verify-box" style="margin-top: 12px">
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

            <div class="sec-email-list" style="margin-top: 12px">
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
          </div>

          <hr class="clean-divider" />

          <!-- 在线登录设备与会话管理 -->
          <div>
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
          </div>
        </div>
      </div>
    </div>

    <!-- ==================== 弹窗 1：编辑账号基础信息与头像样式 ==================== -->
    <div v-if="showBasicEditModal && currentAccount && currentProfile" class="p-modal-mask" @click.self="showBasicEditModal = false">
      <div class="p-modal-card crm-card" role="dialog" aria-modal="true" aria-label="编辑账号信息">
        <div class="p-modal-head">
          <h4>编辑账号基础信息与头像</h4>
          <button type="button" class="icon-close-btn" @click="showBasicEditModal = false">
            <X :size="15" />
          </button>
        </div>
        <div class="p-modal-body">
          <div class="avatar-edit-line">
            <div class="avatar-circle" :style="currentAvatarStyle">
              <img v-if="currentProfile.avatarDataUrl" :src="currentProfile.avatarDataUrl" :alt="currentAccount.name" class="avatar-photo" />
              <span v-else class="avatar-monogram">{{ getAccountAvatarDisplay(currentAccount.id).avatarText }}</span>
            </div>
            <div class="avatar-edit-actions">
              <div class="btn-pair">
                <button type="button" class="crm-btn crm-btn-outline crm-btn-sm" @click="triggerAvatarUpload">
                  <Camera :size="13" /> 上传图片头像
                </button>
                <button
                  v-if="currentProfile.avatarDataUrl"
                  type="button"
                  class="crm-btn crm-btn-outline crm-btn-sm"
                  @click="clearUploadedAvatar"
                >
                  <RotateCcw :size="13" /> 恢复文字头像
                </button>
              </div>
              <div class="theme-dots">
                <button
                  v-for="th in avatarThemes"
                  :key="th.key"
                  type="button"
                  class="theme-dot-btn"
                  :class="{ active: !currentProfile.avatarDataUrl && currentProfile.avatarTheme === th.key }"
                  :style="{ backgroundColor: th.bg, borderColor: th.fg, color: th.fg }"
                  :title="`切换${th.label}头像配色`"
                  @click="selectAvatarTheme(th.key)"
                >
                  {{ th.label.slice(0, 1) }}
                </button>
              </div>
            </div>
          </div>

          <label class="field-item">
            <span>文字头像简称（1~2 字符）</span>
            <input v-model="basicEditForm.avatarText" maxlength="2" class="crm-input" aria-label="文字头像简称" />
          </label>

          <label class="field-item">
            <span>手机号码 *</span>
            <input v-model="basicEditForm.phone" class="crm-input tabular-nums" placeholder="如：+86 138-0013-8001" />
          </label>
        </div>
        <div class="p-modal-foot">
          <button type="button" class="crm-btn crm-btn-outline" @click="showBasicEditModal = false">取消</button>
          <button type="button" class="crm-btn crm-btn-primary" @click="saveBasicAccountEdit">保存修改</button>
        </div>
      </div>
    </div>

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

    <!-- ==================== 弹窗 3：编辑对外信息与社媒名片（对应右侧「对外信息 ✎」） ==================== -->
    <div v-if="showPublicInfoModal" class="p-modal-mask" @click.self="showPublicInfoModal = false">
      <div class="p-modal-card p-modal-wide crm-card" role="dialog" aria-modal="true" aria-label="编辑对外信息">
        <div class="p-modal-head">
          <h4>编辑对外信息与外贸社媒链接</h4>
          <button type="button" class="icon-close-btn" @click="showPublicInfoModal = false">
            <X :size="15" />
          </button>
        </div>
        <div class="p-modal-body form-grid-2">
          <label class="field-item">
            <span>对外展示邮箱</span>
            <input v-model="publicForm.publicEmail" type="email" class="crm-input" placeholder="如：name@sunshinescrap.com" />
          </label>
          <label class="field-item">
            <span>对外办公电话 / 直线</span>
            <input v-model="publicForm.officePhone" class="crm-input tabular-nums" placeholder="如：0574-8790-8001" />
          </label>
          <label class="field-item">
            <span>传真号码 (Fax)</span>
            <input v-model="publicForm.faxNumber" class="crm-input tabular-nums" placeholder="选填，如：0574-8790-8009" />
          </label>
          <label class="field-item">
            <span>WhatsApp 号码 / 直连链接</span>
            <input v-model="publicForm.whatsapp" class="crm-input tabular-nums" placeholder="如：+86 138 0013 8001" />
          </label>
          <label class="field-item">
            <span>LinkedIn 个人主页 URL</span>
            <input v-model="publicForm.linkedin" class="crm-input" placeholder="https://www.linkedin.com/in/..." />
          </label>
          <label class="field-item">
            <span>Telegram / Skype 商务号</span>
            <input v-model="publicForm.telegram" class="crm-input" placeholder="如：@sunshine_scrap" />
          </label>
          <label class="field-item">
            <span>对外英文名 (English Name)</span>
            <input v-model="publicForm.englishName" class="crm-input" placeholder="如：Allan Liu" />
          </label>
          <label class="field-item">
            <span>对外英文头衔 (Title)</span>
            <input v-model="publicForm.jobTitleEn" class="crm-input" placeholder="如：General Manager" />
          </label>
          <label class="field-item full-span">
            <span>联系地址</span>
            <input v-model="publicForm.officeLocation" class="crm-input" placeholder="如：浙江宁波 · 正阳信息总部大厦" />
          </label>
          <label class="field-item full-span">
            <span>其他信息（负责再生品类 / 业务简介）</span>
            <textarea v-model="publicForm.bioNote" rows="2" class="crm-textarea" placeholder="如：负责欧美再生铜铝与再生塑料大客户合作..." />
          </label>
        </div>
        <div class="p-modal-foot">
          <button type="button" class="crm-btn crm-btn-outline" @click="showPublicInfoModal = false">取消</button>
          <button type="button" class="crm-btn crm-btn-primary" @click="savePublicInfoModal">保存对外信息</button>
        </div>
      </div>
    </div>

    <!-- ==================== 弹窗 4：修改登录密码 ==================== -->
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
          <p class="modal-sub-note">修改成功后，系统将自动强制下线除本机外的其他全部登录设备。</p>
        </div>
        <div class="p-modal-foot">
          <button type="button" class="crm-btn crm-btn-outline" @click="showPwdModal = false">取消</button>
          <button type="button" class="crm-btn crm-btn-primary" @click="handleChangePassword">确认修改密码</button>
        </div>
      </div>
    </div>

    <!-- ==================== 弹窗 5：SUNSHINE 国际站后台账号绑定 ==================== -->
    <div v-if="showPlatformBindModal" class="p-modal-mask" @click.self="showPlatformBindModal = false">
      <div class="p-modal-card crm-card" role="dialog" aria-modal="true" aria-label="绑定国际站账号">
        <div class="p-modal-head">
          <h4>绑定 SUNSHINE 国际站后台运营账号</h4>
          <button type="button" class="icon-close-btn" @click="showPlatformBindModal = false">
            <X :size="15" />
          </button>
        </div>
        <div class="p-modal-body">
          <label class="field-item">
            <span>国际站后台账号 / 运营工号（清空保存即可解绑）</span>
            <input v-model="platformAccInput" class="crm-input" placeholder="如：SUNSHINE-OP-001" />
          </label>
        </div>
        <div class="p-modal-foot">
          <button type="button" class="crm-btn crm-btn-outline" @click="showPlatformBindModal = false">取消</button>
          <button type="button" class="crm-btn crm-btn-primary" @click="savePlatformAccountBind">保存绑定</button>
        </div>
      </div>
    </div>

    <!-- ==================== 弹窗 6：微信账号绑定 ==================== -->
    <div v-if="showWechatBindModal" class="p-modal-mask" @click.self="showWechatBindModal = false">
      <div class="p-modal-card crm-card" role="dialog" aria-modal="true" aria-label="绑定微信账号">
        <div class="p-modal-head">
          <h4>绑定个人商务微信</h4>
          <button type="button" class="icon-close-btn" @click="showWechatBindModal = false">
            <X :size="15" />
          </button>
        </div>
        <div class="p-modal-body">
          <label class="field-item">
            <span>微信号（清空保存即可解除绑定）</span>
            <input v-model="wechatInput" class="crm-input" placeholder="如：Sunshine_Allan" />
          </label>
        </div>
        <div class="p-modal-foot">
          <button type="button" class="crm-btn crm-btn-outline" @click="showWechatBindModal = false">取消</button>
          <button type="button" class="crm-btn crm-btn-primary" @click="saveWechatBind">确认保存</button>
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
.personal-host {
  display: flex;
  flex-direction: column;
  min-height: 100%;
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
  background: var(--crm-bg-subtle);
}

.msub-item.active {
  background: var(--crm-brand-soft);
  color: var(--crm-brand-active);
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

/* ==================== 参照上传截图的「中间账号信息 + 右侧对外信息」双栏排布 ==================== */
.account-split-layout {
  display: flex;
  align-items: stretch;
  flex: 1;
  min-width: 0;
}

.account-center-col {
  flex: 1;
  min-width: 0;
  padding: 24px 32px 32px 28px;
}

.public-right-col {
  width: 314px;
  flex-shrink: 0;
  border-left: 1px solid var(--crm-divider);
  padding: 24px 24px 32px;
  background: #ffffff;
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
  color: var(--crm-ink);
}

.sec-bar-title h3 {
  font-size: 15px;
  font-weight: 650;
  color: var(--crm-ink);
}

.action-link-btn {
  border: 0;
  background: none;
  padding: 2px 4px;
  font-size: 13px;
  color: var(--crm-brand-active);
  cursor: pointer;
  white-space: nowrap;
}

.action-link-btn:hover {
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
  color: var(--crm-ink);
}

.code-pill {
  font-family: var(--crm-font-mono);
  font-size: 11px;
  padding: 2px 6px;
  border-radius: 4px;
  background: var(--crm-bg-hover);
  color: var(--crm-text-secondary);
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
  color: var(--crm-text-muted);
}

.kv-val {
  flex: 1;
  min-width: 0;
  color: var(--crm-ink);
  word-break: break-word;
}

.dept-two-lines {
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.dept-path {
  color: var(--crm-text-secondary);
}

.clean-divider {
  border: 0;
  border-top: 1px solid var(--crm-divider);
  margin: 22px 0;
}

/* 平台国际站绑定折叠块 */
.platform-bind-section {
  display: flex;
  flex-direction: column;
  gap: 12px;
  margin-bottom: 18px;
}

.bind-row-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
}

.collapse-platform-trigger {
  border: 0;
  background: none;
  padding: 0;
  display: inline-flex;
  align-items: center;
  gap: 7px;
  font-size: 13.5px;
  color: var(--crm-ink);
  cursor: pointer;
}

.plat-chev {
  color: var(--crm-text-muted);
  transition: transform 0.16s;
}

.plat-chev.folded {
  transform: rotate(-90deg);
}

.sun-mini-mark {
  width: 18px;
  height: 18px;
  border-radius: 4px;
  background: var(--crm-brand-soft);
  border: 1px solid var(--crm-brand-border);
  color: var(--crm-brand-active);
  font-size: 11px;
  font-weight: 800;
  display: inline-flex;
  align-items: center;
  justify-content: center;
}

.muted-q-icon {
  color: var(--crm-text-subtle);
}

.platform-status-box {
  padding: 18px 16px;
  border-radius: 6px;
  background: #f5f7f9;
  text-align: center;
  font-size: 13px;
}

.unbound-placeholder {
  color: var(--crm-text-subtle);
}

.bound-plat-text {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  color: var(--crm-teal);
}

/* 密码、微信、安全登录等设置行 */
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
  color: var(--crm-text-secondary);
  flex-shrink: 0;
}

.s-row-left strong {
  font-weight: 600;
  color: var(--crm-ink);
}

.s-muted-note {
  font-size: 12px;
  color: var(--crm-text-muted);
}

.pwd-mask {
  color: var(--crm-text-secondary);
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
  color: var(--crm-text-subtle);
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
  color: var(--crm-text-secondary);
}

.mini-select {
  height: 28px;
  padding: 0 8px;
  border-radius: 6px;
  border: 1px solid var(--crm-border-strong);
  background: #ffffff;
  font-size: 12px;
  color: var(--crm-ink);
}

.sub-inline-link {
  border: 0;
  background: none;
  padding: 0;
  display: inline-flex;
  align-items: center;
  gap: 4px;
  font-size: 12px;
  color: var(--crm-brand-active);
  cursor: pointer;
}

.sub-inline-link:hover {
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

/* 右侧「对外信息」栏 */
.icon-edit-pen {
  border: 0;
  background: none;
  padding: 3px;
  color: var(--crm-brand-active);
  cursor: pointer;
  display: inline-flex;
  align-items: center;
  border-radius: 4px;
}

.icon-edit-pen:hover {
  background: var(--crm-brand-soft);
}

.copy-mini-btn {
  border: 1px solid var(--crm-border);
  background: var(--crm-bg-subtle);
  padding: 3px 8px;
  border-radius: 5px;
  font-size: 11.5px;
  color: var(--crm-text-secondary);
  display: inline-flex;
  align-items: center;
  gap: 4px;
  cursor: pointer;
}

.copy-mini-btn:hover {
  border-color: var(--crm-brand-border);
  color: var(--crm-brand-active);
}

.pub-kv-list {
  display: flex;
  flex-direction: column;
  gap: 15px;
}

.pub-kv-row {
  display: flex;
  align-items: flex-start;
  gap: 12px;
  font-size: 13px;
  line-height: 1.55;
}

.pub-label {
  width: 60px;
  flex-shrink: 0;
  color: var(--crm-text-muted);
}

.pub-val {
  flex: 1;
  min-width: 0;
  color: var(--crm-ink);
  word-break: break-word;
}

.pub-val.empty {
  color: var(--crm-text-subtle);
}

.pub-social-stack {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.pub-social-link {
  display: inline-flex;
  align-items: center;
  gap: 3px;
  color: var(--crm-brand-active);
  text-decoration: none;
  word-break: break-all;
}

.pub-social-link:hover {
  text-decoration: underline;
}

/* ==================== 其他 3 个子页面（消息通知 / 语言时区 / 邮箱会话） ==================== */
.subpage-sheet {
  padding: 24px 28px 32px;
  display: flex;
  flex-direction: column;
  gap: 18px;
}

.subpage-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 14px;
  flex-wrap: wrap;
  margin-bottom: 4px;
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
  color: var(--crm-ink);
}

.subpage-head p {
  margin-top: 4px;
  font-size: 12.5px;
  color: var(--crm-text-muted);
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
  border: 1px solid var(--crm-border);
  background: var(--crm-bg-subtle);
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

.sec-email-list,
.session-list {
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

.avatar-edit-line {
  display: flex;
  align-items: center;
  gap: 14px;
}

.avatar-edit-actions {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.btn-pair {
  display: flex;
  gap: 6px;
  flex-wrap: wrap;
}

.theme-dots {
  display: inline-flex;
  align-items: center;
  gap: 6px;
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

@media (max-width: 980px) {
  .account-split-layout {
    flex-direction: column;
  }

  .public-right-col {
    width: 100%;
    border-left: 0;
    border-top: 1px solid var(--crm-divider);
  }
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
</style>
