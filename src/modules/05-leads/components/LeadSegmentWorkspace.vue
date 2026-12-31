<script setup lang="ts">
import { computed, reactive, ref } from 'vue'
import {
  AlertTriangle,
  Archive,
  CalendarPlus,
  CheckCircle2,
  Copy,
  Download,
  Eye,
  Filter,
  Mail,
  Pencil,
  Plus,
  RefreshCw,
  Save,
  Trash2,
  UserMinus,
  UserPlus,
  Users,
} from 'lucide-vue-next'
import type { SharedLeadSummary } from '../../../shared/types'
import { maskSensitiveText, useCrmStore } from '../../../shared/crmSharedStore'
import { CrmEmptyState } from '../../../shared/ui'
import { getDynamicDateOffset, useLeadsModuleStore } from '../leadLocalStore'
import type { LeadFilterField, LeadSegment, LeadSegmentCondition } from '../leadTypes'

const props = defineProps<{
  mode: 'builder' | 'my_segments'
}>()

const emit = defineEmits<{
  switchMode: [mode: 'builder' | 'my_segments']
  openLead: [lead: SharedLeadSummary]
}>()

const crm = useCrmStore()
const leadsStore = useLeadsModuleStore()

const segForm = reactive({
  name: '',
  segmentType: 'dynamic' as 'dynamic' | 'static',
  matchLogic: 'all' as 'all' | 'any',
  visibility: '授权团队' as '本人可见' | '授权团队',
})

const conditions = ref<LeadSegmentCondition[]>([
  { id: 'c1', field: 'registerStatus', operator: 'equals', value: '未注册' },
])

const fieldOptions: { value: LeadFilterField; label: string }[] = [
  { value: 'country', label: '国家 / 地区' },
  { value: 'title', label: '职位' },
  { value: 'industry', label: '所属行业' },
  { value: 'interestedMaterial', label: '关注品类' },
  { value: 'registerStatus', label: '注册状态' },
  { value: 'source', label: '首次来源' },
  { value: 'campaignOrSession', label: '展会 / 渠道场次' },
  { value: 'newsSubscribed', label: '新闻订阅' },
  { value: 'tag', label: '自定义标签' },
  { value: 'mailStatus', label: '邮箱状态' },
  { value: 'ownerScope', label: '归属范围' },
]

const fieldLabelMap = Object.fromEntries(fieldOptions.map((o) => [o.value, o.label])) as Record<LeadFilterField, string>
const opLabelMap: Record<LeadSegmentCondition['operator'], string> = {
  equals: '等于',
  contains: '包含',
  not_equals: '不等于(排除)',
  is_empty: '为空/未知',
}

function getDefaultValueForField(field: LeadFilterField): string {
  if (field === 'registerStatus') return '未注册'
  if (field === 'source') return '展会'
  if (field === 'newsSubscribed') return '已订阅'
  if (field === 'mailStatus') return '可发送'
  if (field === 'ownerScope') return 'unconverted'
  return ''
}

function onConditionFieldChange(cond: LeadSegmentCondition) {
  cond.value = getDefaultValueForField(cond.field)
  if (cond.operator === 'is_empty') cond.operator = 'equals'
}

function addCondition() {
  conditions.value.push({
    id: `c-${Date.now()}`,
    field: 'country',
    operator: 'equals',
    value: '',
  })
}

function removeCondition(id: string) {
  conditions.value = conditions.value.filter((c) => c.id !== id)
}

const activeConditions = computed(() =>
  conditions.value.filter((c) => c.operator === 'is_empty' || c.value.trim() !== '')
)

const matchedLeads = computed(() =>
  leadsStore.evaluateLeadSegment(activeConditions.value, segForm.matchLogic)
)

interface RecipientAuditRow {
  lead: SharedLeadSummary
  email: string
  status: 'deliverable' | 'blacklisted' | 'unsubscribed_or_bounced' | 'duplicate' | 'missing'
  reason: string
}

function computeRecipientAudit(leads: SharedLeadSummary[]) {
  const seenEmails = new Set<string>()
  const rows: RecipientAuditRow[] = []
  let deliverable = 0
  let unsubscribedOrBounced = 0
  let blacklisted = 0
  let duplicateEmails = 0
  let missingEmail = 0

  leads.forEach((lead) => {
    const email = leadsStore.getLeadProfile(lead).email.trim()
    const lower = email.toLowerCase()
    if (leadsStore.isCompanyBlacklisted(lead.companyName)) {
      blacklisted += 1
      rows.push({ lead, email, status: 'blacklisted', reason: '所属企业整企禁联' })
      return
    }
    if (!email) {
      missingEmail += 1
      rows.push({ lead, email: '-', status: 'missing', reason: '缺失邮箱地址' })
      return
    }
    if (lead.mailStatus !== '可发送') {
      unsubscribedOrBounced += 1
      rows.push({ lead, email, status: 'unsubscribed_or_bounced', reason: `邮箱状态：${lead.mailStatus}` })
      return
    }
    if (seenEmails.has(lower)) {
      duplicateEmails += 1
      rows.push({ lead, email, status: 'duplicate', reason: '批次内重复邮箱（已自动去重）' })
      return
    }
    seenEmails.add(lower)
    deliverable += 1
    rows.push({ lead, email, status: 'deliverable', reason: '可发送' })
  })

  return {
    rows,
    matchedPersons: leads.length,
    deliverable,
    excludedTotal: unsubscribedOrBounced + blacklisted + duplicateEmails + missingEmail,
    unsubscribedOrBounced,
    blacklisted,
    duplicateEmails,
    missingEmail,
  }
}

function computeFirstContactAudit(leads: SharedLeadSummary[]) {
  let assignedValid = 0
  let poolUnassigned = 0
  let blacklisted = 0
  leads.forEach((l) => {
    if (leadsStore.isCompanyBlacklisted(l.companyName)) blacklisted += 1
    else if (!l.ownerName) poolUnassigned += 1
    else assignedValid += 1
  })
  return { assignedValid, poolUnassigned, blacklisted }
}

const recipientAudit = computed(() => computeRecipientAudit(matchedLeads.value))

// 预览收件人与发信确认弹窗（PDF P4 / P17）
const showRecipientPreview = ref(false)
const inviteTemplate = ref('SUNSHINE 双语注册邀约函（标准版）')
const inviteTemplates = [
  'SUNSHINE 双语注册邀约函（标准版）',
  '北美废铜买家专属注册邀请 + 每日报价订阅',
  '展会后复联 & 免费发布 SUNSHINE Leads 指南',
  '每周再生金属行情快讯 & 供需撮合推荐',
  '沉睡未注册线索二次促活邀约函',
]

// 批量安排首联配置弹窗（PDF P17：可配置日期/时间/主题，公海未分配对象自动跳过提示）
const showFirstContactModal = ref(false)
const firstContactForm = reactive({
  dueDate: getDynamicDateOffset(1),
  dueTime: '14:00',
  taskTitle: '',
})
const firstContactAudit = computed(() => computeFirstContactAudit(matchedLeads.value))

function handleExecute(action: '仅保存' | '注册邀约邮件' | '批量安排首联') {
  const finalName = segForm.name.trim() || `线索客群 (${matchedLeads.value.length}人 · ${getDynamicDateOffset(0)})`
  const saved = leadsStore.saveLeadSegmentAndExecute({
    name: finalName,
    segmentType: segForm.segmentType,
    matchLogic: segForm.matchLogic,
    conditions: activeConditions.value,
    targetLeads: matchedLeads.value,
    visibility: segForm.visibility,
    executeAction: action,
    templateName: action === '注册邀约邮件' ? inviteTemplate.value : undefined,
    firstContactConfig:
      action === '批量安排首联'
        ? {
            dueDate: firstContactForm.dueDate,
            dueTime: firstContactForm.dueTime,
            taskTitle: firstContactForm.taskTitle,
          }
        : undefined,
  })
  showRecipientPreview.value = false
  showFirstContactModal.value = false
  if (saved) {
    segForm.name = ''
    emit('switchMode', 'my_segments')
  }
}

function handleDeleteSegment(seg: LeadSegment) {
  if (typeof window !== 'undefined' && !window.confirm(`确认永久删除草稿客群「${seg.name}」吗？（不会影响原线索档案）`)) {
    return
  }
  leadsStore.deleteLeadSegment(seg.id)
}

// 我的客群视图（含归档过滤、改名、查看建群条件、固定客群增减成员）
const showArchived = ref(false)
const visibleSegments = computed(() =>
  leadsStore.localState.segments.filter((s) => {
    const canSee =
      s.visibility === '授权团队' ||
      s.ownerName === crm.currentUser.value.name ||
      crm.currentUser.value.role === 'manager' ||
      crm.currentUser.value.role === 'admin'
    if (!canSee) return false
    return showArchived.value ? Boolean(s.isArchived) : !s.isArchived
  })
)

const expandedCondSegIds = ref<string[]>([])
function toggleShowConditions(segId: string) {
  if (expandedCondSegIds.value.includes(segId)) {
    expandedCondSegIds.value = expandedCondSegIds.value.filter((x) => x !== segId)
  } else {
    expandedCondSegIds.value.push(segId)
  }
}

const renamingSegId = ref<string | null>(null)
const renameDraft = ref('')
function startRename(seg: LeadSegment) {
  renamingSegId.value = seg.id
  renameDraft.value = seg.name
}
function confirmRename(segId: string) {
  if (renameDraft.value.trim()) {
    leadsStore.renameLeadSegment(segId, renameDraft.value)
  }
  renamingSegId.value = null
}

// 固定客群成员管理弹窗
const managingStaticSeg = ref<LeadSegment | null>(null)
const addMemberLeadId = ref('')
const staticSegMembers = computed(() => {
  if (!managingStaticSeg.value) return []
  return managingStaticSeg.value.staticLeadIds
    .map((id) => crm.state.leads.find((l) => l.id === id))
    .filter((l): l is SharedLeadSummary => Boolean(l))
})
const availableLeadsToAdd = computed(() => {
  if (!managingStaticSeg.value) return []
  const existing = new Set(managingStaticSeg.value.staticLeadIds)
  return crm.state.leads.filter((l) => !existing.has(l.id))
})

function handleAddStaticMember() {
  if (!managingStaticSeg.value || !addMemberLeadId.value) return
  leadsStore.addMemberToStaticSegment(managingStaticSeg.value.id, addMemberLeadId.value)
  addMemberLeadId.value = ''
}

const activeBatchSnapshot = ref<{ segName: string; batchId: string; leads: SharedLeadSummary[] } | null>(null)

function openBatchSnapshot(seg: LeadSegment, batchId: string, leadIds: string[]) {
  const list = leadIds
    .map((id) => crm.state.leads.find((l) => l.id === id))
    .filter((l): l is SharedLeadSummary => Boolean(l))
  activeBatchSnapshot.value = { segName: seg.name, batchId, leads: list }
}

function liveMatchedCount(seg: LeadSegment): number {
  return leadsStore.getSegmentLiveLeads(seg).length
}

// 已创建客群二次执行：发起邮件营销 / 批量安排首联 / 导出当前名单 CSV
const execEmailSeg = ref<LeadSegment | null>(null)
const execEmailTemplate = ref(inviteTemplates[0])
const execEmailLeads = computed(() =>
  execEmailSeg.value ? leadsStore.getSegmentLiveLeads(execEmailSeg.value) : []
)
const execEmailAudit = computed(() => computeRecipientAudit(execEmailLeads.value))

function openExistingEmailModal(seg: LeadSegment) {
  execEmailSeg.value = seg
  execEmailTemplate.value = inviteTemplates[0]
}

function confirmExistingEmail() {
  if (!execEmailSeg.value) return
  const ok = leadsStore.executeExistingLeadSegment({
    segId: execEmailSeg.value.id,
    executeAction: '注册邀约邮件',
    templateName: execEmailTemplate.value,
  })
  if (ok) execEmailSeg.value = null
}

const execFirstContactSeg = ref<LeadSegment | null>(null)
const execFirstContactForm = reactive({
  dueDate: getDynamicDateOffset(1),
  dueTime: '14:00',
  taskTitle: '',
})
const execFirstContactLeads = computed(() =>
  execFirstContactSeg.value ? leadsStore.getSegmentLiveLeads(execFirstContactSeg.value) : []
)
const execFirstContactAudit = computed(() => computeFirstContactAudit(execFirstContactLeads.value))

function openExistingFirstContactModal(seg: LeadSegment) {
  execFirstContactSeg.value = seg
  execFirstContactForm.dueDate = getDynamicDateOffset(1)
  execFirstContactForm.dueTime = '14:00'
  execFirstContactForm.taskTitle = ''
}

function confirmExistingFirstContact() {
  if (!execFirstContactSeg.value) return
  const ok = leadsStore.executeExistingLeadSegment({
    segId: execFirstContactSeg.value.id,
    executeAction: '批量安排首联',
    firstContactConfig: {
      dueDate: execFirstContactForm.dueDate,
      dueTime: execFirstContactForm.dueTime,
      taskTitle: execFirstContactForm.taskTitle,
    },
  })
  if (ok) execFirstContactSeg.value = null
}

function csvCell(value: string): string {
  const s = String(value ?? '').replace(/"/g, '""')
  return `"${s}"`
}

function exportSegmentCsv(seg: LeadSegment) {
  const leads = leadsStore.getSegmentLiveLeads(seg)
  if (leads.length === 0) {
    crm.notifyToast(`客群「${seg.name}」当前无成员可导出`, 'warning')
    return
  }
  const headers = [
    '线索编号',
    '姓名',
    '职位',
    '所属公司',
    '国家/地区',
    '关注品类',
    '注册状态',
    '邮箱状态',
    '邮箱',
    '电话',
    '当前负责人',
    '首次来源',
  ]
  const rows = leads.map((lead) => {
    const profile = leadsStore.getLeadProfile(lead)
    const masked = leadsStore.shouldMaskLeadForUser(lead, crm.currentUser.value)
    return [
      lead.leadCode,
      lead.name,
      lead.title,
      lead.companyName,
      lead.country,
      lead.interestedMaterial,
      lead.registerStatus,
      lead.mailStatus,
      maskSensitiveText(profile.email, masked),
      maskSensitiveText(profile.phone, masked),
      lead.ownerName || '线索公海',
      lead.source,
    ]
      .map(csvCell)
      .join(',')
  })
  const csvContent = '\uFEFF' + [headers.map(csvCell).join(','), ...rows].join('\r\n')
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  const safeName = seg.name.replace(/[\\/:*?"<>|]/g, '_')
  a.href = url
  a.download = `${safeName}_名单_${getDynamicDateOffset(0)}.csv`
  document.body.appendChild(a)
  a.click()
  document.body.removeChild(a)
  URL.revokeObjectURL(url)
  crm.notifyToast(`已导出客群「${seg.name}」当前名单（${leads.length} 人，脱敏规则已自动生效）`)
}

// 查看当前实时成员名单弹窗（动态客群重算后可直接核对命中成员）
const viewingLiveMembersSeg = ref<LeadSegment | null>(null)
const viewingLiveMembers = computed(() =>
  viewingLiveMembersSeg.value ? leadsStore.getSegmentLiveLeads(viewingLiveMembersSeg.value) : []
)
</script>

<template>
  <!-- 模式 A：线索客群构建器 -->
  <div v-if="props.mode === 'builder'" class="lsw-grid">
    <section class="crm-card lsw-panel">
      <div class="lsw-head">
        <div>
          <h3>第 1 步：组合筛选条件（按人去重）</h3>
          <p>按个人主档去重（同一家公司可保留多位不同联系人），右侧实时预览命中名单</p>
        </div>
        <select v-model="segForm.matchLogic" class="crm-select">
          <option value="all">满足全部条件 (AND)</option>
          <option value="any">满足任一条件 (OR)</option>
        </select>
      </div>

      <div class="lsw-cond-box">
        <div class="lsw-cond-head">
          <span><Filter :size="14" /> 筛选条件组合</span>
          <button class="crm-btn crm-btn-outline crm-btn-sm" @click="addCondition">
            <Plus :size="13" />
            添加条件
          </button>
        </div>
        <div v-for="cond in conditions" :key="cond.id" class="lsw-cond-row">
          <select v-model="cond.field" class="crm-select" @change="onConditionFieldChange(cond)">
            <option v-for="opt in fieldOptions" :key="opt.value" :value="opt.value">{{ opt.label }}</option>
          </select>
          <select v-model="cond.operator" class="crm-select">
            <option value="equals">等于</option>
            <option value="contains">包含</option>
            <option value="not_equals">不等于(排除)</option>
            <option value="is_empty">为空 / 未知</option>
          </select>
          <span v-if="cond.operator === 'is_empty'" class="lsw-empty-op-tip">无需填值（匹配空值或未知）</span>
          <select v-else-if="cond.field === 'registerStatus'" v-model="cond.value" class="crm-select">
            <option value="未注册">未注册</option>
            <option value="已注册">已注册</option>
          </select>
          <select v-else-if="cond.field === 'source'" v-model="cond.value" class="crm-select">
            <option value="展会">展会</option>
            <option value="官网">官网</option>
            <option value="社媒">社媒</option>
            <option value="公开名录">公开名录</option>
            <option value="历史合规表格">历史合规表格</option>
          </select>
          <select v-else-if="cond.field === 'newsSubscribed'" v-model="cond.value" class="crm-select">
            <option value="已订阅">已订阅</option>
            <option value="未订阅">未订阅</option>
          </select>
          <select v-else-if="cond.field === 'mailStatus'" v-model="cond.value" class="crm-select">
            <option value="可发送">可发送</option>
            <option value="已退订">已退订</option>
            <option value="退信">退信</option>
          </select>
          <select v-else-if="cond.field === 'ownerScope'" v-model="cond.value" class="crm-select">
            <option value="unconverted">未转化为公司客户</option>
            <option value="mine">仅我的线索</option>
            <option value="pool">仅线索公海</option>
          </select>
          <input v-else v-model="cond.value" class="crm-input" placeholder="输入筛选值（留空则不生效）..." />
          <button class="crm-btn crm-btn-outline crm-btn-sm" @click="removeCondition(cond.id)">
            <Trash2 :size="13" />
          </button>
        </div>
      </div>

      <!-- 第 2 步：命名与保存配置 -->
      <div class="lsw-form-grid">
        <div class="lsw-col-2">
          <label class="lsw-label">第 2 步：客群名称（留空将自动按日期与人数命名）</label>
          <input v-model="segForm.name" class="crm-input lsw-full" placeholder="如：美国废铜 · 未注册联系人" />
        </div>
        <div>
          <label class="lsw-label">客群类型</label>
          <select v-model="segForm.segmentType" class="crm-select lsw-full">
            <option value="dynamic">动态客群（已注册成员下次刷新自动移出，不自动发信）</option>
            <option value="static">固定客群（锁定当前名单快照，便于批次复盘）</option>
          </select>
        </div>
        <div>
          <label class="lsw-label">可见范围</label>
          <select v-model="segForm.visibility" class="crm-select lsw-full">
            <option value="授权团队">授权团队可见</option>
            <option value="本人可见">仅本人可见</option>
          </select>
        </div>
      </div>

      <!-- 四数分离预览 & 执行按钮 -->
      <div class="lsw-summary-bar">
        <div class="lsw-metric">
          <span>按人命中</span>
          <strong class="tabular-nums">{{ recipientAudit.matchedPersons }} 人</strong>
        </div>
        <div class="lsw-metric teal">
          <span>去重可发邮箱</span>
          <strong class="tabular-nums">{{ recipientAudit.deliverable }} 封</strong>
        </div>
        <div class="lsw-metric warn">
          <span>自动剔除（退订/黑名单/重邮/缺邮）</span>
          <strong class="tabular-nums">{{ recipientAudit.excludedTotal }} 人</strong>
        </div>
      </div>

      <div class="lsw-actions">
        <button class="crm-btn crm-btn-outline" :disabled="matchedLeads.length === 0" @click="handleExecute('仅保存')">
          <Save :size="14" />
          仅保存客群
        </button>
        <button
          class="crm-btn crm-btn-soft"
          :disabled="crm.currentUser.value.role === 'auditor' || matchedLeads.length === 0"
          @click="showFirstContactModal = true"
        >
          <CalendarPlus :size="14" />
          保存并批量安排首联
        </button>
        <button
          class="crm-btn crm-btn-primary"
          :disabled="crm.currentUser.value.role === 'auditor' || recipientAudit.deliverable === 0"
          @click="showRecipientPreview = true"
        >
          <Mail :size="14" />
          预览收件人并发起注册邀约 ({{ recipientAudit.deliverable }})
        </button>
      </div>
    </section>

    <!-- 右侧实时命中名单预览（按人去重，同公司可保留多人） -->
    <section class="crm-card lsw-panel">
      <div class="lsw-head">
        <div>
          <h3>命中线索实时预览（{{ matchedLeads.length }} 人）</h3>
          <p>同一家公司可保留多位不同联系人；已退订或所属公司禁联将在发信时自动剔除</p>
        </div>
        <button
          v-if="matchedLeads.length > 0"
          class="crm-btn crm-btn-outline crm-btn-sm"
          @click="showRecipientPreview = true"
        >
          <Eye :size="13" />
          预览收件人明细
        </button>
      </div>

      <CrmEmptyState
        v-if="matchedLeads.length === 0"
        title="当前条件未命中任何线索"
        description="请调整上方筛选条件或切换「满足任一条件 (OR)」。"
      />

      <div v-else class="lsw-preview-list">
        <div
          v-for="lead in matchedLeads"
          :key="lead.id"
          class="lsw-preview-row"
          @click="emit('openLead', lead)"
        >
          <div class="lsw-pr-main">
            <strong>{{ lead.name }}</strong>
            <span class="lsw-pr-code">{{ lead.leadCode }}</span>
            <span class="crm-badge" :class="lead.registerStatus === '已注册' ? 'crm-badge-teal' : 'crm-badge-neutral'">
              {{ lead.registerStatus }}
            </span>
            <span
              class="crm-badge"
              :class="lead.mailStatus === '可发送' ? 'crm-badge-info' : 'crm-badge-danger'"
            >
              {{ lead.mailStatus }}
            </span>
            <span v-if="leadsStore.isCompanyBlacklisted(lead.companyName)" class="crm-badge crm-badge-danger">
              企业禁联
            </span>
          </div>
          <p class="lsw-pr-sub">
            {{ lead.title }} · {{ lead.companyName }} ({{ lead.country }}) · {{ leadsStore.getLeadProfile(lead).industry }} · {{ lead.interestedMaterial }} ·
            {{ maskSensitiveText(leadsStore.getLeadProfile(lead).email, leadsStore.shouldMaskLeadForUser(lead, crm.currentUser.value)) }}
          </p>
        </div>
      </div>
    </section>

    <!-- 预览收件人 & 邮件模板确认弹窗（PDF P4 / P17） -->
    <div v-if="showRecipientPreview" class="lsw-modal-backdrop" @click.self="showRecipientPreview = false">
      <div class="lsw-modal crm-card">
        <header class="lsw-modal-head">
          <div>
            <h3>预览收件人明细 & 选择注册邀约模板</h3>
            <p>
              命中 {{ recipientAudit.matchedPersons }} 人 · 拟发送 <strong>{{ recipientAudit.deliverable }}</strong> 封 ·
              剔除 {{ recipientAudit.excludedTotal }} 人（退订/退信 {{ recipientAudit.unsubscribedOrBounced }} · 禁联 {{ recipientAudit.blacklisted }} · 重复邮箱 {{ recipientAudit.duplicateEmails }} · 缺失 {{ recipientAudit.missingEmail }}）
            </p>
          </div>
          <button class="crm-btn crm-btn-outline crm-btn-sm" @click="showRecipientPreview = false">关闭</button>
        </header>
        <div class="lsw-modal-body">
          <div class="lsw-tpl-box">
            <label class="lsw-label">选择双语邮件模板</label>
            <select v-model="inviteTemplate" class="crm-select lsw-full">
              <option v-for="tpl in inviteTemplates" :key="tpl" :value="tpl">{{ tpl }}</option>
            </select>
          </div>
          <div
            v-for="row in recipientAudit.rows"
            :key="row.lead.id"
            class="lsw-preview-row"
            :class="{ excluded: row.status !== 'deliverable' }"
          >
            <div class="lsw-pr-main">
              <strong>{{ row.lead.name }}</strong>
              <span class="lsw-pr-code">{{ row.lead.companyName }}</span>
              <span
                class="crm-badge"
                :class="row.status === 'deliverable' ? 'crm-badge-teal' : 'crm-badge-danger'"
              >
                {{ row.reason }}
              </span>
            </div>
            <p class="lsw-pr-sub">
              邮箱：{{ maskSensitiveText(row.email, leadsStore.shouldMaskLeadForUser(row.lead, crm.currentUser.value)) }}
            </p>
          </div>
        </div>
        <footer class="lsw-modal-foot">
          <button class="crm-btn crm-btn-outline crm-btn-sm" @click="showRecipientPreview = false">返回调整</button>
          <button
            class="crm-btn crm-btn-primary crm-btn-sm"
            :disabled="crm.currentUser.value.role === 'auditor' || recipientAudit.deliverable === 0"
            @click="handleExecute('注册邀约邮件')"
          >
            <Mail :size="13" />
            确认保存并发出 {{ recipientAudit.deliverable }} 封邀约
          </button>
        </footer>
      </div>
    </div>

    <!-- 批量安排首联配置弹窗（PDF P17） -->
    <div v-if="showFirstContactModal" class="lsw-modal-backdrop" @click.self="showFirstContactModal = false">
      <div class="lsw-modal crm-card">
        <header class="lsw-modal-head">
          <div>
            <h3>配置批量首联日程（同步至各负责人 My工作台）</h3>
            <p>同一对象同一事项自动沿用已有未结任务，不重复建单</p>
          </div>
          <button class="crm-btn crm-btn-outline crm-btn-sm" @click="showFirstContactModal = false">关闭</button>
        </header>
        <div class="lsw-modal-body">
          <div class="lsw-form-grid">
            <div>
              <label class="lsw-label">计划首联日期 *</label>
              <input v-model="firstContactForm.dueDate" type="date" class="crm-input lsw-full" />
            </div>
            <div>
              <label class="lsw-label">计划时间 *</label>
              <input v-model="firstContactForm.dueTime" type="time" class="crm-input lsw-full" />
            </div>
            <div class="lsw-col-2">
              <label class="lsw-label">任务标题前缀（可选）</label>
              <input
                v-model="firstContactForm.taskTitle"
                class="crm-input lsw-full"
                placeholder="如：节后废铜需求首联回访"
              />
            </div>
          </div>

          <div class="lsw-tpl-box">
            <strong>本次派单校验摘要：</strong>
            <p class="lsw-pr-sub">
              可派发给原负责人：<strong>{{ firstContactAudit.assignedValid }} 人</strong>
              <template v-if="firstContactAudit.poolUnassigned > 0">
                · 公海未分配跳过：<strong>{{ firstContactAudit.poolUnassigned }} 人</strong>
              </template>
              <template v-if="firstContactAudit.blacklisted > 0">
                · 黑名单拦截：<strong>{{ firstContactAudit.blacklisted }} 人</strong>
              </template>
            </p>
            <p v-if="firstContactAudit.poolUnassigned > 0" class="lsw-pool-warn">
              <AlertTriangle :size="13" />
              按规则（PDF P17），公海未分配线索不可直接派发首联任务，将自动跳过（请先认领或交主管指派）。
            </p>
          </div>
        </div>
        <footer class="lsw-modal-foot">
          <button class="crm-btn crm-btn-outline crm-btn-sm" @click="showFirstContactModal = false">取消</button>
          <button
            class="crm-btn crm-btn-primary crm-btn-sm"
            :disabled="firstContactAudit.assignedValid === 0"
            @click="handleExecute('批量安排首联')"
          >
            <CalendarPlus :size="13" />
            确认保存并派发 {{ firstContactAudit.assignedValid }} 项首联任务
          </button>
        </footer>
      </div>
    </div>
  </div>

  <!-- 模式 B：我的客群（批次追踪、建群条件、改名/复制/归档、分级删除、固定成员管理） -->
  <div v-else class="lsw-my-wrap">
    <div class="lsw-my-bar">
      <div class="lsw-archive-tabs">
        <button :class="{ active: !showArchived }" @click="showArchived = false">使用中客群</button>
        <button :class="{ active: showArchived }" @click="showArchived = true">已归档客群</button>
      </div>
      <button class="crm-btn crm-btn-primary crm-btn-sm" @click="emit('switchMode', 'builder')">
        <Plus :size="13" />
        新建线索客群
      </button>
    </div>

    <CrmEmptyState
      v-if="visibleSegments.length === 0"
      :title="showArchived ? '暂无已归档客群' : '暂无线索客群'"
      :description="showArchived ? '归档的客群会保留在此处，且不会删除原线索档案。' : '前往「线索客群构建」组合条件建群，或在台账中勾选线索另存为固定客群。'"
    >
      <template v-if="!showArchived" #actions>
        <button class="crm-btn crm-btn-primary" @click="emit('switchMode', 'builder')">
          去创建线索客群
        </button>
      </template>
    </CrmEmptyState>

    <div v-else class="lsw-seg-list">
      <article v-for="seg in visibleSegments" :key="seg.id" class="crm-card lsw-seg-card">
        <div class="lsw-seg-top">
          <div>
            <div class="lsw-seg-title-row">
              <template v-if="renamingSegId === seg.id">
                <input
                  v-model="renameDraft"
                  class="crm-input"
                  style="min-width: 240px;"
                  @keyup.enter="confirmRename(seg.id)"
                />
                <button class="crm-btn crm-btn-primary crm-btn-sm" @click="confirmRename(seg.id)">保存</button>
                <button class="crm-btn crm-btn-outline crm-btn-sm" @click="renamingSegId = null">取消</button>
              </template>
              <template v-else>
                <h3>{{ seg.name }}</h3>
                <span class="crm-badge" :class="seg.segmentType === 'dynamic' ? 'crm-badge-brand' : 'crm-badge-info'">
                  {{ seg.segmentType === 'dynamic' ? '动态客群' : '固定快照' }}
                </span>
                <span class="crm-badge crm-badge-neutral">{{ seg.visibility }}</span>
                <span v-if="seg.lastRefreshDiff" class="crm-badge crm-badge-teal">
                  上次重算：+{{ seg.lastRefreshDiff.added }} / -{{ seg.lastRefreshDiff.removed }}
                </span>
              </template>
            </div>
            <p class="lsw-seg-meta">
              创建人：{{ seg.ownerName }} · 最近更新：{{ seg.updatedAt }} · 当前口径人数：<strong>{{ liveMatchedCount(seg) }} 人</strong>
            </p>
          </div>
          <div class="lsw-seg-ops">
            <button class="crm-btn crm-btn-outline crm-btn-sm" @click="viewingLiveMembersSeg = seg">
              <Eye :size="12" />
              当前成员 ({{ liveMatchedCount(seg) }})
            </button>
            <button class="crm-btn crm-btn-outline crm-btn-sm" @click="toggleShowConditions(seg.id)">
              <Filter :size="12" />
              {{ expandedCondSegIds.includes(seg.id) ? '收起条件' : '建群条件' }}
            </button>
            <button
              v-if="seg.segmentType === 'dynamic' && !seg.isArchived"
              class="crm-btn crm-btn-outline crm-btn-sm"
              @click="leadsStore.refreshDynamicLeadSegment(seg.id)"
            >
              <RefreshCw :size="12" />
              刷新重算
            </button>
            <button
              v-if="seg.segmentType === 'static' && !seg.isArchived"
              class="crm-btn crm-btn-outline crm-btn-sm"
              @click="managingStaticSeg = seg"
            >
              <Users :size="12" />
              增减成员
            </button>
            <button class="crm-btn crm-btn-outline crm-btn-sm" title="改名" @click="startRename(seg)">
              <Pencil :size="12" />
            </button>
            <button class="crm-btn crm-btn-outline crm-btn-sm" title="复制客群" @click="leadsStore.duplicateLeadSegment(seg.id)">
              <Copy :size="12" />
            </button>
            <button
              class="crm-btn crm-btn-outline crm-btn-sm"
              :title="seg.isArchived ? '恢复客群' : '归档客群（不删除原档案）'"
              @click="leadsStore.toggleArchiveLeadSegment(seg.id)"
            >
              <Archive :size="12" />
              {{ seg.isArchived ? '恢复' : '归档' }}
            </button>
            <button
              v-if="leadsStore.canDeleteLeadSegment(seg, crm.currentUser.value)"
              class="crm-btn crm-btn-outline crm-btn-sm lsw-del-btn"
              title="删除未执行过营销/派单的草稿客群"
              @click="handleDeleteSegment(seg)"
            >
              <Trash2 :size="12" />
              删除
            </button>
          </div>
        </div>

        <!-- 已创建客群业务执行栏（支持固定/动态客群反复发起多波次邮件营销、批量首联与导出） -->
        <div v-if="!seg.isArchived" class="lsw-seg-exec-bar">
          <div class="lsw-seg-exec-btns">
            <button
              class="crm-btn crm-btn-primary crm-btn-sm"
              :disabled="crm.currentUser.value.role === 'auditor' || liveMatchedCount(seg) === 0"
              @click="openExistingEmailModal(seg)"
            >
              <Mail :size="13" />
              发起邮件营销 / 注册邀约
            </button>
            <button
              class="crm-btn crm-btn-soft crm-btn-sm"
              :disabled="crm.currentUser.value.role === 'auditor' || liveMatchedCount(seg) === 0"
              @click="openExistingFirstContactModal(seg)"
            >
              <CalendarPlus :size="13" />
              批量安排首联
            </button>
            <button
              class="crm-btn crm-btn-outline crm-btn-sm"
              :disabled="liveMatchedCount(seg) === 0"
              @click="exportSegmentCsv(seg)"
            >
              <Download :size="13" />
              导出名单 (CSV)
            </button>
          </div>
          <span class="lsw-seg-exec-hint">
            {{ seg.segmentType === 'static' ? '固定名单可反复分波次执行，每次追加独立批次统计' : '执行时按最新动态口径命中，自动去重并拦截退订/禁联' }}
          </span>
        </div>

        <!-- 建群条件展开区 -->
        <div v-if="expandedCondSegIds.includes(seg.id)" class="lsw-cond-pill-box">
          <span class="lsw-cond-logic">
            {{ seg.matchLogic === 'all' ? '满足全部条件 (AND)' : '满足任一条件 (OR)' }}：
          </span>
          <span v-if="!seg.conditions.length" class="lsw-pr-code">手工勾选固定名单（无自动筛选规则）</span>
          <span v-for="c in seg.conditions" :key="c.id" class="crm-badge crm-badge-neutral">
            {{ fieldLabelMap[c.field] || c.field }} {{ opLabelMap[c.operator] || c.operator }} {{ c.operator === 'is_empty' ? '' : c.value }}
          </span>
        </div>

        <div class="lsw-batches">
          <div v-for="batch in seg.batches" :key="batch.batchId" class="lsw-batch-card">
            <div class="lsw-batch-head">
              <div>
                <strong>{{ batch.actionType }}</strong>
                <span class="lsw-batch-id">{{ batch.batchId }} · {{ batch.executedAt }}</span>
              </div>
              <button
                class="crm-btn crm-btn-outline crm-btn-sm"
                @click="openBatchSnapshot(seg, batch.batchId, batch.snapshotLeadIds)"
              >
                <Users :size="13" />
                查看批次名单快照 ({{ batch.snapshotLeadIds.length }})
              </button>
            </div>

            <div class="lsw-funnel-grid tabular-nums">
              <div><span>命中人数</span><strong>{{ batch.matchedCount }}</strong></div>
              <div><span>去重可发</span><strong>{{ batch.dedupedDeliverableCount }}</strong></div>
              <div><span>实发</span><strong>{{ batch.sentCount }}</strong></div>
              <div><span>送达</span><strong>{{ batch.deliveredCount }}</strong></div>
              <div><span>退信</span><strong>{{ batch.bouncedCount }}</strong></div>
              <div><span>有效回复</span><strong>{{ batch.repliedCount }}</strong></div>
              <div class="highlight"><span>完成注册</span><strong>{{ batch.registeredCount }}</strong></div>
              <div v-if="batch.newTasksCreated || batch.reusedTasksCount">
                <span>首联任务</span>
                <strong>新建 {{ batch.newTasksCreated }} / 沿用 {{ batch.reusedTasksCount }}</strong>
              </div>
            </div>

            <p class="lsw-batch-advice">
              <CheckCircle2 :size="13" />
              {{ batch.nextAdvice }}
            </p>
          </div>
        </div>
      </article>
    </div>

    <!-- 固定客群手动增减成员弹窗 -->
    <div v-if="managingStaticSeg" class="lsw-modal-backdrop" @click.self="managingStaticSeg = null">
      <div class="lsw-modal crm-card">
        <header class="lsw-modal-head">
          <div>
            <h3>固定客群成员管理 · {{ managingStaticSeg.name }}</h3>
            <p>支持手动增减成员；成员变动不影响历史已执行批次的快照统计</p>
          </div>
          <button class="crm-btn crm-btn-outline crm-btn-sm" @click="managingStaticSeg = null">关闭</button>
        </header>
        <div class="lsw-modal-body">
          <div class="lsw-add-member-row">
            <select v-model="addMemberLeadId" class="crm-select" style="flex: 1;">
              <option value="">选择要补充进固定客群的线索...</option>
              <option v-for="l in availableLeadsToAdd" :key="l.id" :value="l.id">
                {{ l.name }} ({{ l.companyName }} · {{ l.country }})
              </option>
            </select>
            <button
              class="crm-btn crm-btn-primary crm-btn-sm"
              :disabled="!addMemberLeadId"
              @click="handleAddStaticMember"
            >
              <UserPlus :size="13" />
              加入成员
            </button>
          </div>

          <div v-for="lead in staticSegMembers" :key="lead.id" class="lsw-static-member-row">
            <div>
              <strong>{{ lead.name }}</strong>
              <span class="lsw-pr-code"> {{ lead.leadCode }} · {{ lead.companyName }}</span>
            </div>
            <button
              class="crm-btn crm-btn-outline crm-btn-sm"
              @click="leadsStore.removeMemberFromStaticSegment(managingStaticSeg.id, lead.id)"
            >
              <UserMinus :size="12" />
              移出
            </button>
          </div>
        </div>
      </div>
    </div>

    <!-- 批次名单快照弹窗 -->
    <div v-if="activeBatchSnapshot" class="lsw-modal-backdrop" @click.self="activeBatchSnapshot = null">
      <div class="lsw-modal crm-card">
        <header class="lsw-modal-head">
          <div>
            <h3>批次名单快照 · {{ activeBatchSnapshot.batchId }}</h3>
            <p>{{ activeBatchSnapshot.segName }}（历史快照锁定，不受后续退群影响）</p>
          </div>
          <button class="crm-btn crm-btn-outline crm-btn-sm" @click="activeBatchSnapshot = null">关闭</button>
        </header>
        <div class="lsw-modal-body">
          <div
            v-for="lead in activeBatchSnapshot.leads"
            :key="lead.id"
            class="lsw-preview-row"
            @click="emit('openLead', lead); activeBatchSnapshot = null"
          >
            <div class="lsw-pr-main">
              <strong>{{ lead.name }}</strong>
              <span class="lsw-pr-code">{{ lead.leadCode }}</span>
              <span class="crm-badge" :class="lead.registerStatus === '已注册' ? 'crm-badge-teal' : 'crm-badge-neutral'">
                {{ lead.registerStatus }}
              </span>
            </div>
            <p class="lsw-pr-sub">{{ lead.companyName }} ({{ lead.country }}) · {{ lead.interestedMaterial }}</p>
          </div>
        </div>
      </div>
    </div>

    <!-- 已创建客群：二次邮件营销 / 注册邀约确认弹窗 -->
    <div v-if="execEmailSeg" class="lsw-modal-backdrop" @click.self="execEmailSeg = null">
      <div class="lsw-modal crm-card">
        <header class="lsw-modal-head">
          <div>
            <h3>发起邮件营销 / 注册邀约 · {{ execEmailSeg.name }}</h3>
            <p>
              当前口径命中 {{ execEmailAudit.matchedPersons }} 人 · 拟实发 <strong>{{ execEmailAudit.deliverable }}</strong> 封 ·
              自动剔除 {{ execEmailAudit.excludedTotal }} 人（退订/退信 {{ execEmailAudit.unsubscribedOrBounced }} · 禁联 {{ execEmailAudit.blacklisted }} · 重复邮箱 {{ execEmailAudit.duplicateEmails }} · 缺失 {{ execEmailAudit.missingEmail }}）
            </p>
          </div>
          <button class="crm-btn crm-btn-outline crm-btn-sm" @click="execEmailSeg = null">关闭</button>
        </header>
        <div class="lsw-modal-body">
          <div class="lsw-tpl-box">
            <label class="lsw-label">选择本波次营销 / 邀约邮件模板</label>
            <select v-model="execEmailTemplate" class="crm-select lsw-full">
              <option v-for="tpl in inviteTemplates" :key="tpl" :value="tpl">{{ tpl }}</option>
            </select>
          </div>
          <div
            v-for="row in execEmailAudit.rows"
            :key="row.lead.id"
            class="lsw-preview-row"
            :class="{ excluded: row.status !== 'deliverable' }"
          >
            <div class="lsw-pr-main">
              <strong>{{ row.lead.name }}</strong>
              <span class="lsw-pr-code">{{ row.lead.companyName }}</span>
              <span
                class="crm-badge"
                :class="row.status === 'deliverable' ? 'crm-badge-teal' : 'crm-badge-danger'"
              >
                {{ row.reason }}
              </span>
            </div>
            <p class="lsw-pr-sub">
              邮箱：{{ maskSensitiveText(row.email, leadsStore.shouldMaskLeadForUser(row.lead, crm.currentUser.value)) }}
            </p>
          </div>
        </div>
        <footer class="lsw-modal-foot">
          <button class="crm-btn crm-btn-outline crm-btn-sm" @click="execEmailSeg = null">取消</button>
          <button
            class="crm-btn crm-btn-primary crm-btn-sm"
            :disabled="crm.currentUser.value.role === 'auditor' || execEmailAudit.deliverable === 0"
            @click="confirmExistingEmail"
          >
            <Mail :size="13" />
            确认发出本波次 {{ execEmailAudit.deliverable }} 封邮件
          </button>
        </footer>
      </div>
    </div>

    <!-- 已创建客群：批量安排首联弹窗 -->
    <div v-if="execFirstContactSeg" class="lsw-modal-backdrop" @click.self="execFirstContactSeg = null">
      <div class="lsw-modal crm-card">
        <header class="lsw-modal-head">
          <div>
            <h3>批量安排首联日程 · {{ execFirstContactSeg.name }}</h3>
            <p>同步至各负责人 My工作台日程；同一对象同一事项自动沿用已有未结任务，不重复建单</p>
          </div>
          <button class="crm-btn crm-btn-outline crm-btn-sm" @click="execFirstContactSeg = null">关闭</button>
        </header>
        <div class="lsw-modal-body">
          <div class="lsw-form-grid">
            <div>
              <label class="lsw-label">计划首联日期 *</label>
              <input v-model="execFirstContactForm.dueDate" type="date" class="crm-input lsw-full" />
            </div>
            <div>
              <label class="lsw-label">计划时间 *</label>
              <input v-model="execFirstContactForm.dueTime" type="time" class="crm-input lsw-full" />
            </div>
            <div class="lsw-col-2">
              <label class="lsw-label">任务标题前缀（可选）</label>
              <input
                v-model="execFirstContactForm.taskTitle"
                class="crm-input lsw-full"
                placeholder="如：二次促活电话回访"
              />
            </div>
          </div>

          <div class="lsw-tpl-box">
            <strong>本波次派单校验摘要：</strong>
            <p class="lsw-pr-sub">
              可派发给原负责人：<strong>{{ execFirstContactAudit.assignedValid }} 人</strong>
              <template v-if="execFirstContactAudit.poolUnassigned > 0">
                · 公海未分配跳过：<strong>{{ execFirstContactAudit.poolUnassigned }} 人</strong>
              </template>
              <template v-if="execFirstContactAudit.blacklisted > 0">
                · 黑名单拦截：<strong>{{ execFirstContactAudit.blacklisted }} 人</strong>
              </template>
            </p>
            <p v-if="execFirstContactAudit.poolUnassigned > 0" class="lsw-pool-warn">
              <AlertTriangle :size="13" />
              按规则（PDF P17），公海未分配线索不可直接派发首联任务，将自动跳过（请先认领或交主管指派）。
            </p>
          </div>
        </div>
        <footer class="lsw-modal-foot">
          <button class="crm-btn crm-btn-outline crm-btn-sm" @click="execFirstContactSeg = null">取消</button>
          <button
            class="crm-btn crm-btn-primary crm-btn-sm"
            :disabled="execFirstContactAudit.assignedValid === 0"
            @click="confirmExistingFirstContact"
          >
            <CalendarPlus :size="13" />
            确认派发 {{ execFirstContactAudit.assignedValid }} 项首联任务
          </button>
        </footer>
      </div>
    </div>

    <!-- 当前实时成员名单弹窗 -->
    <div v-if="viewingLiveMembersSeg" class="lsw-modal-backdrop" @click.self="viewingLiveMembersSeg = null">
      <div class="lsw-modal crm-card">
        <header class="lsw-modal-head">
          <div>
            <h3>当前命中成员名单 · {{ viewingLiveMembersSeg.name }}（{{ viewingLiveMembers.length }} 人）</h3>
            <p>
              {{
                viewingLiveMembersSeg.segmentType === 'dynamic'
                  ? '动态客群实时重算结果（点击任意线索可打开 360 档案）'
                  : '固定客群当前有效成员名单（点击任意线索可打开 360 档案）'
              }}
            </p>
          </div>
          <button class="crm-btn crm-btn-outline crm-btn-sm" @click="viewingLiveMembersSeg = null">关闭</button>
        </header>
        <div class="lsw-modal-body">
          <CrmEmptyState
            v-if="viewingLiveMembers.length === 0"
            title="当前无命中成员"
            description="动态客群可能因成员已转化/注册而自动移出，或固定客群尚未添加成员。"
          />
          <div
            v-for="lead in viewingLiveMembers"
            :key="lead.id"
            class="lsw-preview-row"
            @click="emit('openLead', lead); viewingLiveMembersSeg = null"
          >
            <div class="lsw-pr-main">
              <strong>{{ lead.name }}</strong>
              <span class="lsw-pr-code">{{ lead.leadCode }}</span>
              <span class="crm-badge" :class="lead.registerStatus === '已注册' ? 'crm-badge-teal' : 'crm-badge-neutral'">
                {{ lead.registerStatus }}
              </span>
              <span class="crm-badge" :class="lead.mailStatus === '可发送' ? 'crm-badge-info' : 'crm-badge-danger'">
                {{ lead.mailStatus }}
              </span>
              <span class="crm-badge crm-badge-neutral">
                {{ lead.ownerName || '线索公海' }}
              </span>
            </div>
            <p class="lsw-pr-sub">
              {{ lead.title }} · {{ lead.companyName }} ({{ lead.country }}) · {{ lead.interestedMaterial }} ·
              {{ maskSensitiveText(leadsStore.getLeadProfile(lead).email, leadsStore.shouldMaskLeadForUser(lead, crm.currentUser.value)) }}
            </p>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.lsw-grid {
  display: grid;
  grid-template-columns: 1.15fr 0.85fr;
  gap: 16px;
  align-items: start;
}

@media (max-width: 1120px) {
  .lsw-grid {
    grid-template-columns: 1fr;
  }
}

.lsw-panel {
  padding: 18px 20px;
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.lsw-head {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  gap: 10px;
  flex-wrap: wrap;
}

.lsw-head h3 {
  font-size: 15px;
  font-weight: 650;
  color: var(--crm-ink);
}

.lsw-head p {
  margin-top: 3px;
  font-size: 12.5px;
  color: var(--crm-text-muted);
}

.lsw-presets {
  display: flex;
  gap: 6px;
  flex-wrap: wrap;
}

.lsw-form-grid {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 12px;
}

.lsw-col-2 {
  grid-column: span 2;
}

.lsw-label {
  display: block;
  font-size: 12px;
  color: var(--crm-text-secondary);
  margin-bottom: 4px;
}

.lsw-full {
  width: 100%;
}

.lsw-inline-2 {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 8px;
}

.lsw-cond-box {
  padding: 12px;
  background: var(--crm-bg-subtle);
  border: 1px solid var(--crm-border);
  border-radius: var(--crm-radius-md);
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.lsw-cond-head {
  display: flex;
  justify-content: space-between;
  align-items: center;
  font-size: 12.5px;
  font-weight: 600;
  color: var(--crm-text-secondary);
}

.lsw-cond-head span {
  display: inline-flex;
  align-items: center;
  gap: 6px;
}

.lsw-cond-row {
  display: grid;
  grid-template-columns: 1fr 0.7fr 1.2fr auto;
  gap: 8px;
  align-items: center;
}

.lsw-summary-bar {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 10px;
}

.lsw-metric {
  padding: 10px 12px;
  border-radius: var(--crm-radius-md);
  background: var(--crm-bg-subtle);
  border: 1px solid var(--crm-border);
}

.lsw-metric span {
  display: block;
  font-size: 12px;
  color: var(--crm-text-muted);
}

.lsw-metric strong {
  font-size: 17px;
  color: var(--crm-ink);
}

.lsw-metric.teal strong {
  color: var(--crm-teal);
}

.lsw-metric.warn strong {
  color: var(--crm-warning);
}

.lsw-actions {
  display: flex;
  gap: 8px;
  flex-wrap: wrap;
  justify-content: flex-end;
}

.lsw-preview-list {
  display: flex;
  flex-direction: column;
  gap: 8px;
  max-height: 520px;
  overflow-y: auto;
}

.lsw-preview-row {
  padding: 10px 12px;
  border: 1px solid var(--crm-border);
  border-radius: var(--crm-radius-md);
  cursor: pointer;
  transition: border-color 0.15s, background 0.15s;
}

.lsw-preview-row:hover {
  border-color: var(--crm-brand-border);
  background: var(--crm-brand-soft);
}

.lsw-pr-main {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}

.lsw-pr-code {
  font-family: var(--crm-font-mono);
  font-size: 12px;
  color: var(--crm-text-muted);
}

.lsw-pr-sub {
  margin-top: 4px;
  font-size: 12.5px;
  color: var(--crm-text-secondary);
}

.lsw-seg-list {
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.lsw-seg-card {
  padding: 18px 20px;
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.lsw-seg-top {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  gap: 12px;
  flex-wrap: wrap;
}

.lsw-seg-title-row {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}

.lsw-seg-title-row h3 {
  font-size: 15.5px;
  font-weight: 650;
  color: var(--crm-ink);
}

.lsw-seg-meta {
  margin-top: 4px;
  font-size: 12.5px;
  color: var(--crm-text-secondary);
}

.lsw-batches {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.lsw-batch-card {
  padding: 12px 14px;
  background: var(--crm-bg-subtle);
  border: 1px solid var(--crm-border);
  border-radius: var(--crm-radius-md);
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.lsw-batch-head {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 10px;
  flex-wrap: wrap;
}

.lsw-batch-id {
  margin-left: 8px;
  font-size: 12px;
  color: var(--crm-text-muted);
}

.lsw-funnel-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(95px, 1fr));
  gap: 8px;
}

.lsw-funnel-grid > div {
  background: #fff;
  padding: 8px 10px;
  border-radius: var(--crm-radius-sm);
  border: 1px solid var(--crm-border);
}

.lsw-funnel-grid span {
  display: block;
  font-size: 11.5px;
  color: var(--crm-text-muted);
}

.lsw-funnel-grid strong {
  font-size: 15px;
  color: var(--crm-ink);
}

.lsw-funnel-grid .highlight strong {
  color: var(--crm-teal);
}

.lsw-batch-advice {
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 12.5px;
  color: var(--crm-text-secondary);
}

.lsw-modal-backdrop {
  position: fixed;
  inset: 0;
  z-index: 95;
  background: rgba(15, 23, 42, 0.45);
  display: grid;
  place-items: center;
  padding: 20px;
}

.lsw-modal {
  width: min(600px, 100%);
  max-height: 82vh;
  display: flex;
  flex-direction: column;
  overflow: hidden;
}

.lsw-modal-head {
  padding: 16px 20px;
  border-bottom: 1px solid var(--crm-border);
  display: flex;
  justify-content: space-between;
  align-items: center;
}

.lsw-modal-head h3 {
  font-size: 15px;
  font-weight: 650;
}

.lsw-modal-head p {
  font-size: 12px;
  color: var(--crm-text-muted);
  margin-top: 3px;
}

.lsw-modal-body {
  padding: 16px 20px;
  overflow-y: auto;
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.lsw-modal-foot {
  padding: 12px 20px;
  border-top: 1px solid var(--crm-border);
  background: var(--crm-bg-subtle);
  display: flex;
  justify-content: flex-end;
  gap: 8px;
}

.lsw-empty-op-tip {
  font-size: 12px;
  color: var(--crm-text-muted);
  padding: 0 8px;
}

.lsw-tpl-box {
  padding: 10px 12px;
  background: var(--crm-bg-subtle);
  border: 1px solid var(--crm-border);
  border-radius: var(--crm-radius-md);
  margin-bottom: 4px;
}

.lsw-preview-row.excluded {
  opacity: 0.72;
  background: #fafafa;
}

.lsw-my-bar {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 10px;
  margin-bottom: 12px;
  flex-wrap: wrap;
}

.lsw-archive-tabs {
  display: inline-flex;
  background: var(--crm-bg-subtle);
  border: 1px solid var(--crm-border);
  border-radius: var(--crm-radius-md);
  padding: 3px;
  gap: 3px;
}

.lsw-archive-tabs button {
  border: none;
  background: transparent;
  padding: 5px 12px;
  border-radius: var(--crm-radius-sm);
  font-size: 12.5px;
  color: var(--crm-text-secondary);
}

.lsw-archive-tabs button.active {
  background: #fff;
  color: var(--crm-brand-active);
  font-weight: 600;
  box-shadow: var(--crm-shadow-xs);
}

.lsw-seg-ops {
  display: flex;
  gap: 6px;
  flex-wrap: wrap;
  align-items: center;
}

.lsw-cond-pill-box {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
  padding: 8px 12px;
  background: var(--crm-bg-subtle);
  border: 1px dashed var(--crm-border);
  border-radius: var(--crm-radius-md);
  font-size: 12px;
}

.lsw-cond-logic {
  font-weight: 600;
  color: var(--crm-text-secondary);
}

.lsw-add-member-row {
  display: flex;
  gap: 8px;
  align-items: center;
  margin-bottom: 6px;
}

.lsw-static-member-row {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 10px;
  padding: 8px 12px;
  border: 1px solid var(--crm-border);
  border-radius: var(--crm-radius-md);
  font-size: 13px;
}

.lsw-pool-warn {
  margin-top: 6px;
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 12px;
  color: var(--crm-warning);
}

.lsw-del-btn:hover {
  color: var(--crm-danger);
  border-color: #fecaca;
  background: var(--crm-danger-soft);
}

.lsw-seg-exec-bar {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 12px;
  flex-wrap: wrap;
  padding: 10px 12px;
  border-radius: var(--crm-radius-md);
  background: var(--crm-surface-subtle);
  border: 1px solid var(--crm-border);
}

.lsw-seg-exec-btns {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}

.lsw-seg-exec-hint {
  font-size: 12px;
  color: var(--crm-muted);
}
</style>
