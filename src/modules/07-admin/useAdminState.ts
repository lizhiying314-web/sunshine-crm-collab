import { reactive, ref, watch } from 'vue'
import type { ModuleId, UserRole } from '../../shared/types'
import { formatNowTimestamp, notifyToast, useCrmStore } from '../../shared/crmSharedStore'
import type {
  AccountPermissionProfile,
  AdminAccountItem,
  AdminAuditLogItem,
  AiDataBoundaryConfig,
  AiScenarioTemplate,
  AuditRiskLevel,
  AvatarThemeKey,
  BlacklistPolicyConfig,
  CrmFieldConfig,
  DataVisibilityScope,
  DepartmentGroup,
  LlmModelConfig,
  ModuleGranularPerm,
  PersonalAccountProfile,
  PlatformOrderItem,
  PlatformSyncTicket,
  RecycleRulesConfig,
} from './adminTypes'

const ADMIN_STORAGE_KEY = 'sunshine.crm.admin.v3'
const AUTH_STORAGE_KEY = 'sunshine.crm.auth.v1'
export const DEFAULT_DEMO_PASSWORD = 'Sun@2026'

const MODULE_LIST: { id: ModuleId; name: string; specialLabel: string }[] = [
  { id: '01-workbench', name: '01 My工作台', specialLabel: '代办改期与跨组督办' },
  { id: '02-dashboard', name: '02 数据看板', specialLabel: '查看全团队业绩排行' },
  { id: '03-email', name: '03 邮件中心', specialLabel: '发起客群批量营销群发' },
  { id: '04-dedup', name: '04 客户查重', specialLabel: '执行主副档案合并归并' },
  { id: '05-leads', name: '05 线索库', specialLabel: '公海认领与线索转客户' },
  { id: '06-customers', name: '06 公司客户', specialLabel: '信用评级确认与会员登记' },
  { id: '07-admin', name: '07 平台管理', specialLabel: '修改系统规则与解除禁联' },
]

export function buildRoleDefaultModules(role: UserRole, isSuperAdmin = false): ModuleGranularPerm[] {
  return MODULE_LIST.map((m) => {
    if (isSuperAdmin || role === 'admin') {
      return {
        moduleId: m.id,
        moduleName: m.name,
        canView: true,
        canCreate: true,
        canEdit: true,
        canDelete: true,
        canImport: true,
        canExport: true,
        canAssign: true,
        specialLabel: m.specialLabel,
        canSpecial: true,
      }
    }
    if (role === 'manager') {
      const isAdminMod = m.id === '07-admin'
      return {
        moduleId: m.id,
        moduleName: m.name,
        canView: true,
        canCreate: !isAdminMod,
        canEdit: !isAdminMod,
        canDelete: m.id === '05-leads' || m.id === '04-dedup',
        canImport: !isAdminMod,
        canExport: true,
        canAssign: !isAdminMod,
        specialLabel: m.specialLabel,
        canSpecial: !isAdminMod,
      }
    }
    if (role === 'auditor') {
      const canSee = m.id === '06-customers' || m.id === '04-dedup' || m.id === '07-admin'
      return {
        moduleId: m.id,
        moduleName: m.name,
        canView: canSee,
        canCreate: false,
        canEdit: false,
        canDelete: false,
        canImport: false,
        canExport: false,
        canAssign: false,
        specialLabel: m.specialLabel,
        canSpecial: false,
      }
    }
    const isSysAdmin = m.id === '07-admin'
    return {
      moduleId: m.id,
      moduleName: m.name,
      canView: !isSysAdmin,
      canCreate: !isSysAdmin && m.id !== '02-dashboard',
      canEdit: !isSysAdmin && m.id !== '02-dashboard',
      canDelete: false,
      canImport: m.id === '05-leads' || m.id === '06-customers',
      canExport: false,
      canAssign: false,
      specialLabel: m.specialLabel,
      canSpecial: m.id === '05-leads' || m.id === '03-email' || m.id === '06-customers',
    }
  })
}

export function buildPermissionProfileForAccount(acc: AdminAccountItem): AccountPermissionProfile {
  const isSuper = acc.isSuperAdmin || acc.role === 'admin'
  const isMgr = !isSuper && acc.role === 'manager'
  const isAud = acc.role === 'auditor'

  let visibilityScope: DataVisibilityScope = 'self_and_pool'
  if (isSuper) visibilityScope = 'all_platform'
  else if (isMgr) visibilityScope = 'department'
  else if (isAud) visibilityScope = 'audit_only'

  return {
    accountId: acc.id,
    accountName: acc.name,
    isSuperAdmin: isSuper,
    visibilityScope,
    maskUnclaimedPool: !isSuper && !isMgr && !isAud,
    canImportData: isSuper || isMgr || acc.role === 'sales',
    canExportData: isSuper || isMgr,
    canDeleteRecord: isSuper,
    canEditRecord: !isAud,
    canAssignLead: isSuper || isMgr,
    canAssignCustomer: isSuper || isMgr,
    canBatchMarketing: isSuper || isMgr || acc.role === 'sales',
    canShareSegment: isSuper || isMgr,
    canLiftBlacklist: isSuper,
    canModifyPermissions: isSuper,
    updatedAt: '2026-12-24 09:00',
    updatedBy: '刘刚',
    modules: buildRoleDefaultModules(acc.role, isSuper),
  }
}

const SEED_PERSONAL_EXTRAS: Record<
  string,
  {
    theme: AvatarThemeKey
    enName: string
    enTitle: string
    ext: string
    whatsapp: string
    linkedin: string
    wechat: string
    bio: string
  }
> = {
  'staff-liu': {
    theme: 'brand',
    enName: 'Allan Liu',
    enTitle: 'General Manager',
    ext: '0574-8790-8001',
    whatsapp: '+86 138 0013 8001',
    linkedin: 'https://www.linkedin.com/in/allan-liu-sunshine',
    wechat: 'Sunshine_Allan',
    bio: '全面统筹 SUNSHINE 国际再生资源 B2B 平台运营、风控决策与全球大客户合作。',
  },
  'staff-huang': {
    theme: 'teal',
    enName: 'Jacob Huang',
    enTitle: 'Team Lead · North America & Europe',
    ext: '0574-8790-8002',
    whatsapp: '+86 138 0013 8002',
    linkedin: 'https://www.linkedin.com/in/jacob-huang-scrap',
    wechat: 'Sunshine_Jiabao',
    bio: '负责欧美再生铜铝、废钢及再生塑料大客户团队管理与年度会员续签。',
  },
  'staff-li': {
    theme: 'navy',
    enName: 'Zhiying Li',
    enTitle: 'Senior Account Specialist',
    ext: '0574-8790-8003',
    whatsapp: '+86 138 0013 8003',
    linkedin: 'https://www.linkedin.com/in/zhiying-li-sunshine',
    wechat: 'Sunshine_Zhiying',
    bio: '专注海外再生资源企业客户深耕、展会转化与企业信用评级跟进。',
  },
  'staff-chen': {
    theme: 'amber',
    enName: 'Qianqian Chen',
    enTitle: 'Global Trade Specialist',
    ext: '0574-8790-8004',
    whatsapp: '+86 138 0013 8004',
    linkedin: 'https://www.linkedin.com/in/qianqian-chen-recycling',
    wechat: 'Sunshine_Qianqian',
    bio: '负责北美无涂层亮铜、HDPE/PET 再生颗粒采购商日常对接与续费回访。',
  },
  'staff-shan': {
    theme: 'slate',
    enName: 'Lintao Shan',
    enTitle: 'Global Trade Specialist',
    ext: '0574-8790-8005',
    whatsapp: '+86 138 0013 8005',
    linkedin: 'https://www.linkedin.com/in/lintao-shan-sunshine',
    wechat: 'Sunshine_Lintao',
    bio: '负责海外再生金属供需开发、客群精准邮件触达与询盘撮合。',
  },
  'staff-wu': {
    theme: 'rose',
    enName: 'Xinhua Wu',
    enTitle: 'Account & Data Specialist',
    ext: '0574-8790-8006',
    whatsapp: '+86 138 0013 8006',
    linkedin: 'https://www.linkedin.com/in/xinhua-wu-sunshine',
    wechat: 'Sunshine_Xinhua',
    bio: '负责新兴市场采购商开发、跨渠道客户查重归并与主档维护。',
  },
  'staff-xiao': {
    theme: 'teal',
    enName: 'Nan Xiao',
    enTitle: 'Lead Development Specialist',
    ext: '0574-8790-8007',
    whatsapp: '+86 138 0013 8007',
    linkedin: 'https://www.linkedin.com/in/nan-xiao-sunshine',
    wechat: 'Sunshine_XiaoNan',
    bio: '负责国际展会与官网新注册个人线索首联跟进及高潜客户孵化。',
  },
  'staff-auditor': {
    theme: 'slate',
    enName: 'Compliance Audit Desk',
    enTitle: 'Platform Verification Auditor',
    ext: '0574-8790-8008',
    whatsapp: '',
    linkedin: '',
    wechat: 'Sunshine_Audit',
    bio: '负责对接 SUNSHINE 平台后台企业资质认证与会员店铺合规核验。',
  },
}

export function buildDefaultPersonalProfile(
  acc: AdminAccountItem,
  initialPassword = DEFAULT_DEMO_PASSWORD
): PersonalAccountProfile {
  const extra = SEED_PERSONAL_EXTRAS[acc.id]
  const emailPrefix = acc.email.split('@')[0] || 'member'
  const seedTotpSuffix = acc.staffCode.replace(/[^A-Z0-9]/gi, '').padEnd(4, 'X').slice(0, 4).toUpperCase()
  return {
    accountId: acc.id,
    avatarDataUrl: '',
    avatarTheme: extra?.theme || (acc.isSuperAdmin ? 'brand' : 'teal'),
    avatarText: acc.name.slice(0, 1),
    englishName: extra?.enName || emailPrefix.replace(/[._-]/g, ' '),
    jobTitleEn:
      extra?.enTitle ||
      (acc.role === 'admin'
        ? 'System Administrator'
        : acc.role === 'manager'
          ? 'Team Manager'
          : acc.role === 'auditor'
            ? 'Compliance Auditor'
            : 'Global Trade Specialist'),
    primaryEmailVerified: true,
    secondaryEmails:
      acc.role !== 'auditor'
        ? [
            {
              id: `sec-mail-${acc.id}`,
              email: `${emailPrefix}.trade@sunshine-b2b.com`,
              label: '外贸业务备份邮箱',
              verified: true,
              boundAt: '2026-11-15 10:00',
            },
          ]
        : [],
    officePhone: extra?.ext || '0574-8790-8000',
    publicEmail: acc.email,
    faxNumber: '',
    backupContact: '',
    officeLocation: '浙江宁波 · 正阳信息总部大厦',
    bioNote: extra?.bio || '负责 SUNSHINE 国际再生资源平台海外客户拓展与贸易服务。',
    sunshinePlatformAccount: '',
    autoLaunchDesktopClient: true,
    notificationPrefs: {
      taskDueRemind: true,
      taskAdvanceMinutes: 30,
      customerEffectiveReply: true,
      membershipExpire30d: true,
      platformAuditStatusChange: true,
      recycleWarningNotice: true,
    },
    localePrefs: {
      uiLanguage: 'zh-CN',
      localTimezone: 'UTC+08:00 中国标准时间 (北京 / 宁波)',
      customerRefTimezone: 'UTC-05:00 北美东部时间 (纽约 / 休斯顿)',
      dateFormat: 'YYYY-MM-DD',
    },
    socialLinks: {
      whatsapp: extra?.whatsapp || '',
      linkedin: extra?.linkedin || '',
      wechat: extra?.wechat || '',
      telegram: '',
      skype: '',
    },
    passwordPlain: initialPassword,
    passwordUpdatedAt: '2026-12-01 09:00',
    mustChangePassword: false,
    twoFactorEnabled: false,
    twoFactorChannel: 'email',
    totpSecret: `JBSW Y3DP EHPK ${seedTotpSuffix}`,
    totpBound: false,
    failedLoginAttempts: 0,
    lockoutUntil: null,
    // 初始不再伪造“当前浏览器在线”会话；仅真实登录后才产生当前在线终端记录
    sessions: [],
    updatedAt: '2026-12-24 09:00',
  }
}

function createInitialAdminState() {
  const departments: DepartmentGroup[] = [
    {
      id: 'dept-1',
      deptCode: 'DEPT-01',
      deptName: '平台总经办',
      leaderNames: ['刘刚'],
      status: 'active',
    },
    {
      id: 'dept-2',
      deptCode: 'DEPT-02',
      deptName: '国际业务一部',
      leaderNames: ['黄家宝', '李志颖'],
      status: 'active',
    },
    {
      id: 'dept-3',
      deptCode: 'DEPT-03',
      deptName: '风控审核组',
      leaderNames: ['平台审核岗'],
      status: 'active',
    },
  ]

  const accounts: AdminAccountItem[] = [
    {
      id: 'staff-liu',
      staffCode: 'SUN-001',
      name: '刘刚',
      email: 'allan.liu@sunshinescrap.com',
      phone: '138-0013-8001',
      department: '平台总经办',
      groupName: '系统管理与经营决策组',
      role: 'admin',
      roleLabel: '总经理',
      isSuperAdmin: true,
      isSystemSeed: true,
      status: 'active',
      lastLoginAt: '2026-12-24 14:50',
    },
    {
      id: 'staff-huang',
      staffCode: 'SUN-002',
      name: '黄家宝',
      email: 'jiabao.huang@sunshinescrap.com',
      phone: '138-0013-8002',
      department: '国际业务一部',
      groupName: '北美与欧洲大客户组 (A组)',
      role: 'manager',
      roleLabel: '业务组长',
      isSuperAdmin: false,
      isSystemSeed: true,
      status: 'active',
      lastLoginAt: '2026-12-24 14:20',
    },
    {
      id: 'staff-li',
      staffCode: 'SUN-003',
      name: '李志颖',
      email: 'zhiying.li@sunshinescrap.com',
      phone: '138-0013-8003',
      department: '国际业务一部',
      groupName: '新兴市场与展会转化组 (B组)',
      role: 'sales',
      roleLabel: '业务员（框架总控）',
      isSuperAdmin: false,
      isSystemSeed: true,
      status: 'active',
      lastLoginAt: '2026-12-24 14:35',
    },
    {
      id: 'staff-chen',
      staffCode: 'SUN-004',
      name: '陈倩倩',
      email: 'qianqian.chen@sunshinescrap.com',
      phone: '138-0013-8004',
      department: '国际业务一部',
      groupName: '北美与欧洲大客户组 (A组)',
      role: 'sales',
      roleLabel: '业务员',
      isSuperAdmin: false,
      isSystemSeed: true,
      status: 'active',
      lastLoginAt: '2026-12-24 13:55',
    },
    {
      id: 'staff-shan',
      staffCode: 'SUN-005',
      name: '单林涛',
      email: 'lintao.shan@sunshinescrap.com',
      phone: '138-0013-8005',
      department: '国际业务一部',
      groupName: '北美与欧洲大客户组 (A组)',
      role: 'sales',
      roleLabel: '业务员',
      isSuperAdmin: false,
      isSystemSeed: true,
      status: 'active',
      lastLoginAt: '2026-12-24 11:40',
    },
    {
      id: 'staff-wu',
      staffCode: 'SUN-006',
      name: '吴欣华',
      email: 'xinhua.wu@sunshinescrap.com',
      phone: '138-0013-8006',
      department: '国际业务一部',
      groupName: '新兴市场与展会转化组 (B组)',
      role: 'sales',
      roleLabel: '业务员',
      isSuperAdmin: false,
      isSystemSeed: true,
      status: 'active',
      lastLoginAt: '2026-12-24 10:25',
    },
    {
      id: 'staff-xiao',
      staffCode: 'SUN-007',
      name: '肖楠',
      email: 'nan.xiao@sunshinescrap.com',
      phone: '138-0013-8007',
      department: '国际业务一部',
      groupName: '新兴市场与展会转化组 (B组)',
      role: 'sales',
      roleLabel: '业务员',
      isSuperAdmin: false,
      isSystemSeed: true,
      status: 'active',
      lastLoginAt: '2026-12-24 11:12',
    },
    {
      id: 'staff-auditor',
      staffCode: 'SUN-008',
      name: '平台审核岗',
      email: 'audit@sunshinescrap.com',
      phone: '138-0013-8008',
      department: '风控审核组',
      groupName: '平台资质与店铺合规组',
      role: 'auditor',
      roleLabel: '审核专员（仅阅审批）',
      isSuperAdmin: false,
      isSystemSeed: true,
      status: 'active',
      lastLoginAt: '2026-12-24 09:30',
    },
  ]

  const permissions: AccountPermissionProfile[] = accounts.map((acc) =>
    buildPermissionProfileForAccount(acc)
  )

  const personalProfiles: PersonalAccountProfile[] = accounts.map((acc) =>
    buildDefaultPersonalProfile(acc)
  )

  const llmModels: LlmModelConfig[] = [
    {
      id: 'llm-deepseek',
      provider: 'deepseek',
      brandName: 'DeepSeek (深度求索)',
      modelId: 'deepseek-chat (DeepSeek-V3 / R1)',
      accessMode: '官方 API 直连',
      endpointUrl: 'https://api.deepseek.com/v1/chat/completions',
      apiKeyMasked: 'sk-ds-98f2************c41a',
      temperature: 0.2,
      maxTokens: 4096,
      enabled: true,
      isPrimaryFor: ['backcheck', 'credit'],
      isFallback: false,
      latencyMs: 380,
      lastTestedAt: '2026-12-24 09:15',
      healthStatus: 'healthy',
    },
    {
      id: 'llm-chatgpt',
      provider: 'openai',
      brandName: 'ChatGPT (OpenAI)',
      modelId: 'gpt-4o-2024-11-20',
      accessMode: '企业合规代理网关',
      endpointUrl: 'https://ai-gateway.sunshinescrap.com/openai/v1',
      apiKeyMasked: 'sk-proj-71a9************e802',
      temperature: 0.4,
      maxTokens: 4096,
      enabled: true,
      isPrimaryFor: ['followup'],
      isFallback: false,
      latencyMs: 520,
      lastTestedAt: '2026-12-24 09:16',
      healthStatus: 'healthy',
    },
    {
      id: 'llm-gemini',
      provider: 'gemini',
      brandName: 'Google Gemini',
      modelId: 'gemini-2.5-pro',
      accessMode: '企业合规代理网关',
      endpointUrl: 'https://ai-gateway.sunshinescrap.com/gemini/v1beta',
      apiKeyMasked: 'AIzaSyB4************9KqW',
      temperature: 0.3,
      maxTokens: 8192,
      enabled: true,
      isPrimaryFor: [],
      isFallback: true,
      latencyMs: 440,
      lastTestedAt: '2026-12-24 09:18',
      healthStatus: 'healthy',
    },
  ]

  const aiBoundary: AiDataBoundaryConfig = {
    allowCompanyBasic: true,
    allowMaterialsAndSpecs: true,
    allowCustomsSummary: true,
    allowPlatformOutcomes: true,
    allowBrowsingTopics: true,
    allowMaskedContactRole: true,
    blockRawPhoneAndWhatsapp: true,
    blockRawPersonalEmail: true,
    blockPiPriceAndBankSlip: true,
  }

  const aiTemplates: AiScenarioTemplate[] = [
    {
      key: 'backcheck',
      title: '企业背调与海关提单核验模型',
      subtitle: '拉取企业规模、主营再生品类、进出口记录与合规风险摘要',
      enabled: true,
      assignedModelConfigId: 'llm-deepseek',
      allowedRoles: ['admin', 'manager', 'sales'],
      requireHumanConfirm: false,
      variables: ['{{company_name}}', '{{country}}', '{{company_type}}', '{{main_materials}}', '{{website}}'],
      systemPrompt:
        '你是 SUNSHINE 国际再生资源 B2B 平台的高级企业背调分析师。请针对企业 {{company_name}}（国家：{{country}}，类型：{{company_type}}，主营废料：{{main_materials}}，官网：{{website}}），从企业实体规模、海关进出口提单频次、ISRI/BIR/EuRIC 行业协会资质及巴塞尔合规角度输出结构化背调报告。严禁臆造未验证的联系方式。',
      updatedAt: '2026-12-23 18:20',
    },
    {
      key: 'credit',
      title: 'S / A / B / C 企业信用预评模板',
      subtitle: '严格遵守会议圈注：企业信用、平台活跃度、付费意向三者分开评估，须人工复核留痕',
      enabled: true,
      assignedModelConfigId: 'llm-deepseek',
      allowedRoles: ['admin', 'manager', 'sales'],
      requireHumanConfirm: true,
      variables: ['{{company_name}}', '{{company_scale}}', '{{import_export}}', '{{compliance_note}}', '{{activity_level}}'],
      systemPrompt:
        '请基于 {{company_name}} 的实体规模（{{company_scale}}）、海关提单（{{import_export}}）与合规记录（{{compliance_note}}），给出 S / A / B / C 四档企业信用预评建议与核验依据。注意红线：不得将平台活跃度（{{activity_level}}）或短期付费意向混入企业信用等级，最终评级必须经业务员或主管人工复核确认。',
      updatedAt: '2026-12-23 18:25',
    },
    {
      key: 'followup',
      title: '中英双语跟进建议与破冰话术模板',
      subtitle: '结合会员周期 ROI 成果账单、当前卡点与行情订阅偏好生成外贸跟进草稿',
      enabled: true,
      assignedModelConfigId: 'llm-chatgpt',
      allowedRoles: ['admin', 'manager', 'sales'],
      requireHumanConfirm: false,
      variables: ['{{company_name}}', '{{contact_title}}', '{{current_tier}}', '{{outcomes_summary}}', '{{current_obstacle}}'],
      systemPrompt:
        '你是资深国际废金属与再生塑料大客户顾问。针对 {{company_name}}（对接人职务：{{contact_title}}，当前会员：{{current_tier}}），结合其本周期站内成果（{{outcomes_summary}}）与当前跟进阻碍（{{current_obstacle}}），输出：1) 两条中文破冰切入建议；2) 一封地道、克制且有数据支撑的英文商务跟进邮件/WhatsApp草稿。',
      updatedAt: '2026-12-24 09:05',
    },
  ]

  const fields: CrmFieldConfig[] = [
    {
      id: 'fld-l-1',
      entity: 'lead',
      fieldKey: 'name',
      label: '联系人姓名',
      group: '基础识别信息',
      inputType: 'text',
      isPreset: true,
      coreLocked: true,
      visibleInForm: true,
      visibleInTable: true,
      required: true,
      placeholder: '请输入外商联系人全名，如 Evan Lee',
      sortOrder: 1,
      updatedAt: '2026-12-20',
    },
    {
      id: 'fld-l-2',
      entity: 'lead',
      fieldKey: 'companyName',
      label: '所属企业名称',
      group: '基础识别信息',
      inputType: 'text',
      isPreset: true,
      coreLocked: true,
      visibleInForm: true,
      visibleInTable: true,
      required: true,
      placeholder: '线索关联公司名（支持未认证先建档）',
      sortOrder: 2,
      updatedAt: '2026-12-20',
    },
    {
      id: 'fld-l-3',
      entity: 'lead',
      fieldKey: 'email',
      label: '工作邮箱',
      group: '联系人与触达',
      inputType: 'text',
      isPreset: true,
      visibleInForm: true,
      visibleInTable: true,
      required: true,
      placeholder: 'name@company.com（用于查重与平台账号匹配）',
      sortOrder: 3,
      updatedAt: '2026-12-20',
    },
    {
      id: 'fld-l-4',
      entity: 'lead',
      fieldKey: 'whatsapp',
      label: 'WhatsApp / 国际电话',
      group: '联系人与触达',
      inputType: 'text',
      isPreset: true,
      visibleInForm: true,
      visibleInTable: true,
      required: false,
      placeholder: '+1-xxx-xxx-xxxx（公海未认领自动脱敏）',
      sortOrder: 4,
      updatedAt: '2026-12-20',
    },
    {
      id: 'fld-l-5',
      entity: 'lead',
      fieldKey: 'country',
      label: '国家 / 地区',
      group: '基础识别信息',
      inputType: 'select',
      isPreset: true,
      visibleInForm: true,
      visibleInTable: true,
      required: true,
      placeholder: '请选择国家地区',
      options: ['美国', '德国', '加拿大', '波兰', '阿联酋', '墨西哥', '日本', '韩国', '马来西亚', '印度'],
      sortOrder: 5,
      updatedAt: '2026-12-20',
    },
    {
      id: 'fld-l-6',
      entity: 'lead',
      fieldKey: 'interestedMaterial',
      label: '意向再生品类',
      group: '再生资源业务属性',
      inputType: 'multiselect',
      isPreset: true,
      visibleInForm: true,
      visibleInTable: true,
      required: true,
      placeholder: '选择关注的废金属或再生塑料品类',
      options: ['废紫铜 (#1/#2 Copper)', '废黄铜 (Honey)', '再生铝锭 (ADC12/Zorba)', '再生塑料 (HDPE/PET)', '废电机拆解铜 (Elmo)', '散热器铜铝水箱 (Ocean)', '不锈钢 304/316'],
      sortOrder: 6,
      updatedAt: '2026-12-22',
    },
    {
      id: 'fld-l-7',
      entity: 'lead',
      fieldKey: 'source',
      label: '首次来源渠道',
      group: '基础识别信息',
      inputType: 'select',
      isPreset: true,
      visibleInForm: true,
      visibleInTable: true,
      required: true,
      placeholder: '首次获客渠道字典',
      options: ['展会', '官网', '社媒', '公开名录', '老客转介绍'],
      sortOrder: 7,
      updatedAt: '2026-12-22',
    },
    {
      id: 'fld-l-custom-1',
      entity: 'lead',
      fieldKey: 'custom_monthly_tonnage',
      label: '预估月采购/供应吨数 (MT)',
      group: '自定义业务扩展',
      inputType: 'number',
      isPreset: false,
      visibleInForm: true,
      visibleInTable: true,
      required: false,
      placeholder: '例如：200',
      sortOrder: 8,
      updatedAt: '2026-12-24',
    },
    {
      id: 'fld-l-custom-2',
      entity: 'lead',
      fieldKey: 'custom_linkedin_url',
      label: '领英个人主页 (LinkedIn)',
      group: '自定义业务扩展',
      inputType: 'url',
      isPreset: false,
      visibleInForm: true,
      visibleInTable: false,
      required: false,
      placeholder: 'https://www.linkedin.com/in/...',
      sortOrder: 9,
      updatedAt: '2026-12-24',
    },
    {
      id: 'fld-c-1',
      entity: 'company',
      fieldKey: 'name',
      label: '公司客户全称',
      group: '基础识别信息',
      inputType: 'text',
      isPreset: true,
      coreLocked: true,
      visibleInForm: true,
      visibleInTable: true,
      required: true,
      placeholder: '法定英文/当地注册全称，如 Meridian Plastics Inc.',
      sortOrder: 1,
      updatedAt: '2026-12-20',
    },
    {
      id: 'fld-c-2',
      entity: 'company',
      fieldKey: 'companyType',
      label: '企业经营类型',
      group: '再生资源业务属性',
      inputType: 'select',
      isPreset: true,
      coreLocked: true,
      visibleInForm: true,
      visibleInTable: true,
      required: true,
      placeholder: '请选择客户经营角色',
      options: ['采购商 (Buyer)', '供应商 (Supplier)', '贸易商 (Trader)', '拆解加工厂 (Yard)'],
      sortOrder: 2,
      updatedAt: '2026-12-20',
    },
    {
      id: 'fld-c-3',
      entity: 'company',
      fieldKey: 'country',
      label: '所属国家 / 港口城市',
      group: '基础识别信息',
      inputType: 'select',
      isPreset: true,
      visibleInForm: true,
      visibleInTable: true,
      required: true,
      placeholder: '企业注册国别',
      options: ['美国', '德国', '加拿大', '波兰', '阿联酋', '墨西哥', '英国', '荷兰', '日本', '越南', '马来西亚', '印度'],
      sortOrder: 3,
      updatedAt: '2026-12-20',
    },
    {
      id: 'fld-c-4',
      entity: 'company',
      fieldKey: 'mainMaterials',
      label: '主营废料品类',
      group: '再生资源业务属性',
      inputType: 'multiselect',
      isPreset: true,
      visibleInForm: true,
      visibleInTable: true,
      required: true,
      placeholder: '企业常年采购或供应的核心品种',
      options: ['废紫铜 (#1/#2 Copper)', '废黄铜 (Honey)', '废铜电缆米', '再生铝锭 (ADC12 / Zorba)', '再生塑料 (HDPE/PET)', 'PP破碎料', '废电机拆解铜 (Elmo)', '不锈钢 304/316'],
      sortOrder: 4,
      updatedAt: '2026-12-21',
    },
    {
      id: 'fld-c-5',
      entity: 'company',
      fieldKey: 'isriSpecs',
      label: 'ISRI 国际标准牌号',
      group: '再生资源业务属性',
      inputType: 'text',
      isPreset: true,
      visibleInForm: true,
      visibleInTable: false,
      required: false,
      placeholder: '例如：ISRI Berry / Barley / Honey / Zorba 95/2',
      sortOrder: 5,
      updatedAt: '2026-12-21',
    },
    {
      id: 'fld-c-6',
      entity: 'company',
      fieldKey: 'firstSource',
      label: '首次建档来源',
      group: '基础识别信息',
      inputType: 'select',
      isPreset: true,
      visibleInForm: true,
      visibleInTable: true,
      required: true,
      placeholder: '首次建档归因字典',
      options: ['展会', '官网', '社媒', '公开名录'],
      sortOrder: 6,
      updatedAt: '2026-12-21',
    },
    {
      id: 'fld-c-7',
      entity: 'company',
      fieldKey: 'exhibitionHistory',
      label: '参展与接触展会场次字典',
      group: '基础识别信息',
      inputType: 'multiselect',
      isPreset: true,
      visibleInForm: true,
      visibleInTable: false,
      required: false,
      placeholder: '关联历史接触过的国际展会',
      options: [
        '2025 ISRI 拉斯维加斯展',
        '2025 BIR 迪拜全球回收大会',
        '2026 塑料回收北美峰会',
        '2026 法兰克福欧洲回收展',
        '2026 亚特兰大金属回收展',
        '2026 第19届 CMRA 再生金属展',
      ],
      sortOrder: 7,
      updatedAt: '2026-12-23',
    },
    {
      id: 'fld-c-8',
      entity: 'company',
      fieldKey: 'verificationStatus',
      label: '平台企业认证状态',
      group: '平台认证与会员',
      inputType: 'select',
      isPreset: true,
      visibleInForm: false,
      visibleInTable: true,
      required: false,
      placeholder: '由现有平台审核后台同步（区分提醒补件/重交/通过）',
      options: ['未提交', '待审核', '驳回·销售已提醒补件', '客户已重交待复审', '认证通过'],
      sortOrder: 8,
      updatedAt: '2026-12-23',
    },
    {
      id: 'fld-c-9',
      entity: 'company',
      fieldKey: 'currentTier',
      label: '当前会员档位',
      group: '平台认证与会员',
      inputType: 'select',
      isPreset: true,
      visibleInForm: false,
      visibleInTable: true,
      required: false,
      placeholder: '对齐官网五档会员体系',
      options: ['None', 'Basic', 'Bronze', 'Silver', 'Gold', 'Diamond'],
      sortOrder: 9,
      updatedAt: '2026-12-23',
    },
    {
      id: 'fld-c-custom-1',
      entity: 'company',
      fieldKey: 'custom_destination_port',
      label: '常用目的港 / 装运港 (Port)',
      group: '自定义业务扩展',
      inputType: 'text',
      isPreset: false,
      visibleInForm: true,
      visibleInTable: true,
      required: false,
      placeholder: '如 CIF Houston / FOB Gdansk / Port Klang',
      sortOrder: 10,
      updatedAt: '2026-12-24',
    },
    {
      id: 'fld-c-custom-2',
      entity: 'company',
      fieldKey: 'custom_aqsiq_cert',
      label: '跨境环保许可证号 (EPA/BDO/AQSIQ)',
      group: '自定义业务扩展',
      inputType: 'text',
      isPreset: false,
      visibleInForm: true,
      visibleInTable: false,
      required: false,
      placeholder: '选填：客户进出口废料环保准入编码',
      sortOrder: 11,
      updatedAt: '2026-12-24',
    },
  ]

  const recycleRules: RecycleRulesConfig = {
    meetingExecutionMode: 'remind_only_paused',
    leadRecycleEnabled: true,
    leadNoFirstContactDays: 7,
    leadNoFollowUpDays: 15,
    leadWarnBeforeDays: 3,
    leadMaxHoldPerSales: 200,
    customerRecycleEnabled: true,
    customerNoFirstContactDays: 7,
    customerNoContactDays: 30,
    customerNoEffectiveCommDays: 45,
    customerWarnBeforeDays: 5,
    exemptActivePaidMembers: true,
    exemptWithOpenTaskSchedule: true,
    exemptSyncAnomalyRecords: true,
    exemptDisputePendingReview: true,
    updatedAt: '2026-12-24 09:30',
    updatedBy: '刘刚',
  }

  const blacklistPolicy: BlacklistPolicyConfig = {
    interceptBatchImport: true,
    interceptSegmentEmail: true,
    interceptPoolClaimAndAssign: true,
    requireDualApprovalForFraud: true,
    onlyAdminCanLiftBlacklist: true,
    blockedDomains: ['shadowalloys.in', 'fake-scrap-escrow.org', 'bogus-shipping-lines.net'],
    riskKeywords: ['伪造提单', '虚假装柜检验证书', '诱导私人账户定金', 'OFAC制裁命中'],
    updatedAt: '2026-12-24 09:00',
  }

  const syncTickets: PlatformSyncTicket[] = [
    {
      id: 'sync-1',
      eventId: 'EVT-20261223-99012',
      platformAccount: 'omar@apexrecycling.ae',
      companyId: 'comp-apex',
      companyCode: 'CUS-2026-0012',
      companyName: 'Apex Global Recycling FZE',
      eventType: '企业行为流同步',
      syncState: 'anomaly',
      failReason: '迪拜总部账号与荷兰鹿特丹子公司共享同一企业 SSO 令牌，站内活跃事件流出现归属延迟，系统已置为 syncStatus = anomaly（自动豁免未活跃误判）',
      occurredAt: '2026-12-23 10:12',
      lastSyncAt: '2026-12-24 08:30',
      isHistoricalBackfill: false,
    },
    {
      id: 'sync-2',
      eventId: 'EVT-20261223-88410',
      platformAccount: 'evan.lee@cedarmetals.com',
      companyId: 'comp-cedar',
      companyCode: 'CUS-2026-0319',
      companyName: 'Cedar Metals Corp.',
      eventType: '企业认证状态推送',
      syncState: 'synced',
      failReason: 'V1 缺佐治亚州营业执照驳回；当前记录为【驳回·销售已提醒补件】，等待客户在平台重新提交后触发自动结案',
      occurredAt: '2026-12-20 15:02',
      lastSyncAt: '2026-12-24 09:00',
      isHistoricalBackfill: false,
    },
    {
      id: 'sync-3',
      eventId: 'EVT-20261222-77305',
      platformAccount: 'ana.lin@harborcopper.ca',
      companyId: 'comp-harbor',
      companyCode: 'CUS-2026-0142',
      companyName: 'Harbor Copper Recycling Ltd.',
      eventType: '店铺视频审核回调',
      syncState: 'conflict_pending',
      failReason: '企业认证已通过且铜牌会员在期，但 12-18 补传的货场航拍视频仍在现有平台后台排队待审（店铺上线状态独立记录）',
      occurredAt: '2026-12-18 17:40',
      lastSyncAt: '2026-12-24 09:00',
      isHistoricalBackfill: false,
    },
    {
      id: 'sync-4',
      eventId: 'EVT-20251108-10294-DUP',
      platformAccount: 'ella.park@meridianplastics.com',
      companyId: 'comp-meridian',
      companyCode: 'CUS-2026-0108',
      companyName: 'Meridian Plastics Inc.',
      eventType: '历史补录幂等校验',
      syncState: 'idempotent_skipped',
      failReason: '命中相同 eventId + companyCode 重复推送，幂等网关自动去重跳过（历史补录不触发过期回访任务）',
      occurredAt: '2026-12-23 23:00',
      lastSyncAt: '2026-12-23 23:00',
      isHistoricalBackfill: true,
    },
  ]

  const auditLogs: AdminAuditLogItem[] = [
    {
      id: 'log-init-1',
      occurredAt: '2026-12-24 09:30',
      actorName: '刘刚',
      actorRole: '总经理（最高管理员）',
      moduleCode: '07 平台管理',
      actionCategory: 'AI模型与脱敏配置',
      riskLevel: 'sensitive',
      targetLabel: 'DeepSeek-V3 / ChatGPT-4o / Gemini-2.5-Pro',
      summary: '启用多模型主备路由并锁定外部大模型 PII 隐私脱敏边界（禁止传输未脱敏私人手机、邮箱及 PI 银行水单）',
      beforeSnapshot: '单模型直连 · 脱敏规则待定',
      afterSnapshot: '3模型主备网关在线 · 3项核心隐私红线强制拦截开启',
      ipAddress: '192.168.10.18',
    },
    {
      id: 'log-init-2',
      occurredAt: '2026-12-23 18:10',
      actorName: '刘刚',
      actorRole: '总经理（最高管理员）',
      moduleCode: '07 平台管理',
      actionCategory: '账号权限变更',
      riskLevel: 'sensitive',
      targetLabel: '平台审核岗 (SUN-008)',
      summary: '按规划稿 P14 锁定审核专员模块级权限：仅开放审批资料查阅，禁用 05 线索库与 06 公司客户的公海认领、导出与批量营销权限',
      beforeSnapshot: '默认角色模板',
      afterSnapshot: '可见范围=仅审批资料 · 认领=禁止 · 批量营销=禁止 · 导出=禁止',
      ipAddress: '192.168.10.18',
    },
    {
      id: 'log-init-3',
      occurredAt: '2026-12-23 10:15',
      actorName: '系统同步守护',
      actorRole: '自动化网关',
      moduleCode: '07 平台管理',
      actionCategory: '平台审核与同步',
      riskLevel: 'normal',
      targetLabel: 'Apex Global Recycling FZE (CUS-2026-0012)',
      summary: '捕获跨子公司 SSO 事件延迟，自动标记 syncStatus = anomaly 并纳入超期回收豁免保护名单',
      beforeSnapshot: 'syncStatus = normal',
      afterSnapshot: 'syncStatus = anomaly（豁免未登录/未沟通误判）',
      ipAddress: '10.0.4.102',
    },
    {
      id: 'log-init-4',
      occurredAt: '2026-12-19 16:40',
      actorName: '刘刚 / 黄家宝',
      actorRole: '双人风控复核',
      moduleCode: '06 公司客户 / 07 平台管理',
      actionCategory: '黑名单风控加解锁',
      riskLevel: 'critical',
      targetLabel: 'Shadow Alloys Trading Co. (CUS-2026-0099)',
      summary: '核实伪造装柜检验照片及虚假提单欺诈证据，执行【整企黑名单禁联】，全链路冻结邮件群发、派单与公海认领',
      beforeSnapshot: 'isBlacklisted = false · 阶段 = 跟进中',
      afterSnapshot: 'isBlacklisted = true · 整企禁联生效（仅管理员可解封）',
      ipAddress: '192.168.10.18',
    },
  ]

  const platformOrders: PlatformOrderItem[] = [
    {
      id: 'ord-1',
      orderNo: 'ORD-20261224-8901',
      companyId: 'comp-apex',
      companyCode: 'CUS-2026-0012',
      companyName: 'Apex Global Recycling FZE',
      country: '阿联酋 · Dubai',
      buyerContactName: 'Tariq Al-Mansoor',
      buyerContactEmail: 'tariq@apexrecycling-fze.example.com',
      operatorName: '黄家宝',
      operatorDept: '国际业务一部',
      orderType: '定向授牌',
      membershipTier: 'Diamond',
      durationYears: '2 年',
      yearCount: 2,
      periodStart: '2026-12-24',
      periodEnd: '2028-12-23',
      paymentMethod: '国际电汇 (T/T Wire)',
      paymentStatus: 'paid',
      currency: 'USD',
      listAmount: 24000,
      discountAmount: 2000,
      paidAmount: 22000,
      piNumber: 'PI-SUN-2026-1201',
      transactionRef: 'SWIFT-EBILAEAD-8842910',
      invoiceStatus: '已开具 Commercial Invoice',
      crmSyncState: 'synced',
      createdAt: '2026-12-22 15:10',
      paidAt: '2026-12-24 10:35',
      lastSyncedAt: '2026-12-24 10:38',
      platformOrderUrl: 'https://admin.sunshinescrap.com/orders/ORD-20261224-8901',
      deliverablesSummary: 'Diamond 钻石定向授牌 2 年期 · 无限供需市场解锁 + 旗舰认证视频店铺 + 全球重点撮合专席',
      remark: '迪拜自贸区头部废铜铝贸易商，2年连签享 $2,000 老客户折扣，水单已核销并同步会员周期。',
      syncLogs: [
        { time: '2026-12-22 15:10', actor: 'SUNSHINE 官网订单网关', action: '买家确认 PI-SUN-2026-1201 并生成平台订单' },
        { time: '2026-12-24 10:35', actor: '财务结算中心', action: '核验阿联酋 Emirates NBD 国际电汇水单到账 $22,000.00' },
        { time: '2026-12-24 10:38', actor: '黄家宝', action: '订单状态自动同步至 CRM 06 客户会员周期档案' },
      ],
    },
    {
      id: 'ord-2',
      orderNo: 'ORD-20261224-8902',
      companyId: 'comp-meridian',
      companyCode: 'CUS-2026-0108',
      companyName: 'Meridian Plastics Inc.',
      country: '美国 · Houston',
      buyerContactName: 'Ella Park',
      buyerContactEmail: 'epark@meridianplastics.example.com',
      operatorName: '陈倩倩',
      operatorDept: '国际业务一部',
      orderType: '到期续费',
      membershipTier: 'Gold',
      durationYears: '1 年',
      yearCount: 1,
      periodStart: '2026-12-27',
      periodEnd: '2027-12-26',
      paymentMethod: 'Stripe 企业信用卡',
      paymentStatus: 'paid',
      currency: 'USD',
      listAmount: 6800,
      discountAmount: 300,
      paidAmount: 6500,
      piNumber: 'PI-SUN-2026-1219',
      transactionRef: 'ch_3QZx82SunMeridian902',
      invoiceStatus: '已开具 Commercial Invoice',
      crmSyncState: 'pending_sync',
      createdAt: '2026-12-24 16:05',
      paidAt: '2026-12-24 16:08',
      lastSyncedAt: '2026-12-24 16:09',
      platformOrderUrl: 'https://admin.sunshinescrap.com/orders/ORD-20261224-8902',
      deliverablesSummary: 'Gold 金牌会员 1 年续签 · Supply & Demand Market 无限查看 + 完整企业店铺 + 月度供求直推',
      remark: '平台 Stripe 在线收款成功，待点击【同步会员周期】更新 06 客户档案到期日（原剩 3 天到期）。',
      syncLogs: [
        { time: '2026-12-24 16:05', actor: '陈倩倩', action: '发送续签优惠链接与 PI-SUN-2026-1219' },
        { time: '2026-12-24 16:08', actor: 'Stripe Webhook', action: '企业信用卡在线扣款成功 $6,500.00，推送订单至 CRM 待同步队列' },
      ],
    },
    {
      id: 'ord-3',
      orderNo: 'ORD-20261224-8903',
      companyId: 'comp-northstar',
      companyCode: 'CUS-2026-0205',
      companyName: 'Northstar Metal GmbH',
      country: '德国 · Hamburg',
      buyerContactName: 'Lukas Weber',
      buyerContactEmail: 'l.weber@northstarmetal.example.de',
      operatorName: '陈倩倩',
      operatorDept: '国际业务一部',
      orderType: '新签开通',
      membershipTier: 'Gold',
      durationYears: '2 年',
      yearCount: 2,
      periodStart: '2026-12-26',
      periodEnd: '2028-12-25',
      paymentMethod: '国际电汇 (T/T Wire)',
      paymentStatus: 'pending_verify',
      currency: 'USD',
      listAmount: 13600,
      discountAmount: 1200,
      paidAmount: 12400,
      piNumber: 'PI-SUN-2026-1222',
      transactionRef: 'SWIFT-DEUTDEFF-551904 (客户已上传水单)',
      invoiceStatus: '待开票',
      crmSyncState: 'pending_sync',
      createdAt: '2026-12-23 18:20',
      paidAt: null,
      lastSyncedAt: '2026-12-24 11:30',
      platformOrderUrl: 'https://admin.sunshinescrap.com/orders/ORD-20261224-8903',
      deliverablesSummary: 'Gold 金牌会员 2 年新签 · 完整企业认证店铺 + 无限市场查看 + 欧洲废铜买家专场对接',
      remark: '德国买家已于平台后台上传 Deutsche Bank 电汇水单，待核验入账后同步开通会员周期。',
      syncLogs: [
        { time: '2026-12-23 18:20', actor: '陈倩倩', action: '创建 2 年期 Gold 金牌新签订单并出具形式发票' },
        { time: '2026-12-24 11:30', actor: 'SUNSHINE 官网订单网关', action: '买家上传银行电汇水单附件，状态更新为【水单待核销】' },
      ],
    },
    {
      id: 'ord-4',
      orderNo: 'ORD-20261223-8876',
      companyId: 'comp-harbor',
      companyCode: 'CUS-2026-0142',
      companyName: 'Harbor Copper Recycling Ltd.',
      country: '加拿大 · Vancouver',
      buyerContactName: 'David Ross',
      buyerContactEmail: 'dross@harborcopper.example.ca',
      operatorName: '李志颖',
      operatorDept: '国际业务一部',
      orderType: '升级补差',
      membershipTier: 'Silver',
      durationYears: '1 年',
      yearCount: 1,
      periodStart: '2026-12-23',
      periodEnd: '2027-12-22',
      paymentMethod: 'PayPal 跨境商户',
      paymentStatus: 'paid',
      currency: 'USD',
      listAmount: 3800,
      discountAmount: 0,
      paidAmount: 3800,
      piNumber: 'PI-SUN-2026-1198',
      transactionRef: 'PAYID-M5K92018US771234K',
      invoiceStatus: '已开具 Commercial Invoice',
      crmSyncState: 'synced',
      createdAt: '2026-12-23 09:12',
      paidAt: '2026-12-23 09:18',
      lastSyncedAt: '2026-12-23 09:20',
      platformOrderUrl: 'https://admin.sunshinescrap.com/orders/ORD-20261223-8876',
      deliverablesSummary: 'Silver 银牌会员 1 年升级 · 完整企业店铺 + 无限供求市场查看 + 每月 60 次 Leads 解锁',
      remark: '由体验期铜牌升级至 Silver 银牌年费会员，PayPal 实时到账并已同步档案。',
      syncLogs: [
        { time: '2026-12-23 09:12', actor: '李志颖', action: '发起铜牌升银牌补差订单' },
        { time: '2026-12-23 09:18', actor: 'PayPal Gateway', action: '实时收款 $3,800.00 成功并完成 CRM 档案同步' },
      ],
    },
    {
      id: 'ord-5',
      orderNo: 'ORD-20261221-8840',
      companyId: 'comp-westloop',
      companyCode: 'CUS-2026-0115',
      companyName: 'Westloop Metals LLC',
      country: '美国 · Chicago',
      buyerContactName: 'Marcus Vance',
      buyerContactEmail: 'mvance@westloopmetals.example.com',
      operatorName: '单林涛',
      operatorDept: '国际业务一部',
      orderType: '新签开通',
      membershipTier: 'Bronze',
      durationYears: '1 年',
      yearCount: 1,
      periodStart: '2026-12-28',
      periodEnd: '2027-12-27',
      paymentMethod: '国际电汇 (T/T Wire)',
      paymentStatus: 'unpaid',
      currency: 'USD',
      listAmount: 1980,
      discountAmount: 0,
      paidAmount: 1980,
      piNumber: 'PI-SUN-2026-1182',
      transactionRef: '等待买家安排付款',
      invoiceStatus: '待开票',
      crmSyncState: 'pending_sync',
      createdAt: '2026-12-21 14:40',
      paidAt: null,
      lastSyncedAt: '2026-12-21 14:42',
      platformOrderUrl: 'https://admin.sunshinescrap.com/orders/ORD-20261221-8840',
      deliverablesSummary: 'Bronze 铜牌会员 1 年期 · 基础企业店铺 + 每月 20 次供需市场查看 + 30 次快讯解锁',
      remark: '已向客户财务发送 PI，预计圣诞假期后完成电汇打款。',
      syncLogs: [
        { time: '2026-12-21 14:40', actor: '单林涛', action: '生成 Bronze 铜牌年费订单并发送形式发票 PI-SUN-2026-1182' },
      ],
    },
    {
      id: 'ord-6',
      orderNo: 'ORD-20261218-8795',
      companyId: 'comp-baltic',
      companyCode: 'CUS-2026-0278',
      companyName: 'Baltic Scrap Trading Sp. z o.o.',
      country: '波兰 · Gdańsk',
      buyerContactName: 'Piotr Kowalski',
      buyerContactEmail: 'p.kowalski@balticscrap.example.pl',
      operatorName: '吴欣华',
      operatorDept: '国际业务一部',
      orderType: '新签开通',
      membershipTier: 'Silver',
      durationYears: '3 年',
      yearCount: 3,
      periodStart: '2026-12-18',
      periodEnd: '2029-12-17',
      paymentMethod: 'Stripe 企业信用卡',
      paymentStatus: 'refunded',
      currency: 'USD',
      listAmount: 11400,
      discountAmount: 1500,
      paidAmount: 9900,
      piNumber: 'PI-SUN-2026-1150',
      transactionRef: 're_3QWp11BalticRefund',
      invoiceStatus: '已作废',
      crmSyncState: 'synced',
      createdAt: '2026-12-18 11:05',
      paidAt: '2026-12-18 11:07',
      lastSyncedAt: '2026-12-19 16:30',
      platformOrderUrl: 'https://admin.sunshinescrap.com/orders/ORD-20261218-8795',
      deliverablesSummary: 'Silver 银牌会员 3 年期（因集团改用母公司主体签约，原单全额原路退回）',
      remark: '买家申请改由德国集团母公司统一签 Gold 合同，本笔信用卡付款已原路退款冲正。',
      syncLogs: [
        { time: '2026-12-18 11:07', actor: 'Stripe Webhook', action: '信用卡收款 $9,900.00' },
        { time: '2026-12-19 16:30', actor: '刘刚', action: '审批通过主体变更原路退款申请，同步作废对应发票' },
      ],
    },
  ]

  return {
    departments,
    accounts,
    permissions,
    personalProfiles,
    llmModels,
    aiBoundary,
    aiTemplates,
    fields,
    recycleRules,
    blacklistPolicy,
    syncTickets,
    platformOrders,
    auditLogs,
  }
}

function normalizePersistedDepartments(rawList: unknown[]): DepartmentGroup[] {
  const byName = new Map<string, DepartmentGroup>()
  rawList.forEach((raw, idx) => {
    if (!raw || typeof raw !== 'object') return
    const item = raw as Record<string, unknown>
    const deptName = typeof item.deptName === 'string' ? item.deptName.trim() : ''
    if (!deptName) return
    const rawLeaders = Array.isArray(item.leaderNames)
      ? item.leaderNames
      : typeof item.leaderName === 'string'
        ? [item.leaderName]
        : []
    const leaders = rawLeaders
      .filter((x): x is string => typeof x === 'string' && Boolean(x.trim()))
      .map((x) => x.trim())
    const existing = byName.get(deptName)
    if (existing) {
      leaders.forEach((name) => {
        if (!existing.leaderNames.includes(name)) existing.leaderNames.push(name)
      })
      if (item.status === 'active') existing.status = 'active'
      return
    }
    const code =
      typeof item.deptCode === 'string' && item.deptCode.trim()
        ? item.deptCode.trim()
        : `DEPT-${String(byName.size + 1).padStart(2, '0')}`
    byName.set(deptName, {
      id: typeof item.id === 'string' && item.id ? item.id : `dept-${idx + 1}`,
      deptCode: code,
      deptName,
      leaderNames: Array.from(new Set(leaders)),
      status: item.status === 'disabled' ? 'disabled' : 'active',
    })
  })
  return Array.from(byName.values())
}

function loadPersistedAdminState() {
  if (typeof window === 'undefined') return null
  try {
    const raw = window.localStorage.getItem(ADMIN_STORAGE_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw)
    if (!parsed || typeof parsed !== 'object') return null

    const defaults = createInitialAdminState()
    const normalizedDepts = Array.isArray(parsed.departments)
      ? normalizePersistedDepartments(parsed.departments)
      : []
    const resolvedAccounts: AdminAccountItem[] =
      Array.isArray(parsed.accounts) && parsed.accounts.length
        ? parsed.accounts
        : defaults.accounts
    const persistedProfiles: PersonalAccountProfile[] = Array.isArray(parsed.personalProfiles)
      ? parsed.personalProfiles
      : []
    const mergedPersonalProfiles: PersonalAccountProfile[] = resolvedAccounts.map((acc) => {
      const base = buildDefaultPersonalProfile(acc)
      const found = persistedProfiles.find((p) => p && p.accountId === acc.id)
      if (!found) return base
      const rawSessions = Array.isArray(found.sessions)
        ? found.sessions.filter((s) => s && typeof s.id === 'string' && !s.id.startsWith('sess-cur-'))
        : base.sessions
      return {
        ...base,
        ...found,
        totpSecret:
          typeof found.totpSecret === 'string' && found.totpSecret.trim()
            ? found.totpSecret
            : base.totpSecret,
        totpBound: Boolean(found.totpBound),
        failedLoginAttempts:
          typeof found.failedLoginAttempts === 'number' ? found.failedLoginAttempts : 0,
        lockoutUntil: typeof found.lockoutUntil === 'number' ? found.lockoutUntil : null,
        socialLinks: {
          ...base.socialLinks,
          ...(found.socialLinks || {}),
        },
        notificationPrefs: {
          ...base.notificationPrefs,
          ...(found.notificationPrefs || {}),
        },
        localePrefs: {
          ...base.localePrefs,
          ...(found.localePrefs || {}),
        },
        secondaryEmails: Array.isArray(found.secondaryEmails)
          ? found.secondaryEmails
          : base.secondaryEmails,
        sessions: rawSessions,
      }
    })
    return {
      departments: normalizedDepts.length ? normalizedDepts : defaults.departments,
      accounts: resolvedAccounts,
      permissions: Array.isArray(parsed.permissions) && parsed.permissions.length
        ? parsed.permissions
        : defaults.permissions,
      personalProfiles: mergedPersonalProfiles,
      llmModels: Array.isArray(parsed.llmModels) && parsed.llmModels.length
        ? parsed.llmModels
        : defaults.llmModels,
      aiBoundary: {
        ...defaults.aiBoundary,
        ...(parsed.aiBoundary && typeof parsed.aiBoundary === 'object' ? parsed.aiBoundary : {}),
      },
      aiTemplates: Array.isArray(parsed.aiTemplates) && parsed.aiTemplates.length
        ? parsed.aiTemplates
        : defaults.aiTemplates,
      fields: Array.isArray(parsed.fields) && parsed.fields.length
        ? parsed.fields
        : defaults.fields,
      recycleRules: {
        ...defaults.recycleRules,
        ...(parsed.recycleRules && typeof parsed.recycleRules === 'object' ? parsed.recycleRules : {}),
      },
      blacklistPolicy: {
        ...defaults.blacklistPolicy,
        ...(parsed.blacklistPolicy && typeof parsed.blacklistPolicy === 'object'
          ? parsed.blacklistPolicy
          : {}),
        blockedDomains: Array.isArray(parsed.blacklistPolicy?.blockedDomains)
          ? parsed.blacklistPolicy.blockedDomains
          : defaults.blacklistPolicy.blockedDomains,
        riskKeywords: Array.isArray(parsed.blacklistPolicy?.riskKeywords)
          ? parsed.blacklistPolicy.riskKeywords
          : defaults.blacklistPolicy.riskKeywords,
      },
      syncTickets: Array.isArray(parsed.syncTickets) && parsed.syncTickets.length
        ? parsed.syncTickets
        : defaults.syncTickets,
      platformOrders: Array.isArray(parsed.platformOrders) && parsed.platformOrders.length
        ? parsed.platformOrders
        : defaults.platformOrders,
      auditLogs: Array.isArray(parsed.auditLogs) && parsed.auditLogs.length
        ? parsed.auditLogs
        : defaults.auditLogs,
    } as ReturnType<typeof createInitialAdminState>
  } catch {
    return null
  }
}

const initialData = loadPersistedAdminState() || createInitialAdminState()

const adminState = reactive(initialData)

let persistTimer: ReturnType<typeof setTimeout> | null = null
watch(
  () => adminState,
  () => {
    if (typeof window === 'undefined') return
    if (persistTimer) clearTimeout(persistTimer)
    persistTimer = setTimeout(() => {
      try {
        window.localStorage.setItem(ADMIN_STORAGE_KEY, JSON.stringify(adminState))
      } catch {
        notifyToast('浏览器未能保存管理配置，请检查本地存储空间。', 'warning')
      }
    }, 120)
  },
  { deep: true }
)

/**
 * 账号能否看到某个一级大模块（供左侧一级导航、全局搜索与路由守卫调用）。
 * - 最高管理员始终可见全部模块，避免把自己锁在系统之外；
 * - 已停用账号看不到任何模块；
 * - 其余账号以「权限管理」里该账号的「可见」开关为准，没有单独配置时回落到岗位默认值；
 * - 不在平台管理账号表内的视角不做拦截。
 * 读取的是响应式状态，在 computed 中调用时开关一变，导航会立即跟着变。
 */
export function canAccountViewModule(accountId: string, moduleId: ModuleId): boolean {
  const account = adminState.accounts.find((a) => a.id === accountId)
  if (!account) return true
  if (account.status !== 'active') return false
  if (account.isSuperAdmin || account.role === 'admin') return true
  const profile = adminState.permissions.find((p) => p.accountId === accountId)
  const modules = profile?.modules?.length ? profile.modules : buildRoleDefaultModules(account.role, false)
  const matched = modules.find((m) => m.moduleId === moduleId)
  return matched ? matched.canView : false
}

/** 账号可见的一级大模块 id 列表（按 01~07 顺序） */
export function getViewableModuleIds(accountId: string): ModuleId[] {
  return MODULE_LIST.filter((m) => canAccountViewModule(accountId, m.id)).map((m) => m.id)
}

export const showGlobalPersonalSettingsModal = ref(false)

export const LOGIN_MAX_FAILED_ATTEMPTS = 5
export const LOGIN_LOCKOUT_DURATION_MS = 15 * 60 * 1000
export const VERIFY_CODE_TTL_MS = 5 * 60 * 1000

function loadPersistedAuthSession() {
  if (typeof window === 'undefined') return null
  try {
    const raw =
      window.localStorage.getItem(AUTH_STORAGE_KEY) ||
      window.sessionStorage.getItem(AUTH_STORAGE_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw)
    if (!parsed || typeof parsed !== 'object') return null
    return {
      isLoggedIn: Boolean(parsed.isLoggedIn),
      loggedInAccountId: typeof parsed.loggedInAccountId === 'string' ? parsed.loggedInAccountId : '',
      sessionId: typeof parsed.sessionId === 'string' ? parsed.sessionId : '',
      loginAt: typeof parsed.loginAt === 'string' ? parsed.loginAt : '',
      rememberMe: parsed.rememberMe !== false,
    }
  } catch {
    return null
  }
}

export const crmAuthSession = reactive(
  loadPersistedAuthSession() || {
    isLoggedIn: false,
    loggedInAccountId: '',
    sessionId: '',
    loginAt: '',
    rememberMe: true,
  }
)

function persistAuthSession() {
  if (typeof window === 'undefined') return
  try {
    const payload = JSON.stringify(crmAuthSession)
    if (!crmAuthSession.isLoggedIn) {
      window.localStorage.removeItem(AUTH_STORAGE_KEY)
      window.sessionStorage.removeItem(AUTH_STORAGE_KEY)
    } else if (crmAuthSession.rememberMe) {
      window.localStorage.setItem(AUTH_STORAGE_KEY, payload)
      window.sessionStorage.removeItem(AUTH_STORAGE_KEY)
    } else {
      window.sessionStorage.setItem(AUTH_STORAGE_KEY, payload)
      window.localStorage.removeItem(AUTH_STORAGE_KEY)
    }
  } catch {
    // ignore storage quota errors
  }
}

function syncStoreUserFromAccount(acc: AdminAccountItem, silent = false) {
  const store = useCrmStore()
  if (!silent && store.staffList.some((s) => s.id === acc.id)) {
    store.switchCurrentUser(acc.id)
  }
  store.currentUser.value = {
    id: acc.id,
    name: acc.name,
    department: acc.department,
    role: acc.role,
    roleLabel: acc.roleLabel,
  }
}

export function ensurePersonalProfile(
  accountId: string,
  initialPassword = DEFAULT_DEMO_PASSWORD
): PersonalAccountProfile {
  const existing = adminState.personalProfiles.find((p) => p.accountId === accountId)
  if (existing) return existing
  const acc =
    adminState.accounts.find((a) => a.id === accountId) || {
      id: accountId,
      staffCode: 'SUN-999',
      name: '成员',
      email: 'member@sunshinescrap.com',
      phone: '-',
      department: '国际业务一部',
      groupName: '',
      role: 'sales' as UserRole,
      roleLabel: '业务员',
      isSuperAdmin: false,
      status: 'active' as const,
      lastLoginAt: formatNowTimestamp(),
    }
  const created = buildDefaultPersonalProfile(acc, initialPassword)
  adminState.personalProfiles.push(created)
  return created
}

/**
 * 页面启动或刷新时，根据持久化登录会话恢复真实登录身份（支持自定义新建账号，并剔除已停用/已踢下线的失效会话）
 */
export function restoreAuthenticatedUserOnBoot() {
  // 校准所有账号的 sessions.isCurrent 标记，杜绝未登录账号残留“当前终端在线”
  adminState.personalProfiles.forEach((p) => {
    p.sessions.forEach((s) => {
      s.isCurrent =
        crmAuthSession.isLoggedIn &&
        p.accountId === crmAuthSession.loggedInAccountId &&
        Boolean(crmAuthSession.sessionId) &&
        s.id === crmAuthSession.sessionId
    })
  })

  if (!crmAuthSession.isLoggedIn || !crmAuthSession.loggedInAccountId) return
  const acc = adminState.accounts.find((a) => a.id === crmAuthSession.loggedInAccountId)
  const prof = acc ? ensurePersonalProfile(acc.id) : null
  const sessionValid =
    acc &&
    acc.status === 'active' &&
    prof &&
    (!crmAuthSession.sessionId || prof.sessions.some((s) => s.id === crmAuthSession.sessionId))

  if (!sessionValid || !acc) {
    crmAuthSession.isLoggedIn = false
    crmAuthSession.loggedInAccountId = ''
    crmAuthSession.sessionId = ''
    crmAuthSession.loginAt = ''
    persistAuthSession()
    return
  }

  syncStoreUserFromAccount(acc, true)
}

restoreAuthenticatedUserOnBoot()

export function getAccountAvatarDisplay(accountId: string): {
  avatarDataUrl: string
  avatarTheme: AvatarThemeKey
  avatarText: string
} {
  const acc = adminState.accounts.find((a) => a.id === accountId)
  const prof = adminState.personalProfiles.find((p) => p.accountId === accountId)
  return {
    avatarDataUrl: prof?.avatarDataUrl || '',
    avatarTheme: prof?.avatarTheme || (acc?.isSuperAdmin ? 'brand' : 'teal'),
    avatarText: (prof?.avatarText || acc?.name?.slice(0, 1) || 'S').slice(0, 2),
  }
}

function detectBrowserDeviceLabel(): string {
  if (typeof navigator === 'undefined') return 'Web Browser · 当前终端'
  const ua = navigator.userAgent || ''
  const os = /Windows/i.test(ua)
    ? 'Windows'
    : /Mac OS/i.test(ua)
      ? 'macOS'
      : /iPhone|iPad/i.test(ua)
        ? 'iOS'
        : /Android/i.test(ua)
          ? 'Android'
          : 'Desktop'
  const browser = /Edg\//i.test(ua)
    ? 'Edge'
    : /Chrome\//i.test(ua)
      ? 'Chrome'
      : /Firefox\//i.test(ua)
        ? 'Firefox'
        : /Safari\//i.test(ua)
          ? 'Safari'
          : 'Browser'
  return `${os} · ${browser} (当前浏览器)`
}

function maskEmailAddress(email: string): string {
  const [local, domain] = email.split('@')
  if (!local || !domain) return email
  const head = local.slice(0, 2)
  return `${head}***@${domain}`
}

/** 基于 TOTP 密钥与 30 秒时间窗口生成确定性 6 位动态码（供测试环境绑定与核验） */
export function computeSimulatedTotpCode(secret: string): string {
  const clean = secret.replace(/\s+/g, '').toUpperCase()
  const timeStep = Math.floor(Date.now() / 30000)
  let hash = timeStep % 1000000
  for (let i = 0; i < clean.length; i++) {
    hash = (hash * 31 + clean.charCodeAt(i)) % 1000000
  }
  return String(hash).padStart(6, '0')
}

interface PendingTwoFactorChallenge {
  challengeId: string
  accountId: string
  channel: 'email' | 'authenticator'
  targetLabel: string
  expectedCode: string
  expiresAt: number
  attempts: number
  rememberMe: boolean
  method: '密码登录' | '测试快捷登录'
}

interface PendingPasswordChangeToken {
  resetToken: string
  accountId: string
  expiresAt: number
  rememberMe: boolean
  method: '密码登录' | '测试快捷登录'
}

const pendingTwoFactorChallenges = new Map<string, PendingTwoFactorChallenge>()
const pendingPasswordChangeTokens = new Map<string, PendingPasswordChangeToken>()

export type LoginResultPayload =
  | {
      ok: true
      stage: 'done'
      message: string
      account: AdminAccountItem
    }
  | {
      ok: false
      stage: 'error' | 'locked'
      message: string
    }
  | {
      ok: false
      stage: 'require_2fa'
      message: string
      challengeId: string
      channel: 'email' | 'authenticator'
      targetLabel: string
      demoCodeHint: string
      accountName: string
    }
  | {
      ok: false
      stage: 'require_password_change'
      message: string
      resetToken: string
      accountName: string
    }

function writeSystemAuthAuditLog(params: {
  actorName: string
  actorRole: string
  riskLevel: AuditRiskLevel
  targetLabel: string
  summary: string
}) {
  adminState.auditLogs.unshift({
    id: `log-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    occurredAt: formatNowTimestamp(),
    actorName: params.actorName,
    actorRole: params.actorRole,
    moduleCode: '07 平台管理',
    actionCategory: '部门与账号管理',
    riskLevel: params.riskLevel,
    targetLabel: params.targetLabel,
    summary: params.summary,
    ipAddress: '192.168.10.18',
  })
}

function finalizeLoginSession(
  acc: AdminAccountItem,
  rememberMe: boolean,
  method: '密码登录' | '测试快捷登录'
): LoginResultPayload {
  const prof = ensurePersonalProfile(acc.id)
  const now = formatNowTimestamp()
  const newSessionId = `sess-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`

  acc.lastLoginAt = now
  prof.failedLoginAttempts = 0
  prof.lockoutUntil = null
  prof.sessions = [
    {
      id: newSessionId,
      deviceLabel: detectBrowserDeviceLabel(),
      ipAddress: '192.168.10.18 · 正阳信息办公网',
      loginMethod: method,
      loginAt: now,
      lastActiveAt: '当前在线',
      isCurrent: true,
    },
    ...prof.sessions
      .filter((s) => !s.isCurrent)
      .map((s) => ({ ...s, isCurrent: false }))
      .slice(0, 4),
  ]

  crmAuthSession.isLoggedIn = true
  crmAuthSession.loggedInAccountId = acc.id
  crmAuthSession.sessionId = newSessionId
  crmAuthSession.loginAt = now
  crmAuthSession.rememberMe = rememberMe
  persistAuthSession()

  syncStoreUserFromAccount(acc)

  writeSystemAuthAuditLog({
    actorName: acc.name,
    actorRole: acc.roleLabel,
    riskLevel: 'normal',
    targetLabel: `${acc.name} (${acc.staffCode})`,
    summary: `通过【${method}】成功登录 SUNSHINE CRM 平台（${
      rememberMe ? '记住登录状态' : '仅本次会话'
    }）`,
  })

  return {
    ok: true,
    stage: 'done',
    message: `登录成功，当前登录身份：${acc.name}（${acc.roleLabel}）`,
    account: acc,
  }
}

function issuePasswordChangeToken(
  acc: AdminAccountItem,
  rememberMe: boolean,
  method: '密码登录' | '测试快捷登录'
): LoginResultPayload {
  const resetToken = `pwd-rst-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`
  pendingPasswordChangeTokens.set(resetToken, {
    resetToken,
    accountId: acc.id,
    expiresAt: Date.now() + VERIFY_CODE_TTL_MS,
    rememberMe,
    method,
  })
  return {
    ok: false,
    stage: 'require_password_change',
    resetToken,
    accountName: acc.name,
    message: `账号「${acc.name}」当前使用初始或重置后的临时密码，请先设置新密码以激活会话。`,
  }
}

export function authenticateCrmLogin(params: {
  identifier: string
  password?: string
  rememberMe: boolean
  method?: '密码登录' | '测试快捷登录'
}): LoginResultPayload {
  const method = params.method || '密码登录'
  const idInput = params.identifier.trim()
  if (!idInput || (method === '密码登录' && !params.password)) {
    return { ok: false, stage: 'error', message: '请输入账号及登录密码。' }
  }

  const acc = adminState.accounts.find(
    (a) =>
      a.email.toLowerCase() === idInput.toLowerCase() ||
      a.staffCode.toLowerCase() === idInput.toLowerCase() ||
      a.name === idInput
  )

  if (acc && acc.status !== 'active') {
    writeSystemAuthAuditLog({
      actorName: acc.name,
      actorRole: acc.roleLabel,
      riskLevel: 'sensitive',
      targetLabel: `${acc.name} (${acc.staffCode})`,
      summary: '登录拦截：已停用冻结账号尝试登录系统',
    })
    return {
      ok: false,
      stage: 'error',
      message: `账号「${acc.name}」已被停用冻结，请联系平台管理员恢复启用。`,
    }
  }

  if (acc) {
    const prof = ensurePersonalProfile(acc.id)
    if (prof.lockoutUntil && Date.now() <= prof.lockoutUntil) {
      const remainMin = Math.max(1, Math.ceil((prof.lockoutUntil - Date.now()) / 60000))
      writeSystemAuthAuditLog({
        actorName: acc.name,
        actorRole: acc.roleLabel,
        riskLevel: 'sensitive',
        targetLabel: `${acc.name} (${acc.staffCode})`,
        summary: `登录拦截：账号处于防暴力破解安全锁定期（剩余约 ${remainMin} 分钟）`,
      })
      return {
        ok: false,
        stage: 'locked',
        message: `密码连续输错次数过多，账号已安全锁定，请 ${remainMin} 分钟后再试或联系管理员重置密码。`,
      }
    }
    if (prof.lockoutUntil && Date.now() > prof.lockoutUntil) {
      prof.lockoutUntil = null
      prof.failedLoginAttempts = 0
    }
  }

  // 密码登录模式：严格校验密码，统一错误提示防账号枚举，并记录失败次数与审计日志
  if (method === '密码登录') {
    const prof = acc ? ensurePersonalProfile(acc.id) : null
    if (!acc || !prof || params.password !== prof.passwordPlain) {
      if (acc && prof) {
        prof.failedLoginAttempts = (prof.failedLoginAttempts || 0) + 1
        if (prof.failedLoginAttempts >= LOGIN_MAX_FAILED_ATTEMPTS) {
          prof.lockoutUntil = Date.now() + LOGIN_LOCKOUT_DURATION_MS
          prof.failedLoginAttempts = 0
          writeSystemAuthAuditLog({
            actorName: acc.name,
            actorRole: acc.roleLabel,
            riskLevel: 'critical',
            targetLabel: `${acc.name} (${acc.staffCode})`,
            summary: `连续 ${LOGIN_MAX_FAILED_ATTEMPTS} 次密码错误，触发 15 分钟防暴力破解锁定`,
          })
          return {
            ok: false,
            stage: 'locked',
            message: '密码连续输错已达 5 次，账号已自动安全锁定 15 分钟，请联系管理员重置或稍后再试。',
          }
        }
        writeSystemAuthAuditLog({
          actorName: acc.name,
          actorRole: acc.roleLabel,
          riskLevel: 'sensitive',
          targetLabel: `${acc.name} (${acc.staffCode})`,
          summary: `登录失败：密码校验未通过（连续失败 ${prof.failedLoginAttempts}/${LOGIN_MAX_FAILED_ATTEMPTS} 次）`,
        })
      } else {
        writeSystemAuthAuditLog({
          actorName: '匿名访客',
          actorRole: '未认证终端',
          riskLevel: 'sensitive',
          targetLabel: idInput,
          summary: `登录失败：不存在的账号标识尝试登录（${idInput}）`,
        })
      }
      return {
        ok: false,
        stage: 'error',
        message: '账号或登录密码不正确，请核对后重试（连续输错 5 次将安全锁定 15 分钟）。',
      }
    }
    prof.failedLoginAttempts = 0
    prof.lockoutUntil = null
  }

  if (!acc) {
    return {
      ok: false,
      stage: 'error',
      message: '账号或登录密码不正确，请核对后重试。',
    }
  }

  const prof = ensurePersonalProfile(acc.id)

  // 若开启了 2FA 双因素保护，进入第二步动态验证码核验
  if (prof.twoFactorEnabled) {
    const useTotp = prof.twoFactorChannel === 'authenticator' && prof.totpBound
    const channel: 'email' | 'authenticator' = useTotp ? 'authenticator' : 'email'
    const expectedCode = useTotp
      ? computeSimulatedTotpCode(prof.totpSecret)
      : String(Math.floor(100000 + Math.random() * 900000))
    const challengeId = `2fa-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`
    const targetLabel = useTotp ? 'TOTP 手机身份验证器' : maskEmailAddress(acc.email)
    pendingTwoFactorChallenges.set(challengeId, {
      challengeId,
      accountId: acc.id,
      channel,
      targetLabel,
      expectedCode,
      expiresAt: Date.now() + VERIFY_CODE_TTL_MS,
      attempts: 0,
      rememberMe: params.rememberMe,
      method,
    })
    return {
      ok: false,
      stage: 'require_2fa',
      challengeId,
      channel,
      targetLabel,
      demoCodeHint: expectedCode,
      accountName: acc.name,
      message: useTotp
        ? '请输入手机身份验证器上的 6 位动态验证码'
        : `动态验证码已发送至绑定企业邮箱 ${targetLabel}（5 分钟内有效）`,
    }
  }

  // 若处于首次登录或管理员重置后的临时密码状态，强制先改密再签发会话
  if (prof.mustChangePassword) {
    return issuePasswordChangeToken(acc, params.rememberMe, method)
  }

  return finalizeLoginSession(acc, params.rememberMe, method)
}

export function verifyTwoFactorChallenge(params: {
  challengeId: string
  code: string
}): LoginResultPayload {
  const ch = pendingTwoFactorChallenges.get(params.challengeId)
  if (!ch || Date.now() > ch.expiresAt) {
    pendingTwoFactorChallenges.delete(params.challengeId)
    return {
      ok: false,
      stage: 'error',
      message: '二次验证会话已过期（有效期 5 分钟），请返回重新输入密码登录。',
    }
  }
  const acc = adminState.accounts.find((a) => a.id === ch.accountId)
  if (!acc || acc.status !== 'active') {
    pendingTwoFactorChallenges.delete(params.challengeId)
    return { ok: false, stage: 'error', message: '账号状态异常或已被停用，无法完成登录。' }
  }
  const prof = ensurePersonalProfile(acc.id)
  const validCode =
    ch.channel === 'authenticator'
      ? params.code.trim() === computeSimulatedTotpCode(prof.totpSecret) ||
        params.code.trim() === ch.expectedCode
      : params.code.trim() === ch.expectedCode

  if (!validCode) {
    ch.attempts += 1
    if (ch.attempts >= 5) {
      pendingTwoFactorChallenges.delete(params.challengeId)
      writeSystemAuthAuditLog({
        actorName: acc.name,
        actorRole: acc.roleLabel,
        riskLevel: 'sensitive',
        targetLabel: `${acc.name} (${acc.staffCode})`,
        summary: '双因素验证连续 5 次输入错误，本次二次验证挑战已作废',
      })
      return {
        ok: false,
        stage: 'error',
        message: '动态验证码错误次数过多，本次验证已失效，请返回重新登录。',
      }
    }
    return {
      ok: false,
      stage: 'error',
      message: '6 位动态验证码不正确，请核对后重试。',
    }
  }

  pendingTwoFactorChallenges.delete(params.challengeId)
  if (prof.mustChangePassword) {
    return issuePasswordChangeToken(acc, ch.rememberMe, ch.method)
  }
  return finalizeLoginSession(acc, ch.rememberMe, ch.method)
}

export function completeMandatoryPasswordChange(params: {
  resetToken: string
  newPassword: string
  confirmPassword: string
}): LoginResultPayload {
  const tk = pendingPasswordChangeTokens.get(params.resetToken)
  if (!tk || Date.now() > tk.expiresAt) {
    pendingPasswordChangeTokens.delete(params.resetToken)
    return {
      ok: false,
      stage: 'error',
      message: '强制改密令牌已过期，请返回登录页重新核验临时密码。',
    }
  }
  const acc = adminState.accounts.find((a) => a.id === tk.accountId)
  if (!acc || acc.status !== 'active') {
    pendingPasswordChangeTokens.delete(params.resetToken)
    return { ok: false, stage: 'error', message: '账号不存在或已停用。' }
  }
  const prof = ensurePersonalProfile(acc.id)
  if (params.newPassword.trim().length < 6) {
    return { ok: false, stage: 'error', message: '新密码长度不能少于 6 位字符。' }
  }
  if (params.newPassword === prof.passwordPlain) {
    return { ok: false, stage: 'error', message: '新密码不能与临时密码相同，请设置新的专属口令。' }
  }
  if (params.newPassword !== params.confirmPassword) {
    return { ok: false, stage: 'error', message: '两次输入的新密码不一致，请重新核对。' }
  }

  const now = formatNowTimestamp()
  prof.passwordPlain = params.newPassword
  prof.passwordUpdatedAt = now
  prof.mustChangePassword = false
  // 改密后强制清空其他全部旧设备会话
  prof.sessions = []
  prof.updatedAt = now
  pendingPasswordChangeTokens.delete(params.resetToken)

  writeSystemAuthAuditLog({
    actorName: acc.name,
    actorRole: acc.roleLabel,
    riskLevel: 'sensitive',
    targetLabel: `${acc.name} (${acc.staffCode})`,
    summary: '首次登录完成强制修改临时密码，并自动清理历史登录会话',
  })

  return finalizeLoginSession(acc, tk.rememberMe, tk.method)
}

/** 停用、离职或删除账号时，立即吊销该账号全部会话并踢出当前登录态 */
export function revokeAccountAllSessions(accountId: string) {
  const prof = adminState.personalProfiles.find((p) => p.accountId === accountId)
  if (prof) {
    prof.sessions = []
    prof.updatedAt = formatNowTimestamp()
  }
  if (crmAuthSession.isLoggedIn && crmAuthSession.loggedInAccountId === accountId) {
    crmAuthSession.isLoggedIn = false
    crmAuthSession.loggedInAccountId = ''
    crmAuthSession.sessionId = ''
    crmAuthSession.loginAt = ''
    showGlobalPersonalSettingsModal.value = false
    persistAuthSession()
  }
}

export function logoutCrmSession() {
  const store = useCrmStore()
  const now = formatNowTimestamp()
  const activeAcc = crmAuthSession.loggedInAccountId
    ? adminState.accounts.find((a) => a.id === crmAuthSession.loggedInAccountId)
    : null
  const actorName = activeAcc?.name || store.currentUser.value.name
  const actorRole = activeAcc?.roleLabel || store.currentUser.value.roleLabel

  // 退出时从活跃会话列表中移除当前浏览器终端会话，不再残留“在线”
  if (crmAuthSession.loggedInAccountId) {
    const prof = adminState.personalProfiles.find(
      (p) => p.accountId === crmAuthSession.loggedInAccountId
    )
    if (prof) {
      prof.sessions = prof.sessions.filter(
        (s) => s.id !== crmAuthSession.sessionId && !s.isCurrent
      )
    }
  }

  writeSystemAuthAuditLog({
    actorName,
    actorRole,
    riskLevel: 'normal',
    targetLabel: actorName,
    summary: '主动退出当前 CRM 平台登录会话并清理本机在线终端记录',
  })

  crmAuthSession.isLoggedIn = false
  crmAuthSession.loggedInAccountId = ''
  crmAuthSession.sessionId = ''
  crmAuthSession.loginAt = ''
  showGlobalPersonalSettingsModal.value = false
  persistAuthSession()
  notifyToast('已安全退出当前登录账号', 'info')
}

export function useAdminState() {
  const store = useCrmStore()

  function appendAuditLog(params: {
    moduleCode?: string
    actionCategory: AdminAuditLogItem['actionCategory']
    riskLevel?: AuditRiskLevel
    targetLabel: string
    summary: string
    beforeSnapshot?: string
    afterSnapshot?: string
  }) {
    const user = store.currentUser.value
    const acc = adminState.accounts.find((a) => a.id === user.id)
    adminState.auditLogs.unshift({
      id: `log-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      occurredAt: formatNowTimestamp(),
      actorName: user.name,
      actorRole: acc?.roleLabel || user.roleLabel,
      moduleCode: params.moduleCode || '07 平台管理',
      actionCategory: params.actionCategory,
      riskLevel: params.riskLevel || 'normal',
      targetLabel: params.targetLabel,
      summary: params.summary,
      beforeSnapshot: params.beforeSnapshot,
      afterSnapshot: params.afterSnapshot,
      ipAddress: '192.168.10.18',
    })
  }

  function isCurrentUserAdmin(): boolean {
    const matched = adminState.accounts.find(a => a.id === store.currentUser.value.id)
    return matched?.status === 'active' && (matched.isSuperAdmin || matched.role === 'admin')
  }

  function requireAdminAction(actionLabel = '修改系统管理配置'): boolean {
    if (isCurrentUserAdmin()) return true
    notifyToast(
      `权限拦截：当前测试视角（${store.currentUser.value.name} · ${store.currentUser.value.roleLabel}）无权${actionLabel}，请切换为刘刚（最高管理员）视角操作！`,
      'warning'
    )
    return false
  }

  function resetAdminConfigToDefault() {
    if (!requireAdminAction('重置平台管理全部配置')) return
    if (!window.confirm('确认重置平台配置及账号？共享业务数据与操作日志将保留。')) return
    const fresh = createInitialAdminState()
    const removed = new Set(adminState.accounts.filter(a => !fresh.accounts.some(x => x.name === a.name)).map(a => a.name))
    const assigned = [...store.state.leads, ...store.state.companySegments, ...store.state.companies,
      ...store.state.tasks.filter(t => t.status !== 'completed'),
      ...store.state.companies.flatMap(c => c.deals.filter(d => d.stage !== '赢单开通' && d.stage !== '未成交'))]
    if (assigned.some(item => item.ownerName && removed.has(item.ownerName))) {
      notifyToast('重置会移除仍持有业务的账号，请先完成交接。', 'warning')
      return
    }
    adminState.departments = fresh.departments
    adminState.accounts = fresh.accounts
    adminState.permissions = fresh.permissions
    adminState.personalProfiles = fresh.personalProfiles
    adminState.llmModels = fresh.llmModels
    adminState.aiBoundary = fresh.aiBoundary
    adminState.aiTemplates = fresh.aiTemplates
    adminState.fields = fresh.fields
    adminState.recycleRules = fresh.recycleRules
    adminState.blacklistPolicy = fresh.blacklistPolicy
    adminState.syncTickets = fresh.syncTickets
    adminState.platformOrders = fresh.platformOrders
    appendAuditLog({
      actionCategory: '账号权限变更', riskLevel: 'critical',
      targetLabel: '平台管理配置', summary: '恢复默认配置及账号，保留既有操作审计记录',
    })

    notifyToast('已将【07 平台管理】全部规则、权限矩阵与模型配置恢复为默认演示基线！', 'info')
  }

  function setAccountPasswordByAdmin(
    accountId: string,
    nextPassword: string,
    mustChange = true
  ) {
    const prof = ensurePersonalProfile(accountId, nextPassword)
    prof.passwordPlain = nextPassword
    prof.passwordUpdatedAt = formatNowTimestamp()
    prof.mustChangePassword = mustChange
    prof.failedLoginAttempts = 0
    prof.lockoutUntil = null
    prof.updatedAt = prof.passwordUpdatedAt
    // 管理员重置密码后，立即吊销该账号全部已在线会话，要求用新临时密码登录并强制改密
    revokeAccountAllSessions(accountId)
  }

  return {
    adminState,
    appendAuditLog,
    isCurrentUserAdmin,
    requireAdminAction,
    resetAdminConfigToDefault,
    buildRoleDefaultModules,
    buildPermissionProfileForAccount,
    ensurePersonalProfile,
    setAccountPasswordByAdmin,
  }
}
