import type { ModuleMeta } from '../../shared/types'

export const moduleMeta: ModuleMeta = {
  id: '06-customers',
  code: '06',
  name: '公司客户',
  owner: '李志颖',
  ownerRole: '整体框架底座 & 公司客户模块',
  status: 'completed',
  progressPercent: 100,
  lastUpdated: '2026-12-23',
  summary:
    '从公司主档统一查看所有联系人的业务沟通、SUNSHINE 双市场平台使用、AI 背调信用评估及多期会员续费成果（全团队标杆实现样板）。',
  handwrittenNotes: [
    '客户库设有独立「我的客户」视图：支持在客户库公海直接认领公司，维护客户档案、多联系人关系、会员付费与跟进状态',
    'AI 背调与信用处重点强化「信用评估」（S/A/B/C 级 AI 依据 + 人工确认留痕，且与活跃度、付费意向三者分开看）',
    '企业认证与店铺审核流保留在现有 SUNSHINE 平台后台，本模块独立展示两项状态并提供跳转现有平台审核入口',
  ],
  pdfReferencePages: '第 1、5、6、13、15~20 页',
  sharedDependencies: [
    'useCrmStore().state.companies',
    'useCrmStore().claimCompanyFromPool',
    'useCrmStore().saveCompanySegmentAndExecute',
    'useCrmStore().upsertSharedTask',
    'useCrmStore().confirmCompanyCreditGrade',
  ],
  subFeatures: [
    {
      id: '06-1',
      title: '公司档案与归属（含我的客户认领）',
      subtitle: '客户范围与黑名单',
      tag: 'meeting_note',
      done: true,
      rules: [
        '按权限切换「我的客户 / 所有客户 / 公海客户（一键认领） / 黑名单（整企禁联）」',
        '支持未认证企业先行建立销售档案，企业认证与店铺上线状态各自独立记录',
      ],
    },
    {
      id: '06-2',
      title: '公司客群',
      subtitle: '按公司建群与批次跟踪',
      tag: 'revision_focus',
      done: true,
      rules: [
        '组合筛选国家、企业类型、主营、会员状态、到期日、近30天有效沟通次数，按公司主档去重',
        '区分动态客群与固定客群（支持列表勾选另存为固定客群）；派发回访自动沿用已有未结任务并同步工作台日程',
      ],
    },
    {
      id: '06-3',
      title: '联系人与关联企业',
      subtitle: '多联系人与跨企任职关系',
      tag: 'original',
      done: true,
      rules: [
        '公司内维护多位联系人（保留原线索编号、平台账号、邮箱退订状态及任职起止时间）',
        '集团/母子公司分别独立建档并标注关联关系，历史沟通按发生时身份归档',
      ],
    },
    {
      id: '06-4',
      title: '跟进摘要与统一时间线',
      subtitle: '最近联系 vs 最近有效沟通',
      tag: 'original',
      done: true,
      rules: [
        '顶部固定摘要展示负责人、跟进次数、最近联系时间（单向发出即更新）与最近有效沟通时间（客户实质回复才更新）',
        '统一时间线汇总销售沟通、邮件、会话、平台事件、联系人变更及合并记录',
      ],
    },
    {
      id: '06-5',
      title: '企业平台动态',
      subtitle: '审核跳转、双市场发布与直联',
      tag: 'meeting_note',
      done: true,
      rules: [
        '独立并列展示归属、注册、资料、企业认证、会员、店铺、发布与解锁，顶部列当前周期权益余量',
        '对接 SUNSHINE 官网双市场（SUNSHINE Leads / Supply & Demand Market），提供跳转现有平台审核后台入口；同步异常不误判为未活跃',
      ],
    },
    {
      id: '06-6',
      title: 'AI 背调与信用评估',
      subtitle: '企业背景、S/A/B/C 评级与话术建议',
      tag: 'meeting_note',
      done: true,
      rules: [
        '汇总企业规模、海关进出口提单记录与合规新闻并附依据，支持人工复核确认 S / A / B / C 信用等级',
        '企业信用等级、平台活跃度、付费/续签意向三维度独立分开评估展示',
      ],
    },
    {
      id: '06-7',
      title: '商机与会员周期',
      subtitle: '报价PI、权益交付与续费成果核对',
      tag: 'suggested_ext',
      done: true,
      rules: [
        '跟踪商机五阶段及形式发票 PI；对齐官网五档会员（Basic/Bronze/Silver/Gold/Diamond 定向邀约）',
        '分期记录活动赠送(3M/6M)、特批体验与实付年费，续费前按采购商/供应商核对本周期真实使用成果',
      ],
    },
  ],
}
