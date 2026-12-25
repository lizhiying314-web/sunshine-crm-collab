<script setup lang="ts">
import { computed, reactive, watch } from 'vue'
import { Paperclip, Send, Save, X, ShieldAlert } from 'lucide-vue-next'
import type { MailboxAccount, MailAttachment } from '../emailTypes'
import {
  maskSensitiveText,
  notifyToast,
  shouldMaskCompanyForUser,
  useCrmStore,
} from '../../../shared/crmSharedStore'

const props = defineProps<{
  open: boolean
  mailboxes: MailboxAccount[]
  defaultMailboxId: string
  initialMode?: 'new' | 'reply' | 'forward' | 'draft'
  initialToEmail?: string
  initialToName?: string
  initialCompanyId?: string | null
  initialSubject?: string
  initialBody?: string
  initialThreadId?: string | null
}>()

const emit = defineEmits<{
  (e: 'close'): void
  (
    e: 'submit',
    payload: {
      action: 'send' | 'draft'
      mailboxId: string
      toEmail: string
      toName: string
      ccEmail: string
      subject: string
      bodyText: string
      companyId: string | null
      threadId: string | null
      attachments: MailAttachment[]
    }
  ): void
}>()

const store = useCrmStore()

const connectedMailboxes = computed(() => props.mailboxes.filter((m) => m.status === 'connected'))

const form = reactive({
  mailboxId: '',
  selectedCompanyId: '' as string,
  toEmail: '',
  toName: '',
  ccEmail: '',
  subject: '',
  bodyText: '',
  attachments: [] as MailAttachment[],
})

watch(
  () => props.open,
  (isOpen) => {
    if (!isOpen) return
    const fallbackMb =
      connectedMailboxes.value.find((m) => m.id === props.defaultMailboxId) ||
      connectedMailboxes.value.find((m) => m.isDefaultSend) ||
      connectedMailboxes.value[0]
    form.mailboxId = fallbackMb?.id || ''
    form.selectedCompanyId = props.initialCompanyId || ''
    form.toEmail = props.initialToEmail || ''
    form.toName = props.initialToName || ''
    form.ccEmail = ''
    form.subject = props.initialSubject || ''
    form.bodyText = props.initialBody || ''
    form.attachments = []
  },
  { immediate: true }
)

const availableContacts = computed(() => {
  const rows: {
    key: string
    companyId: string
    companyName: string
    contactName: string
    email: string
    isBlacklisted: boolean
    mailStatus: string
    masked: boolean
  }[] = []
  store.state.companies.forEach((comp) => {
    const masked = shouldMaskCompanyForUser(comp, store.currentUser.value)
    comp.contacts.forEach((ct) => {
      if (!ct.email) return
      rows.push({
        key: `${comp.id}::${ct.id}`,
        companyId: comp.id,
        companyName: comp.name,
        contactName: ct.name,
        email: ct.email,
        isBlacklisted: comp.isBlacklisted,
        mailStatus: ct.mailStatus,
        masked,
      })
    })
  })
  return rows
})

function onPickContact(e: Event) {
  const val = (e.target as HTMLSelectElement).value
  const hit = availableContacts.value.find((r) => r.key === val)
  if (!hit) return
  if (hit.isBlacklisted) {
    notifyToast('黑名单拦截：该企业已被整企禁联，禁止对外发送邮件！', 'warning')
    return
  }
  if (hit.mailStatus === 'unsubscribed') {
    notifyToast(`退订提示：${hit.contactName} 已退订营销邮件，建议核对后再单独联系。`, 'warning')
  }
  form.selectedCompanyId = hit.companyId
  form.toEmail = hit.email
  form.toName = hit.contactName
}

const blockedByBlacklist = computed(() => {
  if (!form.selectedCompanyId) return false
  const comp = store.state.companies.find((c) => c.id === form.selectedCompanyId)
  return Boolean(comp?.isBlacklisted)
})

function addSampleAttachment() {
  const idx = form.attachments.length + 1
  form.attachments.push({
    id: `att-new-${Date.now()}-${idx}`,
    name: `SUNSHINE_Quotation_Sheet_${idx}.pdf`,
    sizeLabel: '640 KB',
    mimeType: 'application/pdf',
    previewSummary: '业务员随信附加的 SUNSHINE 报价单与产品规格说明。',
  })
}

function handleAction(action: 'send' | 'draft') {
  if (store.currentUser.value.role === 'auditor') {
    notifyToast('权限拦截：审核岗仅查阅审批资料，不可对外发信', 'warning')
    return
  }
  if (action === 'send' && blockedByBlacklist.value) {
    notifyToast('黑名单拦截：目标企业属于整企禁联黑名单，禁止发送！', 'warning')
    return
  }
  if (!form.mailboxId) {
    notifyToast('请先选择可用的发件邮箱账号', 'warning')
    return
  }
  if (action === 'send' && (!form.toEmail.trim() || !form.subject.trim())) {
    notifyToast('请填写收件人邮箱与邮件主题', 'warning')
    return
  }
  emit('submit', {
    action,
    mailboxId: form.mailboxId,
    toEmail: form.toEmail.trim(),
    toName: form.toName.trim() || form.toEmail.trim(),
    ccEmail: form.ccEmail.trim(),
    subject: form.subject.trim() || '(无主题草稿)',
    bodyText: form.bodyText,
    companyId: form.selectedCompanyId || null,
    threadId: props.initialThreadId || null,
    attachments: [...form.attachments],
  })
}
</script>

<template>
  <div v-if="open" class="compose-backdrop" @click.self="emit('close')">
    <div class="compose-modal crm-card">
      <header class="compose-head">
        <div>
          <h3>
            {{
              initialMode === 'reply'
                ? '回复邮件'
                : initialMode === 'forward'
                  ? '转发邮件'
                  : '撰写新邮件'
            }}
          </h3>
          <p>发件默认使用当前选中邮箱；发出后自动仅更新目标公司「最近联系时间」</p>
        </div>
        <button class="crm-btn crm-btn-outline crm-btn-sm" @click="emit('close')">
          <X :size="14" /> 关闭
        </button>
      </header>

      <div class="compose-body">
        <div class="form-row-2">
          <label class="field-item">
            <span>发件邮箱账号</span>
            <select v-model="form.mailboxId" class="crm-select">
              <option v-for="mb in connectedMailboxes" :key="mb.id" :value="mb.id">
                {{ mb.label }} ({{ mb.email }}) {{ mb.isDefaultSend ? '· 默认' : '' }}
              </option>
            </select>
          </label>
          <label class="field-item">
            <span>快速选择 CRM 联系人（自动校验禁联与退订）</span>
            <select class="crm-select" @change="onPickContact">
              <option value="">-- 从线索/公司客户选择 --</option>
              <option v-for="ct in availableContacts" :key="ct.key" :value="ct.key">
                {{ ct.companyName }} · {{ ct.contactName }} ({{
                  maskSensitiveText(ct.email, ct.masked)
                }}){{ ct.isBlacklisted ? ' [黑名单禁联]' : ct.mailStatus === 'unsubscribed' ? ' [已退订]' : '' }}
              </option>
            </select>
          </label>
        </div>

        <div class="form-row-2">
          <label class="field-item">
            <span>收件人邮箱</span>
            <input v-model="form.toEmail" class="crm-input" placeholder="例如：ella.park@meridianplastics.com" />
          </label>
          <label class="field-item">
            <span>抄送 (CC)</span>
            <input v-model="form.ccEmail" class="crm-input" placeholder="可选，多个邮箱用逗号分隔" />
          </label>
        </div>

        <div v-if="blockedByBlacklist" class="blacklist-warn">
          <ShieldAlert :size="16" />
          <span>黑名单拦截：所选企业已列入整企禁联黑名单，系统已禁止发送操作。</span>
        </div>

        <label class="field-item">
          <span>邮件主题</span>
          <input v-model="form.subject" class="crm-input" placeholder="请输入邮件主题" />
        </label>

        <label class="field-item">
          <span>正文内容</span>
          <textarea
            v-model="form.bodyText"
            class="crm-textarea"
            rows="7"
            placeholder="请输入邮件正文（支持中英文）..."
          />
        </label>

        <div class="att-bar">
          <button type="button" class="crm-btn crm-btn-outline crm-btn-sm" @click="addSampleAttachment">
            <Paperclip :size="14" /> 添加附件（模拟报价单）
          </button>
          <div class="att-chips">
            <span v-for="(att, idx) in form.attachments" :key="att.id" class="crm-badge crm-badge-info">
              {{ att.name }} ({{ att.sizeLabel }})
              <button
                type="button"
                class="att-remove"
                @click="form.attachments.splice(idx, 1)"
              >×</button>
            </span>
          </div>
        </div>
      </div>

      <footer class="compose-foot">
        <button type="button" class="crm-btn crm-btn-outline" @click="handleAction('draft')">
          <Save :size="14" /> 存为草稿
        </button>
        <button
          type="button"
          class="crm-btn crm-btn-primary"
          :disabled="blockedByBlacklist"
          @click="handleAction('send')"
        >
          <Send :size="14" /> 立即发送
        </button>
      </footer>
    </div>
  </div>
</template>

<style scoped>
.compose-backdrop {
  position: fixed;
  inset: 0;
  z-index: 60;
  background: var(--crm-overlay);
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 20px;
}

.compose-modal {
  width: min(760px, 100%);
  max-height: 90vh;
  display: flex;
  flex-direction: column;
  overflow: hidden;
  box-shadow: var(--crm-shadow-md);
}

.compose-head {
  padding: 16px 20px;
  border-bottom: 1px solid var(--crm-border);
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.compose-head h3 {
  font-size: 16px;
  color: var(--crm-ink);
}

.compose-head p {
  font-size: 12px;
  color: var(--crm-text-muted);
  margin-top: 2px;
}

.compose-body {
  padding: 18px 20px;
  display: flex;
  flex-direction: column;
  gap: 14px;
  overflow-y: auto;
}

.form-row-2 {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 12px;
}

.field-item {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.field-item span {
  font-size: 12px;
  font-weight: 500;
  color: var(--crm-text-secondary);
}

.blacklist-warn {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 10px 12px;
  border-radius: var(--crm-radius-sm);
  background: var(--crm-danger-soft);
  color: var(--crm-danger);
  font-size: 13px;
  font-weight: 500;
}

.att-bar {
  display: flex;
  align-items: center;
  gap: 10px;
  flex-wrap: wrap;
}

.att-chips {
  display: flex;
  gap: 8px;
  flex-wrap: wrap;
}

.att-remove {
  border: none;
  background: transparent;
  color: inherit;
  padding: 0 2px;
  font-weight: 700;
}

.compose-foot {
  padding: 14px 20px;
  border-top: 1px solid var(--crm-border);
  background: var(--crm-bg-subtle);
  display: flex;
  justify-content: flex-end;
  gap: 10px;
}

@media (max-width: 720px) {
  .form-row-2 {
    grid-template-columns: 1fr;
  }
}
</style>
