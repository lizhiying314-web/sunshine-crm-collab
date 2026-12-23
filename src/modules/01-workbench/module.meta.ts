import type { ModuleMeta } from '../../shared/types'

export const moduleMeta: ModuleMeta = {
  id: '01-workbench',
  code: '01',
  name: 'My工作台',
  owner: '陈倩倩',
  ownerRole: 'My工作台与日程模块',
  status: 'blueprint_ready',
  progressPercent: 15,
  lastUpdated: '2026-12-23',
  summary: '在工作台统一安排月历/周历日程、处理今日新增线索、优先响应客户回信、跟进 30 天续签提醒与主管团队异常督办。',
  handwrittenNotes: [
    '「我的日程」为本次修订重点（■）：与线索详情、公司客户详情及客群回访共用同一条任务数据（改期只改原任务，办结后另约才建新任务）',
    '销售发出邮件只更新「最近联系时间」；客户作出实质回复后，才更新「最近有效沟通时间」',
  ],
  pdfReferencePages: '第 1、2、7、8、20 页',
  sharedDependencies: [
    'useCrmStore().state.tasks',
    'useCrmStore().upsertSharedTask',
    'useCrmStore().rescheduleTask',
    'useCrmStore().completeTaskAndOptionalNext',
    'useCrmStore().openCompanyDrawer',
  ],
  subFeatures: [
    {
      id: '01-1',
      title: '我的日程',
      subtitle: '月历、周历与任务列表',
      tag: 'revision_focus',
      rules: [
        '左侧月历/周历标出每天任务数与逾期红点，右侧同步展示选中日期的客户、联系人、时间、来源客群与处理状态（参考 PDF 第 2 页）',
        '支持直接新建、改期（保留原时间与原因）、记录结果并安排下次回访；变更实时同步至 05 线索库与 06 公司客户档案',
      ],
    },
    {
      id: '01-2',
      title: '新增线索',
      subtitle: '今日入库明细与首联安排',
      tag: 'original',
      rules: [
        '点开今日新增人数，按入库时间查看联系人、首次来源与当前负责人',
        '分配或认领后自动生成首次联系任务，未分配线索留给主管指派',
      ],
    },
    {
      id: '01-3',
      title: '新邮件提醒',
      subtitle: '未读邮件与客户回信优先',
      tag: 'original',
      rules: [
        '点开新邮件数查看发件邮箱、客户归属及最近往来；公海客户主动回信优先高亮提醒，自动过滤退信、退订与自动回复',
      ],
    },
    {
      id: '01-4',
      title: '续签到期提醒',
      subtitle: '体验期与付费期分列',
      tag: 'original',
      rules: [
        '按会员类型（体验在期 vs 付费在期）、到期日（未来30天）和负责人筛选，点击直接打开 06 公司客户核对使用成果',
        '体验会员跟进首次付费转正，年费会员跟进续签，已过期客户记录未续原因',
      ],
    },
    {
      id: '01-5',
      title: '团队异常督办',
      subtitle: '逾期、未首联、无计划',
      tag: 'suggested_ext',
      rules: [
        '列出已分配未联系、任务逾期、客户回信未处理、跟进中却无下一步计划的客户',
        '主管视角按责任人和等待时长查看明细，支持一键催办、转派或协助（审核积压交现有平台审核岗）',
      ],
    },
  ],
}
