/* ==========================================================================
   SUNSHINE CRM — SHARED DATA CONTRACTS (7模块统一跨模块数据契约)
   修改注意：本文件为 7 人共享底层接口契约，请仅做向后兼容扩展，勿删改已有字段
   ========================================================================== */

export type ModuleId =
  | '01-workbench'
  | '02-dashboard'
  | '03-email'
  | '04-dedup'
  | '05-leads'
  | '06-customers'
  | '07-admin'

export type ModuleBuildStatus = 'completed' | 'in_progress' | 'blueprint_ready'

export interface SubFeatureSpec {
  id: string
  title: string
  subtitle: string
  tag?: 'revision_focus' | 'suggested_ext' | 'original' | 'meeting_note'
  rules: string[]
  done?: boolean
}

export interface ModuleMeta {
  id: ModuleId
  code: string
  name: string
  owner: string
  ownerRole: string
  status: ModuleBuildStatus
  progressPercent: number
  lastUpdated: string
  summary: string
  handwrittenNotes: string[]
  pdfReferencePages: string
  sharedDependencies: string[]
  subFeatures: SubFeatureSpec[]
}

export type UserRole = 'sales' | 'manager' | 'auditor' | 'admin'

export interface StaffMember {
  id: string
  name: string
  department: string
  role: UserRole
  roleLabel: string
}

// 前台官网对齐的五档会员体系 (SUNSHINE官网演示稿 V1.0.1)
export type MembershipTier = 'None' | 'Basic' | 'Bronze' | 'Silver' | 'Gold' | 'Diamond'

export type MembershipGrantType =
  | 'paid_annual'       // 实付年费开通
  | 'gift_3m'           // 3个月活动赠送体验
  | 'special_trial_6m'  // 6个月特批体验
  | 'upgrade_diff'      // 升级补差
  | 'second_gift'       // 再次赠送（单列，不计入续费率）
  | 'free_register'     // Basic 免费注册

export type FollowUpStage =
  | 'following'     // 跟进中（计入在跟进客户量）
  | 'pending_first' // 待首联
  | 'paused'        // 暂停
  | 'closed'        // 已结束
  | 'public_pool'   // 公海

export type CompanyType = '采购商 (Buyer)' | '供应商 (Supplier)' | '贸易商 (Trader)' | '拆解加工厂 (Yard)'

// 企业认证状态（区分销售提醒补件、客户重交、审核通过 — PDF P14）
export type VerificationStatus =
  | 'unsubmitted'          // 未提交（未认证也可先建销售档案）
  | 'pending_review'       // 待审核（在现有平台后台审核）
  | 'rejected_notified'    // 驳回·销售已提醒补件
  | 'resubmitted_pending'  // 驳回后·客户已重新提交待复审
  | 'verified'             // 认证通过

// 店铺上线状态（与企业认证、会员开通各自独立记录 — PDF P13/P19）
export type StoreStatus =
  | 'not_created'     // 未建店
  | 'draft'           // 装修草稿
  | 'pending_audit'   // 待审核上线（店招/简介/图片/视频）
  | 'rejected'        // 店铺审核驳回缺件
  | 'online'          // 已上线展示

export type CreditGrade = 'S' | 'A' | 'B' | 'C' | 'Unrated'

export interface CompanyContact {
  id: string
  leadCode?: string          // 保留原线索编号（线索转化继承历史）
  name: string
  title: string
  isPrimary: boolean
  email: string
  phone: string
  whatsapp?: string
  platformAccount?: string   // SUNSHINE 平台登录账号
  mailStatus: 'deliverable' | 'unsubscribed' | 'bounced' | 'missing'
  employmentStatus: 'active' | 'left'
  tenureStart: string
  tenureEnd?: string
  alsoAtCompanies?: string[] // 跨企业任职提示
}

export interface RelatedCompanyLink {
  companyId: string
  companyName: string
  relation: '母公司' | '子公司' | '集团兄弟企业' | '同一联系人跨企任职'
  note: string
}

export interface TimelineEvent {
  id: string
  companyId: string
  occurredAt: string
  category: 'sales_comm' | 'email' | 'chat' | 'platform_event' | 'org_merge'
  direction?: 'outbound_only' | 'inbound_effective' | 'system'
  actor: string
  contactName?: string
  title: string
  summary: string
  obstacle?: string
  nextPlan?: string
}

export interface SunshineLeadPost {
  postCode: string
  direction: 'Buy' | 'Sell'
  material: string
  quantity: string
  status: 'published' | 'pending_review' | 'draft'
  unlockedTargets: string[]
  updatedAt: string
}

export interface MarketInteraction {
  id: string
  marketType: 'Supply Market' | 'Demand Market' | 'Direct Chat'
  action: string
  counterparty: string
  occurredAt: string
  hasReply: boolean
}

export interface MembershipPeriod {
  id: string
  periodLabel: string
  tier: MembershipTier
  grantType: MembershipGrantType
  startDate: string
  endDate: string
  amountUsd: number
  approver?: string
  renewalStatus: 'active_unrenewed' | 'renewed' | 'converted_to_paid' | 'expired_unrenewed' | 'trial_active'
  nonRenewalReason?: string
  // 权益使用与交付核对（PDF P18/P19）
  quotas: {
    marketViewsLimit: number | 'Unlimited'
    marketViewsUsed: number
    leadsViewsLimit: number
    leadsViewsUsed: number
    activePostsCount: number
    serviceDeliverables: string
  }
  // 会员周期使用成果（采购商看货源回应，供应商看有效询盘）
  outcomes: {
    validSupplyDemandPosts: number
    unlockedPartners: number
    directChatsInitiated: number
    inquiriesReceived: number
    effectiveReplies: number
  }
}

export interface DealOpportunity {
  id: string
  title: string
  stage: '初步接洽' | '意向与体验' | '报价及形式发票(PI)' | '收款核验' | '赢单开通' | '未成交'
  estimatedUsd: number
  expectedCloseDate: string
  piNumber?: string
  ownerName: string
  lostReason?: string
  recheckDate?: string
}

export interface AiCreditProfile {
  suggestedGrade: CreditGrade
  confirmedGrade: CreditGrade
  confirmedBy?: string
  confirmedAt?: string
  reviewNote?: string
  // PDF P13: 企业信用、活跃度和付费意向分开看
  platformActivityLevel: '高活跃' | '中度活跃' | '近期下滑' | '低活跃' | '同步异常待核实'
  paymentIntentLevel: '高意向(待出PI)' | '续签评估中' | '观望比价' | '暂无付费计划'
  companyScale: string
  importExportRecords: string
  newsAndCompliance: string
  evidenceSources: string[]
  currentObstacleAnalysis: string
  suggestedTopics: string[]
  englishReplyDraft: string
}

export interface CompanyAccount {
  id: string
  companyCode: string
  name: string
  country: string
  city: string
  companyType: CompanyType
  mainMaterials: string[]
  isriSpecs?: string
  website: string
  socialMedia?: string
  address: string
  firstSource: '展会' | '官网' | '社媒' | '公开名录'
  exhibitionHistory: string[]
  createdAt: string

  // 归属与黑名单
  ownerName: string | null // null 表示在公海
  department: string
  followUpStage: FollowUpStage
  isBlacklisted: boolean
  blacklistReason?: string
  blacklistApprovedBy?: string

  // 跟进摘要核心双时间戳（PDF P7 铁律）
  followUpCount: number
  lastContactAt: string | null         // 销售发出即更新
  lastEffectiveCommAt: string | null   // 客户实质回复才更新
  effectiveCommCount30d: number        // 近30天有效沟通次数（供客群筛选）
  currentObstacle?: string

  // 平台全链路状态（PDF P13/P18 + 手写“跳转现有平台审核”）
  isRegistered: boolean
  profileCompleteness: number
  verificationStatus: VerificationStatus
  verificationVersionNote: string
  platformAuditUrl: string
  storeStatus: StoreStatus
  storeAuditNote: string

  // 当前会员快照（供高级筛选与列表直读）
  currentTier: MembershipTier
  membershipState: '付费在期·尚未续签' | '付费在期·已续签' | '体验在期' | '免费注册' | '未注册' | '已过期未续'
  membershipExpireDate: string | null // YYYY-MM-DD
  daysToExpire: number | null
  syncStatus: 'normal' | 'anomaly'    // 同步异常不得误判为未登录/未联系

  contacts: CompanyContact[]
  relatedCompanies: RelatedCompanyLink[]
  sunshineLeadsPosts: SunshineLeadPost[]
  marketInteractions: MarketInteraction[]
  browsingInterests: {
    searchKeywords: string[]
    priceSubscriptions: string[]
    newsTopics: string[]
    lastActiveAt: string | null
  }
  membershipPeriods: MembershipPeriod[]
  deals: DealOpportunity[]
  aiCredit: AiCreditProfile
}

// 跨模块共用日程/待办任务（01 My工作台 <-> 05 线索库 <-> 06 公司客户 共用同一条任务）
export interface SharedCrmTask {
  id: string
  targetType: 'company' | 'lead'
  targetId: string
  targetName: string
  contactName: string
  taskCategory: '续费回访' | '客户回信' | '线索首联' | '认证补件' | '常规跟进'
  title: string
  dueDate: string       // YYYY-MM-DD
  dueTime: string       // HH:mm
  ownerName: string
  status: 'pending' | 'overdue' | 'completed'
  sourceSegmentId?: string
  sourceSegmentName?: string
  note: string
  rescheduleHistory?: { oldDate: string; reason: string; updatedAt: string }[]
}

// 客群筛选条件与批次结果（05 线索客群 & 06 公司客群通用结构）
export type FilterFieldKey =
  | 'country'
  | 'companyType'
  | 'mainMaterial'
  | 'membershipState'
  | 'daysToExpire'
  | 'effectiveCommCount30d'
  | 'followUpStage'
  | 'creditGrade'
  | 'verificationStatus'
  | 'syncStatus'

export type FilterOperator = 'equals' | 'contains' | 'in_next_days' | 'zero' | 'is_unknown'

export interface SegmentCondition {
  id: string
  field: FilterFieldKey
  operator: FilterOperator
  value: string
}

export interface SegmentBatchResult {
  batchId: string
  executedAt: string
  actionType: '续费回访派单' | '续费营销邮件' | '注册邀约邮件'
  snapshotCount: number       // 执行时命中快照家数/人数
  deliverableMailCount?: number
  sentMailCount?: number
  deliveredCount?: number
  bouncedCount?: number
  repliedCount?: number
  newTasksCreated?: number    // 本次新建任务数
  existingTasksReused?: number // 沿用已有未结任务数（PDF P5 核心规则）
  completedFollowUps: number
  overdueFollowUps: number
  renewedOrConvertedCount: number
  nextStepAdvice: string
  snapshotCompanyIds: string[]
}

export interface CompanySegment {
  id: string
  name: string
  segmentType: 'dynamic' | 'static'
  matchLogic: 'all' | 'any'
  conditions: SegmentCondition[]
  staticCompanyIds: string[]   // 固定客群锁定的公司ID集合
  visibility: '本人可见' | '授权团队'
  ownerName: string
  recipientRule: '默认主联系人' | '采购负责人优先' | '手选指定联系人'
  createdAt: string
  updatedAt: string
  batches: SegmentBatchResult[]
}

// 线索库简要共享模型（供 01 工作台、02 看板、04 查重、05 线索库跨模块联调预览）
export interface SharedLeadSummary {
  id: string
  leadCode: string
  name: string
  companyName: string
  title: string
  country: string
  interestedMaterial: string
  registerStatus: '未注册' | '已注册'
  source: '展会' | '官网' | '社媒' | '公开名录'
  ownerName: string | null // null = 公海，认领后进入“我的线索”
  mailStatus: '可发送' | '已退订' | '退信'
  convertedCompanyId?: string
  createdAt: string
}
