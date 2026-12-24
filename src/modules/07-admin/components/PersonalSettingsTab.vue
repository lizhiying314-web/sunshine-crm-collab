<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue'
import {
  AlertTriangle,
  Camera,
  CheckCircle2,
  Copy,
  ExternalLink,
  Globe,
  KeyRound,
  Laptop,
  Link2,
  Lock,
  LogOut,
  Mail,
  MessageSquare,
  Phone,
  Plus,
  RotateCcw,
  Save,
  ShieldCheck,
  Smartphone,
  Trash2,
  User,
  X,
} from 'lucide-vue-next'
import { formatNowTimestamp, notifyToast, useCrmStore } from '../../../shared/crmSharedStore'
import type { AvatarThemeKey } from '../adminTypes'
import {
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

const currentAccount = computed(() => {
  const uid = store.currentUser.value.id
  return (
    adminState.accounts.find((a) => a.id === uid) ||
    adminState.accounts.find((a) => a.name === store.currentUser.value.name) ||
    adminState.accounts[0]
  )
})

const currentProfile = computed(() => ensurePersonalProfile(currentAccount.value.id))

const avatarThemes: { key: AvatarThemeKey; label: string; bg: string; fg: string; border: string }[] = [
  { key: 'brand', label: '暖阳橙', bg: '#FFF5EC', fg: '#B94A0C', border: '#F2D6BE' },
  { key: 'teal', label: '青松绿', bg: '#EDF7F4', fg: '#0F766E', border: '#CDE6DF' },
  { key: 'navy', label: '深海蓝', bg: '#EFF4FA', fg: '#2C4C7E', border: '#CBD9EC' },
  { key: 'amber', label: '琥珀金', bg: '#FCF6E9', fg: '#996019', border: '#EFE0BD' },
  { key: 'rose', label: '珊瑚红', bg: '#FDF1EF', fg: '#BF413B', border: '#F3CECA' },
  { key: 'slate', label: '岩石灰', bg: '#F0F4F7', fg: '#44546A', border: '#D9DFE7' },
]

const currentAvatarStyle = computed(() => {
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
  () => currentAccount.value.id,
  () => {
    syncFormsFromCurrentAccount()
  },
  { immediate: true }
)

function triggerAvatarUpload() {
  fileInputRef.value?.click()
}

function handleAvatarFileChange(ev: Event) {
  const input = ev.target as HTMLInputElement
  const file = input.files?.[0]
  if (!file) return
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
        currentProfile.value.avatarDataUrl = rawUrl
      } else {
        const minSide = Math.min(img.width, img.height)
        const sx = (img.width - minSide) / 2
        const sy = (img.height - minSide) / 2
        ctx.drawImage(img, sx, sy, minSide, minSide, 0, 0, size, size)
        currentProfile.value.avatarDataUrl = canvas.toDataURL('image/jpeg', 0.86)
      }
      currentProfile.value.updatedAt = formatNowTimestamp()
      appendAuditLog({
        actionCategory: '部门与账号管理',
        targetLabel: `${currentAccount.value.name} (${currentAccount.value.staffCode})`,
        summary: '更新个人自定义头像图片',
      })
      notifyToast('个人头像已上传并实时保存！')
    }
    img.src = rawUrl
  }
  reader.readAsDataURL(file)
  input.value = ''
}

function selectAvatarTheme(theme: AvatarThemeKey) {
  currentProfile.value.avatarTheme = theme
  currentProfile.value.avatarDataUrl = ''
  currentProfile.value.updatedAt = formatNowTimestamp()
}

function saveAvatarText() {
  const txt = customAvatarText.value.trim().slice(0, 2) || currentAccount.value.name.slice(0, 1)
  customAvatarText.value = txt
  currentProfile.value.avatarText = txt
  currentProfile.value.avatarDataUrl = ''
  currentProfile.value.updatedAt = formatNowTimestamp()
  notifyToast('已更新文字头像显示')
}

function clearUploadedAvatar() {
  currentProfile.value.avatarDataUrl = ''
  currentProfile.value.updatedAt = formatNowTimestamp()
  notifyToast('已恢复默认配色文字头像', 'info')
}

async function copyBusinessCard() {
  const acc = currentAccount.value
  const prof = currentProfile.value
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

// ==================== 2. 联系方式保存 ====================
function handleSaveContactProfile() {
  if (!contactForm.phone.trim()) {
    notifyToast('请填写手机号码以便接收业务紧急提醒', 'warning')
    return
  }
  const acc = currentAccount.value
  const prof = currentProfile.value
  acc.phone = contactForm.phone.trim()
  prof.englishName = contactForm.englishName.trim()
  prof.jobTitleEn = contactForm.jobTitleEn.trim()
  prof.officePhone = contactForm.officePhone.trim()
  prof.backupContact = contactForm.backupContact.trim()
  prof.officeLocation = contactForm.officeLocation.trim()
  prof.bioNote = contactForm.bioNote.trim()
  prof.updatedAt = formatNowTimestamp()

  appendAuditLog({
    actionCategory: '部门与账号管理',
    targetLabel: `${acc.name} (${acc.staffCode})`,
    summary: `更新个人联系方式与对外名片资料（手机：${acc.phone}）`,
  })
  notifyToast('个人资料与联系方式已保存，并已同步至员工账号档案！')
}

// ==================== 3. 邮箱绑定管理 ====================
const showChangePrimaryBox = ref(false)
const nextPrimaryEmail = ref('')
const primarySentCode = ref('')
const primaryInputCode = ref('')

function sendPrimaryVerifyCode() {
  const mail = nextPrimaryEmail.value.trim().toLowerCase()
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(mail)) {
    notifyToast('请输入格式正确的企业邮箱地址', 'warning')
    return
  }
  if (
    adminState.accounts.some(
      (a) => a.id !== currentAccount.value.id && a.email.toLowerCase() === mail
    )
  ) {
    notifyToast('该邮箱已被平台其他员工账号占用，请更换邮箱', 'warning')
    return
  }
  const code = String(Math.floor(100000 + Math.random() * 900000))
  primarySentCode.value = code
  notifyToast(`测试环境模拟发信：验证码 ${code} 已发送至 ${mail}`, 'info')
}

function confirmChangePrimaryEmail() {
  const mail = nextPrimaryEmail.value.trim().toLowerCase()
  if (!primarySentCode.value) {
    notifyToast('请先点击发送邮箱验证码', 'warning')
    return
  }
  if (primaryInputCode.value.trim() !== primarySentCode.value) {
    notifyToast('邮箱验证码不正确，请核对 6 位数字', 'warning')
    return
  }
  if (
    adminState.accounts.some(
      (a) => a.id !== currentAccount.value.id && a.email.toLowerCase() === mail
    )
  ) {
    notifyToast('该邮箱已被其他员工账号绑定', 'warning')
    return
  }
  const oldMail = currentAccount.value.email
  currentAccount.value.email = mail
  currentProfile.value.primaryEmailVerified = true
  currentProfile.value.updatedAt = formatNowTimestamp()

  appendAuditLog({
    actionCategory: '部门与账号管理',
    riskLevel: 'sensitive',
    targetLabel: `${currentAccount.value.name} (${currentAccount.value.staffCode})`,
    summary: `改绑主登录企业邮箱：${oldMail} → ${mail}`,
    beforeSnapshot: oldMail,
    afterSnapshot: mail,
  })
  showChangePrimaryBox.value = false
  nextPrimaryEmail.value = ''
  primarySentCode.value = ''
  primaryInputCode.value = ''
  notifyToast(`主登录邮箱已成功改绑为 ${mail}，下次可用新邮箱登录！`)
}

const showAddSecondaryForm = ref(false)
const secEmailForm = reactive({
  email: '',
  label: '外贸业务发信邮箱',
  sentCode: '',
  inputCode: '',
})

function sendSecondaryVerifyCode() {
  const mail = secEmailForm.email.trim().toLowerCase()
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(mail)) {
    notifyToast('请输入有效的备用邮箱地址', 'warning')
    return
  }
  if (
    mail === currentAccount.value.email.toLowerCase() ||
    currentProfile.value.secondaryEmails.some((e) => e.email.toLowerCase() === mail)
  ) {
    notifyToast('该邮箱已在您的绑定列表中', 'warning')
    return
  }
  const code = String(Math.floor(100000 + Math.random() * 900000))
  secEmailForm.sentCode = code
  notifyToast(`测试环境模拟发信：验证码 ${code} 已发送至 ${mail}`, 'info')
}

function confirmBindSecondaryEmail() {
  const mail = secEmailForm.email.trim().toLowerCase()
  if (!secEmailForm.sentCode) {
    notifyToast('请先获取备用邮箱验证码', 'warning')
    return
  }
  if (secEmailForm.inputCode.trim() !== secEmailForm.sentCode) {
    notifyToast('验证码不匹配，请重新核对', 'warning')
    return
  }
  currentProfile.value.secondaryEmails.push({
    id: `sec-${Date.now()}`,
    email: mail,
    label: secEmailForm.label.trim() || '备用业务邮箱',
    verified: true,
    boundAt: formatNowTimestamp(),
  })
  currentProfile.value.updatedAt = formatNowTimestamp()
  appendAuditLog({
    actionCategory: '部门与账号管理',
    targetLabel: `${currentAccount.value.name} (${currentAccount.value.staffCode})`,
    summary: `新增绑定备用邮箱：${mail}（${secEmailForm.label}）`,
  })
  secEmailForm.email = ''
  secEmailForm.sentCode = ''
  secEmailForm.inputCode = ''
  showAddSecondaryForm.value = false
  notifyToast(`已成功验证并绑定邮箱 ${mail}！`)
}

function unbindSecondaryEmail(id: string, email: string) {
  currentProfile.value.secondaryEmails = currentProfile.value.secondaryEmails.filter(
    (item) => item.id !== id
  )
  currentProfile.value.updatedAt = formatNowTimestamp()
  appendAuditLog({
    actionCategory: '部门与账号管理',
    targetLabel: `${currentAccount.value.name} (${currentAccount.value.staffCode})`,
    summary: `解除绑定备用邮箱：${email}`,
  })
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
  const li = socialForm.linkedin.trim()
  if (li && !/^https?:\/\//i.test(li)) {
    notifyToast('LinkedIn 主页链接请以 https:// 开头', 'warning')
    return
  }
  currentProfile.value.socialLinks = {
    whatsapp: socialForm.whatsapp.trim(),
    linkedin: li,
    wechat: socialForm.wechat.trim(),
    telegram: socialForm.telegram.trim(),
    skype: socialForm.skype.trim(),
  }
  currentProfile.value.updatedAt = formatNowTimestamp()
  appendAuditLog({
    actionCategory: '部门与账号管理',
    targetLabel: `${currentAccount.value.name} (${currentAccount.value.staffCode})`,
    summary: '更新个人外贸社媒与即时通讯链接（WhatsApp / LinkedIn / 微信等）',
  })
  notifyToast('社媒与外贸即时通讯链接已保存！')
}

// ==================== 5. 账号安全与登录会话管理 ====================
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
  prof.passwordPlain = pwdForm.newPassword
  prof.passwordUpdatedAt = now
  prof.mustChangePassword = false
  prof.updatedAt = now

  pwdForm.oldPassword = ''
  pwdForm.newPassword = ''
  pwdForm.confirmPassword = ''

  appendAuditLog({
    actionCategory: '部门与账号管理',
    riskLevel: 'sensitive',
    targetLabel: `${currentAccount.value.name} (${currentAccount.value.staffCode})`,
    summary: '员工自主修改个人登录密码，新密码已同步至平台登录鉴权中心',
  })
  notifyToast('密码修改成功！下次在【平台登录页】登录请使用新密码。')
}

function handleToggleTwoFactor() {
  const prof = currentProfile.value
  prof.twoFactorEnabled = !prof.twoFactorEnabled
  prof.updatedAt = formatNowTimestamp()
  appendAuditLog({
    actionCategory: '部门与账号管理',
    riskLevel: 'sensitive',
    targetLabel: `${currentAccount.value.name} (${currentAccount.value.staffCode})`,
    summary: `${prof.twoFactorEnabled ? '开启' : '关闭'}个人登录双因素安全验证（2FA）`,
  })
  notifyToast(
    prof.twoFactorEnabled
      ? '已开启登录二次验证保护！'
      : '已关闭登录二次验证',
    prof.twoFactorEnabled ? 'success' : 'info'
  )
}

function revokeDeviceSession(sessionId: string, deviceLabel: string) {
  currentProfile.value.sessions = currentProfile.value.sessions.filter((s) => s.id !== sessionId)
  currentProfile.value.updatedAt = formatNowTimestamp()
  appendAuditLog({
    actionCategory: '部门与账号管理',
    targetLabel: `${currentAccount.value.name} (${currentAccount.value.staffCode})`,
    summary: `强制下线登录终端会话：${deviceLabel}`,
  })
  notifyToast(`已强制下线设备：${deviceLabel}`, 'info')
}

function revokeAllOtherSessions() {
  const others = currentProfile.value.sessions.filter((s) => !s.isCurrent)
  if (!others.length) {
    notifyToast('当前没有其他在线设备会话', 'info')
    return
  }
  currentProfile.value.sessions = currentProfile.value.sessions.filter((s) => s.isCurrent)
  currentProfile.value.updatedAt = formatNowTimestamp()
  appendAuditLog({
    actionCategory: '部门与账号管理',
    riskLevel: 'sensitive',
    targetLabel: `${currentAccount.value.name} (${currentAccount.value.staffCode})`,
    summary: `一键强制下线除本机外的其余 ${others.length} 个登录设备会话`,
  })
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
      <span>管理员近期重置了您的临时登录密码，请尽快前往【账号安全与会话】设置新的个人专属密码。</span>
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
          <p>手机号修改后将实时同步至员工账号目录；对外英文名与头衔将用于生成海外客户沟通名片。</p>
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
            placeholder="如：138-0013-8001"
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
          <p>主登录邮箱用于系统登录鉴权与安全找回；备用邮箱可用于外贸展会回执、客户询盘抄送及异常通知。</p>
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

      <!-- 更换主登录邮箱内联验证区 -->
      <div v-if="showChangePrimaryBox" class="inline-verify-box">
        <h5>更换主登录企业邮箱（需验证码核验）</h5>
        <div class="verify-inline-grid">
          <input
            v-model="nextPrimaryEmail"
            type="email"
            class="crm-input"
            placeholder="输入新的企业邮箱，如 new.name@sunshinescrap.com"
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
        <p v-if="primarySentCode" class="sim-code-tip tabular-nums">
          测试环境模拟收信验证码：<strong>{{ primarySentCode }}</strong>（填入上方输入框即可完成核验）
        </p>
      </div>

      <!-- 新增绑定备用邮箱内联表单 -->
      <div v-if="showAddSecondaryForm" class="inline-verify-box">
        <h5>新增外贸业务 / 备用通知邮箱绑定</h5>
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
        <p v-if="secEmailForm.sentCode" class="sim-code-tip tabular-nums">
          测试环境模拟收信验证码：<strong>{{ secEmailForm.sentCode }}</strong>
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
              上次密码更新时间：{{ currentProfile.passwordUpdatedAt }} · 修改后【平台登录页】将立即使用新密码校验。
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

      <!-- 双因素安全验证 (2FA) -->
      <section class="crm-card panel-card twofa-card">
        <div class="twofa-left">
          <div>
            <h4>
              <ShieldCheck :size="16" />
              登录双因素验证（2FA 安全保护）
              <span
                class="crm-badge"
                :class="currentProfile.twoFactorEnabled ? 'crm-badge-success' : 'crm-badge-neutral'"
              >
                {{ currentProfile.twoFactorEnabled ? '已开启保护' : '未开启' }}
              </span>
            </h4>
            <p>开启后，在新设备或异地 IP 登录 SUNSHINE CRM 时，需额外核验绑定企业邮箱或身份验证器动态码。</p>
          </div>
        </div>
        <div class="twofa-right">
          <select
            v-model="currentProfile.twoFactorChannel"
            class="crm-select"
            aria-label="二次验证方式"
          >
            <option value="email">企业主邮箱动态验证码</option>
            <option value="authenticator">TOTP 手机身份验证器</option>
          </select>
          <button
            type="button"
            class="crm-btn"
            :class="currentProfile.twoFactorEnabled ? 'crm-btn-outline' : 'crm-btn-teal'"
            @click="handleToggleTwoFactor"
          >
            {{ currentProfile.twoFactorEnabled ? '关闭二次验证' : '开启二次验证' }}
          </button>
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
            <p>如发现非本人操作的异常登录终端，可随时强制该设备下线并及时修改密码。</p>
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

        <div class="session-list">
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
              <span v-else class="current-tag-hint">本机在线中</span>
            </div>
          </div>
        </div>
      </section>
    </div>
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

.twofa-card {
  flex-direction: row;
  align-items: center;
  justify-content: space-between;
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
