import type { ModuleId, UserRole } from '../../shared/types'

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
  name: string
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

export interface SecondaryBoundEmail {
  id: string
  email: string
  label: string
  verified: boolean
  boundAt: string
}

export interface PersonalSocialLinks {
  whatsapp: string
  linkedin: string
  wechat: string
  telegram: string
  skype: string
}

export interface LoginDeviceSession {
  id: string
  deviceLabel: string
  ipAddress: string
  loginMethod: '密码登录' | '测试快捷登录'
  loginAt: string
  lastActiveAt: string
  isCurrent: boolean
}

export interface PersonalNotificationPrefs {
  taskDueRemind: boolean
  taskAdvanceMinutes: 15 | 30 | 60
  customerEffectiveReply: boolean
  membershipExpire30d: boolean
  platformAuditStatusChange: boolean
  recycleWarningNotice: boolean
}

export interface PersonalLocalePrefs {
  uiLanguage: 'zh-CN' | 'en-US'
  localTimezone: string
  customerRefTimezone: string
  dateFormat: 'YYYY-MM-DD' | 'DD/MM/YYYY' | 'MM/DD/YYYY'
}

export type PersonalSubTabKey =
  | 'account_info'
  | 'notification_prefs'
  | 'locale_timezone'
  | 'email_settings'

export interface PersonalAccountProfile {
  accountId: string
  avatarDataUrl: string
  avatarTheme: AvatarThemeKey
  avatarText: string
  englishName: string
  jobTitleEn: string
  primaryEmailVerified: boolean
  secondaryEmails: SecondaryBoundEmail[]
  publicEmail: string
  officePhone: string
  faxNumber: string
  backupContact: string
  officeLocation: string
  bioNote: string
  sunshinePlatformAccount: string
  autoLaunchDesktopClient: boolean
  notificationPrefs: PersonalNotificationPrefs
  localePrefs: PersonalLocalePrefs
  socialLinks: PersonalSocialLinks
  passwordPlain: string
  passwordUpdatedAt: string
  mustChangePassword: boolean
  twoFactorEnabled: boolean
  twoFactorChannel: 'email' | 'authenticator'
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
}

export type LlmProviderType = 'deepseek' | 'openai' | 'gemini' | 'custom'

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
  isPrimaryFor: ('backcheck' | 'credit' | 'followup')[]
  isFallback: boolean
  latencyMs: number | null
  lastTestedAt: string | null
  healthStatus: 'healthy' | 'standby' | 'untested'
}

export interface AiScenarioTemplate {
  key: 'backcheck' | 'credit' | 'followup'
  title: string
  subtitle: string
  enabled: boolean
  assignedModelConfigId: string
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
  updatedAt: string
  updatedBy: string
}

export interface BlacklistPolicyConfig {
  interceptBatchImport: boolean
  interceptSegmentEmail: boolean
  interceptPoolClaimAndAssign: boolean
  requireDualApprovalForFraud: boolean
  onlyAdminCanLiftBlacklist: boolean
  blockedDomains: string[]
  riskKeywords: string[]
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

export type OrderSyncCrmState = 'synced' | 'pending_sync' | 'sync_anomaly'

export interface PlatformOrderLogEntry {
  time: string
  actor: string
  action: string
}

export interface PlatformOrderItem {
  id: string
  orderNo: string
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

export interface AdminAuditLogItem {
  id: string
  occurredAt: string
  actorName: string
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
  riskLevel: AuditRiskLevel
  targetLabel: string
  summary: string
  beforeSnapshot?: string
  afterSnapshot?: string
  ipAddress: string
}
