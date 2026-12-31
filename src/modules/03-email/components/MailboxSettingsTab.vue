<script setup lang="ts">
import { reactive, ref } from 'vue'
import {
  Activity,
  CheckCircle2,
  Link2Off,
  Pencil,
  Plus,
  Server,
  Star,
  Trash2,
  X,
} from 'lucide-vue-next'
import type { EncryptionType, MailboxAccount, MailProtocol } from '../emailTypes'
import { formatNowTimestamp, notifyToast, useCrmStore } from '../../../shared/crmSharedStore'
import ConfirmDialog from './ConfirmDialog.vue'

interface MailboxFormState {
  label: string
  email: string
  protocol: MailProtocol
  imapHost: string
  imapPort: number
  smtpHost: string
  smtpPort: number
  encryption: EncryptionType
  authMode: MailboxAccount['authMode']
  syncRangeDays: 30 | 90 | 365
  dailySendLimit: number
  customFoldersText: string
}

const props = defineProps<{
  mailboxes: MailboxAccount[]
}>()

const emit = defineEmits<{
  (e: 'addMailbox', account: MailboxAccount): void
  (e: 'updateMailbox', account: MailboxAccount): void
  (e: 'deleteMailbox', id: string): void
  (e: 'setDefault', id: string): void
  (e: 'toggleBind', id: string): void
  (e: 'testConnection', id: string): void
}>()

const store = useCrmStore()

const showAddForm = ref(false)
const editingId = ref<string | null>(null)
const pendingDeleteMb = ref<MailboxAccount | null>(null)

function createDefaultForm(): MailboxFormState {
  return {
    label: '',
    email: '',
    protocol: 'IMAP',
    imapHost: 'imap.exmail.qq.com',
    imapPort: 993,
    smtpHost: 'smtp.exmail.qq.com',
    smtpPort: 465,
    encryption: 'SSL/TLS',
    authMode: 'OAuth2 授权',
    syncRangeDays: 90,
    dailySendLimit: 100,
    customFoldersText: '',
  }
}

const addForm = reactive<MailboxFormState>(createDefaultForm())
const editForm = reactive<MailboxFormState>(createDefaultForm())

function ensureCanManageMailbox(): boolean {
  if (store.currentUser.value.role === 'auditor') {
    notifyToast('权限拦截：审核岗仅查阅审批资料，不可变更邮箱配置', 'warning')
    return false
  }
  return true
}

function toggleAddForm() {
  if (!ensureCanManageMailbox()) return
  editingId.value = null
  if (showAddForm.value) {
    showAddForm.value = false
    return
  }
  Object.assign(addForm, createDefaultForm())
  showAddForm.value = true
}

function cancelAddForm() {
  showAddForm.value = false
  Object.assign(addForm, createDefaultForm())
}

function openEditInline(mb: MailboxAccount) {
  if (!ensureCanManageMailbox()) return
  showAddForm.value = false
  editingId.value = mb.id
  Object.assign(editForm, {
    label: mb.label,
    email: mb.email,
    protocol: mb.protocol,
    imapHost: mb.imapHost,
    imapPort: mb.imapPort,
    smtpHost: mb.smtpHost,
    smtpPort: mb.smtpPort,
    encryption: mb.encryption,
    authMode: mb.authMode,
    syncRangeDays: mb.syncRangeDays,
    dailySendLimit: mb.dailySendLimit,
    customFoldersText: mb.customFolders.join(', '),
  })
}

function cancelEditInline() {
  editingId.value = null
}

function onProtocolChange(target: MailboxFormState) {
  if (target.protocol === 'POP3') {
    target.imapHost = 'pop.exmail.qq.com'
    target.imapPort = 995
  } else {
    target.imapHost = 'imap.exmail.qq.com'
    target.imapPort = 993
  }
}

function parseCustomFolders(text: string): string[] {
  return text
    .split(/[，,]/)
    .map((s) => s.trim())
    .filter(Boolean)
}

function submitAddForm() {
  if (!ensureCanManageMailbox()) return
  if (!addForm.label.trim() || !addForm.email.includes('@')) {
    notifyToast('请填写完整的邮箱名称与有效工作邮箱地址', 'warning')
    return
  }
  const now = formatNowTimestamp()
  const customFolders = addForm.protocol === 'IMAP' ? parseCustomFolders(addForm.customFoldersText) : []
  const created: MailboxAccount = {
    id: `mb-${Date.now()}`,
    label: addForm.label.trim(),
    email: addForm.email.trim(),
    ownerName: store.currentUser.value.name || '单林涛',
    protocol: addForm.protocol,
    imapHost: addForm.imapHost.trim(),
    imapPort: Number(addForm.imapPort) || 993,
    smtpHost: addForm.smtpHost.trim(),
    smtpPort: Number(addForm.smtpPort) || 465,
    encryption: addForm.encryption,
    authMode: addForm.authMode,
    syncRangeDays: addForm.syncRangeDays,
    dailySendLimit: Math.max(1, Number(addForm.dailySendLimit) || 100),
    sentToday: 0,
    isDefaultSend: false,
    status: 'connected',
    customFolders,
    lastSyncedAt: now,
    testStatus: {
      receiveOk: true,
      sendOk: true,
      testedAt: now,
      message: `${addForm.protocol} 收件 + SMTP 发件连通测试通过`,
    },
  }
  emit('addMailbox', created)
  cancelAddForm()
}

function submitEditInline(mb: MailboxAccount) {
  if (!ensureCanManageMailbox()) return
  if (!editForm.label.trim() || !editForm.email.includes('@')) {
    notifyToast('请填写完整的邮箱名称与有效工作邮箱地址', 'warning')
    return
  }
  const now = formatNowTimestamp()
  const customFolders = editForm.protocol === 'IMAP' ? parseCustomFolders(editForm.customFoldersText) : []
  const updated: MailboxAccount = {
    ...mb,
    label: editForm.label.trim(),
    email: editForm.email.trim(),
    protocol: editForm.protocol,
    imapHost: editForm.imapHost.trim(),
    imapPort: Number(editForm.imapPort) || 993,
    smtpHost: editForm.smtpHost.trim(),
    smtpPort: Number(editForm.smtpPort) || 465,
    encryption: editForm.encryption,
    authMode: editForm.authMode,
    syncRangeDays: editForm.syncRangeDays,
    dailySendLimit: Math.max(1, Number(editForm.dailySendLimit) || 100),
    customFolders,
    lastSyncedAt: mb.status === 'connected' ? now : mb.lastSyncedAt,
    testStatus:
      mb.status === 'connected'
        ? {
            receiveOk: true,
            sendOk: true,
            testedAt: now,
            message: `配置已更新：${editForm.protocol} (${editForm.imapHost.trim()}:${Number(editForm.imapPort) || 993}) 与 SMTP 连通正常`,
          }
        : mb.testStatus,
  }
  emit('updateMailbox', updated)
  editingId.value = null
}

function requestDeleteMailbox(mb: MailboxAccount) {
  if (!ensureCanManageMailbox()) return
  pendingDeleteMb.value = mb
}

function confirmDeleteMailbox() {
  if (!pendingDeleteMb.value) return
  const targetId = pendingDeleteMb.value.id
  if (editingId.value === targetId) {
    editingId.value = null
  }
  emit('deleteMailbox', targetId)
  pendingDeleteMb.value = null
}

function handleToggleBind(id: string) {
  if (!ensureCanManageMailbox()) return
  emit('toggleBind', id)
}

function handleSetDefault(id: string) {
  if (!ensureCanManageMailbox()) return
  emit('setDefault', id)
}
</script>

<template>
  <div class="mb-settings">
    <div class="mb-top-bar crm-card">
      <div>
        <h3>多工作邮箱绑定与收发配置</h3>
        <p>优先使用 IMAP 收件 + SMTP 发件，保留 POP3 收件选项；解绑后停止同步，平台永久保留历史原信、正文与附件。</p>
      </div>
      <button class="crm-btn crm-btn-primary" @click="toggleAddForm">
        <Plus :size="15" /> {{ showAddForm ? '收起绑定表单' : '绑定新工作邮箱' }}
      </button>
    </div>

    <!-- 顶部仅用于「绑定新工作邮箱」 -->
    <div v-if="showAddForm" class="crm-card add-form">
      <div class="af-head">
        <div>
          <h4>绑定新工作邮箱</h4>
        </div>
        <button type="button" class="crm-btn crm-btn-outline crm-btn-sm" @click="cancelAddForm">
          <X :size="13" /> 取消
        </button>
      </div>

      <div class="af-grid">
        <label class="af-field">
          <span>邮箱备注名称</span>
          <input v-model="addForm.label" class="crm-input" placeholder="如：北美大客户专线箱" />
        </label>
        <label class="af-field">
          <span>工作邮箱地址</span>
          <input v-model="addForm.email" class="crm-input" placeholder="name@sunshinescrap.com" />
        </label>
        <label class="af-field">
          <span>收件协议（优先 IMAP，保留 POP3）</span>
          <select v-model="addForm.protocol" class="crm-select" @change="onProtocolChange(addForm)">
            <option value="IMAP">IMAP（推荐 · 同步自建目录与已读状态）</option>
            <option value="POP3">POP3（保留选项 · 仅收件箱拉取）</option>
          </select>
        </label>
        <label class="af-field">
          <span>加密与授权方式</span>
          <div class="af-inline">
            <select v-model="addForm.encryption" class="crm-select">
              <option value="SSL/TLS">SSL/TLS</option>
              <option value="STARTTLS">STARTTLS</option>
              <option value="None">无加密</option>
            </select>
            <select v-model="addForm.authMode" class="crm-select">
              <option>OAuth2 授权</option>
              <option>应用专用密码</option>
              <option>账号密码</option>
            </select>
          </div>
        </label>
        <label class="af-field">
          <span>{{ addForm.protocol }} 收件服务器与端口</span>
          <div class="af-inline">
            <input v-model="addForm.imapHost" class="crm-input" />
            <input v-model.number="addForm.imapPort" type="number" class="crm-input port-inp" />
          </div>
        </label>
        <label class="af-field">
          <span>SMTP 发件服务器与端口</span>
          <div class="af-inline">
            <input v-model="addForm.smtpHost" class="crm-input" />
            <input v-model.number="addForm.smtpPort" type="number" class="crm-input port-inp" />
          </div>
        </label>
        <label class="af-field">
          <span>历史同步范围</span>
          <select v-model.number="addForm.syncRangeDays" class="crm-select">
            <option :value="30">最近 30 天</option>
            <option :value="90">最近 90 天</option>
            <option :value="365">最近 365 天</option>
          </select>
        </label>
        <label class="af-field">
          <span>单箱日发信限额（防退信风控）</span>
          <input v-model.number="addForm.dailySendLimit" type="number" min="1" class="crm-input" />
        </label>
        <label v-if="addForm.protocol === 'IMAP'" class="af-field af-field-full">
          <span>IMAP 自建目录（多个目录用英文或中文逗号分隔）</span>
          <input
            v-model="addForm.customFoldersText"
            class="crm-input"
            placeholder="例如：ISRI 报价归档, 重点待跟进"
          />
        </label>
      </div>
      <div class="af-actions">
        <button type="button" class="crm-btn crm-btn-outline" @click="cancelAddForm">取消</button>
        <button type="button" class="crm-btn crm-btn-primary" @click="submitAddForm">
          保存并测试收发连通性
        </button>
      </div>
    </div>

    <div class="mb-cards">
      <article
        v-for="mb in mailboxes"
        :key="mb.id"
        class="crm-card mb-card"
        :class="{ editing: editingId === mb.id }"
      >
        <!-- 原地可编辑模式 -->
        <template v-if="editingId === mb.id">
          <div class="af-head">
            <div>
              <div class="mc-title-row">
                <Pencil :size="15" />
                <h4>编辑邮箱配置</h4>
                <span v-if="mb.isDefaultSend" class="crm-badge crm-badge-brand">
                  <Star :size="11" /> 默认发件账号
                </span>
                <span
                  class="crm-badge"
                  :class="mb.status === 'connected' ? 'crm-badge-teal' : 'crm-badge-warning'"
                >
                  {{ mb.status === 'connected' ? `${mb.protocol} 同步中` : '已解绑（历史永久保留）' }}
                </span>
              </div>
              <p class="af-sub">保存后将保留该邮箱历史邮件与今日已发计数，并刷新收发配置说明。</p>
            </div>
            <div class="mc-ops">
              <button type="button" class="crm-btn crm-btn-outline crm-btn-sm" @click="cancelEditInline">
                <X :size="13" /> 取消
              </button>
              <button type="button" class="crm-btn crm-btn-primary crm-btn-sm" @click="submitEditInline(mb)">
                保存修改
              </button>
            </div>
          </div>

          <div class="af-grid">
            <label class="af-field">
              <span>邮箱备注名称</span>
              <input v-model="editForm.label" class="crm-input" placeholder="如：北美大客户专线箱" />
            </label>
            <label class="af-field">
              <span>工作邮箱地址</span>
              <input v-model="editForm.email" class="crm-input" placeholder="name@sunshinescrap.com" />
            </label>
            <label class="af-field">
              <span>收件协议（优先 IMAP，保留 POP3）</span>
              <select v-model="editForm.protocol" class="crm-select" @change="onProtocolChange(editForm)">
                <option value="IMAP">IMAP（推荐 · 同步自建目录与已读状态）</option>
                <option value="POP3">POP3（保留选项 · 仅收件箱拉取）</option>
              </select>
            </label>
            <label class="af-field">
              <span>加密与授权方式</span>
              <div class="af-inline">
                <select v-model="editForm.encryption" class="crm-select">
                  <option value="SSL/TLS">SSL/TLS</option>
                  <option value="STARTTLS">STARTTLS</option>
                  <option value="None">无加密</option>
                </select>
                <select v-model="editForm.authMode" class="crm-select">
                  <option>OAuth2 授权</option>
                  <option>应用专用密码</option>
                  <option>账号密码</option>
                </select>
              </div>
            </label>
            <label class="af-field">
              <span>{{ editForm.protocol }} 收件服务器与端口</span>
              <div class="af-inline">
                <input v-model="editForm.imapHost" class="crm-input" />
                <input v-model.number="editForm.imapPort" type="number" class="crm-input port-inp" />
              </div>
            </label>
            <label class="af-field">
              <span>SMTP 发件服务器与端口</span>
              <div class="af-inline">
                <input v-model="editForm.smtpHost" class="crm-input" />
                <input v-model.number="editForm.smtpPort" type="number" class="crm-input port-inp" />
              </div>
            </label>
            <label class="af-field">
              <span>历史同步范围</span>
              <select v-model.number="editForm.syncRangeDays" class="crm-select">
                <option :value="30">最近 30 天</option>
                <option :value="90">最近 90 天</option>
                <option :value="365">最近 365 天</option>
              </select>
            </label>
            <label class="af-field">
              <span>单箱日发信限额（防退信风控）</span>
              <input v-model.number="editForm.dailySendLimit" type="number" min="1" class="crm-input" />
            </label>
            <label v-if="editForm.protocol === 'IMAP'" class="af-field af-field-full">
              <span>IMAP 自建目录（多个目录用英文或中文逗号分隔）</span>
              <input
                v-model="editForm.customFoldersText"
                class="crm-input"
                placeholder="例如：ISRI 报价归档, 重点待跟进"
              />
            </label>
          </div>

          <div class="af-actions">
            <button type="button" class="crm-btn crm-btn-outline" @click="cancelEditInline">取消</button>
            <button type="button" class="crm-btn crm-btn-primary" @click="submitEditInline(mb)">
              保存修改
            </button>
          </div>
        </template>

        <!-- 只读展示模式 -->
        <template v-else>
          <div class="mc-head">
            <div>
              <div class="mc-title-row">
                <Server :size="16" />
                <strong>{{ mb.label }}</strong>
                <span v-if="mb.isDefaultSend" class="crm-badge crm-badge-brand">
                  <Star :size="11" /> 默认发件账号
                </span>
                <span
                  class="crm-badge"
                  :class="mb.status === 'connected' ? 'crm-badge-teal' : 'crm-badge-warning'"
                >
                  {{ mb.status === 'connected' ? `${mb.protocol} 同步中` : '已解绑（历史永久保留）' }}
                </span>
              </div>
              <div class="mc-email">{{ mb.email }}</div>
            </div>

            <div class="mc-ops">
              <button
                v-if="mb.status === 'connected' && !mb.isDefaultSend"
                class="crm-btn crm-btn-outline crm-btn-sm"
                @click="handleSetDefault(mb.id)"
              >
                设为默认发件
              </button>
              <button
                v-if="mb.status === 'connected'"
                class="crm-btn crm-btn-teal crm-btn-sm"
                @click="emit('testConnection', mb.id)"
              >
                <Activity :size="13" /> 测试收发
              </button>
              <button
                class="crm-btn crm-btn-outline crm-btn-sm"
                @click="openEditInline(mb)"
              >
                <Pencil :size="13" /> 编辑
              </button>
              <button
                class="crm-btn crm-btn-outline crm-btn-sm"
                @click="handleToggleBind(mb.id)"
              >
                <Link2Off :size="13" /> {{ mb.status === 'connected' ? '解绑邮箱' : '重新绑定' }}
              </button>
              <button
                class="crm-btn crm-btn-danger crm-btn-sm"
                @click="requestDeleteMailbox(mb)"
              >
                <Trash2 :size="13" /> 删除
              </button>
            </div>
          </div>

          <div class="mc-specs tabular-nums">
            <div><span>收件配置</span><strong>{{ mb.protocol }} · {{ mb.imapHost }}:{{ mb.imapPort }}</strong></div>
            <div><span>发件配置</span><strong>SMTP · {{ mb.smtpHost }}:{{ mb.smtpPort }} ({{ mb.encryption }})</strong></div>
            <div><span>授权与同步</span><strong>{{ mb.authMode }} · 近 {{ mb.syncRangeDays }} 天</strong></div>
            <div><span>今日发信额度</span><strong>{{ mb.sentToday }} / {{ mb.dailySendLimit }} 封</strong></div>
          </div>

          <div v-if="mb.customFolders.length" class="mc-folders">
            <span class="mf-label">自建目录：</span>
            <span v-for="folder in mb.customFolders" :key="folder" class="crm-badge crm-badge-info">
              {{ folder }}
            </span>
          </div>

          <div v-if="mb.testStatus" class="mc-test" :class="mb.testStatus.receiveOk && mb.testStatus.sendOk ? 'ok' : 'paused'">
            <CheckCircle2 :size="14" />
            <span>{{ mb.testStatus.message }}（最近检测：{{ mb.testStatus.testedAt }}）</span>
          </div>
        </template>
      </article>
    </div>

    <ConfirmDialog
      :open="Boolean(pendingDeleteMb)"
      title="确认删除邮箱配置"
      :description="`确定删除「${pendingDeleteMb?.label || ''}（${pendingDeleteMb?.email || ''}）」？删除该邮箱配置后将从列表中移除；若需保留历史同步记录可改用“解绑邮箱”（历史已归档至客户档案的沟通记录不受影响）。`"
      confirm-text="确认删除"
      tone="danger"
      @confirm="confirmDeleteMailbox"
      @cancel="pendingDeleteMb = null"
    />
  </div>
</template>

<style scoped>
.mb-settings {
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.mb-top-bar {
  padding: 16px 20px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  flex-wrap: wrap;
}

.mb-top-bar h3 {
  font-size: 16px;
  color: var(--crm-ink);
}

.mb-top-bar p {
  font-size: 12px;
  color: var(--crm-text-muted);
  margin-top: 3px;
}

.add-form {
  padding: 18px 20px;
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.af-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
  flex-wrap: wrap;
}

.af-head h4 {
  font-size: 15px;
  color: var(--crm-ink);
}

.af-sub {
  margin-top: 4px;
  font-size: 12px;
  color: var(--crm-text-muted);
}

.af-grid {
  display: grid;
  grid-template-columns: repeat(2, 1fr);
  gap: 12px;
}

.af-field-full {
  grid-column: 1 / -1;
}

.af-field {
  display: flex;
  flex-direction: column;
  gap: 5px;
}

.af-field span {
  font-size: 12px;
  color: var(--crm-text-secondary);
  font-weight: 500;
}

.af-inline {
  display: flex;
  gap: 8px;
}

.port-inp {
  width: 100px;
  flex-shrink: 0;
}

.af-actions {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
}

.mb-cards {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.mb-card {
  padding: 16px 20px;
  display: flex;
  flex-direction: column;
  gap: 12px;
  transition: border-color 0.16s ease, box-shadow 0.16s ease;
}

.mb-card.editing {
  border-color: var(--crm-brand-border);
  box-shadow: var(--crm-shadow-sm);
}

.mc-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
  flex-wrap: wrap;
}

.mc-title-row {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}

.mc-email {
  margin-top: 4px;
  font-family: var(--crm-font-mono);
  font-size: 12px;
  color: var(--crm-text-muted);
}

.mc-ops {
  display: flex;
  gap: 8px;
  flex-wrap: wrap;
}

.mc-specs {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: 10px;
  padding: 10px 12px;
  border-radius: var(--crm-radius-sm);
  background: var(--crm-bg-subtle);
}

.mc-specs > div {
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.mc-specs span {
  font-size: 11px;
  color: var(--crm-text-muted);
}

.mc-specs strong {
  font-size: 12px;
  color: var(--crm-ink);
}

.mc-folders {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
}

.mf-label {
  font-size: 11px;
  color: var(--crm-text-muted);
}

.mc-test {
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 12px;
  padding: 8px 12px;
  border-radius: 6px;
}

.mc-test.ok {
  background: var(--crm-teal-soft);
  color: var(--crm-teal);
}

.mc-test.paused {
  background: var(--crm-warning-soft);
  color: var(--crm-warning);
}

@media (max-width: 1024px) {
  .af-grid,
  .mc-specs {
    grid-template-columns: 1fr 1fr;
  }
}
</style>
