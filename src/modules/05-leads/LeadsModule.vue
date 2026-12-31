<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue'
import {
  AlertTriangle,
  ArrowRightLeft,
  Building2,
  CalendarPlus,
  FileSpreadsheet,
  Filter,
  FolderPlus,
  Layers,
  Plus,
  RotateCcw,
  Search,
  UserCheck,
  UserPlus,
  Users,
} from 'lucide-vue-next'
import type { SharedLeadSummary } from '../../shared/types'
import { maskSensitiveText, notifyToast, useCrmStore } from '../../shared/crmSharedStore'
import { CrmEmptyState, CrmPageHeader, CrmStatCard } from '../../shared/ui'
import { getDynamicDateOffset, useLeadsModuleStore } from './leadLocalStore'
import LeadDetailDrawer from './components/LeadDetailDrawer.vue'
import LeadConvertModal from './components/LeadConvertModal.vue'
import LeadSegmentWorkspace from './components/LeadSegmentWorkspace.vue'
import LeadExcelImportModal from './components/LeadExcelImportModal.vue'

const crm = useCrmStore()
const leadsStore = useLeadsModuleStore()

type SubView = 'directory' | 'segment_builder' | 'my_segments'
const activeSubView = ref<SubView>('directory')

type ScopeTab = 'mine' | 'all' | 'pool' | 'converted'
const scopeTab = ref<ScopeTab>('mine')
const showImportModal = ref(false)

const filters = reactive({
  keyword: '',
  source: 'all',
  country: 'all',
  industry: 'all',
  registerStatus: 'all',
  mailStatus: 'all',
  newsSubscribed: 'all',
})

function resetFilters() {
  filters.keyword = ''
  filters.source = 'all'
  filters.country = 'all'
  filters.industry = 'all'
  filters.registerStatus = 'all'
  filters.mailStatus = 'all'
  filters.newsSubscribed = 'all'
}

const isAuditor = computed(() => crm.currentUser.value.role === 'auditor')

// 统计指标（严格按人主档去重计数）
const stats = computed(() => {
  const all = crm.state.leads
  const myName = crm.currentUser.value.name
  return {
    mine: all.filter((l) => l.ownerName === myName && !l.convertedCompanyId).length,
    all: all.length,
    pool: all.filter((l) => l.ownerName === null && !l.convertedCompanyId).length,
    converted: all.filter((l) => Boolean(l.convertedCompanyId)).length,
  }
})

const countryOptions = computed(() => {
  const set = new Set(crm.state.leads.map((l) => l.country))
  return Array.from(set)
})

const industryOptions = computed(() => {
  const set = new Set(crm.state.leads.map((l) => leadsStore.getLeadProfile(l).industry).filter(Boolean))
  return Array.from(set)
})

const filteredLeads = computed(() => {
  const myName = crm.currentUser.value.name
  const q = filters.keyword.trim().toLowerCase()
  return crm.state.leads.filter((lead) => {
    const profile = leadsStore.getLeadProfile(lead)
    if (scopeTab.value === 'mine') {
      if (lead.ownerName !== myName || lead.convertedCompanyId) return false
    } else if (scopeTab.value === 'pool') {
      if (lead.ownerName !== null || lead.convertedCompanyId) return false
    } else if (scopeTab.value === 'converted') {
      if (!lead.convertedCompanyId) return false
    }

    if (filters.source !== 'all' && profile.attribution.firstSource !== filters.source) return false
    if (filters.country !== 'all' && lead.country !== filters.country) return false
    if (filters.industry !== 'all' && profile.industry !== filters.industry) return false
    if (filters.registerStatus !== 'all' && lead.registerStatus !== filters.registerStatus) return false
    if (filters.mailStatus !== 'all' && lead.mailStatus !== filters.mailStatus) return false
    if (filters.newsSubscribed !== 'all') {
      const want = filters.newsSubscribed === 'yes'
      if (profile.newsSubscribed !== want) return false
    }

    if (q) {
      const hit =
        lead.name.toLowerCase().includes(q) ||
        lead.leadCode.toLowerCase().includes(q) ||
        lead.companyName.toLowerCase().includes(q) ||
        lead.title.toLowerCase().includes(q) ||
        lead.interestedMaterial.toLowerCase().includes(q) ||
        profile.industry.toLowerCase().includes(q) ||
        profile.attribution.campaignOrSession.toLowerCase().includes(q) ||
        profile.tags.some((t) => t.toLowerCase().includes(q))
      if (!hit) return false
    }
    return true
  })
})

// 页头「我的客群」角标：仅统计当前可见且未归档的使用中客群（与「使用中客群」严格对齐）
const activeVisibleSegmentsCount = computed(() =>
  leadsStore.localState.segments.filter((s) => {
    if (s.isArchived) return false
    return (
      s.visibility === '授权团队' ||
      s.ownerName === crm.currentUser.value.name ||
      crm.currentUser.value.role === 'manager' ||
      crm.currentUser.value.role === 'admin'
    )
  }).length
)

// 多选与另存为固定客群（切换范围或筛选条件时自动清空选中，防止误操作隐藏行）
const selectedIds = ref<string[]>([])
watch(
  [scopeTab, () => ({ ...filters })],
  () => {
    selectedIds.value = []
  }
)

const allVisibleSelected = computed(
  () => filteredLeads.value.length > 0 && filteredLeads.value.every((l) => selectedIds.value.includes(l.id))
)

function toggleSelectAll() {
  if (allVisibleSelected.value) {
    selectedIds.value = []
  } else {
    selectedIds.value = filteredLeads.value.map((l) => l.id)
  }
}

function toggleSelect(id: string) {
  if (selectedIds.value.includes(id)) {
    selectedIds.value = selectedIds.value.filter((x) => x !== id)
  } else {
    selectedIds.value.push(id)
  }
}

const selectedLeads = computed(() =>
  crm.state.leads.filter((l) => selectedIds.value.includes(l.id))
)

function saveSelectedAsStaticSegment() {
  if (selectedLeads.value.length === 0) return
  leadsStore.saveLeadSegmentAndExecute({
    name: `手选固定线索客群 (${selectedLeads.value.length}人 · ${getDynamicDateOffset(0).slice(5)})`,
    segmentType: 'static',
    matchLogic: 'all',
    conditions: [],
    targetLeads: selectedLeads.value,
    visibility: '本人可见',
    executeAction: '仅保存',
  })
  selectedIds.value = []
  activeSubView.value = 'my_segments'
}

// 批量安排首联配置弹窗（可自定义日期/时间/标题，公海未分配自动跳过并提示）
const showBatchFirstContactModal = ref(false)
const batchFirstContactForm = reactive({
  dueDate: getDynamicDateOffset(1),
  dueTime: '14:00',
  taskTitle: '',
})
const batchFirstContactAudit = computed(() => {
  let assignedValid = 0
  let poolUnassigned = 0
  let blacklisted = 0
  selectedLeads.value.forEach((l) => {
    if (leadsStore.isCompanyBlacklisted(l.companyName)) blacklisted += 1
    else if (!l.ownerName) poolUnassigned += 1
    else assignedValid += 1
  })
  return { assignedValid, poolUnassigned, blacklisted }
})

function confirmBatchScheduleFirstContact() {
  if (selectedLeads.value.length === 0) return
  leadsStore.batchScheduleFirstContactDirect({
    leads: selectedLeads.value,
    dueDate: batchFirstContactForm.dueDate,
    dueTime: batchFirstContactForm.dueTime,
    taskTitle: batchFirstContactForm.taskTitle,
  })
  showBatchFirstContactModal.value = false
  batchFirstContactForm.taskTitle = ''
  selectedIds.value = []
}

// 批量认领（仅统计所选中可认领的公海线索）与批量分配弹窗
const selectedClaimablePoolCount = computed(
  () =>
    selectedLeads.value.filter(
      (l) => l.ownerName === null && !l.convertedCompanyId && !leadsStore.isCompanyBlacklisted(l.companyName)
    ).length
)

function handleBatchClaim() {
  if (selectedClaimablePoolCount.value === 0) return
  const count = leadsStore.batchClaimLeadsFromPool(selectedIds.value)
  if (count > 0) selectedIds.value = []
}

const showBatchAssignModal = ref(false)
const batchAssignForm = reactive({
  targetOwner: '肖楠',
  reason: '',
})
const selectedAssignableCount = computed(
  () =>
    selectedLeads.value.filter(
      (l) =>
        !l.convertedCompanyId &&
        !leadsStore.isCompanyBlacklisted(l.companyName) &&
        leadsStore.canAssignOrConvertLeadForUser(l, crm.currentUser.value)
    ).length
)

function openBatchAssignModal() {
  batchAssignForm.targetOwner =
    crm.staffList.find((m) => m.role !== 'auditor' && m.name !== crm.currentUser.value.name)?.name || '肖楠'
  batchAssignForm.reason = ''
  showBatchAssignModal.value = true
}

function confirmBatchAssign() {
  const count = leadsStore.batchAssignLeads(selectedIds.value, batchAssignForm.targetOwner, batchAssignForm.reason)
  showBatchAssignModal.value = false
  if (count > 0) selectedIds.value = []
}

// 抽屉与转化弹窗
const activeLeadForDrawer = ref<SharedLeadSummary | null>(null)
const activeLeadForConvert = ref<SharedLeadSummary | null>(null)

function handleConverted(companyId: string) {
  activeLeadForConvert.value = null
  activeLeadForDrawer.value = null
  crm.openCompanyDrawer(companyId)
}

// 新建个人线索弹窗（不预填硬编码国家/品类/展会，且每次打开同步最新登录人与当前时间）
const showCreateModal = ref(false)
const createForm = reactive({
  name: '',
  gender: '未知' as '男' | '女' | '未知',
  companyName: '',
  industry: '',
  title: '',
  country: '',
  city: '',
  interestedMaterial: '',
  source: '展会' as '官网' | '展会' | '公开名录' | '历史合规表格' | '社媒',
  campaignOrSession: '',
  inviterName: crm.currentUser.value.name,
  inviterDept: crm.currentUser.value.department,
  invitedAt: new Date().toISOString().slice(0, 16).replace('T', ' '),
  email: '',
  phone: '',
  whatsapp: '',
  linkedin: '',
  newsSubscribed: false,
  assignToMe: true,
  tagsText: '',
})

function openCreateModal() {
  const now = new Date()
  const pad = (n: number) => String(n).padStart(2, '0')
  createForm.inviterName = crm.currentUser.value.name
  createForm.inviterDept = crm.currentUser.value.department
  createForm.invitedAt = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())} ${pad(now.getHours())}:${pad(now.getMinutes())}`
  showCreateModal.value = true
}

const duplicateEmailHint = computed(() => {
  const email = createForm.email.trim().toLowerCase()
  if (!email) return null
  return crm.state.leads.find(
    (l) => leadsStore.getLeadProfile(l).email.trim().toLowerCase() === email
  )
})

const blacklistedCompanyHint = computed(() => {
  const company = createForm.companyName.trim()
  if (!company) return false
  return leadsStore.isCompanyBlacklisted(company)
})

function submitCreateLead() {
  if (!createForm.name.trim() || !createForm.companyName.trim()) {
    notifyToast('请填写联系人姓名与所属公司名称', 'warning')
    return
  }
  if (blacklistedCompanyHint.value) {
    notifyToast(`黑名单拦截：「${createForm.companyName.trim()}」已被整企禁联，禁止新建线索！`, 'warning')
    return
  }
  if (duplicateEmailHint.value) {
    notifyToast(
      `邮箱查重拦截：${createForm.email.trim()} 已存在于线索「${duplicateEmailHint.value.name}」(${duplicateEmailHint.value.leadCode})`,
      'warning'
    )
    return
  }
  const tags = createForm.tagsText
    .split(/[,，]/)
    .map((s) => s.trim())
    .filter(Boolean)
  const created = leadsStore.createNewLead({
    name: createForm.name,
    gender: createForm.gender,
    companyName: createForm.companyName,
    industry: createForm.industry || '再生金属回收',
    title: createForm.title || '采购负责人',
    country: createForm.country || '未填写',
    city: createForm.city,
    interestedMaterial: createForm.interestedMaterial || '待核实',
    source: createForm.source,
    campaignOrSession: createForm.campaignOrSession,
    inviterName: createForm.inviterName,
    inviterDept: createForm.inviterDept,
    invitedAt: createForm.invitedAt,
    email: createForm.email,
    phone: createForm.phone,
    whatsapp: createForm.whatsapp,
    linkedin: createForm.linkedin,
    newsSubscribed: createForm.newsSubscribed,
    assignToMe: createForm.assignToMe,
    tags,
  })
  if (!created) return
  showCreateModal.value = false
  createForm.name = ''
  createForm.gender = '未知'
  createForm.companyName = ''
  createForm.industry = ''
  createForm.title = ''
  createForm.country = ''
  createForm.city = ''
  createForm.interestedMaterial = ''
  createForm.campaignOrSession = ''
  createForm.email = ''
  createForm.phone = ''
  createForm.whatsapp = ''
  createForm.linkedin = ''
  createForm.tagsText = ''
  createForm.newsSubscribed = false
  activeLeadForDrawer.value = created
}
</script>

<template>
  <div class="lm-page">
    <!-- 顶部标准页头 -->
    <CrmPageHeader
      code="05"
      title="线索库"
      subtitle="按自然人独立建档去重（单位：人，绝不与公司客户家数相加）；认领/分配后保留在库进入「我的线索」，支持按人建群邀约与一键转为公司客户。"
    >
      <template #badges>
        <span class="crm-badge crm-badge-brand">负责人：肖楠</span>
        <span class="crm-badge crm-badge-teal">当前视角：{{ crm.currentUser.value.name }}</span>
      </template>
      <template #actions>
        <div class="lm-subview-tabs">
          <button :class="{ active: activeSubView === 'directory' }" @click="activeSubView = 'directory'">
            <Users :size="14" />
            线索台账
          </button>
          <button :class="{ active: activeSubView === 'segment_builder' }" @click="activeSubView = 'segment_builder'">
            <Filter :size="14" />
            线索客群构建
          </button>
          <button :class="{ active: activeSubView === 'my_segments' }" @click="activeSubView = 'my_segments'">
            <Layers :size="14" />
            我的客群 ({{ activeVisibleSegmentsCount }})
          </button>
        </div>
        <button
          v-if="!isAuditor"
          class="crm-btn crm-btn-outline"
          @click="showImportModal = true"
        >
          <FileSpreadsheet :size="15" />
          Excel 批量导入
        </button>
        <button
          v-if="!isAuditor"
          class="crm-btn crm-btn-primary"
          @click="openCreateModal"
        >
          <Plus :size="15" />
          新建个人线索
        </button>
      </template>
    </CrmPageHeader>

    <!-- 客群子视图 -->
    <LeadSegmentWorkspace
      v-if="activeSubView !== 'directory'"
      :mode="activeSubView === 'segment_builder' ? 'builder' : 'my_segments'"
      @switch-mode="(m) => (activeSubView = m === 'builder' ? 'segment_builder' : 'my_segments')"
      @open-lead="(l) => (activeLeadForDrawer = l)"
    />

    <!-- 主台账视图 -->
    <template v-else>
      <!-- 核心统计卡（双计数原则：按人去重，同时作为统一范围切换入口） -->
      <section class="lm-stats-grid">
        <CrmStatCard
          label="我的线索（已认领未转化）"
          :value="stats.mine"
          unit="人"
          hint="认领或分配后在库持续跟进"
          tone="brand"
          clickable
          :active="scopeTab === 'mine'"
          @click="scopeTab = 'mine'"
        />
        <CrmStatCard
          label="所有线索（按人主档去重）"
          :value="stats.all"
          unit="人"
          hint="含已转化溯源，同司可保留多人"
          clickable
          :active="scopeTab === 'all'"
          @click="scopeTab = 'all'"
        />
        <CrmStatCard
          label="线索公海（待认领）"
          :value="stats.pool"
          unit="人"
          hint="普通销售认领前联系方式脱敏"
          tone="teal"
          clickable
          :active="scopeTab === 'pool'"
          @click="scopeTab = 'pool'"
        />
        <CrmStatCard
          label="已转为公司客户（溯源）"
          :value="stats.converted"
          unit="人"
          hint="点击筛选已转化线索，保留原编号与历史"
          clickable
          :active="scopeTab === 'converted'"
          @click="scopeTab = 'converted'"
        />
      </section>

      <!-- 批量操作条（勾选后出现）+ 筛选工具条 -->
      <section class="crm-card lm-toolbar-card">
        <div v-if="selectedIds.length > 0" class="lm-scope-row">
          <div class="lm-batch-bar">
            <span>已选 <strong>{{ selectedIds.length }}</strong> 人</span>
            <button
              v-if="!isAuditor && selectedClaimablePoolCount > 0"
              class="crm-btn crm-btn-teal crm-btn-sm"
              @click="handleBatchClaim"
            >
              <UserPlus :size="13" />
              批量认领公海 ({{ selectedClaimablePoolCount }})
            </button>
            <button
              v-if="!isAuditor && selectedAssignableCount > 0"
              class="crm-btn crm-btn-outline crm-btn-sm"
              @click="openBatchAssignModal"
            >
              <UserCheck :size="13" />
              批量分配 / 转交 ({{ selectedAssignableCount }})
            </button>
            <button class="crm-btn crm-btn-soft crm-btn-sm" @click="saveSelectedAsStaticSegment">
              <FolderPlus :size="13" />
              另存为固定客群
            </button>
            <button
              v-if="!isAuditor"
              class="crm-btn crm-btn-primary crm-btn-sm"
              @click="showBatchFirstContactModal = true"
            >
              <CalendarPlus :size="13" />
              批量安排首联
            </button>
          </div>
        </div>

        <div class="lm-filter-row">
          <div class="lm-search-wrap">
            <Search :size="14" class="lm-search-icon" />
            <input
              v-model="filters.keyword"
              class="crm-input lm-search-input"
              placeholder="搜索姓名、编号、职位、公司、行业、展会场次或标签..."
            />
          </div>
          <select v-model="filters.source" class="crm-select">
            <option value="all">全部首次来源</option>
            <option value="展会">展会</option>
            <option value="官网">官网</option>
            <option value="公开名录">公开名录</option>
            <option value="历史合规表格">历史合规表格</option>
            <option value="社媒">社媒</option>
          </select>
          <select v-model="filters.country" class="crm-select">
            <option value="all">全部国家/地区</option>
            <option v-for="c in countryOptions" :key="c" :value="c">{{ c }}</option>
          </select>
          <select v-model="filters.industry" class="crm-select">
            <option value="all">全部行业</option>
            <option v-for="ind in industryOptions" :key="ind" :value="ind">{{ ind }}</option>
          </select>
          <select v-model="filters.registerStatus" class="crm-select">
            <option value="all">全部注册状态</option>
            <option value="未注册">未注册</option>
            <option value="已注册">已注册</option>
          </select>
          <select v-model="filters.newsSubscribed" class="crm-select">
            <option value="all">全部新闻订阅</option>
            <option value="yes">已订阅新闻</option>
            <option value="no">未订阅新闻</option>
          </select>
          <select v-model="filters.mailStatus" class="crm-select">
            <option value="all">全部邮箱状态</option>
            <option value="可发送">可发送</option>
            <option value="已退订">已退订</option>
            <option value="退信">退信</option>
          </select>
          <button class="crm-btn crm-btn-outline crm-btn-sm" @click="resetFilters">
            <RotateCcw :size="13" />
            重置
          </button>
        </div>
      </section>

      <!-- 线索列表 -->
      <section class="crm-card">
        <CrmEmptyState
          v-if="filteredLeads.length === 0"
          title="当前视图暂无符合条件的线索"
          description="可切换「所有线索」或「线索公海」认领新线索，或点击右上角新建个人线索。"
        >
          <template #actions>
            <button class="crm-btn crm-btn-outline" @click="scopeTab = 'pool'">查看线索公海</button>
            <button class="crm-btn crm-btn-primary" @click="resetFilters">重置筛选条件</button>
          </template>
        </CrmEmptyState>

        <div v-else class="crm-table-wrap">
          <table class="crm-table">
            <thead>
              <tr>
                <th style="width: 36px;">
                  <input type="checkbox" :checked="allVisibleSelected" @change="toggleSelectAll" />
                </th>
                <th>个人档案（姓名 / 性别 / 编号 / 完整度）</th>
                <th>所属公司 / 行业 & 国家</th>
                <th>多渠道采集归因</th>
                <th>关注品类 & 注册状态</th>
                <th>联系方式（脱敏校验）</th>
                <th>归属 / 负责人</th>
                <th style="text-align: right;">操作</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="lead in filteredLeads" :key="lead.id">
                <td>
                  <input
                    type="checkbox"
                    :checked="selectedIds.includes(lead.id)"
                    @change="toggleSelect(lead.id)"
                  />
                </td>
                <td>
                  <div class="lm-person-cell" @click="activeLeadForDrawer = lead">
                    <div class="lm-person-title">
                      <strong>{{ lead.name }}</strong>
                      <span v-if="leadsStore.getLeadProfile(lead).gender !== '未知'" class="lm-code">
                        {{ leadsStore.getLeadProfile(lead).gender }}
                      </span>
                      <span class="lm-code">{{ lead.leadCode }}</span>
                    </div>
                    <div class="lm-person-sub">{{ lead.title }} · 资料完整度 {{ leadsStore.getLeadProfile(lead).profileCompleteness }}%</div>
                    <div class="lm-tags-mini">
                      <span
                        v-for="tag in leadsStore.getLeadProfile(lead).tags.slice(0, 3)"
                        :key="tag"
                        class="lm-mini-tag"
                      >
                        {{ tag }}
                      </span>
                    </div>
                  </div>
                </td>
                <td>
                  <div class="lm-comp-cell">
                    <strong>{{ lead.companyName }}</strong>
                    <span class="lm-sub-txt">{{ leadsStore.getLeadProfile(lead).industry }} · {{ lead.country }}（{{ leadsStore.getLeadProfile(lead).city }}）</span>
                    <button
                      v-if="lead.convertedCompanyId"
                      class="lm-link-btn"
                      @click="crm.openCompanyDrawer(lead.convertedCompanyId)"
                    >
                      <Building2 :size="12" />
                      打开公司 360 档案
                    </button>
                  </div>
                </td>
                <td>
                  <div class="lm-attr-cell">
                    <span class="crm-badge crm-badge-neutral">{{ leadsStore.getLeadProfile(lead).attribution.firstSource }}</span>
                    <span class="lm-sub-txt">{{ leadsStore.getLeadProfile(lead).attribution.campaignOrSession }}</span>
                    <span class="lm-sub-txt">邀请人：{{ leadsStore.getLeadProfile(lead).attribution.inviterName }}（{{ leadsStore.getLeadProfile(lead).attribution.inviterDept }}）</span>
                  </div>
                </td>
                <td>
                  <div class="lm-mat-cell">
                    <strong>{{ lead.interestedMaterial }}</strong>
                    <div class="lm-badge-row">
                      <span
                        class="crm-badge"
                        :class="lead.registerStatus === '已注册' ? 'crm-badge-teal' : 'crm-badge-warning'"
                      >
                        {{ lead.registerStatus }}
                      </span>
                      <span
                        v-if="leadsStore.getLeadProfile(lead).newsSubscribed"
                        class="crm-badge crm-badge-neutral"
                      >
                        已订阅新闻
                      </span>
                      <span
                        v-if="leadsStore.getLeadProfile(lead).platform.syncStatus === 'anomaly'"
                        class="crm-badge crm-badge-info"
                      >
                        同步异常保护
                      </span>
                    </div>
                  </div>
                </td>
                <td>
                  <div class="lm-contact-cell">
                    <span>
                      {{ maskSensitiveText(leadsStore.getLeadProfile(lead).email, leadsStore.shouldMaskLeadForUser(lead, crm.currentUser.value)) }}
                    </span>
                    <span class="lm-sub-txt">
                      {{ maskSensitiveText(leadsStore.getLeadProfile(lead).phone, leadsStore.shouldMaskLeadForUser(lead, crm.currentUser.value)) }}
                    </span>
                    <span
                      class="crm-badge"
                      :class="lead.mailStatus === '可发送' ? 'crm-badge-teal' : 'crm-badge-danger'"
                    >
                      {{ lead.mailStatus }}
                    </span>
                  </div>
                </td>
                <td>
                  <span v-if="lead.convertedCompanyId" class="crm-badge crm-badge-info">已转客户 ({{ lead.ownerName }})</span>
                  <span v-else-if="lead.ownerName === crm.currentUser.value.name" class="crm-badge crm-badge-brand">
                    <UserCheck :size="12" />
                    我 ({{ lead.ownerName }})
                  </span>
                  <span v-else-if="lead.ownerName === null" class="crm-badge crm-badge-warning">线索公海</span>
                  <span v-else class="crm-badge crm-badge-neutral">{{ lead.ownerName }}</span>
                </td>
                <td style="text-align: right;">
                  <div class="lm-row-actions">
                    <button class="crm-btn crm-btn-outline crm-btn-sm" @click="activeLeadForDrawer = lead">
                      详情
                    </button>
                    <button
                      v-if="lead.ownerName === null && !isAuditor && !lead.convertedCompanyId"
                      class="crm-btn crm-btn-primary crm-btn-sm"
                      @click="leadsStore.claimLeadFromPool(lead.id)"
                    >
                      <UserPlus :size="13" />
                      认领
                    </button>
                    <button
                      v-else-if="!lead.convertedCompanyId && leadsStore.canAssignOrConvertLeadForUser(lead, crm.currentUser.value)"
                      class="crm-btn crm-btn-teal crm-btn-sm"
                      @click="activeLeadForConvert = lead"
                    >
                      <ArrowRightLeft :size="13" />
                      转客户
                    </button>
                  </div>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>
    </template>

    <!-- 新建个人线索弹窗 -->
    <div v-if="showCreateModal" class="lm-modal-backdrop" @click.self="showCreateModal = false">
      <div class="lm-modal crm-card">
        <header class="lm-modal-head">
          <div>
            <h3>新建个人线索（多渠道采集与归因）</h3>
            <p>按自然人独立建档，完整记录个人信息、行业、首次来源、展会场次与邀请归因</p>
          </div>
          <button class="crm-btn crm-btn-outline crm-btn-sm" @click="showCreateModal = false">关闭</button>
        </header>
        <div class="lm-modal-body">
          <div class="lm-form-grid">
            <div>
              <label class="lm-label">联系人姓名 *</label>
              <input v-model="createForm.name" class="crm-input lm-full" placeholder="如：David Wilson" />
            </div>
            <div>
              <label class="lm-label">性别</label>
              <select v-model="createForm.gender" class="crm-select lm-full">
                <option value="未知">未知</option>
                <option value="男">男</option>
                <option value="女">女</option>
              </select>
            </div>
            <div>
              <label class="lm-label">所属公司名称 *</label>
              <input v-model="createForm.companyName" class="crm-input lm-full" placeholder="如：Apex Scrap Metals" />
              <span v-if="blacklistedCompanyHint" class="lm-dup-warn">
                黑名单拦截：该公司处于整企禁联黑名单状态，禁止新建线索
              </span>
            </div>
            <div>
              <label class="lm-label">所属行业</label>
              <input v-model="createForm.industry" class="crm-input lm-full" placeholder="如：再生金属回收 / 废金属贸易" />
            </div>
            <div>
              <label class="lm-label">职位</label>
              <input v-model="createForm.title" class="crm-input lm-full" placeholder="如：Procurement Manager" />
            </div>
            <div>
              <label class="lm-label">国家 / 地区</label>
              <input v-model="createForm.country" class="crm-input lm-full" placeholder="如：美国 / 墨西哥 / 德国" />
            </div>
            <div>
              <label class="lm-label">城市</label>
              <input v-model="createForm.city" class="crm-input lm-full" placeholder="如：Houston, TX" />
            </div>
            <div>
              <label class="lm-label">关注品类</label>
              <input v-model="createForm.interestedMaterial" class="crm-input lm-full" placeholder="如：废铜 / HDPE" />
            </div>
            <div>
              <label class="lm-label">工作邮箱</label>
              <input v-model="createForm.email" class="crm-input lm-full" placeholder="name@company.com" />
              <span v-if="duplicateEmailHint" class="lm-dup-warn">
                邮箱查重提示：已存在相同邮箱线索「{{ duplicateEmailHint.name }}」({{ duplicateEmailHint.leadCode }})
              </span>
            </div>
            <div>
              <label class="lm-label">联系电话</label>
              <input v-model="createForm.phone" class="crm-input lm-full" placeholder="+1-..." />
            </div>
            <div>
              <label class="lm-label">WhatsApp</label>
              <input v-model="createForm.whatsapp" class="crm-input lm-full" placeholder="+1-..." />
            </div>
            <div>
              <label class="lm-label">LinkedIn / 社媒账号</label>
              <input v-model="createForm.linkedin" class="crm-input lm-full" placeholder="linkedin.com/in/..." />
            </div>
            <div>
              <label class="lm-label">首次来源</label>
              <select v-model="createForm.source" class="crm-select lm-full">
                <option value="展会">展会</option>
                <option value="官网">官网</option>
                <option value="公开名录">公开名录</option>
                <option value="历史合规表格">历史合规表格</option>
                <option value="社媒">社媒</option>
              </select>
            </div>
            <div>
              <label class="lm-label">具体场次 / 渠道明细</label>
              <input v-model="createForm.campaignOrSession" class="crm-input lm-full" placeholder="如：2026 ISRI 金属回收展 / 官网自然注册" />
            </div>
            <div>
              <label class="lm-label">邀请人</label>
              <input v-model="createForm.inviterName" class="crm-input lm-full" />
            </div>
            <div>
              <label class="lm-label">邀请人部门</label>
              <input v-model="createForm.inviterDept" class="crm-input lm-full" placeholder="如：国际业务一部" />
            </div>
            <div>
              <label class="lm-label">邀请 / 采集时间</label>
              <input v-model="createForm.invitedAt" class="crm-input lm-full" placeholder="YYYY-MM-DD HH:mm" />
            </div>
            <div>
              <label class="lm-label">自定义标签（逗号分隔）</label>
              <input v-model="createForm.tagsText" class="crm-input lm-full" placeholder="如：美国废铜, 重点跟进" />
            </div>
          </div>
          <label class="lm-check">
            <input v-model="createForm.newsSubscribed" type="checkbox" />
            <span>已订阅 SUNSHINE 每日废料价格与政策新闻</span>
          </label>
          <label class="lm-check">
            <input v-model="createForm.assignToMe" type="checkbox" />
            <span>直接归入「我的线索」并自动生成首联日程（取消勾选则放入「线索公海」）</span>
          </label>
        </div>
        <footer class="lm-modal-foot">
          <button class="crm-btn crm-btn-outline" @click="showCreateModal = false">取消</button>
          <button
            class="crm-btn crm-btn-primary"
            :disabled="Boolean(duplicateEmailHint) || blacklistedCompanyHint"
            @click="submitCreateLead"
          >
            保存并建档
          </button>
        </footer>
      </div>
    </div>

    <!-- 360 线索详情抽屉 -->
    <LeadDetailDrawer
      v-if="activeLeadForDrawer"
      :lead="activeLeadForDrawer"
      @close="activeLeadForDrawer = null"
      @open-convert="(l) => (activeLeadForConvert = l)"
    />

    <!-- 转为公司客户弹窗 -->
    <LeadConvertModal
      v-if="activeLeadForConvert"
      :lead="activeLeadForConvert"
      @close="activeLeadForConvert = null"
      @converted="handleConverted"
    />

    <!-- Excel 批量导入线索弹窗 -->
    <LeadExcelImportModal
      v-if="showImportModal"
      @close="showImportModal = false"
      @imported="showImportModal = false"
    />

    <!-- 列表勾选：批量安排首联配置弹窗（PDF P17） -->
    <div v-if="showBatchFirstContactModal" class="lm-modal-backdrop" @click.self="showBatchFirstContactModal = false">
      <div class="lm-modal crm-card" style="max-width: 540px;">
        <header class="lm-modal-head">
          <div>
            <h3>配置批量首联日程（已选 {{ selectedLeads.length }} 人）</h3>
            <p>按原负责人派发至「01 My工作台 → 我的日程」，同一对象同一事项自动沿用防重</p>
          </div>
          <button class="crm-btn crm-btn-outline crm-btn-sm" @click="showBatchFirstContactModal = false">关闭</button>
        </header>
        <div class="lm-modal-body">
          <div class="lm-form-grid">
            <div>
              <label class="lm-label">计划首联日期 *</label>
              <input v-model="batchFirstContactForm.dueDate" type="date" class="crm-input lm-full" />
            </div>
            <div>
              <label class="lm-label">计划时间 *</label>
              <input v-model="batchFirstContactForm.dueTime" type="time" class="crm-input lm-full" />
            </div>
            <div class="lm-col-2">
              <label class="lm-label">任务标题前缀（可选）</label>
              <input
                v-model="batchFirstContactForm.taskTitle"
                class="crm-input lm-full"
                placeholder="如：核实月度采购需求与报价"
              />
            </div>
          </div>
          <div style="padding: 10px 12px; background: var(--crm-bg-subtle); border: 1px solid var(--crm-border); border-radius: 8px; font-size: 12.5px;">
            <div>
              可派发给原负责人：<strong>{{ batchFirstContactAudit.assignedValid }} 人</strong>
              <template v-if="batchFirstContactAudit.poolUnassigned > 0">
                · 公海未分配跳过：<strong>{{ batchFirstContactAudit.poolUnassigned }} 人</strong>
              </template>
              <template v-if="batchFirstContactAudit.blacklisted > 0">
                · 黑名单拦截：<strong>{{ batchFirstContactAudit.blacklisted }} 人</strong>
              </template>
            </div>
            <div
              v-if="batchFirstContactAudit.poolUnassigned > 0"
              style="margin-top: 6px; display: flex; align-items: center; gap: 6px; color: var(--crm-warning);"
            >
              <AlertTriangle :size="13" />
              <span>公海未分配线索不可直接派发首联任务（请先认领或交主管指派）。</span>
            </div>
          </div>
        </div>
        <footer class="lm-modal-foot">
          <button class="crm-btn crm-btn-outline" @click="showBatchFirstContactModal = false">取消</button>
          <button
            class="crm-btn crm-btn-primary"
            :disabled="batchFirstContactAudit.assignedValid === 0"
            @click="confirmBatchScheduleFirstContact"
          >
            <CalendarPlus :size="14" />
            确认派发 {{ batchFirstContactAudit.assignedValid }} 项首联任务
          </button>
        </footer>
      </div>
    </div>

    <!-- 列表勾选：批量分配 / 转交弹窗 -->
    <div v-if="showBatchAssignModal" class="lm-modal-backdrop" @click.self="showBatchAssignModal = false">
      <div class="lm-modal crm-card" style="max-width: 480px;">
        <header class="lm-modal-head">
          <div>
            <h3>批量分配 / 转交线索（可操作 {{ selectedAssignableCount }} 人）</h3>
            <p>分配后记录仍保留在线索库，未结承诺待办自动同步移交至新负责人</p>
          </div>
          <button class="crm-btn crm-btn-outline crm-btn-sm" @click="showBatchAssignModal = false">关闭</button>
        </header>
        <div class="lm-modal-body">
          <div class="lm-form-grid">
            <div class="lm-col-2">
              <label class="lm-label">指定新负责人 *</label>
              <select v-model="batchAssignForm.targetOwner" class="crm-select lm-full">
                <option
                  v-for="s in crm.staffList.filter((m) => m.role !== 'auditor')"
                  :key="s.id"
                  :value="s.name"
                >
                  {{ s.name }}（{{ s.roleLabel }} · {{ s.department }}）
                </option>
              </select>
            </div>
            <div class="lm-col-2">
              <label class="lm-label">分配 / 转交原因</label>
              <input
                v-model="batchAssignForm.reason"
                class="crm-input lm-full"
                placeholder="如：按北美市场区域分工统一指派"
              />
            </div>
          </div>
        </div>
        <footer class="lm-modal-foot">
          <button class="crm-btn crm-btn-outline" @click="showBatchAssignModal = false">取消</button>
          <button
            class="crm-btn crm-btn-primary"
            :disabled="selectedAssignableCount === 0"
            @click="confirmBatchAssign"
          >
            <UserCheck :size="14" />
            确认分配 {{ selectedAssignableCount }} 人给 {{ batchAssignForm.targetOwner }}
          </button>
        </footer>
      </div>
    </div>
  </div>
</template>

<style scoped>
.lm-page {
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.lm-subview-tabs {
  display: inline-flex;
  background: var(--crm-bg-subtle);
  border: 1px solid var(--crm-border);
  border-radius: var(--crm-radius-md);
  padding: 3px;
  gap: 3px;
}

.lm-subview-tabs button {
  border: none;
  background: transparent;
  padding: 6px 12px;
  border-radius: var(--crm-radius-sm);
  font-size: 13px;
  font-weight: 500;
  color: var(--crm-text-secondary);
  display: inline-flex;
  align-items: center;
  gap: 6px;
}

.lm-subview-tabs button.active {
  background: #fff;
  color: var(--crm-brand-active);
  font-weight: 600;
  box-shadow: var(--crm-shadow-xs);
}

.lm-stats-grid {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: 12px;
}

@media (max-width: 1024px) {
  .lm-stats-grid {
    grid-template-columns: repeat(2, 1fr);
  }
}

.lm-toolbar-card {
  padding: 14px 18px;
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.lm-scope-row {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 12px;
  flex-wrap: wrap;
}

.lm-scope-tabs {
  display: flex;
  gap: 8px;
  flex-wrap: wrap;
}

.lm-scope-tabs button {
  border: 1px solid var(--crm-border);
  background: #fff;
  padding: 6px 14px;
  border-radius: 999px;
  font-size: 13px;
  font-weight: 500;
  color: var(--crm-text-secondary);
  display: inline-flex;
  align-items: center;
  gap: 6px;
}

.lm-scope-tabs button span {
  font-size: 11.5px;
  padding: 1px 6px;
  border-radius: 999px;
  background: var(--crm-bg-hover);
}

.lm-scope-tabs button.active {
  border-color: var(--crm-brand-border);
  background: var(--crm-brand-soft);
  color: var(--crm-brand-active);
  font-weight: 600;
}

.lm-batch-bar {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 13px;
  color: var(--crm-text-secondary);
}

.lm-filter-row {
  display: flex;
  gap: 8px;
  flex-wrap: wrap;
  align-items: center;
}

.lm-search-wrap {
  position: relative;
  flex: 1;
  min-width: 220px;
}

.lm-search-icon {
  position: absolute;
  left: 10px;
  top: 50%;
  transform: translateY(-50%);
  color: var(--crm-text-muted);
}

.lm-search-input {
  width: 100%;
  padding-left: 32px;
}

.lm-person-cell {
  cursor: pointer;
  display: flex;
  flex-direction: column;
  gap: 3px;
}

.lm-person-title {
  display: flex;
  align-items: center;
  gap: 6px;
}

.lm-person-title strong {
  color: var(--crm-brand-active);
  font-size: 13.5px;
}

.lm-code {
  font-family: var(--crm-font-mono);
  font-size: 11.5px;
  color: var(--crm-text-muted);
}

.lm-person-sub, .lm-sub-txt {
  font-size: 12px;
  color: var(--crm-text-muted);
}

.lm-tags-mini {
  display: flex;
  gap: 4px;
  flex-wrap: wrap;
  margin-top: 2px;
}

.lm-mini-tag {
  font-size: 11px;
  padding: 1px 6px;
  border-radius: 4px;
  background: var(--crm-bg-subtle);
  border: 1px solid var(--crm-border);
  color: var(--crm-text-secondary);
}

.lm-comp-cell, .lm-attr-cell, .lm-mat-cell, .lm-contact-cell {
  display: flex;
  flex-direction: column;
  gap: 3px;
}

.lm-badge-row {
  display: flex;
  gap: 4px;
  flex-wrap: wrap;
}

.lm-link-btn {
  border: none;
  background: transparent;
  padding: 0;
  color: var(--crm-brand);
  font-size: 12px;
  font-weight: 500;
  display: inline-flex;
  align-items: center;
  gap: 4px;
  width: fit-content;
}

.lm-link-btn:hover {
  text-decoration: underline;
}

.lm-row-actions {
  display: inline-flex;
  gap: 6px;
  justify-content: flex-end;
}

.lm-modal-backdrop {
  position: fixed;
  inset: 0;
  z-index: 95;
  background: rgba(15, 23, 42, 0.45);
  display: grid;
  place-items: center;
  padding: 20px;
}

.lm-modal {
  width: min(640px, 100%);
  max-height: 90vh;
  display: flex;
  flex-direction: column;
  overflow: hidden;
}

.lm-modal-head {
  padding: 16px 20px;
  border-bottom: 1px solid var(--crm-border);
  display: flex;
  justify-content: space-between;
  align-items: center;
}

.lm-modal-head h3 {
  font-size: 15.5px;
  font-weight: 650;
}

.lm-modal-head p {
  font-size: 12.5px;
  color: var(--crm-text-muted);
  margin-top: 3px;
}

.lm-modal-body {
  padding: 16px 20px;
  overflow-y: auto;
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.lm-form-grid {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 10px;
}

.lm-col-2 {
  grid-column: span 2;
}

.lm-label {
  display: block;
  font-size: 12px;
  color: var(--crm-text-secondary);
  margin-bottom: 4px;
}

.lm-full {
  width: 100%;
}

.lm-dup-warn {
  display: block;
  margin-top: 4px;
  font-size: 11.5px;
  color: var(--crm-danger);
}

.lm-check {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 13px;
  color: var(--crm-text);
}

.lm-modal-foot {
  padding: 14px 20px;
  border-top: 1px solid var(--crm-border);
  display: flex;
  justify-content: flex-end;
  gap: 10px;
  background: var(--crm-bg-subtle);
}
</style>
