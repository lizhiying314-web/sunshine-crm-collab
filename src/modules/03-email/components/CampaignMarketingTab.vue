<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue'
import {
  Building2,
  CalendarPlus,
  CheckCircle2,
  Clock,
  Pencil,
  Plus,
  Send,
  ShieldAlert,
  Trash2,
  Users,
  X,
} from 'lucide-vue-next'
import type {
  BilingualTemplate,
  CampaignRecipientSnapshot,
  EmailCampaignBatch,
  MailboxAccount,
} from '../emailTypes'
import {
  evaluateSegmentCompanies,
  formatNowTimestamp,
  maskSensitiveText,
  notifyToast,
  resolveRecipientContact,
  shouldMaskCompanyForUser,
  useCrmStore,
} from '../../../shared/crmSharedStore'
import ConfirmDialog from './ConfirmDialog.vue'

const props = defineProps<{
  mailboxes: MailboxAccount[]
  batches: EmailCampaignBatch[]
  templates: BilingualTemplate[]
}>()

const emit = defineEmits<{
  (e: 'createBatch', batch: EmailCampaignBatch): void
  (e: 'simulateReplyToTask', batchId: string, recipientEmail: string): void
  (e: 'saveTemplate', template: BilingualTemplate, isNew: boolean): void
  (e: 'deleteTemplate', templateId: string): void
  (e: 'updateBatch', batchId: string, patch: { segmentName: string; timezoneStrategy: string }): void
  (e: 'deleteBatch', batchId: string): void
}>()

const store = useCrmStore()

const connectedMailboxes = computed(() => props.mailboxes.filter((m) => m.status === 'connected'))

const form = reactive({
  segmentSource: 'company_segment' as 'lead_segment' | 'company_segment',
  segmentId: store.state.companySegments[0]?.id || '',
  leadSegmentId: 'lead-seg-us-copper',
  mailboxId: connectedMailboxes.value[0]?.id || '',
  templateId: props.templates[1]?.id || props.templates[0]?.id || '',
  languageMode: 'bilingual' as 'bilingual' | 'en' | 'zh',
  timezoneStrategy: '按客户当地时间 09:00~11:30 错峰投递',
})

watch(
  () => props.templates.length,
  () => {
    if (!props.templates.some((t) => t.id === form.templateId)) {
      form.templateId = props.templates[0]?.id || ''
    }
  }
)

watch(
  () => connectedMailboxes.value.map((m) => m.id).join(','),
  () => {
    if (!connectedMailboxes.value.some((m) => m.id === form.mailboxId)) {
      form.mailboxId = connectedMailboxes.value[0]?.id || ''
    }
  }
)

const leadSegments = computed(() => [
  {
    id: 'lead-seg-us-copper',
    name: '美国/北美废铜 · 线索客群（按人去重）',
    leads: store.state.leads.filter((l) => l.registerStatus === '未注册' || l.country === '美国'),
  },
  {
    id: 'lead-seg-all',
    name: '全部待转化个人线索（含可发与退订校验）',
    leads: store.state.leads,
  },
])

const selectedMailbox = computed(
  () => props.mailboxes.find((m) => m.id === form.mailboxId) || connectedMailboxes.value[0]
)

const selectedTemplate = computed(
  () => props.templates.find((t) => t.id === form.templateId) || props.templates[0]
)

// 双语营销模板 新建 / 编辑 / 删除
const showTemplateModal = ref(false)
const templateIsNew = ref(false)
const templateForm = reactive<BilingualTemplate>({
  id: '',
  name: '',
  category: '注册邀约',
  subjectEn: '',
  subjectZh: '',
  bodyEn: '',
  bodyZh: '',
})
const pendingDeleteTemplate = ref<BilingualTemplate | null>(null)

function ensureCanEditMarketing(): boolean {
  if (store.currentUser.value.role === 'auditor') {
    notifyToast('权限拦截：审核岗仅查阅审批资料，不可编辑营销模板或批次', 'warning')
    return false
  }
  return true
}

function openCreateTemplate() {
  if (!ensureCanEditMarketing()) return
  templateIsNew.value = true
  templateForm.id = `tpl-${Date.now()}`
  templateForm.name = ''
  templateForm.category = '注册邀约'
  templateForm.subjectEn = ''
  templateForm.subjectZh = ''
  templateForm.bodyEn = ''
  templateForm.bodyZh = ''
  showTemplateModal.value = true
}

function openEditTemplate() {
  if (!ensureCanEditMarketing() || !selectedTemplate.value) return
  templateIsNew.value = false
  templateForm.id = selectedTemplate.value.id
  templateForm.name = selectedTemplate.value.name
  templateForm.category = selectedTemplate.value.category
  templateForm.subjectEn = selectedTemplate.value.subjectEn
  templateForm.subjectZh = selectedTemplate.value.subjectZh
  templateForm.bodyEn = selectedTemplate.value.bodyEn
  templateForm.bodyZh = selectedTemplate.value.bodyZh
  showTemplateModal.value = true
}

function submitTemplateForm() {
  if (!templateForm.name.trim() || (!templateForm.subjectEn.trim() && !templateForm.subjectZh.trim())) {
    notifyToast('请填写模板名称以及至少一个语言版本的主题', 'warning')
    return
  }
  const saved: BilingualTemplate = {
    id: templateForm.id,
    name: templateForm.name.trim(),
    category: templateForm.category,
    subjectEn: templateForm.subjectEn.trim() || templateForm.subjectZh.trim(),
    subjectZh: templateForm.subjectZh.trim() || templateForm.subjectEn.trim(),
    bodyEn: templateForm.bodyEn,
    bodyZh: templateForm.bodyZh,
  }
  emit('saveTemplate', saved, templateIsNew.value)
  form.templateId = saved.id
  showTemplateModal.value = false
}

function requestDeleteTemplate() {
  if (!ensureCanEditMarketing() || !selectedTemplate.value) return
  if (props.templates.length <= 1) {
    notifyToast('至少需要保留 1 个营销模板，无法删除最后一个模板', 'warning')
    return
  }
  pendingDeleteTemplate.value = selectedTemplate.value
}

function confirmDeleteTemplate() {
  if (!pendingDeleteTemplate.value) return
  emit('deleteTemplate', pendingDeleteTemplate.value.id)
  pendingDeleteTemplate.value = null
}

// 批次编辑 / 删除
const showEditBatchModal = ref(false)
const batchEditForm = reactive({
  id: '',
  segmentName: '',
  timezoneStrategy: '',
})
const pendingDeleteBatch = ref<EmailCampaignBatch | null>(null)

function openEditBatch(batch: EmailCampaignBatch) {
  if (!ensureCanEditMarketing()) return
  batchEditForm.id = batch.id
  batchEditForm.segmentName = batch.segmentName
  batchEditForm.timezoneStrategy = batch.timezoneStrategy
  showEditBatchModal.value = true
}

function submitBatchEdit() {
  if (!batchEditForm.segmentName.trim()) {
    notifyToast('请填写批次名称/备注', 'warning')
    return
  }
  emit('updateBatch', batchEditForm.id, {
    segmentName: batchEditForm.segmentName.trim(),
    timezoneStrategy: batchEditForm.timezoneStrategy.trim(),
  })
  showEditBatchModal.value = false
}

function requestDeleteBatch(batch: EmailCampaignBatch) {
  if (!ensureCanEditMarketing()) return
  pendingDeleteBatch.value = batch
}

function confirmDeleteBatch() {
  if (!pendingDeleteBatch.value) return
  emit('deleteBatch', pendingDeleteBatch.value.id)
  pendingDeleteBatch.value = null
}

// 发送前实时合规核查（按邮箱去重 + 拦截个人退订 + 拦截整企黑名单 + 缺失无效地址）
const preflightCheck = computed(() => {
  const seenEmails = new Set<string>()
  const recipients: CampaignRecipientSnapshot[] = []
  let totalMatched = 0
  let deliverable = 0
  let unsubCount = 0
  let blacklistCount = 0
  let missingCount = 0

  if (form.segmentSource === 'company_segment') {
    const seg = store.state.companySegments.find((s) => s.id === form.segmentId)
    if (seg) {
      const matched =
        seg.segmentType === 'static'
          ? store.state.companies.filter((c) => seg.staticCompanyIds.includes(c.id))
          : evaluateSegmentCompanies(store.state.companies, seg.conditions, seg.matchLogic)

      // 额外纳入黑名单命中的展示以便演示拦截（PDF P17）
      const extraBlacklist = store.state.companies.filter(
        (c) => c.isBlacklisted && !matched.some((m) => m.id === c.id)
      )
      const candidates = [...matched, ...extraBlacklist.slice(0, 1)]
      totalMatched = candidates.length

      candidates.forEach((comp) => {
        const masked = shouldMaskCompanyForUser(comp, store.currentUser.value)
        const ct = resolveRecipientContact(comp, seg.recipientRule)
        const displayEmail = ct?.email ? maskSensitiveText(ct.email, masked) : '-'

        if (comp.isBlacklisted) {
          blacklistCount += 1
          recipients.push({
            targetName: comp.name,
            contactName: ct?.name || '-',
            email: displayEmail,
            status: 'excluded_blacklist',
            reason: `整企黑名单禁联：${comp.blacklistReason || '风控拦截'}`,
            companyId: comp.id,
          })
          return
        }

        if (!ct || !ct.email || ct.mailStatus === 'missing' || ct.mailStatus === 'bounced') {
          missingCount += 1
          recipients.push({
            targetName: comp.name,
            contactName: ct?.name || '-',
            email: displayEmail,
            status: 'excluded_missing',
            reason: ct?.mailStatus === 'bounced' ? '历史硬退信地址' : '缺失有效邮箱',
            companyId: comp.id,
          })
          return
        }

        if (ct.mailStatus === 'unsubscribed') {
          unsubCount += 1
          recipients.push({
            targetName: comp.name,
            contactName: ct.name,
            email: displayEmail,
            status: 'excluded_unsub',
            reason: '个人已退订（不拦截同公司其他联系人）',
            companyId: comp.id,
          })
          return
        }

        if (seenEmails.has(ct.email.toLowerCase())) {
          return
        }
        seenEmails.add(ct.email.toLowerCase())
        deliverable += 1
        recipients.push({
          targetName: comp.name,
          contactName: ct.name,
          email: displayEmail,
          status: 'sent',
          companyId: comp.id,
        })
      })
    }
  } else {
    const lseg = leadSegments.value.find((s) => s.id === form.leadSegmentId) || leadSegments.value[0]
    totalMatched = lseg.leads.length
    lseg.leads.forEach((lead) => {
      const fakeEmail = `${lead.name.toLowerCase().replace(/\s+/g, '.')}@${lead.companyName
        .toLowerCase()
        .replace(/[^a-z0-9]/g, '')
        .slice(0, 12)}.com`
      if (lead.mailStatus === '已退订') {
        unsubCount += 1
        recipients.push({
          targetName: lead.companyName,
          contactName: lead.name,
          email: fakeEmail,
          status: 'excluded_unsub',
          reason: '线索个人已退订',
          companyId: lead.convertedCompanyId,
        })
        return
      }
      if (lead.mailStatus === '退信') {
        missingCount += 1
        recipients.push({
          targetName: lead.companyName,
          contactName: lead.name,
          email: fakeEmail,
          status: 'excluded_missing',
          reason: '历史退信无效地址',
          companyId: lead.convertedCompanyId,
        })
        return
      }
      if (seenEmails.has(fakeEmail)) return
      seenEmails.add(fakeEmail)
      deliverable += 1
      recipients.push({
        targetName: lead.companyName,
        contactName: lead.name,
        email: fakeEmail,
        status: 'sent',
        companyId: lead.convertedCompanyId,
      })
    })
  }

  return {
    totalMatched,
    deliverable,
    unsubCount,
    blacklistCount,
    missingCount,
    recipients,
  }
})

const remainingQuota = computed(() => {
  if (!selectedMailbox.value) return 0
  return Math.max(0, selectedMailbox.value.dailySendLimit - selectedMailbox.value.sentToday)
})

const activeBatchId = ref<string>(props.batches[0]?.id || '')
const selectedBatch = computed(
  () => props.batches.find((b) => b.id === activeBatchId.value) || props.batches[0] || null
)

watch(
  () => props.batches.length,
  () => {
    if (!props.batches.some((b) => b.id === activeBatchId.value)) {
      activeBatchId.value = props.batches[0]?.id || ''
    }
  }
)

function executeCampaign() {
  if (store.currentUser.value.role === 'auditor') {
    notifyToast('权限拦截：审核岗不可发起分群营销投递', 'warning')
    return
  }
  if (!selectedMailbox.value) {
    notifyToast('请先选择已连接的发件邮箱', 'warning')
    return
  }
  if (preflightCheck.value.deliverable === 0) {
    notifyToast('当前客群去重并排除退订/禁联后无可发送邮箱', 'warning')
    return
  }
  if (preflightCheck.value.deliverable > remainingQuota.value) {
    notifyToast(
      `单箱日限额校验拦截：当前邮箱今日剩余额度仅 ${remainingQuota.value} 封，不足以发送 ${preflightCheck.value.deliverable} 封！`,
      'warning'
    )
    return
  }

  const segName =
    form.segmentSource === 'company_segment'
      ? store.state.companySegments.find((s) => s.id === form.segmentId)?.name || '公司客群'
      : leadSegments.value.find((s) => s.id === form.leadSegmentId)?.name || '线索客群'

  const batch: EmailCampaignBatch = {
    id: `CAMP-${Date.now().toString().slice(-8)}`,
    createdAt: formatNowTimestamp(),
    segmentSource: form.segmentSource,
    segmentId: form.segmentSource === 'company_segment' ? form.segmentId : form.leadSegmentId,
    segmentName: segName,
    mailboxId: selectedMailbox.value.id,
    mailboxEmail: selectedMailbox.value.email,
    templateName: selectedTemplate.value.name,
    languageMode: form.languageMode,
    timezoneStrategy: form.timezoneStrategy,
    totalMatched: preflightCheck.value.totalMatched,
    dedupedDeliverable: preflightCheck.value.deliverable,
    excludedUnsubscribed: preflightCheck.value.unsubCount,
    excludedBlacklisted: preflightCheck.value.blacklistCount,
    excludedMissing: preflightCheck.value.missingCount,
    sentCount: preflightCheck.value.deliverable,
    deliveredCount: preflightCheck.value.deliverable,
    bouncedCount: 0,
    effectiveRepliesCount: 0,
    convertedTasksCount: 0,
    registeredCount: 0,
    paidCount: 0,
    recipients: preflightCheck.value.recipients.map((r) =>
      r.status === 'sent' ? { ...r, status: 'delivered' } : r
    ),
  }

  // 更新发件箱额度与对应公司单向联系时间
  selectedMailbox.value.sentToday += preflightCheck.value.deliverable
  batch.recipients.forEach((r) => {
    if (r.status === 'delivered' && r.companyId) {
      store.recordCompanyFollowUp({
        companyId: r.companyId,
        contactName: r.contactName,
        communicationMode: 'outbound_only',
        channel: 'email',
        title: `分群营销投递：${batch.templateName}`,
        summary: `批次 ${batch.id} 通过 ${batch.mailboxEmail} 发出（仅更新最近联系时间）`,
      })
    }
  })

  emit('createBatch', batch)
  activeBatchId.value = batch.id
  store.pushBusEvent(
    '03 邮件',
    form.segmentSource === 'company_segment' ? '06 公司客户 / 02 数据看板' : '05 线索库 / 02 数据看板',
    store.currentUser.value.name,
    `发起分群营销「${segName}」实发 ${batch.sentCount} 封，拦截退订 ${batch.excludedUnsubscribed}、禁联 ${batch.excludedBlacklisted}`
  )
  notifyToast(`分群营销批次 ${batch.id} 已发送 ${batch.sentCount} 封（自动拦截退订与黑名单）！`)
}
</script>

<template>
  <div class="campaign-grid">
    <!-- 左：调用两类客群与投递前核查 -->
    <section class="crm-card camp-panel">
      <header class="panel-head">
        <div>
          <h3>调用两类客群 · 批次发信配置</h3>
          <p>支持直接调用 05 线索客群（按人）与 06 公司客群（按公司），发送前强制核对退订与黑名单</p>
        </div>
      </header>

      <div class="source-tabs">
        <button
          class="src-tab"
          :class="{ active: form.segmentSource === 'company_segment' }"
          @click="form.segmentSource = 'company_segment'"
        >
          <Building2 :size="14" /> 调用 06 公司客群
        </button>
        <button
          class="src-tab"
          :class="{ active: form.segmentSource === 'lead_segment' }"
          @click="form.segmentSource = 'lead_segment'"
        >
          <Users :size="14" /> 调用 05 线索客群
        </button>
      </div>

      <div class="form-stack">
        <label v-if="form.segmentSource === 'company_segment'" class="f-row">
          <span>选择公司客群名单</span>
          <select v-model="form.segmentId" class="crm-select">
            <option v-for="seg in store.state.companySegments" :key="seg.id" :value="seg.id">
              {{ seg.name }}（{{ seg.segmentType === 'dynamic' ? '动态' : '固定' }} · {{ seg.recipientRule }}）
            </option>
          </select>
        </label>

        <label v-else class="f-row">
          <span>选择线索客群名单</span>
          <select v-model="form.leadSegmentId" class="crm-select">
            <option v-for="ls in leadSegments" :key="ls.id" :value="ls.id">
              {{ ls.name }}
            </option>
          </select>
        </label>

        <div class="f-row-2">
          <label class="f-row">
            <span>发件邮箱（含单箱日限额校验）</span>
            <select v-model="form.mailboxId" class="crm-select">
              <option v-for="mb in connectedMailboxes" :key="mb.id" :value="mb.id">
                {{ mb.email }}（今日已发 {{ mb.sentToday }}/{{ mb.dailySendLimit }}）
              </option>
            </select>
          </label>
          <label class="f-row">
            <span>当地时区发送时段策略</span>
            <select v-model="form.timezoneStrategy" class="crm-select">
              <option>按客户当地时间 09:00~11:30 错峰投递</option>
              <option>按客户当地时间 14:00~16:30 投递</option>
              <option>立即发送（仅限紧急补件或报价回复）</option>
            </select>
          </label>
        </div>

        <div class="f-row-2">
          <label class="f-row">
            <span>双语营销模板</span>
            <select v-model="form.templateId" class="crm-select">
              <option v-for="tpl in templates" :key="tpl.id" :value="tpl.id">
                [{{ tpl.category }}] {{ tpl.name }}
              </option>
            </select>
          </label>
          <label class="f-row">
            <span>模板语言版本</span>
            <select v-model="form.languageMode" class="crm-select">
              <option value="bilingual">中英双语对照</option>
              <option value="en">仅英文（欧美/国际买家）</option>
              <option value="zh">仅中文（华语区客户）</option>
            </select>
          </label>
        </div>

        <!-- 模板预览 + 模板增改删 -->
        <div v-if="selectedTemplate" class="tpl-preview">
          <div class="tp-head">
            <div class="tp-title">模板预览：{{ selectedTemplate.subjectEn }}</div>
            <div class="tp-ops">
              <button type="button" class="crm-btn crm-btn-outline crm-btn-sm" @click="openCreateTemplate">
                <Plus :size="12" /> 新建模板
              </button>
              <button type="button" class="crm-btn crm-btn-outline crm-btn-sm" @click="openEditTemplate">
                <Pencil :size="12" /> 编辑模板
              </button>
              <button type="button" class="crm-btn crm-btn-danger crm-btn-sm" @click="requestDeleteTemplate">
                <Trash2 :size="12" /> 删除模板
              </button>
            </div>
          </div>
          <div v-if="form.languageMode !== 'zh'" class="tp-body">{{ selectedTemplate.bodyEn }}</div>
          <div v-if="form.languageMode !== 'en'" class="tp-body zh">{{ selectedTemplate.bodyZh }}</div>
        </div>

        <!-- 四数分离与双层拦截实时核查 -->
        <div class="preflight-box">
          <div class="pf-head">
            <strong>发送前合规核查（按邮箱去重 &amp; 双层拦截）</strong>
            <span class="quota-chip tabular-nums">
              <Clock :size="12" /> 当前单箱今日剩余额度：{{ remainingQuota }} 封
            </span>
          </div>
          <div class="pf-metrics tabular-nums">
            <div class="pf-m">
              <span>客群命中</span>
              <strong>{{ preflightCheck.totalMatched }}</strong>
            </div>
            <div class="pf-m good">
              <span>去重可发送</span>
              <strong>{{ preflightCheck.deliverable }}</strong>
            </div>
            <div class="pf-m warn">
              <span>拦截退订</span>
              <strong>{{ preflightCheck.unsubCount }}</strong>
            </div>
            <div class="pf-m danger">
              <span>拦截禁联黑名单</span>
              <strong>{{ preflightCheck.blacklistCount }}</strong>
            </div>
            <div class="pf-m">
              <span>缺失/退信</span>
              <strong>{{ preflightCheck.missingCount }}</strong>
            </div>
          </div>
        </div>

        <button class="crm-btn crm-btn-primary" @click="executeCampaign">
          <Send :size="15" /> 确认合规核查并立即执行分群投递（{{ preflightCheck.deliverable }} 封）
        </button>
      </div>
    </section>

    <!-- 右：批次结果追踪与有效回信转待办 -->
    <section class="crm-card camp-panel">
      <header class="panel-head">
        <div>
          <h3>分群营销批次追踪与回信转待办</h3>
          <p>按批次追踪送达、退信、有效回信、注册与付费转化；有效回信一键转入 01 My工作台</p>
        </div>
      </header>

      <div class="batch-pills">
        <button
          v-for="b in batches"
          :key="b.id"
          class="batch-pill"
          :class="{ active: selectedBatch?.id === b.id }"
          @click="activeBatchId = b.id"
        >
          <span>{{ b.id }}</span>
          <small>{{ b.segmentName }}</small>
        </button>
      </div>

      <div v-if="selectedBatch" class="batch-detail">
        <div class="bd-head">
          <div>
            <strong>{{ selectedBatch.id }}</strong>
            <span class="bd-sub">{{ selectedBatch.segmentName }} · {{ selectedBatch.timezoneStrategy }}</span>
          </div>
          <div class="bd-ops">
            <button
              type="button"
              class="crm-btn crm-btn-outline crm-btn-sm"
              @click="openEditBatch(selectedBatch)"
            >
              <Pencil :size="12" /> 编辑批次
            </button>
            <button
              type="button"
              class="crm-btn crm-btn-danger crm-btn-sm"
              @click="requestDeleteBatch(selectedBatch)"
            >
              <Trash2 :size="12" /> 删除批次
            </button>
          </div>
        </div>
        <div class="bd-kpis tabular-nums">
          <div>
            <span>实发 / 送达</span>
            <strong>{{ selectedBatch.sentCount }} / {{ selectedBatch.deliveredCount }}</strong>
          </div>
          <div>
            <span>退信</span>
            <strong class="danger-txt">{{ selectedBatch.bouncedCount }}</strong>
          </div>
          <div>
            <span>有效回复</span>
            <strong class="brand-txt">{{ selectedBatch.effectiveRepliesCount }}</strong>
          </div>
          <div>
            <span>转入待办</span>
            <strong class="teal-txt">{{ selectedBatch.convertedTasksCount }}</strong>
          </div>
          <div>
            <span>完成注册 / 付费</span>
            <strong>{{ selectedBatch.registeredCount }} / {{ selectedBatch.paidCount }}</strong>
          </div>
        </div>

        <div class="table-wrap">
          <table class="crm-table">
            <thead>
              <tr>
                <th>公司 / 联系人</th>
                <th>邮箱</th>
                <th>投递与拦截状态</th>
                <th>操作 / 转化</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="(r, i) in selectedBatch.recipients" :key="i">
                <td>
                  <div class="rec-name">{{ r.targetName }}</div>
                  <div class="rec-sub">{{ r.contactName }}</div>
                </td>
                <td class="mono-cell">{{ r.email }}</td>
                <td>
                  <span
                    class="crm-badge"
                    :class="
                      r.status === 'replied'
                        ? 'crm-badge-brand'
                        : r.status === 'delivered' || r.status === 'sent'
                          ? 'crm-badge-teal'
                          : r.status === 'excluded_blacklist'
                            ? 'crm-badge-danger'
                            : 'crm-badge-warning'
                    "
                  >
                    {{
                      r.status === 'replied'
                        ? '已有效回信'
                        : r.status === 'delivered' || r.status === 'sent'
                          ? '已送达'
                          : r.status === 'excluded_blacklist'
                            ? '黑名单拦截'
                            : r.status === 'excluded_unsub'
                              ? '退订拦截'
                              : '缺失/退信'
                    }}
                  </span>
                  <div v-if="r.reason" class="rec-reason">{{ r.reason }}</div>
                </td>
                <td>
                  <button
                    v-if="r.status === 'delivered' || r.status === 'sent'"
                    class="crm-btn crm-btn-outline crm-btn-sm"
                    @click="emit('simulateReplyToTask', selectedBatch.id, r.email)"
                  >
                    <CalendarPlus :size="13" /> 回信转销售待办
                  </button>
                  <span v-else-if="r.status === 'replied'" class="crm-badge crm-badge-success">
                    <CheckCircle2 :size="12" /> 已同步工作台
                  </span>
                  <span v-else class="rec-blocked">
                    <ShieldAlert :size="12" /> 已拦截
                  </span>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </section>

    <!-- 模板新建 / 编辑弹窗 -->
    <div v-if="showTemplateModal" class="camp-modal-backdrop" @click.self="showTemplateModal = false">
      <div class="camp-modal crm-card">
        <header class="cm-head">
          <h3>{{ templateIsNew ? '新建双语营销模板' : '编辑双语营销模板' }}</h3>
          <button type="button" class="crm-btn crm-btn-outline crm-btn-sm" @click="showTemplateModal = false">
            <X :size="13" /> 关闭
          </button>
        </header>
        <div class="cm-form">
          <div class="f-row-2">
            <label class="f-row">
              <span>模板名称</span>
              <input v-model="templateForm.name" class="crm-input" placeholder="如：Q1 废铜展会回访模板" />
            </label>
            <label class="f-row">
              <span>模板分类</span>
              <select v-model="templateForm.category" class="crm-select">
                <option value="注册邀约">注册邀约</option>
                <option value="续费提醒">续费提醒</option>
                <option value="认证补件">认证补件</option>
                <option value="展会回访">展会回访</option>
              </select>
            </label>
          </div>
          <label class="f-row">
            <span>英文主题</span>
            <input v-model="templateForm.subjectEn" class="crm-input" />
          </label>
          <label class="f-row">
            <span>中文主题</span>
            <input v-model="templateForm.subjectZh" class="crm-input" />
          </label>
          <label class="f-row">
            <span>英文正文</span>
            <textarea v-model="templateForm.bodyEn" class="crm-textarea" rows="4" />
          </label>
          <label class="f-row">
            <span>中文正文</span>
            <textarea v-model="templateForm.bodyZh" class="crm-textarea" rows="4" />
          </label>
        </div>
        <footer class="cm-foot">
          <button type="button" class="crm-btn crm-btn-outline crm-btn-sm" @click="showTemplateModal = false">
            取消
          </button>
          <button type="button" class="crm-btn crm-btn-primary crm-btn-sm" @click="submitTemplateForm">
            {{ templateIsNew ? '创建模板' : '保存修改' }}
          </button>
        </footer>
      </div>
    </div>

    <!-- 批次编辑弹窗 -->
    <div v-if="showEditBatchModal" class="camp-modal-backdrop" @click.self="showEditBatchModal = false">
      <div class="camp-modal crm-card small">
        <header class="cm-head">
          <h3>编辑营销批次信息</h3>
          <button type="button" class="crm-btn crm-btn-outline crm-btn-sm" @click="showEditBatchModal = false">
            <X :size="13" /> 关闭
          </button>
        </header>
        <div class="cm-form">
          <label class="f-row">
            <span>批次名称 / 备注</span>
            <input v-model="batchEditForm.segmentName" class="crm-input" />
          </label>
          <label class="f-row">
            <span>时区投递策略</span>
            <input v-model="batchEditForm.timezoneStrategy" class="crm-input" />
          </label>
        </div>
        <footer class="cm-foot">
          <button type="button" class="crm-btn crm-btn-outline crm-btn-sm" @click="showEditBatchModal = false">
            取消
          </button>
          <button type="button" class="crm-btn crm-btn-primary crm-btn-sm" @click="submitBatchEdit">
            保存修改
          </button>
        </footer>
      </div>
    </div>

    <ConfirmDialog
      :open="Boolean(pendingDeleteTemplate)"
      title="确认删除营销模板"
      :description="`确定删除模板「${pendingDeleteTemplate?.name || ''}」？删除后无法在下拉列表中选用该模板（已发出历史批次不受影响）。`"
      confirm-text="确认删除"
      tone="danger"
      @confirm="confirmDeleteTemplate"
      @cancel="pendingDeleteTemplate = null"
    />

    <ConfirmDialog
      :open="Boolean(pendingDeleteBatch)"
      title="确认删除营销批次"
      :description="`确定删除批次「${pendingDeleteBatch?.id || ''}（${pendingDeleteBatch?.segmentName || ''}）」？删除后仅从本页追踪列表移除，已写入工作台的跟进任务与客户动态会保留。`"
      confirm-text="确认删除"
      tone="danger"
      @confirm="confirmDeleteBatch"
      @cancel="pendingDeleteBatch = null"
    />
  </div>
</template>

<style scoped>
.campaign-grid {
  display: grid;
  grid-template-columns: 1.05fr 1fr;
  gap: 16px;
  align-items: start;
}

.camp-panel {
  padding: 18px 20px;
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.panel-head h3 {
  font-size: 16px;
  color: var(--crm-ink);
}

.panel-head p {
  font-size: 12px;
  color: var(--crm-text-muted);
  margin-top: 3px;
}

.source-tabs {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 8px;
}

.src-tab {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  height: 36px;
  border-radius: var(--crm-radius-sm);
  border: 1px solid var(--crm-border-strong);
  background: #fff;
  font-size: 13px;
  font-weight: 500;
}

.src-tab.active {
  background: var(--crm-brand-soft);
  border-color: var(--crm-brand-border);
  color: var(--crm-brand-active);
  font-weight: 600;
}

.form-stack {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.f-row {
  display: flex;
  flex-direction: column;
  gap: 5px;
}

.f-row span {
  font-size: 12px;
  font-weight: 500;
  color: var(--crm-text-secondary);
}

.f-row-2 {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 10px;
}

.tpl-preview {
  padding: 12px;
  border-radius: var(--crm-radius-sm);
  background: var(--crm-bg-subtle);
  border: 1px solid var(--crm-border);
  font-size: 12px;
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.tp-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  flex-wrap: wrap;
}

.tp-title {
  font-weight: 600;
  color: var(--crm-ink);
}

.tp-ops {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
}

.bd-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 10px;
  flex-wrap: wrap;
  margin-bottom: 10px;
}

.bd-head strong {
  font-family: var(--crm-font-mono);
  font-size: 13px;
  color: var(--crm-ink);
  display: block;
}

.bd-sub {
  font-size: 11px;
  color: var(--crm-text-muted);
}

.bd-ops {
  display: flex;
  gap: 6px;
  flex-wrap: wrap;
}

.camp-modal-backdrop {
  position: fixed;
  inset: 0;
  z-index: 65;
  background: var(--crm-overlay);
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 20px;
}

.camp-modal {
  width: min(640px, 100%);
  max-height: 90vh;
  overflow-y: auto;
  padding: 18px 20px;
  display: flex;
  flex-direction: column;
  gap: 14px;
  box-shadow: var(--crm-shadow-md);
}

.camp-modal.small {
  width: min(460px, 100%);
}

.cm-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.cm-head h3 {
  font-size: 16px;
  color: var(--crm-ink);
}

.cm-form {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.cm-foot {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
}

.tp-body {
  white-space: pre-wrap;
  color: var(--crm-text-secondary);
  line-height: 1.5;
}

.tp-body.zh {
  padding-top: 6px;
  border-top: 1px dashed var(--crm-border-strong);
}

.preflight-box {
  padding: 12px 14px;
  border-radius: var(--crm-radius-md);
  background: #fff;
  border: 1px solid var(--crm-brand-border);
}

.pf-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  flex-wrap: wrap;
  font-size: 12px;
  margin-bottom: 10px;
}

.quota-chip {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  color: var(--crm-teal);
  font-weight: 600;
}

.pf-metrics {
  display: grid;
  grid-template-columns: repeat(5, 1fr);
  gap: 8px;
}

.pf-m {
  padding: 8px;
  border-radius: 7px;
  background: var(--crm-bg-subtle);
  text-align: center;
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.pf-m span {
  font-size: 11px;
  color: var(--crm-text-muted);
}

.pf-m strong {
  font-size: 16px;
  color: var(--crm-ink);
}

.pf-m.good strong { color: var(--crm-teal); }
.pf-m.warn strong { color: var(--crm-warning); }
.pf-m.danger strong { color: var(--crm-danger); }

.batch-pills {
  display: flex;
  gap: 8px;
  flex-wrap: wrap;
}

.batch-pill {
  text-align: left;
  padding: 8px 12px;
  border-radius: var(--crm-radius-sm);
  border: 1px solid var(--crm-border-strong);
  background: #fff;
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.batch-pill span {
  font-family: var(--crm-font-mono);
  font-size: 12px;
  font-weight: 600;
}

.batch-pill small {
  font-size: 11px;
  color: var(--crm-text-muted);
}

.batch-pill.active {
  background: var(--crm-brand-soft);
  border-color: var(--crm-brand-border);
}

.bd-kpis {
  display: grid;
  grid-template-columns: repeat(5, 1fr);
  gap: 8px;
  padding: 12px;
  border-radius: var(--crm-radius-sm);
  background: var(--crm-bg-subtle);
  margin-bottom: 12px;
}

.bd-kpis > div {
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.bd-kpis span {
  font-size: 11px;
  color: var(--crm-text-muted);
}

.bd-kpis strong {
  font-size: 15px;
  color: var(--crm-ink);
}

.danger-txt { color: var(--crm-danger) !important; }
.brand-txt { color: var(--crm-brand) !important; }
.teal-txt { color: var(--crm-teal) !important; }

.table-wrap {
  overflow-x: auto;
}

.crm-table {
  width: 100%;
  border-collapse: collapse;
  font-size: 12px;
}

.crm-table th,
.crm-table td {
  padding: 9px 10px;
  border-bottom: 1px solid var(--crm-divider);
  text-align: left;
  vertical-align: middle;
}

.crm-table th {
  font-weight: 600;
  color: var(--crm-text-secondary);
  background: var(--crm-bg-subtle);
}

.rec-name {
  font-weight: 600;
  color: var(--crm-ink);
}

.rec-sub,
.rec-reason {
  font-size: 11px;
  color: var(--crm-text-muted);
}

.mono-cell {
  font-family: var(--crm-font-mono);
  font-size: 11px;
}

.rec-blocked {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  font-size: 11px;
  color: var(--crm-text-muted);
}

@media (max-width: 1180px) {
  .campaign-grid {
    grid-template-columns: 1fr;
  }
}
</style>
