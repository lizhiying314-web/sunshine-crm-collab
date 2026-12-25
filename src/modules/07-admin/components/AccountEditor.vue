<script setup lang="ts">
import { computed, reactive, ref } from 'vue'
import { notifyToast } from '../../../shared/crmSharedStore'
import type { AdminAccountItem, AvatarThemeKey } from '../adminTypes'
import { maskPhoneDisplay, updateUnifiedAccountProfile, useAdminState, VERIFY_CODE_TTL_MS } from '../useAdminState'
import { useModalEsc } from '../useModalEsc'

const props = defineProps<{ account: AdminAccountItem; manage?: boolean; detail?: boolean }>()
const emit = defineEmits<{ close: [] }>()
const { adminState, ensurePersonalProfile } = useAdminState()
const account = props.account
const profile = ensurePersonalProfile(account.id)
const form = reactive({
  ...account,
  avatarTheme: profile.avatarTheme,
  avatarText: profile.avatarText,
  avatarDataUrl: profile.avatarDataUrl,
})
const colors: Record<AvatarThemeKey, string> = {
  brand: '#292524', teal: '#0f766e', navy: '#2c4c7e', amber: '#996019', rose: '#be3452', slate: '#44546a',
}
const roles = { admin: '系统管理员', manager: '业务组长', sales: '业务员', auditor: '审核专员' }
const loading = ref(false)

// 个人设置编辑时：更换邮箱或手机号必须通过安全手机验证码核验
const emailChanged = computed(() => form.email.trim().toLowerCase() !== account.email.toLowerCase())
const phoneChanged = computed(() => form.phone.trim() !== account.phone.trim())
const needContactVerify = computed(() => !props.manage && !props.detail && (emailChanged.value || phoneChanged.value))

const verifyInput = ref('')
const verifyTicket = ref<{ code: string; expiresAt: number; targetEmail: string; targetPhone: string } | null>(null)

function sendContactVerifyCode() {
  if (!profile.securityPhoneVerified || !profile.securityPhone) {
    return notifyToast('请先在个人设置中绑定并验证安全手机，再更换邮箱或手机号', 'warning')
  }
  const code = String(Math.floor(100000 + Math.random() * 900000))
  verifyTicket.value = {
    code,
    expiresAt: Date.now() + VERIFY_CODE_TTL_MS,
    targetEmail: form.email.trim().toLowerCase(),
    targetPhone: form.phone.trim(),
  }
  verifyInput.value = ''
  notifyToast(`验证码已发送至安全手机 ${maskPhoneDisplay(profile.securityPhone)}（5 分钟内有效）`, 'info')
}

async function loadAvatar(event: Event) {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  input.value = ''
  if (!file) return
  if (!['image/png', 'image/webp', 'image/jpeg'].includes(file.type) || file.size > 3 * 1024 * 1024)
    return notifyToast('请选择 3 MB 以内的 PNG、JPEG 或 WebP 图片', 'warning')
  loading.value = true
  try {
    const image = await createImageBitmap(file)
    const size = Math.min(image.width, image.height)
    const canvas = document.createElement('canvas')
    canvas.width = canvas.height = 192
    canvas.getContext('2d')!.drawImage(image, (image.width - size) / 2, (image.height - size) / 2, size, size, 0, 0, 192, 192)
    image.close()
    form.avatarDataUrl = canvas.toDataURL('image/webp', 0.88)
  } catch {
    notifyToast('无法读取头像，请重新选择图片', 'warning')
  } finally {
    loading.value = false
  }
}

function save() {
  if (props.detail || loading.value) return
  let verifiedByCode = false
  if (needContactVerify.value) {
    const t = verifyTicket.value
    if (!t || Date.now() > t.expiresAt) {
      return notifyToast('更换邮箱或手机号需先获取有效的安全手机验证码', 'warning')
    }
    if (t.targetEmail !== form.email.trim().toLowerCase() || t.targetPhone !== form.phone.trim()) {
      return notifyToast('邮箱或手机号已变更，请重新获取验证码', 'warning')
    }
    if (verifyInput.value.trim() !== t.code) {
      return notifyToast('验证码不正确，请重新核对', 'warning')
    }
    verifiedByCode = true
  }
  if (form.name !== account.name && form.avatarText === account.name[0]) form.avatarText = form.name.trim()[0]
  const result = updateUnifiedAccountProfile(account.id, form, props.manage, verifiedByCode)
  notifyToast(result.message, result.ok ? 'success' : 'warning')
  if (result.ok) emit('close')
}
useModalEsc([() => { emit('close'); return true }])
</script>

<template>
  <Teleport to="body">
    <div class="modal-backdrop editor" @click.self="emit('close')">
      <form class="crm-card" role="dialog" aria-modal="true" @submit.prevent="save">
        <header>
          <h3>{{ detail ? '成员详细信息' : manage ? '编辑成员信息' : '编辑账号信息' }}</h3>
          <span>{{ account.staffCode }}</span>
        </header>
        <div class="portrait">
          <img v-if="form.avatarDataUrl" :src="form.avatarDataUrl" alt="头像" />
          <strong v-else :style="{ background: colors[form.avatarTheme] }">{{ form.avatarText || form.name[0] }}</strong>
          <template v-if="!detail">
            <label class="crm-btn crm-btn-outline">上传头像<input hidden type="file" accept="image/png,image/jpeg,image/webp" @change="loadAvatar" /></label>
            <button v-if="form.avatarDataUrl" class="crm-btn crm-btn-soft" type="button" @click="form.avatarDataUrl = ''">移除图片</button>
            <template v-else>
              <input v-model="form.avatarText" aria-label="头像文字" class="crm-input" maxlength="2" />
              <button v-for="(color, key) in colors" :key="key" type="button" class="swatch" :aria-label="'头像颜色 ' + key" :aria-pressed="form.avatarTheme === key" :style="{ background: color }" @click="form.avatarTheme = key" />
            </template>
          </template>
          <span v-else>{{ account.status === 'active' ? '正常启用' : '已停用' }} · 上次登录 {{ account.lastLoginAt }}</span>
        </div>
        <fieldset :disabled="detail">
          <label>中文姓名<input v-model.trim="form.name" required class="crm-input" /></label>
          <label>英文姓名<input v-model.trim="form.englishName" required class="crm-input" /></label>
          <label>
            <span>登录邮箱 <em v-if="!manage && !detail" class="hint-tag">更换需验证码</em></span>
            <input v-model.trim="form.email" required type="email" class="crm-input" />
          </label>
          <label>
            <span>手机号 <em v-if="!manage && !detail" class="hint-tag">更换需验证码</em></span>
            <input v-model.trim="form.phone" required type="tel" class="crm-input" />
          </label>

          <!-- 个人设置中修改了邮箱或手机号时，必须先完成安全手机验证码核验 -->
          <div v-if="needContactVerify" class="verify-box">
            <div class="verify-head">
              <strong>身份安全核验</strong>
              <span>更换邮箱/手机号须验证安全手机 {{ maskPhoneDisplay(profile.securityPhone) }}</span>
            </div>
            <div class="verify-row">
              <input v-model="verifyInput" class="crm-input tabular-nums" maxlength="6" placeholder="输入 6 位短信验证码" />
              <button type="button" class="crm-btn crm-btn-soft" @click="sendContactVerifyCode">获取验证码</button>
            </div>
            <p v-if="verifyTicket" class="verify-sim tabular-nums">
              测试环境安全手机验证码：<strong>{{ verifyTicket.code }}</strong>（5 分钟内有效）
            </p>
          </div>

          <label>
            <span>所属部门 <em v-if="!manage && !detail" class="lock-tag">仅管理员可改</em></span>
            <select v-model="form.department" :disabled="!manage" class="crm-select">
              <option v-for="dept in adminState.departments" :key="dept.id" :disabled="dept.status === 'disabled'">{{ dept.deptName }}</option>
            </select>
          </label>
          <label>
            <span>岗位角色 <em v-if="!manage && !detail" class="lock-tag">仅管理员可改</em></span>
            <select v-model="form.role" :disabled="!manage || account.id === 'staff-liu'" class="crm-select" @change="form.roleLabel = roles[form.role]">
              <option v-for="(label, key) in roles" :key="key" :value="key">{{ label }}</option>
            </select>
          </label>
          <label class="span-2">
            <span>职位 <em v-if="!manage && !detail" class="lock-tag">仅管理员可改</em></span>
            <input v-model.trim="form.roleLabel" :readonly="!manage" :disabled="!manage" required class="crm-input" />
          </label>
        </fieldset>
        <footer>
          <button type="button" class="crm-btn crm-btn-outline" @click="emit('close')">{{ detail ? '关闭' : '取消' }}</button>
          <button v-if="!detail" class="crm-btn crm-btn-primary" :disabled="loading">保存修改</button>
        </footer>
      </form>
    </div>
  </Teleport>
</template>

<style scoped>
.editor { position: fixed; inset: 0; z-index: 4100; display: grid; place-items: center; background: #0f172a73; padding: 20px }
form { width: min(560px, 100%); max-height: 92vh; overflow-y: auto; padding: 24px; background: white; display: grid; gap: 18px }
header, footer, .portrait { display: flex; align-items: center; gap: 12px; flex-wrap: wrap }
header { justify-content: space-between }
footer { justify-content: flex-end }
.portrait img, .portrait strong { width: 52px; height: 52px; border-radius: 50%; object-fit: cover; display: grid; place-items: center; color: white; font-size: 20px }
.portrait input { width: 56px; text-align: center }
.swatch { width: 22px; height: 22px; border-radius: 50%; border: 2px solid white; cursor: pointer }
.swatch[aria-pressed='true'] { outline: 2px solid #ed6d1e }
fieldset { border: 0; padding: 0; margin: 0; display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px }
label { display: grid; gap: 5px; font-size: 13px; color: #57534E }
label span { display: flex; align-items: center; justify-content: space-between; gap: 6px }
label.span-2 { grid-column: 1 / -1 }
.hint-tag { font-style: normal; font-size: 11px; color: #D95C12; background: #FFF5EC; padding: 1px 6px; border-radius: 4px }
.lock-tag { font-style: normal; font-size: 11px; color: #78716C; background: #F5F2EC; padding: 1px 6px; border-radius: 4px }
.verify-box { grid-column: 1 / -1; padding: 12px 14px; border-radius: 9px; background: #FAF9F6; border: 1px solid #E5E0D8; display: grid; gap: 8px }
.verify-head { display: flex; justify-content: space-between; align-items: center; gap: 8px; flex-wrap: wrap; font-size: 12px; color: #57534E }
.verify-head strong { color: #1C1917 }
.verify-row { display: flex; gap: 8px }
.verify-row .crm-input { flex: 1 }
.verify-sim { font-size: 12px; color: #0F766E; background: #EDF7F4; padding: 5px 9px; border-radius: 6px; margin: 0 }
input:disabled, select:disabled { background: #F5F2EC; color: #78716C; cursor: not-allowed }
</style>
