import { observeOperations } from './operationHistory'
import { reactive, ref, watch } from 'vue'
import type { ModuleId, UserRole } from '../../shared/types'
import { formatNowTimestamp, notifyToast, useCrmStore } from '../../shared/crmSharedStore'
import type {
  AccountPermissionProfile,
  AdminAccountItem,
  AdminAuditLogItem,
  AiDataBoundaryConfig,
  AiScenarioTemplate,
  AiUsageRecord,
  AuditRiskLevel,
  AvatarThemeKey,
  BlacklistPolicyConfig,
  BoundMailboxItem,
  CrmFieldConfig,
  DataVisibilityScope,
  DepartmentGroup,
  Level3CategoryMeta,
  Level3CategoryPerm,
  LlmModelConfig,
  ModuleGranularPerm,
  OperationActionType,
  OperationTargetEntity,
  PersonalAccountProfile,
  PlatformOrderItem,
  PlatformSyncTicket,
  RecycleRulesConfig,
  RolePermissionPreset,
  TwoFactorVerifyChannel,
} from './adminTypes'

const ADMIN_STORAGE_KEY = 'sunshine.crm.admin.v4'
const AUTH_STORAGE_KEY = 'sunshine.crm.auth.v1'
export const DEFAULT_DEMO_PASSWORD = 'Sun@2026'

export const MODULE_LIST: { id: ModuleId; name: string; specialLabel: string }[] = [
  { id: '01-workbench', name: '01 My工作台', specialLabel: '代办改期与跨组督办' },
  { id: '02-dashboard', name: '02 数据看板', specialLabel: '查看全团队业绩排行' },
  { id: '03-email', name: '03 邮件', specialLabel: '发起客群批量营销群发' },
  { id: '04-dedup', name: '04 客户查重', specialLabel: '执行主副档案合并归并' },
  { id: '05-leads', name: '05 线索库', specialLabel: '公海认领与线索转客户' },
  { id: '06-customers', name: '06 公司客户', specialLabel: '信用评级确认与会员登记' },
  { id: '07-admin', name: '07 平台管理', specialLabel: '修改系统规则与解除禁联' },
]

/**
 * 全平台 01~07 一级类目 -> 二级类目 -> 三级类目权威权限目录
 * 支持针对每个员工账号单独配置到任意一个三级类目的访问与操作权限
 */
export const CRM_LEVEL3_CATALOG: Level3CategoryMeta[] = [
  // 01 My工作台
  { code: '01-1-1', moduleId: '01-workbench', level1Name: '01 My工作台', level2Name: '日程与待办协同', level3Name: '我的日程（月历/周历与新建改期）', desc: '查看个人月历/周历、新建待办、保留原承诺日期改期' },
  { code: '01-1-2', moduleId: '01-workbench', level1Name: '01 My工作台', level2Name: '日程与待办协同', level3Name: '待办办结与下次回访预约', desc: '登记沟通结论办结任务并自动预约下一轮回访' },
  { code: '01-2-1', moduleId: '01-workbench', level1Name: '01 My工作台', level2Name: '业务提醒中心', level3Name: '今日新增线索与首联安排', desc: '查看今日新入库线索并一键认领或生成首联日程' },
  { code: '01-2-2', moduleId: '01-workbench', level1Name: '01 My工作台', level2Name: '业务提醒中心', level3Name: '新邮件与公海回信优先提醒', desc: '优先响应海外买家实质回复与公海客户主动回信' },
  { code: '01-2-3', moduleId: '01-workbench', level1Name: '01 My工作台', level2Name: '业务提醒中心', level3Name: '30天会员续签到期提醒', desc: '分列跟踪体验期转正与年费会员 30 天到期续签' },
  { code: '01-3-1', moduleId: '01-workbench', level1Name: '01 My工作台', level2Name: '团队督办管理', level3Name: '团队逾期与无计划异常督办', desc: '主管视角催办逾期任务、未首联及无下一步计划客户' },

  // 02 数据看板
  { code: '02-1-1', moduleId: '02-dashboard', level1Name: '02 数据看板', level2Name: '客户与线索增长看板', level3Name: '客户总览（线索人数/客户家数双计数）', desc: '查看总线索人数、公司客户家数、在跟占比与到期汇总' },
  { code: '02-1-2', moduleId: '02-dashboard', level1Name: '02 数据看板', level2Name: '客户与线索增长看板', level3Name: '新增趋势与跨展会来源分析', desc: '按日/周/月对比新增曲线及展会/官网/社媒渠道分布' },
  { code: '02-2-1', moduleId: '02-dashboard', level1Name: '02 数据看板', level2Name: '跟进与转化经营分析', level3Name: '五阶段跟进质量分析', desc: '核查跟进中/待首联/暂停/结束/公海分布与久未有效沟通名单' },
  { code: '02-2-2', moduleId: '02-dashboard', level1Name: '02 数据看板', level2Name: '跟进与转化经营分析', level3Name: '会员转化漏斗与五档分布', desc: '查看注册、认证、体验激活及五档付费会员结构' },
  { code: '02-2-3', moduleId: '02-dashboard', level1Name: '02 数据看板', level2Name: '跟进与转化经营分析', level3Name: '主管周报六大指标与明细穿透', desc: '响应率、补件率、激活率、转付费率、续费率及穿透查明细' },

  // 03 邮件
  { code: '03-1-1', moduleId: '03-email', level1Name: '03 邮件', level2Name: '邮箱配置与收发归档', level3Name: '多邮箱绑定（IMAP/SMTP配置与测试）', desc: '绑定多个工作邮箱、配置加密端口并测试收发连通状态' },
  { code: '03-1-2', moduleId: '03-email', level1Name: '03 邮件', level2Name: '邮箱配置与收发归档', level3Name: '跨箱文件夹与邮件会话收发', desc: '跨邮箱查看未读/待跟进邮件，支持会话串回复与转待办' },
  { code: '03-1-3', moduleId: '03-email', level1Name: '03 邮件', level2Name: '邮箱配置与收发归档', level3Name: '邮件自动归档与多企冲突确认', desc: '自动归档往来邮件至客户主档，人工确认共用邮箱归属企业' },
  { code: '03-2-1', moduleId: '03-email', level1Name: '03 邮件', level2Name: '即时会话与分群营销', level3Name: 'WhatsApp / 官网即时会话归档', desc: '按天归档外贸即时聊天记录至对应联系人和公司' },
  { code: '03-2-2', moduleId: '03-email', level1Name: '03 邮件', level2Name: '即时会话与分群营销', level3Name: '客群分群营销批次投递', desc: '调用线索客群与公司客群批量发送双语邮件并拦截退订/禁联' },

  // 04 客户查重
  { code: '04-1-1', moduleId: '04-dedup', level1Name: '04 客户查重', level2Name: '跨库检索与导入清洗', level3Name: '七类跨库标准化查重查询', desc: '按公司名、邮箱、后缀、姓名、电话、社媒跨线索与客户库检索' },
  { code: '04-1-2', moduleId: '04-dedup', level1Name: '04 客户查重', level2Name: '跨库检索与导入清洗', level3Name: '录入清洗与批量导入查重报告', desc: '标准化英文企业后缀与域名，输出分批导入疑似重复报告' },
  { code: '04-1-3', moduleId: '04-dedup', level1Name: '04 客户查重', level2Name: '跨库检索与导入清洗', level3Name: '跨展会重复接触识别与净新增核定', desc: '追加新展会接触场次并锁定首次建档来源归因不变' },
  { code: '04-2-1', moduleId: '04-dedup', level1Name: '04 客户查重', level2Name: '档案归并与风控拦截', level3Name: '重复记录核实与主副档案合并', desc: '合并重复自然人或企业档案并完整迁移历史沟通与未结日程' },
  { code: '04-2-2', moduleId: '04-dedup', level1Name: '04 客户查重', level2Name: '档案归并与风控拦截', level3Name: '个人退订与整企黑名单拦截核查', desc: '区分单个邮箱退订与整企禁联黑名单并在流转前自动拦截' },

  // 05 线索库
  { code: '05-1-1', moduleId: '05-leads', level1Name: '05 线索库', level2Name: '个人线索主档管理', level3Name: '我的线索（已认领未转化跟进）', desc: '管理本人名下已认领但尚未转化为公司客户的个人线索' },
  { code: '05-1-2', moduleId: '05-leads', level1Name: '05 线索库', level2Name: '个人线索主档管理', level3Name: '全部线索与多渠道采集归因', desc: '按渠道、展会场次与邀请人查看线索全貌及标签完整度' },
  { code: '05-1-3', moduleId: '05-leads', level1Name: '05 线索库', level2Name: '个人线索主档管理', level3Name: '线索公海认领与负责人指派', desc: '从线索公海认领线索或由主管按区域品类指派转交' },
  { code: '05-2-1', moduleId: '05-leads', level1Name: '05 线索库', level2Name: '线索客群与转化', level3Name: '线索客群构建与注册邀约派单', desc: '按个人主档筛选动态/固定线索客群并发起平台注册邀约' },
  { code: '05-2-2', moduleId: '05-leads', level1Name: '05 线索库', level2Name: '线索客群与转化', level3Name: '线索跟进动态与个人平台行为', desc: '记录线索跟进并查看个人账号废料价格浏览与快讯发布动态' },
  { code: '05-2-3', moduleId: '05-leads', level1Name: '05 线索库', level2Name: '线索客群与转化', level3Name: '线索转化为公司客户（继承历史）', desc: '查重关联已有公司或新建公司，完整继承原编号、沟通与日程' },

  // 06 公司客户
  { code: '06-1-1', moduleId: '06-customers', level1Name: '06 公司客户', level2Name: '公司客户库与客群', level3Name: '我的客户档案维护', desc: '维护本人名下公司客户基础信息、跟进阶段与障碍卡点' },
  { code: '06-1-2', moduleId: '06-customers', level1Name: '06 公司客户', level2Name: '公司客户库与客群', level3Name: '所有客户与公海客户认领', desc: '浏览授权范围内客户库并从客户公海一键认领企业' },
  { code: '06-1-3', moduleId: '06-customers', level1Name: '06 公司客户', level2Name: '公司客户库与客群', level3Name: '公司客群构建与续费回访跟踪', desc: '按公司去重构建客群，派发续费回访并自动复用未结任务' },
  { code: '06-2-1', moduleId: '06-customers', level1Name: '06 公司客户', level2Name: '360 客户深度档案', level3Name: '多联系人与集团关联企业管理', desc: '维护公司名下多联系人任职记录及母子公司独立建档关联' },
  { code: '06-2-2', moduleId: '06-customers', level1Name: '06 公司客户', level2Name: '360 客户深度档案', level3Name: '跟进摘要与统一时间线记录', desc: '区分最近联系与最近有效沟通双时间戳，统一查阅全渠道往来' },
  { code: '06-2-3', moduleId: '06-customers', level1Name: '06 公司客户', level2Name: '360 客户深度档案', level3Name: '企业平台动态与审核跳转', desc: '查看认证三态、店铺上线状态、双市场互动并跳转现有审核后台' },
  { code: '06-2-4', moduleId: '06-customers', level1Name: '06 公司客户', level2Name: '360 客户深度档案', level3Name: 'AI 企业背调与 S/A/B/C 信用评估', desc: '调用 AI 背调海关提单数据并人工复核确认企业信用等级' },
  { code: '06-2-5', moduleId: '06-customers', level1Name: '06 公司客户', level2Name: '360 客户深度档案', level3Name: '商机 PI 跟踪与会员周期登记', desc: '推进商机阶段、记录未成交复查日、核对会员周期使用成果' },

  // 07 平台管理
  { code: '07-1-1', moduleId: '07-admin', level1Name: '07 平台管理', level2Name: '个人设置', level3Name: '账号信息与安全手机', desc: '维护个人中英文姓名、头像、密码修改、安全手机与安全登录', adminSubMenuKey: 'personal_account' },
  { code: '07-1-2', moduleId: '07-admin', level1Name: '07 平台管理', level2Name: '个人设置', level3Name: '消息通知设置', desc: '配置日程到期、客户回信、会员续签及回收预警通知偏好', adminSubMenuKey: 'personal_notify' },
  { code: '07-1-3', moduleId: '07-admin', level1Name: '07 平台管理', level2Name: '个人设置', level3Name: '邮箱绑定查看与跳转', desc: '查看已绑定邮箱正常/异常状态并跳转邮件模块新增绑定', adminSubMenuKey: 'personal_email' },
  { code: '07-2-1', moduleId: '07-admin', level1Name: '07 平台管理', level2Name: '组织与权限', level3Name: '部门管理', desc: '管理一级部门编号、名称、多负责人及部门关联账号查看', adminSubMenuKey: 'dept_manage' },
  { code: '07-2-2', moduleId: '07-admin', level1Name: '07 平台管理', level2Name: '组织与权限', level3Name: '成员信息', desc: '管理成员中英文姓名、手机号、所属部门、启停与可选式业务交接', adminSubMenuKey: 'account_manage' },
  { code: '07-2-3', moduleId: '07-admin', level1Name: '07 平台管理', level2Name: '组织与权限', level3Name: '权限管理（模块与角色授权）', desc: '预设常用角色并按单账号独立配置各模块细粒度读写导入导出与指派权限', adminSubMenuKey: 'perm_manage' },
  { code: '07-3-1', moduleId: '07-admin', level1Name: '07 平台管理', level2Name: '订单管理', level3Name: '会员订单与详情核销', desc: '按时间/等级/状态筛选同步平台订单，核销水单并同步会员周期', adminSubMenuKey: 'orders_all' },
  { code: '07-4-1', moduleId: '07-admin', level1Name: '07 平台管理', level2Name: '外部对接', level3Name: '大模型服务配置', desc: '一行一个管理 DeepSeek/ChatGPT/Gemini 接入及隐私脱敏红线', adminSubMenuKey: 'ai_models' },
  { code: '07-4-2', moduleId: '07-admin', level1Name: '07 平台管理', level2Name: '外部对接', level3Name: 'AI服务场景设置', desc: '按单个 AI 功能分别指定不同大模型、适用岗位与提示词模板', adminSubMenuKey: 'ai_prompts' },
  { code: '07-4-3', moduleId: '07-admin', level1Name: '07 平台管理', level2Name: '外部对接', level3Name: 'AI用量与费用查询', desc: '查询各模型、业务场景与员工的调用次数、Token 消耗、费用与配额预警', adminSubMenuKey: 'ai_usage' },
  { code: '07-5-1', moduleId: '07-admin', level1Name: '07 平台管理', level2Name: '字段设置', level3Name: '公司客户字段与展会字典', desc: '管理 06 公司客户预设字段、自定义扩展字段与参展场次字典', adminSubMenuKey: 'fields_company' },
  { code: '07-5-2', moduleId: '07-admin', level1Name: '07 平台管理', level2Name: '字段设置', level3Name: '线索库字段设置', desc: '管理 05 线索库预设字段、自定义字段、展示隐藏与表单预览', adminSubMenuKey: 'fields_lead' },
  { code: '07-6-1', moduleId: '07-admin', level1Name: '07 平台管理', level2Name: '客户与黑名单规则', level3Name: '客户与线索回收规则', desc: '创建回收规则、配置账号白名单、公海领取限制与手动移入公海原因留痕', adminSubMenuKey: 'recycle_rules' },
  { code: '07-6-2', moduleId: '07-admin', level1Name: '07 平台管理', level2Name: '客户与黑名单规则', level3Name: '黑名单设置', desc: '独立管理黑名单列表与添加入口（不在线索/客户列表显示，查重可搜到）', adminSubMenuKey: 'blacklist_manage' },
  { code: '07-8-1', moduleId: '07-admin', level1Name: '07 平台管理', level2Name: '平台登录页', level3Name: '平台登录界面', desc: '测试登录与异常验证', adminSubMenuKey: 'platform_login' },
  { code: '07-7-1', moduleId: '07-admin', level1Name: '07 平台管理', level2Name: '系统日志', level3Name: '系统操作记录', desc: '记录全平台各账号在什么时间、用哪个 IP、在哪个模块进行了什么操作', adminSubMenuKey: 'operation_logs' },
]

export function buildRoleDefaultLevel3Perms(
  role: UserRole,
  isSuperAdmin = false
): Level3CategoryPerm[] {
  return CRM_LEVEL3_CATALOG.map((item) => {
    if (isSuperAdmin || role === 'admin') {
      return {
        code: item.code,
        moduleId: item.moduleId,
        level2Name: item.level2Name,
        level3Name: item.level3Name,
        canView: true,
        canCreate: true,
        canEdit: true,
        canDelete: true,
        canImport: true,
        canExport: true,
        canImportExport: true,
        canAssign: true,
      }
    }

    const isPersonalSetting = item.code.startsWith('07-1-') || item.code === '07-8-1'

    if (role === 'manager') {
      const isOrderView = item.code === '07-3-1'
      const isLogView = item.code === '07-7-1'
      const isSysAdmin = item.moduleId === '07-admin' && !isPersonalSetting && !isOrderView && !isLogView
      return {
        code: item.code,
        moduleId: item.moduleId,
        level2Name: item.level2Name,
        level3Name: item.level3Name,
        canView: !isSysAdmin,
        canCreate: !isSysAdmin && !isLogView && !isOrderView,
        canEdit: !isSysAdmin && !isLogView && !isOrderView,
        canDelete: item.moduleId === '05-leads' || item.moduleId === '04-dedup',
        canImport: !isSysAdmin,
        canExport: !isSysAdmin,
        canImportExport: !isSysAdmin,
        canAssign: !isSysAdmin && !isPersonalSetting,
      }
    }

    if (role === 'auditor') {
      const auditorViewCodes = new Set([
        '04-1-1',
        '04-2-2',
        '06-1-2',
        '06-2-3',
        '06-2-4',
        '07-1-1',
        '07-1-2',
        '07-1-3', '07-8-1',
      ])
      return {
        code: item.code,
        moduleId: item.moduleId,
        level2Name: item.level2Name,
        level3Name: item.level3Name,
        canView: auditorViewCodes.has(item.code),
        canCreate: false,
        canEdit: item.code.startsWith('07-1-'),
        canDelete: false,
        canImport: false,
        canExport: false,
        canImportExport: false,
        canAssign: false,
      }
    }

    // sales 一线业务员默认三级类目权限
    const salesHiddenCodes = new Set([
      '01-3-1', // 团队异常督办（主管功能）
      '02-2-3', // 主管经营周报
    ])
    const isAdminOther = item.moduleId === '07-admin' && !isPersonalSetting
    const canView = !isAdminOther && !salesHiddenCodes.has(item.code)
    const isReadOnlyDashboard = item.moduleId === '02-dashboard'
    const canImp = canView && (item.code === '04-1-2' || item.code === '05-1-2')
    return {
      code: item.code,
      moduleId: item.moduleId,
      level2Name: item.level2Name,
      level3Name: item.level3Name,
      canView,
      canCreate: canView && !isReadOnlyDashboard,
      canEdit: canView && !isReadOnlyDashboard,
      canDelete: false,
      canImport: canImp,
      canExport: false,
      canImportExport: canImp,
      canAssign: false,
    }
  })
}

export function buildDefaultRolePresets(): RolePermissionPreset[] {
  return [
    {
      id: 'preset-admin',
      name: '系统管理员',
      desc: '全平台 01~07 全部模块完整读写、导入导出、指派与系统配置权限',
      isBuiltIn: true,
      baseRole: 'admin',
      visibilityScope: 'all_platform',
      maskUnclaimedPool: false,
      level3Perms: buildRoleDefaultLevel3Perms('admin', true),
    },
  ]
}

export function buildRoleDefaultModules(role: UserRole, isSuperAdmin = false): ModuleGranularPerm[] {
  const l3 = buildRoleDefaultLevel3Perms(role, isSuperAdmin)
  return MODULE_LIST.map((m) => {
    const children = l3.filter((x) => x.moduleId === m.id)
    // 对于 07-admin，仅含「个人设置」时不视为拥有完整系统后台管理模块权限，除非勾选了后台治理类三级类目或原本允许访问
    const nonPersonalChildren =
      m.id === '07-admin'
        ? children.filter((x) => !x.code.startsWith('07-1-'))
        : children
    const effectiveChildren =
      m.id === '07-admin' && role === 'sales' ? nonPersonalChildren : children
    return {
      moduleId: m.id,
      moduleName: m.name,
      canView: effectiveChildren.some((c) => c.canView),
      canCreate: children.some((c) => c.canCreate),
      canEdit: children.some((c) => c.canEdit),
      canDelete: children.some((c) => c.canDelete),
      canImport: children.some((c) => c.canImportExport),
      canExport: children.some((c) => c.canImportExport),
      canAssign: children.some((c) => c.canAssign),
      specialLabel: m.specialLabel,
      canSpecial: isSuperAdmin || role === 'admin' || role === 'manager',
    }
  })
}

/** 根据三级类目勾选结果自动汇总同步一级模块级开关，确保左侧一级导航可见性与三级类目完全一致 */
export function syncModulesFromLevel3Perms(
  modules: ModuleGranularPerm[],
  level3Perms: Level3CategoryPerm[]
): ModuleGranularPerm[] {
  return MODULE_LIST.map((m) => {
    const prev = modules.find((x) => x.moduleId === m.id)
    const children = level3Perms.filter((x) => x.moduleId === m.id)
    const anyView = children.some((c) => c.canView)
    return {
      moduleId: m.id,
      moduleName: m.name,
      canView: anyView,
      canCreate: anyView && children.some((c) => c.canView && c.canCreate),
      canEdit: anyView && children.some((c) => c.canView && c.canEdit),
      canDelete: anyView && children.some((c) => c.canView && c.canDelete),
      canImport: anyView && children.some((c) => c.canView && (c.canImport ?? c.canImportExport)),
      canExport: anyView && children.some((c) => c.canView && (c.canExport ?? c.canImportExport)),
      canAssign: anyView && children.some((c) => c.canView && c.canAssign),
      specialLabel: m.specialLabel,
      canSpecial: anyView && Boolean(prev?.canSpecial || children.some((c) => c.canView && c.canAssign)),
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

  const level3Perms = buildRoleDefaultLevel3Perms(acc.role, isSuper)
  const baseModules = buildRoleDefaultModules(acc.role, isSuper)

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
    updatedAt: '2026-12-25 09:00',
    updatedBy: '刘刚',
    modules: syncModulesFromLevel3Perms(baseModules, level3Perms),
    level3Perms,
  }
}

const SEED_PERSONAL_EXTRAS: Record<
  string,
  {
    theme: AvatarThemeKey
    enName: string
    enTitle: string
    securityPhone: string
  }
> = {
  'staff-liu': {
    theme: 'brand',
    enName: 'Allan Liu',
    enTitle: 'General Manager',
    securityPhone: '+86 138-0013-8001',
  },
  'staff-huang': {
    theme: 'teal',
    enName: 'Jacob Huang',
    enTitle: 'Team Lead · North America & Europe',
    securityPhone: '+86 138-0013-8002',
  },
  'staff-li': {
    theme: 'navy',
    enName: 'Zhiying Li',
    enTitle: 'Senior Account Specialist',
    securityPhone: '+86 138-0013-8003',
  },
  'staff-chen': {
    theme: 'amber',
    enName: 'Qianqian Chen',
    enTitle: 'Global Trade Specialist',
    securityPhone: '+86 138-0013-8004',
  },
  'staff-shan': {
    theme: 'slate',
    enName: 'Lintao Shan',
    enTitle: 'Global Trade Specialist',
    securityPhone: '+86 138-0013-8005',
  },
  'staff-wu': {
    theme: 'rose',
    enName: 'Xinhua Wu',
    enTitle: 'Account & Data Specialist',
    securityPhone: '+86 138-0013-8006',
  },
  'staff-xiao': {
    theme: 'teal',
    enName: 'Nan Xiao',
    enTitle: 'Lead Development Specialist',
    securityPhone: '+86 138-0013-8007',
  },
  'staff-auditor': {
    theme: 'slate',
    enName: 'Audit Desk',
    enTitle: 'Platform Verification Auditor',
    securityPhone: '+86 138-0013-8008',
  },
}

export function buildDefaultBoundMailboxes(acc: AdminAccountItem): BoundMailboxItem[] {
  const emailPrefix = acc.email.split('@')[0] || 'member'
  const list: BoundMailboxItem[] = [
    {
      id: `mb-pri-${acc.id}`,
      email: acc.email,
      label: '企业主工作邮箱',
      isPrimary: true,
      protocol: 'IMAP/SMTP (SSL)',
      serverHost: 'imap.sunshinescrap.com:993 / smtp.sunshinescrap.com:465',
      bindStatus: 'normal',
      verified: true,
      enabled: true,
      statusReason: 'IMAP 收件与 SMTP 发件双向握手正常，新回信实时归档中',
      lastSyncAt: '2026-12-25 11:20',
      lastCheckedAt: '2026-12-25 11:20',
      boundAt: '2026-09-01 09:00',
    },
  ]

  if (acc.isSystemSeed && acc.role !== 'auditor') {
    list.push({
      id: `mb-trade-${acc.id}`,
      email: `${emailPrefix}.trade@sunshine-b2b.com`,
      label: '外贸客户开发信邮箱',
      isPrimary: false,
      protocol: 'Exchange / OAuth2',
      serverHost: 'mail.sunshine-b2b.com:993',
      bindStatus: 'normal',
      verified: true,
      enabled: true,
      statusReason: '连接正常 · 近 30 天客群营销与询盘同步无退信阻断',
      lastSyncAt: '2026-12-25 11:15',
      lastCheckedAt: '2026-12-25 11:15',
      boundAt: '2026-11-10 10:30',
    })
    list.push({
      id: `mb-expo-${acc.id}`,
      email: `${emailPrefix}.expo@sunshine-global.org`,
      label: '海外展会名片回执邮箱',
      isPrimary: false,
      protocol: 'IMAP/SMTP (SSL)',
      serverHost: 'smtp.sunshine-global.org:465',
      bindStatus: 'anomaly',
      verified: false,
      enabled: false,
      statusReason: '连接异常：SMTP 客户端专用授权码已过期（错误码 535 Authentication Failed），发信暂停，请前往【邮件】模块重新授权',
      lastSyncAt: '2026-12-24 18:05',
      lastCheckedAt: '2026-12-25 09:30',
      boundAt: '2026-11-22 14:15',
    })
  }
  return list
}

export function buildDefaultPersonalProfile(
  acc: AdminAccountItem,
  initialPassword = DEFAULT_DEMO_PASSWORD
): PersonalAccountProfile {
  const extra = SEED_PERSONAL_EXTRAS[acc.id]
  const emailPrefix = acc.email.split('@')[0] || 'member'
  const seedTotpSuffix = acc.staffCode.replace(/[^A-Z0-9]/gi, '').padEnd(4, 'X').slice(0, 4).toUpperCase()
  const resolvedEnName =
    acc.englishName?.trim() ||
    extra?.enName ||
    emailPrefix
      .replace(/[._-]+/g, ' ')
      .replace(/\b\w/g, (c) => c.toUpperCase())
  const resolvedSecPhone =
    extra?.securityPhone ||
    (acc.phone && acc.phone !== '-'
      ? acc.phone.startsWith('+')
        ? acc.phone
        : `+86 ${acc.phone}`
      : '')
  const mailboxes = buildDefaultBoundMailboxes(acc)

  return {
    accountId: acc.id,
    avatarDataUrl: '',
    avatarTheme: extra?.theme || (acc.isSuperAdmin ? 'brand' : 'teal'),
    avatarText: acc.name.slice(0, 1),
    englishName: resolvedEnName,
    jobTitleEn:
      extra?.enTitle ||
      (acc.role === 'admin'
        ? 'System Administrator'
        : acc.role === 'manager'
          ? 'Team Manager'
          : acc.role === 'auditor'
            ? 'Compliance Auditor'
            : 'Global Trade Specialist'),
    securityPhone: resolvedSecPhone,
    securityPhoneVerified: Boolean(extra?.securityPhone),
    abnormalLoginSmsGuard: true,
    primaryEmailVerified: true,
    boundMailboxes: mailboxes,
    secondaryEmails: mailboxes
      .filter((m) => !m.isPrimary)
      .map((m) => ({
        id: m.id,
        email: m.email,
        label: m.label,
        verified: m.bindStatus === 'normal',
        boundAt: m.boundAt,
        bindStatus: m.bindStatus,
        statusReason: m.statusReason,
      })),
    notificationPrefs: {
      desktopEnabled: true,
      newEmailNotice: true,
      newCustomerInquiryNotice: true,
      emailBounceNotice: true,
      taskDueRemind: true,
      taskAdvanceMinutes: 30,
      taskAssignedNotice: true,
      taskStatusChangeNotice: false,
      newLeadAssignedNotice: true,
      newCustomerAssignedNotice: true,
      recycleWarningNotice: true,
      leadRecycleWarningNotice: true,
      poolClaimReturnNotice: false,
      importExportResultNotice: true,
      orderCreatedNotice: true,
      mailboxAnomalyNotice: true,
      abnormalLoginNotice: true,
      securityPolicyChangeNotice: true,
      exportRiskNotice: true,
    },
    passwordPlain: initialPassword,
    passwordUpdatedAt: '2026-12-01 09:00',
    mustChangePassword: false,
    twoFactorEnabled: false,
    twoFactorChannel: 'sms',
    totpSecret: `JBSW Y3DP EHPK ${seedTotpSuffix}`,
    totpBound: false,
    failedLoginAttempts: 0,
    lockoutUntil: null,
    sessions: [
      {
        id: `sess-office-${acc.id}`,
        deviceLabel: 'Windows 11 · Chrome 131（办公台式机）',
        location: '中国 · 广东深圳（正阳信息办公网）',
        ipAddress: '192.168.10.18',
        loginMethod: '密码登录',
        loginAt: '2026-12-25 08:52',
        lastActiveAt: '当前在线',
        isCurrent: true,
      },
      {
        id: `sess-laptop-${acc.id}`,
        deviceLabel: 'macOS · Safari（移动办公笔记本）',
        location: '中国 · 上海浦东（出差酒店 Wi-Fi）',
        ipAddress: '116.228.42.91',
        loginMethod: '密码登录',
        loginAt: '2026-12-24 21:14',
        lastActiveAt: '2026-12-25 08:10',
        isCurrent: false,
      },
    ],
    updatedAt: '2026-12-25 09:00',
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
      englishName: 'Allan Liu',
      email: 'allan.liu@sunshinescrap.com',
      phone: '138-0013-8001',
      department: '平台总经办',
      groupName: '',
      role: 'admin',
      roleLabel: '总经理',
      isSuperAdmin: true,
      isSystemSeed: true,
      status: 'active',
      lastLoginAt: '2026-12-25 10:50',
    },
    {
      id: 'staff-huang',
      staffCode: 'SUN-002',
      name: '黄家宝',
      englishName: 'Jacob Huang',
      email: 'jiabao.huang@sunshinescrap.com',
      phone: '138-0013-8002',
      department: '国际业务一部',
      groupName: '',
      role: 'manager',
      roleLabel: '业务组长',
      isSuperAdmin: false,
      isSystemSeed: true,
      status: 'active',
      lastLoginAt: '2026-12-25 10:20',
    },
    {
      id: 'staff-li',
      staffCode: 'SUN-003',
      name: '李志颖',
      englishName: 'Zhiying Li',
      email: 'zhiying.li@sunshinescrap.com',
      phone: '138-0013-8003',
      department: '国际业务一部',
      groupName: '',
      role: 'sales',
      roleLabel: '业务员（框架总控）',
      isSuperAdmin: false,
      isSystemSeed: true,
      status: 'active',
      lastLoginAt: '2026-12-25 10:35',
    },
    {
      id: 'staff-chen',
      staffCode: 'SUN-004',
      name: '陈倩倩',
      englishName: 'Qianqian Chen',
      email: 'qianqian.chen@sunshinescrap.com',
      phone: '138-0013-8004',
      department: '国际业务一部',
      groupName: '',
      role: 'sales',
      roleLabel: '业务员',
      isSuperAdmin: false,
      isSystemSeed: true,
      status: 'active',
      lastLoginAt: '2026-12-25 09:55',
    },
    {
      id: 'staff-shan',
      staffCode: 'SUN-005',
      name: '单林涛',
      englishName: 'Lintao Shan',
      email: 'lintao.shan@sunshinescrap.com',
      phone: '138-0013-8005',
      department: '国际业务一部',
      groupName: '',
      role: 'sales',
      roleLabel: '业务员',
      isSuperAdmin: false,
      isSystemSeed: true,
      status: 'active',
      lastLoginAt: '2026-12-25 09:40',
    },
    {
      id: 'staff-wu',
      staffCode: 'SUN-006',
      name: '吴欣华',
      englishName: 'Xinhua Wu',
      email: 'xinhua.wu@sunshinescrap.com',
      phone: '138-0013-8006',
      department: '国际业务一部',
      groupName: '',
      role: 'sales',
      roleLabel: '业务员',
      isSuperAdmin: false,
      isSystemSeed: true,
      status: 'active',
      lastLoginAt: '2026-12-25 09:25',
    },
    {
      id: 'staff-xiao',
      staffCode: 'SUN-007',
      name: '肖楠',
      englishName: 'Nan Xiao',
      email: 'nan.xiao@sunshinescrap.com',
      phone: '138-0013-8007',
      department: '国际业务一部',
      groupName: '',
      role: 'sales',
      roleLabel: '业务员',
      isSuperAdmin: false,
      isSystemSeed: true,
      status: 'active',
      lastLoginAt: '2026-12-25 09:12',
    },
    {
      id: 'staff-auditor',
      staffCode: 'SUN-008',
      name: '平台审核岗',
      englishName: 'Audit Desk',
      email: 'audit@sunshinescrap.com',
      phone: '138-0013-8008',
      department: '风控审核组',
      groupName: '',
      role: 'auditor',
      roleLabel: '审核专员（仅阅审批）',
      isSuperAdmin: false,
      isSystemSeed: true,
      status: 'active',
      lastLoginAt: '2026-12-24 17:30',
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
      lastTestedAt: '2026-12-25 09:15',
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
      isPrimaryFor: ['followup', 'email_polish'],
      isFallback: false,
      latencyMs: 520,
      lastTestedAt: '2026-12-25 09:16',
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
      isPrimaryFor: ['customs_compliance', 'dedup_normalize'],
      isFallback: true,
      latencyMs: 440,
      lastTestedAt: '2026-12-25 09:18',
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

  // 支持按单个具体 AI 功能点独立配置主备模型、推理参数、输出语言、配额与授权岗位
  const aiTemplates: AiScenarioTemplate[] = [
    {
      key: 'backcheck',
      moduleLabel: '06 公司客户',
      title: '企业工商规模与主营背调',
      subtitle: '拉取企业实体规模、主营再生废料品类、ISRI/BIR 行业资质与官网概况',
      enabled: true,
      assignedModelConfigId: 'llm-deepseek',
      fallbackModelConfigId: 'llm-gemini',
      temperature: 0.2,
      maxTokens: 4096,
      outputLanguage: 'zh',
      dailyQuotaPerUser: 50,
      allowedRoles: ['admin', 'manager', 'sales'],
      requireHumanConfirm: false,
      variables: ['{{company_name}}', '{{country}}', '{{company_type}}', '{{main_materials}}', '{{website}}'],
      systemPrompt:
        '你是 SUNSHINE 国际再生资源 B2B 平台的高级企业背调分析师。请针对企业 {{company_name}}（国家：{{country}}，类型：{{company_type}}，主营废料：{{main_materials}}，官网：{{website}}），输出实体规模、拆解货场产能与行业协会资质结构化报告。严禁臆造未验证的联系方式。',
      updatedAt: '2026-12-25 09:10',
    },
    {
      key: 'customs_compliance',
      moduleLabel: '06 公司客户',
      title: '海关进出口提单与环保合规核验',
      subtitle: '长上下文分析跨境海运提单频次、巴塞尔公约准入许可及制裁负面新闻',
      enabled: true,
      assignedModelConfigId: 'llm-gemini',
      fallbackModelConfigId: 'llm-deepseek',
      temperature: 0.1,
      maxTokens: 8192,
      outputLanguage: 'zh',
      dailyQuotaPerUser: 30,
      allowedRoles: ['admin', 'manager', 'sales', 'auditor'],
      requireHumanConfirm: false,
      variables: ['{{company_name}}', '{{country}}', '{{import_export}}', '{{compliance_note}}'],
      systemPrompt:
        '请针对 {{company_name}}（{{country}}）的海关进出口摘要（{{import_export}}）与公开合规新闻（{{compliance_note}}），核验其近 12 个月再生金属/塑料集装箱到港稳定性及环保准入风险，并列出可追溯证据来源。',
      updatedAt: '2026-12-25 09:12',
    },
    {
      key: 'credit',
      moduleLabel: '06 公司客户',
      title: '企业 S / A / B / C 信用等级预评',
      subtitle: '严格遵守会议圈注：企业信用、平台活跃度、付费意向三者分开评估，强制人工复核留痕',
      enabled: true,
      assignedModelConfigId: 'llm-deepseek',
      fallbackModelConfigId: 'llm-chatgpt',
      temperature: 0.1,
      maxTokens: 2048,
      outputLanguage: 'zh',
      dailyQuotaPerUser: 50,
      allowedRoles: ['admin', 'manager', 'sales'],
      requireHumanConfirm: true,
      variables: ['{{company_name}}', '{{company_scale}}', '{{import_export}}', '{{compliance_note}}', '{{activity_level}}'],
      systemPrompt:
        '请基于 {{company_name}} 的实体规模（{{company_scale}}）、海关提单（{{import_export}}）与合规记录（{{compliance_note}}），给出 S / A / B / C 四档企业信用预评建议与核验依据。注意红线：不得将平台活跃度（{{activity_level}}）或短期付费意向混入企业信用等级，最终评级必须经人工复核确认。',
      updatedAt: '2026-12-25 09:15',
    },
    {
      key: 'followup',
      moduleLabel: '05 线索库 / 06 公司客户',
      title: '中英双语跟进破冰话术生成',
      subtitle: '结合会员周期 ROI 成果账单、当前跟进阻碍与废料行情偏好生成外贸跟进草稿',
      enabled: true,
      assignedModelConfigId: 'llm-chatgpt',
      fallbackModelConfigId: 'llm-deepseek',
      temperature: 0.6,
      maxTokens: 2048,
      outputLanguage: 'bilingual',
      dailyQuotaPerUser: 100,
      allowedRoles: ['admin', 'manager', 'sales'],
      requireHumanConfirm: false,
      variables: ['{{company_name}}', '{{contact_title}}', '{{current_tier}}', '{{outcomes_summary}}', '{{current_obstacle}}'],
      systemPrompt:
        '你是资深国际废金属与再生塑料大客户顾问。针对 {{company_name}}（对接人职务：{{contact_title}}，当前会员：{{current_tier}}），结合其本周期站内成果（{{outcomes_summary}}）与当前跟进阻碍（{{current_obstacle}}），输出两条中文破冰建议与一封地道克制的英文商务邮件/WhatsApp草稿。',
      updatedAt: '2026-12-25 09:18',
    },
    {
      key: 'email_polish',
      moduleLabel: '03 邮件',
      title: '分群营销邮件英文润色与防退信检测',
      subtitle: '优化续费回访与注册邀约群发主题行、地道商务措辞及垃圾邮件触发词规避',
      enabled: true,
      assignedModelConfigId: 'llm-chatgpt',
      fallbackModelConfigId: 'llm-gemini',
      temperature: 0.6,
      maxTokens: 2048,
      outputLanguage: 'en',
      dailyQuotaPerUser: 200,
      allowedRoles: ['admin', 'manager', 'sales'],
      requireHumanConfirm: false,
      variables: ['{{company_name}}', '{{country}}', '{{main_materials}}', '{{current_tier}}'],
      systemPrompt:
        '请将发往 {{country}} 采购商 {{company_name}}（关注品类：{{main_materials}}，会员档位：{{current_tier}}）的外贸营销邮件润色为高打开率、无 Spam 敏感词的地道欧美商务英文，并自动附带合规退订礼貌提示。',
      updatedAt: '2026-12-25 09:20',
    },
    {
      key: 'dedup_normalize',
      moduleLabel: '04 客户查重',
      title: '跨展会企业名称归一化与母子公司识别',
      subtitle: '智能剥离各国公司后缀（GmbH / Sp. z o.o. / FZE / LLC），辅助判断重复建档或集团关联',
      enabled: true,
      assignedModelConfigId: 'llm-gemini',
      fallbackModelConfigId: 'llm-deepseek',
      temperature: 0.1,
      maxTokens: 1024,
      outputLanguage: 'zh',
      dailyQuotaPerUser: 0,
      allowedRoles: ['admin', 'manager', 'sales', 'auditor'],
      requireHumanConfirm: false,
      variables: ['{{company_name}}', '{{country}}', '{{website}}'],
      systemPrompt:
        '请对录入企业 {{company_name}}（{{country}}，官网：{{website}}）执行法定主体名称归一化清洗，识别潜在同义缩写或跨国母子公司集团关系，提示业务员应该“合并重复档案”还是“关联企业独立建档”。',
      updatedAt: '2026-12-25 09:22',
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
    whitelistAccountIds: ['staff-liu'],
    customRules: [
      {
        id: 'rule-seed-company-std',
        name: '国际业务标准客户回收规则',
        targetEntity: 'company',
        scopeLabel: '国际业务一部 · 非付费客户',
        noFirstContactDays: 7,
        noContactDays: 30,
        noEffectiveCommDays: 45,
        warnBeforeDays: 5,
        enabled: true,
        createdBy: '刘刚',
        updatedAt: '2026-12-24 09:30',
      },
      {
        id: 'rule-seed-lead-std',
        name: '展会线索超期未首联回总库规则',
        targetEntity: 'lead',
        scopeLabel: '全平台已认领未转化线索',
        noFirstContactDays: 7,
        noContactDays: 15,
        noEffectiveCommDays: 15,
        warnBeforeDays: 3,
        enabled: true,
        createdBy: '刘刚',
        updatedAt: '2026-12-24 09:30',
      },
    ],
    poolClaimLimit: {
      enabled: true,
      maxClaimPerDay: 10,
      maxPrivateCustomers: 120,
      maxPrivateLeads: 200,
      cooldownDaysAfterReturn: 7,
      requireActiveSalesRole: true,
      manualReturnReasonRequired: true,
    },
    manualPoolReasonRequired: true,
    manualPoolReasons: [
      {
        id: 'mpr-1',
        label: '长期未回复 / 联系无进展',
        desc: '多次邮件或电话跟进均未收到客户实质回复，释放回公海由他人继续跟进',
        enabled: true,
        createdBy: '刘刚',
        createdAt: '2026-12-20 10:00',
      },
      {
        id: 'mpr-2',
        label: '客户暂无采购或合作意向',
        desc: '客户明确反馈近期无再生资源采购/供应计划，暂退回公海沉淀',
        enabled: true,
        createdBy: '刘刚',
        createdAt: '2026-12-20 10:00',
      },
      {
        id: 'mpr-3',
        label: '业务区域或主营品类不匹配',
        desc: '超出当前负责人的国家区域或废金属/塑料品类范围，移入公海重新匹配',
        enabled: true,
        createdBy: '刘刚',
        createdAt: '2026-12-21 14:30',
      },
      {
        id: 'mpr-4',
        label: '联系方式失联待二次清洗',
        desc: '邮箱退信或电话空号，移回公海待数据清洗或展会再次核实',
        enabled: true,
        createdBy: '刘刚',
        createdAt: '2026-12-22 09:15',
      },
    ],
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
    manualBlacklistRecords: [],
    archivedCompanyData: {},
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
      failReason: '迪拜总部账号与荷兰鹿特丹子公司共享同一企业 SSO 令牌，站内活跃事件流出现归属延迟',
      occurredAt: '2026-12-23 10:12',
      lastSyncAt: '2026-12-24 08:30',
      isHistoricalBackfill: false,
    },
  ]

  // 全平台各账号业务与管理操作汇总审计记录（涵盖添加、导入、导出、删除、合并、转移、改密、安全手机、三级权限等全部场景）
  const auditLogs: AdminAuditLogItem[] = [
    {
      id: 'log-op-01',
      occurredAt: '2026-12-25 11:18',
      actorId: 'staff-xiao',
      actorName: '肖楠',
      actorDept: '国际业务一部',
      actorRole: '业务员',
      moduleCode: '05 线索库',
      actionCategory: '线索与客户操作',
      actionType: '导入数据',
      targetEntity: '线索',
      riskLevel: 'sensitive',
      resultStatus: '成功',
      targetLabel: '2026 亚特兰大金属回收展名片批次 (BATCH-ATL-1225)',
      summary: '批量导入展会采集个人线索 86 人（自动清洗新增 78 人，跨展会重复接触归并 6 人，黑名单域名拦截 2 人）',
      beforeSnapshot: '线索总库 1,240 人',
      afterSnapshot: '线索总库 1,318 人 · 重复名片已追加参展接触记录',
      ipAddress: '192.168.10.37',
      deviceLabel: 'Windows · Chrome',
    },
    {
      id: 'log-op-02',
      occurredAt: '2026-12-25 10:56',
      actorId: 'staff-li',
      actorName: '李志颖',
      actorDept: '国际业务一部',
      actorRole: '业务员（框架总控）',
      moduleCode: '06 公司客户',
      actionCategory: '线索与客户操作',
      actionType: '添加线索/客户',
      targetEntity: '公司客户',
      companyId: 'comp-harbor',
      riskLevel: 'normal',
      resultStatus: '成功',
      targetLabel: 'Harbor Copper Recycling Ltd. (CUS-2026-0142)',
      summary: '新建加拿大温哥华废紫铜供应商公司档案并补充主联系人 Ana Lin，同步创建首联回访日程',
      afterSnapshot: '归属负责人=李志颖 · 阶段=跟进中 · 认证状态=独立记录',
      ipAddress: '192.168.10.23',
      deviceLabel: 'Windows · Edge',
    },
    {
      id: 'log-op-03',
      occurredAt: '2026-12-25 10:42',
      actorId: 'staff-wu',
      actorName: '吴欣华',
      actorDept: '国际业务一部',
      actorRole: '业务员',
      moduleCode: '04 客户查重',
      actionCategory: '线索与客户操作',
      actionType: '合并档案',
      targetEntity: '公司客户',
      companyId: 'comp-baltic',
      riskLevel: 'sensitive',
      resultStatus: '成功',
      targetLabel: 'Baltic Scrap Trading Sp. z o.o. (CUS-2026-0278)',
      summary: '核实英文后缀变形重复建档，将副本档案 CUS-2026-0304 合并入主档 CUS-2026-0278，完整迁移 4 条往来邮件与 1 条未结回访日程',
      beforeSnapshot: '主档 CUS-2026-0278 + 重复副档 CUS-2026-0304',
      afterSnapshot: '保留主档 CUS-2026-0278（首次来源锁死为展会，看板家数去重剔除副档）',
      ipAddress: '192.168.10.36',
      deviceLabel: 'Windows · Chrome',
    },
    {
      id: 'log-op-04',
      occurredAt: '2026-12-25 10:25',
      actorId: 'staff-liu',
      actorName: '刘刚',
      actorDept: '平台总经办',
      actorRole: '总经理',
      moduleCode: '07 平台管理',
      actionCategory: '账号权限变更',
      actionType: '修改权限',
      targetEntity: '权限策略',
      riskLevel: 'sensitive',
      resultStatus: '成功',
      targetLabel: '单林涛 (SUN-005) · 三级类目权限矩阵',
      summary: '单独调整账号「单林涛」的三级类目权限：开启【03-2-2 客群分群营销批次投递】与【06-1-3 公司客群构建】导入导出权限',
      beforeSnapshot: '可见范围=仅本人+公海脱敏 · 03-2-2 导出=关闭',
      afterSnapshot: '可见范围=仅本人+公海脱敏 · 03-2-2 批量投递与导出=开启',
      ipAddress: '192.168.10.18',
      deviceLabel: 'Windows · Edge',
    },
    {
      id: 'log-op-05',
      occurredAt: '2026-12-25 10:08',
      actorId: 'staff-huang',
      actorName: '黄家宝',
      actorDept: '国际业务一部',
      actorRole: '业务组长',
      moduleCode: '06 公司客户',
      actionCategory: '数据导入导出与指派',
      actionType: '转移/指派',
      targetEntity: '公司客户',
      companyId: 'comp-northstar',
      riskLevel: 'sensitive',
      resultStatus: '成功',
      targetLabel: 'Northstar Metal GmbH (CUS-2026-0205)',
      summary: '将德国废铜采购商客户「Northstar Metal GmbH」由组长池指派转移给陈倩倩跟进，同步移交 2 条未结回访任务并保留原承诺日期',
      beforeSnapshot: '原负责人=黄家宝',
      afterSnapshot: '新负责人=陈倩倩（保留历史沟通与 2026-12-27 原定回访承诺日）',
      ipAddress: '192.168.10.22',
      deviceLabel: 'macOS · Chrome',
    },
    {
      id: 'log-op-06',
      occurredAt: '2026-12-25 09:50',
      actorId: 'staff-chen',
      actorName: '陈倩倩',
      actorDept: '国际业务一部',
      actorRole: '业务员',
      moduleCode: '07 平台管理',
      actionCategory: '账号安全与登录',
      actionType: '修改密码/安全手机',
      targetEntity: '员工账号',
      riskLevel: 'sensitive',
      resultStatus: '成功',
      targetLabel: '陈倩倩 (SUN-004 · Qianqian Chen)',
      summary: '通过安全手机 (+86 138****8004) 短信验证码核验身份，完成个人登录密码修改并自动下线其余 1 台旧设备会话',
      beforeSnapshot: '密码上次更新 2026-11-12 · 在线设备 2 台',
      afterSnapshot: '新密码已生效 · 仅保留当前认证终端在线',
      ipAddress: '192.168.10.29',
      deviceLabel: 'Windows · Chrome',
    },
    {
      id: 'log-op-07',
      occurredAt: '2026-12-25 09:32',
      actorId: 'staff-xiao',
      actorName: '肖楠',
      actorDept: '国际业务一部',
      actorRole: '业务员',
      moduleCode: '05 线索库',
      actionCategory: '线索与客户操作',
      actionType: '线索转客户',
      targetEntity: '线索',
      companyId: 'comp-westloop',
      riskLevel: 'normal',
      resultStatus: '成功',
      targetLabel: 'Marcus Vance (LEAD-2026-0819 → Westloop Metals LLC)',
      summary: '查重核验后将已认领个人线索 Marcus Vance 转化为公司客户「Westloop Metals LLC」主联系人，完整继承原线索编号、邮件会话及约定回访日',
      beforeSnapshot: '05 我的线索 LEAD-2026-0819',
      afterSnapshot: '06 公司客户 CUS-2026-0115 联系人（保留原线索溯源编号）',
      ipAddress: '192.168.10.37',
      deviceLabel: 'Windows · Chrome',
    },
    {
      id: 'log-op-08',
      occurredAt: '2026-12-24 18:40',
      actorId: 'staff-wu',
      actorName: '吴欣华',
      actorDept: '国际业务一部',
      actorRole: '业务员',
      moduleCode: '05 线索库',
      actionCategory: '线索与客户操作',
      actionType: '删除记录',
      targetEntity: '线索',
      riskLevel: 'sensitive',
      resultStatus: '成功',
      targetLabel: '无效测试线索 test_bot_991@tempmail.org (LEAD-2026-0942)',
      summary: '清理官网表单垃圾广告测试线索 1 条（经核查无历史成交、无关联公司及未结任务）',
      beforeSnapshot: 'LEAD-2026-0942 (状态：待清洗无效录入)',
      afterSnapshot: '已物理移除并记入删除审计台账',
      ipAddress: '192.168.10.36',
      deviceLabel: 'Windows · Chrome',
    },
    {
      id: 'log-op-09',
      occurredAt: '2026-12-24 17:25',
      actorId: 'staff-liu',
      actorName: '刘刚',
      actorDept: '平台总经办',
      actorRole: '总经理',
      moduleCode: '06 公司客户',
      actionCategory: '线索与客户操作',
      actionType: '删除记录',
      targetEntity: '公司客户',
      riskLevel: 'critical',
      resultStatus: '成功',
      targetLabel: 'Demo Sandbox Scrap Co. (CUS-2026-0998)',
      summary: '管理员审批删除内部联调误建的空白测试公司客户档案 1 家',
      beforeSnapshot: 'CUS-2026-0998（0联系人 · 0订单 · 测试沙盒建档）',
      afterSnapshot: '已从公司客户主档彻底删除',
      ipAddress: '192.168.10.18',
      deviceLabel: 'Windows · Edge',
    },
    {
      id: 'log-op-10',
      occurredAt: '2026-12-24 16:45',
      actorId: 'staff-shan',
      actorName: '单林涛',
      actorDept: '国际业务一部',
      actorRole: '业务员',
      moduleCode: '03 邮件',
      actionCategory: '线索与客户操作',
      actionType: '邮件与日程协同',
      targetEntity: '邮件与日程',
      riskLevel: 'normal',
      resultStatus: '成功',
      targetLabel: '北美30天内到期金牌客户续签客群 (18 家)',
      summary: '调用动态公司客群发起双语续签提醒邮件批次投递（命中 18 家，自动剔除退订联系人 1 人、黑名单企业 1 家，实发 16 封）',
      ipAddress: '192.168.10.31',
      deviceLabel: 'Windows · Chrome',
    },
    {
      id: 'log-op-11',
      occurredAt: '2026-12-24 15:30',
      actorId: 'staff-huang',
      actorName: '黄家宝',
      actorDept: '国际业务一部',
      actorRole: '业务组长',
      moduleCode: '07 平台管理',
      actionCategory: '平台审核与同步',
      actionType: '订单与会员核销',
      targetEntity: '平台订单',
      companyId: 'comp-apex',
      riskLevel: 'sensitive',
      resultStatus: '成功',
      targetLabel: 'ORD-20261224-8901 · Apex Global Recycling FZE',
      summary: '核销阿联酋买家 $22,000.00 国际电汇水单并一键同步开通 2 年期 Diamond 钻石会员周期至 06 客户档案',
      beforeSnapshot: '支付状态=水单待核销 · 会员同步=待同步',
      afterSnapshot: '支付状态=已支付 · 2026-12-24~2028-12-23 Diamond 周期已写入',
      ipAddress: '192.168.10.22',
      deviceLabel: 'macOS · Chrome',
    },
    {
      id: 'log-op-12',
      occurredAt: '2026-12-24 14:15',
      actorId: 'staff-chen',
      actorName: '陈倩倩',
      actorDept: '国际业务一部',
      actorRole: '业务员',
      moduleCode: '06 公司客户',
      actionCategory: '线索与客户操作',
      actionType: '认领/退回公海',
      targetEntity: '公司客户',
      companyId: 'comp-meridian',
      riskLevel: 'normal',
      resultStatus: '成功',
      targetLabel: 'Meridian Plastics Inc. (CUS-2026-0108)',
      summary: '从公司客户公海认领美国再生塑料采购商「Meridian Plastics Inc.」归入我的客户，自动解除号码脱敏并派发首联待办至 My工作台',
      beforeSnapshot: '归属=客户公海 (联系方式脱敏)',
      afterSnapshot: '归属=陈倩倩 (我的客户 · 首联日程已创建)',
      ipAddress: '192.168.10.29',
      deviceLabel: 'Windows · Chrome',
    },
    {
      id: 'log-op-13',
      occurredAt: '2026-12-24 11:50',
      actorId: 'staff-wu',
      actorName: '吴欣华',
      actorDept: '国际业务一部',
      actorRole: '业务员',
      moduleCode: '04 客户查重',
      actionCategory: '线索与客户操作',
      actionType: '合并档案',
      targetEntity: '线索',
      riskLevel: 'normal',
      resultStatus: '成功',
      targetLabel: 'Carlos Mendez (LEAD-2026-0612 & LEAD-2026-0788)',
      summary: '核实同一外商采购经理使用企业邮箱与 Gmail 重复留资，合并两条个人线索并保留两场展会接触轨迹',
      beforeSnapshot: '2 条独立个人线索记录',
      afterSnapshot: '合并为主线索 LEAD-2026-0612（双邮箱均归入同一自然人名下）',
      ipAddress: '192.168.10.36',
      deviceLabel: 'Windows · Chrome',
    },
    {
      id: 'log-op-14',
      occurredAt: '2026-12-24 10:20',
      actorId: 'staff-huang',
      actorName: '黄家宝',
      actorDept: '国际业务一部',
      actorRole: '业务组长',
      moduleCode: '02 数据看板',
      actionCategory: '数据导入导出与指派',
      actionType: '导出数据',
      targetEntity: '公司客户',
      riskLevel: 'sensitive',
      resultStatus: '成功',
      targetLabel: '国际业务一部 12 月待续签付费会员明细表 (CSV)',
      summary: '导出本部门未来 30 天到期付费会员跟进台账，共 24 家企业记录（导出行为自动记入合规留痕）',
      ipAddress: '192.168.10.22',
      deviceLabel: 'macOS · Chrome',
    },
    {
      id: 'log-op-15',
      occurredAt: '2026-12-23 19:05',
      actorId: 'staff-shan',
      actorName: '单林涛',
      actorDept: '国际业务一部',
      actorRole: '业务员',
      moduleCode: '07 平台管理',
      actionCategory: '账号安全与登录',
      actionType: '登录与会话',
      targetEntity: '员工账号',
      riskLevel: 'sensitive',
      resultStatus: '成功',
      targetLabel: '单林涛 (SUN-005 · Lintao Shan)',
      summary: '检测到新移动网络 IP 登录请求，自动唤起安全手机 (+86 138****8005) 6 位短信验证码核验通过后放行登录',
      ipAddress: '115.236.48.92 · 浙江宁波移动网络',
      deviceLabel: 'macOS · Safari',
    },
    {
      id: 'log-op-16',
      occurredAt: '2026-12-23 16:40',
      actorId: 'staff-li',
      actorName: '李志颖',
      actorDept: '国际业务一部',
      actorRole: '业务员（框架总控）',
      moduleCode: '06 公司客户',
      actionCategory: '线索与客户操作',
      actionType: '编辑资料',
      targetEntity: '公司客户',
      companyId: 'comp-apex',
      riskLevel: 'normal',
      resultStatus: '成功',
      targetLabel: 'Apex Global Recycling FZE (CUS-2026-0012)',
      summary: '结合 AI 海关提单背调报告人工复核确认企业信用等级为【S 级】（与平台活跃度、短期付费意向独立分开归档）',
      beforeSnapshot: 'AI 预评=S 级 · 人工确认=未确认',
      afterSnapshot: '人工确认信用等级=S 级（复核人：李志颖）',
      ipAddress: '192.168.10.23',
      deviceLabel: 'Windows · Edge',
    },
    {
      id: 'log-op-17',
      occurredAt: '2026-12-23 11:15',
      actorId: 'staff-liu',
      actorName: '刘刚',
      actorDept: '平台总经办',
      actorRole: '总经理',
      moduleCode: '07 平台管理',
      actionCategory: 'AI模型与脱敏配置',
      actionType: '系统与AI配置',
      targetEntity: '系统规则',
      riskLevel: 'sensitive',
      resultStatus: '成功',
      targetLabel: 'AI 单功能模型路由（6 项业务功能）',
      summary: '按单个功能分别绑定模型网关：企业背调与信用预评使用 DeepSeek-V3，海关合规与查重归一化使用 Gemini 2.5 Pro，双语话术与邮件润色使用 ChatGPT-4o',
      ipAddress: '192.168.10.18',
      deviceLabel: 'Windows · Edge',
    },
    {
      id: 'log-op-18',
      occurredAt: '2026-12-22 16:40',
      actorId: 'staff-liu',
      actorName: '刘刚',
      actorDept: '平台总经办',
      actorRole: '总经理',
      moduleCode: '07 平台管理',
      actionCategory: '黑名单风控加解锁',
      actionType: '黑名单风控',
      targetEntity: '公司客户',
      riskLevel: 'critical',
      resultStatus: '成功',
      targetLabel: 'Shadow Alloys Trading Co. (CUS-2026-0099)',
      summary: '双人风控复核确认伪造装柜检验照片欺诈证据，执行【整企黑名单禁联】，全平台冻结邮件营销、派单与公海认领',
      beforeSnapshot: 'isBlacklisted = false · 阶段 = 跟进中',
      afterSnapshot: 'isBlacklisted = true · 整企禁联生效（仅管理员可解封）',
      ipAddress: '192.168.10.18',
      deviceLabel: 'Windows · Edge',
    },
  ]

  const platformOrders: PlatformOrderItem[] = [
    {
      id: 'ord-1',
      orderNo: 'ORD-20261225-8905',
      orderSource: 'platform_sync',
      createdByName: '官网买家自助下单',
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
      periodStart: '2026-12-25',
      periodEnd: '2028-12-24',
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
      createdAt: '2026-12-25 09:40',
      paidAt: '2026-12-25 10:35',
      lastSyncedAt: '2026-12-25 10:38',
      platformOrderUrl: 'https://admin.sunshinescrap.com/orders/ORD-20261225-8905',
      deliverablesSummary: 'Diamond 钻石定向授牌 2 年期 · 无限供需市场解锁 + 旗舰认证视频店铺 + 全球重点撮合专席',
      remark: '迪拜自贸区头部废铜铝贸易商，2年连签享 $2,000 老客户折扣，水单已核销并同步会员周期。',
      syncLogs: [
        { time: '2026-12-25 09:40', actor: 'SUNSHINE 官网订单网关', action: '买家确认 PI-SUN-2026-1201 并生成平台订单' },
        { time: '2026-12-25 10:35', actor: '财务结算中心', action: '核验阿联酋 Emirates NBD 国际电汇水单到账 $22,000.00' },
        { time: '2026-12-25 10:38', actor: '黄家宝', action: '订单状态自动同步至 CRM 06 客户会员周期档案' },
      ],
    },
    {
      id: 'ord-2',
      orderNo: 'ORD-20261224-8902',
      orderSource: 'platform_sync',
      createdByName: '官网买家自助下单',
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
      remark: '平台 Stripe 在线收款成功，待点击【同步会员周期】更新 06 客户档案到期日。',
      syncLogs: [
        { time: '2026-12-24 16:05', actor: '陈倩倩', action: '发送续签优惠链接与 PI-SUN-2026-1219' },
        { time: '2026-12-24 16:08', actor: 'Stripe Webhook', action: '企业信用卡在线扣款成功 $6,500.00，推送订单至 CRM 待同步队列' },
      ],
    },
    {
      id: 'ord-3',
      orderNo: 'ORD-20261223-8903',
      orderSource: 'platform_sync',
      createdByName: '陈倩倩',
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
      platformOrderUrl: 'https://admin.sunshinescrap.com/orders/ORD-20261223-8903',
      deliverablesSummary: 'Gold 金牌会员 2 年新签 · 完整企业认证店铺 + 无限市场查看 + 欧洲废铜买家专场对接',
      remark: '德国买家已于平台后台上传 Deutsche Bank 电汇水单，待核验入账后同步开通会员周期。',
      syncLogs: [
        { time: '2026-12-23 18:20', actor: '陈倩倩', action: '创建 2 年期 Gold 金牌新签订单并出具形式发票' },
        { time: '2026-12-24 11:30', actor: 'SUNSHINE 官网订单网关', action: '买家上传银行电汇水单附件，状态更新为【水单待核销】' },
      ],
    },
    {
      id: 'ord-4',
      orderNo: 'ORD-20261220-8876',
      orderSource: 'platform_sync',
      createdByName: '李志颖',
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
      periodStart: '2026-12-20',
      periodEnd: '2027-12-19',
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
      createdAt: '2026-12-20 09:12',
      paidAt: '2026-12-20 09:18',
      lastSyncedAt: '2026-12-20 09:20',
      platformOrderUrl: 'https://admin.sunshinescrap.com/orders/ORD-20261220-8876',
      deliverablesSummary: 'Silver 银牌会员 1 年升级 · 完整企业店铺 + 无限供求市场查看 + 每月 60 次 Leads 解锁',
      remark: '由体验期铜牌升级至 Silver 银牌年费会员，PayPal 实时到账并已同步档案。',
      syncLogs: [
        { time: '2026-12-20 09:12', actor: '李志颖', action: '发起铜牌升银牌补差订单' },
        { time: '2026-12-20 09:18', actor: 'PayPal Gateway', action: '实时收款 $3,800.00 成功并完成 CRM 档案同步' },
      ],
    },
    {
      id: 'ord-5',
      orderNo: 'ORD-20261212-8840',
      orderSource: 'crm_manual',
      createdByName: '单林涛',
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
      createdAt: '2026-12-12 14:40',
      paidAt: null,
      lastSyncedAt: '2026-12-12 14:42',
      platformOrderUrl: 'https://admin.sunshinescrap.com/orders/ORD-20261212-8840',
      deliverablesSummary: 'Bronze 铜牌会员 1 年期 · 基础企业店铺 + 每月 20 次供需市场查看 + 30 次快讯解锁',
      remark: '已向客户财务发送 PI，预计月底前完成电汇打款。',
      syncLogs: [
        { time: '2026-12-12 14:40', actor: '单林涛', action: '生成 Bronze 铜牌年费订单并发送形式发票 PI-SUN-2026-1182' },
      ],
    },
    {
      id: 'ord-6',
      orderNo: 'ORD-20261128-8795',
      orderSource: 'platform_sync',
      createdByName: '官网买家自助下单',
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
      periodStart: '2026-11-28',
      periodEnd: '2029-11-27',
      paymentMethod: 'Stripe 企业信用卡',
      paymentStatus: 'refunded',
      currency: 'USD',
      listAmount: 11400,
      discountAmount: 1500,
      paidAmount: 9900,
      piNumber: 'PI-SUN-2026-1150',
      transactionRef: 're_3QWp11BalticRefund',
      invoiceStatus: '已作废',
      crmSyncState: 'revoked',
      createdAt: '2026-11-28 11:05',
      paidAt: '2026-11-28 11:07',
      lastSyncedAt: '2026-11-29 16:30',
      platformOrderUrl: 'https://admin.sunshinescrap.com/orders/ORD-20261128-8795',
      deliverablesSummary: 'Silver 银牌会员 3 年期（因集团改用母公司主体签约，原单全额原路退回）',
      remark: '买家申请改由德国集团母公司统一签 Gold 合同，本笔信用卡付款已原路退款冲正。',
      syncLogs: [
        { time: '2026-11-28 11:07', actor: 'Stripe Webhook', action: '信用卡收款 $9,900.00' },
        { time: '2026-11-29 16:30', actor: '刘刚', action: '审批通过主体变更原路退款申请，同步作废对应发票' },
      ],
    },
  ]

  const aiUsageLogs: AiUsageRecord[] = [
    {
      id: 'aiu-01',
      calledAt: '2026-12-26 16:45',
      actorId: 'staff-li',
      actorName: '李志颖',
      actorDept: '国际业务一部',
      scenarioKey: 'backcheck',
      scenarioTitle: '企业工商规模与主营背调',
      moduleLabel: '06 公司客户',
      modelConfigId: 'llm-deepseek',
      modelBrand: 'DeepSeek (深度求索)',
      modelId: 'deepseek-chat (DeepSeek-V3 / R1)',
      provider: 'deepseek',
      companyId: 'comp-harbor',
      companyName: 'Harbor Copper Recycling Ltd.',
      promptTokens: 1620,
      completionTokens: 1180,
      totalTokens: 2800,
      estimatedCostUsd: 0.0018,
      latencyMs: 390,
      status: 'success',
      note: '已剥离原始手机号与直邮地址',
    },
    {
      id: 'aiu-02',
      calledAt: '2026-12-26 16:12',
      actorId: 'staff-chen',
      actorName: '陈倩倩',
      actorDept: '国际业务一部',
      scenarioKey: 'followup',
      scenarioTitle: '中英双语跟进破冰话术生成',
      moduleLabel: '05 线索库 / 06 公司客户',
      modelConfigId: 'llm-chatgpt',
      modelBrand: 'ChatGPT (OpenAI)',
      modelId: 'gpt-4o-2024-11-20',
      provider: 'openai',
      companyId: 'comp-meridian',
      companyName: 'Meridian Plastics Inc.',
      promptTokens: 1350,
      completionTokens: 960,
      totalTokens: 2310,
      estimatedCostUsd: 0.013,
      latencyMs: 540,
      status: 'success',
      note: '生成续费回访双语草稿',
    },
    {
      id: 'aiu-03',
      calledAt: '2026-12-26 15:38',
      actorId: 'staff-huang',
      actorName: '黄家宝',
      actorDept: '国际业务一部',
      scenarioKey: 'credit',
      scenarioTitle: '企业 S / A / B / C 信用等级预评',
      moduleLabel: '06 公司客户',
      modelConfigId: 'llm-deepseek',
      modelBrand: 'DeepSeek (深度求索)',
      modelId: 'deepseek-chat (DeepSeek-V3 / R1)',
      provider: 'deepseek',
      companyId: 'comp-apex',
      companyName: 'Apex Global Recycling FZE',
      promptTokens: 2180,
      completionTokens: 940,
      totalTokens: 3120,
      estimatedCostUsd: 0.0016,
      latencyMs: 410,
      status: 'success',
      note: '预评 S 级（待人工复核确认）',
    },
    {
      id: 'aiu-04',
      calledAt: '2026-12-26 14:52',
      actorId: 'staff-shan',
      actorName: '单林涛',
      actorDept: '国际业务一部',
      scenarioKey: 'email_polish',
      scenarioTitle: '分群营销邮件英文润色与防退信检测',
      moduleLabel: '03 邮件',
      modelConfigId: 'llm-chatgpt',
      modelBrand: 'ChatGPT (OpenAI)',
      modelId: 'gpt-4o-2024-11-20',
      provider: 'openai',
      companyId: 'comp-westloop',
      companyName: 'Westloop Metals LLC',
      promptTokens: 1840,
      completionTokens: 1120,
      totalTokens: 2960,
      estimatedCostUsd: 0.0158,
      latencyMs: 610,
      status: 'success',
      note: '北美续签提醒批次英文润色',
    },
    {
      id: 'aiu-05',
      calledAt: '2026-12-26 14:20',
      actorId: 'staff-wu',
      actorName: '吴欣华',
      actorDept: '国际业务一部',
      scenarioKey: 'dedup_normalize',
      scenarioTitle: '跨展会企业名称归一化与母子公司识别',
      moduleLabel: '04 客户查重',
      modelConfigId: 'llm-gemini',
      modelBrand: 'Google Gemini',
      modelId: 'gemini-2.5-pro',
      provider: 'gemini',
      companyId: 'comp-baltic',
      companyName: 'Baltic Scrap Trading Sp. z o.o.',
      promptTokens: 1120,
      completionTokens: 540,
      totalTokens: 1660,
      estimatedCostUsd: 0.0068,
      latencyMs: 430,
      status: 'success',
      note: '识别波兰 Sp. z o.o. 后缀重复归并',
    },
    {
      id: 'aiu-06',
      calledAt: '2026-12-26 11:40',
      actorId: 'staff-auditor',
      actorName: '平台审核岗',
      actorDept: '风控审核组',
      scenarioKey: 'customs_compliance',
      scenarioTitle: '海关进出口提单与环保合规核验',
      moduleLabel: '06 公司客户',
      modelConfigId: 'llm-gemini',
      modelBrand: 'Google Gemini',
      modelId: 'gemini-2.5-pro',
      provider: 'gemini',
      companyId: 'comp-northstar',
      companyName: 'Northstar Metal GmbH',
      promptTokens: 4860,
      completionTokens: 1920,
      totalTokens: 6780,
      estimatedCostUsd: 0.0253,
      latencyMs: 780,
      status: 'success',
      note: '近 12 个月欧盟巴塞尔公约核验',
    },
    {
      id: 'aiu-07',
      calledAt: '2026-12-26 10:15',
      actorId: 'staff-xiao',
      actorName: '肖楠',
      actorDept: '国际业务一部',
      scenarioKey: 'followup',
      scenarioTitle: '中英双语跟进破冰话术生成',
      moduleLabel: '05 线索库 / 06 公司客户',
      modelConfigId: 'llm-deepseek',
      modelBrand: 'DeepSeek (深度求索)',
      modelId: 'deepseek-chat (DeepSeek-V3 / R1)',
      provider: 'deepseek',
      companyId: 'comp-cedar',
      companyName: 'Cedar Metals Corp.',
      promptTokens: 1290,
      completionTokens: 890,
      totalTokens: 2180,
      estimatedCostUsd: 0.0014,
      latencyMs: 465,
      status: 'fallback_success',
      note: '主模型响应超时，自动切换至授权备用 DeepSeek 成功',
    },
    {
      id: 'aiu-08',
      calledAt: '2026-12-26 09:30',
      actorId: 'staff-chen',
      actorName: '陈倩倩',
      actorDept: '国际业务一部',
      scenarioKey: 'email_polish',
      scenarioTitle: '分群营销邮件英文润色与防退信检测',
      moduleLabel: '03 邮件',
      modelConfigId: 'llm-chatgpt',
      modelBrand: 'ChatGPT (OpenAI)',
      modelId: 'gpt-4o-2024-11-20',
      provider: 'openai',
      companyId: 'comp-northstar',
      companyName: 'Northstar Metal GmbH',
      promptTokens: 1520,
      completionTokens: 1030,
      totalTokens: 2550,
      estimatedCostUsd: 0.0141,
      latencyMs: 510,
      status: 'success',
    },
    {
      id: 'aiu-09',
      calledAt: '2026-12-25 17:45',
      actorId: 'staff-li',
      actorName: '李志颖',
      actorDept: '国际业务一部',
      scenarioKey: 'customs_compliance',
      scenarioTitle: '海关进出口提单与环保合规核验',
      moduleLabel: '06 公司客户',
      modelConfigId: 'llm-gemini',
      modelBrand: 'Google Gemini',
      modelId: 'gemini-2.5-pro',
      provider: 'gemini',
      companyId: 'comp-apex',
      companyName: 'Apex Global Recycling FZE',
      promptTokens: 5420,
      completionTokens: 2140,
      totalTokens: 7560,
      estimatedCostUsd: 0.0282,
      latencyMs: 820,
      status: 'success',
    },
    {
      id: 'aiu-10',
      calledAt: '2026-12-25 16:22',
      actorId: 'staff-xiao',
      actorName: '肖楠',
      actorDept: '国际业务一部',
      scenarioKey: 'backcheck',
      scenarioTitle: '企业工商规模与主营背调',
      moduleLabel: '06 公司客户',
      modelConfigId: 'llm-deepseek',
      modelBrand: 'DeepSeek (深度求索)',
      modelId: 'deepseek-chat (DeepSeek-V3 / R1)',
      provider: 'deepseek',
      companyId: 'comp-westloop',
      companyName: 'Westloop Metals LLC',
      promptTokens: 1480,
      completionTokens: 1090,
      totalTokens: 2570,
      estimatedCostUsd: 0.0016,
      latencyMs: 360,
      status: 'success',
    },
    {
      id: 'aiu-11',
      calledAt: '2026-12-25 14:10',
      actorId: 'staff-shan',
      actorName: '单林涛',
      actorDept: '国际业务一部',
      scenarioKey: 'followup',
      scenarioTitle: '中英双语跟进破冰话术生成',
      moduleLabel: '05 线索库 / 06 公司客户',
      modelConfigId: 'llm-chatgpt',
      modelBrand: 'ChatGPT (OpenAI)',
      modelId: 'gpt-4o-2024-11-20',
      provider: 'openai',
      companyId: 'comp-meridian',
      companyName: 'Meridian Plastics Inc.',
      promptTokens: 1410,
      completionTokens: 980,
      totalTokens: 2390,
      estimatedCostUsd: 0.0133,
      latencyMs: 580,
      status: 'success',
    },
    {
      id: 'aiu-12',
      calledAt: '2026-12-25 11:05',
      actorId: 'staff-wu',
      actorName: '吴欣华',
      actorDept: '国际业务一部',
      scenarioKey: 'dedup_normalize',
      scenarioTitle: '跨展会企业名称归一化与母子公司识别',
      moduleLabel: '04 客户查重',
      modelConfigId: 'llm-gemini',
      modelBrand: 'Google Gemini',
      modelId: 'gemini-2.5-pro',
      provider: 'gemini',
      companyId: 'comp-harbor',
      companyName: 'Harbor Copper Recycling Ltd.',
      promptTokens: 980,
      completionTokens: 460,
      totalTokens: 1440,
      estimatedCostUsd: 0.0058,
      latencyMs: 405,
      status: 'success',
    },
    {
      id: 'aiu-13',
      calledAt: '2026-12-24 18:10',
      actorId: 'staff-auditor',
      actorName: '平台审核岗',
      actorDept: '风控审核组',
      scenarioKey: 'followup',
      scenarioTitle: '中英双语跟进破冰话术生成',
      moduleLabel: '05 线索库 / 06 公司客户',
      modelConfigId: 'llm-chatgpt',
      modelBrand: 'ChatGPT (OpenAI)',
      modelId: 'gpt-4o-2024-11-20',
      provider: 'openai',
      promptTokens: 0,
      completionTokens: 0,
      totalTokens: 0,
      estimatedCostUsd: 0,
      latencyMs: 18,
      status: 'quota_blocked',
      note: '权限网关拦截：审核专员岗位未授权调用营销话术场景',
    },
    {
      id: 'aiu-14',
      calledAt: '2026-12-24 15:25',
      actorId: 'staff-liu',
      actorName: '刘刚',
      actorDept: '平台总经办',
      scenarioKey: 'credit',
      scenarioTitle: '企业 S / A / B / C 信用等级预评',
      moduleLabel: '06 公司客户',
      modelConfigId: 'llm-deepseek',
      modelBrand: 'DeepSeek (深度求索)',
      modelId: 'deepseek-chat (DeepSeek-V3 / R1)',
      provider: 'deepseek',
      companyId: 'comp-cedar',
      companyName: 'Cedar Metals Corp.',
      promptTokens: 1960,
      completionTokens: 880,
      totalTokens: 2840,
      estimatedCostUsd: 0.0015,
      latencyMs: 345,
      status: 'success',
    },
    {
      id: 'aiu-15',
      calledAt: '2026-12-23 16:40',
      actorId: 'staff-huang',
      actorName: '黄家宝',
      actorDept: '国际业务一部',
      scenarioKey: 'customs_compliance',
      scenarioTitle: '海关进出口提单与环保合规核验',
      moduleLabel: '06 公司客户',
      modelConfigId: 'llm-gemini',
      modelBrand: 'Google Gemini',
      modelId: 'gemini-2.5-pro',
      provider: 'gemini',
      companyId: 'comp-baltic',
      companyName: 'Baltic Scrap Trading Sp. z o.o.',
      promptTokens: 4320,
      completionTokens: 0,
      totalTokens: 4320,
      estimatedCostUsd: 0.0054,
      latencyMs: 3200,
      status: 'failed',
      note: '上游合规代理超时 (HTTP 504)，已触发告警',
    },
    {
      id: 'aiu-16',
      calledAt: '2026-12-22 10:50',
      actorId: 'staff-chen',
      actorName: '陈倩倩',
      actorDept: '国际业务一部',
      scenarioKey: 'backcheck',
      scenarioTitle: '企业工商规模与主营背调',
      moduleLabel: '06 公司客户',
      modelConfigId: 'llm-deepseek',
      modelBrand: 'DeepSeek (深度求索)',
      modelId: 'deepseek-chat (DeepSeek-V3 / R1)',
      provider: 'deepseek',
      companyId: 'comp-northstar',
      companyName: 'Northstar Metal GmbH',
      promptTokens: 1710,
      completionTokens: 1240,
      totalTokens: 2950,
      estimatedCostUsd: 0.0019,
      latencyMs: 375,
      status: 'success',
    },
  ]

  const rolePresets = buildDefaultRolePresets()

  return {
    departments,
    accounts,
    permissions,
    rolePresets,
    personalProfiles,
    llmModels,
    aiBoundary,
    aiTemplates,
    aiUsageLogs,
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
    const raw = window.localStorage.getItem(ADMIN_STORAGE_KEY) || window.localStorage.getItem('sunshine.crm.admin.v3')
    if (!raw) return null
    const parsed = JSON.parse(raw)
    if (!parsed || typeof parsed !== 'object') return null

    const defaults = createInitialAdminState()
    const normalizedDepts = Array.isArray(parsed.departments)
      ? normalizePersistedDepartments(parsed.departments)
      : []
    const rawAccounts: AdminAccountItem[] =
      Array.isArray(parsed.accounts) && parsed.accounts.length
        ? parsed.accounts
        : defaults.accounts
    const persistedProfiles: PersonalAccountProfile[] = Array.isArray(parsed.personalProfiles)
      ? parsed.personalProfiles
      : []

    const resolvedAccounts: AdminAccountItem[] = rawAccounts.map((acc) => {
      const seedAcc = defaults.accounts.find((d) => d.id === acc.id)
      const profMatch = persistedProfiles.find((p) => p && p.accountId === acc.id)
      const fallbackEn =
        (typeof acc.englishName === 'string' && acc.englishName.trim()) ||
        (typeof profMatch?.englishName === 'string' && profMatch.englishName.trim()) ||
        seedAcc?.englishName ||
        SEED_PERSONAL_EXTRAS[acc.id]?.enName ||
        (acc.email?.split('@')[0] || 'Member')
          .replace(/[._-]+/g, ' ')
          .replace(/\b\w/g, (c) => c.toUpperCase())
      return {
        ...acc,
        englishName: fallbackEn,
      }
    })

    const mergedPersonalProfiles: PersonalAccountProfile[] = resolvedAccounts.map((acc) => {
      const base = buildDefaultPersonalProfile(acc)
      const found = persistedProfiles.find((p) => p && p.accountId === acc.id)
      if (!found) return base
      const rawSessions = Array.isArray(found.sessions) && found.sessions.length
        ? found.sessions.filter((s) => s && typeof s.id === 'string' && !s.id.startsWith('sess-cur-'))
        : base.sessions
      const boundMailboxes = (
        Array.isArray(found.boundMailboxes) ? found.boundMailboxes : [
          ...base.boundMailboxes.filter(m => m.isPrimary),
          ...(found.secondaryEmails || []).map(m => ({
            ...m, protocol: 'IMAP/SMTP (SSL)' as const, serverHost: '', lastSyncAt: '未同步',
            lastCheckedAt: '2026-12-25 09:00',
            verified: Boolean(m.verified),
            enabled: m.bindStatus !== 'anomaly',
            bindStatus: m.bindStatus || (m.verified ? 'normal' as const : 'anomaly' as const),
            statusReason: m.statusReason || (m.verified ? '已验证' : '待重新授权'),
          })),
        ]
      ).map((m) => ({
        ...m,
        verified: typeof m.verified === 'boolean' ? m.verified : m.bindStatus === 'normal',
        enabled: typeof m.enabled === 'boolean' ? m.enabled : m.bindStatus === 'normal',
        lastCheckedAt: m.lastCheckedAt || m.lastSyncAt || '2026-12-25 11:00',
      }))
      return {
        ...base,
        ...found,
        englishName: acc.englishName || found.englishName || base.englishName,
        securityPhone:
          typeof found.securityPhone === 'string' && found.securityPhone.trim()
            ? found.securityPhone
            : base.securityPhone,
        securityPhoneVerified:
          typeof found.securityPhoneVerified === 'boolean'
            ? found.securityPhoneVerified
            : base.securityPhoneVerified,
        abnormalLoginSmsGuard:
          typeof found.abnormalLoginSmsGuard === 'boolean' ? found.abnormalLoginSmsGuard : true,
        boundMailboxes,
        totpSecret:
          typeof found.totpSecret === 'string' && found.totpSecret.trim()
            ? found.totpSecret
            : base.totpSecret,
        totpBound: Boolean(found.totpBound),
        failedLoginAttempts:
          typeof found.failedLoginAttempts === 'number' ? found.failedLoginAttempts : 0,
        lockoutUntil: typeof found.lockoutUntil === 'number' ? found.lockoutUntil : null,
        notificationPrefs: {
          ...base.notificationPrefs,
          ...(found.notificationPrefs || {}),
        },
        secondaryEmails: Array.isArray(found.secondaryEmails)
          ? found.secondaryEmails
          : base.secondaryEmails,
        sessions: rawSessions,
      }
    })

    const rawPerms: AccountPermissionProfile[] =
      Array.isArray(parsed.permissions) && parsed.permissions.length
        ? parsed.permissions
        : defaults.permissions
    const mergedPermissions: AccountPermissionProfile[] = resolvedAccounts.map((acc) => {
      const defPerm = buildPermissionProfileForAccount(acc)
      const found = rawPerms.find((p) => p && p.accountId === acc.id)
      if (!found) return defPerm
      const existingL3 = Array.isArray(found.level3Perms) ? found.level3Perms : []
      const normalizedL3: Level3CategoryPerm[] = defPerm.level3Perms.map((dItem) => {
        const hit = existingL3.find((x) => x && x.code === dItem.code)
        if (hit) return { ...dItem, ...hit }
        const legacy = found.modules?.find(mod => mod.moduleId === dItem.moduleId)
        if (existingL3.length || !legacy || dItem.code.startsWith('07-1-') || dItem.code === '07-8-1') return dItem
        return {
          ...dItem, canView: dItem.canView && legacy.canView,
          canCreate: dItem.canCreate && legacy.canCreate, canEdit: dItem.canEdit && legacy.canEdit,
          canAssign: dItem.canAssign && legacy.canAssign, canDelete: dItem.canDelete && legacy.canDelete,
          canImportExport: dItem.canImportExport && (legacy.canImport || legacy.canExport),
        }
      })
      const baseMods = Array.isArray(found.modules) && found.modules.length ? found.modules : defPerm.modules
      return {
        ...defPerm,
        ...found,
        accountName: acc.name,
        level3Perms: normalizedL3,
        modules: syncModulesFromLevel3Perms(baseMods, normalizedL3),
      }
    })

    const rawAiTemplates: AiScenarioTemplate[] = Array.isArray(parsed.aiTemplates)
      ? parsed.aiTemplates
      : []
    const defaultKeys = new Set(defaults.aiTemplates.map((d) => d.key))
    const mergedAiTemplates: AiScenarioTemplate[] = [
      ...defaults.aiTemplates.map((defTpl) => {
        const hit = rawAiTemplates.find((t) => t && t.key === defTpl.key)
        return hit
          ? {
              ...defTpl,
              ...hit,
              moduleLabel: hit.moduleLabel || defTpl.moduleLabel,
              fallbackModelConfigId:
                hit.fallbackModelConfigId !== undefined
                  ? hit.fallbackModelConfigId
                  : defTpl.fallbackModelConfigId,
              temperature:
                typeof hit.temperature === 'number' ? hit.temperature : defTpl.temperature,
              maxTokens:
                typeof hit.maxTokens === 'number' ? hit.maxTokens : defTpl.maxTokens,
              outputLanguage: hit.outputLanguage || defTpl.outputLanguage,
              dailyQuotaPerUser:
                typeof hit.dailyQuotaPerUser === 'number'
                  ? hit.dailyQuotaPerUser
                  : defTpl.dailyQuotaPerUser,
            }
          : defTpl
      }),
      ...rawAiTemplates.filter((t) => t && t.isCustom && !defaultKeys.has(t.key)),
    ]

    return {
      departments: normalizedDepts.length ? normalizedDepts : defaults.departments,
      accounts: resolvedAccounts,
      permissions: mergedPermissions,
      rolePresets: (() => {
        const legacyRemoved = new Set(['preset-manager', 'preset-sales', 'preset-auditor'])
        const cleaned = Array.isArray(parsed.rolePresets)
          ? parsed.rolePresets.filter((p: RolePermissionPreset) => p && !legacyRemoved.has(p.id))
          : []
        if (!cleaned.some((p: RolePermissionPreset) => p.id === 'preset-admin')) {
          cleaned.unshift(...defaults.rolePresets)
        }
        return cleaned.length ? cleaned : defaults.rolePresets
      })(),
      personalProfiles: mergedPersonalProfiles,
      llmModels:
        Array.isArray(parsed.llmModels) && parsed.llmModels.length
          ? parsed.llmModels
          : defaults.llmModels,
      aiBoundary: {
        ...defaults.aiBoundary,
        ...(parsed.aiBoundary && typeof parsed.aiBoundary === 'object' ? parsed.aiBoundary : {}),
      },
      aiTemplates: mergedAiTemplates,
      aiUsageLogs:
        Array.isArray(parsed.aiUsageLogs) && parsed.aiUsageLogs.length
          ? parsed.aiUsageLogs
          : defaults.aiUsageLogs,
      fields:
        Array.isArray(parsed.fields) && parsed.fields.length ? parsed.fields : defaults.fields,
      recycleRules: {
        ...defaults.recycleRules,
        ...(parsed.recycleRules && typeof parsed.recycleRules === 'object'
          ? parsed.recycleRules
          : {}),
        whitelistAccountIds: Array.isArray(parsed.recycleRules?.whitelistAccountIds)
          ? parsed.recycleRules.whitelistAccountIds
          : defaults.recycleRules.whitelistAccountIds,
        customRules: Array.isArray(parsed.recycleRules?.customRules)
          ? parsed.recycleRules.customRules
          : defaults.recycleRules.customRules,
        poolClaimLimit: {
          ...defaults.recycleRules.poolClaimLimit,
          ...(parsed.recycleRules?.poolClaimLimit && typeof parsed.recycleRules.poolClaimLimit === 'object'
            ? parsed.recycleRules.poolClaimLimit
            : {}),
        },
        manualPoolReasonRequired:
          typeof parsed.recycleRules?.manualPoolReasonRequired === 'boolean'
            ? parsed.recycleRules.manualPoolReasonRequired
            : defaults.recycleRules.manualPoolReasonRequired,
        manualPoolReasons: Array.isArray(parsed.recycleRules?.manualPoolReasons) && parsed.recycleRules.manualPoolReasons.length
          ? parsed.recycleRules.manualPoolReasons
          : defaults.recycleRules.manualPoolReasons,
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
        manualBlacklistRecords: Array.isArray(parsed.blacklistPolicy?.manualBlacklistRecords)
          ? parsed.blacklistPolicy.manualBlacklistRecords
          : defaults.blacklistPolicy.manualBlacklistRecords,
        archivedCompanyData:
          parsed.blacklistPolicy?.archivedCompanyData &&
          typeof parsed.blacklistPolicy.archivedCompanyData === 'object'
            ? parsed.blacklistPolicy.archivedCompanyData
            : defaults.blacklistPolicy.archivedCompanyData,
      },
      syncTickets:
        Array.isArray(parsed.syncTickets) && parsed.syncTickets.length
          ? parsed.syncTickets
          : defaults.syncTickets,
      platformOrders:
        Array.isArray(parsed.platformOrders) && parsed.platformOrders.length
          ? parsed.platformOrders
          : defaults.platformOrders,
      auditLogs:
        Array.isArray(parsed.auditLogs) && parsed.auditLogs.length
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
observeOperations(adminState)

// 功能配置是主模型归属的唯一来源，保持旧版模型列表上的反向索引同步。
watch(
  () => [adminState.aiTemplates.map(t => [t.key,t.assignedModelConfigId]), adminState.llmModels.map(m => m.id)],
  () => {
    for (const model of adminState.llmModels) {
      model.isPrimaryFor = adminState.aiTemplates.filter(t => t.assignedModelConfigId === model.id).map(t => t.key)
    }
  },
  { immediate: true }
)

export function canAccountPerform(accountId: string, code: string, action: 'canEdit' | 'canCreate' | 'canAssign' | 'canDelete' | 'canImportExport') {
  if (!canAccountViewLevel3(accountId, code)) return false
  const profile = adminState.permissions.find(item => item.accountId === accountId)
  if (!profile) return false
  if (profile.isSuperAdmin) return true
  const permission = profile.level3Perms.find(row => row.code === code)
  return Boolean(permission?.[action])
}

/**
 * 账号能否访问某个具体三级类目（供 07 模块二级菜单与各子模块权限校验调用）
 */
export function canAccountViewLevel3(accountId: string, level3Code: string): boolean {
  const account = adminState.accounts.find((a) => a.id === accountId)
  if (!account) return false
  if (account.status !== 'active') return false
  if (account.isSuperAdmin || account.role === 'admin') return true
  const profile = adminState.permissions.find((p) => p.accountId === accountId)
  const l3List = profile?.level3Perms?.length
    ? profile.level3Perms
    : buildRoleDefaultLevel3Perms(account.role, false)
  const hit = l3List.find((x) => x.code === level3Code)
  return hit ? hit.canView : false
}

/**
 * 账号能否看到某个一级大模块（供左侧一级导航、全局搜索与路由守卫调用）。
 * 若该一级模块下没有任何可见的三级类目（或模块级查看被关闭），则在账号下不显示该大模块。
 */
export function canAccountViewModule(accountId: string, moduleId: ModuleId): boolean {
  const account = adminState.accounts.find((a) => a.id === accountId)
  if (!account) return false
  if (account.status !== 'active') return false
  if (account.isSuperAdmin || account.role === 'admin') return true
  const profile = adminState.permissions.find((p) => p.accountId === accountId)
  if (profile?.level3Perms?.length) {
    return profile.level3Perms.some((x) => x.moduleId === moduleId && x.canView)
  }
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
      englishName: 'Team Member',
      email: 'member@sunshinescrap.com',
      phone: '138-0013-8899',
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

export function restoreAuthenticatedUserOnBoot() {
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

export function maskPhoneDisplay(phone: string): string {
  const trimmed = (phone || '').trim()
  if (!trimmed) return '未绑定'
  const digits = trimmed.replace(/\D/g, '')
  if (digits.length >= 11) {
    const tail = digits.slice(-4)
    const head = trimmed.startsWith('+') ? `${trimmed.slice(0, 7)}` : digits.slice(0, 3)
    return `${head}****${tail}`
  }
  return trimmed.length > 5 ? `${trimmed.slice(0, 3)}****${trimmed.slice(-2)}` : trimmed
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
  channel: TwoFactorVerifyChannel
  reasonLabel: string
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

interface PendingForgotPasswordTicket {
  resetId: string
  accountId: string
  channel: 'sms' | 'email'
  targetLabel: string
  expectedCode: string
  expiresAt: number
  attempts: number
}

const pendingTwoFactorChallenges = new Map<string, PendingTwoFactorChallenge>()
const pendingPasswordChangeTokens = new Map<string, PendingPasswordChangeToken>()
const pendingForgotPasswordTickets = new Map<string, PendingForgotPasswordTicket>()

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
      channel: TwoFactorVerifyChannel
      reasonLabel: string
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
  actorId?: string
  actorName: string
  actorDept?: string
  actorRole: string
  riskLevel: AuditRiskLevel
  actionType?: OperationActionType
  targetLabel: string
  summary: string
}) {
  adminState.auditLogs.unshift({
    id: `log-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    occurredAt: formatNowTimestamp(),
    actorId: params.actorId,
    actorName: params.actorName,
    actorDept: params.actorDept,
    actorRole: params.actorRole,
    moduleCode: '07 平台管理',
    actionCategory: '账号安全与登录',
    actionType: params.actionType || '登录与会话',
    targetEntity: '员工账号',
    riskLevel: params.riskLevel,
    resultStatus: /失败|锁定|错误|拦截|拒绝/.test(params.summary) ? '已拦截' : '成功',
    targetLabel: params.targetLabel,
    summary: params.summary,
    ipAddress: '192.168.10.18',
    deviceLabel: detectBrowserDeviceLabel(),
  })
}

function finalizeLoginSession(
  acc: AdminAccountItem,
  rememberMe: boolean,
  method: '密码登录' | '测试快捷登录',
  extraAuditNote = ''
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
      location: '中国 · 广东深圳（正阳信息办公网）',
      ipAddress: '192.168.10.18',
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
    actorId: acc.id,
    actorName: acc.name,
    actorDept: acc.department,
    actorRole: acc.roleLabel,
    riskLevel: 'normal',
    targetLabel: `${acc.name} (${acc.staffCode})`,
    summary: `通过【${method}】成功登录 SUNSHINE CRM 平台${extraAuditNote ? `（${extraAuditNote}）` : ''}`,
  })

  return {
    ok: true,
    stage: 'done',
    message: `登录成功，当前登录身份：${acc.name}（${acc.englishName} · ${acc.roleLabel}）`,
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
  simulateAbnormalEnvironment?: boolean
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
      a.name === idInput ||
      a.englishName.toLowerCase() === idInput.toLowerCase()
  )

  if (acc && acc.status !== 'active') {
    writeSystemAuthAuditLog({
      actorId: acc.id,
      actorName: acc.name,
      actorDept: acc.department,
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
        actorId: acc.id,
        actorName: acc.name,
        actorDept: acc.department,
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

  let priorFailedBeforeSuccess = 0

  // 密码登录模式：严格校验密码
  if (method === '密码登录') {
    const prof = acc ? ensurePersonalProfile(acc.id) : null
    if (!acc || !prof || params.password !== prof.passwordPlain) {
      if (acc && prof) {
        prof.failedLoginAttempts = (prof.failedLoginAttempts || 0) + 1
        if (prof.failedLoginAttempts >= LOGIN_MAX_FAILED_ATTEMPTS) {
          prof.lockoutUntil = Date.now() + LOGIN_LOCKOUT_DURATION_MS
          prof.failedLoginAttempts = 0
          writeSystemAuthAuditLog({
            actorId: acc.id,
            actorName: acc.name,
            actorDept: acc.department,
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
          actorId: acc.id,
          actorName: acc.name,
          actorDept: acc.department,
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
    priorFailedBeforeSuccess = prof.failedLoginAttempts || 0
  }

  if (!acc) {
    return {
      ok: false,
      stage: 'error',
      message: '账号或登录密码不正确，请核对后重试。',
    }
  }

  const prof = ensurePersonalProfile(acc.id)

  // 触发条件 1：异常登录环境（异地新设备 / 此前出现过密码试探失败）且已绑定安全手机 -> 强制唤起安全手机短信验证码！
  const hasBoundSecurityPhone = Boolean(prof.securityPhone && prof.securityPhoneVerified)
  const newDevice = prof.sessions.length > 0 &&
    !prof.sessions.some(session => session.deviceLabel === detectBrowserDeviceLabel())
  const isAbnormalTriggered =
    hasBoundSecurityPhone &&
    prof.abnormalLoginSmsGuard &&
    (newDevice || Boolean(params.simulateAbnormalEnvironment) || priorFailedBeforeSuccess >= 1)

  if (isAbnormalTriggered || prof.twoFactorEnabled || (prof.mustChangePassword && hasBoundSecurityPhone)) {
    let channel: TwoFactorVerifyChannel = 'sms'
    let reasonLabel = '安全登录验证'

    if (isAbnormalTriggered) {
      channel = 'sms'
      reasonLabel = newDevice || params.simulateAbnormalEnvironment
        ? '异地 / 新终端异常登录保护'
        : '密码连续试探后异常登录保护'
    } else if (prof.mustChangePassword && hasBoundSecurityPhone) {
      reasonLabel = '修改临时密码验证'
    } else if (prof.twoFactorChannel === 'authenticator' && prof.totpBound) {
      channel = 'authenticator'
    } else if (prof.twoFactorChannel === 'sms' && hasBoundSecurityPhone) {
      channel = 'sms'
    } else {
      channel = 'email'
    }

    const expectedCode =
      channel === 'authenticator'
        ? computeSimulatedTotpCode(prof.totpSecret)
        : String(Math.floor(100000 + Math.random() * 900000))
    const challengeId = `2fa-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`
    const targetLabel =
      channel === 'sms'
        ? maskPhoneDisplay(prof.securityPhone || acc.phone)
        : channel === 'authenticator'
          ? 'TOTP 手机身份验证器'
          : maskEmailAddress(acc.email)

    pendingTwoFactorChallenges.set(challengeId, {
      challengeId,
      accountId: acc.id,
      channel,
      reasonLabel,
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
      reasonLabel,
      targetLabel,
      demoCodeHint: expectedCode,
      accountName: acc.name,
      message:
        channel === 'sms'
          ? `【${reasonLabel}】6 位短信验证码已发往安全手机 ${targetLabel}（5 分钟内有效）`
          : channel === 'authenticator'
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
    if (ch.attempts < 5) {
      writeSystemAuthAuditLog({
        actorId: acc.id, actorName: acc.name, actorDept: acc.department,
        actorRole: acc.roleLabel, riskLevel: 'sensitive', targetLabel: acc.staffCode,
        summary: ch.reasonLabel + '验证码错误',
      })
    }
    if (ch.attempts >= 5) {
      pendingTwoFactorChallenges.delete(params.challengeId)
      writeSystemAuthAuditLog({
        actorId: acc.id,
        actorName: acc.name,
        actorDept: acc.department,
        actorRole: acc.roleLabel,
        riskLevel: 'sensitive',
        targetLabel: `${acc.name} (${acc.staffCode})`,
        summary: `${ch.reasonLabel}连续 5 次验证码输入错误，本次验证挑战已作废`,
      })
      return {
        ok: false,
        stage: 'error',
        message: '验证码错误次数过多，本次验证已失效，请返回重新登录。',
      }
    }
    return {
      ok: false,
      stage: 'error',
      message: '6 位验证码不正确，请核对后重试。',
    }
  }

  pendingTwoFactorChallenges.delete(params.challengeId)
  if (prof.mustChangePassword) {
    return issuePasswordChangeToken(acc, ch.rememberMe, ch.method)
  }
  return finalizeLoginSession(
    acc,
    ch.rememberMe,
    ch.method,
    ch.channel === 'sms' ? `通过安全手机 ${ch.targetLabel} 短信核验（${ch.reasonLabel}）` : ch.reasonLabel
  )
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
  prof.sessions = []
  prof.updatedAt = now
  pendingPasswordChangeTokens.delete(params.resetToken)

  writeSystemAuthAuditLog({
    actorId: acc.id,
    actorName: acc.name,
    actorDept: acc.department,
    actorRole: acc.roleLabel,
    riskLevel: 'sensitive',
    actionType: '修改密码/安全手机',
    targetLabel: `${acc.name} (${acc.staffCode})`,
    summary: '首次登录完成强制修改临时密码，并自动清理历史登录会话',
  })

  return finalizeLoginSession(acc, tk.rememberMe, tk.method)
}

export function requestForgotPasswordCode(params: {
  identifier: string
  channel: 'sms' | 'email'
}):
  | {
      ok: true
      resetId: string
      accountName: string
      accountEmail: string
      channel: 'sms' | 'email'
      targetLabel: string
      demoCodeHint: string
      message: string
    }
  | { ok: false; message: string } {
  const idInput = params.identifier.trim()
  if (!idInput) {
    return { ok: false, message: '请输入需要找回密码的企业邮箱或员工工号。' }
  }
  const acc = adminState.accounts.find(
    (a) =>
      a.email.toLowerCase() === idInput.toLowerCase() ||
      a.staffCode.toLowerCase() === idInput.toLowerCase() ||
      a.name === idInput ||
      a.englishName.toLowerCase() === idInput.toLowerCase()
  )
  if (!acc) {
    writeSystemAuthAuditLog({
      actorName: '匿名访客',
      actorRole: '未认证终端',
      riskLevel: 'sensitive',
      actionType: '修改密码/安全手机',
      targetLabel: idInput,
      summary: `忘记密码拦截：尝试为不存在的账号（${idInput}）申请密码重置验证码`,
    })
    return { ok: false, message: '未找到匹配的员工账号，请核对企业邮箱或工号。' }
  }
  if (acc.status !== 'active') {
    writeSystemAuthAuditLog({
      actorId: acc.id,
      actorName: acc.name,
      actorDept: acc.department,
      actorRole: acc.roleLabel,
      riskLevel: 'sensitive',
      actionType: '修改密码/安全手机',
      targetLabel: `${acc.name} (${acc.staffCode})`,
      summary: '忘记密码拦截：已停用冻结账号尝试自助重置密码',
    })
    return { ok: false, message: `账号「${acc.name}」已被停用冻结，请联系平台管理员恢复启用。` }
  }

  const prof = ensurePersonalProfile(acc.id)
  const phoneVal = (prof.securityPhone || acc.phone || '').trim()
  if (params.channel === 'sms' && (!phoneVal || phoneVal === '-')) {
    return {
      ok: false,
      message: '该账号暂未绑定安全手机号，请切换为「企业邮箱验证码」找回密码。',
    }
  }

  // 清理同一账号旧的未完成找回令牌
  for (const [k, v] of pendingForgotPasswordTickets) {
    if (v.accountId === acc.id) pendingForgotPasswordTickets.delete(k)
  }

  const expectedCode = String(Math.floor(100000 + Math.random() * 900000))
  const resetId = `fpwd-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`
  const targetLabel =
    params.channel === 'sms' ? maskPhoneDisplay(phoneVal) : maskEmailAddress(acc.email)

  pendingForgotPasswordTickets.set(resetId, {
    resetId,
    accountId: acc.id,
    channel: params.channel,
    targetLabel,
    expectedCode,
    expiresAt: Date.now() + VERIFY_CODE_TTL_MS,
    attempts: 0,
  })

  writeSystemAuthAuditLog({
    actorId: acc.id,
    actorName: acc.name,
    actorDept: acc.department,
    actorRole: acc.roleLabel,
    riskLevel: 'sensitive',
    actionType: '修改密码/安全手机',
    targetLabel: `${acc.name} (${acc.staffCode})`,
    summary: `发起忘记密码找回，已向${params.channel === 'sms' ? '安全手机' : '绑定企业邮箱'}（${targetLabel}）发送 6 位重置验证码`,
  })

  return {
    ok: true,
    resetId,
    accountName: acc.name,
    accountEmail: acc.email,
    channel: params.channel,
    targetLabel,
    demoCodeHint: expectedCode,
    message: `6 位密码重置验证码已发往${params.channel === 'sms' ? '安全手机' : '企业邮箱'} ${targetLabel}（5 分钟内有效）`,
  }
}

export function resetPasswordByForgotCode(params: {
  resetId: string
  code: string
  newPassword: string
  confirmPassword: string
}): { ok: boolean; accountEmail?: string; message: string } {
  const tk = pendingForgotPasswordTickets.get(params.resetId)
  if (!tk || Date.now() > tk.expiresAt) {
    pendingForgotPasswordTickets.delete(params.resetId)
    return { ok: false, message: '密码重置验证码已过期（有效期 5 分钟），请重新获取验证码。' }
  }
  const acc = adminState.accounts.find((a) => a.id === tk.accountId)
  if (!acc || acc.status !== 'active') {
    pendingForgotPasswordTickets.delete(params.resetId)
    return { ok: false, message: '账号状态异常或已停用，无法完成密码重置。' }
  }

  if (params.code.trim() !== tk.expectedCode) {
    tk.attempts += 1
    if (tk.attempts >= 5) {
      pendingForgotPasswordTickets.delete(params.resetId)
      writeSystemAuthAuditLog({
        actorId: acc.id,
        actorName: acc.name,
        actorDept: acc.department,
        actorRole: acc.roleLabel,
        riskLevel: 'critical',
        actionType: '修改密码/安全手机',
        targetLabel: `${acc.name} (${acc.staffCode})`,
        summary: '忘记密码重置连续 5 次验证码错误，当前重置令牌已作废',
      })
      return { ok: false, message: '验证码错误次数过多，本次重置已失效，请重新获取验证码。' }
    }
    return { ok: false, message: `6 位验证码不正确，请核对后重试（剩余 ${5 - tk.attempts} 次机会）。` }
  }

  const nextPwd = params.newPassword.trim()
  if (nextPwd.length < 6) {
    return { ok: false, message: '新密码长度不能少于 6 位字符。' }
  }
  if (!/[A-Za-z]/.test(nextPwd) || !/\d/.test(nextPwd)) {
    return { ok: false, message: '为保障账号安全，新密码须同时包含字母与数字。' }
  }
  if (nextPwd !== params.confirmPassword.trim()) {
    return { ok: false, message: '两次输入的新密码不一致，请重新核对。' }
  }

  const prof = ensurePersonalProfile(acc.id)
  if (nextPwd === prof.passwordPlain) {
    return { ok: false, message: '新密码不能与原登录密码相同，请设置新的密码。' }
  }

  const now = formatNowTimestamp()
  prof.passwordPlain = nextPwd
  prof.passwordUpdatedAt = now
  prof.mustChangePassword = false
  prof.failedLoginAttempts = 0
  prof.lockoutUntil = null
  prof.updatedAt = now
  pendingForgotPasswordTickets.delete(params.resetId)
  revokeAccountAllSessions(acc.id)

  writeSystemAuthAuditLog({
    actorId: acc.id,
    actorName: acc.name,
    actorDept: acc.department,
    actorRole: acc.roleLabel,
    riskLevel: 'sensitive',
    actionType: '修改密码/安全手机',
    targetLabel: `${acc.name} (${acc.staffCode})`,
    summary: `通过${tk.channel === 'sms' ? '安全手机短信' : '企业邮箱'}（${tk.targetLabel}）核验完成忘记密码重置，已解除锁定并下线历史会话`,
  })

  return {
    ok: true,
    accountEmail: acc.email,
    message: `账号「${acc.name}」密码重置成功，请使用新密码登录！`,
  }
}

/** 停用、离职或删除账号时，立即吊销该账号全部会话并踢出当前登录态 */
export function revokeAccountAllSessions(accountId: string) {
  for (const [key, challenge] of pendingTwoFactorChallenges) {
    if (challenge.accountId === accountId) pendingTwoFactorChallenges.delete(key)
  }
  for (const [key, token] of pendingPasswordChangeTokens) {
    if (token.accountId === accountId) pendingPasswordChangeTokens.delete(key)
  }
  for (const [key, ticket] of pendingForgotPasswordTickets) {
    if (ticket.accountId === accountId) pendingForgotPasswordTickets.delete(key)
  }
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
  const activeAcc = crmAuthSession.loggedInAccountId
    ? adminState.accounts.find((a) => a.id === crmAuthSession.loggedInAccountId)
    : null
  const actorName = activeAcc?.name || store.currentUser.value.name
  const actorRole = activeAcc?.roleLabel || store.currentUser.value.roleLabel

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
    actorId: activeAcc?.id,
    actorName,
    actorDept: activeAcc?.department,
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

export interface UnifiedAccountEditPatch {
  name: string
  englishName: string
  email: string
  phone: string
  department: string
  groupName: string
  role: UserRole
  roleLabel: string
  avatarDataUrl: string
  avatarTheme: AvatarThemeKey
  avatarText: string
}

/**
 * 统一更新账号与个人资料（供「个人设置 → 编辑」与「账号管理 → 编辑」共用同一套字段落库逻辑）
 */
export function updateUnifiedAccountProfile(
  accountId: string,
  patch: UnifiedAccountEditPatch,
  allowOrgRoleEdit = false,
  verifiedByCode = false
): { ok: boolean; message: string } {
  const store = useCrmStore()
  const target = adminState.accounts.find((a) => a.id === accountId)
  if (!target) return { ok: false, message: '未找到对应员工账号' }
  const actorId = store.currentUser.value.id
  const personalId = crmAuthSession.isLoggedIn ? crmAuthSession.loggedInAccountId : actorId
  const manager = adminState.accounts.find(a => a.id === actorId)
  const canAdminEditMember = Boolean(
    manager?.status === 'active' &&
    (manager.isSuperAdmin || canAccountPerform(actorId, '07-2-2', 'canEdit'))
  )
  const contactChanged =
    patch.email.trim().toLowerCase() !== target.email.toLowerCase() ||
    patch.phone.trim() !== target.phone.trim()
  if (allowOrgRoleEdit
    ? !canAdminEditMember
    : (personalId !== accountId || target.status !== 'active' || (contactChanged && !verifiedByCode))) {
    return { ok: false, message: contactChanged && !allowOrgRoleEdit ? '更换邮箱或手机号需先完成验证码核验' : '当前账号无权执行该修改' }
  }
  const prof = ensurePersonalProfile(target.id)

  const cnName = patch.name.trim()
  const enName = patch.englishName.trim()
  const email = patch.email.trim().toLowerCase()
  const phone = patch.phone.trim()

  if (!cnName || !enName) {
    return { ok: false, message: '请完整填写中文姓名与英文姓名' }
  }
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return { ok: false, message: '请输入格式正确的企业登录邮箱' }
  }
  const digits = phone.replace(/\D/g, '')
  if (!/^\+?[\d ()-]+$/.test(phone) || digits.length < 7 || digits.length > 16) {
    return { ok: false, message: '请输入格式正确的手机号码（7~16 位数字）' }
  }

  const dup = adminState.accounts.find(
    (a) =>
      a.id !== target.id &&
      (a.name === cnName || a.email.toLowerCase() === email)
  )
  if (adminState.personalProfiles.some(p => p.boundMailboxes.some(box =>
    !box.isPrimary && box.email.toLowerCase() === email))) {
    return { ok: false, message: '该邮箱已绑定为其他工作邮箱' }
  }
  if (dup) {
    return { ok: false, message: `中文姓名或登录邮箱已与账号「${dup.name} (${dup.staffCode})」冲突` }
  }

  if (allowOrgRoleEdit && target.id === 'staff-liu' && patch.role !== 'admin') {
    return { ok: false, message: '安全保护：系统最高管理员（刘刚）不可降级角色！' }
  }

  const oldName = target.name
  const oldRole = target.role
  const beforeSnap = `${target.name} (${target.englishName}) · ${target.email} · ${maskPhoneDisplay(target.phone)} · ${target.department} · ${target.roleLabel}`

  target.name = cnName
  target.englishName = enName
  target.email = email
  target.phone = phone

  if (allowOrgRoleEdit) {
    target.department = patch.department || target.department
    target.role = patch.role
    target.roleLabel = patch.roleLabel.trim() || target.roleLabel
    target.isSuperAdmin = target.id === 'staff-liu' ? true : patch.role === 'admin'
  }

  prof.englishName = enName
  prof.avatarDataUrl = patch.avatarDataUrl
  prof.avatarTheme = patch.avatarTheme
  prof.avatarText = (patch.avatarText.trim() || cnName.slice(0, 1)).slice(0, 2)
  // 同步主工作邮箱显示
  const priMb = prof.boundMailboxes.find((m) => m.isPrimary)
  if (priMb) {
    priMb.email = email
  }
  prof.updatedAt = formatNowTimestamp()

  // 中文姓名变更时，事务级级联同步跨模块业务归属
  if (oldName !== cnName) {
    store.state.companies.forEach((c) => {
      if (c.ownerName === oldName) c.ownerName = cnName
      c.deals.forEach((d) => {
        if (d.ownerName === oldName) d.ownerName = cnName
      })
    })
    store.state.leads.forEach((l) => {
      if (l.ownerName === oldName) l.ownerName = cnName
    })
    store.state.tasks.forEach((t) => {
      if (t.ownerName === oldName) t.ownerName = cnName
    })
    store.state.companySegments.forEach((s) => {
      if (s.ownerName === oldName) s.ownerName = cnName
    })
    adminState.departments.forEach((d) => {
      d.leaderNames = d.leaderNames.map((n) => (n === oldName ? cnName : n))
    })
    adminState.platformOrders.forEach((o) => {
      if (o.operatorName === oldName) o.operatorName = cnName
    })
  }

  const permIdx = adminState.permissions.findIndex((p) => p.accountId === target.id)
  if (permIdx >= 0) {
    if (allowOrgRoleEdit && oldRole !== target.role) {
      adminState.permissions[permIdx] = buildPermissionProfileForAccount(target)
    } else {
      adminState.permissions[permIdx].accountName = cnName
      adminState.permissions[permIdx].isSuperAdmin = target.isSuperAdmin
    }
  } else {
    adminState.permissions.push(buildPermissionProfileForAccount(target))
  }

  if (store.currentUser.value.id === target.id) {
    store.currentUser.value = {
      id: target.id,
      name: target.name,
      department: target.department,
      role: target.role,
      roleLabel: target.roleLabel,
    }
  }

  const actor = allowOrgRoleEdit ? store.currentUser.value : target
  adminState.auditLogs.unshift({
    id: `log-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    occurredAt: formatNowTimestamp(),
    actorId: actor.id,
    actorName: actor.name,
    actorDept: actor.department,
    actorRole: actor.roleLabel,
    moduleCode: '07 平台管理',
    actionCategory: '部门与账号管理',
    actionType: '编辑资料',
    targetEntity: '员工账号',
    riskLevel: allowOrgRoleEdit ? 'sensitive' : 'normal',
    resultStatus: '成功',
    targetLabel: `${target.name} / ${target.englishName} (${target.staffCode})`,
    summary: `更新员工账号资料（${target.name} / ${target.englishName} · ${target.department}）`,
    beforeSnapshot: beforeSnap,
    afterSnapshot: `${target.name} (${target.englishName}) · ${target.email} · ${maskPhoneDisplay(target.phone)} · ${target.department} · ${target.roleLabel}`,
    ipAddress: '192.168.10.18',
    deviceLabel: detectBrowserDeviceLabel(),
  })

  store.pushBusEvent('07 平台管理', '全平台账号中心', store.currentUser.value.name, '更新员工资料 ' + cnName)
  return { ok: true, message: `账号「${target.name} (${target.englishName})」资料已保存更新！` }
}

export function useAdminState() {
  const store = useCrmStore()

  function appendAuditLog(params: {
    moduleCode?: string
    actionCategory: AdminAuditLogItem['actionCategory']
    actionType?: OperationActionType
    targetEntity?: OperationTargetEntity
    companyId?: string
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
      actorId: user.id,
      actorName: user.name,
      actorDept: acc?.department || user.department,
      actorRole: acc?.roleLabel || user.roleLabel,
      moduleCode: params.moduleCode || '07 平台管理',
      actionCategory: params.actionCategory,
      actionType: params.actionType,
      targetEntity: params.targetEntity,
      companyId: params.companyId,
      riskLevel: params.riskLevel || 'normal',
      resultStatus: '成功',
      targetLabel: params.targetLabel,
      summary: params.summary,
      beforeSnapshot: params.beforeSnapshot,
      afterSnapshot: params.afterSnapshot,
      ipAddress: '192.168.10.18',
      deviceLabel: detectBrowserDeviceLabel(),
    })
  }

  function isCurrentUserAdmin(): boolean {
    const matched = adminState.accounts.find((a) => a.id === store.currentUser.value.id)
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

  function resetAdminConfigToDefault(options?: {
    includeOrdersAndBlacklist?: boolean
    skipConfirm?: boolean
  }) {
    if (!requireAdminAction('重置平台管理全部配置')) return
    const includeOrdersAndBlacklist = Boolean(options?.includeOrdersAndBlacklist)
    if (
      !options?.skipConfirm &&
      !window.confirm(
        includeOrdersAndBlacklist
          ? '确认将平台管理全部配置、订单与黑名单记录恢复为初始演示基线？操作日志将保留。'
          : '确认重置组织权限、AI 模型、字段与回收规则为默认基线？（会员订单、黑名单记录与操作日志将保留）'
      )
    ) {
      return
    }
    const fresh = createInitialAdminState()
    const removed = new Set(
      adminState.accounts
        .filter((a) => !fresh.accounts.some((x) => x.name === a.name))
        .map((a) => a.name)
    )
    const assigned = [
      ...store.state.leads,
      ...store.state.companySegments,
      ...store.state.companies,
      ...store.state.tasks.filter((t) => t.status !== 'completed'),
      ...store.state.companies.flatMap((c) =>
        c.deals.filter((d) => d.stage !== '赢单开通' && d.stage !== '未成交')
      ),
    ]
    if (assigned.some((item) => item.ownerName && removed.has(item.ownerName))) {
      notifyToast('重置会移除仍持有业务的账号，请先完成交接。', 'warning')
      return
    }
    adminState.departments = fresh.departments
    adminState.accounts = fresh.accounts
    adminState.permissions = fresh.permissions
    adminState.rolePresets = fresh.rolePresets
    adminState.personalProfiles = fresh.personalProfiles
    adminState.llmModels = fresh.llmModels
    adminState.aiBoundary = fresh.aiBoundary
    adminState.aiTemplates = fresh.aiTemplates
    adminState.fields = fresh.fields
    adminState.recycleRules = fresh.recycleRules
    adminState.syncTickets = fresh.syncTickets
    if (includeOrdersAndBlacklist) {
      adminState.blacklistPolicy = fresh.blacklistPolicy
      adminState.platformOrders = fresh.platformOrders
    }
    appendAuditLog({
      actionCategory: '账号权限变更',
      actionType: '系统与AI配置',
      targetEntity: '系统规则',
      riskLevel: 'critical',
      targetLabel: '平台管理配置',
      summary: includeOrdersAndBlacklist
        ? '恢复全部默认配置、账号、订单与黑名单基线（保留操作日志）'
        : '恢复默认系统配置与账号基线（保留会员订单、黑名单记录与操作日志）',
    })

    notifyToast(
      includeOrdersAndBlacklist
        ? '已将【07 平台管理】全部配置、订单与黑名单恢复为演示基线！'
        : '已恢复默认系统配置（会员订单、黑名单记录与操作日志均已保留）！',
      'info'
    )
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
    revokeAccountAllSessions(accountId)
  }

  return {
    adminState,
    appendAuditLog,
    isCurrentUserAdmin,
    requireAdminAction,
    resetAdminConfigToDefault,
    buildRoleDefaultModules,
    buildRoleDefaultLevel3Perms,
    buildDefaultRolePresets,
    syncModulesFromLevel3Perms,
    buildPermissionProfileForAccount,
    ensurePersonalProfile,
    setAccountPasswordByAdmin,
    updateUnifiedAccountProfile,
  }
}
