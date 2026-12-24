<script setup lang="ts">
import { computed, onMounted, onUnmounted, reactive, ref, watch } from 'vue'
import {
  Plus,
  Filter,
  Users,
  Layers,
  UserCheck,
  Search, RotateCcw, Info, ChevronRight, SlidersHorizontal, BadgeCheck, Store,
  Gem, Medal, AlertTriangle, X, ArrowUpDown, Copy, MessageSquarePlus,
  Mail,
  CalendarPlus,
  Trash2,
  FolderPlus,
} from 'lucide-vue-next'
import type {
  CompanyAccount,
  FilterFieldKey,
  FilterOperator,
  SegmentCondition,
} from '../../shared/types'
import {
  canEditCompanyForUser,
  evaluateSegmentCompanies,
  maskSensitiveText,
  notifyToast,
  resolveRecipientContact,
  shouldMaskCompanyForUser,
  useCrmStore,
} from '../../shared/crmSharedStore'

const store = useCrmStore()

type SubView = 'directory' | 'segment_builder' | 'my_segments'
const activeSubView = computed<SubView>({
  get: () => store.customersSubView.value,
  set: (val) => store.setCustomersSubView(val),
})

// 派单和保存按钮位于页面底部，切换后从新视图顶部开始阅读。
watch(activeSubView, () => window.scrollTo(0, 0), { flush: 'post' })

// 客户范围 Tab（落实会议手写批注：客户库 → 我的客户 / 所有客户 / 公海认领 / 黑名单）
type ScopeTab = 'mine' | 'all' | 'pool' | 'blacklist'
const scopeTab = ref<ScopeTab>('mine')

const scopes = [
  { key: 'mine', label: '我的客户' },
  { key: 'all', label: '所有可见客户' },
  { key: 'pool', label: '公海客户', note: '可认领' },
  { key: 'blacklist', label: '黑名单', note: '整企禁联' },
] as const
const showGuide = ref(false)
const compact = ref(localStorage.getItem('sunshine.customers.density') === 'compact')
watch(compact, value => localStorage.setItem('sunshine.customers.density', value ? 'compact' : 'standard'))

const verificationBadges = {
  verified: { text: '认证通过', tone: 'success' },
  rejected_notified: { text: '认证驳回待补件', tone: 'danger' },
  unsubmitted: { text: '认证未提交', tone: 'neutral' },
  pending_review: { text: '认证待审', tone: 'warning' },
  resubmitted_pending: { text: '认证重交待审', tone: 'warning' },
}
const storeBadges = {
  online: { text: '店铺已上线', tone: 'info' },
  pending_audit: { text: '店铺视频待审', tone: 'warning' },
  not_created: { text: '店铺未上线', tone: 'neutral' },
  draft: { text: '店铺草稿', tone: 'neutral' },
  rejected: { text: '店铺审核驳回', tone: 'danger' },
}

// 列表筛选器 + 快捷异常胶囊 + 表头多列排序
type QuickLens = 'none' | 'expiring30d' | 'zero_comm' | 'audit_pending'
const quickLens = ref<QuickLens>('none')

type SortField = 'default' | 'expire' | 'grade' | 'effectiveComm'
const sortField = ref<SortField>('default')
const sortDir = ref<'asc' | 'desc'>('asc')

function toggleSort(field: SortField) {
  if (sortField.value === field) {
    sortDir.value = sortDir.value === 'asc' ? 'desc' : 'asc'
  } else {
    sortField.value = field
    sortDir.value = 'asc'
  }
}

const defaultFilters = {
  keyword: '',
  country: 'all',
  companyType: 'all',
  stage: 'all',
  membershipState: 'all',
  creditGrade: 'all',
}
const listFilters = reactive({ ...defaultFilters })
const resetFilters = () => {
  Object.assign(listFilters, defaultFilters)
  quickLens.value = 'none'
  sortField.value = 'default'
}

// 行内轻量「速记跟进」弹窗状态（无需打开大抽屉即可 3 秒登记一次触达或回复）
const quickFollowCompany = ref<CompanyAccount | null>(null)
const quickFollowForm = reactive({
  mode: 'inbound_effective' as 'inbound_effective' | 'outbound_only',
  title: '',
  summary: '',
})

function openQuickFollowModal(comp: CompanyAccount) {
  quickFollowCompany.value = comp
  quickFollowForm.mode = 'inbound_effective'
  quickFollowForm.title = ''
  quickFollowForm.summary = ''
}

function submitQuickFollow() {
  if (!quickFollowCompany.value) return
  if (!quickFollowForm.title.trim() || !quickFollowForm.summary.trim()) {
    notifyToast('请填写沟通主题与简要结论', 'warning')
    return
  }
  const primary = primaryContactOf(quickFollowCompany.value)
  store.recordCompanyFollowUp({
    companyId: quickFollowCompany.value.id,
    contactName: primary?.name || '主联系人',
    communicationMode: quickFollowForm.mode,
    channel: 'sales_comm',
    title: quickFollowForm.title.trim(),
    summary: quickFollowForm.summary.trim(),
  })
  quickFollowCompany.value = null
}

async function copyContactEmail(email: string, masked: boolean) {
  if (masked) {
    notifyToast('未认领或非本人客户邮箱处于脱敏保护中，不可直接复制', 'warning')
    return
  }
  await navigator.clipboard.writeText(email)
  notifyToast(`已复制邮箱：${email}`, 'info')
}

// 列表勾选另存为固定客群（落实 PDF P16：“选中部分结果时，可将勾选项另存为固定客群”）
const selectedIds = ref<string[]>([])
const quickStaticSegName = ref('')
watch(() => store.currentUser.value.id, () => {
  selectedIds.value = []
  quickStaticSegName.value = ''
})
const showQuickSaveBar = computed(() => selectedIds.value.length > 0)

// 新建公司档案弹窗（PDF P13：“企业未认证也可以先建销售档案”）
const showCreateModal = ref(false)
const createForm = reactive({
  name: '',
  country: '美国',
  city: '',
  companyType: '采购商 (Buyer)' as CompanyAccount['companyType'],
  materialsInput: '废铜, 再生塑料',
  website: '',
  firstSource: '展会' as CompanyAccount['firstSource'],
  primaryContactName: '',
  primaryContactTitle: 'Purchasing Manager',
  primaryContactEmail: '',
  primaryContactPhone: '',
})

// 权限可见过滤（PDF P14: 销售看本人和获授权公海，主管/管理员看本部门/全部）
const roleVisibleCompanies = computed(() => {
  const role = store.currentUser.value.role
  const myName = store.currentUser.value.name
  return store.state.companies.filter((c) => {
    if (role === 'admin' || role === 'manager' || role === 'auditor') return true
    return c.ownerName === myName || c.ownerName === null || c.isBlacklisted
  })
})

const scopeCounts = computed(() => {
  const myName = store.currentUser.value.name
  const visible = roleVisibleCompanies.value
  return {
    mine: visible.filter((c) => !c.isBlacklisted && c.ownerName === myName).length,
    all: visible.filter((c) => !c.isBlacklisted).length,
    pool: visible.filter((c) => !c.isBlacklisted && c.ownerName === null).length,
    blacklist: visible.filter((c) => c.isBlacklisted).length,
  }
})

const scopeBaseCompanies = computed(() => {
  const myName = store.currentUser.value.name
  return roleVisibleCompanies.value.filter((c) => {
    if (scopeTab.value === 'mine') return !c.isBlacklisted && c.ownerName === myName
    if (scopeTab.value === 'pool') return !c.isBlacklisted && c.ownerName === null
    if (scopeTab.value === 'blacklist') return c.isBlacklisted
    return !c.isBlacklisted
  })
})

const quickLensCounts = computed(() => {
  const base = scopeBaseCompanies.value
  return {
    expiring30d: base.filter(
      (c) =>
        c.daysToExpire !== null &&
        c.daysToExpire >= 0 &&
        c.daysToExpire <= 30 &&
        (c.membershipState === '付费在期·尚未续签' || c.membershipState === '体验在期')
    ).length,
    zeroComm: base.filter((c) => c.syncStatus !== 'anomaly' && c.effectiveCommCount30d === 0).length,
    auditPending: base.filter(
      (c) => c.verificationStatus === 'rejected_notified' || c.storeStatus === 'pending_audit'
    ).length,
  }
})

const gradeRank: Record<string, number> = { S: 1, A: 2, B: 3, C: 4, Unrated: 5 }

const filteredCompanies = computed(() => {
  const filtered = scopeBaseCompanies.value
    .filter((c) => {
      if (quickLens.value === 'expiring30d') {
        if (
          !(
            c.daysToExpire !== null &&
            c.daysToExpire >= 0 &&
            c.daysToExpire <= 30 &&
            (c.membershipState === '付费在期·尚未续签' || c.membershipState === '体验在期')
          )
        )
          return false
      } else if (quickLens.value === 'zero_comm') {
        if (!(c.syncStatus !== 'anomaly' && c.effectiveCommCount30d === 0)) return false
      } else if (quickLens.value === 'audit_pending') {
        if (!(c.verificationStatus === 'rejected_notified' || c.storeStatus === 'pending_audit')) return false
      }

      if (listFilters.country !== 'all' && c.country !== listFilters.country) return false
      if (listFilters.companyType !== 'all' && c.companyType !== listFilters.companyType) return false
      if (listFilters.stage !== 'all' && c.followUpStage !== listFilters.stage) return false
      if (listFilters.membershipState !== 'all' && c.membershipState !== listFilters.membershipState) return false
      if (listFilters.creditGrade !== 'all' && c.aiCredit.confirmedGrade !== listFilters.creditGrade) return false
      const q = listFilters.keyword.trim().toLowerCase()
      if (!q) return true
      return (
        c.name.toLowerCase().includes(q) ||
        c.companyCode.toLowerCase().includes(q) ||
        c.mainMaterials.some((m) => m.toLowerCase().includes(q)) ||
        c.contacts.some((ct) => ct.name.toLowerCase().includes(q) || ct.email.toLowerCase().includes(q))
      )
    })

  if (sortField.value === 'default') return filtered
  const dir = sortDir.value === 'asc' ? 1 : -1
  return [...filtered].sort((a, b) => {
    if (sortField.value === 'expire') {
      const da = a.daysToExpire ?? 99999
      const db = b.daysToExpire ?? 99999
      return (da - db) * dir
    }
    if (sortField.value === 'grade') {
      return ((gradeRank[a.aiCredit.confirmedGrade] || 9) - (gradeRank[b.aiCredit.confirmedGrade] || 9)) * dir
    }
    if (sortField.value === 'effectiveComm') {
      const ta = a.lastEffectiveCommAt || '0000-00-00'
      const tb = b.lastEffectiveCommAt || '0000-00-00'
      return ta.localeCompare(tb) * dir
    }
    return 0
  })
})

const countryOptions = computed(() => {
  return Array.from(new Set(store.state.companies.map((c) => c.country)))
})

const selectableRows = computed(() => filteredCompanies.value.filter(c => !c.isBlacklisted))
const selectedVisibleCount = computed(() => selectableRows.value.filter(c => selectedIds.value.includes(c.id)).length)

function toggleSelectRow(id: string) {
  if (selectedIds.value.includes(id)) {
    selectedIds.value = selectedIds.value.filter((x) => x !== id)
  } else {
    selectedIds.value.push(id)
  }
}

function toggleSelectAll(checked: boolean) {
  if (checked) {
    selectedIds.value = selectableRows.value.map(c => c.id)
  } else {
    selectedIds.value = []
  }
}

function saveCheckedAsStaticSegment() {
  const targets = store.state.companies.filter((c) => selectedIds.value.includes(c.id) && !c.isBlacklisted)
  if (!targets.length) return
  const name = quickStaticSegName.value.trim() || `手选重点公司批次 (${targets.length}家)`
  store.saveCompanySegmentAndExecute({
    name,
    segmentType: 'static',
    matchLogic: 'all',
    conditions: [],
    targetCompanies: targets,
    visibility: '本人可见',
    recipientRule: '默认主联系人',
    executeAction: 'save_only',
  })
  selectedIds.value = []
  quickStaticSegName.value = ''
  activeSubView.value = 'my_segments'
}

function handleCreateCompany() {
  if (!createForm.name.trim() || !createForm.primaryContactName.trim()) {
    notifyToast('请填写企业名称与主联系人姓名', 'warning')
    return
  }
  const created = store.createCompanyAccount({
    name: createForm.name.trim(),
    country: createForm.country,
    city: createForm.city.trim(),
    companyType: createForm.companyType,
    mainMaterials: createForm.materialsInput
      .split(/[,，/]/)
      .map((s) => s.trim())
      .filter(Boolean),
    website: createForm.website.trim(),
    firstSource: createForm.firstSource,
    primaryContactName: createForm.primaryContactName.trim(),
    primaryContactTitle: createForm.primaryContactTitle.trim(),
    primaryContactEmail: createForm.primaryContactEmail.trim(),
    primaryContactPhone: createForm.primaryContactPhone.trim(),
  })
  showCreateModal.value = false
  scopeTab.value = 'mine'
  createForm.name = ''
  createForm.primaryContactName = ''
  createForm.primaryContactEmail = ''
  createForm.primaryContactPhone = ''
  store.openCompanyDrawer(created.id)
}

/* ==========================================================================
   TAB B: 创建公司客群（高级筛选器 — 100% 对齐 PDF 第 5 页 & 第 16 页）
   ========================================================================== */
const builderForm = reactive({
  name: '30 天内到期且久未沟通',
  matchLogic: 'all' as 'all' | 'any',
  segmentType: 'static' as 'dynamic' | 'static',
  visibility: '授权团队' as '本人可见' | '授权团队',
  recipientRule: '默认主联系人' as '默认主联系人' | '采购负责人优先' | '手选指定联系人',
  conditions: [
    { id: 'init-1', field: 'membershipState' as FilterFieldKey, operator: 'equals' as FilterOperator, value: '付费在期·尚未续签' },
    { id: 'init-2', field: 'daysToExpire' as FilterFieldKey, operator: 'in_next_days' as FilterOperator, value: '30' },
    { id: 'init-3', field: 'effectiveCommCount30d' as FilterFieldKey, operator: 'zero' as FilterOperator, value: '0' },
  ] as SegmentCondition[],
})

function loadSegmentPreset(preset: 'expiring_silent' | 'trial_ending' | 'audit_rejected') {
  if (preset === 'expiring_silent') {
    builderForm.name = '30 天内到期且久未沟通'
    builderForm.segmentType = 'static'
    builderForm.matchLogic = 'all'
    builderForm.conditions = [
      { id: 'p1', field: 'membershipState', operator: 'equals', value: '付费在期·尚未续签' },
      { id: 'p2', field: 'daysToExpire', operator: 'in_next_days', value: '30' },
      { id: 'p3', field: 'effectiveCommCount30d', operator: 'zero', value: '0' },
    ]
  } else if (preset === 'trial_ending') {
    builderForm.name = '体验期 30 天内到期待转正客户'
    builderForm.segmentType = 'dynamic'
    builderForm.matchLogic = 'all'
    builderForm.conditions = [
      { id: 'p4', field: 'membershipState', operator: 'equals', value: '体验在期' },
      { id: 'p5', field: 'daysToExpire', operator: 'in_next_days', value: '30' },
    ]
  } else {
    builderForm.name = '企业认证驳回待跟进补件客户'
    builderForm.segmentType = 'dynamic'
    builderForm.matchLogic = 'all'
    builderForm.conditions = [
      { id: 'p6', field: 'verificationStatus', operator: 'equals', value: 'rejected_notified' },
    ]
  }
}

function addConditionRow() {
  builderForm.conditions.push({
    id: `cond-${Date.now()}`,
    field: 'country',
    operator: 'equals',
    value: '美国',
  })
}

function removeConditionRow(id: string) {
  builderForm.conditions = builderForm.conditions.filter((c) => c.id !== id)
}

const rawMatchedSegmentCompanies = computed(() =>
  evaluateSegmentCompanies(roleVisibleCompanies.value, builderForm.conditions, builderForm.matchLogic)
)

const matchedValidCompanies = computed(() =>
  rawMatchedSegmentCompanies.value.filter((c) => !c.isBlacklisted)
)

const interceptedBlacklistCount = computed(
  () => rawMatchedSegmentCompanies.value.filter((c) => c.isBlacklisted).length
)

// 检查某公司是否已有未结的「续费回访」任务（PDF P5: 已有任务则沿用，不新建重复任务！）
function hasExistingOpenRenewalTask(companyId: string): boolean {
  return store.state.tasks.some(
    (t) =>
      t.targetType === 'company' &&
      t.targetId === companyId &&
      t.taskCategory === '续费回访' &&
      t.status !== 'completed'
  )
}

const manualRecipientMap = reactive<Record<string, string>>({})

function selectedRecipientOf(comp: CompanyAccount) {
  return resolveRecipientContact(comp, builderForm.recipientRule, manualRecipientMap)
}

const segmentTaskPlanStats = computed(() => {
  const assigned = matchedValidCompanies.value.filter((c) => Boolean(c.ownerName))
  const unassignedCount = matchedValidCompanies.value.length - assigned.length
  let reuseCount = 0
  let newCount = 0
  assigned.forEach((c) => {
    if (hasExistingOpenRenewalTask(c.id)) reuseCount += 1
    else newCount += 1
  })

  const seenEmails = new Set<string>()
  let deliverableMail = 0
  let excludedMail = 0
  matchedValidCompanies.value.forEach((c) => {
    const recipient = selectedRecipientOf(c)
    if (recipient && recipient.mailStatus === 'deliverable' && recipient.email && !seenEmails.has(recipient.email)) {
      seenEmails.add(recipient.email)
      deliverableMail += 1
    } else {
      excludedMail += 1
    }
  })

  return {
    totalValid: matchedValidCompanies.value.length,
    assignedCount: assigned.length,
    unassignedCount,
    newCount,
    reuseCount,
    deliverableMail,
    excludedMail,
  }
})

function handleExecuteSegment(action: 'save_only' | 'send_renewal_mail' | 'dispatch_followups') {
  if (!builderForm.name.trim()) {
    notifyToast('请输入客群名称', 'warning')
    return
  }
  if (!matchedValidCompanies.value.length) {
    notifyToast('当前筛选条件下没有可纳入的非禁联公司', 'warning')
    return
  }
  const saved = store.saveCompanySegmentAndExecute({
    name: builderForm.name.trim(),
    segmentType: builderForm.segmentType,
    matchLogic: builderForm.matchLogic,
    conditions: builderForm.conditions,
    targetCompanies: matchedValidCompanies.value,
    visibility: builderForm.visibility,
    recipientRule: builderForm.recipientRule,
    manualContactMap: { ...manualRecipientMap },
    executeAction: action,
  })
  if (saved) {
    activeSubView.value = 'my_segments'
  }
}

// 动态客群较最近一次执行批次的入群 / 移出成员差异重算（PDF P17）
function getDynamicSegmentDiff(segId: string) {
  const seg = store.state.companySegments.find((s) => s.id === segId)
  if (!seg || seg.segmentType !== 'dynamic' || !seg.batches.length) return null
  const lastBatchIds = new Set(seg.batches[0].snapshotCompanyIds)
  const currentMembers = getSegmentCurrentMembers(segId)
  const currentIds = new Set(currentMembers.map((c) => c.id))

  const added = currentMembers.filter((c) => !lastBatchIds.has(c.id))
  const removed = store.state.companies.filter((c) => lastBatchIds.has(c.id) && !currentIds.has(c.id))
  return { added, removed }
}

// 我的客群中展开查看当时名单
const expandedSegmentRosterId = ref<string | null>('seg-expiring-30d')

function getSegmentCurrentMembers(segId: string): CompanyAccount[] {
  const seg = store.state.companySegments.find((s) => s.id === segId)
  if (!seg) return []
  if (seg.segmentType === 'static') {
    return store.state.companies.filter((c) => seg.staticCompanyIds.includes(c.id))
  }
  return evaluateSegmentCompanies(store.state.companies.filter((c) => !c.isBlacklisted), seg.conditions, seg.matchLogic)
}

function shouldMaskRow(comp: CompanyAccount): boolean {
  return shouldMaskCompanyForUser(comp, store.currentUser.value)
}

const isAuditorView = computed(() => store.currentUser.value.role === 'auditor')

function primaryContactOf(comp: CompanyAccount) {
  return comp.contacts.find((c) => c.isPrimary) || comp.contacts[0]
}

function handleCustomersEsc(e: KeyboardEvent) {
  if (e.key !== 'Escape') return
  if (quickFollowCompany.value) {
    e.stopPropagation()
    quickFollowCompany.value = null
  } else if (showCreateModal.value) {
    e.stopPropagation()
    showCreateModal.value = false
  }
}

onMounted(() => window.addEventListener('keydown', handleCustomersEsc, true))
onUnmounted(() => window.removeEventListener('keydown', handleCustomersEsc, true))
</script>

<template>
  <div class="customers-page" :class="{ compact }">
    <!-- 顶部页头与三大核心子视图导航 -->
    <header class="mod-header">
      <div class="heading-row">
        <h1>公司客户</h1>
        <button type="button" class="guide-btn" :aria-expanded="showGuide" aria-label="查看模块说明" @click="showGuide = !showGuide">
          <Info :size="16" />
        </button>
        <div class="mh-right">
          <div class="subview-segmented">
            <button
              type="button"
              :class="{ active: activeSubView === 'directory' }"
              @click="activeSubView = 'directory'"
            >
              <Users :size="14" /> 公司档案与归属
            </button>
            <button
              type="button"
              :class="{ active: activeSubView === 'segment_builder' }"
              @click="activeSubView = 'segment_builder'"
            >
              <Filter :size="14" /> 创建公司客群
            </button>
            <button
              type="button"
              :class="{ active: activeSubView === 'my_segments' }"
              @click="activeSubView = 'my_segments'"
            >
              <Layers :size="14" /> 我的客群与跟踪 <span class="seg-count">{{ store.state.companySegments.length }}</span>
            </button>
          </div>
        </div>
        <div v-if="activeSubView === 'directory'" class="toolbar-cta">
          <button type="button" class="crm-btn crm-btn-outline" @click="activeSubView = 'segment_builder'">
            <SlidersHorizontal :size="15" /> 高级筛选建群
          </button>
          <button
            type="button"
            class="crm-btn crm-btn-primary"
            :disabled="isAuditorView"
            :title="isAuditorView ? '审核岗仅查阅审批资料，不可新建销售档案' : '未认证可先建档'"
            @click="showCreateModal = true"
          >
            <Plus :size="17" /> 新建公司档案
          </button>
        </div>
      </div>
      <div v-if="showGuide" class="mh-left crm-card">
        <div class="mh-title-row">
          <span class="mod-pill">06 公司客户 · 李志颖负责（全功能完成样板）</span>
          <span class="crm-badge crm-badge-teal">按公司主档去重 · 含「我的客户」公海认领</span>
        </div>
        <strong>公司客户档案、公司客群与会员周期工作台</strong>
        <p class="mh-desc">
          从企业主档统一管理多联系人关系、SUNSHINE 双市场行为、AI 背调信用评估（S/A/B/C）及续费回访客群，日程实时同步至「01 My工作台」。
        </p>
      </div>

    </header>

    <!-- ===================================================================
         SUBVIEW 1: 公司档案与归属（我的客户 / 所有客户 / 公海认领 / 黑名单）
         =================================================================== -->
    <template v-if="activeSubView === 'directory'">
      <section class="crm-card table-card">
        <div class="list-tools">
          <nav class="scope-tabs" aria-label="客户范围">
            <button v-for="scope in scopes" :key="scope.key" type="button"
              :class="[scope.key, { active: scopeTab === scope.key }]"
              :title="'note' in scope ? scope.note : scope.label"
              :aria-pressed="scopeTab === scope.key" @click="scopeTab = scope.key">
              {{ scope.label }}<span class="scope-total">{{ scopeCounts[scope.key] }}</span>
            </button>
          </nav>
          <div class="quick-lenses" role="group" aria-label="快捷筛选">
            <button
              type="button"
              class="lens-chip"
              :class="{ active: quickLens === 'expiring30d' }"
              :aria-pressed="quickLens === 'expiring30d'"
              @click="quickLens = quickLens === 'expiring30d' ? 'none' : 'expiring30d'"
            >
              30天待续/待转 <strong>{{ quickLensCounts.expiring30d }}</strong>
            </button>
            <button
              type="button"
              class="lens-chip"
              :class="{ active: quickLens === 'zero_comm' }"
              :aria-pressed="quickLens === 'zero_comm'"
              @click="quickLens = quickLens === 'zero_comm' ? 'none' : 'zero_comm'"
            >
              近30天零有效沟通 <strong>{{ quickLensCounts.zeroComm }}</strong>
            </button>
            <button
              type="button"
              class="lens-chip"
              :class="{ active: quickLens === 'audit_pending' }"
              :aria-pressed="quickLens === 'audit_pending'"
              @click="quickLens = quickLens === 'audit_pending' ? 'none' : 'audit_pending'"
            >
              认证/店铺待办 <strong>{{ quickLensCounts.auditPending }}</strong>
            </button>
          </div>
          <div class="density" role="group" aria-label="表格行距">
            <button type="button" :aria-pressed="compact" @click="compact = true">紧凑</button>
            <button type="button" :aria-pressed="!compact" @click="compact = false">舒适</button>
          </div>
        </div>
        <div class="filter-bar">
          <label class="local-search">
            <Search :size="16" />
            <input v-model="listFilters.keyword" type="search" class="crm-input search-w"
              aria-label="搜索公司客户" placeholder="搜索公司名、编号、联系人或主营品类…" />
          </label>
          <select aria-label="国家/地区" v-model="listFilters.country" class="crm-select">
            <option value="all">全部国家/地区</option>
            <option v-for="c in countryOptions" :key="c" :value="c">{{ c }}</option>
          </select>
          <select aria-label="企业类型" v-model="listFilters.companyType" class="crm-select">
            <option value="all">全部企业类型</option>
            <option value="采购商 (Buyer)">采购商 (Buyer)</option>
            <option value="供应商 (Supplier)">供应商 (Supplier)</option>
            <option value="贸易商 (Trader)">贸易商 (Trader)</option>
            <option value="拆解加工厂 (Yard)">拆解加工厂 (Yard)</option>
          </select>
          <select aria-label="会员状态" v-model="listFilters.membershipState" class="crm-select">
            <option value="all">全部会员状态</option>
            <option value="付费在期·尚未续签">付费在期·尚未续签</option>
            <option value="付费在期·已续签">付费在期·已续签</option>
            <option value="体验在期">体验在期</option>
            <option value="免费注册">Basic 免费注册</option>
            <option value="未注册">未注册</option>
          </select>
          <select aria-label="信用评估" v-model="listFilters.creditGrade" class="crm-select">
            <option value="all">全部信用评估</option>
            <option value="S">信用 S 级</option>
            <option value="A">信用 A 级</option>
            <option value="B">信用 B 级</option>
            <option value="C">信用 C 级</option>
            <option value="Unrated">待人工确认</option>
          </select>
          <button type="button" class="reset-btn" @click="resetFilters"><RotateCcw :size="14" /> 重置</button>
        </div>

        <!-- 勾选另存为固定客群悬浮条 -->
        <div v-if="showQuickSaveBar" class="selection-bar">
          <FolderPlus :size="16" />
          <span>已勾选 <strong>{{ selectedIds.length }} 家</strong> 公司（按公司去重）：</span>
          <input
            v-model="quickStaticSegName"
            type="text"
            class="crm-input"
            placeholder="输入固定客群名称（如：北美年底重点催续名单）"
          />
          <button type="button" class="crm-btn crm-btn-primary crm-btn-sm" @click="saveCheckedAsStaticSegment">
            另存为固定客群
          </button>
          <button type="button" class="crm-btn crm-btn-outline crm-btn-sm" @click="selectedIds = []">
            取消勾选
          </button>
        </div>
        <!-- 公司客户主档数据表 -->
        <div class="crm-table-wrap directory-wrap">
          <table class="crm-table directory">
            <colgroup>
              <col class="col-check" /><col /><col class="col-material" /><col class="col-person" /><col class="col-status" />
              <col class="col-tier" /><col class="col-grade" /><col class="col-time" />
              <col class="col-owner" /><col class="col-action" />
            </colgroup>
            <thead>
              <tr>
                <th>
                  <input type="checkbox" aria-label="全选当前可选公司" :disabled="!selectableRows.length"
                    :checked="selectableRows.length > 0 && selectedVisibleCount === selectableRows.length"
                    :indeterminate="selectedVisibleCount > 0 && selectedVisibleCount < selectableRows.length"
                    @change="toggleSelectAll(($event.target as HTMLInputElement).checked)" />
                </th>
                <th>公司信息</th>
                <th class="col-material">主营品类</th>
                <th title="公海客户对普通销售脱敏">主联系人</th>
                <th title="认证与店铺状态独立记录">认证 / 店铺</th>
                <th>
                  <button type="button" class="th-sort" :class="{ active: sortField === 'expire' }" @click="toggleSort('expire')">
                    会员档位 / 到期日 <ArrowUpDown :size="12" />
                  </button>
                </th>
                <th>
                  <button type="button" class="th-sort" :class="{ active: sortField === 'grade' }" @click="toggleSort('grade')">
                    信用评估 <ArrowUpDown :size="12" />
                  </button>
                </th>
                <th>
                  <button type="button" class="th-sort" :class="{ active: sortField === 'effectiveComm' }" @click="toggleSort('effectiveComm')">
                    最近联系 / 有效沟通 <ArrowUpDown :size="12" />
                  </button>
                </th>
                <th>负责人</th>
                <th class="sticky-action-col">操作</th>
              </tr>
            </thead>
            <tbody>
              <tr
                v-for="comp in filteredCompanies"
                :key="comp.id"
                :class="{ 'row-blacklisted': comp.isBlacklisted, selected: selectedIds.includes(comp.id) }"
              >
                <td>
                  <input
                    type="checkbox"
                    :aria-label="'选择 ' + comp.name" :disabled="comp.isBlacklisted"
                    :checked="selectedIds.includes(comp.id)"
                    @change="toggleSelectRow(comp.id)"
                  />
                </td>
                <td>
                  <button type="button" class="comp-name-cell" @click="store.openCompanyDrawer(comp.id)">
                    {{ comp.name }}
                    <span v-if="comp.isBlacklisted" class="crm-badge crm-badge-danger">整企禁联</span>
                  </button>
                  <div class="cell-sub company-meta" :title="comp.companyType">
                    <span>{{ comp.companyCode }}</span><span>{{ comp.country }}</span><span>{{ comp.companyType.split(' ')[0] }}</span><span>{{ comp.firstSource }}</span>
                  </div>
                  <div class="cell-sub materials" :title="'主营：' + comp.mainMaterials.join(' / ') + '（首次来源：' + comp.firstSource + '）'">
                    {{ comp.mainMaterials.join(' / ') }}
                  </div>
                </td>
                <td class="col-material">{{ comp.mainMaterials.join(' / ') }}</td>
                <td>
                  <template v-if="primaryContactOf(comp)">
                    <div>
                      <strong class="contact-name">{{ primaryContactOf(comp).name }}</strong>
                      <span class="contact-count" :title="comp.contacts.length + ' 位联系人'"><Users :size="12" />{{ comp.contacts.length }}</span>
                    </div>
                    <div class="cell-sub email-row">
                      <span class="email" :title="maskSensitiveText(primaryContactOf(comp).email, shouldMaskRow(comp))">
                        {{ maskSensitiveText(primaryContactOf(comp).email, shouldMaskRow(comp)) }}
                      </span>
                      <button
                        v-if="!shouldMaskRow(comp) && primaryContactOf(comp).email"
                        type="button"
                        class="copy-email-btn"
                        title="复制主联系人邮箱"
                        @click.stop="copyContactEmail(primaryContactOf(comp).email, shouldMaskRow(comp))"
                      >
                        <Copy :size="11" />
                      </button>
                    </div>
                  </template>
                </td>
                <td>
                  <div class="stack-badges">
                    <span class="crm-badge" :class="'crm-badge-' + verificationBadges[comp.verificationStatus].tone">
                      <BadgeCheck :size="14" /> {{ verificationBadges[comp.verificationStatus].text }}
                    </span>
                    <span class="crm-badge" :class="'crm-badge-' + storeBadges[comp.storeStatus].tone">
                      <Store :size="13" /> {{ storeBadges[comp.storeStatus].text }}
                    </span>
                  </div>
                </td>
                <td class="membership">
                  <div class="tier-line">
                    <span class="tier-tag" :class="`tier-${comp.currentTier.toLowerCase()}`">
                      <Gem v-if="comp.currentTier === 'Diamond'" :size="13" />
                      <Medal v-else-if="!['None','Basic'].includes(comp.currentTier)" :size="13" />
                      {{ comp.currentTier === 'None' ? '未开通' : comp.currentTier }}
                    </span>
                    <div class="cell-sub">{{ comp.membershipState }}</div>
                  </div>
                  <div v-if="comp.membershipExpireDate" class="cell-sub tabular-nums expiry">
                    {{ comp.membershipExpireDate }}
                    <strong v-if="comp.daysToExpire !== null && comp.daysToExpire <= 30" class="warn-days">
                      {{ comp.daysToExpire < 0 ? '已过期' : '剩' }} {{ Math.abs(comp.daysToExpire) }} 天
                    </strong>
                  </div>
                </td>
                <td style="white-space: nowrap">
                  <span
                    class="grade-pill"
                    :class="`grade-${comp.aiCredit.confirmedGrade.toLowerCase()}`"
                  >
                    {{
                      comp.aiCredit.confirmedGrade === 'Unrated'
                        ? `待确认(${comp.aiCredit.suggestedGrade})`
                        : `${comp.aiCredit.confirmedGrade} 级`
                    }}
                  </span>
                </td>
                <td class="tabular-nums" style="white-space: nowrap">
                  <div class="cell-sub time"><span>联系</span>{{ comp.lastContactAt || '-' }}</div>
                  <div class="cell-sub time"><span>有效</span><strong :class="{ 'warn-days': comp.effectiveCommCount30d === 0 && comp.syncStatus !== 'anomaly' }">
                      {{ comp.lastEffectiveCommAt || '无回复' }}
                    </strong>
                  </div>
                  <span v-if="comp.syncStatus === 'anomaly'" class="sync-alert"><AlertTriangle :size="12" />
                    同步异常·待核实
                  </span>
                </td>
                <td class="owner-cell" style="white-space: nowrap">
                  <strong v-if="comp.ownerName">{{ comp.ownerName }}</strong>
                  <span v-else class="crm-badge crm-badge-neutral">公海池</span>
                </td>
                <td class="sticky-action-col">
                  <div class="row-actions">
                    <button
                      v-if="comp.ownerName === null && !comp.isBlacklisted"
                      type="button"
                      class="crm-btn crm-btn-primary crm-btn-sm claim-btn"
                      @click="store.claimCompanyFromPool(comp.id)"
                    >
                      <UserCheck :size="12" /> 认领
                    </button>
                    <button
                      v-if="canEditCompanyForUser(comp, store.currentUser.value)"
                      type="button"
                      class="quick-log-btn"
                      title="行内快速登记一条联系或回复"
                      @click="openQuickFollowModal(comp)"
                    >
                      <MessageSquarePlus :size="12" /> 速记
                    </button>
                    <button
                      type="button"
                      class="open-detail" title="公司 360 档案"
                      @click="store.openCompanyDrawer(comp.id)"
                    >
                      360 档案 <ChevronRight :size="13" />
                    </button>
                  </div>
                </td>
              </tr>
              <tr v-if="!filteredCompanies.length">
                <td colspan="10" class="empty-cell">
                  当前筛选范围内暂无匹配的公司客户（可切换至「所有可见客户」或「公海客户」查看）。
                </td>
              </tr>
            </tbody>
          </table>
        </div>
        <footer class="table-foot">
          <span>共 <strong>{{ filteredCompanies.length }}</strong> 家公司</span>
          <span>按公司主档去重 · 公海客户联系方式按权限脱敏</span>
        </footer>
      </section>
    </template>

    <!-- ===================================================================
         SUBVIEW 2: 创建公司客群（100% 还原并落地 PDF 第 5 页交互与逻辑）
         =================================================================== -->
    <template v-else-if="activeSubView === 'segment_builder'">
      <div class="preset-bar crm-card">
        <span>快捷业务场景模板（点击一键带入筛选条件）：</span>
        <button type="button" class="crm-btn crm-btn-outline crm-btn-sm" @click="loadSegmentPreset('expiring_silent')">
          规划稿 P5 示例：30 天内到期且久未沟通
        </button>
        <button type="button" class="crm-btn crm-btn-outline crm-btn-sm" @click="loadSegmentPreset('trial_ending')">
          体验期即将到期客户（待转正）
        </button>
        <button type="button" class="crm-btn crm-btn-outline crm-btn-sm" @click="loadSegmentPreset('audit_rejected')">
          企业认证驳回待补件客户
        </button>
      </div>

      <div class="segment-layout">
        <!-- 左栏：高级筛选条件 + 按公司去重名单预览 -->
        <section class="crm-card seg-left">
          <div class="seg-filter-head">
            <div class="sfh-left">
              <h2>高级筛选</h2>
              <select v-model="builderForm.matchLogic" class="crm-select">
                <option value="all">满足全部条件 (AND)</option>
                <option value="any">满足任一条件 (OR)</option>
              </select>
            </div>
            <button type="button" class="crm-btn crm-btn-outline crm-btn-sm" @click="addConditionRow">
              <Plus :size="13" /> 添加条件
            </button>
          </div>

          <div class="cond-rows">
            <div v-for="cond in builderForm.conditions" :key="cond.id" class="cond-row">
              <select v-model="cond.field" class="crm-select">
                <option value="membershipState">会员状态</option>
                <option value="daysToExpire">会员到期日</option>
                <option value="effectiveCommCount30d">近 30 天有效沟通次数</option>
                <option value="country">国家或地区</option>
                <option value="companyType">企业类型</option>
                <option value="mainMaterial">主营品类</option>
                <option value="creditGrade">信用评估等级</option>
                <option value="verificationStatus">企业认证状态</option>
                <option value="syncStatus">平台数据同步状态</option>
              </select>

              <select v-model="cond.operator" class="crm-select">
                <option value="equals">等于</option>
                <option value="contains">包含</option>
                <option value="in_next_days">位于未来 N 天内（含今天）</option>
                <option value="zero">等于 0 次（排除同步异常）</option>
                <option value="is_unknown">为空 / 未知待核实</option>
              </select>

              <select v-if="cond.field === 'membershipState'" v-model="cond.value" class="crm-select">
                <option value="付费在期·尚未续签">付费在期·尚未续签</option>
                <option value="付费在期·已续签">付费在期·已续签</option>
                <option value="体验在期">体验在期</option>
                <option value="免费注册">免费注册</option>
                <option value="未注册">未注册</option>
              </select>
              <select v-else-if="cond.field === 'verificationStatus'" v-model="cond.value" class="crm-select">
                <option value="rejected_notified">认证驳回·待补件</option>
                <option value="verified">认证已通过</option>
                <option value="unsubmitted">未提交认证</option>
              </select>
              <input
                v-else
                v-model="cond.value"
                type="text"
                class="crm-input"
                :disabled="cond.operator === 'zero' || cond.operator === 'is_unknown'"
                placeholder="输入筛选值（如 30 / 美国 / 废铜）"
              />

              <button type="button" class="icon-del-btn" title="移除条件" @click="removeConditionRow(cond.id)">
                <Trash2 :size="14" />
              </button>
            </div>
          </div>

          <!-- 名单预览区 -->
          <div class="preview-head">
            <div>
              <strong>名单预览</strong>
              <span class="hit-count">{{ matchedValidCompanies.length }} 家</span>
              <span v-if="interceptedBlacklistCount > 0" class="crm-badge crm-badge-danger ml-8">
                已自动排除 {{ interceptedBlacklistCount }} 家整企禁联黑名单
              </span>
            </div>
            <span class="preview-rule">按公司主档去重，表中仅展示主联系人（禁联企业不纳入）</span>
          </div>

          <div class="crm-table-wrap">
            <table class="crm-table">
              <thead>
                <tr>
                  <th>公司名称</th>
                  <th>到期日</th>
                  <th>主联系人 / 发信状态</th>
                  <th>负责人</th>
                  <th>当前回访任务状态</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="comp in matchedValidCompanies" :key="comp.id">
                  <td>
                    <strong class="clickable-name" @click="store.openCompanyDrawer(comp.id)">{{ comp.name }}</strong>
                    <span class="cell-sub">{{ comp.currentTier }} · {{ comp.country }}</span>
                  </td>
                  <td class="tabular-nums">{{ comp.membershipExpireDate || '-' }}</td>
                  <td>
                    <template v-if="builderForm.recipientRule === '手选指定联系人' && comp.contacts.length > 1">
                      <select
                        :value="selectedRecipientOf(comp)?.id"
                        class="crm-select"
                        style="height: 28px; font-size: 12px; padding-block: 2px"
                        @change="manualRecipientMap[comp.id] = ($event.target as HTMLSelectElement).value"
                      >
                        <option v-for="ct in comp.contacts" :key="ct.id" :value="ct.id">
                          {{ ct.name }} ({{ ct.mailStatus === 'deliverable' ? '可发' : '退订/无效' }})
                        </option>
                      </select>
                    </template>
                    <div v-else>{{ selectedRecipientOf(comp)?.name }}</div>
                    <span
                      class="cell-sub"
                      :class="selectedRecipientOf(comp)?.mailStatus === 'deliverable' ? 'ok-txt' : 'err-txt'"
                    >
                      {{ selectedRecipientOf(comp)?.mailStatus === 'deliverable' ? `可发送 · ${selectedRecipientOf(comp)?.title.split('（')[0]}` : '已退订/缺失（自动排除）' }}
                    </span>
                  </td>
                  <td>{{ comp.ownerName || '公海(未分配)' }}</td>
                  <td>
                    <span v-if="!comp.ownerName" class="crm-badge crm-badge-warning">未分配·需主管先指派</span>
                    <span v-else-if="hasExistingOpenRenewalTask(comp.id)" class="crm-badge crm-badge-neutral">
                      已有未结任务（将自动沿用）
                    </span>
                    <span v-else class="crm-badge crm-badge-teal">待新建回访</span>
                  </td>
                </tr>
                <tr v-if="!matchedValidCompanies.length">
                  <td colspan="5" class="empty-cell">
                    当前账号可见范围内暂无命中该条件的公司（可在右上角切换「刘刚 · 总经理」或「黄家宝 · 组长」查看全团队命中名单，或点击上方切换其他场景模板）。
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </section>

        <!-- 右栏：保存为客群与跟进计划（100% 还原 PDF 第 5 页右侧卡片） -->
        <aside class="crm-card seg-right">
          <div class="sr-head">
            <h3>保存为客群</h3>
            <span class="sr-tag">公司客户库</span>
          </div>

          <label class="field">
            <span>客群名称</span>
            <input v-model="builderForm.name" type="text" class="crm-input" placeholder="如：30 天内到期且久未沟通" />
          </label>

          <div class="seg-type-radios">
            <label class="radio-box" :class="{ selected: builderForm.segmentType === 'dynamic' }">
              <input v-model="builderForm.segmentType" type="radio" value="dynamic" />
              <div>
                <strong>动态客群</strong>
                <p>保存筛选规则。打开及执行前重算，新成员入群不会自动发信。</p>
              </div>
            </label>
            <label class="radio-box" :class="{ selected: builderForm.segmentType === 'static' }">
              <input v-model="builderForm.segmentType" type="radio" value="static" />
              <div>
                <strong>固定客群</strong>
                <p>锁定当前名单快照。沟通或续签后仍留在本批次，便于复盘追踪。</p>
              </div>
            </label>
          </div>

          <label class="field">
            <span>可见范围（受查看权限限制）</span>
            <select v-model="builderForm.visibility" class="crm-select">
              <option value="授权团队">授权团队可见</option>
              <option value="本人可见">仅本人可见</option>
            </select>
          </label>

          <label class="field">
            <span>营销邮件默认收件人规则</span>
            <select v-model="builderForm.recipientRule" class="crm-select">
              <option value="默认主联系人">邮件默认发给主联系人</option>
              <option value="采购负责人优先">按采购职位优先匹配</option>
              <option value="手选指定联系人">发送前手选指定联系人</option>
            </select>
          </label>

          <div class="plan-calc-box">
            <div class="pcb-title">跟进与发信预核算（四数分离统计）</div>
            <p>
              • <strong>批量回访计划：</strong>按原负责人分派。已有
              <strong>{{ segmentTaskPlanStats.reuseCount }} 家</strong> 安排过未结续费回访；<br />
              <strong>
                本次将新建 {{ segmentTaskPlanStats.newCount }} 项，沿用 {{ segmentTaskPlanStats.reuseCount }} 项，合计跟踪
                {{ segmentTaskPlanStats.assignedCount }} 家。
              </strong>
            </p>
            <p class="mt-6">
              • <strong>续费邮件核验：</strong>按主联系人邮箱去重并剔除退订/缺失后，本次可发
              <strong>{{ segmentTaskPlanStats.deliverableMail }} 封</strong>
              <template v-if="segmentTaskPlanStats.excludedMail > 0">
                （另有 {{ segmentTaskPlanStats.excludedMail }} 家因退订或无有效邮箱未纳入）
              </template>。
            </p>
          </div>

          <div class="sr-action-hint">保存后可立即发起：</div>
          <div class="sr-btn-group">
            <button type="button" class="crm-btn crm-btn-outline" @click="handleExecuteSegment('save_only')">
              仅保存
            </button>
            <button type="button" class="crm-btn crm-btn-outline" @click="handleExecuteSegment('send_renewal_mail')">
              <Mail :size="14" /> 续费邮件
            </button>
            <button type="button" class="crm-btn crm-btn-primary" @click="handleExecuteSegment('dispatch_followups')">
              <CalendarPlus :size="14" /> 安排回访
            </button>
          </div>
        </aside>
      </div>
    </template>

    <!-- ===================================================================
         SUBVIEW 3: 我的客群 / 营销与跟进结果（100% 还原 PDF 第 6 页 & 第 17 页）
         =================================================================== -->
    <template v-else-if="activeSubView === 'my_segments'">
      <div class="segments-stack">
        <section v-for="seg in store.state.companySegments" :key="seg.id" class="crm-card seg-result-card">
          <div class="src-head">
            <div class="src-title-line">
              <span class="src-module-tag">公司客户</span>
              <h2>{{ seg.name }}</h2>
              <span class="crm-badge" :class="seg.segmentType === 'static' ? 'crm-badge-brand' : 'crm-badge-info'">
                {{ seg.segmentType === 'static' ? '固定客群（名单锁定便于复盘）' : '动态客群（按条件实时重算）' }}
              </span>
            </div>
            <div class="src-actions">
              <button
                type="button"
                class="crm-btn crm-btn-outline crm-btn-sm"
                @click="expandedSegmentRosterId = expandedSegmentRosterId === seg.id ? null : seg.id"
              >
                {{ expandedSegmentRosterId === seg.id ? '收起客群名单' : '查看批次追溯名单' }}
              </button>
              <button type="button" class="crm-btn crm-btn-soft crm-btn-sm" @click="store.navigateToModule('01-workbench')">
                去 01 My工作台核对同步日程 →
              </button>
            </div>
            <p class="src-meta">
              <span>{{ seg.visibility }} · 创建人：{{ seg.ownerName }}</span> · 默认收件规则：{{ seg.recipientRule }} · 当前客群实时成员：<strong>{{ getSegmentCurrentMembers(seg.id).length }} 家</strong>
              <span>（创建时间：{{ seg.createdAt }}）</span>
            </p>
          </div>

          <!-- 动态客群实时重算差异提示条（PDF P17: 显示较上次批次新入群与移出的成员） -->
          <div v-if="getDynamicSegmentDiff(seg.id)" class="dynamic-diff-banner">
            <strong>动态客群实时重算差异：</strong>
            <span v-if="getDynamicSegmentDiff(seg.id)!.added.length" class="ok-txt">
              +{{ getDynamicSegmentDiff(seg.id)!.added.length }} 家新满足条件入群（{{ getDynamicSegmentDiff(seg.id)!.added.map((x) => x.name).join('、') }} · 需人工确认不自动发信）
            </span>
            <span v-if="getDynamicSegmentDiff(seg.id)!.removed.length" class="brand-txt ml-8">
              -{{ getDynamicSegmentDiff(seg.id)!.removed.length }} 家已转正/变更自动移出（{{ getDynamicSegmentDiff(seg.id)!.removed.map((x) => x.name).join('、') }} · 原批次历史统计保留不变）
            </span>
            <span v-if="!getDynamicSegmentDiff(seg.id)!.added.length && !getDynamicSegmentDiff(seg.id)!.removed.length">
              当前实时命中名单与最近一次执行批次一致（无新增或移出成员）。
            </span>
          </div>

          <!-- 批次结果统计面板 -->
          <div v-if="seg.batches.length" class="batch-list">
            <div v-for="b in seg.batches" :key="b.batchId" class="batch-box">
              <div class="batch-label-row">
                <span>执行批次号：<code>{{ b.batchId }}</code> · 类型：<strong>{{ b.actionType }}</strong></span>
                <span>执行时间：{{ b.executedAt }}（后续退群或改条件不改写历史批次快照）</span>
              </div>

              <!-- 续费回访派单型指标 -->
              <div v-if="b.actionType === '续费回访派单'" class="batch-kpi-row">
                <div class="bkpi">
                  <span>纳入回访</span>
                  <strong>{{ b.snapshotCount }} 家</strong>
                </div>
                <div class="bkpi">
                  <span>新建任务</span>
                  <strong>{{ b.newTasksCreated }} 项</strong>
                </div>
                <div class="bkpi">
                  <span>沿用已有任务</span>
                  <strong>{{ b.existingTasksReused }} 项</strong>
                </div>
                <div class="bkpi">
                  <span>完成回访</span>
                  <strong>{{ b.completedFollowUps }} 家</strong>
                </div>
                <div class="bkpi ok">
                  <span>已续签</span>
                  <strong>{{ b.renewedOrConvertedCount }} 家</strong>
                </div>
              </div>

              <!-- 邮件营销型指标 -->
              <div v-else class="batch-kpi-row">
                <div class="bkpi">
                  <span>建群时命中</span>
                  <strong>{{ b.snapshotCount }} 家</strong>
                </div>
                <div class="bkpi">
                  <span>实际发送</span>
                  <strong>{{ b.sentMailCount }} 封</strong>
                </div>
                <div class="bkpi">
                  <span>成功送达</span>
                  <strong>{{ b.deliveredCount }} 封</strong>
                </div>
                <div class="bkpi">
                  <span>有效回复</span>
                  <strong>{{ b.repliedCount }} 家</strong>
                </div>
                <div class="bkpi ok">
                  <span>完成转正/续签</span>
                  <strong>{{ b.renewedOrConvertedCount }} 家</strong>
                </div>
              </div>

              <!-- 进度条与下一步建议 -->
              <div class="progress-section">
                <div class="progress-bar-track">
                  <div class="pb-seg done" :style="{ flexGrow: b.completedFollowUps }"></div>
                  <div class="pb-seg pending" :style="{ flexGrow: Math.max(0, b.snapshotCount - b.completedFollowUps - b.overdueFollowUps) }"></div>
                  <div class="pb-seg overdue" :style="{ flexGrow: b.overdueFollowUps }"></div>
                </div>
                <div class="pb-legend">
                  <span><i class="dot done"></i> 已完成 {{ b.completedFollowUps }} 家</span>
                  <span><i class="dot pending"></i> 待处理 {{ Math.max(0, b.snapshotCount - b.completedFollowUps - b.overdueFollowUps) }} 家</span>
                  <span><i class="dot overdue"></i> 已逾期 {{ b.overdueFollowUps }} 家</span>
                </div>
              </div>

              <div class="next-step-line">
                <strong>下一步建议：</strong>
                <span>{{ b.nextStepAdvice }}</span>
              </div>
            </div>
          </div>
          <p v-else class="empty-batch">该客群目前仅保存了名单/条件，尚未发起批次发信或批量回访任务。</p>

          <!-- 展开追溯名单 -->
          <div v-if="expandedSegmentRosterId === seg.id" class="roster-drawer">
            <div class="roster-title">客群对应公司档案（点击公司名称可打开 360 档案记录反馈与下一步）：</div>
            <div class="roster-chips">
              <button
                v-for="comp in getSegmentCurrentMembers(seg.id)"
                :key="comp.id"
                type="button"
                class="roster-company-btn"
                @click="store.openCompanyDrawer(comp.id)"
              >
                <strong>{{ comp.name }}</strong>
                <span>{{ comp.membershipExpireDate ? `到期 ${comp.membershipExpireDate}` : comp.membershipState }} · {{ comp.ownerName }}</span>
              </button>
            </div>
          </div>
        </section>
      </div>
    </template>

    <!-- 行内快捷「速记跟进」轻量弹窗 -->
    <div v-if="quickFollowCompany" class="modal-backdrop" @click.self="quickFollowCompany = null">
      <div class="modal-card crm-card" style="max-width: 500px" role="dialog" aria-label="速记客户跟进">
        <button type="button" class="close-modal" aria-label="关闭" @click="quickFollowCompany = null"><X :size="18" /></button>
        <div class="modal-head">
          <div>
            <h3>速记跟进 · {{ quickFollowCompany.name }}</h3>
            <p>主联系人：{{ primaryContactOf(quickFollowCompany)?.name || '-' }} · 自动按沟通性质区分更新双时间戳</p>
          </div>
        </div>
        <div class="modal-body" style="display: flex; flex-direction: column; gap: 10px">
          <label class="field">
            <span>沟通性质（规划稿 P7 口径）</span>
            <select v-model="quickFollowForm.mode" class="crm-select">
              <option value="inbound_effective">客户实质回复 / 双向有效沟通（同步更新最近有效沟通）</option>
              <option value="outbound_only">销售单向发信 / 留言未回（仅更新最近联系时间）</option>
            </select>
          </label>
          <label class="field">
            <span>沟通摘要标题 *</span>
            <input v-model="quickFollowForm.title" class="crm-input" placeholder="如：WhatsApp 确认下月废铜采购配额" />
          </label>
          <label class="field">
            <span>沟通结论 *</span>
            <textarea v-model="quickFollowForm.summary" rows="3" class="crm-textarea" placeholder="记录客户回复要点…"></textarea>
          </label>
        </div>
        <div class="modal-foot">
          <button type="button" class="crm-btn crm-btn-outline" @click="quickFollowCompany = null">取消</button>
          <button type="button" class="crm-btn crm-btn-primary" @click="submitQuickFollow">保存并更新时间线</button>
        </div>
      </div>
    </div>

    <!-- 新建公司销售档案弹窗（PDF P13: 未认证企业也可先建销售档案） -->
    <div v-if="showCreateModal" class="modal-backdrop" @click.self="showCreateModal = false">
      <div class="modal-card crm-card" role="dialog" aria-label="新建公司档案">
        <button type="button" class="close-modal" aria-label="关闭" @click="showCreateModal = false"><X :size="18" /></button>
        <div class="modal-head">
          <div>
            <h3>新建公司客户销售档案（自动归入「我的客户」）</h3>
            <p>规划稿规则：企业尚未注册或未完成平台认证也可先行建立销售档案，企业认证与店铺状态后续独立记录。</p>
          </div>
        </div>
        <div class="modal-body">
          <div class="form-grid-2">
            <label class="field">
              <span>公司英文/全称 *</span>
              <input v-model="createForm.name" class="crm-input" placeholder="如：Pacific Metal Recycling Inc." />
            </label>
            <label class="field">
              <span>国家或地区</span>
              <input v-model="createForm.country" class="crm-input" placeholder="如：美国 / 德国 / 马来西亚" />
            </label>
            <label class="field">
              <span>所在城市</span>
              <input v-model="createForm.city" class="crm-input" placeholder="如：Los Angeles, CA" />
            </label>
            <label class="field">
              <span>企业类型</span>
              <select v-model="createForm.companyType" class="crm-select">
                <option value="采购商 (Buyer)">采购商 (Buyer)</option>
                <option value="供应商 (Supplier)">供应商 (Supplier)</option>
                <option value="贸易商 (Trader)">贸易商 (Trader)</option>
                <option value="拆解加工厂 (Yard)">拆解加工厂 (Yard)</option>
              </select>
            </label>
            <label class="field">
              <span>主营品类（逗号分隔）</span>
              <input v-model="createForm.materialsInput" class="crm-input" />
            </label>
            <label class="field">
              <span>首次建档来源</span>
              <select v-model="createForm.firstSource" class="crm-select">
                <option value="展会">展会名片</option>
                <option value="官网">官网询盘</option>
                <option value="社媒">LinkedIn / 社媒</option>
                <option value="公开名录">行业公开名录</option>
              </select>
            </label>
            <label class="field">
              <span>主联系人姓名 *</span>
              <input v-model="createForm.primaryContactName" class="crm-input" placeholder="如：David Ross" />
            </label>
            <label class="field">
              <span>主联系人职位</span>
              <input v-model="createForm.primaryContactTitle" class="crm-input" />
            </label>
            <label class="field">
              <span>工作邮箱</span>
              <input v-model="createForm.primaryContactEmail" class="crm-input" placeholder="david@example.com" />
            </label>
            <label class="field">
              <span>电话 / WhatsApp</span>
              <input v-model="createForm.primaryContactPhone" class="crm-input" placeholder="+1-..." />
            </label>
          </div>
        </div>
        <div class="modal-foot">
          <button type="button" class="crm-btn crm-btn-outline" @click="showCreateModal = false">取消</button>
          <button type="button" class="crm-btn crm-btn-primary" @click="handleCreateCompany">
            确认建档并打开 360 详情
          </button>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.customers-page {
  display: flex;
  flex-direction: column;
  gap: 18px;
  container-type: inline-size;
  --list-inset: 20px;
}

.heading-row, .toolbar-cta, .subview-segmented, .subview-segmented button,
.filter-bar, .reset-btn, .selection-bar, .table-foot, .open-detail, .scope-title {
  display: flex;
  align-items: center;
}
.heading-row { gap: 10px; min-height: 42px; }
h1 { font-size: 22px; font-weight: 650; letter-spacing: .01em; color: var(--crm-ink); white-space: nowrap; }
.guide-btn, .close-modal, .reset-btn, .open-detail, .comp-name-cell {
  padding: 0;
  border: none;
  background: transparent;
  color: var(--crm-text-muted);
}
.guide-btn, .close-modal { display: grid; place-items: center; }
.toolbar-cta { margin-left: auto; gap: 10px; }
.toolbar-cta .crm-btn { height: var(--crm-control-h); padding-inline: 15px; }
.mh-left { margin-top: 12px; padding: 18px 20px; line-height: 1.65; }
.mh-title-row, .mh-desc { display: flex; flex-wrap: wrap; gap: 8px; color: var(--crm-text-muted); font-size: 13px; margin-bottom: 6px; }
.mh-right { min-width: 0; margin-left: 10px; }
.subview-segmented { gap: 6px; }
.subview-segmented::before { content: ""; height: 22px; width: 1px; background: var(--crm-border-strong); margin-right: 14px; }
.subview-segmented button {
  padding: 0 12px;
  gap: 7px;
  height: 36px;
  font-size: 13px;
  font-weight: 500;
  background: none;
  white-space: nowrap;
  border: none;
  border-radius: 8px;
  color: var(--crm-text-secondary);
}
.subview-segmented button.active { background: white; box-shadow: 0 0 0 1px var(--crm-border), var(--crm-shadow-xs); color: var(--crm-ink); font-weight: 600; }
.subview-segmented button:not(.active):hover, .guide-btn:hover, .reset-btn:hover, .comp-name-cell:hover { color: var(--crm-brand-active); }
.seg-count { font-size: 12px; background: #e6e9ef; border-radius: 6px; padding: 0 6px; }
.active .seg-count { background: #ffe4d0; }
.table-card { overflow: hidden; }
.list-tools, .scope-tabs, .scope-tabs button, .density { display: flex; align-items: center; }
.list-tools { padding: 0 var(--list-inset); justify-content: space-between; gap: 16px; border-bottom: 1px solid var(--crm-divider); flex-wrap: wrap; }
.scope-tabs { gap: 24px; }
.scope-tabs button {
  height: 56px;
  margin-bottom: -1px;
  gap: 7px;
  padding: 0 2px;
  border: none;
  border-bottom: 2px solid transparent;
  background: transparent;
  font-weight: 500;
  color: var(--crm-text-secondary);
  white-space: nowrap;
}
.scope-tabs button:hover { color: var(--crm-brand-active); }
.scope-tabs button.active { color: var(--crm-brand-active); border-bottom-color: var(--crm-brand); font-weight: 600; }
.scope-total { color: var(--crm-text-muted); background: var(--crm-bg-hover); padding: 1px 6px; border-radius: 6px; font-size: 12px; }
.active .scope-total { color: inherit; background: var(--crm-brand-soft); }
.quick-lenses {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
  margin-left: auto;
}
.lens-chip {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  height: 30px;
  padding: 0 10px;
  border: 1px solid transparent;
  border-radius: var(--crm-radius-pill);
  background: var(--crm-bg-subtle);
  color: var(--crm-text-secondary);
  font-size: 12px;
  white-space: nowrap;
  transition: background-color .15s, border-color .15s;
}
.lens-chip strong { font-weight: 600; }
.lens-chip:hover { border-color: var(--crm-border-strong); }
.lens-chip.active {
  background: var(--crm-brand-soft);
  border-color: var(--crm-brand-border);
  color: var(--crm-brand-active);
}
.density { flex: none; background: var(--crm-bg-hover); padding: 3px; border-radius: 8px; gap: 2px; }
.th-sort {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 0;
  border: 0;
  background: transparent;
  color: inherit;
  font: inherit;
}
.th-sort:hover, .th-sort.active { color: var(--crm-brand-active); font-weight: 600; }
.email-row { display: flex; align-items: center; gap: 4px; min-width: 0; }
.copy-email-btn {
  border: 0;
  background: transparent;
  color: var(--crm-text-subtle);
  padding: 3px;
  border-radius: 4px;
  opacity: 1;
  flex-shrink: 0;
  display: grid;
  place-items: center;
}
.copy-email-btn:hover { opacity: 1; color: var(--crm-brand); background: var(--crm-brand-soft); }
.quick-log-btn {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  border: 1px solid var(--crm-border);
  background: #fff;
  color: var(--crm-text-secondary);
  font-size: 12px;
  padding: 4px 9px;
  border-radius: 7px;
  white-space: nowrap;
}
.quick-log-btn:hover { border-color: var(--crm-brand); color: var(--crm-brand-active); }
.density button { border: 0; border-radius: 6px; height: 26px; padding: 0 9px; font-size: 12px; background: transparent; color: var(--crm-text-muted); }
.density button[aria-pressed=true] { background: white; color: var(--crm-ink); box-shadow: 0 1px 3px #17243422; font-weight: 550; }
.filter-bar { padding: 16px var(--list-inset); gap: 12px; border-bottom: 1px solid var(--crm-divider); }
.local-search { position: relative; flex: 1; min-width: 190px; }
.local-search svg { position: absolute; left: 13px; top: 50%; color: var(--crm-text-subtle); transform: translateY(-50%); pointer-events: none; }
.search-w { width: 100%; padding-left: 38px; }
.reset-btn { padding: 6px 4px; gap: 5px; font-size: 13px; white-space: nowrap; }
.selection-bar { padding: 12px var(--list-inset); gap: 10px; font-size: 13px; background: var(--crm-brand-soft); flex-wrap: wrap; }
.selection-bar .crm-input { width: 310px; }
.directory { table-layout: fixed; min-width: 1032px; border-collapse: separate; border-spacing: 0; }
.col-material { display: none; }
.col-check { width: 4%; }
.col-person { width: 16.3%; }
.col-status { width: 11%; }
.col-tier { width: 12.7%; }
.col-grade { width: 7.4%; }
.col-time { width: 14.2%; }
.col-owner { width: 5.8%; }
.col-action { width: 6.7%; }
.directory :is(td,th) { padding: 12px 6px; }
.directory td { padding-block: 18px; border-color: var(--crm-divider); overflow-wrap: anywhere; }
.directory th { font-size: 12px; font-weight: 500; }
.directory :is(th,td):first-child:not(.empty-cell), .directory .sticky-action-col { text-align: center; }
.directory input { vertical-align: middle; margin: 0; }
.directory tr { background: white; }
.directory tr:hover { background: var(--crm-bg-subtle); }
.directory tr.row-blacklisted { background: #fffafa; }
.directory tr.selected { background: #fffbf6; }
.comp-name-cell { text-align: left; font-size: 14.5px; font-weight: 650; color: var(--crm-ink); overflow-wrap: anywhere; line-height: 1.45; }
.cell-sub { font-size: 12px; color: var(--crm-text-muted); margin-top: 5px; }
.company-meta { font-size: 12px; display: flex; flex-wrap: wrap; align-items: center; }
.company-meta span + span::before { content: "·"; margin-inline: 3px; color: var(--crm-text-subtle); }
.contact-name { color: var(--crm-ink); font-size: 13.5px; font-weight: 600; }
.owner-cell strong { font-weight: 500; color: var(--crm-text-secondary); }
.expiry { display: flex; align-items: center; flex-wrap: wrap; gap: 3px 6px; }
.materials { color: var(--crm-text-secondary); }
.email { text-overflow: ellipsis; overflow: hidden; white-space: nowrap; }
.contact-count, .tier-tag, .sync-alert { display: inline-flex; gap: 4px; align-items: center; vertical-align: middle; font-size: 12px; }
.contact-count { margin-left: 7px; color: var(--crm-text-muted); }
.stack-badges, .row-actions { display: flex; flex-direction: column; align-items: flex-start; gap: 7px; }
.stack-badges .crm-badge { background: transparent; padding: 0; gap: 6px; font-weight: 400; }
.stack-badges .crm-badge svg { width: 14px; flex: none; }
.stack-badges .crm-badge-info { color: var(--crm-text-secondary); }
.stack-badges .crm-badge-info svg { color: var(--crm-info); }
.tier-tag, .grade-pill { font-weight: 550; padding: 2px 7px; border-radius: 6px; font-size: 12px; }
.tier-diamond { color: #66588B; background: #F4F2F9; }
.tier-gold { background: var(--crm-warning-soft); color: #865D21; }
.tier-silver { background: var(--crm-bg-hover); color: #51647B; }
.tier-bronze { background: #FBF2EB; color: #8B5734; }
.tier-basic, .tier-none, .grade-unrated { background: var(--crm-bg-subtle); color: var(--crm-text-secondary); }
.grade-s, .grade-a { background: var(--crm-teal-soft); color: var(--crm-teal); }
.grade-s { box-shadow: inset 0 0 0 1px var(--crm-teal-border); }
.grade-b { background: var(--crm-info-soft); color: var(--crm-info); }
.grade-c { background: var(--crm-danger-soft); color: var(--crm-danger); }
.time:first-child { margin-top: 0; }
.time .warn-days { color: var(--crm-warning); }
.warn-days { color: var(--crm-danger); white-space: nowrap; }
.time { display: flex; gap: 8px; color: var(--crm-text-secondary); }
.time span { color: var(--crm-text-muted); }
.time strong { font-weight: 500; }
.sync-alert { margin-top: 6px; color: #90622E; }
.sticky-action-col { position: sticky; right: 0; z-index: 1; }
td.sticky-action-col { background: inherit; }
.row-actions { align-items: center; }
.claim-btn { padding-inline: 7px; }
.open-detail { color: var(--crm-brand-active); font-weight: 600; font-size: 12px; gap: 0; white-space: nowrap; padding: 4px 0; border-radius: 5px; }
.open-detail:hover { background: var(--crm-brand-soft); }
.table-foot { padding: 14px var(--list-inset); border-top: 1px solid var(--crm-divider); color: var(--crm-text-muted); font-size: 12px; justify-content: space-between; }
.table-foot strong { color: var(--crm-text); }
.empty-cell { text-align: center; padding: 50px 0 !important; color: var(--crm-text-muted); }
.mt-6 { margin-top: 6px; }
.ml-8 { margin-left: 8px; }

/* 紧凑模式保留字号，减少行内留白。宽屏把主营品类拆成独立一列。 */
.compact .directory td { padding-block: 9px; line-height: 1.4; }
.compact .directory .cell-sub, .compact .sync-alert { margin-top: 3px; }
.compact .stack-badges, .compact .row-actions { gap: 4px; }
@media (min-width: 1340px) {
  .table-card { overflow: clip; }
  .directory-wrap { overflow: visible; }
  .directory th { position: sticky; top: var(--crm-topbar-h); z-index: 2; }
}
@container (min-width: 1450px) {
  .directory col.col-material { display: table-column; width: 12%; }
  .directory :is(th,td).col-material { display: table-cell; }
  .directory .materials { display: none; }
  .directory td.col-material { color: var(--crm-text-secondary); font-size: 12.5px; }
  .col-check { width: 3%; }
  .col-person { width: 14%; }
  .col-status { width: 10%; }
  .col-tier { width: 14%; }
  .col-grade { width: 6.5%; }
  .col-time { width: 12%; }
  .col-owner { width: 6%; }
  .col-action { width: 6%; }
  .tier-line { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; }
  .tier-line .cell-sub { margin: 0; }
}

.preset-bar {
  padding: 16px 20px;
  display: flex;
  align-items: center;
  gap: 10px;
  flex-wrap: wrap;
  font-size: 13px;
  color: var(--crm-text-secondary);
}

.segment-layout {
  display: grid;
  grid-template-columns: minmax(0, 1fr) clamp(356px, 31%, 400px);
  gap: 20px;
  align-items: start;
}

@media (max-width: 1260px) {
  .segment-layout {
    grid-template-columns: minmax(0, 1fr);
  }
}

.seg-left,
.seg-right {
  padding: 22px;
  gap: 16px;
}

.seg-filter-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 18px;
  gap: 12px;
}

.sfh-left {
  display: flex;
  align-items: center;
  gap: 12px;
}

.sfh-left h2 {
  font-size: 16px;
}

.cond-rows {
  display: flex;
  flex-direction: column;
  gap: 12px;
  padding-bottom: 22px;
  border-bottom: 1px solid var(--crm-border);
}

.cond-row {
  display: grid;
  grid-template-columns: 1fr 1.2fr 1fr var(--crm-control-h);
  gap: 10px;
  align-items: center;
}

.icon-del-btn {
  height: var(--crm-control-h);
  border-radius: 8px;
  border: 1px solid transparent;
  background: var(--crm-bg-subtle);
  color: var(--crm-text-muted);
  display: flex;
  align-items: center;
  justify-content: center;
}
.icon-del-btn:hover {
  color: var(--crm-danger);
  border-color: #FECACA;
}

.preview-head {
  margin: 20px 0 14px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 8px;
}

.hit-count {
  margin-left: 8px;
  font-size: 17px;
  font-weight: 650;
  color: var(--crm-brand-active);
}

.preview-rule {
  font-size: 12px;
  color: var(--crm-text-muted);
}

.clickable-name {
  cursor: pointer;
  font-weight: 600;
  color: var(--crm-ink);
}
.clickable-name:hover {
  color: var(--crm-brand);
}

.ok-txt { color: var(--crm-teal); }
.err-txt { color: var(--crm-danger); }

.seg-right {
  display: flex;
  flex-direction: column;
  gap: 12px;
  background: white;
}

.sr-head {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding-bottom: 14px;
  border-bottom: 1px solid var(--crm-divider);
}

.sr-head h3 {
  font-size: 16px;
}

.sr-tag {
  font-size: 12px;
  font-weight: 700;
  color: var(--crm-teal);
}

.field {
  display: flex;
  flex-direction: column;
  gap: 6px;
  font-size: 13px;
  color: var(--crm-text-secondary);
  min-width: 0;
}

.seg-type-radios {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.radio-box {
  display: flex;
  align-items: flex-start;
  gap: 9px;
  padding: 12px;
  border-radius: 10px;
  background: #fff;
  border: 1px solid var(--crm-border);
  cursor: pointer;
}

.radio-box input { margin: 3px 0 0; }
.radio-box:hover { border-color: var(--crm-brand-border); }
.radio-box.selected {
  border-color: var(--crm-brand-border);
  background: #FFFAF5;
}

.radio-box strong {
  font-size: 13px;
  color: var(--crm-ink);
}

.radio-box p {
  font-size: 12px;
  color: var(--crm-text-muted);
  margin-top: 4px;
  line-height: 1.6;
}

.plan-calc-box {
  padding: 16px;
  border-radius: 10px;
  background: var(--crm-bg-subtle);
  border: 0;
  font-size: 12.5px;
  line-height: 1.75;
  color: var(--crm-text-secondary);
}

.pcb-title {
  font-weight: 700;
  color: var(--crm-ink);
  margin-bottom: 6px;
}

.sr-action-hint {
  font-size: 12px;
  color: var(--crm-text-muted);
}

.sr-btn-group {
  display: grid;
  grid-template-columns: .8fr 1fr 1.1fr;
  gap: 8px;
}

/* 我的客群与批次追踪样式（对齐 PDF P6） */
.segments-stack {
  display: flex;
  flex-direction: column;
  gap: 20px;
}

.seg-result-card {
  padding: 22px 24px;
}

.src-head {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  align-items: center;
  gap: 7px 16px;
  padding-bottom: 16px;
  border-bottom: 1px solid var(--crm-divider);
}

.src-title-line {
  display: flex;
  align-items: center;
  gap: 10px;
  flex-wrap: wrap;
  overflow-wrap: anywhere;
}

.src-module-tag {
  font-size: 12px;
  font-weight: 500;
  color: var(--crm-text-muted);
}

.src-title-line h2 {
  font-size: 17px;
}

.src-meta {
  grid-column: 1 / -1;
  font-size: 13px;
  color: var(--crm-text-muted);
  line-height: 1.65;
}

.src-meta span { display: inline-block; }

.src-actions {
  display: flex;
  gap: 8px;
}

.batch-list {
  margin-top: 18px;
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.dynamic-diff-banner {
  margin-top: 12px;
  padding: 12px 16px;
  border-radius: 8px;
  background: var(--crm-info-soft);
  border: 0;
  font-size: 12.5px;
  color: var(--crm-info);
  line-height: 1.65;
}

.batch-box {
  padding: 18px 20px;
  border-radius: 12px;
  background: var(--crm-bg-subtle);
  border: 1px solid var(--crm-divider);
}

.batch-label-row {
  display: flex;
  justify-content: space-between;
  font-size: 12px;
  color: var(--crm-text-muted);
  margin-bottom: 14px;
  gap: 8px;
}

.batch-kpi-row {
  display: grid;
  grid-template-columns: repeat(5, minmax(0, 1fr));
  gap: 0;
  background: white;
  padding: 16px 0;
  border: 1px solid var(--crm-divider);
  border-radius: 10px;
}

.bkpi {
  background: #fff;
  padding: 0 18px;
  border-radius: 0;
  border: 0;
  display: flex;
  flex-direction: column;
}

.bkpi span {
  font-size: 12px;
  color: var(--crm-text-muted);
}

.bkpi strong {
  font-size: 22px;
  color: var(--crm-ink);
  margin-top: 5px;
  font-weight: 650;
}

.bkpi.ok strong {
  color: var(--crm-teal);
}

.progress-section {
  margin-top: 18px;
  display: flex;
  align-items: center;
  gap: 22px;
  flex-wrap: wrap;
}

.progress-bar-track {
  flex: 1;
  min-width: 240px;
  height: 7px;
  border-radius: 999px;
  overflow: hidden;
  display: flex;
  background: #E2E8F0;
}


.pb-legend {
  display: flex;
  gap: 14px;
  font-size: 12px;
  color: var(--crm-text-secondary);
}

.dot {
  display: inline-block;
  width: 8px;
  height: 8px;
  border-radius: 50%;
  margin-right: 6px;
}
.pb-seg.done, .dot.done { background: #429585; }
.pb-seg.pending, .dot.pending { background: #EBA35E; }
.pb-seg.overdue, .dot.overdue { background: #CD635B; }

.next-step-line {
  margin-top: 14px;
  font-size: 13px;
  color: var(--crm-ink);
  line-height: 1.65;
}

.next-step-line strong {
  color: var(--crm-teal);
}

.empty-batch {
  margin-top: 12px;
  font-size: 12.5px;
  color: var(--crm-text-muted);
}

.roster-drawer {
  margin-top: 18px;
  padding-top: 16px;
  border-top: 1px dashed var(--crm-border);
}

.roster-title {
  font-size: 12px;
  font-weight: 600;
  color: var(--crm-text-secondary);
  margin-bottom: 8px;
}

.roster-chips {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.roster-company-btn {
  padding: 10px 14px;
  border-radius: 8px;
  border: 1px solid var(--crm-border);
  background: #fff;
  text-align: left;
  display: flex;
  flex-direction: column;
  gap: 4px;
}
.roster-company-btn:hover {
  border-color: var(--crm-brand);
}
.roster-company-btn span {
  font-size: 11px;
  color: var(--crm-text-muted);
}

/* 新建公司弹窗 */
.modal-backdrop {
  position: fixed;
  inset: 0;
  z-index: 95;
  background: var(--crm-overlay);
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 20px;
}

.modal-card {
  width: min(680px, 100%);
  padding: 24px 28px;
  box-shadow: var(--crm-shadow-md);
}

.modal-head h3 {
  font-size: 17px;
}
.modal-head p {
  font-size: 13px;
  color: var(--crm-text-muted);
  margin-top: 6px;
  line-height: 1.6;
}

.modal-body {
  margin: 20px 0;
}

.form-grid-2 {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 14px 16px;
}

.modal-foot {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
}
.modal-card { position: relative; overflow-y: auto; max-height: 95vh; }
.close-modal { position: absolute; right: 22px; top: 22px; }
.modal-head { padding-right: 22px; }
.seg-left, .seg-right, .cond-row > * { min-width: 0; }
.seg-left .crm-table-wrap { border-radius: 10px; border: 1px solid var(--crm-border); }
.seg-left .crm-table { min-width: 600px; }
.seg-left .crm-table td:first-child { min-width: 138px; overflow-wrap: anywhere; }
.seg-left .crm-table td:nth-child(4) { white-space: nowrap; }
.seg-left .crm-table .crm-select { max-width: 168px; }
.seg-left .crm-table :is(th,td) { padding-inline: 10px; }
.seg-left .tabular-nums { white-space: nowrap; }
.seg-left .cell-sub { display: block; }
.seg-left .crm-badge { white-space: normal; }
.sr-btn-group button { padding: 0 8px; }
.bkpi + .bkpi { border-left: 1px solid var(--crm-border); }
@container (max-width: 1140px) {
  .seg-left, .seg-right { padding: 18px; }
  .seg-left .crm-table :is(th,td) { padding-inline: 8px; }
  .cond-row { gap: 8px; }
  .table-card { --list-inset: 16px; }
  .list-tools { gap: 12px; }
  .scope-tabs { gap: 18px; }
  .quick-lenses { gap: 6px; }
  .lens-chip { padding-inline: 8px; }
  .directory :is(td,th) { padding-inline: 4px; }
  .directory td { padding-block: 15px; }
  .col-person { width: 15.6%; }
  .email-row { gap: 2px; }
  .col-check { width: 38px; }
  .col-status { width: 116px; }
  .col-tier { width: 134px; }
  .col-grade { width: 78px; }
  .col-time { width: 156px; }
  .col-owner { width: 56px; }
  .col-action { width: 74px; }
  .company-meta, .email { font-size: 11.5px; }
  .company-meta span + span::before { margin-inline: 2px; }
  .company-meta span:first-child { letter-spacing: -.25px; }
  .materials { text-wrap: balance; }
  .time { gap: 6px; }
  .filter-bar { gap: 9px; }
  .filter-bar select { max-width: 15%; }
}
@container (max-width: 995px) {
  .list-tools { padding-bottom: 12px; }
  .scope-tabs { width: 100%; }
  .quick-lenses { margin-left: 0; }
  .heading-row { flex-wrap: wrap; }
}
@media (min-width: 1191px) and (max-height: 820px) {
  .customers-page { gap: 14px; }
  .filter-bar { padding-block: 14px; }
  .table-foot { padding-block: 12px; }
}
@media (max-width: 1190px) {
  .filter-bar { flex-wrap: wrap; }
  .filter-bar select { max-width: none; }
  .sticky-action-col { box-shadow: -1px 0 var(--crm-border); }
}
@media (max-width: 890px) {
  .src-head { grid-template-columns: minmax(0, 1fr); }
  .src-actions { order: 1; }
  .mh-right { order: 3; width: 100%; margin-left: 0; }
  .subview-segmented::before { display: none; }
  .scope-tabs { gap: 12px; }
  .list-tools { flex-wrap: wrap; }
  .density { margin-block: 4px; }
  .filter-bar { display: grid; grid-template-columns: 1fr 1fr; }
  .local-search { grid-column: 1 / -1; }
  .heading-row, .seg-filter-head, .src-actions, .batch-label-row { flex-wrap: wrap; }
  .subview-segmented { overflow: auto; gap: 16px; }
  .batch-kpi-row, .cond-row { grid-template-columns: repeat(2,minmax(0,1fr)); }
  .form-grid-2 { grid-template-columns: minmax(0,1fr); }
  .table-foot { gap: 10px; flex-wrap: wrap; }
}
@media (max-width: 580px) {
  .subview-segmented { gap: 10px; justify-content: space-between; }
  .subview-segmented button { gap: 4px; font-size: 13px; }
  .subview-segmented svg { display: none; }
  .subview-segmented button { padding-inline: 3px; }
  .list-tools { padding-inline: 10px; gap: 2px; }
  .scope-tabs { gap: 10px; max-width: 100%; overflow: auto; }
  .scope-tabs button { height: 38px; padding: 0; gap: 4px; font-size: 13px; }
  .scope-total { font-size: 11px; padding: 0 4px; }
  .toolbar-cta { width: 100%; margin-top: 6px; }
  .toolbar-cta button { flex: 1; padding: 0 6px; }
  .seg-left, .seg-right { padding: 12px; }
  .directory .sticky-action-col { position: static; box-shadow: none; }
  .src-title-line .crm-badge { white-space: normal; }
  .sr-btn-group { gap: 4px; }
  .sr-btn-group button { padding-inline: 4px; }
  .seg-result-card { padding: 12px; }
  .batch-box { padding: 10px; }
  .pb-legend { flex-wrap: wrap; }
  .preset-bar button { white-space: normal; height: auto; padding-block: 7px; }
}
</style>
