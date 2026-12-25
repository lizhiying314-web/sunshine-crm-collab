<script setup lang="ts">
import { reactive, ref } from 'vue'
import { notifyToast } from '../../../shared/crmSharedStore'
import type { AdminAccountItem, AvatarThemeKey } from '../adminTypes'
import { useAdminState, updateUnifiedAccountProfile } from '../useAdminState'
import { useModalEsc } from '../useModalEsc'

const props = defineProps<{ account: AdminAccountItem; manage?: boolean; detail?: boolean }>()
const emit = defineEmits<{ close: [] }>()
const { adminState, ensurePersonalProfile } = useAdminState()
const account = props.account
const profile = ensurePersonalProfile(account.id)
const form = reactive({
  ...account, avatarTheme: profile.avatarTheme, avatarText: profile.avatarText,
  avatarDataUrl: profile.avatarDataUrl,
})
const colors: Record<AvatarThemeKey, string> = {
  brand: '#292524', teal: '#0f766e', navy: '#2c4c7e', amber: '#996019', rose: '#be3452', slate: '#44546a',
}
const roles = { admin: '系统管理员', manager: '业务组长', sales: '业务员', auditor: '审核专员' }
const loading = ref(false)
async function loadAvatar(event: Event) {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  input.value = ''
  if (!file) return
  if (!['image/png','image/webp','image/jpeg'].includes(file.type) || file.size > 3 * 1024 * 1024)
    return notifyToast('请选择 3 MB 以内的 PNG、JPEG 或 WebP 图片', 'warning')
  loading.value = true
  try {
    const image = await createImageBitmap(file)
    const size = Math.min(image.width, image.height)
    const canvas = document.createElement('canvas')
    canvas.width = canvas.height = 192
    canvas.getContext('2d')!.drawImage(image, (image.width-size)/2, (image.height-size)/2, size, size, 0, 0, 192, 192)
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
  if (form.name !== account.name && form.avatarText === account.name[0]) form.avatarText = form.name.trim()[0]
  const result = updateUnifiedAccountProfile(account.id, form, props.manage)
  notifyToast(result.message, result.ok ? 'success' : 'warning')
  if (result.ok) emit('close')
}
useModalEsc([() => { emit('close'); return true }])
</script>

<template>
  <Teleport to="body">
    <div class="modal-backdrop editor" @click.self="emit('close')">
      <form class="crm-card" role="dialog" aria-modal="true" @submit.prevent="save">
        <header><h3>{{ detail ? '账号详细信息' : '编辑账号信息' }}</h3><span>{{ account.staffCode }}</span></header>
        <div class="portrait">
          <img v-if="form.avatarDataUrl" :src="form.avatarDataUrl" alt="头像" />
          <strong v-else :style="{background: colors[form.avatarTheme]}">{{ form.avatarText || form.name[0] }}</strong>
          <template v-if="!detail">
            <label class="crm-btn crm-btn-outline">上传头像<input hidden type="file" accept="image/png,image/jpeg,image/webp" @change="loadAvatar" /></label>
            <button v-if="form.avatarDataUrl" class="crm-btn crm-btn-soft" type="button" @click="form.avatarDataUrl = ''">移除图片</button>
            <template v-else>
              <input v-model="form.avatarText" aria-label="头像文字" class="crm-input" maxlength="2" />
              <button v-for="(color,key) in colors" :key="key" type="button" class="swatch" :aria-label="'头像颜色 '+key" :aria-pressed="form.avatarTheme === key" :style="{background: color}" @click="form.avatarTheme = key" />
            </template>
          </template>
          <span v-else>{{ account.status === 'active' ? '正常启用' : '已停用' }} · 上次登录 {{ account.lastLoginAt }}</span>
        </div>
        <fieldset :disabled="detail">
          <label>中文姓名<input v-model.trim="form.name" required class="crm-input" /></label>
          <label>英文姓名<input v-model.trim="form.englishName" required class="crm-input" /></label>
          <label>登录邮箱<input v-model.trim="form.email" :readonly="!manage" required type="email" class="crm-input" /></label>
          <label>手机号<input v-model.trim="form.phone" required type="tel" class="crm-input" /></label>
          <label>所属部门<select v-model="form.department" :disabled="!manage" class="crm-select">
            <option v-for="dept in adminState.departments" :key="dept.id" :disabled="dept.status === 'disabled'">{{ dept.deptName }}</option>
          </select></label>
          <label>岗位角色<select v-model="form.role" :disabled="!manage || account.id === 'staff-liu'" class="crm-select" @change="form.roleLabel = roles[form.role]">
            <option v-for="(label,key) in roles" :key="key" :value="key">{{ label }}</option>
          </select></label>
          <label>职位<input v-model.trim="form.roleLabel" :readonly="!manage" required class="crm-input" /></label>
          <label>业务组<input v-model.trim="form.groupName" :readonly="!manage" class="crm-input" /></label>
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
.editor { position:fixed; inset:0; background:#10203c66; z-index:5000; display:grid; place-items:center }
form { width:min(610px,94vw); padding:24px; max-height:92vh; overflow:auto; background:white }
fieldset { border:none; margin:0; padding:0; display:grid; grid-template-columns:repeat(2,minmax(0,1fr)); gap:16px }
fieldset label { display:grid; gap:6px; font-size:13px }
header,footer,.portrait { display:flex; align-items:center; gap:10px; flex-wrap:wrap }
header { justify-content:space-between }
footer { margin-top:24px; justify-content:flex-end }
.portrait { margin:20px 0; font-size:13px }
.portrait input { width:64px }
img,strong { width:60px; height:60px; border-radius:50%; display:grid; place-items:center; color:white; font-size:20px }
.swatch { width:20px; height:20px; border:2px solid white; border-radius:50%; cursor:pointer }
.swatch[aria-pressed=true] { outline:1px solid #334155 }
</style>
