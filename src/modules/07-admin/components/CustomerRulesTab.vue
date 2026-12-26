<script setup lang="ts">
import { computed, reactive, ref } from 'vue'
import {
  Ban,
  Clock,
  Edit3,
  ExternalLink,
  ListChecks,
  Mail,
  Plus,
  Save,
  Search,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  Unlock,
  UserCheck,
  X,
} from 'lucide-vue-next'
import type { CompanyAccount } from '../../../shared/types'
import { formatNowTimestamp, notifyToast, useCrmStore } from '../../../shared/crmSharedStore'
import type { CustomRecycleRule, ManualBlacklistRecord, ManualPoolReasonItem } from '../adminTypes'
import { canAccountPerform, useAdminState, VERIFY_CODE_TTL_MS } from '../useAdminState'
import { useModalEsc } from '../useModalEsc'

const props = defineProps<{
  mode?: 'recycle_rules' | 'blacklist_center'
}>()

const store = useCrmStore()
const { adminState, appendAuditLog, isCurrentUserAdmin, requireAdminAction } = useAdminState()

const internalZone = ref<'recycle_rules' | 'blacklist_center'>('recycle_rules')
const subZone = computed({
  get: () => props.mode || internalZone.value,
  set: (v) => {
    internalZone.value = v
  },
})

const canCreateRecycle = computed(() => {
  const uid = store.currentUser.value.id
  return isCurrentUserAdmin() || canAccountPerform(uid, '07-6-1', 'canCreate')
})

const canEditRecycle = computed(() => {
  const uid = store.currentUser.value.id
  return isCurrentUserAdmin() || canAccountPerform(uid, '07-6-1', 'canEdit')
})

const canDeleteRecycle = computed(() => {
  const uid = store.currentUser.value.id
  return isCurrentUserAdmin() || canAccountPerform(uid, '07-6-1', 'canDelete')
})

function requireRecyclePermission(
  actionLabel: string,
  required: 'create' | 'edit' | 'delete' = 'edit'
): boolean {
  const allowed =
    required === 'create'
      ? canCreateRecycle.value
      : required === 'delete'
        ? canDeleteRecycle.value
        : canEditRecycle.value
  if (allowed) return true
  notifyToast(`当前账号（${store.currentUser.value.name}）没有「${actionLabel}」权限，请联系管理员授权！`, 'warning')
  return false
}

const draft = reactive({
  ...adminState.recycleRules,
  exemptSyncAnomalyRecords: true,
  poolClaimLimit: { ...adminState.recycleRules.poolClaimLimit },
})
const form = ref<HTMLFormElement | null>(null)

// ==================== 免回收账号白名单（列表 + 添加按钮弹窗） ====================
const whitelistAccounts = computed(() => {
  const ids = new Set(adminState.recycleRules.whitelistAccountIds || [])
  return adminState.accounts.filter((a) => ids.has(a.id))
})

const availableForWhitelist = computed(() => {
  const ids = new Set(adminState.recycleRules.whitelistAccountIds || [])
  return adminState.accounts.filter((a) => !ids.has(a.id))
})

const showAddWhitelistModal = ref(false)
const pendingWhitelistIds = ref<string[]>([])

function openAddWhitelistModal() {
  if (!requireRecyclePermission('添加免回收白名单账号')) return
  pendingWhitelistIds.value = []
  showAddWhitelistModal.value = true
}

function togglePendingWhitelist(id: string) {
  const idx = pendingWhitelistIds.value.indexOf(id)
  if (idx >= 0) pendingWhitelistIds.value.splice(idx, 1)
  else pendingWhitelistIds.value.push(id)
}

function confirmAddWhitelist() {
  if (!requireRecyclePermission('添加免回收白名单账号')) return
  if (!pendingWhitelistIds.value.length) {
    notifyToast('请至少选择一个要加入白名单的成员账号', 'warning')
    return
  }
  const set = new Set(adminState.recycleRules.whitelistAccountIds || [])
  pendingWhitelistIds.value.forEach((id) => set.add(id))
  adminState.recycleRules.whitelistAccountIds = Array.from(set)
  const names = adminState.accounts
    .filter((a) => pendingWhitelistIds.value.includes(a.id))
    .map((a) => a.name)
    .join('、')
  appendAuditLog({
    actionCategory: '客户回收规则',
    actionType: '系统与AI配置',
    targetLabel: `免回收账号白名单`,
    summary: `添加免回收白名单账号：${names}`,
  })
  showAddWhitelistModal.value = false
  notifyToast(`已将「${names}」加入免回收账号白名单！`)
}

function removeFromWhitelist(accountId: string, name: string) {
  if (!requireRecyclePermission('移出免回收白名单')) return
  adminState.recycleRules.whitelistAccountIds = (adminState.recycleRules.whitelistAccountIds || []).filter(
    (id) => id !== accountId
  )
  appendAuditLog({
    actionCategory: '客户回收规则',
    actionType: '系统与AI配置',
    targetLabel: `免回收账号白名单`,
    summary: `将账号「${name}」移出免回收白名单`,
  })
  notifyToast(`已将「${name}」移出白名单`, 'info')
}

// ==================== 自定义回收规则创建与管理 ====================
const showRuleModal = ref(false)
const editingRuleId = ref<string | null>(null)
const ruleForm = reactive({
  name: '',
  targetEntity: 'company' as 'company' | 'lead',
  scopeLabel: '全平台非付费客户',
  noFirstContactDays: 7,
  noContactDays: 30,
  noEffectiveCommDays: 45,
  warnBeforeDays: 5,
  enabled: true,
})

function openCreateRuleModal() {
  if (!requireRecyclePermission('创建回收规则', 'create')) return
  editingRuleId.value = null
  ruleForm.name = ''
  ruleForm.targetEntity = 'company'
  ruleForm.scopeLabel = '国际业务一部 · 非付费客户'
  ruleForm.noFirstContactDays = 7
  ruleForm.noContactDays = 30
  ruleForm.noEffectiveCommDays = 45
  ruleForm.warnBeforeDays = 5
  ruleForm.enabled = true
  showRuleModal.value = true
}

function openEditRuleModal(r: CustomRecycleRule) {
  if (!requireRecyclePermission('编辑回收规则')) return
  editingRuleId.value = r.id
  ruleForm.name = r.name
  ruleForm.targetEntity = r.targetEntity
  ruleForm.scopeLabel = r.scopeLabel
  ruleForm.noFirstContactDays = r.noFirstContactDays
  ruleForm.noContactDays = r.noContactDays
  ruleForm.noEffectiveCommDays = r.noEffectiveCommDays
  ruleForm.warnBeforeDays = r.warnBeforeDays
  ruleForm.enabled = r.enabled
  showRuleModal.value = true
}

function saveCustomRule() {
  const isEditing = Boolean(editingRuleId.value)
  if (!requireRecyclePermission(isEditing ? '编辑回收规则' : '创建回收规则', isEditing ? 'edit' : 'create')) return
  if (!ruleForm.name.trim()) {
    notifyToast('请填写回收规则名称', 'warning')
    return
  }
  const now = formatNowTimestamp()
  if (editingRuleId.value) {
    const target = adminState.recycleRules.customRules.find((x) => x.id === editingRuleId.value)
    if (!target) return
    Object.assign(target, {
      name: ruleForm.name.trim(),
      targetEntity: ruleForm.targetEntity,
      scopeLabel: ruleForm.scopeLabel.trim() || '全平台',
      noFirstContactDays: ruleForm.noFirstContactDays,
      noContactDays: ruleForm.noContactDays,
      noEffectiveCommDays: ruleForm.noEffectiveCommDays,
      warnBeforeDays: ruleForm.warnBeforeDays,
      enabled: ruleForm.enabled,
      updatedAt: now,
    })
    appendAuditLog({
      actionCategory: '客户回收规则',
      actionType: '系统与AI配置',
      targetLabel: target.name,
      summary: `更新回收规则「${target.name}」`,
    })
    notifyToast(`已更新回收规则「${target.name}」！`)
  } else {
    const created: CustomRecycleRule = {
      id: `rule-${Date.now()}`,
      name: ruleForm.name.trim(),
      targetEntity: ruleForm.targetEntity,
      scopeLabel: ruleForm.scopeLabel.trim() || '全平台',
      noFirstContactDays: ruleForm.noFirstContactDays,
      noContactDays: ruleForm.noContactDays,
      noEffectiveCommDays: ruleForm.noEffectiveCommDays,
      warnBeforeDays: ruleForm.warnBeforeDays,
      enabled: ruleForm.enabled,
      createdBy: store.currentUser.value.name,
      updatedAt: now,
    }
    adminState.recycleRules.customRules.unshift(created)
    appendAuditLog({
      actionCategory: '客户回收规则',
      actionType: '系统与AI配置',
      targetLabel: created.name,
      summary: `新建回收规则「${created.name}」（${created.targetEntity === 'company' ? '公司客户→公海' : '个人线索→总线索库'}）`,
    })
    notifyToast(`已创建新回收规则「${created.name}」！`)
  }
  showRuleModal.value = false
}

function toggleCustomRule(r: CustomRecycleRule) {
  if (!requireRecyclePermission('启停回收规则')) return
  r.enabled = !r.enabled
  r.updatedAt = formatNowTimestamp()
  appendAuditLog({
    actionCategory: '客户回收规则',
    actionType: '系统与AI配置',
    targetLabel: r.name,
    summary: `${r.enabled ? '启用' : '停用'}回收规则「${r.name}」`,
  })
}

function deleteCustomRule(r: CustomRecycleRule) {
  if (!requireRecyclePermission('删除回收规则', 'delete')) return
  adminState.recycleRules.customRules = adminState.recycleRules.customRules.filter((x) => x.id !== r.id)
  appendAuditLog({
    actionCategory: '客户回收规则',
    actionType: '删除记录',
    riskLevel: 'sensitive',
    targetLabel: r.name,
    summary: `删除回收规则「${r.name}」`,
  })
  notifyToast(`已删除回收规则「${r.name}」`, 'info')
}

// ==================== 移入公海原因配置（必填/非必填 + 创建/编辑/启停/删除预设原因） ====================
const showPoolReasonModal = ref(false)
const editingPoolReasonId = ref<string | null>(null)
const poolReasonForm = reactive({
  label: '',
  desc: '',
  enabled: true,
})

function toggleManualPoolReasonRequired() {
  if (!requireRecyclePermission('修改移入公海原因必填设置')) return
  adminState.recycleRules.manualPoolReasonRequired = !adminState.recycleRules.manualPoolReasonRequired
  adminState.recycleRules.poolClaimLimit.manualReturnReasonRequired = adminState.recycleRules.manualPoolReasonRequired
  draft.poolClaimLimit.manualReturnReasonRequired = adminState.recycleRules.manualPoolReasonRequired
  appendAuditLog({
    actionCategory: '客户回收规则',
    actionType: '系统与AI配置',
    targetLabel: '移入公海原因设置',
    summary: `将手动移入公海原因设为【${adminState.recycleRules.manualPoolReasonRequired ? '必填' : '非必填'}】`,
  })
  notifyToast(`手动移入公海原因已设置为「${adminState.recycleRules.manualPoolReasonRequired ? '必填' : '非必填'}」`)
}

function openCreatePoolReasonModal() {
  if (!requireRecyclePermission('创建移入公海原因', 'create')) return
  editingPoolReasonId.value = null
  poolReasonForm.label = ''
  poolReasonForm.desc = ''
  poolReasonForm.enabled = true
  showPoolReasonModal.value = true
}

function openEditPoolReasonModal(item: ManualPoolReasonItem) {
  if (!requireRecyclePermission('编辑移入公海原因')) return
  editingPoolReasonId.value = item.id
  poolReasonForm.label = item.label
  poolReasonForm.desc = item.desc || ''
  poolReasonForm.enabled = item.enabled
  showPoolReasonModal.value = true
}

function savePoolReason() {
  const isEditing = Boolean(editingPoolReasonId.value)
  if (!requireRecyclePermission(isEditing ? '编辑移入公海原因' : '创建移入公海原因', isEditing ? 'edit' : 'create')) return
  const label = poolReasonForm.label.trim()
  if (!label) {
    notifyToast('请填写移入公海原因名称', 'warning')
    return
  }
  const now = formatNowTimestamp()
  if (!adminState.recycleRules.manualPoolReasons) {
    adminState.recycleRules.manualPoolReasons = []
  }
  if (editingPoolReasonId.value) {
    const target = adminState.recycleRules.manualPoolReasons.find((r) => r.id === editingPoolReasonId.value)
    if (!target) return
    target.label = label
    target.desc = poolReasonForm.desc.trim()
    target.enabled = poolReasonForm.enabled
    appendAuditLog({
      actionCategory: '客户回收规则',
      actionType: '系统与AI配置',
      targetLabel: label,
      summary: `修改移入公海原因选项「${label}」`,
    })
    notifyToast(`已更新移入公海原因「${label}」`)
  } else {
    adminState.recycleRules.manualPoolReasons.unshift({
      id: `mpr-${Date.now()}`,
      label,
      desc: poolReasonForm.desc.trim(),
      enabled: poolReasonForm.enabled,
      createdBy: store.currentUser.value.name,
      createdAt: now,
    })
    appendAuditLog({
      actionCategory: '客户回收规则',
      actionType: '系统与AI配置',
      targetLabel: label,
      summary: `创建移入公海原因选项「${label}」`,
    })
    notifyToast(`已创建移入公海原因「${label}」`)
  }
  showPoolReasonModal.value = false
}

function togglePoolReasonEnabled(item: ManualPoolReasonItem) {
  if (!requireRecyclePermission('启停移入公海原因')) return
  item.enabled = !item.enabled
  notifyToast(`移入原因「${item.label}」已${item.enabled ? '启用' : '停用'}`)
}

function deletePoolReason(item: ManualPoolReasonItem) {
  if (!requireRecyclePermission('删除移入公海原因', 'delete')) return
  adminState.recycleRules.manualPoolReasons = (adminState.recycleRules.manualPoolReasons || []).filter(
    (r) => r.id !== item.id
  )
  appendAuditLog({
    actionCategory: '客户回收规则',
    actionType: '删除记录',
    targetLabel: item.label,
    summary: `删除移入公海原因选项「${item.label}」`,
  })
  notifyToast(`已删除移入原因「${item.label}」`, 'info')
}

function saveRecycleRules() {
  if (!requireRecyclePermission('保存回收规则与公海限制')) return
  if (!form.value?.reportValidity()) return
  Object.assign(adminState.recycleRules, {
    ...draft,
    exemptSyncAnomalyRecords: true,
    whitelistAccountIds: [...(adminState.recycleRules.whitelistAccountIds || [])],
    customRules: adminState.recycleRules.customRules,
    manualPoolReasonRequired: adminState.recycleRules.manualPoolReasonRequired,
    manualPoolReasons: adminState.recycleRules.manualPoolReasons,
    poolClaimLimit: {
      ...draft.poolClaimLimit,
      manualReturnReasonRequired: adminState.recycleRules.manualPoolReasonRequired,
    },
  })
  adminState.recycleRules.updatedAt = formatNowTimestamp()
  adminState.recycleRules.updatedBy = store.currentUser.value.name
  const r = adminState.recycleRules

  const modeText = r.meetingExecutionMode === 'remind_only_paused' ? '仅提醒（首期默认）' : '自动回收'
  appendAuditLog({
    actionCategory: '客户回收规则',
    actionType: '系统与AI配置',
    riskLevel: 'sensitive',
    targetLabel: '回收规则、公海领取限制与移入原因',
    summary: `保存执行模式【${modeText}】、公海领取限制（${r.poolClaimLimit.enabled ? `每日限${r.poolClaimLimit.maxClaimPerDay}家/上限${r.poolClaimLimit.maxPrivateCustomers}家/冷却${r.poolClaimLimit.cooldownDaysAfterReturn}天` : '无限制'}）与移入原因设置（${r.manualPoolReasonRequired ? '必填' : '非必填'}）`,
  })

  store.pushBusEvent(
    '07 平台管理',
    '05 线索库 / 06 公司客户',
    store.currentUser.value.name,
    `更新回收规则、账号白名单（${r.whitelistAccountIds.length}人）与公海移入原因配置`
  )
  notifyToast('回收规则、公海领取限制与移入原因配置已保存生效！')
}

// ================== 独立黑名单管理中心 ==================
const blacklistSearch = ref('')

const blacklistedCompanies = computed(() => {
  const q = blacklistSearch.value.trim().toLowerCase()
  return store.state.companies.filter((c) => {
    if (!c.isBlacklisted) return false
    if (!q) return true
    return (
      c.name.toLowerCase().includes(q) ||
      c.companyCode.toLowerCase().includes(q) ||
      c.country.toLowerCase().includes(q) ||
      (c.blacklistReason || '').toLowerCase().includes(q)
    )
  })
})

const manualBlacklistList = computed<ManualBlacklistRecord[]>(() => {
  const q = blacklistSearch.value.trim().toLowerCase()
  const list = adminState.blacklistPolicy.manualBlacklistRecords || []
  if (!q) return list
  return list.filter(
    (item) =>
      item.companyName.toLowerCase().includes(q) ||
      item.contactInfo.toLowerCase().includes(q) ||
      item.reason.toLowerCase().includes(q)
  )
})

const totalBlacklistCount = computed(
  () =>
    store.state.companies.filter((c) => c.isBlacklisted).length +
    (adminState.blacklistPolicy.manualBlacklistRecords?.length || 0)
)

const normalCompaniesForBlacklist = computed(() =>
  store.state.companies.filter((c) => !c.isBlacklisted)
)

const newDomainInput = ref('')
const newKeywordInput = ref('')

function addBlockedDomain() {
  if (!requireAdminAction('维护禁联邮箱域名库')) return
  const d = newDomainInput.value.trim().toLowerCase()
  if (!d) return
  if (!adminState.blacklistPolicy.blockedDomains.includes(d)) {
    adminState.blacklistPolicy.blockedDomains.push(d)
    newDomainInput.value = ''
    notifyToast(`已添加禁联邮箱域名：@${d}`)
  }
}

function removeBlockedDomain(d: string) {
  if (!requireAdminAction('移除禁联邮箱域名')) return
  adminState.blacklistPolicy.blockedDomains = adminState.blacklistPolicy.blockedDomains.filter((x) => x !== d)
}

function addRiskKeyword() {
  if (!requireAdminAction('维护风控特征词')) return
  const kw = newKeywordInput.value.trim()
  if (!kw) return
  if (!adminState.blacklistPolicy.riskKeywords.includes(kw)) {
    adminState.blacklistPolicy.riskKeywords.push(kw)
    newKeywordInput.value = ''
    notifyToast(`已添加风控拦截特征词：${kw}`)
  }
}

function removeRiskKeyword(kw: string) {
  if (!requireAdminAction('移除风控特征词')) return
  adminState.blacklistPolicy.riskKeywords = adminState.blacklistPolicy.riskKeywords.filter((x) => x !== kw)
}

const showAddBlacklistModal = ref(false)
const addBlacklistMode = ref<'existing' | 'manual'>('existing')
const blacklistForm = reactive({
  companyId: '',
  manualCompanyName: '',
  manualContactInfo: '',
  manualCountry: '境外',
  reason: '',
})

function openAddBlacklistModal() {
  if (!requireAdminAction('添加黑名单')) return
  addBlacklistMode.value = 'existing'
  Object.assign(blacklistForm, {
    companyId: '',
    manualCompanyName: '',
    manualContactInfo: '',
    manualCountry: '境外',
    reason: '',
  })
  showAddBlacklistModal.value = true
}

function getArchivedBlacklistInfo(companyId: string) {
  return adminState.blacklistPolicy.archivedCompanyData?.[companyId] || null
}

function extractDomainFromContact(contact: string): string {
  const domainMatch = contact.match(/@([a-zA-Z0-9.-]+\.[a-zA-Z]{2,})/)
  if (domainMatch) return domainMatch[1].toLowerCase()
  if (/^[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/.test(contact.trim())) {
    return contact.trim().toLowerCase()
  }
  return ''
}

function confirmAddBlacklist() {
  if (!requireAdminAction('添加黑名单')) return
  const reason = blacklistForm.reason.trim()
  if (!reason) {
    notifyToast('请填写加入黑名单的原因', 'warning')
    return
  }

  if (addBlacklistMode.value === 'existing') {
    const comp = store.state.companies.find((c) => c.id === blacklistForm.companyId)
    if (!comp) {
      notifyToast('请选择要加入黑名单的客户企业', 'warning')
      return
    }
    const prevStage = comp.followUpStage
    comp.isBlacklisted = true
    comp.blacklistReason = reason
    comp.blacklistApprovedBy = store.currentUser.value.name
    comp.followUpStage = 'closed'

    // 封存关联线索快照（不物理销毁，解封后可完整恢复）
    const matchedLeads = store.state.leads.filter(
      (l) => l.convertedCompanyId === comp.id || l.companyName.toLowerCase() === comp.name.toLowerCase()
    )
    if (matchedLeads.length) {
      const matchedLeadIds = new Set(matchedLeads.map((l) => l.id))
      store.state.leads = store.state.leads.filter((l) => !matchedLeadIds.has(l.id))
    }

    // 封存未结任务（绝不误标为 completed，避免污染业绩与任务完成率统计，解封后按原状态恢复）
    const suspendedTasks = store.state.tasks.filter(
      (t) => t.targetType === 'company' && t.targetId === comp.id && t.status !== 'completed'
    )
    if (suspendedTasks.length) {
      const suspendedIds = new Set(suspendedTasks.map((t) => t.id))
      store.state.tasks = store.state.tasks.filter((t) => !suspendedIds.has(t.id))
    }

    if (!adminState.blacklistPolicy.archivedCompanyData) {
      adminState.blacklistPolicy.archivedCompanyData = {}
    }
    adminState.blacklistPolicy.archivedCompanyData[comp.id] = {
      companyId: comp.id,
      archivedAt: formatNowTimestamp(),
      prevFollowUpStage: prevStage,
      leads: JSON.parse(JSON.stringify(matchedLeads)),
      suspendedTasks: JSON.parse(JSON.stringify(suspendedTasks)),
    }

    store.state.timelineEvents.unshift({
      id: `tl-blk-${Date.now()}`,
      companyId: comp.id,
      occurredAt: formatNowTimestamp(),
      category: 'org_merge',
      direction: 'system',
      actor: store.currentUser.value.name,
      title: '加入黑名单（已禁联隐藏并封存关联线索与待办，解封可恢复）',
      summary: `原因：${reason} · 操作人：${store.currentUser.value.name}（封存 ${matchedLeads.length} 条关联线索、因禁联挂起 ${suspendedTasks.length} 条未结任务，未计入已完成）`,
    })

    appendAuditLog({
      moduleCode: '07 平台管理 / 06 公司客户',
      actionCategory: '黑名单风控加解锁',
      actionType: '黑名单风控',
      riskLevel: 'critical',
      targetLabel: `${comp.name} (${comp.companyCode})`,
      summary: `将客户「${comp.name}」加入黑名单（原因：${reason}），封存 ${matchedLeads.length} 条线索与 ${suspendedTasks.length} 条未结任务（解封可恢复）`,
    })

    store.pushBusEvent(
      '07 平台管理',
      '04 客户查重 / 05 线索库 / 06 公司客户',
      store.currentUser.value.name,
      `将「${comp.name}」加入黑名单：隐藏禁联并封存 ${matchedLeads.length} 条线索与 ${suspendedTasks.length} 条待办`
    )
    notifyToast(
      `已将「${comp.name}」加入黑名单！关联的 ${matchedLeads.length} 条线索与 ${suspendedTasks.length} 条未结待办已安全封存（未标为已完成），解封后将自动恢复。`,
      'warning'
    )
  } else {
    const name = blacklistForm.manualCompanyName.trim()
    const contact = blacklistForm.manualContactInfo.trim()
    if (!name) {
      notifyToast('请填写要拉黑的企业或对象名称', 'warning')
      return
    }
    if (!adminState.blacklistPolicy.manualBlacklistRecords) {
      adminState.blacklistPolicy.manualBlacklistRecords = []
    }
    const dom = extractDomainFromContact(contact)
    let linkedDomain: string | undefined
    if (dom) {
      if (!adminState.blacklistPolicy.blockedDomains.includes(dom)) {
        adminState.blacklistPolicy.blockedDomains.push(dom)
      }
      linkedDomain = dom
    }
    const rec: ManualBlacklistRecord = {
      id: `mblk-${Date.now()}`,
      companyName: name,
      contactInfo: contact || '未登记邮箱/域名',
      country: blacklistForm.manualCountry.trim() || '境外',
      reason,
      addedBy: store.currentUser.value.name,
      addedAt: formatNowTimestamp(),
      linkedDomain,
    }
    adminState.blacklistPolicy.manualBlacklistRecords.unshift(rec)
    appendAuditLog({
      moduleCode: '07 平台管理',
      actionCategory: '黑名单风控加解锁',
      actionType: '黑名单风控',
      riskLevel: 'critical',
      targetLabel: name,
      summary: `手工添加外部黑名单「${name}」（${contact || '无邮箱'}${linkedDomain ? ` · 联动禁联域名 @${linkedDomain}` : ''} · 原因：${reason}）`,
    })
    notifyToast(`已添加「${name}」至黑名单列表！`)
  }
  showAddBlacklistModal.value = false
}

// ==================== 解除黑名单（必须通过管理员邮箱验证码验证） ====================
const adminAccountForVerify = computed(
  () =>
    adminState.accounts.find((a) => a.id === store.currentUser.value.id && (a.isSuperAdmin || a.role === 'admin')) ||
    adminState.accounts.find((a) => a.isSuperAdmin) ||
    adminState.accounts[0]
)

const liftingTarget = ref<
  { kind: 'company'; company: CompanyAccount } | { kind: 'manual'; record: ManualBlacklistRecord } | null
>(null)
const liftReason = ref('')
const liftEmailCodeInput = ref('')
const liftEmailTicket = ref<{ code: string; email: string; expiresAt: number } | null>(null)

function openLiftCompanyModal(comp: CompanyAccount) {
  if (!isCurrentUserAdmin()) {
    notifyToast('解除黑名单限制仅限系统管理员操作（请切换为管理员视角）！', 'warning')
    return
  }
  liftReason.value = ''
  liftEmailCodeInput.value = ''
  liftEmailTicket.value = null
  liftingTarget.value = { kind: 'company', company: comp }
}

function openLiftManualModal(rec: ManualBlacklistRecord) {
  if (!isCurrentUserAdmin()) {
    notifyToast('解除黑名单限制仅限系统管理员操作！', 'warning')
    return
  }
  liftReason.value = ''
  liftEmailCodeInput.value = ''
  liftEmailTicket.value = null
  liftingTarget.value = { kind: 'manual', record: rec }
}

function sendAdminLiftEmailCode() {
  if (!requireAdminAction('获取解除黑名单管理员邮箱验证码')) return
  const adminEmail = adminAccountForVerify.value?.email || 'allan.liu@sunshinescrap.com'
  const code = String(Math.floor(100000 + Math.random() * 900000))
  liftEmailTicket.value = {
    code,
    email: adminEmail,
    expiresAt: Date.now() + VERIFY_CODE_TTL_MS,
  }
  liftEmailCodeInput.value = ''
  notifyToast(`6 位解除黑名单验证码已发送至管理员邮箱 ${adminEmail}（5 分钟内有效）`, 'info')
}

function confirmLiftBlacklist() {
  if (!requireAdminAction('解除黑名单')) return
  const target = liftingTarget.value
  if (!target) return
  if (!liftReason.value.trim()) {
    notifyToast('请填写解除黑名单复核依据', 'warning')
    return
  }
  const tk = liftEmailTicket.value
  if (!tk || Date.now() > tk.expiresAt) {
    liftEmailTicket.value = null
    notifyToast('请先获取并输入有效的管理员邮箱验证码！', 'warning')
    return
  }
  if (liftEmailCodeInput.value.trim() !== tk.code) {
    notifyToast('管理员邮箱验证码不正确，请重新核对', 'warning')
    return
  }

  if (target.kind === 'company') {
    const comp = target.company
    const archived = adminState.blacklistPolicy.archivedCompanyData?.[comp.id]
    comp.isBlacklisted = false
    comp.followUpStage =
      archived?.prevFollowUpStage && archived.prevFollowUpStage !== 'closed'
        ? archived.prevFollowUpStage
        : comp.ownerName
          ? 'paused'
          : 'public_pool'
    const prevReason = comp.blacklistReason || '历史黑名单记录'
    comp.blacklistReason = undefined

    let restoredLeads = 0
    let restoredTasks = 0
    if (archived) {
      const existingLeadIds = new Set(store.state.leads.map((l) => l.id))
      for (const lead of archived.leads || []) {
        if (!existingLeadIds.has(lead.id)) {
          store.state.leads.unshift(JSON.parse(JSON.stringify(lead)))
          existingLeadIds.add(lead.id)
          restoredLeads += 1
        }
      }
      const existingTaskIds = new Set(store.state.tasks.map((t) => t.id))
      for (const task of archived.suspendedTasks || []) {
        if (!existingTaskIds.has(task.id)) {
          store.state.tasks.unshift(JSON.parse(JSON.stringify(task)))
          existingTaskIds.add(task.id)
          restoredTasks += 1
        }
      }
      if (adminState.blacklistPolicy.archivedCompanyData) {
        delete adminState.blacklistPolicy.archivedCompanyData[comp.id]
      }
    }

    const restoreDesc =
      restoredLeads || restoredTasks
        ? `（同步恢复 ${restoredLeads} 条封存线索、${restoredTasks} 条挂起待办）`
        : ''

    store.state.timelineEvents.unshift({
      id: `tl-unblk-${Date.now()}`,
      companyId: comp.id,
      occurredAt: formatNowTimestamp(),
      category: 'org_merge',
      direction: 'system',
      actor: store.currentUser.value.name,
      title: '管理员邮箱验证通过 · 解除黑名单限制',
      summary: `解封依据：${liftReason.value.trim()} · 核验邮箱：${tk.email}（原原因：${prevReason}）${restoreDesc}`,
    })

    appendAuditLog({
      moduleCode: '07 平台管理 / 06 公司客户',
      actionCategory: '黑名单风控加解锁',
      actionType: '黑名单风控',
      riskLevel: 'critical',
      targetLabel: `${comp.name} (${comp.companyCode})`,
      summary: `通过管理员邮箱(${tk.email})验证码核验，解除「${comp.name}」黑名单限制：${liftReason.value.trim()}${restoreDesc}`,
      beforeSnapshot: `isBlacklisted = true (${prevReason})`,
      afterSnapshot: `isBlacklisted = false · 恢复至 ${comp.followUpStage}${restoreDesc}`,
    })
    store.pushBusEvent(
      '07 平台管理',
      '05 线索库 / 06 公司客户 / 01 My工作台',
      store.currentUser.value.name,
      `解除「${comp.name}」黑名单并恢复 ${restoredLeads} 条线索与 ${restoredTasks} 条未结待办`
    )
    notifyToast(`邮箱验证码核验通过，已解除「${comp.name}」黑名单限制${restoreDesc}！`)
  } else {
    const rec = target.record
    const remainingManual = (adminState.blacklistPolicy.manualBlacklistRecords || []).filter(
      (x) => x.id !== rec.id
    )
    adminState.blacklistPolicy.manualBlacklistRecords = remainingManual

    // 同步清理该记录关联的禁联域名（若无其他仍在黑名单中的记录使用同一域名）
    const domainToClean = rec.linkedDomain || extractDomainFromContact(rec.contactInfo)
    let cleanedDomainNote = ''
    if (domainToClean && adminState.blacklistPolicy.blockedDomains.includes(domainToClean)) {
      const stillReferencedByManual = remainingManual.some(
        (m) => (m.linkedDomain || extractDomainFromContact(m.contactInfo)) === domainToClean
      )
      const stillReferencedByCompany = store.state.companies.some(
        (c) =>
          c.isBlacklisted &&
          (c.contacts.some((ct) => extractDomainFromContact(ct.email) === domainToClean) ||
            (c.website || '').toLowerCase().includes(domainToClean))
      )
      if (!stillReferencedByManual && !stillReferencedByCompany) {
        adminState.blacklistPolicy.blockedDomains =
          adminState.blacklistPolicy.blockedDomains.filter((d) => d !== domainToClean)
        cleanedDomainNote = `（已同步移出禁联域名 @${domainToClean}）`
      }
    }

    appendAuditLog({
      actionCategory: '黑名单风控加解锁',
      actionType: '黑名单风控',
      riskLevel: 'critical',
      targetLabel: rec.companyName,
      summary: `通过管理员邮箱(${tk.email})验证码核验，将「${rec.companyName}」移出黑名单：${liftReason.value.trim()}${cleanedDomainNote}`,
    })
    notifyToast(`邮箱验证码核验通过，已将「${rec.companyName}」移出黑名单${cleanedDomainNote}！`)
  }

  liftingTarget.value = null
  liftEmailTicket.value = null
}

useModalEsc([
  () => {
    if (showAddWhitelistModal.value) {
      showAddWhitelistModal.value = false
      return true
    }
    return false
  },
  () => {
    if (showPoolReasonModal.value) {
      showPoolReasonModal.value = false
      return true
    }
    return false
  },
  () => {
    if (showRuleModal.value) {
      showRuleModal.value = false
      return true
    }
    return false
  },
  () => {
    if (liftingTarget.value) {
      liftingTarget.value = null
      return true
    }
    return false
  },
  () => {
    if (showAddBlacklistModal.value) {
      showAddBlacklistModal.value = false
      return true
    }
    return false
  },
])
</script>

<template>
  <div class="rules-tab-wrap">
    <!-- 顶部双专区切换 -->
    <div v-if="!props.mode" class="zone-switcher crm-card">
      <button
        type="button"
        class="zone-btn"
        :class="{ active: subZone === 'recycle_rules' }"
        @click="subZone = 'recycle_rules'"
      >
        <Clock :size="16" />
        <div>
          <strong>客户与线索回收规则</strong>
          <span>回收规则 · 账号白名单 · 公海领取限制 · 移入公海原因配置</span>
        </div>
      </button>

      <button
        type="button"
        class="zone-btn danger-zone"
        :class="{ active: subZone === 'blacklist_center' }"
        @click="subZone = 'blacklist_center'"
      >
        <Ban :size="16" />
        <div>
          <strong>黑名单设置（独立专区）</strong>
          <span>黑名单客户不在线索与客户列表展示，仅客户查重可搜到（共 {{ totalBlacklistCount }} 条）</span>
        </div>
      </button>
    </div>

    <!-- ==================== 专区 A：回收规则、白名单、公海领取限制、移入公海原因 ==================== -->
    <form v-if="subZone === 'recycle_rules'" ref="form" @submit.prevent="saveRecycleRules">
      <!-- 1. 自定义回收规则列表 -->
      <section class="crm-card rule-card">
        <div class="rc-head">
          <div>
            <h3>
              <Clock :size="17" />
              回收规则配置（共 {{ adminState.recycleRules.customRules.length }} 条规则）
            </h3>
            <p class="rc-desc" style="margin: 4px 0 0">
              有权限人员可按公司客户或个人线索分别创建回收规则；满足超期条件且不在白名单/豁免范围内的客户移入公海，线索移回总线索库。
            </p>
          </div>
          <div class="mn-right">
            <select
              v-model="draft.meetingExecutionMode"
              :disabled="!canEditRecycle"
              class="crm-select"
              aria-label="回收规则执行模式"
              title="首期默认建议仅提醒，团队拍板后再开启自动回收"
            >
              <option value="remind_only_paused">执行模式：仅到期提醒（首期默认）</option>
              <option value="auto_recycle">执行模式：到期自动回收</option>
            </select>
            <button type="button" class="crm-btn crm-btn-outline" :disabled="!canCreateRecycle" @click="openCreateRuleModal">
              <Plus :size="15" />
              创建回收规则
            </button>
            <button type="submit" class="crm-btn crm-btn-primary" :disabled="!canEditRecycle">
              <Save :size="15" />
              保存规则与公海设置
            </button>
          </div>
        </div>

        <div class="crm-table-wrap" style="margin-top: 14px">
          <table class="crm-table">
            <thead>
              <tr>
                <th>规则名称</th>
                <th>适用对象 & 移回目标</th>
                <th>适用范围</th>
                <th>触发条件（未首联 / 未联系 / 无有效沟通）</th>
                <th>状态</th>
                <th>操作</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="rule in adminState.recycleRules.customRules" :key="rule.id">
                <td>
                  <strong>{{ rule.name }}</strong>
                  <div class="sub-code">创建人：{{ rule.createdBy }} · 更新于 {{ rule.updatedAt }}</div>
                </td>
                <td>
                  <span class="crm-badge" :class="rule.targetEntity === 'company' ? 'crm-badge-brand' : 'crm-badge-info'">
                    {{ rule.targetEntity === 'company' ? '公司客户 → 客户公海' : '个人线索 → 总线索库' }}
                  </span>
                </td>
                <td>{{ rule.scopeLabel }}</td>
                <td class="tabular-nums">
                  {{ rule.noFirstContactDays }}天未首联 / {{ rule.noContactDays }}天未联系 / {{ rule.noEffectiveCommDays }}天无实质回复（提前 {{ rule.warnBeforeDays }} 天预警）
                </td>
                <td>
                  <button
                    type="button"
                    class="crm-badge"
                    style="border: 0; cursor: pointer"
                    :class="rule.enabled ? 'crm-badge-success' : 'crm-badge-neutral'"
                    @click="toggleCustomRule(rule)"
                  >
                    {{ rule.enabled ? '已启用' : '已暂停' }}
                  </button>
                </td>
                <td>
                  <div style="display: flex; gap: 6px">
                    <button type="button" class="crm-btn crm-btn-outline crm-btn-sm" :disabled="!canEditRecycle" @click="openEditRuleModal(rule)">
                      <Edit3 :size="12" /> 编辑
                    </button>
                    <button type="button" class="crm-btn crm-btn-danger crm-btn-sm" :disabled="!canDeleteRecycle" @click="deleteCustomRule(rule)">
                      <Trash2 :size="12" /> 删除
                    </button>
                  </div>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      <!-- 2. 免回收账号白名单（列表 + 添加按钮） + 公海领取限制条件 -->
      <div class="dual-rules-grid">
        <!-- 左：免回收账号白名单列表 + 添加按钮 -->
        <section class="crm-card rule-card">
          <div class="rc-head" style="margin-bottom: 12px">
            <div>
              <h3>
                <UserCheck :size="17" style="color: var(--crm-teal)" />
                免回收账号白名单（{{ whitelistAccounts.length }} 人）
              </h3>
              <p class="rc-desc" style="margin: 4px 0 0">
                白名单内账号名下的所有公司客户与个人线索不受回收规则约束。
              </p>
            </div>
            <button
              type="button"
              class="crm-btn crm-btn-soft crm-btn-sm"
              :disabled="!canEditRecycle"
              @click="openAddWhitelistModal"
            >
              <Plus :size="14" />
              添加白名单
            </button>
          </div>

          <div v-if="whitelistAccounts.length" class="wl-table-list">
            <div v-for="acc in whitelistAccounts" :key="acc.id" class="wl-row">
              <div class="wl-row-main">
                <strong>{{ acc.name }}</strong>
                <span class="code-pill tabular-nums">{{ acc.staffCode }}</span>
                <span class="wl-sub">{{ acc.department }} · {{ acc.roleLabel }}</span>
              </div>
              <button
                type="button"
                class="crm-btn crm-btn-outline crm-btn-sm"
                :disabled="!canEditRecycle"
                @click="removeFromWhitelist(acc.id, acc.name)"
              >
                移出
              </button>
            </div>
          </div>
          <div v-else class="empty-inline-box">
            暂未配置免回收白名单账号，点击右上角「添加白名单」即可添加。
          </div>
        </section>

        <!-- 右：公海领取限制条件 -->
        <section class="crm-card rule-card">
          <div class="rc-head">
            <div>
              <h3>
                <ShieldCheck :size="17" style="color: var(--crm-brand)" />
                公海领取限制条件
              </h3>
              <p class="rc-desc" style="margin: 4px 0 10px">
                配置成员从公海池领取客户/线索是否存在数量、冷却期与岗位限制；关闭总开关表示无限制。
              </p>
            </div>
            <label class="switch-pill">
              <input v-model="draft.poolClaimLimit.enabled" type="checkbox" :disabled="!canEditRecycle" />
              <span>{{ draft.poolClaimLimit.enabled ? '开启领取限制' : '公海领取无限制' }}</span>
            </label>
          </div>

          <div class="threshold-list tabular-nums" :class="{ 'is-dim': !draft.poolClaimLimit.enabled }">
            <div class="th-row">
              <span>单人每日从公海最多领取数量：</span>
              <div class="num-unit">
                <input v-model.number="draft.poolClaimLimit.maxClaimPerDay" :disabled="!draft.poolClaimLimit.enabled || !canEditRecycle" type="number" min="1" max="200" class="crm-input num-input" />
                <span>家/天</span>
              </div>
            </div>
            <div class="th-row">
              <span>单人私海公司客户最大持有上限：</span>
              <div class="num-unit">
                <input v-model.number="draft.poolClaimLimit.maxPrivateCustomers" :disabled="!draft.poolClaimLimit.enabled || !canEditRecycle" type="number" min="10" max="2000" class="crm-input num-input" />
                <span>家</span>
              </div>
            </div>
            <div class="th-row">
              <span>单人私海个人线索最大持有上限：</span>
              <div class="num-unit">
                <input v-model.number="draft.poolClaimLimit.maxPrivateLeads" :disabled="!draft.poolClaimLimit.enabled || !canEditRecycle" type="number" min="10" max="5000" class="crm-input num-input" />
                <span>人</span>
              </div>
            </div>
            <div class="th-row">
              <span>退回公海后原负责人冷却禁止重领期：</span>
              <div class="num-unit">
                <input v-model.number="draft.poolClaimLimit.cooldownDaysAfterReturn" :disabled="!draft.poolClaimLimit.enabled || !canEditRecycle" type="number" min="0" max="90" class="crm-input num-input" />
                <span>天</span>
              </div>
            </div>
            <label class="th-check">
              <input v-model="draft.poolClaimLimit.requireActiveSalesRole" :disabled="!draft.poolClaimLimit.enabled || !canEditRecycle" type="checkbox" />
              <span>仅限在职业务员/主管岗位领取（风控审核岗禁止从公海认领）</span>
            </label>
          </div>
        </section>
      </div>

      <!-- 3. 移入公海原因设置（可配置必填/非必填 + 创建可选移入原因字典） -->
      <section class="crm-card rule-card">
        <div class="rc-head">
          <div>
            <h3>
              <ListChecks :size="17" style="color: var(--crm-brand)" />
              移入公海原因设置（共 {{ (adminState.recycleRules.manualPoolReasons || []).length }} 项）
            </h3>
            <p class="rc-desc" style="margin: 4px 0 0">
              设置成员手动将客户/线索移入公海时，是否必须填写移入原因，并维护可选的标准化移入原因选项供手动移入时直接点选。
            </p>
          </div>
          <div class="mn-right">
            <label class="switch-pill" :class="{ 'is-req': adminState.recycleRules.manualPoolReasonRequired }">
              <input
                type="checkbox"
                :checked="adminState.recycleRules.manualPoolReasonRequired"
                :disabled="!canEditRecycle"
                @change="toggleManualPoolReasonRequired"
              />
              <span>手动移入公海原因：<strong>{{ adminState.recycleRules.manualPoolReasonRequired ? '必填' : '非必填' }}</strong></span>
            </label>
            <button
              type="button"
              class="crm-btn crm-btn-primary crm-btn-sm"
              :disabled="!canCreateRecycle"
              @click="openCreatePoolReasonModal"
            >
              <Plus :size="14" />
              创建移入原因
            </button>
          </div>
        </div>

        <div v-if="adminState.recycleRules.manualPoolReasons?.length" class="crm-table-wrap" style="margin-top: 14px">
          <table class="crm-table">
            <thead>
              <tr>
                <th>移入公海原因名称</th>
                <th>适用场景说明</th>
                <th>创建人 / 创建时间</th>
                <th>启用状态</th>
                <th>操作</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="item in adminState.recycleRules.manualPoolReasons" :key="item.id">
                <td><strong>{{ item.label }}</strong></td>
                <td class="reason-cell">{{ item.desc || '—' }}</td>
                <td class="tabular-nums">{{ item.createdBy }} · {{ item.createdAt }}</td>
                <td>
                  <button
                    type="button"
                    class="crm-badge"
                    style="border: 0; cursor: pointer"
                    :class="item.enabled ? 'crm-badge-success' : 'crm-badge-neutral'"
                    @click="togglePoolReasonEnabled(item)"
                  >
                    {{ item.enabled ? '启用中' : '已停用' }}
                  </button>
                </td>
                <td>
                  <div style="display: flex; gap: 6px">
                    <button type="button" class="crm-btn crm-btn-outline crm-btn-sm" :disabled="!canEditRecycle" @click="openEditPoolReasonModal(item)">
                      <Edit3 :size="12" /> 编辑
                    </button>
                    <button type="button" class="crm-btn crm-btn-danger crm-btn-sm" :disabled="!canDeleteRecycle" @click="deletePoolReason(item)">
                      <Trash2 :size="12" /> 删除
                    </button>
                  </div>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
        <div v-else class="empty-inline-box" style="margin-top: 14px">
          暂无预设移入公海原因，点击右上角「创建移入原因」即可添加。
        </div>
      </section>
    </form>

    <!-- ==================== 专区 B：独立黑名单管理中心 ==================== -->
    <template v-else>
      <section class="crm-card blacklist-premise-banner">
        <div class="bp-left">
          <ShieldAlert :size="20" style="color: var(--crm-danger); flex-shrink: 0" />
          <div>
            <strong>黑名单生效大前提（全平台统一拦截准则）</strong>
            <p>
              凡处于黑名单中的客户或线索，将<strong>自动从「05 线索库」与「06 公司客户」常规列表中隐藏移除</strong>，且拦截群发、认领与派单；但在<strong>「04 客户查重」中仍可精准搜索命中</strong>并高亮提示【黑名单禁联】。解除黑名单须通过<strong>管理员邮箱验证码核验</strong>。
            </p>
          </div>
        </div>
        <button type="button" class="crm-btn crm-btn-danger" @click="openAddBlacklistModal">
          <Plus :size="15" />
          添加黑名单
        </button>
      </section>

      <section class="crm-card rule-card">
        <div class="rc-head" style="margin-bottom: 12px">
          <div>
            <h3>黑名单列表（共 {{ totalBlacklistCount }} 条）</h3>
            <p class="rc-desc" style="margin: 4px 0 0">
              点击企业名称可滑出 360 档案核查历史记录；解除黑名单须验证管理员企业邮箱验证码并记录依据。
            </p>
          </div>
          <div class="blk-search-box">
            <Search :size="14" class="blk-s-icon" />
            <input v-model="blacklistSearch" class="crm-input blk-s-input" placeholder="搜索黑名单企业、编号、邮箱或原因..." />
          </div>
        </div>

        <div class="crm-table-wrap">
          <table class="crm-table">
            <thead>
              <tr>
                <th>黑名单企业 / 识别信息</th>
                <th>来源类型</th>
                <th>国家 / 地区</th>
                <th>加入黑名单原因</th>
                <th>操作人 / 记录</th>
                <th>管理操作</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="comp in blacklistedCompanies" :key="comp.id">
                <td>
                  <div class="blk-name">
                    <span class="crm-badge crm-badge-danger">黑名单</span>
                    <button type="button" class="link-btn" @click="store.openCompanyDrawer(comp.id)">
                      {{ comp.name }}
                      <ExternalLink :size="12" />
                    </button>
                  </div>
                  <div class="sub-code tabular-nums">
                    {{ comp.companyCode }} · {{ comp.website }}
                    <span
                      v-if="getArchivedBlacklistInfo(comp.id)"
                      class="crm-badge crm-badge-info"
                      style="margin-left: 6px"
                    >
                      已封存 {{ getArchivedBlacklistInfo(comp.id)?.leads.length || 0 }} 线索 /
                      {{ getArchivedBlacklistInfo(comp.id)?.suspendedTasks.length || 0 }} 待办
                    </span>
                  </div>
                </td>
                <td><span class="crm-badge crm-badge-neutral">库内客户拉黑</span></td>
                <td>{{ comp.country }}</td>
                <td class="reason-cell">{{ comp.blacklistReason || '涉嫌虚假单据风控封禁' }}</td>
                <td>{{ comp.blacklistApprovedBy || '管理员风控' }}</td>
                <td>
                  <button type="button" class="crm-btn crm-btn-outline crm-btn-sm" @click="openLiftCompanyModal(comp)">
                    <Unlock :size="13" />
                    解除黑名单
                  </button>
                </td>
              </tr>

              <tr v-for="rec in manualBlacklistList" :key="rec.id">
                <td>
                  <div class="blk-name">
                    <span class="crm-badge crm-badge-danger">黑名单</span>
                    <strong>{{ rec.companyName }}</strong>
                  </div>
                  <div class="sub-code">{{ rec.contactInfo }}</div>
                </td>
                <td><span class="crm-badge crm-badge-info">手工添加</span></td>
                <td>{{ rec.country }}</td>
                <td class="reason-cell">{{ rec.reason }}</td>
                <td class="tabular-nums">{{ rec.addedBy }} · {{ rec.addedAt }}</td>
                <td>
                  <button type="button" class="crm-btn crm-btn-outline crm-btn-sm" @click="openLiftManualModal(rec)">
                    <Unlock :size="13" />
                    解除黑名单
                  </button>
                </td>
              </tr>

              <tr v-if="!blacklistedCompanies.length && !manualBlacklistList.length">
                <td colspan="6" style="text-align: center; color: #78716C; padding: 24px">暂无匹配的黑名单记录</td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      <section class="crm-card blacklist-policy-card">
        <div class="domain-kw-grid">
          <div class="dk-box">
            <h4>黑名单邮箱域名库（导入与查重自动命中拦截）</h4>
            <div class="tag-list">
              <span v-for="dom in adminState.blacklistPolicy.blockedDomains" :key="dom" class="danger-tag">
                @{{ dom }}
                <button type="button" @click="removeBlockedDomain(dom)">×</button>
              </span>
            </div>
            <div class="add-inline">
              <input v-model="newDomainInput" class="crm-input" placeholder="输入禁联域名，如 scam-metals.org" @keyup.enter="addBlockedDomain" />
              <button type="button" class="crm-btn crm-btn-outline crm-btn-sm" @click="addBlockedDomain">添加域名</button>
            </div>
          </div>

          <div class="dk-box">
            <h4>贸易欺诈风险特征词（自动预警提示）</h4>
            <div class="tag-list">
              <span v-for="kw in adminState.blacklistPolicy.riskKeywords" :key="kw" class="warn-tag">
                {{ kw }}
                <button type="button" @click="removeRiskKeyword(kw)">×</button>
              </span>
            </div>
            <div class="add-inline">
              <input v-model="newKeywordInput" class="crm-input" placeholder="输入风控特征词..." @keyup.enter="addRiskKeyword" />
              <button type="button" class="crm-btn crm-btn-outline crm-btn-sm" @click="addRiskKeyword">添加特征词</button>
            </div>
          </div>
        </div>
      </section>
    </template>

    <!-- 弹窗 1：添加免回收白名单账号 -->
    <div v-if="showAddWhitelistModal" class="modal-backdrop" @click.self="showAddWhitelistModal = false">
      <div class="crm-card modal-card" role="dialog" aria-modal="true" aria-label="添加免回收白名单账号">
        <button type="button" class="crm-btn crm-btn-outline crm-btn-sm close-modal" @click="showAddWhitelistModal = false">
          <X :size="14" />
        </button>
        <div class="modal-head">
          <h3>添加免回收白名单账号</h3>
          <p>勾选需要免除自动回收规则的成员账号，其名下客户与线索将不受超期回收影响。</p>
        </div>
        <div class="modal-body" style="margin: 14px 0">
          <div v-if="availableForWhitelist.length" class="whitelist-pick-grid">
            <label
              v-for="acc in availableForWhitelist"
              :key="acc.id"
              class="wl-pick-item"
              :class="{ active: pendingWhitelistIds.includes(acc.id) }"
            >
              <input type="checkbox" :checked="pendingWhitelistIds.includes(acc.id)" @change="togglePendingWhitelist(acc.id)" />
              <span>
                <strong>{{ acc.name }}</strong>
                <small>{{ acc.staffCode }} · {{ acc.department }} · {{ acc.roleLabel }}</small>
              </span>
            </label>
          </div>
          <div v-else class="empty-inline-box">全部成员账号均已在白名单中。</div>
        </div>
        <div class="modal-foot">
          <button type="button" class="crm-btn crm-btn-outline" @click="showAddWhitelistModal = false">取消</button>
          <button type="button" class="crm-btn crm-btn-primary" :disabled="!pendingWhitelistIds.length" @click="confirmAddWhitelist">
            确认添加 ({{ pendingWhitelistIds.length }})
          </button>
        </div>
      </div>
    </div>

    <!-- 弹窗 2：创建 / 编辑回收规则 -->
    <div v-if="showRuleModal" class="modal-backdrop" @click.self="showRuleModal = false">
      <div class="crm-card modal-card" role="dialog" aria-modal="true" aria-label="回收规则配置">
        <button type="button" class="crm-btn crm-btn-outline crm-btn-sm close-modal" @click="showRuleModal = false">
          <X :size="14" />
        </button>
        <div class="modal-head">
          <h3>{{ editingRuleId ? '编辑回收规则' : '创建新回收规则' }}</h3>
          <p>按客户或线索维度自定义超期回收条件；白名单账号不受此规则影响。</p>
        </div>
        <div class="modal-body form-grid-2" style="margin: 14px 0">
          <label class="field-item full-span">
            <span>规则名称 *</span>
            <input v-model="ruleForm.name" class="crm-input" placeholder="如：新认领公海客户 7 天未首联自动回收" />
          </label>
          <label class="field-item">
            <span>适用对象 *</span>
            <select v-model="ruleForm.targetEntity" class="crm-select">
              <option value="company">公司客户（移入客户公海）</option>
              <option value="lead">个人线索（移回总线索库）</option>
            </select>
          </label>
          <label class="field-item">
            <span>适用部门 / 范围说明</span>
            <input v-model="ruleForm.scopeLabel" class="crm-input" placeholder="如：国际业务一部 · 非付费客户" />
          </label>
          <label class="field-item">
            <span>未首次联系天数 *</span>
            <input v-model.number="ruleForm.noFirstContactDays" type="number" min="1" max="180" class="crm-input tabular-nums" />
          </label>
          <label class="field-item">
            <span>持续未联系天数 *</span>
            <input v-model.number="ruleForm.noContactDays" type="number" min="3" max="365" class="crm-input tabular-nums" />
          </label>
          <label class="field-item">
            <span>无客户实质回复天数 *</span>
            <input v-model.number="ruleForm.noEffectiveCommDays" type="number" min="5" max="365" class="crm-input tabular-nums" />
          </label>
          <label class="field-item">
            <span>提前预警提醒天数</span>
            <input v-model.number="ruleForm.warnBeforeDays" type="number" min="1" max="30" class="crm-input tabular-nums" />
          </label>
        </div>
        <div class="modal-foot">
          <button type="button" class="crm-btn crm-btn-outline" @click="showRuleModal = false">取消</button>
          <button type="button" class="crm-btn crm-btn-primary" @click="saveCustomRule">保存规则</button>
        </div>
      </div>
    </div>

    <!-- 弹窗 3：创建 / 编辑移入公海原因 -->
    <div v-if="showPoolReasonModal" class="modal-backdrop" @click.self="showPoolReasonModal = false">
      <div class="crm-card modal-card" role="dialog" aria-modal="true" aria-label="移入公海原因配置">
        <button type="button" class="crm-btn crm-btn-outline crm-btn-sm close-modal" @click="showPoolReasonModal = false">
          <X :size="14" />
        </button>
        <div class="modal-head">
          <h3>{{ editingPoolReasonId ? '编辑移入公海原因' : '创建移入公海原因' }}</h3>
          <p>创建后，成员在手动将客户/线索移入公海时可直接勾选该原因。</p>
        </div>
        <div class="modal-body" style="display: flex; flex-direction: column; gap: 12px; margin: 14px 0">
          <label class="field-item">
            <span>移入原因名称 *</span>
            <input v-model="poolReasonForm.label" class="crm-input" placeholder="如：客户已暂停采购 / 长期未回复" />
          </label>
          <label class="field-item">
            <span>原因说明（选填）</span>
            <textarea v-model="poolReasonForm.desc" rows="2" class="crm-textarea" placeholder="简要说明适用该移入原因的业务场景..." />
          </label>
          <label class="th-check">
            <input v-model="poolReasonForm.enabled" type="checkbox" />
            <span>创建后立即启用（成员手动移入公海时可选）</span>
          </label>
        </div>
        <div class="modal-foot">
          <button type="button" class="crm-btn crm-btn-outline" @click="showPoolReasonModal = false">取消</button>
          <button type="button" class="crm-btn crm-btn-primary" @click="savePoolReason">保存原因</button>
        </div>
      </div>
    </div>

    <!-- 弹窗 4：添加黑名单 -->
    <div v-if="showAddBlacklistModal" class="modal-backdrop" @click.self="showAddBlacklistModal = false">
      <div class="crm-card modal-card" role="dialog" aria-modal="true" aria-label="添加黑名单">
        <button type="button" class="crm-btn crm-btn-outline crm-btn-sm close-modal" @click="showAddBlacklistModal = false">
          <X :size="14" />
        </button>
        <div class="modal-head">
          <h3>添加黑名单</h3>
          <p>加入黑名单后将从线索与客户常规列表中隐藏，在【04 客户查重】中仍可搜索命中拦截。</p>
        </div>

        <div class="mode-switch-tabs">
          <button type="button" :class="{ active: addBlacklistMode === 'existing' }" @click="addBlacklistMode = 'existing'">
            从现有客户库选择
          </button>
          <button type="button" :class="{ active: addBlacklistMode === 'manual' }" @click="addBlacklistMode = 'manual'">
            手工录入外部企业 / 邮箱
          </button>
        </div>

        <div class="modal-body" style="display: flex; flex-direction: column; gap: 12px; margin: 12px 0">
          <template v-if="addBlacklistMode === 'existing'">
            <label class="field-item">
              <span>选择公司客户 *</span>
              <select v-model="blacklistForm.companyId" class="crm-select">
                <option value="" disabled>请选择要加入黑名单的客户</option>
                <option v-for="c in normalCompaniesForBlacklist" :key="c.id" :value="c.id">
                  {{ c.name }} ({{ c.companyCode }} · {{ c.country }} · {{ c.ownerName || '公海' }})
                </option>
              </select>
            </label>
          </template>

          <template v-else>
            <label class="field-item">
              <span>企业 / 对象名称 *</span>
              <input v-model="blacklistForm.manualCompanyName" class="crm-input" placeholder="如：Shadow Alloys Trading Co." />
            </label>
            <div class="form-grid-2">
              <label class="field-item">
                <span>关联邮箱 / 域名 / 电话</span>
                <input v-model="blacklistForm.manualContactInfo" class="crm-input" placeholder="如：fraud@scam.org" />
              </label>
              <label class="field-item">
                <span>国家 / 地区</span>
                <input v-model="blacklistForm.manualCountry" class="crm-input" placeholder="如：印度 / 迪拜" />
              </label>
            </div>
          </template>

          <label class="field-item">
            <span>加入黑名单原因 *</span>
            <textarea v-model="blacklistForm.reason" rows="3" class="crm-textarea" placeholder="填写欺诈风险、虚假单据、恶意骚扰等具体原因..." />
          </label>
        </div>
        <div class="modal-foot">
          <button type="button" class="crm-btn crm-btn-outline" @click="showAddBlacklistModal = false">取消</button>
          <button type="button" class="crm-btn crm-btn-danger" @click="confirmAddBlacklist">确认加入黑名单</button>
        </div>
      </div>
    </div>

    <!-- 弹窗 5：管理员邮箱验证码核验 · 解除黑名单 -->
    <div v-if="liftingTarget" class="modal-backdrop" @click.self="liftingTarget = null">
      <div class="crm-card modal-card" role="dialog" aria-modal="true" aria-label="管理员邮箱验证解除黑名单">
        <button type="button" class="crm-btn crm-btn-outline crm-btn-sm close-modal" @click="liftingTarget = null">
          <X :size="14" />
        </button>
        <div class="modal-head">
          <h3>
            解除黑名单：{{ liftingTarget.kind === 'company' ? liftingTarget.company.name : liftingTarget.record.companyName }}
          </h3>
          <p>解除黑名单属于高敏风控操作，必须通过管理员企业邮箱验证码核验后方可执行。</p>
        </div>
        <div class="modal-body" style="display: flex; flex-direction: column; gap: 12px; margin: 14px 0">
          <div class="admin-email-verify-box">
            <div class="aev-row">
              <span class="aev-label"><Mail :size="14" /> 管理员核验邮箱：<strong>{{ adminAccountForVerify?.email || 'allan.liu@sunshinescrap.com' }}</strong></span>
              <button type="button" class="crm-btn crm-btn-soft crm-btn-sm" @click="sendAdminLiftEmailCode">
                获取邮箱验证码
              </button>
            </div>
            <p v-if="liftEmailTicket" class="aev-sim tabular-nums">
              测试环境发往管理员邮箱的 6 位验证码：<strong>{{ liftEmailTicket.code }}</strong>（5 分钟内有效）
            </p>
          </div>

          <label class="field-item">
            <span>管理员邮箱 6 位验证码 *</span>
            <input
              v-model="liftEmailCodeInput"
              maxlength="6"
              inputmode="numeric"
              class="crm-input tabular-nums"
              placeholder="输入发往管理员邮箱的 6 位验证码"
            />
          </label>

          <label class="field-item">
            <span>解除原因与复核依据 *</span>
            <textarea v-model="liftReason" rows="3" class="crm-textarea" placeholder="填写解封复核依据与证明编号..." />
          </label>
        </div>
        <div class="modal-foot">
          <button type="button" class="crm-btn crm-btn-outline" @click="liftingTarget = null">取消</button>
          <button type="button" class="crm-btn crm-btn-primary" @click="confirmLiftBlacklist">验证并解除黑名单</button>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.rules-tab-wrap > form { display: contents; }
.rules-tab-wrap { display: flex; flex-direction: column; gap: 16px; }
.zone-switcher { padding: 10px; display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px; }
.zone-btn {
  display: flex; align-items: center; gap: 12px; padding: 12px 16px; border-radius: 10px;
  border: 1px solid #EAE6DF; background: #FAF9F6; text-align: left; cursor: pointer;
}
.zone-btn strong { display: block; font-size: 14px; color: #1C1917; }
.zone-btn span { display: block; margin-top: 2px; font-size: 12px; color: #78716C; }
.zone-btn.active { border-color: var(--crm-brand); background: #FFF5EC; }
.zone-btn.danger-zone.active { border-color: #e48b87; background: var(--crm-danger-soft); }

.dual-rules-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 16px; }
.rule-card, .blacklist-policy-card { padding: 20px 22px; }
.rc-head { display: flex; align-items: flex-start; justify-content: space-between; gap: 12px; flex-wrap: wrap; }
.rc-head h3 { font-size: 15.5px; color: #1C1917; display: flex; align-items: center; gap: 7px; }
.rc-desc { font-size: 12.5px; color: #78716C; line-height: 1.6; }
.mn-right { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }

.wl-table-list { display: flex; flex-direction: column; gap: 8px; }
.wl-row {
  display: flex; align-items: center; justify-content: space-between; gap: 10px;
  padding: 10px 12px; border-radius: 9px; background: #FAF9F6; border: 1px solid #EAE6DF;
}
.wl-row-main { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; font-size: 13px; color: #1C1917; }
.code-pill { font-family: var(--crm-font-mono); font-size: 11px; padding: 1px 6px; border-radius: 4px; background: #F2EFEA; color: #57534E; }
.wl-sub { font-size: 12px; color: #78716C; }
.empty-inline-box {
  padding: 18px; text-align: center; font-size: 12.5px; color: #78716C;
  border-radius: 9px; background: #FAF9F6; border: 1px dashed #D6D3CD;
}

.whitelist-pick-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; max-height: 300px; overflow-y: auto; }
.wl-pick-item {
  display: flex; align-items: center; gap: 8px; padding: 10px 12px; border-radius: 8px;
  border: 1px solid #EAE6DF; background: #FAF9F6; cursor: pointer;
}
.wl-pick-item.active { border-color: var(--crm-teal); background: var(--crm-teal-soft); }
.wl-pick-item span { display: flex; flex-direction: column; gap: 2px; min-width: 0; }
.wl-pick-item strong { font-size: 13px; color: #1C1917; }
.wl-pick-item small { font-size: 11px; color: #78716C; }

.switch-pill {
  display: inline-flex; align-items: center; gap: 6px; padding: 5px 11px; border-radius: 99px;
  background: #F5F2EC; border: 1px solid #E5E0D8; font-size: 12.5px; font-weight: 500; cursor: pointer;
}
.switch-pill.is-req { background: #FFF5EC; border-color: #F2D6BE; color: #C25311; }
.threshold-list { display: flex; flex-direction: column; gap: 10px; }
.threshold-list.is-dim { opacity: 0.55; }
.th-row { display: flex; align-items: center; justify-content: space-between; gap: 10px; font-size: 13px; color: #292524; }
.num-unit { display: inline-flex; align-items: center; gap: 6px; flex-shrink: 0; }
.num-input { width: 76px; height: 32px; text-align: center; }
.th-check { display: flex; align-items: center; gap: 7px; font-size: 12.5px; color: #57534E; cursor: pointer; }

.link-btn {
  border: 0; background: none; padding: 0; margin-left: 6px; display: inline-flex; align-items: center; gap: 4px;
  color: #D95C12; font-weight: 600; cursor: pointer;
}
.link-btn:hover { text-decoration: underline; }
.sub-code { margin-top: 3px; font-size: 11.5px; color: #78716C; }

.blacklist-premise-banner {
  padding: 16px 20px; display: flex; align-items: center; justify-content: space-between; gap: 16px; flex-wrap: wrap;
  background: #FEF7F6; border: 1px solid #F2C9C5;
}
.bp-left { display: flex; align-items: flex-start; gap: 12px; flex: 1; min-width: 280px; }
.bp-left strong { font-size: 14px; color: var(--crm-danger); }
.bp-left p { margin-top: 4px; font-size: 12.5px; color: #57534E; line-height: 1.6; }

.blk-search-box { position: relative; width: 280px; }
.blk-s-icon { position: absolute; left: 10px; top: 50%; transform: translateY(-50%); color: #A8A29E; }
.blk-s-input { width: 100%; padding-left: 30px; height: 34px; }
.blk-name { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; }
.reason-cell { max-width: 300px; font-size: 12.5px; line-height: 1.5; color: #292524; }

.domain-kw-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 16px; }
.dk-box { padding: 14px 16px; border-radius: 10px; background: #FAF9F6; border: 1px solid #EAE6DF; display: flex; flex-direction: column; gap: 10px; }
.dk-box h4 { font-size: 13.5px; color: #1C1917; }
.tag-list { display: flex; flex-wrap: wrap; gap: 6px; }
.danger-tag, .warn-tag {
  display: inline-flex; align-items: center; gap: 5px; padding: 3px 9px; border-radius: 99px; font-size: 12px;
}
.danger-tag { background: var(--crm-danger-soft); color: var(--crm-danger); border: 1px solid #f3ceca; }
.warn-tag { background: var(--crm-warning-soft); color: var(--crm-warning); border: 1px solid #eed7ae; }
.danger-tag button, .warn-tag button { border: 0; background: none; color: inherit; cursor: pointer; font-weight: 700; }
.add-inline { display: flex; gap: 8px; }
.add-inline .crm-input { flex: 1; height: 34px; }

.mode-switch-tabs {
  display: grid; grid-template-columns: repeat(2, 1fr); gap: 6px; margin-top: 12px;
  padding: 4px; border-radius: 9px; background: #F5F2EC;
}
.mode-switch-tabs button {
  border: 0; background: transparent; padding: 7px 10px; border-radius: 7px; font-size: 12.5px;
  color: #57534E; cursor: pointer; font-weight: 500;
}
.mode-switch-tabs button.active { background: #FFFFFF; color: #1C1917; font-weight: 600; box-shadow: 0 1px 3px rgba(0, 0, 0, 0.06); }

.admin-email-verify-box {
  padding: 12px 14px; border-radius: 9px; background: #FAF9F6; border: 1px solid #E5E0D8;
  display: flex; flex-direction: column; gap: 8px;
}
.aev-row { display: flex; align-items: center; justify-content: space-between; gap: 10px; flex-wrap: wrap; }
.aev-label { display: inline-flex; align-items: center; gap: 6px; font-size: 12.5px; color: #57534E; }
.aev-label strong { color: #1C1917; }
.aev-sim { margin: 0; padding: 6px 10px; border-radius: 6px; background: var(--crm-teal-soft); color: var(--crm-teal); font-size: 12px; }

.modal-backdrop { position: fixed; inset: 0; z-index: 95; background: var(--crm-overlay); display: flex; align-items: center; justify-content: center; padding: 20px; }
.modal-card { position: relative; width: min(560px, 100%); max-height: 90vh; overflow-y: auto; padding: 22px 24px; }
.close-modal { position: absolute; right: 16px; top: 16px; }
.modal-head h3 { font-size: 16px; color: #1C1917; padding-right: 32px; }
.modal-head p { margin-top: 4px; font-size: 12.5px; color: #78716C; }
.form-grid-2 { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px; }
.field-item { display: flex; flex-direction: column; gap: 5px; font-size: 12.5px; color: #57534E; }
.field-item.full-span { grid-column: 1 / -1; }
.modal-foot { display: flex; justify-content: flex-end; gap: 8px; }

@media (max-width: 960px) {
  .dual-rules-grid, .domain-kw-grid, .zone-switcher, .whitelist-pick-grid { grid-template-columns: minmax(0, 1fr); }
}
</style>
