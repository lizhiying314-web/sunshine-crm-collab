import type { ModuleMeta } from '../../shared/types'

export const moduleMeta: ModuleMeta = {
  id: '07-admin',
  code: '07',
  name: '平台管理',
  owner: '刘刚',
  ownerRole: '组织权限、审核入口与数据同步模块',
  status: 'blueprint_ready',
  progressPercent: 15,
  lastUpdated: '2026-12-23',
  summary: '按岗位配置可见范围与敏感操作留痕，管理 AI 服务字段边界、对接现有平台企业与店铺审核入口、客户归属规则及平台行为数据同步异常监控。',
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
    'useCrmStore().transferCompanyOwner',
  ],
  subFeatures: [
    {
      id: '07-1',
      title: '组织与账号',
      subtitle: '部门岗位、启停与离职一键交接',
      tag: 'original',
      rules: [
        '管理部门、组别、岗位（销售/主管/审核岗/管理员）和员工账号启停；办理离职或调岗交接时将客户、商机、历史业务沟通及未结日程同步转交新负责人并保留原承诺日期',
      ],
    },
    {
      id: '07-2',
      title: '权限管理',
      subtitle: '可见范围、公海脱敏与敏感操作审计',
      tag: 'original',
      rules: [
        '销售看本人和授权公海，主管看本组/本部门，审核岗只看审批资料且禁止认领线索或客户；未认领资料脱敏，客群共享、批量营销、导出、转派和解除禁联分别授权留痕',
      ],
    },
    {
      id: '07-3',
      title: 'AI 服务配置',
      subtitle: '背调、信用评级与跟进话术模型权限',
      tag: 'original',
      rules: [
        '设置 AI 模型接入方式、允许读取的脱敏字段范围、适用岗位与功能开关；分别管理企业背调、S/A/B/C 信用预评与双语跟进建议提示词模板',
      ],
    },
    {
      id: '07-4',
      title: '企业与店铺审核（现有平台联动入口）',
      subtitle: '同步审核结果 & 跳转现有平台审批台',
      tag: 'meeting_note',
      rules: [
        '落实会议手写批注：提供跳转现有 SUNSHINE 平台审核后台的统一入口与待审队列概览（区分企业资质认证与店铺店招/简介/图集视频上线审核，超时或驳回缺件自动通知对应销售）',
      ],
    },
    {
      id: '07-5',
      title: '分配与回收规则（周二早会确认范围）',
      subtitle: '来源展会字典与超期回收豁免',
      tag: 'meeting_note',
      rules: [
        '维护首次来源与展会场次标准字典；若启用回收规则，对在期付费会员、已有明确回访约定或争议中客户须豁免或经主管复核（注意手写 × 标记，建议做成可开关配置）',
      ],
    },
    {
      id: '07-6',
      title: '平台数据同步',
      subtitle: '身份匹配幂等去重 & 同步异常工单',
      tag: 'suggested_ext',
      rules: [
        '用平台账号、企业编号和事件 ID 幂等关联数据（重复推送只记一次，历史补录不触发过期任务）；记录最后同步时间与失败原因，归属冲突转人工核实，异常记录标记 syncStatus = anomaly',
      ],
    },
  ],
}
