<script setup lang="ts">
import { computed, reactive, ref } from 'vue'
import {
  AlertTriangle,
  Ban,
  Clock,
  Edit3,
  ExternalLink,
  Plus,
  RotateCcw,
  Save,
  Search,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  Unlock,
  UserCheck,
  X,
} from 'lucide-vue-next'
import type { CompanyAccount, SharedLeadSummary } from '../../../shared/types'
import { formatNowTimestamp, notifyToast, useCrmStore } from '../../../shared/crmSharedStore'
import type { CustomRecycleRule, ManualBlacklistRecord } from '../adminTypes'
import { canAccountPerform, useAdminState } from '../useAdminState'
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

// 有权限人员（管理员或被授予 07-6-1 创建/编辑权限的账号）可创建和维护回收规则
const canEditRecycle = computed(() => {
  const uid = store.currentUser.value.id
  return (
    isCurrentUserAdmin() ||
    canAccountPerform(uid, '07-6-1', 'canEdit') ||
    canAccountPerform(uid, '07-6-1', 'canCreate')
  )
})

function requireRecyclePermission(actionLabel: string): boolean {
  if (canEditRecycle.value) return true
  notifyToast(`当前账号（${store.currentUser.value.name}）没有「${actionLabel}」权限，请联系管理员授权！`, 'warning')
  return false
}

const draft = reactive({
  ...adminState.recycleRules,
  exemptSyncAnomalyRecords: true,
  whitelistAccountIds: [...(adminState.recycleRules.whitelistAccountIds || [])],
  poolClaimLimit: { ...adminState.recycleRules.poolClaimLimit },
})
const form = ref<HTMLFormElement | null>(null)

function toggleWhitelistAccount(accountId: string) {
  if (!requireRecyclePermission('设置回收白名单账号')) return
  const idx = draft.whitelistAccountIds.indexOf(accountId)
  if (idx >= 0) draft.whitelistAccountIds.splice(idx, 1)
  else draft.whitelistAccountIds.push(accountId)
}

const whitelistAccountNames = computed(() => {
  const ids = new Set(adminState.recycleRules.whitelistAccountIds || [])
  return new Set(adminState.accounts.filter((a) => ids.has(a.id)).map((a) => a.name))
})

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
  if (!requireRecyclePermission('创建回收规则')) return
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
  if (!requireRecyclePermission('保存回收规则')) return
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
      summary: `更新回收规则「${target.name}」（${target.targetEntity === 'company' ? '客户回公海' : '线索回总库'}：${target.noFirstContactDays}天未首联 / ${target.noContactDays}天未联系）`,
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
  if (!requireRecyclePermission('删除回收规则')) return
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

function daysSinceDateStr(dateStr: string | null): number | null {
  if (!dateStr) return null
  const clean = dateStr.slice(0, 10)
  if (!/^\d{4}-\d{2}-\d{2}$/.test(clean)) return null
  const [y, m, d] = clean.split('-').map(Number)
  const targetUtc = Date.UTC(y, m - 1, d)
  const now = new Date()
  const nowUtc = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate())
  const refUtc = Math.max(nowUtc, Date.UTC(2026, 11, 24))
  return Math.max(0, Math.round((refUtc - targetUtc) / 86400000))
}

const companyRecycleInspection = computed(() => {
  const rules = adminState.recycleRules
  const isPausedByMeeting = rules.meetingExecutionMode === 'remind_only_paused'
  return store.state.companies
    .filter((c) => !c.isBlacklisted && c.ownerName !== null)
    .map((c) => {
      const createdDays = daysSinceDateStr(c.createdAt) ?? 0
      const daysNoContact = daysSinceDateStr(c.lastContactAt) ?? createdDays
      const daysNoEffective = daysSinceDateStr(c.lastEffectiveCommAt) ?? createdDays
      const hasOpenTask = store.state.tasks.some(
        (t) => t.targetType === 'company' && t.targetId === c.id && t.status !== 'completed'
      )
      const isPaidInTerm =
        c.membershipState === '付费在期·尚未续签' || c.membershipState === '付费在期·已续签'
      const isPendingFirstOverdue =
        (c.followUpCount === 0 || c.followUpStage === 'pending_first') &&
        daysNoContact >= rules.customerNoFirstContactDays
      const isDisputed = Boolean(c.currentObstacle && /争议|复核|投诉/.test(c.currentObstacle))
      const inAccountWhitelist = Boolean(c.ownerName && whitelistAccountNames.value.has(c.ownerName))

      const overThreshold =
        rules.customerRecycleEnabled &&
        (isPendingFirstOverdue ||
          daysNoContact >= rules.customerNoContactDays ||
          daysNoEffective >= rules.customerNoEffectiveCommDays)

      let exemptReason = ''
      if (inAccountWhitelist) {
        exemptReason = `账号白名单豁免（${c.ownerName}）`
      } else if (!rules.customerRecycleEnabled) {
        exemptReason = '客户回收规则已暂停'
      } else if (c.syncStatus === 'anomaly') {
        exemptReason = '同步异常保护 (syncStatus=anomaly)'
      } else if (rules.exemptActivePaidMembers && isPaidInTerm) {
        exemptReason = `在期付费会员豁免 (${c.currentTier})`
      } else if (rules.exemptWithOpenTaskSchedule && hasOpenTask) {
        exemptReason = '已有未结回访日程豁免'
      } else if (rules.exemptDisputePendingReview && isDisputed) {
        exemptReason = '争议复核保护'
      }

      return {
        company: c,
        daysNoContact,
        daysNoEffective,
        overThreshold,
        remaining: Math.min(
          rules.customerNoContactDays - daysNoContact,
          rules.customerNoEffectiveCommDays - daysNoEffective,
          c.followUpCount === 0 || c.followUpStage === 'pending_first' ? rules.customerNoFirstContactDays - daysNoContact : Infinity
        ),
        exemptReason,
        isPausedByMeeting,
        canAutoRelease: overThreshold && !exemptReason && !isPausedByMeeting,
      }
    })
})

const privateLeadsInspection = computed(() => {
  const rules = adminState.recycleRules
  const isPausedByMeeting = rules.meetingExecutionMode === 'remind_only_paused'
  return store.state.leads
    .filter((l) => l.ownerName !== null && !l.convertedCompanyId)
    .map((l) => {
      const daysHeld = daysSinceDateStr(l.createdAt) ?? 0
      const hasOpenTask = store.state.tasks.some(
        (t) => t.targetType === 'lead' && t.targetId === l.id && t.status !== 'completed'
      )
      const inAccountWhitelist = Boolean(l.ownerName && whitelistAccountNames.value.has(l.ownerName))
      const history = l as SharedLeadSummary & { lastContactAt?: string | null; claimedAt?: string }
      const contacted = Boolean(history.lastContactAt)
      const elapsed = daysSinceDateStr(history.lastContactAt ?? history.claimedAt ?? l.createdAt)
      const limit = contacted ? rules.leadNoFollowUpDays : rules.leadNoFirstContactDays
      const remaining = elapsed === null ? null : limit - elapsed
      const unknown = history.lastContactAt === undefined || elapsed === null
      const protectedLead = inAccountWhitelist || hasOpenTask || !rules.leadRecycleEnabled
      return {
        lead: l,
        daysHeld,
        hasOpenTask,
        inAccountWhitelist,
        unknown,
        remaining,
        contacted,
        isPausedByMeeting,
        shouldReturnToLeadPool: !protectedLead && !unknown && remaining !== null && remaining <= 0 && !isPausedByMeeting,
      }
    })
})

// ==================== 手动移入公海（必填移入原因） ====================
const manualPoolTarget = ref<{ type: 'company' | 'lead'; company?: CompanyAccount; lead?: SharedLeadSummary } | null>(null)
const manualPoolReason = ref('')
const quickPoolReasons = [
  '客户长期无回应，释放给其他业务同事跟进',
  '客户当前暂无采购/合作意向，暂退回公海沉淀',
  '业务区域或主营品类调整，移回公海重新分配',
  '联系信息失联待二次清洗',
]

function openManualPoolModal(target: { type: 'company' | 'lead'; company?: CompanyAccount; lead?: SharedLeadSummary }) {
  if (!requireRecyclePermission('手动移入公海')) return
  manualPoolTarget.value = target
  manualPoolReason.value = ''
}

function confirmManualReleaseToPool() {
  if (!requireRecyclePermission('手动移入公海')) return
  const target = manualPoolTarget.value
  if (!target) return
  const reason = manualPoolReason.value.trim()
  if (!reason) {
    notifyToast('手动移入公海必须填写移入原因！', 'warning')
    return
  }

  if (target.type === 'company' && target.company) {
    const comp = target.company
    const prevOwner = comp.ownerName || '未知'
    comp.ownerName = null
    comp.department = '公海池（国际业务授权可见）'
    comp.followUpStage = 'public_pool'

    store.state.tasks.forEach((t) => {
      if (t.targetType === 'company' && t.targetId === comp.id && t.status !== 'completed') {
        t.status = 'completed'
        t.note = `${t.note} | [手动移入公海：${reason}]`
      }
    })

    store.state.timelineEvents.unshift({
      id: `tl-pool-${Date.now()}`,
      companyId: comp.id,
      occurredAt: formatNowTimestamp(),
      category: 'org_merge',
      direction: 'system',
      actor: store.currentUser.value.name,
      title: '手动移入公司公海池',
      summary: `原负责人：${prevOwner} · 移入原因：${reason}`,
    })

    appendAuditLog({
      moduleCode: '07 平台管理 / 06 公司客户',
      actionCategory: '客户回收规则',
      actionType: '认领/退回公海',
      riskLevel: 'sensitive',
      targetLabel: `${comp.name} (${comp.companyCode})`,
      summary: `手动将客户「${comp.name}」从 ${prevOwner} 移入公海池，移入原因：${reason}`,
      beforeSnapshot: `ownerName = ${prevOwner}`,
      afterSnapshot: `ownerName = null (公海) · 原因=${reason}`,
    })

    store.pushBusEvent(
      '07 平台管理',
      '06 公司客户 (公海池)',
      store.currentUser.value.name,
      `手动将「${comp.name}」移入公海（原因：${reason}）`
    )
    notifyToast(`已将「${comp.name}」移入【06 客户公海】并记录移入原因！`)
  } else if (target.type === 'lead' && target.lead) {
    const lead = target.lead
    const prevOwner = lead.ownerName || '未知'
    lead.ownerName = null
    appendAuditLog({
      moduleCode: '07 平台管理 / 05 线索库',
      actionCategory: '客户回收规则',
      actionType: '认领/退回公海',
      riskLevel: 'normal',
      targetLabel: `${lead.name} (${lead.leadCode})`,
      summary: `手动将线索「${lead.name}（${lead.companyName}）」从 ${prevOwner} 移回总线索库，移入原因：${reason}`,
      beforeSnapshot: `ownerName = ${prevOwner}`,
      afterSnapshot: `ownerName = null (总线索库) · 原因=${reason}`,
    })
    store.pushBusEvent(
      '07 平台管理',
      '05 线索库 (总线索库)',
      store.currentUser.value.name,
      `手动将线索「${lead.name}」移回总线索库（原因：${reason}）`
    )
    notifyToast(`已将线索「${lead.name}」移回【05 总线索库】并记录原因！`)
  }

  manualPoolTarget.value = null
}

function saveRecycleRules() {
  if (!requireRecyclePermission('保存回收规则与公海限制')) return
  if (!form.value?.reportValidity()) return
  Object.assign(adminState.recycleRules, {
    ...draft,
    exemptSyncAnomalyRecords: true,
    whitelistAccountIds: [...draft.whitelistAccountIds],
    poolClaimLimit: { ...draft.poolClaimLimit },
  })
  adminState.recycleRules.updatedAt = formatNowTimestamp()
  adminState.recycleRules.updatedBy = store.currentUser.value.name
  const r = adminState.recycleRules

  appendAuditLog({
    actionCategory: '客户回收规则',
    actionType: '系统与AI配置',
    riskLevel: 'sensitive',
    targetLabel: '回收规则、白名单与公海领取限制',
    summary: `保存回收配置：白名单账号 ${r.whitelistAccountIds.length} 人；公海领取限制=${r.poolClaimLimit.enabled ? `每日限${r.poolClaimLimit.maxClaimPerDay}次/上限${r.poolClaimLimit.maxPrivateCustomers}家/冷却${r.poolClaimLimit.cooldownDaysAfterReturn}天` : '无限制'}`,
  })

  store.pushBusEvent(
    '07 平台管理',
    '05 线索库 / 06 公司客户',
    store.currentUser.value.name,
    `更新回收规则、账号白名单（${r.whitelistAccountIds.length}人）与公海领取限制`
  )
  notifyToast('回收规则、账号白名单与公海领取限制已保存生效！')
}

// ================== 独立黑名单管理专区 ==================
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
  () => store.state.companies.filter((c) => c.isBlacklisted).length + (adminState.blacklistPolicy.manualBlacklistRecords?.length || 0)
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

// 添加黑名单弹窗（支持：选择现有客户加入 / 手工录入外部企业或邮箱加入）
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
    comp.isBlacklisted = true
    comp.blacklistReason = reason
    comp.blacklistApprovedBy = store.currentUser.value.name
    comp.followUpStage = 'closed'

    // 同步清理该公司在线索库中的关联线索（大前提：黑名单客户不在线索与客户列表显示，仅在客户查重可搜到）
    store.state.leads = store.state.leads.filter(
      (l) => l.convertedCompanyId !== comp.id && l.companyName.toLowerCase() !== comp.name.toLowerCase()
    )

    let frozenTasks = 0
    store.state.tasks.forEach((t) => {
      if (t.targetType === 'company' && t.targetId === comp.id && t.status !== 'completed') {
        t.status = 'completed'
        t.note = `${t.note} | [列入黑名单自动终止待办]`
        frozenTasks += 1
      }
    })

    store.state.timelineEvents.unshift({
      id: `tl-blk-${Date.now()}`,
      companyId: comp.id,
      occurredAt: formatNowTimestamp(),
      category: 'org_merge',
      direction: 'system',
      actor: store.currentUser.value.name,
      title: '加入黑名单（从线索与客户列表隐藏，仅查重可见）',
      summary: `原因：${reason} · 操作人：${store.currentUser.value.name}（同步终止 ${frozenTasks} 条未结任务）`,
    })

    appendAuditLog({
      moduleCode: '07 平台管理 / 06 公司客户',
      actionCategory: '黑名单风控加解锁',
      actionType: '黑名单风控',
      riskLevel: 'critical',
      targetLabel: `${comp.name} (${comp.companyCode})`,
      summary: `将客户「${comp.name}」加入黑名单（原因：${reason}），已从线索及客户列表隐藏，仅客户查重可命中`,
    })

    store.pushBusEvent(
      '07 平台管理',
      '04 客户查重 / 05 线索库 / 06 公司客户',
      store.currentUser.value.name,
      `将「${comp.name}」加入黑名单：线索与客户列表隐藏，查重保留命中`
    )
    notifyToast(`已将「${comp.name}」加入黑名单！该客户已从线索/客户列表隐藏，在客户查重中仍可搜到。`, 'warning')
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
    const rec: ManualBlacklistRecord = {
      id: `mblk-${Date.now()}`,
      companyName: name,
      contactInfo: contact || '未登记邮箱/域名',
      country: blacklistForm.manualCountry.trim() || '境外',
      reason,
      addedBy: store.currentUser.value.name,
      addedAt: formatNowTimestamp(),
    }
    adminState.blacklistPolicy.manualBlacklistRecords.unshift(rec)
    // 如果填写了邮箱或域名，自动同步写入禁联域名库
    const domainMatch = contact.match(/@([a-zA-Z0-9.-]+\.[a-zA-Z]{2,})/)
    const dom = domainMatch ? domainMatch[1].toLowerCase() : (/^[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/.test(contact) ? contact.toLowerCase() : '')
    if (dom && !adminState.blacklistPolicy.blockedDomains.includes(dom)) {
      adminState.blacklistPolicy.blockedDomains.push(dom)
    }
    appendAuditLog({
      moduleCode: '07 平台管理',
      actionCategory: '黑名单风控加解锁',
      actionType: '黑名单风控',
      riskLevel: 'critical',
      targetLabel: name,
      summary: `手工添加外部黑名单「${name}」（${contact || '无邮箱'} · 原因：${reason}）`,
    })
    notifyToast(`已添加「${name}」至黑名单列表！`)
  }
  showAddBlacklistModal.value = false
}

function removeManualBlacklist(rec: ManualBlacklistRecord) {
  if (!requireAdminAction('移出黑名单')) return
  adminState.blacklistPolicy.manualBlacklistRecords = (adminState.blacklistPolicy.manualBlacklistRecords || []).filter(
    (x) => x.id !== rec.id
  )
  appendAuditLog({
    actionCategory: '黑名单风控加解锁',
    actionType: '黑名单风控',
    riskLevel: 'sensitive',
    targetLabel: rec.companyName,
    summary: `将「${rec.companyName}」移出黑名单列表`,
  })
  notifyToast(`已将「${rec.companyName}」移出黑名单`, 'info')
}

const liftingCompany = ref<CompanyAccount | null>(null)
const liftReason = ref('')

function openLiftModal(comp: CompanyAccount) {
  if (!isCurrentUserAdmin()) {
    notifyToast('解除黑名单限制仅限系统管理员操作！', 'warning')
    return
  }
  liftReason.value = ''
  liftingCompany.value = comp
}

function confirmLiftBlacklist() {
  if (!requireAdminAction('解除黑名单')) return
  const comp = liftingCompany.value
  if (!comp) return
  if (!liftReason.value.trim()) {
    notifyToast('请填写解除黑名单复核依据', 'warning')
    return
  }

  comp.isBlacklisted = false
  comp.followUpStage = comp.ownerName ? 'paused' : 'public_pool'
  const prevReason = comp.blacklistReason || '历史黑名单记录'
  comp.blacklistReason = undefined

  store.state.timelineEvents.unshift({
    id: `tl-unblk-${Date.now()}`,
    companyId: comp.id,
    occurredAt: formatNowTimestamp(),
    category: 'org_merge',
    direction: 'system',
    actor: store.currentUser.value.name,
    title: '管理员解除黑名单限制',
    summary: `解封依据：${liftReason.value.trim()}（原原因：${prevReason}）`,
  })

  appendAuditLog({
    moduleCode: '07 平台管理 / 06 公司客户',
    actionCategory: '黑名单风控加解锁',
    actionType: '黑名单风控',
    riskLevel: 'critical',
    targetLabel: `${comp.name} (${comp.companyCode})`,
    summary: `解除「${comp.name}」黑名单限制：${liftReason.value.trim()}`,
    beforeSnapshot: `isBlacklisted = true (${prevReason})`,
    afterSnapshot: `isBlacklisted = false · 恢复至 ${comp.followUpStage}`,
  })

  notifyToast(`已解除「${comp.name}」黑名单限制！`)
  liftingCompany.value = null
}

useModalEsc([
  () => {
    if (manualPoolTarget.value) {
      manualPoolTarget.value = null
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
    if (liftingCompany.value) {
      liftingCompany.value = null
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
          <span>创建回收规则 · 账号白名单 · 公海领取限制 · 手动移入填原因</span>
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

    <!-- ==================== 专区 A：回收规则、白名单与公海领取限制 ==================== -->
    <form v-if="subZone === 'recycle_rules'" ref="form" @submit.prevent="saveRecycleRules">
      <!-- 1. 自定义回收规则列表（有权限人员可创建/编辑/启停/删除） -->
      <section class="crm-card rule-card">
        <div class="rc-head">
          <div>
            <h3>
              <Clock :size="17" />
              回收规则配置（共 {{ adminState.recycleRules.customRules.length }} 条规则）
            </h3>
            <p class="rc-desc" style="margin: 4px 0 0">
              有权限人员可按公司客户或个人线索分别创建回收规则；满足超期条件且不在白名单/豁免范围内的客户将移入公海，线索移回总线索库。
            </p>
          </div>
          <div class="mn-right">
            <button type="button" class="crm-btn crm-btn-outline" :disabled="!canEditRecycle" @click="openCreateRuleModal">
              <Plus :size="15" />
              创建回收规则
            </button>
            <button type="submit" class="crm-btn crm-btn-primary" :disabled="!canEditRecycle">
              <Save :size="15" />
              保存全局规则与限制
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
                    <button type="button" class="crm-btn crm-btn-danger crm-btn-sm" :disabled="!canEditRecycle" @click="deleteCustomRule(rule)">
                      <Trash2 :size="12" /> 删除
                    </button>
                  </div>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      <!-- 2. 账号白名单 + 公海领取限制条件（双栏并排） -->
      <div class="dual-rules-grid">
        <!-- 左：免回收账号白名单 -->
        <section class="crm-card rule-card">
          <div class="rc-head">
            <div>
              <h3>
                <UserCheck :size="17" style="color: var(--crm-teal)" />
                免回收账号白名单（已选 {{ draft.whitelistAccountIds.length }} 人）
              </h3>
              <p class="rc-desc" style="margin: 4px 0 10px">
                勾选加入白名单的成员账号，其名下所有公司客户与个人线索均<strong>不受自动回收规则约束</strong>，不会因超期被系统移入公海。
              </p>
            </div>
          </div>

          <div class="whitelist-grid">
            <label
              v-for="acc in adminState.accounts"
              :key="acc.id"
              class="wl-item"
              :class="{ active: draft.whitelistAccountIds.includes(acc.id) }"
            >
              <input
                type="checkbox"
                :checked="draft.whitelistAccountIds.includes(acc.id)"
                :disabled="!canEditRecycle"
                @change="toggleWhitelistAccount(acc.id)"
              />
              <span>
                <strong>{{ acc.name }}</strong>
                <small>{{ acc.department }} · {{ acc.roleLabel }}</small>
              </span>
              <em v-if="draft.whitelistAccountIds.includes(acc.id)" class="wl-tag">白名单</em>
            </label>
          </div>
        </section>

        <!-- 右：公海领取限制规则 -->
        <section class="crm-card rule-card">
          <div class="rc-head">
            <div>
              <h3>
                <ShieldCheck :size="17" style="color: var(--crm-brand)" />
                公海领取限制条件
              </h3>
              <p class="rc-desc" style="margin: 4px 0 10px">
                配置成员从公海池领取客户/线索是否存在数量、冷却期与岗位限制；关闭总开关则表示公海领取无限制。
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
            <label class="th-check">
              <input :checked="true" disabled type="checkbox" />
              <span><strong>手动移入公海强制填写移入原因</strong>（记入客户 360 时间线与系统日志）</span>
            </label>
          </div>
        </section>
      </div>

      <!-- 3. 默认兜底阈值 + 豁免保护 + 实时扫描与手动移入公海（必填原因） -->
      <section class="crm-card rule-card">
        <div class="rc-head">
          <div>
            <h3>在库私海客户 / 线索实时扫描 & 手动移入公海</h3>
            <p class="rc-desc" style="margin: 4px 0 0">
              自动核验白名单账号与付费/日程豁免条件；点击「移入公海 / 移回总线索库」手动移入时须填写移入原因。
            </p>
          </div>
          <div class="exempt-inline">
            <label><input v-model="draft.exemptActivePaidMembers" type="checkbox" :disabled="!canEditRecycle" /> 在期付费会员豁免</label>
            <label><input v-model="draft.exemptWithOpenTaskSchedule" type="checkbox" :disabled="!canEditRecycle" /> 未结回访日程豁免</label>
            <label><input v-model="draft.exemptDisputePendingReview" type="checkbox" :disabled="!canEditRecycle" /> 争议复核保护</label>
          </div>
        </div>

        <div class="crm-table-wrap" style="margin-top: 14px">
          <table class="crm-table">
            <thead>
              <tr>
                <th>对象类型 & 名称</th>
                <th>当前负责人</th>
                <th>距上次联系 / 有效回复</th>
                <th>回收规则扫描状态</th>
                <th>手动移入操作</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="item in companyRecycleInspection" :key="item.company.id">
                <td>
                  <span class="crm-badge crm-badge-brand">公司客户</span>
                  <button type="button" class="link-btn" @click="store.openCompanyDrawer(item.company.id)">
                    {{ item.company.name }}
                    <ExternalLink :size="12" />
                  </button>
                </td>
                <td>{{ item.company.ownerName }}</td>
                <td class="tabular-nums">
                  <span v-if="item.company.syncStatus === 'anomaly'">未知 · 同步异常</span>
                  <template v-else>未联系 {{ item.daysNoContact }} 天 · 无实质回复 {{ item.daysNoEffective }} 天</template>
                </td>
                <td>
                  <span v-if="item.exemptReason" class="crm-badge crm-badge-teal">
                    {{ item.exemptReason }}
                  </span>
                  <span v-else-if="item.canAutoRelease" class="crm-badge crm-badge-warning">
                    已达超期阈值 · 可移入公海
                  </span>
                  <span v-else-if="item.remaining <= adminState.recycleRules.customerWarnBeforeDays" class="crm-badge crm-badge-info">
                    距到期 {{ item.remaining }} 天
                  </span>
                  <span v-else class="crm-badge crm-badge-neutral">正常活跃跟进中</span>
                </td>
                <td>
                  <button
                    class="crm-btn crm-btn-outline crm-btn-sm"
                    type="button"
                    :disabled="!canEditRecycle"
                    @click="openManualPoolModal({ type: 'company', company: item.company })"
                  >
                    <RotateCcw :size="13" />
                    手动移入公海
                  </button>
                </td>
              </tr>

              <tr v-for="lItem in privateLeadsInspection" :key="lItem.lead.id">
                <td>
                  <span class="crm-badge crm-badge-info">个人线索</span>
                  <strong style="margin-left: 6px">{{ lItem.lead.name }}</strong>
                  <span class="muted-company">（{{ lItem.lead.companyName }}）</span>
                </td>
                <td>{{ lItem.lead.ownerName }}</td>
                <td class="tabular-nums">建档跟进已 {{ lItem.daysHeld }} 天</td>
                <td>
                  <span v-if="lItem.inAccountWhitelist" class="crm-badge crm-badge-teal">
                    账号白名单豁免（{{ lItem.lead.ownerName }}）
                  </span>
                  <span v-else-if="lItem.hasOpenTask" class="crm-badge crm-badge-teal">未结首联日程保护</span>
                  <span v-else-if="lItem.shouldReturnToLeadPool" class="crm-badge crm-badge-warning">超期 · 可移回总线索库</span>
                  <span v-else class="crm-badge crm-badge-neutral">正常跟进保护期内</span>
                </td>
                <td>
                  <button
                    class="crm-btn crm-btn-outline crm-btn-sm"
                    type="button"
                    :disabled="!canEditRecycle"
                    @click="openManualPoolModal({ type: 'lead', lead: lItem.lead })"
                  >
                    <RotateCcw :size="13" />
                    手动移回总库
                  </button>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>
    </form>

    <!-- ==================== 专区 B：独立黑名单管理中心 ==================== -->
    <template v-else>
      <!-- 黑名单核心大前提说明横幅 -->
      <section class="crm-card blacklist-premise-banner">
        <div class="bp-left">
          <ShieldAlert :size="20" style="color: var(--crm-danger); flex-shrink: 0" />
          <div>
            <strong>黑名单生效大前提（全平台统一拦截准则）</strong>
            <p>
              凡处于黑名单中的客户或线索，将<strong>自动从「05 线索库」与「06 公司客户」常规列表中隐藏移除</strong>，且拦截群发、认领与派单；但在<strong>「04 客户查重」中仍可精准搜索命中</strong>并高亮提示【黑名单禁联】，防止重复建档与误联。
            </p>
          </div>
        </div>
        <button type="button" class="crm-btn crm-btn-danger" @click="openAddBlacklistModal">
          <Plus :size="15" />
          添加黑名单
        </button>
      </section>

      <!-- 黑名单主列表 -->
      <section class="crm-card rule-card">
        <div class="rc-head" style="margin-bottom: 12px">
          <div>
            <h3>黑名单列表（共 {{ totalBlacklistCount }} 条）</h3>
            <p class="rc-desc" style="margin: 4px 0 0">
              包含从客户库拉黑的企业与手工录入的外部禁联名单；点击企业名称可滑出 360 档案核查历史记录，解除黑名单仅限管理员操作。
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
                  <div class="sub-code tabular-nums">{{ comp.companyCode }} · {{ comp.website }}</div>
                </td>
                <td><span class="crm-badge crm-badge-neutral">库内客户拉黑</span></td>
                <td>{{ comp.country }}</td>
                <td class="reason-cell">{{ comp.blacklistReason || '涉嫌虚假单据风控封禁' }}</td>
                <td>{{ comp.blacklistApprovedBy || '管理员风控' }}</td>
                <td>
                  <button type="button" class="crm-btn crm-btn-outline crm-btn-sm" @click="openLiftModal(comp)">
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
                  <button type="button" class="crm-btn crm-btn-outline crm-btn-sm" @click="removeManualBlacklist(rec)">
                    <Unlock :size="13" />
                    移出黑名单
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

      <!-- 禁联域名与风控特征词辅助配置 -->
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

    <!-- 弹窗 1：创建 / 编辑回收规则 -->
    <div v-if="showRuleModal" class="modal-backdrop" @click.self="showRuleModal = false">
      <div class="crm-card modal-card" role="dialog" aria-modal="true" aria-label="回收规则配置">
        <button type="button" class="crm-btn crm-btn-outline crm-btn-sm close-modal" @click="showRuleModal = false">
          <X :size="14" />
        </button>
        <div class="modal-head">
          <h3>{{ editingRuleId ? '编辑回收规则' : '创建新回收规则' }}</h3>
          <p>按客户或线索维度自定义超期回收条件；处于账号白名单中的成员不受此规则影响。</p>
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

    <!-- 弹窗 2：手动移入公海 / 总线索库（必须填写移入原因） -->
    <div v-if="manualPoolTarget" class="modal-backdrop" @click.self="manualPoolTarget = null">
      <div class="crm-card modal-card" role="dialog" aria-modal="true" aria-label="手动移入公海原因">
        <button type="button" class="crm-btn crm-btn-outline crm-btn-sm close-modal" @click="manualPoolTarget = null">
          <X :size="14" />
        </button>
        <div class="modal-head">
          <h3>
            手动移入{{ manualPoolTarget.type === 'company' ? '客户公海' : '总线索库' }}：
            {{ manualPoolTarget.type === 'company' ? manualPoolTarget.company?.name : manualPoolTarget.lead?.name }}
          </h3>
          <p>手动移入公海必须填写移入原因，原因将永久同步至客户 360 时间线与系统日志。</p>
        </div>
        <div class="modal-body" style="display: flex; flex-direction: column; gap: 10px; margin: 14px 0">
          <div class="quick-reason-tags">
            <button
              v-for="qr in quickPoolReasons"
              :key="qr"
              type="button"
              class="qr-chip"
              @click="manualPoolReason = qr"
            >
              {{ qr }}
            </button>
          </div>
          <label class="field-item">
            <span>移入原因（必填） *</span>
            <textarea
              v-model="manualPoolReason"
              rows="3"
              class="crm-textarea"
              placeholder="请填写将此客户/线索手动移入公海的具体原因..."
            />
          </label>
        </div>
        <div class="modal-foot">
          <button type="button" class="crm-btn crm-btn-outline" @click="manualPoolTarget = null">取消</button>
          <button type="button" class="crm-btn crm-btn-primary" @click="confirmManualReleaseToPool">确认移入并记录原因</button>
        </div>
      </div>
    </div>

    <!-- 弹窗 3：添加黑名单（支持选库内客户 或 直接录入外部对象） -->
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

    <!-- 弹窗 4：管理员解除黑名单 -->
    <div v-if="liftingCompany" class="modal-backdrop" @click.self="liftingCompany = null">
      <div class="crm-card modal-card" role="dialog" aria-modal="true" aria-label="解除黑名单">
        <button type="button" class="crm-btn crm-btn-outline crm-btn-sm close-modal" @click="liftingCompany = null">
          <X :size="14" />
        </button>
        <div class="modal-head">
          <h3>解除黑名单：{{ liftingCompany.name }}</h3>
          <p>解除后该企业将恢复在客户列表中展示，解封记录将写入系统日志。</p>
        </div>
        <div class="modal-body" style="margin: 14px 0">
          <label class="field-item">
            <span>解除原因与复核依据 *</span>
            <textarea v-model="liftReason" rows="3" class="crm-textarea" placeholder="填写核实依据..." />
          </label>
        </div>
        <div class="modal-foot">
          <button type="button" class="crm-btn crm-btn-outline" @click="liftingCompany = null">取消</button>
          <button type="button" class="crm-btn crm-btn-primary" @click="confirmLiftBlacklist">确认解除</button>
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

.whitelist-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; }
.wl-item {
  display: flex; align-items: center; gap: 8px; padding: 9px 11px; border-radius: 8px;
  border: 1px solid #EAE6DF; background: #FAF9F6; cursor: pointer; font-size: 12px;
}
.wl-item.active { border-color: var(--crm-teal); background: var(--crm-teal-soft); }
.wl-item span { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 1px; }
.wl-item strong { color: #1C1917; font-size: 13px; }
.wl-item small { color: #78716C; font-size: 11px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.wl-tag { font-style: normal; font-size: 10.5px; padding: 1px 6px; border-radius: 4px; background: var(--crm-teal); color: #fff; }

.switch-pill {
  display: inline-flex; align-items: center; gap: 6px; padding: 5px 11px; border-radius: 99px;
  background: #F5F2EC; border: 1px solid #E5E0D8; font-size: 12.5px; font-weight: 500; cursor: pointer;
}
.threshold-list { display: flex; flex-direction: column; gap: 10px; }
.threshold-list.is-dim { opacity: 0.55; }
.th-row { display: flex; align-items: center; justify-content: space-between; gap: 10px; font-size: 13px; color: #292524; }
.num-unit { display: inline-flex; align-items: center; gap: 6px; flex-shrink: 0; }
.num-input { width: 76px; height: 32px; text-align: center; }
.th-check { display: flex; align-items: center; gap: 7px; font-size: 12.5px; color: #57534E; cursor: pointer; }
.exempt-inline { display: flex; align-items: center; gap: 12px; flex-wrap: wrap; font-size: 12.5px; color: #57534E; }
.exempt-inline label { display: inline-flex; align-items: center; gap: 5px; cursor: pointer; }

.link-btn {
  border: 0; background: none; padding: 0; margin-left: 6px; display: inline-flex; align-items: center; gap: 4px;
  color: #D95C12; font-weight: 600; cursor: pointer;
}
.link-btn:hover { text-decoration: underline; }
.muted-company { color: #78716C; font-size: 12px; }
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

.quick-reason-tags { display: flex; flex-wrap: wrap; gap: 6px; }
.qr-chip {
  border: 1px solid #E5E0D8; background: #FAF9F6; color: #57534E; font-size: 11.5px;
  padding: 4px 9px; border-radius: 99px; cursor: pointer;
}
.qr-chip:hover { border-color: var(--crm-brand); color: #D95C12; background: #FFF5EC; }

.mode-switch-tabs {
  display: grid; grid-template-columns: repeat(2, 1fr); gap: 6px; margin-top: 12px;
  padding: 4px; border-radius: 9px; background: #F5F2EC;
}
.mode-switch-tabs button {
  border: 0; background: transparent; padding: 7px 10px; border-radius: 7px; font-size: 12.5px;
  color: #57534E; cursor: pointer; font-weight: 500;
}
.mode-switch-tabs button.active { background: #FFFFFF; color: #1C1917; font-weight: 600; box-shadow: 0 1px 3px rgba(0, 0, 0, 0.06); }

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
  .dual-rules-grid, .domain-kw-grid, .zone-switcher { grid-template-columns: minmax(0, 1fr); }
}
</style>
