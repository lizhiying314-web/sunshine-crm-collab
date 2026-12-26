import type {
  CompanyAccount,
  ModuleId,
  SharedCrmTask,
  SharedLeadSummary,
  UserRole,
} from '../../shared/types'

export type AccountStatus = 'active' | 'disabled'

export interface DepartmentGroup {
  id: string
  deptCode: string
  deptName: string
  leaderNames: string[]
  status: 'active' | 'disabled'
}

export interface AdminAccountItem {
  id: string
  staffCode: string
  name: string        // 中文姓名
  englishName: string // 英文姓名
  email: string
  phone: string
  department: string
  groupName: string
  role: UserRole
  roleLabel: string
  isSuperAdmin: boolean
  isSystemSeed?: boolean
  status: AccountStatus
  lastLoginAt: string
}

export type AvatarThemeKey = 'brand' | 'teal' | 'navy' | 'amber' | 'rose' | 'slate'

export type BoundMailboxStatus = 'normal' | 'anomaly'

export interface BoundMailboxItem {
  id: string
  email: string
  label: string
  isPrimary?: boolean
  protocol: 'IMAP/SMTP (SSL)' | 'Exchange / OAuth2' | 'POP3/SMTP'
  serverHost: string
  bindStatus: BoundMailboxStatus
  verified: boolean
  enabled: boolean
  statusReason: string
  lastSyncAt: string
  lastCheckedAt: string
  boundAt: string
}

export interface SecondaryBoundEmail {
  id: string
  email: string
  label: string
  verified: boolean
  boundAt: string
  bindStatus?: BoundMailboxStatus
  statusReason?: string
}

export interface LoginDeviceSession {
  id: string
  deviceLabel: string
  location?: string
  ipAddress: string
  loginMethod: '密码登录' | '测试快捷登录'
  loginAt: string
  lastActiveAt: string
  isCurrent: boolean
}

export interface PersonalNotificationPrefs {
  desktopEnabled: boolean
  // 一、客户消息通知
  newEmailNotice: boolean
  newCustomerInquiryNotice: boolean
  emailBounceNotice: boolean
  // 二、任务提醒
  taskDueRemind: boolean
  taskAdvanceMinutes: 15 | 30 | 60
  taskAssignedNotice: boolean
  taskStatusChangeNotice: boolean
  // 三、客户提醒
  newLeadAssignedNotice: boolean
  newCustomerAssignedNotice: boolean
  recycleWarningNotice: boolean
  leadRecycleWarningNotice: boolean
  poolClaimReturnNotice: boolean
  importExportResultNotice: boolean
  // 四、订单提醒
  orderCreatedNotice: boolean
  // 五、账号安全
  mailboxAnomalyNotice: boolean
  abnormalLoginNotice: boolean
  securityPolicyChangeNotice: boolean
  exportRiskNotice: boolean
}

export type PersonalSubTabKey =
  | 'account_info'
  | 'notification_prefs'
  | 'email_settings'

export type TwoFactorVerifyChannel = 'sms' | 'email' | 'authenticator'

export interface PersonalAccountProfile {
  accountId: string
  avatarDataUrl: string
  avatarTheme: AvatarThemeKey
  avatarText: string
  englishName: string
  jobTitleEn: string
  securityPhone: string
  securityPhoneVerified: boolean
  abnormalLoginSmsGuard: boolean
  primaryEmailVerified: boolean
  boundMailboxes: BoundMailboxItem[]
  secondaryEmails: SecondaryBoundEmail[]
  notificationPrefs: PersonalNotificationPrefs
  passwordPlain: string
  passwordUpdatedAt: string
  mustChangePassword: boolean
  twoFactorEnabled: boolean
  twoFactorChannel: TwoFactorVerifyChannel
  totpSecret: string
  totpBound: boolean
  failedLoginAttempts: number
  lockoutUntil: number | null
  sessions: LoginDeviceSession[]
  updatedAt: string
}

export type DataVisibilityScope =
  | 'all_platform'      // 全平台全部数据（管理员）
  | 'department'        // 本部门 + 授权公海
  | 'group'             // 本组 + 授权公海
  | 'self_and_pool'     // 仅本人 + 授权公海（未认领脱敏）
  | 'audit_only'        // 仅审批资料（禁止认领与外联）

export interface Level3CategoryMeta {
  code: string
  moduleId: ModuleId
  level1Name: string
  level2Name: string
  level3Name: string
  desc: string
  adminSubMenuKey?: string
}

export interface Level3CategoryPerm {
  code: string
  moduleId: ModuleId
  level2Name: string
  level3Name: string
  canView: boolean
  canCreate: boolean
  canEdit: boolean
  canDelete: boolean
  canImport?: boolean
  canExport?: boolean
  canImportExport: boolean
  canAssign: boolean
}

export interface RolePermissionPreset {
  id: string
  name: string
  desc: string
  isBuiltIn?: boolean
  baseRole: UserRole
  visibilityScope: DataVisibilityScope
  maskUnclaimedPool: boolean
  level3Perms: Level3CategoryPerm[]
}

export interface ModuleGranularPerm {
  moduleId: ModuleId
  moduleName: string
  canView: boolean
  canCreate: boolean
  canEdit: boolean
  canDelete: boolean
  canImport: boolean
  canExport: boolean
  canAssign: boolean
  specialLabel: string
  canSpecial: boolean
}

export interface AccountPermissionProfile {
  accountId: string
  accountName: string
  isSuperAdmin: boolean
  visibilityScope: DataVisibilityScope
  maskUnclaimedPool: boolean
  // 全局敏感动作开关
  canImportData: boolean
  canExportData: boolean
  canDeleteRecord: boolean
  canEditRecord: boolean
  canAssignLead: boolean
  canAssignCustomer: boolean
  canBatchMarketing: boolean
  canShareSegment: boolean
  canLiftBlacklist: boolean
  canModifyPermissions: boolean
  updatedAt: string
  updatedBy: string
  modules: ModuleGranularPerm[]
  level3Perms: Level3CategoryPerm[]
}

export type LlmProviderType = 'deepseek' | 'openai' | 'gemini' | 'custom'

export type AiFunctionKey =
  | 'backcheck'
  | 'customs_compliance'
  | 'credit'
  | 'followup'
  | 'email_polish'
  | 'dedup_normalize'
  | (string & {})

export type AiOutputLanguage = 'zh' | 'en' | 'bilingual' | 'auto'

export interface LlmModelConfig {
  id: string
  provider: LlmProviderType
  brandName: string
  modelId: string
  accessMode: '官方 API 直连' | '企业合规代理网关' | '私有云专有端点'
  endpointUrl: string
  apiKeyMasked: string
  temperature: number
  maxTokens: number
  enabled: boolean
  isPrimaryFor: AiFunctionKey[]
  isFallback: boolean
  latencyMs: number | null
  lastTestedAt: string | null
  healthStatus: 'healthy' | 'standby' | 'untested'
}

export interface AiScenarioTemplate {
  key: AiFunctionKey
  moduleLabel: string
  title: string
  subtitle: string
  enabled: boolean
  assignedModelConfigId: string
  fallbackModelConfigId?: string
  temperature?: number
  maxTokens?: number
  outputLanguage?: AiOutputLanguage
  dailyQuotaPerUser?: number
  isCustom?: boolean
  allowedRoles: UserRole[]
  requireHumanConfirm: boolean
  systemPrompt: string
  variables: string[]
  updatedAt: string
}

export interface AiDataBoundaryConfig {
  allowCompanyBasic: boolean
  allowMaterialsAndSpecs: boolean
  allowCustomsSummary: boolean
  allowPlatformOutcomes: boolean
  allowBrowsingTopics: boolean
  allowMaskedContactRole: boolean
  // 红线禁传字段（默认强制脱敏拦截）
  blockRawPhoneAndWhatsapp: boolean
  blockRawPersonalEmail: boolean
  blockPiPriceAndBankSlip: boolean
}

export type AiUsageStatus = 'success' | 'fallback_success' | 'failed' | 'quota_blocked'

export interface AiUsageRecord {
  id: string
  calledAt: string
  actorId: string
  actorName: string
  actorDept: string
  scenarioKey: AiFunctionKey
  scenarioTitle: string
  moduleLabel: string
  modelConfigId: string
  modelBrand: string
  modelId: string
  provider: LlmProviderType
  companyId?: string
  companyName?: string
  promptTokens: number
  completionTokens: number
  totalTokens: number
  estimatedCostUsd: number
  latencyMs: number
  status: AiUsageStatus
  note?: string
}

export type FieldTargetEntity = 'lead' | 'company'

export type FieldInputType =
  | 'text'
  | 'textarea'
  | 'select'
  | 'multiselect'
  | 'number'
  | 'date'
  | 'url'
  | 'boolean'

export type FieldGroupCategory =
  | '基础识别信息'
  | '联系人与触达'
  | '再生资源业务属性'
  | '平台认证与会员'
  | '跟进与风控状态'
  | '自定义业务扩展'

export interface CrmFieldConfig {
  id: string
  entity: FieldTargetEntity
  fieldKey: string
  label: string
  group: FieldGroupCategory
  inputType: FieldInputType
  isPreset: boolean
  coreLocked?: boolean
  visibleInForm: boolean
  visibleInTable: boolean
  required: boolean
  placeholder: string
  options?: string[]
  sortOrder: number
  updatedAt: string
}

export interface CustomRecycleRule {
  id: string
  name: string
  targetEntity: 'company' | 'lead'
  scopeLabel: string
  noFirstContactDays: number
  noContactDays: number
  noEffectiveCommDays: number
  warnBeforeDays: number
  enabled: boolean
  createdBy: string
  updatedAt: string
}

export interface PublicPoolClaimLimitConfig {
  enabled: boolean
  maxClaimPerDay: number
  maxPrivateCustomers: number
  maxPrivateLeads: number
  cooldownDaysAfterReturn: number
  requireActiveSalesRole: boolean
  manualReturnReasonRequired: boolean
}

export interface ManualPoolReasonItem {
  id: string
  label: string
  desc?: string
  enabled: boolean
  createdBy: string
  createdAt: string
}

export interface RecycleRulesConfig {
  meetingExecutionMode: 'auto_recycle' | 'remind_only_paused'
  leadRecycleEnabled: boolean
  leadNoFirstContactDays: number
  leadNoFollowUpDays: number
  leadWarnBeforeDays: number
  leadMaxHoldPerSales: number
  customerRecycleEnabled: boolean
  customerNoFirstContactDays: number
  customerNoContactDays: number
  customerNoEffectiveCommDays: number
  customerWarnBeforeDays: number
  exemptActivePaidMembers: boolean
  exemptWithOpenTaskSchedule: boolean
  exemptSyncAnomalyRecords: boolean
  exemptDisputePendingReview: boolean
  whitelistAccountIds: string[]
  customRules: CustomRecycleRule[]
  poolClaimLimit: PublicPoolClaimLimitConfig
  manualPoolReasonRequired: boolean
  manualPoolReasons: ManualPoolReasonItem[]
  updatedAt: string
  updatedBy: string
}

export interface ManualBlacklistRecord {
  id: string
  companyName: string
  contactInfo: string
  country: string
  reason: string
  addedBy: string
  addedAt: string
  linkedDomain?: string
}

export interface ArchivedBlacklistedCompanyData {
  companyId: string
  archivedAt: string
  prevFollowUpStage?: CompanyAccount['followUpStage']
  leads: SharedLeadSummary[]
  suspendedTasks: SharedCrmTask[]
}

export interface BlacklistPolicyConfig {
  interceptBatchImport: boolean
  interceptSegmentEmail: boolean
  interceptPoolClaimAndAssign: boolean
  requireDualApprovalForFraud: boolean
  onlyAdminCanLiftBlacklist: boolean
  blockedDomains: string[]
  riskKeywords: string[]
  manualBlacklistRecords?: ManualBlacklistRecord[]
  archivedCompanyData?: Record<string, ArchivedBlacklistedCompanyData>
  updatedAt: string
}

export interface PlatformSyncTicket {
  id: string
  eventId: string
  platformAccount: string
  companyId: string
  companyCode: string
  companyName: string
  eventType: '企业行为流同步' | '企业认证状态推送' | '店铺视频审核回调' | '历史补录幂等校验'
  syncState: 'anomaly' | 'conflict_pending' | 'idempotent_skipped' | 'synced'
  failReason: string
  occurredAt: string
  lastSyncAt: string
  isHistoricalBackfill: boolean
  resolvedNote?: string
}

export type OrderMembershipTier = 'Bronze' | 'Silver' | 'Gold' | 'Diamond'

export type OrderPaymentMethod =
  | '国际电汇 (T/T Wire)'
  | 'Stripe 企业信用卡'
  | 'PayPal 跨境商户'
  | '人民币对公转账'
  | '线下展会水单核销'

export type OrderPaymentStatus =
  | 'paid'            // 已支付
  | 'pending_verify'  // 水单待核销
  | 'unpaid'          // 待支付
  | 'refunded'        // 已退款
  | 'cancelled'       // 已关闭

export type OrderSyncCrmState = 'synced' | 'pending_sync' | 'sync_anomaly' | 'revoked'

export type OrderSourceType = 'platform_sync' | 'crm_manual'

export interface PlatformOrderLogEntry {
  time: string
  actor: string
  action: string
}

export interface PlatformOrderItem {
  id: string
  orderNo: string
  orderSource?: OrderSourceType
  createdByName?: string
  verifiedByName?: string
  companyId: string
  companyCode: string
  companyName: string
  country: string
  buyerContactName: string
  buyerContactEmail: string
  operatorName: string
  operatorDept: string
  orderType: '新签开通' | '到期续费' | '升级补差' | '定向授牌'
  membershipTier: OrderMembershipTier
  durationYears: string
  yearCount: number
  periodStart: string
  periodEnd: string
  paymentMethod: OrderPaymentMethod
  paymentStatus: OrderPaymentStatus
  currency: 'USD' | 'CNY'
  listAmount: number
  discountAmount: number
  paidAmount: number
  piNumber: string
  transactionRef: string
  invoiceStatus: '已开具 Commercial Invoice' | '待开票' | '已作废'
  crmSyncState: OrderSyncCrmState
  createdAt: string
  paidAt: string | null
  lastSyncedAt: string
  platformOrderUrl: string
  deliverablesSummary: string
  remark: string
  syncLogs: PlatformOrderLogEntry[]
}

export type AuditRiskLevel = 'normal' | 'sensitive' | 'critical'

export type OperationActionType =
  | '添加线索/客户'
  | '导入数据'
  | '导出数据'
  | '编辑资料'
  | '删除记录'
  | '合并档案'
  | '转移/指派'
  | '认领/退回公海'
  | '线索转客户'
  | '修改密码/安全手机'
  | '修改权限'
  | '账号与部门变更'
  | '订单与会员核销'
  | '黑名单风控'
  | '邮件与日程协同'
  | '登录与会话'
  | '系统与AI配置'

export type OperationTargetEntity =
  | '线索'
  | '公司客户'
  | '员工账号'
  | '权限策略'
  | '平台订单'
  | '邮件与日程'
  | '系统规则'

export interface AdminAuditLogItem {
  id: string
  occurredAt: string
  actorId?: string
  actorName: string
  actorDept?: string
  actorRole: string
  moduleCode: string
  actionCategory:
    | '部门与账号管理'
    | '账号权限变更'
    | 'AI模型与脱敏配置'
    | '字段与字典设置'
    | '客户回收规则'
    | '黑名单风控加解锁'
    | '平台审核与同步'
    | '数据导入导出与指派'
    | '线索与客户操作'
    | '账号安全与登录'
  actionType?: OperationActionType
  targetEntity?: OperationTargetEntity
  companyId?: string
  riskLevel: AuditRiskLevel
  resultStatus?: '成功' | '已拦截'
  targetLabel: string
  summary: string
  beforeSnapshot?: string
  afterSnapshot?: string
  ipAddress: string
  deviceLabel?: string
}
