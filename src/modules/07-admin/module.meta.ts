import type { ModuleMeta } from '../../shared/types'

export const moduleMeta: ModuleMeta = {
  id: '07-admin',
  code: '07',
  name: '平台管理',
  owner: '刘刚',
  ownerRole: '总经理（组织权限、AI模型、字段规则与操作审计模块）',
  status: 'completed',
  progressPercent: 100,
  lastUpdated: '2026-12-24',
  summary:
    '涵盖平台登录页与个人设置、一级部门与员工账号交接、单账号可见范围与 01~07 模块权限、平台会员订单同步与订单详情页、DeepSeek/ChatGPT/Gemini 多模型接入、线索/公司字段字典、超期移除规则与黑名单设置、现有平台审核入口及全平台操作审计日志。',
  handwrittenNotes: [
    '手写批注拍板 1：「目前审核类的放在自己现在的平台；CRM 做对应的入口」—— 企业认证与店铺上线无需在 CRM 重复造重型审批台，而是同步状态/版本/缺项并提供一键跳转现有 SUNSHINE 后台对应审核页入口',
    '手写批注标记 2：功能树上「◆ 分配与回收规则」旁标有手写 × 记号 —— 周二早会请与团队最终确认该子项是首期暂缓简化（仅保留手工分配/认领字典）还是保留基础到期提醒配置',
    '销售已提醒客户补件、客户已重新提交、审核员已通过申请，是三个截然不同的状态结果，数据同步须分别独立记录（PDF P14）',
  ],
  pdfReferencePages: '第 1、14、18、20 页',
  sharedDependencies: [
    'useCrmStore().staffList',
    'useCrmStore().currentUser',
    'useCrmStore().switchCurrentUser',
    'useCrmStore().state.companies',
    'useCrmStore().state.leads',
    'useCrmStore().state.tasks',
    'useCrmStore().syncVerificationProgress',
    'useCrmStore().openCompanyDrawer',
    'useCrmStore().pushBusEvent',
    'shouldMaskCompanyForUser',
  ],
  subFeatures: [
    {
      id: '07-1',
      title: '账号管理',
      subtitle: '一级部门管理、员工账号启停交接、平台登录页与个人账号设置',
      tag: 'revision_focus',
      done: true,
      rules: [
        '提供平台安全登录页（邮箱/工号密码鉴权、验证码、记住状态与测试环境快捷切换）及个人账号设置（头像上传与配色、主备邮箱验证绑定、联系方式、WhatsApp/LinkedIn/微信等社媒链接、改密与活跃会话管理）',
        '离职和调岗可转交客户、线索、在跟商机、客群和未结日程，保留原承诺日期与历史沟通，离职同步停用账号',
        '包含独立的【账号管理】与【部门管理】双视图：管理一级部门的创建、修改与删除（部门编号与名称分离、支持多名部门负责人、点击部门人数直接查看关联账号），管理员工账号新增、岗位分配、密码重置与账号启停',
      ],
    },
    {
      id: '07-2',
      title: '权限管理',
      subtitle: '单账号可见范围、管理员最高权限与 01~07 模块独立配置',
      tag: 'revision_focus',
      done: true,
      rules: [
        '针对每个账号单独设置数据可见范围与公海脱敏策略；管理员拥有最高权限，导入导出、删除编辑、线索与客户指派、权限修改支持按每个一级功能模块单独设置并审计留痕',
      ],
    },
    {
      id: '07-3',
      title: 'AI 服务配置',
      subtitle: 'DeepSeek / ChatGPT / Gemini 多模型网关与脱敏模板',
      tag: 'revision_focus',
      done: true,
      rules: [
        '支持同时接入多个大语言模型（DeepSeek、ChatGPT、Gemini 及自定义兼容模型），配置脱敏读取字段范围、适用岗位与功能开关，独立管理企业背调、S/A/B/C 信用预评与双语跟进建议提示词模板',
      ],
    },
    {
      id: '07-4',
      title: '字段设置',
      subtitle: '线索与公司客户预设字段、自定义字段与标准字典',
      tag: 'revision_focus',
      done: true,
      rules: [
        '统一管理 05 线索库与 06 公司客户所有录入字段（预设字段 + 自定义扩展字段），支持新增、表单/列表展示隐藏、必填校验、排序、删除及首次来源/展会字典在线维护与表单实时预览',
      ],
    },
    {
      id: '07-5',
      title: '客户规则与黑名单设置',
      subtitle: '线索回总库 / 客户回公海规则 & 独立黑名单风控区',
      tag: 'meeting_note',
      done: true,
      rules: [
        '自定义线索移除回总的线索库、客户移除回公海的超期天数与豁免白名单（含会议手写 × 标记模式开关）；单独设立黑名单风控专区管控整企禁联与管理员授权解封',
      ],
    },
    {
      id: '07-6',
      title: '平台订单同步、审核入口与操作日志管理',
      subtitle: '平台订单同步与详情页、认证三态跳转入口、异常监控 & 审计日志',
      tag: 'meeting_note',
      done: true,
      rules: [
        '同步 SUNSHINE 平台会员订单（公司名、操作人、会员等级、年限、支付方式、订单号、支付状态、PI发票与流水号），提供独立订单详情页核销电汇水单并一键同步写入 06 客户会员周期档案',
        '提供跳转现有 SUNSHINE 审核后台统一入口并独立记录提醒补件/客户重交/审核通过三态及 syncStatus=anomaly 异常工单；全量记录并支持导出平台敏感操作审计日志',
      ],
    },
  ],
}
