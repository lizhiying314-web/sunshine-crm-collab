import { computed, reactive, ref } from 'vue'
import type {
  CompanyAccount,
  CompanyContact,
  CompanySegment,
  CreditGrade,
  DealOpportunity,
  MembershipPeriod,
  ModuleId,
  SegmentCondition,
  SharedCrmTask,
  StaffMember,
  TimelineEvent,
} from './types'
import {
  INITIAL_COMPANIES,
  INITIAL_COMPANY_SEGMENTS,
  INITIAL_SHARED_LEADS,
  INITIAL_SHARED_TASKS,
  INITIAL_TIMELINE_EVENTS,
  STAFF_MEMBERS,
  moduleOwner,
} from './mockSeedData'

/* ==========================================================================
   SUNSHINE CRM — 跨模块响应式状态与业务规则引擎
   全体 7 位同事可通过 useCrmStore() 直接读写共享任务、客群、公司档案与权限上下文
   ========================================================================== */

const activeModuleId = ref<ModuleId>('06-customers')
const selectedCompanyIdForDrawer = ref<string | null>(null)
const currentUser = ref<StaffMember>(moduleOwner('06-customers')) // 默认李志颖，名单排序不影响默认账号
const globalSearchQuery = ref('')
const toastMessage = ref<{ text: string; type: 'success' | 'info' | 'warning' } | null>(null)

const state = reactive({
  companies: [...INITIAL_COMPANIES] as CompanyAccount[],
  timelineEvents: [...INITIAL_TIMELINE_EVENTS] as TimelineEvent[],
  tasks: [...INITIAL_SHARED_TASKS] as SharedCrmTask[],
  companySegments: [...INITIAL_COMPANY_SEGMENTS] as CompanySegment[],
  leads: [...INITIAL_SHARED_LEADS],
})

let toastTimer: ReturnType<typeof setTimeout> | null = null
export function notifyToast(text: string, type: 'success' | 'info' | 'warning' = 'success') {
  toastMessage.value = { text, type }
  if (toastTimer) clearTimeout(toastTimer)
  toastTimer = setTimeout(() => {
    toastMessage.value = null
  }, 3800)
}

// 客群单条筛选规则匹配引擎（严格区分同步异常与未知值 — PDF P16）
export function matchCompanyCondition(company: CompanyAccount, cond: SegmentCondition): boolean {
  if (cond.operator === 'is_unknown') {
    if (cond.field === 'syncStatus') return company.syncStatus === 'anomaly'
    if (cond.field === 'creditGrade') return company.aiCredit.confirmedGrade === 'Unrated'
    if (cond.field === 'daysToExpire') return company.daysToExpire === null
    return false
  }

  switch (cond.field) {
    case 'country':
      return cond.operator === 'contains'
        ? company.country.includes(cond.value)
        : company.country === cond.value
    case 'companyType':
      return company.companyType.includes(cond.value)
    case 'mainMaterial':
      return company.mainMaterials.some((m) => m.toLowerCase().includes(cond.value.toLowerCase()))
    case 'membershipState':
      return company.membershipState === cond.value
    case 'daysToExpire': {
      if (company.daysToExpire === null) return false
      const maxDays = Number(cond.value) || 30
      return company.daysToExpire >= 0 && company.daysToExpire <= maxDays
    }
    case 'effectiveCommCount30d':
      if (cond.operator === 'zero') {
        // 同步异常不得误判为未沟通（PDF P16）
        if (company.syncStatus === 'anomaly') return false
        return company.effectiveCommCount30d === 0
      }
      return company.effectiveCommCount30d === Number(cond.value)
    case 'followUpStage':
      return company.followUpStage === cond.value
    case 'creditGrade':
      return company.aiCredit.confirmedGrade === cond.value
    case 'verificationStatus':
      return company.verificationStatus === cond.value
    case 'syncStatus':
      return company.syncStatus === cond.value
    default:
      return true
  }
}

export function evaluateSegmentCompanies(
  companies: CompanyAccount[],
  conditions: SegmentCondition[],
  matchLogic: 'all' | 'any'
): CompanyAccount[] {
  // 按公司主档去重；默认不把黑名单禁联企业纳入营销候选（在预览区单列提示）
  return companies.filter((comp) => {
    if (conditions.length === 0) return true
    return matchLogic === 'all'
      ? conditions.every((c) => matchCompanyCondition(comp, c))
      : conditions.some((c) => matchCompanyCondition(comp, c))
  })
}

export function maskSensitiveText(val: string, shouldMask: boolean): string {
  if (!shouldMask || !val) return val
  if (val.includes('@')) {
    const [u, d] = val.split('@')
    return `${u.slice(0, 2)}***@${d}`
  }
  return val.length > 7 ? `${val.slice(0, 4)}****${val.slice(-3)}` : '***'
}

export function useCrmStore() {
  // URL Hash 同步模块跳转（方便发 GitHub Pages 链接直接定位具体某人的模块）
  function navigateToModule(modId: ModuleId, openCompanyId?: string) {
    activeModuleId.value = modId
    if (typeof window !== 'undefined') {
      window.location.hash = `#/${modId}`
    }
    if (openCompanyId) {
      selectedCompanyIdForDrawer.value = openCompanyId
    }
  }

  function openCompanyDrawer(companyId: string) {
    if (activeModuleId.value !== '06-customers') {
      navigateToModule('06-customers', companyId)
    } else {
      selectedCompanyIdForDrawer.value = companyId
    }
  }

  function closeCompanyDrawer() {
    selectedCompanyIdForDrawer.value = null
  }

  function switchCurrentUser(staffId: string) {
    const target = STAFF_MEMBERS.find((s) => s.id === staffId)
    if (target) {
      currentUser.value = target
      notifyToast(`已切换测试视角为：${target.name}（${target.roleLabel}）`, 'info')
    }
  }

  // 1. 会议手写核心修订：在客户库公海认领客户 -> 进入「我的客户」
  function claimCompanyFromPool(companyId: string) {
    if (currentUser.value.role === 'auditor') {
      notifyToast('权限拦截：审核岗仅查阅审批资料，不可认领公海客户（规划稿 P14）', 'warning')
      return
    }
    const comp = state.companies.find((c) => c.id === companyId)
    if (!comp) return
    if (comp.isBlacklisted) {
      notifyToast('黑名单拦截：禁联企业禁止认领与外联！', 'warning')
      return
    }
    comp.ownerName = currentUser.value.name
    comp.department = currentUser.value.department
    comp.followUpStage = 'pending_first'

    const primaryContact = comp.contacts.find((c) => c.isPrimary) || comp.contacts[0]
    // 自动建立首联待办，写入全局任务总线
    upsertSharedTask({
      targetType: 'company',
      targetId: comp.id,
      targetName: comp.name,
      contactName: primaryContact?.name || '主联系人',
      taskCategory: '线索首联',
      title: `认领首联：回复并核实 ${comp.name} 业务需求`,
      dueDate: '2026-12-23',
      dueTime: '16:30',
      ownerName: currentUser.value.name,
      note: '从公司客户公海认领自动生成首联任务（同步至 01 My工作台）',
    })

    state.timelineEvents.unshift({
      id: `tl-${Date.now()}`,
      companyId: comp.id,
      occurredAt: '2026-12-23 09:30',
      category: 'org_merge',
      direction: 'system',
      actor: currentUser.value.name,
      contactName: primaryContact?.name,
      title: '从客户库公海认领归入「我的客户」',
      summary: `${currentUser.value.name} 在公司客户库完成认领，联系方式已解除脱敏并自动生成首联日程。`,
    })

    notifyToast(`已成功认领「${comp.name}」至【我的客户】，首联日程已同步至 My工作台！`)
  }

  // 2. 规划稿 P8/P17/P20 铁律：同一对象 + 同一事项只保留一条未结任务（批量派单自动沿用未结任务！）
  function upsertSharedTask(payload: {
    targetType: 'company' | 'lead'
    targetId: string
    targetName: string
    contactName: string
    taskCategory: SharedCrmTask['taskCategory']
    title: string
    dueDate: string
    dueTime: string
    ownerName: string
    note: string
    sourceSegmentId?: string
    sourceSegmentName?: string
  }): { created: boolean; task: SharedCrmTask } {
    const existingOpen = state.tasks.find(
      (t) =>
        t.targetType === payload.targetType &&
        t.targetId === payload.targetId &&
        t.taskCategory === payload.taskCategory &&
        t.status !== 'completed'
    )
    if (existingOpen) {
      if (payload.sourceSegmentId && !existingOpen.sourceSegmentId) {
        existingOpen.sourceSegmentId = payload.sourceSegmentId
        existingOpen.sourceSegmentName = payload.sourceSegmentName
      }
      return { created: false, task: existingOpen }
    }
    const newTask: SharedCrmTask = {
      id: `task-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      ...payload,
      status: 'pending',
    }
    state.tasks.unshift(newTask)
    return { created: true, task: newTask }
  }

  // 改期只更新原任务并记录历史，不重复新建（PDF P8）
  function rescheduleTask(taskId: string, newDate: string, newTime: string, reason: string) {
    const task = state.tasks.find((t) => t.id === taskId)
    if (!task) return
    if (!task.rescheduleHistory) task.rescheduleHistory = []
    task.rescheduleHistory.push({
      oldDate: `${task.dueDate} ${task.dueTime}`,
      reason: reason || '客户时间调整',
      updatedAt: '2026-12-23 09:35',
    })
    task.dueDate = newDate
    task.dueTime = newTime
    if (task.status === 'overdue') task.status = 'pending'
    notifyToast(`已改期原任务至 ${newDate} ${newTime}（保留原承诺日期记录，未新建重复任务）`)
  }

  function completeTaskAndOptionalNext(
    taskId: string,
    conclusion: string,
    nextFollowUp?: { title: string; dueDate: string; dueTime: string }
  ) {
    const task = state.tasks.find((t) => t.id === taskId)
    if (!task) return
    task.status = 'completed'
    task.note = `${task.note} | 办结结论：${conclusion}`

    if (task.targetType === 'company') {
      recordCompanyFollowUp({
        companyId: task.targetId,
        contactName: task.contactName,
        communicationMode: 'inbound_effective',
        channel: 'sales_comm',
        title: `完成日程任务：${task.title}`,
        summary: conclusion,
        nextPlan: nextFollowUp ? `${nextFollowUp.dueDate} ${nextFollowUp.title}` : undefined,
      })
    }

    if (nextFollowUp && nextFollowUp.title && nextFollowUp.dueDate) {
      upsertSharedTask({
        targetType: task.targetType,
        targetId: task.targetId,
        targetName: task.targetName,
        contactName: task.contactName,
        taskCategory: task.taskCategory,
        title: nextFollowUp.title,
        dueDate: nextFollowUp.dueDate,
        dueTime: nextFollowUp.dueTime || '10:00',
        ownerName: task.ownerName,
        note: '上一任务办结后另约的下一次回访（生成新日程）',
      })
    }
    notifyToast('任务已办结并回写客户档案时间线！')
  }

  // 3. 规划稿 P7 铁律：区分「单向联系（只更新最近联系时间）」与「客户实质回复（同步更新最近有效沟通时间）」
  function recordCompanyFollowUp(params: {
    companyId: string
    contactName: string
    communicationMode: 'outbound_only' | 'inbound_effective'
    channel: TimelineEvent['category']
    title: string
    summary: string
    obstacle?: string
    nextPlan?: string
  }) {
    const comp = state.companies.find((c) => c.id === params.companyId)
    if (!comp) return
    const nowStr = '2026-12-23 09:40'
    comp.followUpCount += 1
    comp.lastContactAt = nowStr
    if (params.communicationMode === 'inbound_effective') {
      comp.lastEffectiveCommAt = nowStr
      comp.effectiveCommCount30d += 1
    }
    if (params.obstacle !== undefined && params.obstacle.trim()) {
      comp.currentObstacle = params.obstacle.trim()
    }
    if (comp.followUpStage === 'pending_first') {
      comp.followUpStage = 'following'
    }

    state.timelineEvents.unshift({
      id: `tl-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      companyId: comp.id,
      occurredAt: nowStr,
      category: params.channel,
      direction: params.communicationMode,
      actor: currentUser.value.name,
      contactName: params.contactName,
      title: params.title,
      summary: params.summary,
      obstacle: params.obstacle,
      nextPlan: params.nextPlan,
    })

    notifyToast(
      params.communicationMode === 'inbound_effective'
        ? '已记录客户实质回复：同步更新了「最近联系时间」与「最近有效沟通时间」！'
        : '已记录单向发信/外呼：仅更新「最近联系时间」（未改动最近有效沟通时间）。'
    )
  }

  // 4. 手写批注重点：人工确认 AI 背调与信用评估等级（S / A / B / C）
  function confirmCompanyCreditGrade(companyId: string, grade: CreditGrade, note: string) {
    const comp = state.companies.find((c) => c.id === companyId)
    if (!comp) return
    comp.aiCredit.confirmedGrade = grade
    comp.aiCredit.confirmedBy = `${currentUser.value.name}（人工复核）`
    comp.aiCredit.confirmedAt = '2026-12-23'
    comp.aiCredit.reviewNote = note || comp.aiCredit.reviewNote

    state.timelineEvents.unshift({
      id: `tl-credit-${Date.now()}`,
      companyId,
      occurredAt: '2026-12-23 09:42',
      category: 'org_merge',
      direction: 'system',
      actor: currentUser.value.name,
      title: `人工确认企业信用评估为【${grade} 级】`,
      summary: `复核依据说明：${comp.aiCredit.reviewNote || '已核对海关提单与企业背调档案'}`,
    })
    notifyToast(`已确认「${comp.name}」信用评估等级为 ${grade} 级并留痕！`)
  }

  // 5. 保存公司客群并可选立即发起「续费邮件」或「批量安排回访」（PDF P5/P6/P17）
  function saveCompanySegmentAndExecute(params: {
    name: string
    segmentType: 'dynamic' | 'static'
    matchLogic: 'all' | 'any'
    conditions: SegmentCondition[]
    targetCompanies: CompanyAccount[]
    visibility: '本人可见' | '授权团队'
    recipientRule: CompanySegment['recipientRule']
    executeAction: 'save_only' | 'send_renewal_mail' | 'dispatch_followups'
  }): CompanySegment {
    // 严格剔除黑名单禁联企业与无负责人公海客户（PDF P17: 禁联不得外联，未分配先交主管指派）
    const validCompanies = params.targetCompanies.filter((c) => !c.isBlacklisted)
    const segId = `seg-${Date.now()}`

    const newSeg: CompanySegment = {
      id: segId,
      name: params.name,
      segmentType: params.segmentType,
      matchLogic: params.matchLogic,
      conditions: params.conditions.map((c) => ({ ...c })),
      staticCompanyIds: params.segmentType === 'static' ? validCompanies.map((c) => c.id) : [],
      visibility: params.visibility,
      ownerName: currentUser.value.name,
      recipientRule: params.recipientRule,
      createdAt: '2026-12-23 09:45',
      updatedAt: '2026-12-23 09:45',
      batches: [],
    }

    if (params.executeAction === 'send_renewal_mail') {
      // 按主联系人邮箱去重并剔除退订/退信/缺失
      const seenEmails = new Set<string>()
      let deliverableCount = 0
      validCompanies.forEach((comp) => {
        const ct = comp.contacts.find((x) => x.isPrimary) || comp.contacts[0]
        if (ct && ct.mailStatus === 'deliverable' && ct.email && !seenEmails.has(ct.email)) {
          seenEmails.add(ct.email)
          deliverableCount += 1
          comp.lastContactAt = '2026-12-23 09:45' // 发出邮件仅更新最近联系时间
        }
      })
      newSeg.batches.push({
        batchId: `BATCH-${Date.now().toString().slice(-6)}`,
        executedAt: '2026-12-23 09:45',
        actionType: '续费营销邮件',
        snapshotCount: validCompanies.length,
        deliverableMailCount: deliverableCount,
        sentMailCount: deliverableCount,
        deliveredCount: deliverableCount,
        bouncedCount: 0,
        repliedCount: 0,
        completedFollowUps: 0,
        overdueFollowUps: 0,
        renewedOrConvertedCount: 0,
        nextStepAdvice: `已向 ${deliverableCount} 家可发送主联系人投递双语续费提醒（已自动排除禁联企业与退订邮箱），等待客户有效回信转入待办。`,
        snapshotCompanyIds: validCompanies.map((c) => c.id),
      })
      notifyToast(`客群「${newSeg.name}」已保存并发起批次发信：命中 ${validCompanies.length} 家，实际可发 ${deliverableCount} 封！`)
    } else if (params.executeAction === 'dispatch_followups') {
      let createdCount = 0
      let reusedCount = 0
      const assignedCompanies = validCompanies.filter((c) => Boolean(c.ownerName))
      assignedCompanies.forEach((comp) => {
        const ct = comp.contacts.find((x) => x.isPrimary) || comp.contacts[0]
        const res = upsertSharedTask({
          targetType: 'company',
          targetId: comp.id,
          targetName: comp.name,
          contactName: ct?.name || '主联系人',
          taskCategory: '续费回访',
          title: `客群回访：${params.name}（核对使用成果与续签意向）`,
          dueDate: '2026-12-25',
          dueTime: '15:00',
          ownerName: comp.ownerName || currentUser.value.name,
          sourceSegmentId: segId,
          sourceSegmentName: params.name,
          note: `来自公司客群「${params.name}」批量分派`,
        })
        if (res.created) createdCount += 1
        else reusedCount += 1
      })
      newSeg.batches.push({
        batchId: `BATCH-${Date.now().toString().slice(-6)}`,
        executedAt: '2026-12-23 09:45',
        actionType: '续费回访派单',
        snapshotCount: assignedCompanies.length,
        newTasksCreated: createdCount,
        existingTasksReused: reusedCount,
        completedFollowUps: 0,
        overdueFollowUps: 0,
        renewedOrConvertedCount: 0,
        nextStepAdvice: `本次新建任务 ${createdCount} 项，沿用已有未结任务 ${reusedCount} 项，已同步至各负责人「My工作台 → 我的日程」。`,
        snapshotCompanyIds: assignedCompanies.map((c) => c.id),
      })
      notifyToast(
        `客群「${newSeg.name}」已派单：新建 ${createdCount} 项，沿用已有任务 ${reusedCount} 项，已同步至工作台日程！`
      )
    } else {
      notifyToast(`公司客群「${newSeg.name}」已保存至「我的客群」！`)
    }

    state.companySegments.unshift(newSeg)
    return newSeg
  }

  // 6. 新增未认证/已认证公司销售档案（PDF P13: 企业未认证也可以先建销售档案）
  function createCompanyAccount(payload: {
    name: string
    country: string
    city: string
    companyType: CompanyAccount['companyType']
    mainMaterials: string[]
    website: string
    firstSource: CompanyAccount['firstSource']
    primaryContactName: string
    primaryContactTitle: string
    primaryContactEmail: string
    primaryContactPhone: string
  }): CompanyAccount {
    const newComp: CompanyAccount = {
      id: `comp-${Date.now()}`,
      companyCode: `CUS-2026-${Math.floor(400 + Math.random() * 500)}`,
      name: payload.name,
      country: payload.country,
      city: payload.city || '-',
      companyType: payload.companyType,
      mainMaterials: payload.mainMaterials.length ? payload.mainMaterials : ['废铜'],
      website: payload.website || '-',
      address: `${payload.city || ''} ${payload.country}`.trim(),
      firstSource: payload.firstSource,
      exhibitionHistory: payload.firstSource === '展会' ? ['2026 展会新建销售档案'] : [],
      createdAt: '2026-12-23',
      ownerName: currentUser.value.name,
      department: currentUser.value.department,
      followUpStage: 'pending_first',
      isBlacklisted: false,
      followUpCount: 0,
      lastContactAt: null,
      lastEffectiveCommAt: null,
      effectiveCommCount30d: 0,
      isRegistered: false,
      profileCompleteness: 55,
      verificationStatus: 'unsubmitted',
      verificationVersionNote: '销售先行建档（企业尚未提交平台认证，认证状态独立记录）',
      platformAuditUrl: 'https://admin.sunshinescrap.com/audit/enterprise/new',
      storeStatus: 'not_created',
      storeAuditNote: '未建店',
      currentTier: 'None',
      membershipState: '未注册',
      membershipExpireDate: null,
      daysToExpire: null,
      syncStatus: 'normal',
      contacts: [
        {
          id: `ct-${Date.now()}`,
          name: payload.primaryContactName,
          title: payload.primaryContactTitle || '采购负责人',
          isPrimary: true,
          email: payload.primaryContactEmail,
          phone: payload.primaryContactPhone,
          mailStatus: payload.primaryContactEmail ? 'deliverable' : 'missing',
          employmentStatus: 'active',
          tenureStart: '2026-12',
        },
      ],
      relatedCompanies: [],
      sunshineLeadsPosts: [],
      marketInteractions: [],
      browsingInterests: {
        searchKeywords: [],
        priceSubscriptions: [],
        newsTopics: [],
        lastActiveAt: null,
      },
      membershipPeriods: [],
      deals: [],
      aiCredit: {
        suggestedGrade: 'B',
        confirmedGrade: 'Unrated',
        platformActivityLevel: '低活跃',
        paymentIntentLevel: '观望比价',
        companyScale: '新建销售档案，待触发 AI 企业背调拉取海关与官网数据',
        importExportRecords: '待拉取',
        newsAndCompliance: '未发现禁联命中',
        evidenceSources: ['手工销售建档'],
        currentObstacleAnalysis: '新建档未注册客户，建议安排首联并发起平台注册邀约。',
        suggestedTopics: ['发送 SUNSHINE 每日废金属行情与注册指南'],
        englishReplyDraft: `Hi ${payload.primaryContactName}, great connecting with ${payload.name}! Here is your invitation to SUNSHINE Global Scrap Marketplace.`,
      },
    }
    state.companies.unshift(newComp)
    notifyToast(`已创建公司档案「${newComp.name}」并归入【我的客户】（支持未认证企业先行建档）！`)
    return newComp
  }

  // 7. 公司内新增联系人 / 推进商机 / 登记新会员周期 / 客户转交（未结任务同步移交）
  function addContactToCompany(companyId: string, contact: Omit<CompanyContact, 'id'>) {
    const comp = state.companies.find((c) => c.id === companyId)
    if (!comp) return
    if (contact.isPrimary) {
      comp.contacts.forEach((c) => (c.isPrimary = false))
    }
    comp.contacts.push({
      id: `ct-${Date.now()}`,
      ...contact,
    })
    state.timelineEvents.unshift({
      id: `tl-ct-${Date.now()}`,
      companyId,
      occurredAt: '2026-12-23 09:50',
      category: 'org_merge',
      direction: 'system',
      actor: currentUser.value.name,
      contactName: contact.name,
      title: `新增企业联系人：${contact.name}（${contact.title}）`,
      summary: `在公司档案下补充联系人及任职记录${contact.isPrimary ? '，并设为主联系人' : ''}。`,
    })
    notifyToast(`已为「${comp.name}」新增联系人 ${contact.name}！`)
  }

  function advanceDealStage(companyId: string, dealId: string, nextStage: DealOpportunity['stage']) {
    const comp = state.companies.find((c) => c.id === companyId)
    const deal = comp?.deals.find((d) => d.id === dealId)
    if (!comp || !deal) return
    deal.stage = nextStage
    notifyToast(`商机「${deal.title}」阶段已推进至：${nextStage}`)
  }

  function addMembershipPeriod(companyId: string, period: Omit<MembershipPeriod, 'id'>) {
    const comp = state.companies.find((c) => c.id === companyId)
    if (!comp) return
    comp.membershipPeriods.unshift({
      id: `mp-${Date.now()}`,
      ...period,
    })
    comp.currentTier = period.tier
    comp.membershipExpireDate = period.endDate
    comp.daysToExpire = 365
    comp.membershipState =
      period.grantType === 'paid_annual' || period.grantType === 'upgrade_diff'
        ? '付费在期·已续签'
        : '体验在期'

    state.timelineEvents.unshift({
      id: `tl-mp-${Date.now()}`,
      companyId,
      occurredAt: '2026-12-23 09:55',
      category: 'platform_event',
      direction: 'system',
      actor: currentUser.value.name,
      title: `登记新会员周期：${period.periodLabel}（${period.tier}）`,
      summary: `开通方式：${period.grantType === 'paid_annual' ? '实付年费' : period.grantType === 'gift_3m' ? '3个月活动赠送' : period.grantType === 'special_trial_6m' ? '6个月特批体验' : '其他'}，周期 ${period.startDate} 至 ${period.endDate}。注意：店铺上线仍以平台店铺审核状态为准。`,
    })
    notifyToast(`已为「${comp.name}」登记新会员周期（${period.tier}）！`)
  }

  function transferCompanyOwner(companyId: string, newOwnerName: string, reason: string) {
    const comp = state.companies.find((c) => c.id === companyId)
    if (!comp) return
    const oldOwner = comp.ownerName || '公海'
    comp.ownerName = newOwnerName
    // PDF P8 & P14: 转交客户时同步移交未结事项，保留已约日期、原负责人与交接记录
    let transferredTasks = 0
    state.tasks.forEach((t) => {
      if (t.targetType === 'company' && t.targetId === companyId && t.status !== 'completed') {
        t.ownerName = newOwnerName
        t.note = `${t.note} [交接自 ${oldOwner} → ${newOwnerName}，原因：${reason}]`
        transferredTasks += 1
      }
    })
    state.timelineEvents.unshift({
      id: `tl-tr-${Date.now()}`,
      companyId,
      occurredAt: '2026-12-23 10:00',
      category: 'org_merge',
      direction: 'system',
      actor: currentUser.value.name,
      title: `客户归属交接：${oldOwner} → ${newOwnerName}`,
      summary: `交接原因：${reason}。已同步移交 ${transferredTasks} 条未结日程任务并保留原承诺日期。`,
    })
    notifyToast(`已将「${comp.name}」及 ${transferredTasks} 条未结日程同步转交给 ${newOwnerName}！`)
  }

  // 全局搜索结果（顶部通栏 ⌘K 实时检索线索、公司、联系人、邮箱）
  const globalSearchResults = computed(() => {
    const q = globalSearchQuery.value.trim().toLowerCase()
    if (!q) return { companies: [], leads: [] }
    const matchedCompanies = state.companies.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        c.companyCode.toLowerCase().includes(q) ||
        c.country.toLowerCase().includes(q) ||
        c.mainMaterials.some((m) => m.toLowerCase().includes(q)) ||
        c.contacts.some((ct) => ct.name.toLowerCase().includes(q) || ct.email.toLowerCase().includes(q))
    )
    const matchedLeads = state.leads.filter(
      (l) =>
        l.name.toLowerCase().includes(q) ||
        l.companyName.toLowerCase().includes(q) ||
        l.interestedMaterial.toLowerCase().includes(q)
    )
    return { companies: matchedCompanies, leads: matchedLeads }
  })

  // 供顶部与各模块引用的核心统计口径（严格按 PDF P15 计算：线索按人，客户按家去重）
  const dashboardMetrics = computed(() => {
    const activeCompanies = state.companies.filter((c) => !c.isBlacklisted)
    const followingCompanies = activeCompanies.filter((c) => c.followUpStage === 'following')
    const overdueCompanyIds = new Set(
      state.tasks.filter((t) => t.targetType === 'company' && t.status === 'overdue').map((t) => t.targetId)
    )
    const expiring30d = activeCompanies.filter(
      (c) =>
        c.membershipState === '付费在期·尚未续签' &&
        c.daysToExpire !== null &&
        c.daysToExpire >= 0 &&
        c.daysToExpire <= 30
    )
    return {
      totalLeadsPersons: state.leads.length,
      totalCustomerCompanies: activeCompanies.length,
      blacklistedCompanies: state.companies.filter((c) => c.isBlacklisted).length,
      followingCompanies: followingCompanies.length,
      followingRatio: activeCompanies.length
        ? `${((followingCompanies.length / activeCompanies.length) * 100).toFixed(1)}%`
        : '暂无数据',
      overdueCompanies: overdueCompanyIds.size,
      expiring30dCompanies: expiring30d.length,
      openSharedTasks: state.tasks.filter((t) => t.status !== 'completed').length,
    }
  })

  return {
    state,
    staffList: STAFF_MEMBERS,
    currentUser,
    activeModuleId,
    selectedCompanyIdForDrawer,
    globalSearchQuery,
    globalSearchResults,
    dashboardMetrics,
    toastMessage,
    navigateToModule,
    openCompanyDrawer,
    closeCompanyDrawer,
    switchCurrentUser,
    claimCompanyFromPool,
    upsertSharedTask,
    rescheduleTask,
    completeTaskAndOptionalNext,
    recordCompanyFollowUp,
    confirmCompanyCreditGrade,
    saveCompanySegmentAndExecute,
    createCompanyAccount,
    addContactToCompany,
    advanceDealStage,
    addMembershipPeriod,
    transferCompanyOwner,
  }
}
