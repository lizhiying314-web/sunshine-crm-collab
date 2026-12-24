import type { ModuleId, UserRole } from '../../shared/types'

export type AccountStatus = 'active' | 'disabled' | 'handover_done'

export interface DepartmentGroup {
  id: string
  deptName: string
  groupName: string
  leaderName: string
  memberCount?: number
  description: string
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
  status: AccountStatus
  lastLoginAt: string
  handoverTo?: string
  handoverAt?: string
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
  coreLocked?: boolean // 主键核心字段不可隐藏/取消必填
  visibleInForm: boolean
  visibleInTable: boolean
  required: boolean
  placeholder: string
  options?: string[]   // 单选/多选标准字典值（如首次来源、展会场次、主营废料等）
  sortOrder: number
  updatedAt: string
}

export interface RecycleRulesConfig {
  // 会议手写 × 标记：支持首期“仅到期提醒不自动划转”或“开启自动移除”
  meetingExecutionMode: 'auto_recycle' | 'remind_only_paused'
  // 线索移除规则（个人线索 -> 移除回总的线索库）
  leadRecycleEnabled: boolean
  leadNoFirstContactDays: number
  leadNoFollowUpDays: number
  leadWarnBeforeDays: number
  leadMaxHoldPerSales: number
  // 公司客户移除规则（我的客户 -> 移除回公海）
  customerRecycleEnabled: boolean
  customerNoFirstContactDays: number
  customerNoContactDays: number
  customerNoEffectiveCommDays: number // 基于 lastEffectiveCommAt，防止群发刷活跃
  customerWarnBeforeDays: number
  // 强制豁免保护规则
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

export type AuditRiskLevel = 'normal' | 'sensitive' | 'critical'

export interface AdminAuditLogItem {
  id: string
  occurredAt: string
  actorName: string
  actorRole: string
  moduleCode: string
  actionCategory:
    | '组织与离职交接'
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
