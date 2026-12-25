<script setup lang="ts">
import { reactive, ref } from 'vue'
import {
  Activity,
  CheckCircle2,
  Link2Off,
  Plus,
  Server,
  Star,
} from 'lucide-vue-next'
import type { EncryptionType, MailboxAccount, MailProtocol } from '../emailTypes'
import { formatNowTimestamp, notifyToast } from '../../../shared/crmSharedStore'

const props = defineProps<{
  mailboxes: MailboxAccount[]
}>()

const emit = defineEmits<{
  (e: 'addMailbox', account: MailboxAccount): void
  (e: 'setDefault', id: string): void
  (e: 'toggleBind', id: string): void
  (e: 'testConnection', id: string): void
}>()

const showAddForm = ref(false)
const newMb = reactive({
  label: '',
  email: '',
  protocol: 'IMAP' as MailProtocol,
  imapHost: 'imap.exmail.qq.com',
  imapPort: 993,
  smtpHost: 'smtp.exmail.qq.com',
  smtpPort: 465,
  encryption: 'SSL/TLS' as EncryptionType,
  authMode: 'OAuth2 授权' as MailboxAccount['authMode'],
  syncRangeDays: 90 as 30 | 90 | 365,
  dailySendLimit: 100,
})

function onProtocolChange() {
  if (newMb.protocol === 'POP3') {
    newMb.imapHost = 'pop.exmail.qq.com'
    newMb.imapPort = 995
  } else {
    newMb.imapHost = 'imap.exmail.qq.com'
    newMb.imapPort = 993
  }
}

function submitNewMailbox() {
  if (!newMb.label.trim() || !newMb.email.includes('@')) {
    notifyToast('请填写完整的邮箱名称与有效工作邮箱地址', 'warning')
    return
  }
  const created: MailboxAccount = {
    id: `mb-${Date.now()}`,
    label: newMb.label.trim(),
    email: newMb.email.trim(),
    ownerName: '单林涛',
    protocol: newMb.protocol,
    imapHost: newMb.imapHost.trim(),
    imapPort: Number(newMb.imapPort) || 993,
    smtpHost: newMb.smtpHost.trim(),
    smtpPort: Number(newMb.smtpPort) || 465,
    encryption: newMb.encryption,
    authMode: newMb.authMode,
    syncRangeDays: newMb.syncRangeDays,
    dailySendLimit: Number(newMb.dailySendLimit) || 100,
    sentToday: 0,
    isDefaultSend: false,
    status: 'connected',
    customFolders: [],
    lastSyncedAt: formatNowTimestamp(),
    testStatus: {
      receiveOk: true,
      sendOk: true,
      testedAt: formatNowTimestamp(),
      message: `${newMb.protocol} 收件 + SMTP 发件连通测试通过`,
    },
  }
  emit('addMailbox', created)
  showAddForm.value = false
  newMb.label = ''
  newMb.email = ''
}
</script>

<template>
  <div class="mb-settings">
    <div class="mb-top-bar crm-card">
      <div>
        <h3>多工作邮箱绑定与收发配置</h3>
        <p>优先使用 IMAP 收件 + SMTP 发件，保留 POP3 收件选项；解绑后停止同步，平台永久保留历史原信、正文与附件。</p>
      </div>
      <button class="crm-btn crm-btn-primary" @click="showAddForm = !showAddForm">
        <Plus :size="15" /> {{ showAddForm ? '收起绑定表单' : '绑定新工作邮箱' }}
      </button>
    </div>

    <div v-if="showAddForm" class="crm-card add-form">
      <div class="af-grid">
        <label class="af-field">
          <span>邮箱备注名称</span>
          <input v-model="newMb.label" class="crm-input" placeholder="如：北美大客户专线箱" />
        </label>
        <label class="af-field">
          <span>工作邮箱地址</span>
          <input v-model="newMb.email" class="crm-input" placeholder="name@sunshinescrap.com" />
        </label>
        <label class="af-field">
          <span>收件协议（优先 IMAP，保留 POP3）</span>
          <select v-model="newMb.protocol" class="crm-select" @change="onProtocolChange">
            <option value="IMAP">IMAP（推荐 · 同步自建目录与已读状态）</option>
            <option value="POP3">POP3（保留选项 · 仅收件箱拉取）</option>
          </select>
        </label>
        <label class="af-field">
          <span>加密与授权方式</span>
          <div class="af-inline">
            <select v-model="newMb.encryption" class="crm-select">
              <option value="SSL/TLS">SSL/TLS</option>
              <option value="STARTTLS">STARTTLS</option>
              <option value="None">无加密</option>
            </select>
            <select v-model="newMb.authMode" class="crm-select">
              <option>OAuth2 授权</option>
              <option>应用专用密码</option>
              <option>账号密码</option>
            </select>
          </div>
        </label>
        <label class="af-field">
          <span>{{ newMb.protocol }} 收件服务器与端口</span>
          <div class="af-inline">
            <input v-model="newMb.imapHost" class="crm-input" />
            <input v-model.number="newMb.imapPort" type="number" class="crm-input port-inp" />
          </div>
        </label>
        <label class="af-field">
          <span>SMTP 发件服务器与端口</span>
          <div class="af-inline">
            <input v-model="newMb.smtpHost" class="crm-input" />
            <input v-model.number="newMb.smtpPort" type="number" class="crm-input port-inp" />
          </div>
        </label>
        <label class="af-field">
          <span>历史同步范围</span>
          <select v-model.number="newMb.syncRangeDays" class="crm-select">
            <option :value="30">最近 30 天</option>
            <option :value="90">最近 90 天</option>
            <option :value="365">最近 365 天</option>
          </select>
        </label>
        <label class="af-field">
          <span>单箱日发信限额（防退信风控）</span>
          <input v-model.number="newMb.dailySendLimit" type="number" class="crm-input" />
        </label>
      </div>
      <div class="af-actions">
        <button class="crm-btn crm-btn-primary" @click="submitNewMailbox">保存并测试收发连通性</button>
      </div>
    </div>

    <div class="mb-cards">
      <article v-for="mb in mailboxes" :key="mb.id" class="crm-card mb-card">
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
              @click="emit('setDefault', mb.id)"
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
              class="crm-btn crm-btn-sm"
              :class="mb.status === 'connected' ? 'crm-btn-danger' : 'crm-btn-outline'"
              @click="emit('toggleBind', mb.id)"
            >
              <Link2Off :size="13" /> {{ mb.status === 'connected' ? '解绑邮箱' : '重新绑定' }}
            </button>
          </div>
        </div>

        <div class="mc-specs tabular-nums">
          <div><span>收件配置</span><strong>{{ mb.protocol }} · {{ mb.imapHost }}:{{ mb.imapPort }}</strong></div>
          <div><span>发件配置</span><strong>SMTP · {{ mb.smtpHost }}:{{ mb.smtpPort }} ({{ mb.encryption }})</strong></div>
          <div><span>授权与同步</span><strong>{{ mb.authMode }} · 近 {{ mb.syncRangeDays }} 天</strong></div>
          <div><span>今日发信额度</span><strong>{{ mb.sentToday }} / {{ mb.dailySendLimit }} 封</strong></div>
        </div>

        <div v-if="mb.testStatus" class="mc-test" :class="mb.testStatus.receiveOk && mb.testStatus.sendOk ? 'ok' : 'paused'">
          <CheckCircle2 :size="14" />
          <span>{{ mb.testStatus.message }}（最近检测：{{ mb.testStatus.testedAt }}）</span>
        </div>
      </article>
    </div>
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

.af-grid {
  display: grid;
  grid-template-columns: repeat(2, 1fr);
  gap: 12px;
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
