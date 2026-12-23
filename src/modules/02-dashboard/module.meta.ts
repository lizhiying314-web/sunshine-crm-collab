import type { ModuleMeta } from '../../shared/types'

export const moduleMeta: ModuleMeta = {
  id: '02-dashboard',
  code: '02',
  name: '数据看板',
  owner: '黄家宝',
  ownerRole: '数据看板与指标口径模块',
  status: 'blueprint_ready',
  progressPercent: 15,
  lastUpdated: '2026-12-23',
  summary: '独立分析线索增长、客户跟进质量、会员转化漏斗与团队经营复盘，所有图表支持带筛选条件穿透至线索库或公司客户。',
  handwrittenNotes: [
    '严格执行双计数铁律（PDF P9/P15）：线索按「人」去重统计，公司客户按「家」去重统计（同一公司多联系人或多条逾期只计1家），线索人数绝不能与客户家数相加',
    '总量取统计截止时点，新增量取所选期间首次建档时间',
  ],
  pdfReferencePages: '第 1、3、9、15、21 页',
  sharedDependencies: [
    'useCrmStore().dashboardMetrics',
    'useCrmStore().state.companies',
    'useCrmStore().state.leads',
    'useCrmStore().state.tasks',
    'useCrmStore().navigateToModule',
  ],
  subFeatures: [
    {
      id: '02-1',
      title: '客户总览',
      subtitle: '总线索量(人)、客户总量(家)与待处理',
      tag: 'original',
      rules: [
        '顶部五卡（参考 PDF 第 3 页）：总线索量(人)、客户总量(家·含公海，禁联单列)、在跟进客户量及占比、逾期跟进客户(按公司去重)、未来30天到期付费会员',
      ],
    },
    {
      id: '02-2',
      title: '新增与来源',
      subtitle: '双折线趋势、渠道与跨展会分布',
      tag: 'original',
      rules: [
        '按日/周/月对比新增线索人数与新增公司家数，支持环比上周期；按首次来源（展会/官网/社媒/其他）、国家、品类展示，跨展会重复接触单列',
      ],
    },
    {
      id: '02-3',
      title: '跟进分析',
      subtitle: '五阶段分布与跟进质量',
      tag: 'original',
      rules: [
        '按跟进中、待首联、暂停、已结束、公海横向对比（分母为零显示暂无数据）；核查无下一步客户占比与长期未有效沟通名单',
      ],
    },
    {
      id: '02-4',
      title: '转化与会员',
      subtitle: '注册、认证、体验激活与在期付费',
      tag: 'original',
      rules: [
        '平台注册、认证通过、在期体验、在期付费并列展示（提示同一公司可符合多项状态），按 Basic/Bronze/Silver/Gold/Diamond 区分使用与转化',
      ],
    },
    {
      id: '02-5',
      title: '经营分析（主管周报口径）',
      subtitle: '首次响应、补件率、激活率、转付费与续费率',
      tag: 'suggested_ext',
      rules: [
        '落实 PDF 第 21 页六大经营指标：首次响应及时率、无下一步客户占比、驳回后补件率、体验激活率、体验转付费率、年费续费率（纯赠送不计入续费）',
      ],
    },
    {
      id: '02-6',
      title: '筛选与穿透查明细',
      subtitle: '按多维度对比并直达业务库',
      tag: 'original',
      rules: [
        '支持按日期、团队、负责人、国家、来源、展会筛选；点击如「74家待续签」可直接跳转 06 公司客户进一步筛出久未沟通名单建群',
      ],
    },
  ],
}
