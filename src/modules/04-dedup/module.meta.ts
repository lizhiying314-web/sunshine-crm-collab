import type { ModuleMeta } from '../../shared/types'

export const moduleMeta: ModuleMeta = {
  id: '04-dedup',
  code: '04',
  name: '客户查重',
  owner: '吴欣华',
  ownerRole: '客户查重、跨展会识别与黑名单模块',
  status: 'blueprint_ready',
  progressPercent: 15,
  lastUpdated: '2026-12-23',
  summary: '同时跨线索库和公司客户库执行七类查询，先核实是同一自然人还是同一家公司，再决定合并个人、追加联系人或集团独立建档，并统一管控退订与整企禁联。',
  handwrittenNotes: [
    '同一家公司参加两场展会，必须保留两次接触记录，但只有「首次建档」的场次计入净新增公司数（PDF P11）',
    '严格区分「单个邮箱/号码退订」与「整家企业禁联黑名单」；涉及平台欺诈处置须主管复核，解除限制仅限授权管理员操作',
  ],
  pdfReferencePages: '第 1、11、22 页',
  sharedDependencies: [
    'useCrmStore().state.companies',
    'useCrmStore().state.leads',
    'useCrmStore().openCompanyDrawer',
  ],
  subFeatures: [
    {
      id: '04-1',
      title: '七类查询',
      subtitle: '全部、公司名、邮箱、邮箱后缀、姓名、电话、社媒',
      tag: 'original',
      rules: [
        '同时检索 05 线索库与 06 公司客户，按当前角色查看权限显示命中字段、原始首次来源及当前负责人（未认领资料脱敏）',
      ],
    },
    {
      id: '04-2',
      title: '录入与导入查重',
      subtitle: '标准化清洗与分批导入报告',
      tag: 'suggested_ext',
      rules: [
        '标准化公司英文名（去 Ltd/Inc/Corp 尾缀）、官网主域名、邮箱、电话及 WhatsApp 格式；导入报告按批次分列新增、疑似重复、禁联拦截与无效行',
      ],
    },
    {
      id: '04-3',
      title: '重复记录核实',
      subtitle: '区分同一人合并 vs 同公司追加新联系人',
      tag: 'suggested_ext',
      rules: [
        '共用邮箱或同域名仅提示可能关联；同一自然人重复记录可合并，同一公司新联系人追加至该公司名下，母子集团企业须单独建档',
      ],
    },
    {
      id: '04-4',
      title: '跨展会识别',
      subtitle: '追加参展接触历史 & 统计净新增',
      tag: 'suggested_ext',
      rules: [
        '识别老客户后补充新展会场次、时间、现场接待人及新增名片联系人，锁死首次建档来源不变；按场次统计名片总量、重复接触与净新增公司数',
      ],
    },
    {
      id: '04-5',
      title: '合并与纠错',
      subtitle: '主档保留、历史迁移与审计轨迹',
      tag: 'suggested_ext',
      rules: [
        '选择保留主档并逐项核实冲突字段，将原沟通、未结任务与历史来源完整迁移至主档；保留被合并副本原编号（看板计数剔除副本）及操作日志',
      ],
    },
    {
      id: '04-6',
      title: '黑名单拦截',
      subtitle: '个人退订 vs 整企禁联与风控审批',
      tag: 'suggested_ext',
      rules: [
        '在批量导入、客群营销发送及公海认领流转前自动核查拦截；欺诈禁联保留凭证并由主管复核',
      ],
    },
  ],
}
