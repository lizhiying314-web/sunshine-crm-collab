export interface LeadAttribution {
  firstSource: '官网' | '展会' | '公开名录' | '历史合规表格' | '社媒'
  campaignOrSession: string
  inviterName: string
  inviterDept: string
  invitedAt: string
}

export interface LeadTimelineItem {
  id: string
  leadId: string
  occurredAt: string
  category: 'follow_up' | 'email' | 'chat' | 'system'
  direction: 'outbound_only' | 'inbound_effective' | 'system'
  actor: string
  title: string
  summary: string
  demand?: string
  obstacle?: string
  nextPlan?: string
}

export interface LeadPlatformActivity {
  syncStatus: 'normal' | 'anomaly'
  platformAccount?: string
  registeredAt?: string
  profileCompleteness: number
  leadsPosts: {
    postCode: string
    direction: 'Buy' | 'Sell'
    material: string
    quantity: string
    status: 'published' | 'draft'
    updatedAt: string
  }[]
  priceViews: {
    commodity: string
    market: string
    viewedAt: string
  }[]
  newsSubscriptions: string[]
  recentNewsReads: {
    title: string
    topic: string
    readAt: string
  }[]
}

export interface LeadAuditItem {
  id: string
  occurredAt: string
  actor: string
  action: string
  detail: string
}

export interface LeadEnrichedProfile {
  leadId: string
  gender: '男' | '女' | '未知'
  industry: string
  email: string
  phone: string
  whatsapp?: string
  linkedin?: string
  city: string
  isriInterest?: string
  profileCompleteness: number
  tags: string[]
  newsSubscribed: boolean
  lastContactAt: string | null
  lastEffectiveCommAt: string | null
  attribution: LeadAttribution
  platform: LeadPlatformActivity
  timelines: LeadTimelineItem[]
  auditLogs: LeadAuditItem[]
}

export type LeadFilterField =
  | 'country'
  | 'interestedMaterial'
  | 'registerStatus'
  | 'source'
  | 'ownerScope'
  | 'mailStatus'
  | 'title'
  | 'campaignOrSession'
  | 'industry'
  | 'newsSubscribed'
  | 'tag'

export interface LeadSegmentCondition {
  id: string
  field: LeadFilterField
  operator: 'equals' | 'contains' | 'not_equals' | 'is_empty'
  value: string
}

export interface LeadSegmentBatch {
  batchId: string
  executedAt: string
  actionType: '仅保存' | '注册邀约邮件' | '批量安排首联'
  templateName?: string
  matchedCount: number
  dedupedDeliverableCount: number
  sentCount: number
  deliveredCount: number
  bouncedCount: number
  repliedCount: number
  registeredCount: number
  newTasksCreated: number
  reusedTasksCount: number
  snapshotLeadIds: string[]
  nextAdvice: string
}

export interface LeadSegment {
  id: string
  name: string
  segmentType: 'dynamic' | 'static'
  matchLogic: 'all' | 'any'
  conditions: LeadSegmentCondition[]
  staticLeadIds: string[]
  visibility: '本人可见' | '授权团队'
  ownerName: string
  createdAt: string
  updatedAt: string
  isArchived?: boolean
  lastMatchedIds?: string[]
  lastRefreshDiff?: {
    added: number
    removed: number
    refreshedAt: string
  }
  batches: LeadSegmentBatch[]
}
