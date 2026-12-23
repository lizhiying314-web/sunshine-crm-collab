import type { ModuleMeta } from '../../shared/types'

export const moduleMeta: ModuleMeta = {
  id: '05-leads',
  code: '05',
  name: '线索库',
  owner: '肖楠',
  ownerRole: '个人线索库与线索客群模块',
  status: 'blueprint_ready',
  progressPercent: 15,
  lastUpdated: '2026-12-23',
  summary: '线索按自然人独立建档管理，分配或认领给销售后仍保留在线索库（「我的线索」跟进未转化客户），支持按人创建线索客群发起注册邀约并一键转化为公司客户联系人。',
  handwrittenNotes: [
    '手写批注重点：线索库设有独立「我的线索」视图 —— 本人认领之后，在「我的线索」中持续跟进尚未转化为公司客户的线索（与 06 客户库的「我的客户」对称，两边分别都有「我的」）',
    '手写框选重点：【线索客群】（■ 本次修订重点）—— 按个人主档去重（同一家公司可保留多位不同联系人），按邮箱去重并剔除已退订/禁联地址后发起注册邀约或批量安排首联',
    '转化为公司客户后：查重选择加入已有公司或新建公司，保留原线索编号，原邮件、聊天、跟进和已约定的回访日期全部继承！',
  ],
  pdfReferencePages: '第 1、4、6、12、15~17 页',
  sharedDependencies: [
    'useCrmStore().state.leads',
    'useCrmStore().state.companies',
    'useCrmStore().upsertSharedTask',
    'useCrmStore().openCompanyDrawer',
  ],
  subFeatures: [
    {
      id: '05-1',
      title: '多渠道采集与归因',
      subtitle: '来源、展会场次与邀请人记录',
      tag: 'original',
      rules: [
        '汇集官网注册、展会名片、公开名录、历史合规表格与社媒询盘；分别记录首次来源、具体场次、邀请人及部门、邀请时间与当前负责人',
      ],
    },
    {
      id: '05-2',
      title: '个人档案与标签（含我的线索）',
      subtitle: '我的线索 / 全部线索 / 线索公海认领',
      tag: 'meeting_note',
      rules: [
        '提供「我的线索（已认领未转化） / 所有线索 / 线索公海」切换；以姓名为标题记录职位、国家、所属公司、电话/邮箱/社媒及资料完整度、新闻订阅与自定义标签',
      ],
    },
    {
      id: '05-3',
      title: '线索客群',
      subtitle: '按人建群、注册邀约与批次追踪',
      tag: 'revision_focus',
      rules: [
        '严格还原 PDF 第 4 页与第 6 页上半部分：组合筛选国家、关注品类、注册状态（如「美国废铜·未注册联系人」），区分动态客群（已注册成员下次刷新自动移出）与固定客群',
        '支持列表勾选另存为固定客群；支持「仅保存 / 注册邀约 / 安排首联」，在「我的客群」追踪命中、实发、送达、退信、有效回复与完成注册人数',
      ],
    },
    {
      id: '05-4',
      title: '分配与认领',
      subtitle: '指定负责人，线索仍保留在库',
      tag: 'original',
      rules: [
        '支持手工分配、按规则分配和公海认领（分配只改变归属进入“我的线索”，记录仍留在线索库）；建立首联待办，转交时保留原负责人与未完成承诺',
      ],
    },
    {
      id: '05-5',
      title: '跟进动态',
      subtitle: '沟通结论与下次日程同步工作台',
      tag: 'original',
      rules: [
        '按全部、跟进记录、往来邮件、即时聊天分类查看；安排下一步任务直接调用 upsertSharedTask 同步至「01 My工作台 → 我的日程」',
      ],
    },
    {
      id: '05-6',
      title: '个人平台动态',
      subtitle: '账号注册、价格浏览与新闻阅读',
      tag: 'original',
      rules: [
        '按个人平台账号查看注册、资料提交、SUNSHINE Leads 发布、每日废料价格浏览与政策新闻订阅记录，及线索操作审计日志',
      ],
    },
    {
      id: '05-7',
      title: '转为公司客户',
      subtitle: '加入已有公司或新建公司 & 完整继承历史',
      tag: 'original',
      rules: [
        '转化前先查重，以任职关系关联至已有公司或新建公司销售档案（认证状态单列），保留原线索编号并完整迁移邮件、会话、跟进及未结回访日程',
      ],
    },
  ],
}
