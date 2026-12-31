import { reactive } from 'vue'
import type { SharedCrmTask, SharedLeadSummary, StaffMember } from '../../shared/types'
import { formatNowTimestamp, notifyToast, pushBusEvent, useCrmStore } from '../../shared/crmSharedStore'
import type {
  LeadEnrichedProfile,
  LeadFilterField,
  LeadSegment,
  LeadSegmentCondition,
  LeadTimelineItem,
} from './leadTypes'

const LOCAL_LEADS_STORAGE_KEY = 'sunshine.leads.module.v1'

const EXTRA_SEED_LEADS: SharedLeadSummary[] = [
  {
    id: 'lead-xiao-1',
    leadCode: 'LD-2026-0435',
    name: 'Marcus Vance',
    companyName: 'Great Lakes Copper LLC',
    title: 'Procurement Director',
    country: '美国',
    interestedMaterial: '废铜 / 紫铜米',
    registerStatus: '未注册',
    source: '展会',
    ownerName: '肖楠',
    mailStatus: '可发送',
    createdAt: '2026-12-20',
  },
  {
    id: 'lead-xiao-2',
    leadCode: 'LD-2026-0438',
    name: 'Elena Rostova',
    companyName: 'Pacific Scrap & Alloy Inc.',
    title: 'VP of Purchasing',
    country: '美国',
    interestedMaterial: '废铜 / 黄铜',
    registerStatus: '未注册',
    source: '公开名录',
    ownerName: '肖楠',
    mailStatus: '可发送',
    createdAt: '2026-12-21',
  },
  {
    id: 'lead-pool-2',
    leadCode: 'LD-2026-0441',
    name: 'David Miller',
    companyName: 'Midwest Brass & Copper Co.',
    title: 'Import Manager',
    country: '美国',
    interestedMaterial: '废铜',
    registerStatus: '未注册',
    source: '公开名录',
    ownerName: null,
    mailStatus: '可发送',
    createdAt: '2026-12-22',
  },
  {
    id: 'lead-pool-3',
    leadCode: 'LD-2026-0444',
    name: 'Kenji Sato',
    companyName: 'Osaka Green Metals K.K.',
    title: 'Senior Trader',
    country: '日本',
    interestedMaterial: '再生铝 / 切片',
    registerStatus: '已注册',
    source: '官网',
    ownerName: null,
    mailStatus: '可发送',
    createdAt: '2026-12-23',
  },
]

const INITIAL_ENRICHED_PROFILES: Record<string, LeadEnrichedProfile> = {
  'lead-evan': {
    leadId: 'lead-evan',
    gender: '男',
    industry: '再生金属回收',
    email: 'evan.lee@cedarmetals.com',
    phone: '+1-404-555-0138',
    whatsapp: '+1-404-555-0138',
    linkedin: 'linkedin.com/in/evan-lee-cedar',
    city: 'Atlanta, GA',
    isriInterest: 'ISRI Barley / Berry No.1 Copper',
    profileCompleteness: 92,
    tags: ['废铜核心买家', 'ISRI展名片', '已转客户'],
    newsSubscribed: true,
    lastContactAt: '2026-12-18 11:20',
    lastEffectiveCommAt: '2026-12-18 14:05',
    attribution: {
      firstSource: '展会',
      campaignOrSession: '2026 ISRI 拉斯维加斯金属回收展 · B2-18 展位',
      inviterName: '李志颖',
      inviterDept: '国际业务一部',
      invitedAt: '2026-11-24 10:30',
    },
    platform: {
      syncStatus: 'normal',
      platformAccount: 'evan.lee@cedarmetals.com',
      registeredAt: '2026-11-26 09:15',
      profileCompleteness: 92,
      leadsPosts: [
        {
          postCode: 'SL-2026-8802',
          direction: 'Buy',
          material: 'No.1 Copper Wire Scrap (Berry)',
          quantity: '200 MT / Month',
          status: 'published',
          updatedAt: '2026-12-10',
        },
      ],
      priceViews: [
        { commodity: 'COMEX / US No.1 Bare Bright Copper', market: '北美废金属日评', viewedAt: '2026-12-22 15:40' },
      ],
      newsSubscriptions: ['美国再生铜出口政策追踪', 'ISRI 废金属标准更新'],
      recentNewsReads: [
        { title: '2027 北美废铜加工与进口关税指引解析', topic: '政策新闻', readAt: '2026-12-21 08:20' },
      ],
    },
    timelines: [
      {
        id: 'lt-evan-1',
        leadId: 'lead-evan',
        occurredAt: '2026-12-18 14:05',
        category: 'follow_up',
        direction: 'inbound_effective',
        actor: '李志颖',
        title: '完成转化前核验并关联至 Cedar Metals Corp.',
        summary: 'Evan 确认月采购量 200 吨，保留原线索编号 LD-2026-0401 迁入公司客户主档。',
      },
    ],
    auditLogs: [
      { id: 'la-evan-1', occurredAt: '2026-11-24 10:30', actor: '李志颖', action: '展会名片建档', detail: '录入 2026 ISRI 展会名片' },
      { id: 'la-evan-2', occurredAt: '2026-11-26 09:15', actor: '系统同步', action: '平台账号注册', detail: '完成官网基础账号注册' },
      { id: 'la-evan-3', occurredAt: '2026-12-01 16:00', actor: '李志颖', action: '转化为公司客户', detail: '关联至 Cedar Metals Corp. (comp-cedar)' },
    ],
  },
  'lead-ava': {
    leadId: 'lead-ava',
    gender: '女',
    industry: '再生金属回收',
    email: 'ava.kim@cedarmetals.com',
    phone: '+1-404-555-0190',
    whatsapp: '+1-404-555-0190',
    city: 'Atlanta, GA',
    isriInterest: 'ISRI Birch / Cliff No.2 Copper',
    profileCompleteness: 68,
    tags: ['同公司多联系人', '已退订营销邮件'],
    newsSubscribed: false,
    lastContactAt: '2026-12-05 09:30',
    lastEffectiveCommAt: null,
    attribution: {
      firstSource: '展会',
      campaignOrSession: '2026 ISRI 拉斯维加斯金属回收展 · 联合名录',
      inviterName: '刘刚',
      inviterDept: '国际业务一部',
      invitedAt: '2026-11-24 14:20',
    },
    platform: {
      syncStatus: 'normal',
      profileCompleteness: 68,
      leadsPosts: [],
      priceViews: [],
      newsSubscriptions: [],
      recentNewsReads: [],
    },
    timelines: [
      {
        id: 'lt-ava-1',
        leadId: 'lead-ava',
        occurredAt: '2026-12-05 09:30',
        category: 'email',
        direction: 'outbound_only',
        actor: '刘刚',
        title: '发送平台注册邀请函（客户退订营销类邮件）',
        summary: '同公司 Evan Lee 已转化，Ava 退订群发营销，后续仅通过电话/WhatsApp 配合跟进。',
      },
    ],
    auditLogs: [
      { id: 'la-ava-1', occurredAt: '2026-11-24 14:20', actor: '刘刚', action: '展会名录导入', detail: '按个人主档独立建档（与 Evan 同司不合并）' },
      { id: 'la-ava-2', occurredAt: '2026-12-06 03:10', actor: '邮件网关', action: '邮箱退订标记', detail: 'mailStatus 更新为「已退订」，自动剔除后续群发' },
    ],
  },
  'lead-leo': {
    leadId: 'lead-leo',
    gender: '男',
    industry: '废金属贸易',
    email: 'leo.cruz@summitcopper.mx',
    phone: '+52-81-5550-2219',
    whatsapp: '+52-81-5550-2219',
    city: 'Monterrey, NL',
    isriInterest: '铜铝水箱 / 废铜线',
    profileCompleteness: 78,
    tags: ['墨西哥买家', '铜铝水箱', '待首联'],
    newsSubscribed: true,
    lastContactAt: '2026-12-20 11:00',
    lastEffectiveCommAt: null,
    attribution: {
      firstSource: '展会',
      campaignOrSession: '2026 拉美再生金属及工业展 · 蒙特雷站',
      inviterName: '陈倩倩',
      inviterDept: '国际业务一部',
      invitedAt: '2026-12-19 15:40',
    },
    platform: {
      syncStatus: 'normal',
      profileCompleteness: 78,
      leadsPosts: [],
      priceViews: [
        { commodity: 'Latin America Copper Radiator Scrap', market: '拉美废金属日报', viewedAt: '2026-12-21 19:20' },
      ],
      newsSubscriptions: ['拉美铜铝水箱进口清关动态'],
      recentNewsReads: [],
    },
    timelines: [
      {
        id: 'lt-leo-1',
        leadId: 'lead-leo',
        occurredAt: '2026-12-20 11:00',
        category: 'email',
        direction: 'outbound_only',
        actor: '陈倩倩',
        title: '发送展会后首封注册邀请与供需匹配说明',
        summary: '已发出双语欢迎邮件，附带 3 家美国废铜供应商样品清单，待客户回复。',
        nextPlan: '12-24 14:30 WhatsApp 电话跟进首联',
      },
    ],
    auditLogs: [
      { id: 'la-leo-1', occurredAt: '2026-12-19 15:40', actor: '陈倩倩', action: '展会名片采集', detail: '归入陈倩倩「我的线索」' },
    ],
  },
  'lead-mia': {
    leadId: 'lead-mia',
    gender: '女',
    industry: '废铜加工冶炼',
    email: 'mia.chen@pacificwirescrap.com',
    phone: '+1-310-555-0164',
    whatsapp: '+1-310-555-0164',
    linkedin: 'linkedin.com/in/mia-chen-scrap',
    city: 'Los Angeles, CA',
    isriInterest: '废紫铜米 / Granulated Copper',
    profileCompleteness: 84,
    tags: ['美国西海岸', '废紫铜米', '高意向'],
    newsSubscribed: true,
    lastContactAt: '2026-12-21 10:15',
    lastEffectiveCommAt: '2026-12-21 16:40',
    attribution: {
      firstSource: '官网',
      campaignOrSession: 'SUNSHINE 官网注册转化落地页（Google Ads - Copper Granules）',
      inviterName: '陈倩倩',
      inviterDept: '国际业务一部',
      invitedAt: '2026-12-19 11:05',
    },
    platform: {
      syncStatus: 'normal',
      profileCompleteness: 84,
      leadsPosts: [],
      priceViews: [
        { commodity: 'US West Coast Copper Granules 99%', market: '北美废铜日评', viewedAt: '2026-12-22 11:10' },
      ],
      newsSubscriptions: ['洛杉矶/长滩港废料集装箱运价', '每日废铜价格'],
      recentNewsReads: [
        { title: '美西港口再生金属出口舱位周报', topic: '物流行情', readAt: '2026-12-22 11:18' },
      ],
    },
    timelines: [
      {
        id: 'lt-mia-1',
        leadId: 'lead-mia',
        occurredAt: '2026-12-21 16:40',
        category: 'chat',
        direction: 'inbound_effective',
        actor: '陈倩倩',
        title: 'WhatsApp 有效沟通：确认月均紫铜米采购需求 120 MT',
        summary: 'Mia 回复本周五前提交公司营业信息完成官网注册，并希望比对东亚与中东买家报价。',
        nextPlan: '跟进完成官网注册并转为公司客户',
      },
    ],
    auditLogs: [
      { id: 'la-mia-1', occurredAt: '2026-12-19 11:05', actor: '官网表单', action: '自动采集线索', detail: '按归因规则分配给陈倩倩' },
    ],
  },
  'lead-pool-1': {
    leadId: 'lead-pool-1',
    gender: '男',
    industry: '再生铝冶炼',
    email: 'c.mendez@recicladosmty.mx',
    phone: '+52-81-5550-8831',
    whatsapp: '+52-81-5550-8831',
    city: 'Monterrey, NL',
    isriInterest: '再生铝锭 / ADC12',
    profileCompleteness: 62,
    tags: ['线索公海', '社媒询盘', '再生铝'],
    newsSubscribed: false,
    lastContactAt: null,
    lastEffectiveCommAt: null,
    attribution: {
      firstSource: '社媒',
      campaignOrSession: 'LinkedIn 再生铝专场推文询盘',
      inviterName: '社媒运营组',
      inviterDept: '市场运营部',
      invitedAt: '2026-12-22 09:20',
    },
    platform: {
      syncStatus: 'normal',
      profileCompleteness: 62,
      leadsPosts: [],
      priceViews: [],
      newsSubscriptions: [],
      recentNewsReads: [],
    },
    timelines: [],
    auditLogs: [
      { id: 'la-pool1-1', occurredAt: '2026-12-22 09:20', actor: '社媒运营组', action: '入库至线索公海', detail: '等待业务员认领跟进' },
    ],
  },
  'lead-xiao-1': {
    leadId: 'lead-xiao-1',
    gender: '男',
    industry: '废金属贸易',
    email: 'm.vance@greatlakescopper.com',
    phone: '+1-312-555-0188',
    whatsapp: '+1-312-555-0188',
    linkedin: 'linkedin.com/in/marcus-vance-glc',
    city: 'Chicago, IL',
    isriInterest: 'ISRI Berry / Candy / 紫铜米',
    profileCompleteness: 86,
    tags: ['美国废铜', 'ISRI名片', '重点邀约注册'],
    newsSubscribed: true,
    lastContactAt: '2026-12-21 15:10',
    lastEffectiveCommAt: '2026-12-22 09:40',
    attribution: {
      firstSource: '展会',
      campaignOrSession: '2026 北美再生金属冬季交流会 · 芝加哥站',
      inviterName: '肖楠',
      inviterDept: '国际业务一部',
      invitedAt: '2026-12-20 14:15',
    },
    platform: {
      syncStatus: 'normal',
      profileCompleteness: 86,
      leadsPosts: [],
      priceViews: [
        { commodity: 'Midwest No.1 Bare Bright Copper', market: '北美废铜日评', viewedAt: '2026-12-22 10:05' },
      ],
      newsSubscriptions: ['北美废铜价格日报', '合规出口清关指南'],
      recentNewsReads: [
        { title: '2026 Q4 北美废铜加工企业采购趋势报告', topic: '行业报告', readAt: '2026-12-22 10:12' },
      ],
    },
    timelines: [
      {
        id: 'lt-x1-1',
        leadId: 'lead-xiao-1',
        occurredAt: '2026-12-22 09:40',
        category: 'follow_up',
        direction: 'inbound_effective',
        actor: '肖楠',
        title: '电话有效沟通：对 SUNSHINE Leads 废铜求购快讯感兴趣',
        summary: 'Marcus 表示节后第一周安排采购专员测试注册 SUNSHINE 官网，希望先看 2 份真实供货报价单。',
        nextPlan: '发送注册邀请链接并跟进首条求购发布',
      },
    ],
    auditLogs: [
      { id: 'la-x1-1', occurredAt: '2026-12-20 14:15', actor: '肖楠', action: '展会名片录入', detail: '归入肖楠「我的线索」' },
    ],
  },
  'lead-xiao-2': {
    leadId: 'lead-xiao-2',
    gender: '女',
    industry: '再生金属回收',
    email: 'elena.r@pacificscrapalloy.com',
    phone: '+1-206-555-0142',
    whatsapp: '+1-206-555-0142',
    city: 'Seattle, WA',
    isriInterest: '废铜 / 黄铜 Honey',
    profileCompleteness: 74,
    tags: ['美国废铜', '公开名录', '待注册邀约'],
    newsSubscribed: true,
    lastContactAt: '2026-12-21 17:30',
    lastEffectiveCommAt: null,
    attribution: {
      firstSource: '公开名录',
      campaignOrSession: '美国 ISRI 会员公开名录 · 西雅图批次',
      inviterName: '肖楠',
      inviterDept: '国际业务一部',
      invitedAt: '2026-12-21 10:00',
    },
    platform: {
      syncStatus: 'normal',
      profileCompleteness: 74,
      leadsPosts: [],
      priceViews: [],
      newsSubscriptions: ['Daily Scrap Copper Prices'],
      recentNewsReads: [],
    },
    timelines: [
      {
        id: 'lt-x2-1',
        leadId: 'lead-xiao-2',
        occurredAt: '2026-12-21 17:30',
        category: 'email',
        direction: 'outbound_only',
        actor: '肖楠',
        title: '发送黄铜/废铜行情订阅与注册邀请邮件',
        summary: '已成功投递至 elena.r@pacificscrapalloy.com，尚未收到回复。',
      },
    ],
    auditLogs: [
      { id: 'la-x2-1', occurredAt: '2026-12-21 10:00', actor: '肖楠', action: '公开名录建档', detail: '归入肖楠「我的线索」' },
    ],
  },
  'lead-pool-2': {
    leadId: 'lead-pool-2',
    gender: '男',
    industry: '拆解加工厂',
    email: 'dmiller@midwestbrass.com',
    phone: '+1-216-555-0199',
    city: 'Cleveland, OH',
    isriInterest: '废铜 / 电机铜线',
    profileCompleteness: 65,
    tags: ['线索公海', '美国废铜', '历史合规表格'],
    newsSubscribed: false,
    lastContactAt: null,
    lastEffectiveCommAt: null,
    attribution: {
      firstSource: '历史合规表格',
      campaignOrSession: '2025-2026 北美废金属合规采购商历史汇总表',
      inviterName: '市场数据部',
      inviterDept: '数据运营组',
      invitedAt: '2026-12-22 11:00',
    },
    platform: {
      syncStatus: 'normal',
      profileCompleteness: 65,
      leadsPosts: [],
      priceViews: [],
      newsSubscriptions: [],
      recentNewsReads: [],
    },
    timelines: [],
    auditLogs: [
      { id: 'la-pool2-1', occurredAt: '2026-12-22 11:00', actor: '市场数据部', action: '合规表格导入公海', detail: '去重校验通过，等待认领' },
    ],
  },
  'lead-pool-3': {
    leadId: 'lead-pool-3',
    gender: '男',
    industry: '再生塑料与金属贸易',
    email: 'k.sato@osakagreenmetals.jp',
    phone: '+81-6-5550-3321',
    city: 'Osaka',
    isriInterest: '再生铝 / PET 切片',
    profileCompleteness: 80,
    tags: ['线索公海', '日本贸易商', '官网已注册'],
    newsSubscribed: true,
    lastContactAt: null,
    lastEffectiveCommAt: null,
    attribution: {
      firstSource: '官网',
      campaignOrSession: 'SUNSHINE 官网自然注册（日区入口）',
      inviterName: '官网自助注册',
      inviterDept: '平台前台',
      invitedAt: '2026-12-23 08:45',
    },
    platform: {
      syncStatus: 'anomaly',
      platformAccount: 'k.sato@osakagreenmetals.jp',
      registeredAt: '2026-12-23 08:45',
      profileCompleteness: 80,
      leadsPosts: [
        {
          postCode: 'SL-2026-8905',
          direction: 'Buy',
          material: '6063 Aluminum Extrusion Scrap',
          quantity: '150 MT / Month',
          status: 'published',
          updatedAt: '2026-12-23',
        },
      ],
      priceViews: [],
      newsSubscriptions: ['东亚再生铝到港价'],
      recentNewsReads: [],
    },
    timelines: [],
    auditLogs: [
      { id: 'la-pool3-1', occurredAt: '2026-12-23 08:45', actor: '官网注册', action: '自主注册入库', detail: '同步异常保护标记(anomaly)：价格浏览日志延迟同步中，不误判为未活跃' },
    ],
  },
}

const INITIAL_LEAD_SEGMENTS: LeadSegment[] = [
  {
    id: 'lseg-us-copper-unreg',
    name: '美国废铜 · 未注册联系人（注册邀约重点）',
    segmentType: 'dynamic',
    matchLogic: 'all',
    conditions: [
      { id: 'lc-1', field: 'country', operator: 'equals', value: '美国' },
      { id: 'lc-2', field: 'interestedMaterial', operator: 'contains', value: '废铜' },
      { id: 'lc-3', field: 'registerStatus', operator: 'equals', value: '未注册' },
    ],
    staticLeadIds: [],
    visibility: '授权团队',
    ownerName: '肖楠',
    createdAt: '2026-12-21 14:20',
    updatedAt: '2026-12-22 10:00',
    batches: [
      {
        batchId: 'LBATCH-261221',
        executedAt: '2026-12-21 16:00',
        actionType: '注册邀约邮件',
        matchedCount: 5,
        dedupedDeliverableCount: 4,
        sentCount: 4,
        deliveredCount: 4,
        bouncedCount: 0,
        repliedCount: 2,
        registeredCount: 1,
        newTasksCreated: 0,
        reusedTasksCount: 0,
        snapshotLeadIds: ['lead-ava', 'lead-mia', 'lead-xiao-1', 'lead-xiao-2', 'lead-pool-2'],
        nextAdvice: '已按邮箱去重并剔除 Ava Kim（已退订），实发 4 封注册邀约；已有 2 人回复、1 人进入注册流程。',
      },
    ],
  },
  {
    id: 'lseg-expo-2026',
    name: '2026 展会未转化名片 · 首联固定快照',
    segmentType: 'static',
    matchLogic: 'all',
    conditions: [
      { id: 'lc-4', field: 'source', operator: 'equals', value: '展会' },
    ],
    staticLeadIds: ['lead-leo', 'lead-xiao-1'],
    visibility: '本人可见',
    ownerName: '肖楠',
    createdAt: '2026-12-22 09:30',
    updatedAt: '2026-12-22 09:30',
    batches: [
      {
        batchId: 'LBATCH-261222',
        executedAt: '2026-12-22 09:35',
        actionType: '批量安排首联',
        matchedCount: 2,
        dedupedDeliverableCount: 2,
        sentCount: 0,
        deliveredCount: 0,
        bouncedCount: 0,
        repliedCount: 1,
        registeredCount: 0,
        newTasksCreated: 2,
        reusedTasksCount: 0,
        snapshotLeadIds: ['lead-leo', 'lead-xiao-1'],
        nextAdvice: '已为 2 位展会未转化联系人建立「线索首联」日程并同步至 My工作台。',
      },
    ],
  },
]

interface LocalLeadsPersistedState {
  profiles: Record<string, LeadEnrichedProfile>
  segments: LeadSegment[]
}

function loadLocalLeadsState(): LocalLeadsPersistedState {
  if (typeof window !== 'undefined') {
    try {
      const raw = window.localStorage.getItem(LOCAL_LEADS_STORAGE_KEY)
      if (raw) {
        const parsed = JSON.parse(raw) as LocalLeadsPersistedState
        if (parsed && parsed.profiles && Array.isArray(parsed.segments)) {
          return parsed
        }
      }
    } catch {
      // ignore
    }
  }
  return {
    profiles: JSON.parse(JSON.stringify(INITIAL_ENRICHED_PROFILES)),
    segments: JSON.parse(JSON.stringify(INITIAL_LEAD_SEGMENTS)),
  }
}

const localState = reactive<LocalLeadsPersistedState>(loadLocalLeadsState())

function saveLocalState() {
  if (typeof window === 'undefined') return
  try {
    window.localStorage.setItem(LOCAL_LEADS_STORAGE_KEY, JSON.stringify(localState))
  } catch {
    // ignore
  }
}

export function getDynamicDateOffset(daysOffset = 0): string {
  const d = new Date()
  d.setDate(d.getDate() + daysOffset)
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

function computeLeadCompleteness(lead: {
  name: string
  companyName: string
  title: string
  country: string
  email: string
  phone: string
  whatsapp?: string
  linkedin?: string
  city?: string
  industry?: string
  gender?: string
}): number {
  let score = 35
  if (lead.name.trim()) score += 5
  if (lead.companyName.trim()) score += 5
  if (lead.title.trim()) score += 5
  if (lead.email.trim()) score += 15
  if (lead.phone.trim()) score += 12
  if (lead.whatsapp?.trim()) score += 7
  if (lead.linkedin?.trim()) score += 7
  if (lead.city && lead.city.trim() && lead.city.trim() !== '-') score += 3
  if (lead.industry && lead.industry.trim()) score += 3
  if (lead.gender && lead.gender !== '未知') score += 3
  return Math.min(100, score)
}

let initialized = false

export function useLeadsModuleStore() {
  const crm = useCrmStore()

  if (!initialized) {
    initialized = true
    EXTRA_SEED_LEADS.forEach((seed) => {
      if (!crm.state.leads.some((l) => l.id === seed.id)) {
        crm.state.leads.push({ ...seed })
      }
    })
  }

  function getLeadProfile(lead: SharedLeadSummary): LeadEnrichedProfile {
    if (!localState.profiles[lead.id]) {
      localState.profiles[lead.id] = {
        leadId: lead.id,
        gender: '未知',
        industry: '再生金属回收',
        email: `${lead.name.toLowerCase().replace(/\s+/g, '.')}@example-scrap.com`,
        phone: '+1-555-0100',
        city: '-',
        profileCompleteness: 60,
        tags: [lead.source, lead.interestedMaterial],
        newsSubscribed: false,
        lastContactAt: null,
        lastEffectiveCommAt: null,
        attribution: {
          firstSource: lead.source,
          campaignOrSession: `${lead.source}渠道采集`,
          inviterName: lead.ownerName || '市场采集组',
          inviterDept: '国际业务一部',
          invitedAt: `${lead.createdAt} 10:00`,
        },
        platform: {
          syncStatus: 'normal',
          profileCompleteness: 60,
          leadsPosts: [],
          priceViews: [],
          newsSubscriptions: [],
          recentNewsReads: [],
        },
        timelines: [],
        auditLogs: [
          {
            id: `la-${Date.now()}`,
            occurredAt: `${lead.createdAt} 10:00`,
            actor: lead.ownerName || '系统',
            action: '建档入库',
            detail: `通过${lead.source}入库`,
          },
        ],
      }
      saveLocalState()
    } else {
      const p = localState.profiles[lead.id]
      if (!p.gender) p.gender = '未知'
      if (!p.industry) p.industry = '再生金属回收'
    }
    return localState.profiles[lead.id]
  }

  function shouldMaskLeadForUser(lead: SharedLeadSummary, user: StaffMember): boolean {
    if (user.role === 'admin' || user.role === 'manager' || user.role === 'auditor') return false
    return lead.ownerName !== user.name
  }

  function canEditLeadForUser(lead: SharedLeadSummary, user: StaffMember): boolean {
    if (user.role === 'auditor') return false
    if (user.role === 'admin' || user.role === 'manager') return true
    return lead.ownerName === user.name
  }

  // 严格 RBAC：普通销售仅可转交/转化本人名下线索；主管/管理员可操作全部与公海线索；审核岗只读
  function canAssignOrConvertLeadForUser(lead: SharedLeadSummary, user: StaffMember): boolean {
    if (user.role === 'auditor') return false
    if (user.role === 'admin' || user.role === 'manager') return true
    return lead.ownerName === user.name
  }

  function isCompanyBlacklisted(companyName: string): boolean {
    const lower = companyName.trim().toLowerCase()
    return crm.state.companies.some((c) => c.isBlacklisted && c.name.toLowerCase() === lower)
  }

  function evalTextOp(raw: string, operator: LeadSegmentCondition['operator'], target: string): boolean {
    const a = (raw || '').trim().toLowerCase()
    const b = (target || '').trim().toLowerCase()
    if (operator === 'is_empty') return !a || a === '-' || a === '未知'
    if (operator === 'not_equals') return a !== b
    if (operator === 'contains') return a.includes(b)
    return a === b
  }

  function matchLeadCondition(lead: SharedLeadSummary, cond: LeadSegmentCondition): boolean {
    const profile = getLeadProfile(lead)
    switch (cond.field as LeadFilterField) {
      case 'country':
        return evalTextOp(lead.country, cond.operator, cond.value)
      case 'interestedMaterial':
        return evalTextOp(lead.interestedMaterial, cond.operator, cond.value)
      case 'registerStatus':
        return evalTextOp(lead.registerStatus, cond.operator, cond.value)
      case 'source':
        return evalTextOp(profile.attribution.firstSource, cond.operator, cond.value)
      case 'mailStatus':
        return evalTextOp(lead.mailStatus, cond.operator, cond.value)
      case 'title':
        return evalTextOp(lead.title, cond.operator, cond.value)
      case 'campaignOrSession':
        return evalTextOp(profile.attribution.campaignOrSession, cond.operator, cond.value)
      case 'industry':
        return evalTextOp(profile.industry, cond.operator, cond.value)
      case 'newsSubscribed': {
        const subText = profile.newsSubscribed ? '已订阅' : '未订阅'
        return evalTextOp(subText, cond.operator, cond.value)
      }
      case 'tag': {
        if (cond.operator === 'is_empty') return profile.tags.length === 0
        const q = cond.value.trim().toLowerCase()
        const hasMatch = profile.tags.some((t) =>
          cond.operator === 'contains' ? t.toLowerCase().includes(q) : t.toLowerCase() === q
        )
        return cond.operator === 'not_equals' ? !hasMatch : hasMatch
      }
      case 'ownerScope': {
        let hit = true
        if (cond.value === 'mine') hit = lead.ownerName === crm.currentUser.value.name && !lead.convertedCompanyId
        else if (cond.value === 'pool') hit = lead.ownerName === null && !lead.convertedCompanyId
        else if (cond.value === 'unconverted') hit = !lead.convertedCompanyId
        return cond.operator === 'not_equals' ? !hit : hit
      }
      default:
        return true
    }
  }

  function evaluateLeadSegment(conditions: LeadSegmentCondition[], matchLogic: 'all' | 'any'): SharedLeadSummary[] {
    return crm.state.leads.filter((lead) => {
      if (conditions.length === 0) return true
      return matchLogic === 'all'
        ? conditions.every((c) => matchLeadCondition(lead, c))
        : conditions.some((c) => matchLeadCondition(lead, c))
    })
  }

  function claimLeadFromPool(leadId: string) {
    if (crm.currentUser.value.role === 'auditor') {
      notifyToast('权限拦截：审核岗仅查阅审批，不可认领公海线索', 'warning')
      return
    }
    const lead = crm.state.leads.find((l) => l.id === leadId)
    if (!lead) return
    if (isCompanyBlacklisted(lead.companyName)) {
      notifyToast(`黑名单拦截：关联企业「${lead.companyName}」已被整企禁联，不可认领！`, 'warning')
      return
    }
    lead.ownerName = crm.currentUser.value.name
    const profile = getLeadProfile(lead)
    const nowStr = formatNowTimestamp()
    profile.auditLogs.unshift({
      id: `la-${Date.now()}`,
      occurredAt: nowStr,
      actor: crm.currentUser.value.name,
      action: '公海认领',
      detail: `认领归入「我的线索」，记录仍保留在线索库，等待跟进转化`,
    })
    profile.timelines.unshift({
      id: `lt-${Date.now()}`,
      leadId: lead.id,
      occurredAt: nowStr,
      category: 'system',
      direction: 'system',
      actor: crm.currentUser.value.name,
      title: `从线索公海认领进入「我的线索」`,
      summary: `${crm.currentUser.value.name} 已认领该线索，联系方式解除脱敏并自动建立首联待办。`,
    })

    crm.upsertSharedTask({
      targetType: 'lead',
      targetId: lead.id,
      targetName: `${lead.name} (${lead.companyName})`,
      contactName: lead.name,
      taskCategory: '线索首联',
      title: `线索首联：联系 ${lead.name} 核实${lead.interestedMaterial}需求`,
      dueDate: getDynamicDateOffset(1),
      dueTime: '15:00',
      ownerName: crm.currentUser.value.name,
      note: `从 05 线索公海认领自动生成首联待办（线索编号 ${lead.leadCode}）`,
    })

    saveLocalState()
    pushBusEvent('05 线索库', '01 My工作台', crm.currentUser.value.name, `认领公海线索「${lead.name}」至我的线索，并同步首联日程`)
    notifyToast(`已认领「${lead.name}」至【我的线索】，首联待办已同步至 My工作台！`)
  }

  function assignOrTransferLead(leadId: string, newOwnerName: string, reason: string) {
    const lead = crm.state.leads.find((l) => l.id === leadId)
    if (!lead) return
    if (!canAssignOrConvertLeadForUser(lead, crm.currentUser.value)) {
      notifyToast('权限拦截：仅本人名下线索或主管/管理员可执行分配与转交', 'warning')
      return
    }
    const oldOwner = lead.ownerName || '线索公海'
    lead.ownerName = newOwnerName
    const nowStr = formatNowTimestamp()

    let movedTasks = 0
    crm.state.tasks.forEach((t) => {
      if (t.targetType === 'lead' && t.targetId === leadId && t.status !== 'completed') {
        t.ownerName = newOwnerName
        t.note = `${t.note} [线索转交：原负责人 ${oldOwner} → ${newOwnerName}，原因：${reason || '工作分配'}]`
        movedTasks += 1
      }
    })

    if (movedTasks === 0 && !lead.convertedCompanyId) {
      crm.upsertSharedTask({
        targetType: 'lead',
        targetId: lead.id,
        targetName: `${lead.name} (${lead.companyName})`,
        contactName: lead.name,
        taskCategory: '线索首联',
        title: `分配首联：跟进 ${lead.name}（${lead.interestedMaterial}）`,
        dueDate: getDynamicDateOffset(1),
        dueTime: '16:00',
        ownerName: newOwnerName,
        note: `由 ${crm.currentUser.value.name} 分配给 ${newOwnerName}，保留在线索库中`,
      })
    }

    const profile = getLeadProfile(lead)
    profile.timelines.unshift({
      id: `lt-${Date.now()}`,
      leadId: lead.id,
      occurredAt: nowStr,
      category: 'system',
      direction: 'system',
      actor: crm.currentUser.value.name,
      title: `线索分配 / 转交：${oldOwner} → ${newOwnerName}`,
      summary: `原因：${reason || '手工指定分配'}。记录仍保留在线索库，已同步移交 ${movedTasks} 条未结承诺待办。`,
    })
    profile.auditLogs.unshift({
      id: `la-${Date.now()}`,
      occurredAt: nowStr,
      actor: crm.currentUser.value.name,
      action: '分配/转交负责人',
      detail: `${oldOwner} → ${newOwnerName}（移交未结待办 ${movedTasks} 项）`,
    })

    saveLocalState()
    pushBusEvent('05 线索库', '01 My工作台', crm.currentUser.value.name, `将线索「${lead.name}」分配给 ${newOwnerName}（同步移交 ${movedTasks} 条未结待办）`)
    notifyToast(`已将「${lead.name}」分配给 ${newOwnerName}（线索仍保留在库，未结待办同步移交）！`)
  }

  function autoAssignLeadByRule(leadId: string) {
    const lead = crm.state.leads.find((l) => l.id === leadId)
    if (!lead) return
    const assignee =
      lead.country === '美国'
        ? '肖楠'
        : lead.country === '墨西哥'
          ? '陈倩倩'
          : '李志颖'
    assignOrTransferLead(leadId, assignee, `按区域规则自动分配（${lead.country}市场主负责组）`)
  }

  function releaseLeadToPool(leadId: string, reason: string): boolean {
    const lead = crm.state.leads.find((l) => l.id === leadId)
    if (!lead) return false
    if (lead.convertedCompanyId) {
      notifyToast('已转化为公司客户的线索不可退回线索公海', 'warning')
      return false
    }
    if (!lead.ownerName) {
      notifyToast('该线索当前已在「线索公海」中', 'info')
      return false
    }
    if (!canAssignOrConvertLeadForUser(lead, crm.currentUser.value)) {
      notifyToast('权限拦截：仅本人名下线索或主管/管理员可退回线索公海', 'warning')
      return false
    }
    const oldOwner = lead.ownerName
    lead.ownerName = null
    const nowStr = formatNowTimestamp()
    const cleanReason = reason.trim() || '主动释放回线索公海'

    crm.state.tasks.forEach((t) => {
      if (t.targetType === 'lead' && t.targetId === leadId && t.status !== 'completed') {
        t.note = `${t.note} [线索已由 ${oldOwner} 退回公海：${cleanReason}]`
      }
    })

    const profile = getLeadProfile(lead)
    profile.timelines.unshift({
      id: `lt-${Date.now()}`,
      leadId: lead.id,
      occurredAt: nowStr,
      category: 'system',
      direction: 'system',
      actor: crm.currentUser.value.name,
      title: `退回线索公海（原负责人：${oldOwner}）`,
      summary: `原因：${cleanReason}。其他业务员可在公海认领并继续跟进，历史沟通记录完整保留。`,
    })
    profile.auditLogs.unshift({
      id: `la-${Date.now()}`,
      occurredAt: nowStr,
      actor: crm.currentUser.value.name,
      action: '退回线索公海',
      detail: `原负责人 ${oldOwner} 释放至公海（${cleanReason}）`,
    })

    saveLocalState()
    pushBusEvent('05 线索库', '01 My工作台', crm.currentUser.value.name, `将线索「${lead.name}」从 ${oldOwner} 退回线索公海`)
    notifyToast(`已将「${lead.name}」退回【线索公海】，原互动记录已完整保留！`, 'info')
    return true
  }

  function batchClaimLeadsFromPool(leadIds: string[]): number {
    if (crm.currentUser.value.role === 'auditor') {
      notifyToast('权限拦截：审核岗不可认领线索', 'warning')
      return 0
    }
    let claimed = 0
    let skippedOwnedOrConverted = 0
    let skippedBlacklisted = 0
    const myName = crm.currentUser.value.name
    const nowStr = formatNowTimestamp()

    leadIds.forEach((id) => {
      const lead = crm.state.leads.find((l) => l.id === id)
      if (!lead || lead.ownerName !== null || lead.convertedCompanyId) {
        skippedOwnedOrConverted += 1
        return
      }
      if (isCompanyBlacklisted(lead.companyName)) {
        skippedBlacklisted += 1
        return
      }
      lead.ownerName = myName
      const profile = getLeadProfile(lead)
      profile.timelines.unshift({
        id: `lt-bclaim-${Date.now()}-${lead.id}`,
        leadId: lead.id,
        occurredAt: nowStr,
        category: 'system',
        direction: 'system',
        actor: myName,
        title: `批量公海认领进入「我的线索」（负责人：${myName}）`,
        summary: '认领后联系方式已解除脱敏，自动同步首联待办至 My工作台。',
      })
      profile.auditLogs.unshift({
        id: `la-bclaim-${Date.now()}-${lead.id}`,
        occurredAt: nowStr,
        actor: myName,
        action: '批量公海认领',
        detail: `归属更新为 ${myName}`,
      })
      crm.upsertSharedTask({
        targetType: 'lead',
        targetId: lead.id,
        targetName: `${lead.name} (${lead.companyName})`,
        contactName: lead.name,
        taskCategory: '线索首联',
        title: `线索首联：联系 ${lead.name}（${lead.interestedMaterial}）`,
        dueDate: getDynamicDateOffset(1),
        dueTime: '11:00',
        ownerName: myName,
        note: `05 线索库批量认领自动生成首联任务（${lead.leadCode}）`,
      })
      claimed += 1
    })

    if (claimed > 0) {
      saveLocalState()
      pushBusEvent('05 线索库', '01 My工作台', myName, `批量认领公海线索 ${claimed} 人进入「我的线索」`)
      notifyToast(
        `批量认领完成：成功认领 ${claimed} 人进入【我的线索】${skippedOwnedOrConverted ? `，跳过非公海/已转化 ${skippedOwnedOrConverted} 人` : ''}${skippedBlacklisted ? `，拦截黑名单 ${skippedBlacklisted} 人` : ''}！`
      )
    } else {
      notifyToast('所选线索中没有可认领的公海线索（已归属他人、已转化或企业禁联）', 'warning')
    }
    return claimed
  }

  function batchAssignLeads(leadIds: string[], targetOwnerName: string, reason: string): number {
    const cleanTarget = targetOwnerName.trim()
    if (!cleanTarget) return 0
    if (crm.currentUser.value.role === 'auditor') {
      notifyToast('权限拦截：审核岗不可执行批量分配', 'warning')
      return 0
    }
    let assigned = 0
    let skipped = 0
    const nowStr = formatNowTimestamp()
    const cleanReason = reason.trim() || '批量分配/转交'

    leadIds.forEach((id) => {
      const lead = crm.state.leads.find((l) => l.id === id)
      if (!lead || lead.convertedCompanyId || isCompanyBlacklisted(lead.companyName)) {
        skipped += 1
        return
      }
      if (!canAssignOrConvertLeadForUser(lead, crm.currentUser.value)) {
        skipped += 1
        return
      }
      const oldOwner = lead.ownerName || '线索公海'
      lead.ownerName = cleanTarget

      let movedTasks = 0
      crm.state.tasks.forEach((t) => {
        if (t.targetType === 'lead' && t.targetId === id && t.status !== 'completed') {
          t.ownerName = cleanTarget
          t.note = `${t.note} [批量分配：${oldOwner} → ${cleanTarget}，${cleanReason}]`
          movedTasks += 1
        }
      })
      if (movedTasks === 0) {
        crm.upsertSharedTask({
          targetType: 'lead',
          targetId: lead.id,
          targetName: `${lead.name} (${lead.companyName})`,
          contactName: lead.name,
          taskCategory: '线索首联',
          title: `分配首联：跟进 ${lead.name}（${lead.interestedMaterial}）`,
          dueDate: getDynamicDateOffset(1),
          dueTime: '16:00',
          ownerName: cleanTarget,
          note: `由 ${crm.currentUser.value.name} 批量分配给 ${cleanTarget}`,
        })
      }

      const profile = getLeadProfile(lead)
      profile.timelines.unshift({
        id: `lt-bassign-${Date.now()}-${lead.id}`,
        leadId: lead.id,
        occurredAt: nowStr,
        category: 'system',
        direction: 'system',
        actor: crm.currentUser.value.name,
        title: `批量分配 / 转交：${oldOwner} → ${cleanTarget}`,
        summary: `原因：${cleanReason}，同步移交 ${movedTasks} 条未结承诺待办。`,
      })
      profile.auditLogs.unshift({
        id: `la-bassign-${Date.now()}-${lead.id}`,
        occurredAt: nowStr,
        actor: crm.currentUser.value.name,
        action: '批量分配/转交',
        detail: `${oldOwner} → ${cleanTarget}`,
      })
      assigned += 1
    })

    if (assigned > 0) {
      saveLocalState()
      pushBusEvent('05 线索库', '01 My工作台', crm.currentUser.value.name, `批量将 ${assigned} 条线索分配给 ${cleanTarget}`)
      notifyToast(
        `批量分配完成：已将 ${assigned} 条线索分配给 ${cleanTarget}${skipped ? `（跳过无权/已转化/黑名单 ${skipped} 条）` : ''}！`
      )
    } else {
      notifyToast('所选线索均不可分配（无权限、已转化或企业禁联）', 'warning')
    }
    return assigned
  }

  function batchScheduleFirstContactDirect(params: {
    leads: SharedLeadSummary[]
    dueDate: string
    dueTime: string
    taskTitle?: string
  }): { created: number; reused: number; skippedPool: number } {
    if (crm.currentUser.value.role === 'auditor') {
      notifyToast('权限拦截：审核岗不可批量派发首联任务', 'warning')
      return { created: 0, reused: 0, skippedPool: 0 }
    }
    let created = 0
    let reused = 0
    let skippedPool = 0
    const customPrefix = params.taskTitle?.trim()

    params.leads.forEach((lead) => {
      if (isCompanyBlacklisted(lead.companyName)) return
      if (!lead.ownerName) {
        skippedPool += 1
        return
      }
      const res = crm.upsertSharedTask({
        targetType: 'lead',
        targetId: lead.id,
        targetName: `${lead.name} (${lead.companyName})`,
        contactName: lead.name,
        taskCategory: '线索首联',
        title: customPrefix ? `${customPrefix} · ${lead.name}` : `线索首联：联系 ${lead.name}（${lead.interestedMaterial}）`,
        dueDate: params.dueDate,
        dueTime: params.dueTime,
        ownerName: lead.ownerName,
        note: `05 线索台账勾选批量安排首联（不自动生成冗余客群）`,
      })
      if (res.created) created += 1
      else reused += 1
    })

    if (created > 0 || reused > 0) {
      saveLocalState()
      pushBusEvent(
        '05 线索库',
        '01 My工作台',
        crm.currentUser.value.name,
        `台账勾选批量安排首联：新建 ${created} 项、沿用未结待办 ${reused} 项`
      )
      notifyToast(
        `批量首联派发完成：新建 ${created} 项、沿用未结待办 ${reused} 项${skippedPool ? `（${skippedPool} 位公海未分配线索已跳过）` : ''}！`
      )
    } else {
      notifyToast(`无可派发首联的线索（公海未分配 ${skippedPool} 人已跳过）`, 'warning')
    }
    return { created, reused, skippedPool }
  }

  function createNewLead(payload: {
    name: string
    gender?: '男' | '女' | '未知'
    companyName: string
    industry?: string
    title: string
    country: string
    interestedMaterial: string
    source: '官网' | '展会' | '公开名录' | '历史合规表格' | '社媒'
    campaignOrSession: string
    inviterName: string
    inviterDept: string
    invitedAt?: string
    email: string
    phone: string
    whatsapp?: string
    linkedin?: string
    city: string
    newsSubscribed?: boolean
    assignToMe: boolean
    tags: string[]
  }): SharedLeadSummary | null {
    if (crm.currentUser.value.role === 'auditor') {
      notifyToast('权限拦截：审核岗不可新建线索', 'warning')
      return null
    }
    if (isCompanyBlacklisted(payload.companyName)) {
      notifyToast(`黑名单拦截：「${payload.companyName}」已被整企禁联，禁止新建线索！`, 'warning')
      return null
    }
    const cleanEmail = payload.email.trim().toLowerCase()
    if (cleanEmail) {
      const dup = crm.state.leads.find(
        (l) => getLeadProfile(l).email.trim().toLowerCase() === cleanEmail
      )
      if (dup) {
        notifyToast(`邮箱查重拦截：${payload.email.trim()} 已存在于线索「${dup.name}」(${dup.leadCode})，请勿重复建档！`, 'warning')
        return null
      }
    }
    const nowStr = formatNowTimestamp()
    const id = `lead-${Date.now()}`
    const leadCode = `LD-2026-${Math.floor(450 + Math.random() * 500)}`
    const ownerName = payload.assignToMe ? crm.currentUser.value.name : null
    const summarySource: SharedLeadSummary['source'] =
      payload.source === '历史合规表格' ? '公开名录' : payload.source

    const newLead: SharedLeadSummary = {
      id,
      leadCode,
      name: payload.name.trim(),
      companyName: payload.companyName.trim(),
      title: payload.title.trim() || '采购负责人',
      country: payload.country,
      interestedMaterial: payload.interestedMaterial.trim() || '废铜',
      registerStatus: '未注册',
      source: summarySource,
      ownerName,
      mailStatus: payload.email.trim() ? '可发送' : '退信',
      createdAt: nowStr.slice(0, 10),
    }

    crm.state.leads.unshift(newLead)

    const completeness = computeLeadCompleteness({
      name: newLead.name,
      companyName: newLead.companyName,
      title: newLead.title,
      country: newLead.country,
      email: payload.email,
      phone: payload.phone,
      whatsapp: payload.whatsapp,
      linkedin: payload.linkedin,
      city: payload.city,
      industry: payload.industry,
      gender: payload.gender,
    })

    localState.profiles[id] = {
      leadId: id,
      gender: payload.gender || '未知',
      industry: payload.industry?.trim() || '再生金属回收',
      email: payload.email.trim(),
      phone: payload.phone.trim(),
      whatsapp: payload.whatsapp?.trim(),
      linkedin: payload.linkedin?.trim(),
      city: payload.city.trim() || '-',
      profileCompleteness: completeness,
      tags: payload.tags.length ? payload.tags : [payload.source, payload.interestedMaterial],
      newsSubscribed: Boolean(payload.newsSubscribed),
      lastContactAt: null,
      lastEffectiveCommAt: null,
      attribution: {
        firstSource: payload.source,
        campaignOrSession: payload.campaignOrSession.trim() || `${payload.source}渠道录入`,
        inviterName: payload.inviterName.trim() || crm.currentUser.value.name,
        inviterDept: payload.inviterDept.trim() || crm.currentUser.value.department,
        invitedAt: payload.invitedAt?.trim() || nowStr,
      },
      platform: {
        syncStatus: 'normal',
        profileCompleteness: completeness,
        leadsPosts: [],
        priceViews: [],
        newsSubscriptions: payload.newsSubscribed ? ['每日废料行情与政策新闻'] : [],
        recentNewsReads: [],
      },
      timelines: [
        {
          id: `lt-${Date.now()}`,
          leadId: id,
          occurredAt: nowStr,
          category: 'system',
          direction: 'system',
          actor: crm.currentUser.value.name,
          title: `多渠道采集建档（${payload.source}）`,
          summary: `场次/渠道：${payload.campaignOrSession || payload.source} · 邀请人：${payload.inviterName || crm.currentUser.value.name}（${payload.inviterDept || crm.currentUser.value.department}）。`,
        },
      ],
      auditLogs: [
        {
          id: `la-${Date.now()}`,
          occurredAt: nowStr,
          actor: crm.currentUser.value.name,
          action: '新建个人线索',
          detail: `编号 ${leadCode}，来源 ${payload.source}，${ownerName ? `归属 ${ownerName}` : '进入线索公海'}`,
        },
      ],
    }

    if (ownerName) {
      crm.upsertSharedTask({
        targetType: 'lead',
        targetId: id,
        targetName: `${newLead.name} (${newLead.companyName})`,
        contactName: newLead.name,
        taskCategory: '线索首联',
        title: `新线索首联：联系 ${newLead.name}（${newLead.interestedMaterial}）`,
        dueDate: getDynamicDateOffset(1),
        dueTime: '10:30',
        ownerName,
        note: `新建线索自动生成首联任务（${leadCode}）`,
      })
    }

    saveLocalState()
    pushBusEvent('05 线索库', ownerName ? '01 My工作台' : '04 客户查重', crm.currentUser.value.name, `新建个人线索「${newLead.name}」(${leadCode})`)
    notifyToast(`已新建线索「${newLead.name}」(${leadCode})${ownerName ? ' 并归入【我的线索】' : ' 并放入【线索公海】'}！`)
    return newLead
  }

  function updateLeadProfile(
    leadId: string,
    patch: {
      name: string
      gender: '男' | '女' | '未知'
      title: string
      companyName: string
      industry: string
      country: string
      city: string
      interestedMaterial: string
      email: string
      phone: string
      whatsapp?: string
      linkedin?: string
      newsSubscribed: boolean
    }
  ) {
    const lead = crm.state.leads.find((l) => l.id === leadId)
    if (!lead) return
    if (!canEditLeadForUser(lead, crm.currentUser.value)) {
      notifyToast('权限拦截：只读视角或他人私海线索不可编辑个人档案', 'warning')
      return
    }
    const profile = getLeadProfile(lead)
    const nowStr = formatNowTimestamp()
    const changedFields: string[] = []

    if (lead.name !== patch.name.trim()) changedFields.push(`姓名→${patch.name.trim()}`)
    if (profile.gender !== patch.gender) changedFields.push(`性别→${patch.gender}`)
    if (lead.title !== patch.title.trim()) changedFields.push(`职位→${patch.title.trim()}`)
    if (lead.companyName !== patch.companyName.trim()) changedFields.push(`公司→${patch.companyName.trim()}`)
    if (profile.industry !== patch.industry.trim()) changedFields.push(`行业→${patch.industry.trim()}`)
    if (profile.email !== patch.email.trim()) changedFields.push(`邮箱`)
    if (profile.phone !== patch.phone.trim()) changedFields.push(`电话`)
    if (profile.newsSubscribed !== patch.newsSubscribed) {
      changedFields.push(`新闻订阅→${patch.newsSubscribed ? '已订阅' : '未订阅'}`)
    }

    lead.name = patch.name.trim() || lead.name
    lead.title = patch.title.trim() || lead.title
    lead.companyName = patch.companyName.trim() || lead.companyName
    lead.country = patch.country.trim() || lead.country
    lead.interestedMaterial = patch.interestedMaterial.trim() || lead.interestedMaterial
    if (patch.email.trim() && lead.mailStatus === '退信' && patch.email.trim() !== profile.email) {
      lead.mailStatus = '可发送'
    }

    profile.gender = patch.gender
    profile.industry = patch.industry.trim() || '再生金属回收'
    profile.city = patch.city.trim() || '-'
    profile.email = patch.email.trim()
    profile.phone = patch.phone.trim()
    profile.whatsapp = patch.whatsapp?.trim()
    profile.linkedin = patch.linkedin?.trim()
    profile.newsSubscribed = patch.newsSubscribed

    const completeness = computeLeadCompleteness({
      name: lead.name,
      companyName: lead.companyName,
      title: lead.title,
      country: lead.country,
      email: profile.email,
      phone: profile.phone,
      whatsapp: profile.whatsapp,
      linkedin: profile.linkedin,
      city: profile.city,
      industry: profile.industry,
      gender: profile.gender,
    })
    profile.profileCompleteness = completeness
    profile.platform.profileCompleteness = completeness

    profile.auditLogs.unshift({
      id: `la-edit-${Date.now()}`,
      occurredAt: nowStr,
      actor: crm.currentUser.value.name,
      action: '编辑个人档案',
      detail: changedFields.length
        ? `更新字段：${changedFields.join('、')}（资料完整度 ${completeness}%）`
        : `核对并保存个人档案（资料完整度 ${completeness}%）`,
    })

    saveLocalState()
    notifyToast(`已保存「${lead.name}」个人档案修改，资料完整度更新为 ${completeness}%！`)
  }

  function sendQuickEmailToLead(params: {
    leadId: string
    subject: string
    body: string
    templateName?: string
  }) {
    const lead = crm.state.leads.find((l) => l.id === params.leadId)
    if (!lead) return
    if (crm.currentUser.value.role === 'auditor') {
      notifyToast('权限拦截：审核岗不可对外发送邮件', 'warning')
      return
    }
    if (isCompanyBlacklisted(lead.companyName)) {
      notifyToast(`黑名单拦截：关联企业「${lead.companyName}」已整企禁联，禁止发信！`, 'warning')
      return
    }
    const profile = getLeadProfile(lead)
    if (!profile.email.trim()) {
      notifyToast('该线索尚未登记邮箱，无法发信', 'warning')
      return
    }
    if (lead.mailStatus === '已退订') {
      notifyToast('该邮箱已退订营销邮件，请确认是否为一对一必要业务沟通', 'info')
    }
    const nowStr = formatNowTimestamp()
    // 规则铁律（PDF P7）：销售发信只更新最近联系时间，不改动最近有效沟通时间
    profile.lastContactAt = nowStr
    profile.timelines.unshift({
      id: `lt-mail-${Date.now()}`,
      leadId: lead.id,
      occurredAt: nowStr,
      category: 'email',
      direction: 'outbound_only',
      actor: crm.currentUser.value.name,
      title: `发送邮件：${params.subject.trim()}`,
      summary: `${params.templateName ? `[模板：${params.templateName}] ` : ''}收件人：${profile.email} · ${params.body.trim()}`,
    })
    saveLocalState()
    pushBusEvent('05 线索库', '03 邮件', crm.currentUser.value.name, `向线索「${lead.name}」(${profile.email}) 发送邮件：${params.subject.trim()}`)
    notifyToast(`已向 ${profile.email} 发送邮件并归档至「往来邮件」（仅更新最近联系时间）！`)
  }

  function recordLeadFollowUp(params: {
    leadId: string
    category: LeadTimelineItem['category']
    direction: 'outbound_only' | 'inbound_effective'
    title: string
    summary: string
    demand?: string
    obstacle?: string
    nextTaskCategory?: SharedCrmTask['taskCategory']
    nextTaskTitle?: string
    nextTaskDate?: string
    nextTaskTime?: string
    nextTaskOwner?: string
  }) {
    const lead = crm.state.leads.find((l) => l.id === params.leadId)
    if (!lead) return
    if (!canEditLeadForUser(lead, crm.currentUser.value)) {
      notifyToast('权限拦截：只读视角或他人私海线索不可登记跟进', 'warning')
      return
    }
    const profile = getLeadProfile(lead)
    const nowStr = formatNowTimestamp()
    profile.lastContactAt = nowStr
    if (params.direction === 'inbound_effective') {
      profile.lastEffectiveCommAt = nowStr
    }

    const taskOwner = params.nextTaskOwner?.trim() || lead.ownerName || crm.currentUser.value.name
    const taskCategory: SharedCrmTask['taskCategory'] = params.nextTaskCategory || '常规跟进'

    profile.timelines.unshift({
      id: `lt-${Date.now()}`,
      leadId: lead.id,
      occurredAt: nowStr,
      category: params.category,
      direction: params.direction,
      actor: crm.currentUser.value.name,
      title: params.title,
      summary: params.summary,
      demand: params.demand?.trim() || undefined,
      obstacle: params.obstacle?.trim() || undefined,
      nextPlan: params.nextTaskDate
        ? `${params.nextTaskDate} ${params.nextTaskTime || '10:30'} [${taskCategory} · ${taskOwner}] ${params.nextTaskTitle || '跟进回访'}`
        : undefined,
    })

    let taskFeedback = ''
    if (params.nextTaskTitle && params.nextTaskDate) {
      const targetTime = params.nextTaskTime || '10:30'
      const res = crm.upsertSharedTask({
        targetType: 'lead',
        targetId: lead.id,
        targetName: `${lead.name} (${lead.companyName})`,
        contactName: lead.name,
        taskCategory,
        title: params.nextTaskTitle,
        dueDate: params.nextTaskDate,
        dueTime: targetTime,
        ownerName: taskOwner,
        note: `05 线索库登记跟进后同步工作台（${lead.leadCode}）`,
      })
      if (!res.created && (res.task.dueDate !== params.nextTaskDate || res.task.dueTime !== targetTime)) {
        crm.rescheduleTask(res.task.id, params.nextTaskDate, targetTime, `跟进登记更新日程：${params.nextTaskTitle}`)
        res.task.title = params.nextTaskTitle
        res.task.ownerName = taskOwner
        taskFeedback = `；已沿用原「${taskCategory}」待办并改期至 ${params.nextTaskDate} ${targetTime}（负责人：${taskOwner}）`
      } else if (res.created) {
        taskFeedback = `；已同步日程至 My工作台（${params.nextTaskDate} ${targetTime} · ${taskOwner}）`
      } else {
        taskFeedback = `；已沿用原「${taskCategory}」待办（${res.task.dueDate} ${res.task.dueTime} · ${res.task.ownerName}）`
      }
      pushBusEvent(
        '05 线索库',
        '01 My工作台',
        crm.currentUser.value.name,
        `${res.created ? '新建' : '沿用并更新'}线索「${lead.name}」${taskCategory}日程 (${params.nextTaskDate} · 负责人：${taskOwner})`
      )
    }

    saveLocalState()
    notifyToast(
      (params.direction === 'inbound_effective'
        ? '已记录客户有效沟通并更新有效沟通时间'
        : '已记录单向触达（仅更新最近联系时间）') + taskFeedback
    )
  }

  function completeLeadTask(leadId: string, taskId: string, conclusion: string) {
    const lead = crm.state.leads.find((l) => l.id === leadId)
    if (!lead) return
    if (!canEditLeadForUser(lead, crm.currentUser.value)) {
      notifyToast('权限拦截：只读视角或他人私海线索不可办结待办', 'warning')
      return
    }
    const task = crm.state.tasks.find((t) => t.id === taskId)
    if (!task) return
    const cleanConclusion = conclusion.trim() || '已完成跟进沟通'
    crm.completeTaskAndOptionalNext(taskId, cleanConclusion)

    const profile = getLeadProfile(lead)
    const nowStr = formatNowTimestamp()
    profile.lastContactAt = nowStr
    profile.timelines.unshift({
      id: `lt-task-done-${Date.now()}`,
      leadId: lead.id,
      occurredAt: nowStr,
      category: 'follow_up',
      direction: 'inbound_effective',
      actor: crm.currentUser.value.name,
      title: `办结工作台日程：${task.title}`,
      summary: cleanConclusion,
    })
    saveLocalState()
    pushBusEvent('05 线索库', '01 My工作台', crm.currentUser.value.name, `办结线索「${lead.name}」待办：${task.title}`)
  }

  function rescheduleLeadTask(leadId: string, taskId: string, newDate: string, newTime: string, reason: string) {
    const lead = crm.state.leads.find((l) => l.id === leadId)
    if (!lead) return
    if (!canEditLeadForUser(lead, crm.currentUser.value)) {
      notifyToast('权限拦截：只读视角或他人私海线索不可改期待办', 'warning')
      return
    }
    if (!newDate) return
    crm.rescheduleTask(taskId, newDate, newTime || '10:30', reason.trim() || '线索详情内调整日程')
    saveLocalState()
    pushBusEvent('05 线索库', '01 My工作台', crm.currentUser.value.name, `将线索「${lead.name}」待办改期至 ${newDate} ${newTime || '10:30'}`)
  }

  function addLeadTag(leadId: string, tag: string) {
    const clean = tag.trim()
    if (!clean) return
    const lead = crm.state.leads.find((l) => l.id === leadId)
    if (!lead) return
    const profile = getLeadProfile(lead)
    if (!profile.tags.includes(clean)) {
      profile.tags.push(clean)
      saveLocalState()
      notifyToast(`已添加标签「${clean}」`)
    }
  }

  function removeLeadTag(leadId: string, tag: string) {
    const lead = crm.state.leads.find((l) => l.id === leadId)
    if (!lead) return
    const profile = getLeadProfile(lead)
    profile.tags = profile.tags.filter((t) => t !== tag)
    saveLocalState()
  }

  function saveLeadSegmentAndExecute(params: {
    name: string
    segmentType: 'dynamic' | 'static'
    matchLogic: 'all' | 'any'
    conditions: LeadSegmentCondition[]
    targetLeads: SharedLeadSummary[]
    visibility: '本人可见' | '授权团队'
    executeAction: '仅保存' | '注册邀约邮件' | '批量安排首联'
    templateName?: string
    firstContactConfig?: {
      dueDate: string
      dueTime: string
      taskTitle?: string
    }
  }): LeadSegment | null {
    if (crm.currentUser.value.role === 'auditor') {
      notifyToast('权限拦截：审核岗不可发起客群邀约或批量派单', 'warning')
      return null
    }
    const nowStr = formatNowTimestamp()
    const segId = `lseg-${Date.now()}`
    const matchedLeads = params.targetLeads

    // 按人去重 + 按邮箱去重，并剔除已退订 / 退信 / 企业黑名单禁联地址（手写框选重点）
    const seenEmails = new Set<string>()
    const deliverableLeads: SharedLeadSummary[] = []
    matchedLeads.forEach((lead) => {
      if (lead.mailStatus !== '可发送') return
      if (isCompanyBlacklisted(lead.companyName)) return
      const profile = getLeadProfile(lead)
      const email = profile.email.trim().toLowerCase()
      if (!email || seenEmails.has(email)) return
      seenEmails.add(email)
      deliverableLeads.push(lead)
    })

    const newSeg: LeadSegment = {
      id: segId,
      name: params.name.trim(),
      segmentType: params.segmentType,
      matchLogic: params.matchLogic,
      conditions: params.conditions.map((c) => ({ ...c })),
      staticLeadIds: params.segmentType === 'static' ? matchedLeads.map((l) => l.id) : [],
      lastMatchedIds: matchedLeads.map((l) => l.id),
      visibility: params.visibility,
      ownerName: crm.currentUser.value.name,
      createdAt: nowStr,
      updatedAt: nowStr,
      isArchived: false,
      batches: [],
    }

    if (params.executeAction === '注册邀约邮件') {
      const tplLabel = params.templateName || 'SUNSHINE 双语注册邀请函（标准版）'
      deliverableLeads.forEach((lead) => {
        const profile = getLeadProfile(lead)
        profile.lastContactAt = nowStr
        profile.timelines.unshift({
          id: `lt-seg-${Date.now()}-${lead.id}`,
          leadId: lead.id,
          occurredAt: nowStr,
          category: 'email',
          direction: 'outbound_only',
          actor: crm.currentUser.value.name,
          title: `线索客群批次注册邀约：「${newSeg.name}」`,
          summary: `[模板：${tplLabel}] 系统已向 ${profile.email} 发送 SUNSHINE 官网注册邀请（已通过邮箱去重与退订/禁联拦截）。`,
        })
      })
      newSeg.batches.push({
        batchId: `LBATCH-${Date.now().toString().slice(-6)}`,
        executedAt: nowStr,
        actionType: '注册邀约邮件',
        templateName: tplLabel,
        matchedCount: matchedLeads.length,
        dedupedDeliverableCount: deliverableLeads.length,
        sentCount: deliverableLeads.length,
        deliveredCount: deliverableLeads.length,
        bouncedCount: 0,
        repliedCount: 0,
        registeredCount: 0,
        newTasksCreated: 0,
        reusedTasksCount: 0,
        snapshotLeadIds: matchedLeads.map((l) => l.id),
        nextAdvice: `已使用「${tplLabel}」按人命中 ${matchedLeads.length} 人，邮箱去重并剔除退订/黑名单后实发 ${deliverableLeads.length} 封注册邀约。`,
      })
      pushBusEvent('05 线索库', '03 邮件', crm.currentUser.value.name, `线索客群「${newSeg.name}」发起注册邀约（命中 ${matchedLeads.length} 人，实发 ${deliverableLeads.length} 封）`)
      notifyToast(`客群「${newSeg.name}」已发起注册邀约：命中 ${matchedLeads.length} 人，去重实发 ${deliverableLeads.length} 封！`)
    } else if (params.executeAction === '批量安排首联') {
      let createdCount = 0
      let reusedCount = 0
      let skippedPoolCount = 0
      const dueDate = params.firstContactConfig?.dueDate || getDynamicDateOffset(1)
      const dueTime = params.firstContactConfig?.dueTime || '14:00'
      const customPrefix = params.firstContactConfig?.taskTitle?.trim()

      matchedLeads.forEach((lead) => {
        if (isCompanyBlacklisted(lead.companyName)) return
        // PDF P17 规则：未分配公海对象先认领或交主管指派，不直接派发给当前操作人
        if (!lead.ownerName) {
          skippedPoolCount += 1
          return
        }
        const res = crm.upsertSharedTask({
          targetType: 'lead',
          targetId: lead.id,
          targetName: `${lead.name} (${lead.companyName})`,
          contactName: lead.name,
          taskCategory: '线索首联',
          title: customPrefix ? `${customPrefix} · ${lead.name}` : `客群首联：${newSeg.name} · 联系 ${lead.name}`,
          dueDate,
          dueTime,
          ownerName: lead.ownerName,
          sourceSegmentId: segId,
          sourceSegmentName: newSeg.name,
          note: `来自线索客群「${newSeg.name}」批量安排首联`,
        })
        if (res.created) createdCount += 1
        else reusedCount += 1
      })
      newSeg.batches.push({
        batchId: `LBATCH-${Date.now().toString().slice(-6)}`,
        executedAt: nowStr,
        actionType: '批量安排首联',
        matchedCount: matchedLeads.length,
        dedupedDeliverableCount: deliverableLeads.length,
        sentCount: 0,
        deliveredCount: 0,
        bouncedCount: 0,
        repliedCount: 0,
        registeredCount: 0,
        newTasksCreated: createdCount,
        reusedTasksCount: reusedCount,
        snapshotLeadIds: matchedLeads.map((l) => l.id),
        nextAdvice: `新建首联日程 ${createdCount} 项、沿用未结待办 ${reusedCount} 项${skippedPoolCount ? `；另有 ${skippedPoolCount} 位公海未分配线索已按规则跳过（需先认领或主管指派）` : ''}。`,
      })
      pushBusEvent('05 线索库', '01 My工作台', crm.currentUser.value.name, `线索客群「${newSeg.name}」批量安排首联：新建 ${createdCount} 项、沿用 ${reusedCount} 项`)
      notifyToast(
        `客群「${newSeg.name}」已批量安排首联：新建 ${createdCount} 项，沿用 ${reusedCount} 项${skippedPoolCount ? `（${skippedPoolCount} 位公海未分配线索已跳过）` : ''}！`
      )
    } else {
      newSeg.batches.push({
        batchId: `LBATCH-${Date.now().toString().slice(-6)}`,
        executedAt: nowStr,
        actionType: '仅保存',
        matchedCount: matchedLeads.length,
        dedupedDeliverableCount: deliverableLeads.length,
        sentCount: 0,
        deliveredCount: 0,
        bouncedCount: 0,
        repliedCount: 0,
        registeredCount: 0,
        newTasksCreated: 0,
        reusedTasksCount: 0,
        snapshotLeadIds: matchedLeads.map((l) => l.id),
        nextAdvice: '已保存分群规则，可随时在「我的客群」重算或发起注册邀约。',
      })
      notifyToast(`已保存线索客群「${newSeg.name}」至「我的客群」！`)
    }

    localState.segments.unshift(newSeg)
    saveLocalState()
    return newSeg
  }

  function getSegmentLiveLeads(seg: LeadSegment): SharedLeadSummary[] {
    if (seg.segmentType === 'static') {
      return seg.staticLeadIds
        .map((id) => crm.state.leads.find((l) => l.id === id))
        .filter((l): l is SharedLeadSummary => Boolean(l))
    }
    return evaluateLeadSegment(seg.conditions, seg.matchLogic)
  }

  function executeExistingLeadSegment(params: {
    segId: string
    executeAction: '注册邀约邮件' | '批量安排首联'
    templateName?: string
    firstContactConfig?: {
      dueDate: string
      dueTime: string
      taskTitle?: string
    }
  }): boolean {
    if (crm.currentUser.value.role === 'auditor') {
      notifyToast('权限拦截：审核岗不可发起客群邮件营销或批量派单', 'warning')
      return false
    }
    const seg = localState.segments.find((s) => s.id === params.segId)
    if (!seg) return false
    if (seg.isArchived) {
      notifyToast('已归档客群不可直接执行，请先恢复为使用中客群', 'warning')
      return false
    }

    const nowStr = formatNowTimestamp()
    const matchedLeads = getSegmentLiveLeads(seg)
    if (matchedLeads.length === 0) {
      notifyToast(`客群「${seg.name}」当前无可命中线索，无法执行`, 'warning')
      return false
    }

    // 按人去重 + 按邮箱去重，并剔除退订 / 退信 / 企业黑名单禁联地址
    const seenEmails = new Set<string>()
    const deliverableLeads: SharedLeadSummary[] = []
    matchedLeads.forEach((lead) => {
      if (lead.mailStatus !== '可发送') return
      if (isCompanyBlacklisted(lead.companyName)) return
      const profile = getLeadProfile(lead)
      const email = profile.email.trim().toLowerCase()
      if (!email || seenEmails.has(email)) return
      seenEmails.add(email)
      deliverableLeads.push(lead)
    })

    const waveNo = seg.batches.filter((b) => b.actionType !== '仅保存').length + 1

    if (params.executeAction === '注册邀约邮件') {
      if (deliverableLeads.length === 0) {
        notifyToast(`客群「${seg.name}」当前无符合发送条件的有效邮箱（均已退订/退信/禁联或缺失）`, 'warning')
        return false
      }
      const tplLabel = params.templateName || 'SUNSHINE 双语注册邀约函（标准版）'
      deliverableLeads.forEach((lead) => {
        const profile = getLeadProfile(lead)
        profile.lastContactAt = nowStr
        profile.timelines.unshift({
          id: `lt-seg-${Date.now()}-${lead.id}`,
          leadId: lead.id,
          occurredAt: nowStr,
          category: 'email',
          direction: 'outbound_only',
          actor: crm.currentUser.value.name,
          title: `线索客群第 ${waveNo} 波次营销邮件：「${seg.name}」`,
          summary: `[模板：${tplLabel}] 系统已向 ${profile.email} 发送营销/邀约邮件（已通过邮箱去重与退订/禁联拦截）。`,
        })
      })
      seg.batches.unshift({
        batchId: `LBATCH-${Date.now().toString().slice(-6)}`,
        executedAt: nowStr,
        actionType: '注册邀约邮件',
        templateName: tplLabel,
        matchedCount: matchedLeads.length,
        dedupedDeliverableCount: deliverableLeads.length,
        sentCount: deliverableLeads.length,
        deliveredCount: deliverableLeads.length,
        bouncedCount: 0,
        repliedCount: 0,
        registeredCount: 0,
        newTasksCreated: 0,
        reusedTasksCount: 0,
        snapshotLeadIds: matchedLeads.map((l) => l.id),
        nextAdvice: `第 ${waveNo} 波次：使用「${tplLabel}」按人命中 ${matchedLeads.length} 人，邮箱去重并剔除退订/黑名单后实发 ${deliverableLeads.length} 封。`,
      })
      seg.lastMatchedIds = matchedLeads.map((l) => l.id)
      seg.updatedAt = nowStr
      saveLocalState()
      pushBusEvent(
        '05 线索库',
        '03 邮件',
        crm.currentUser.value.name,
        `已建客群「${seg.name}」发起第 ${waveNo} 波次邮件营销（命中 ${matchedLeads.length} 人，实发 ${deliverableLeads.length} 封）`
      )
      notifyToast(`客群「${seg.name}」第 ${waveNo} 波次邮件已发出：命中 ${matchedLeads.length} 人，去重实发 ${deliverableLeads.length} 封！`)
      return true
    }

    // 批量安排首联
    let createdCount = 0
    let reusedCount = 0
    let skippedPoolCount = 0
    const dueDate = params.firstContactConfig?.dueDate || getDynamicDateOffset(1)
    const dueTime = params.firstContactConfig?.dueTime || '14:00'
    const customPrefix = params.firstContactConfig?.taskTitle?.trim()

    matchedLeads.forEach((lead) => {
      if (isCompanyBlacklisted(lead.companyName)) return
      if (!lead.ownerName) {
        skippedPoolCount += 1
        return
      }
      const res = crm.upsertSharedTask({
        targetType: 'lead',
        targetId: lead.id,
        targetName: `${lead.name} (${lead.companyName})`,
        contactName: lead.name,
        taskCategory: '线索首联',
        title: customPrefix ? `${customPrefix} · ${lead.name}` : `客群首联：${seg.name} · 联系 ${lead.name}`,
        dueDate,
        dueTime,
        ownerName: lead.ownerName,
        sourceSegmentId: seg.id,
        sourceSegmentName: seg.name,
        note: `来自线索客群「${seg.name}」第 ${waveNo} 波次批量安排首联`,
      })
      if (res.created) createdCount += 1
      else reusedCount += 1
    })

    if (createdCount === 0 && reusedCount === 0) {
      notifyToast(`客群「${seg.name}」无已分配且未禁联的线索可派单（公海未分配 ${skippedPoolCount} 人已跳过）`, 'warning')
      return false
    }

    seg.batches.unshift({
      batchId: `LBATCH-${Date.now().toString().slice(-6)}`,
      executedAt: nowStr,
      actionType: '批量安排首联',
      matchedCount: matchedLeads.length,
      dedupedDeliverableCount: deliverableLeads.length,
      sentCount: 0,
      deliveredCount: 0,
      bouncedCount: 0,
      repliedCount: 0,
      registeredCount: 0,
      newTasksCreated: createdCount,
      reusedTasksCount: reusedCount,
      snapshotLeadIds: matchedLeads.map((l) => l.id),
      nextAdvice: `第 ${waveNo} 波次：新建首联日程 ${createdCount} 项、沿用未结待办 ${reusedCount} 项${skippedPoolCount ? `；另有 ${skippedPoolCount} 位公海未分配线索已按规则跳过` : ''}。`,
    })
    seg.lastMatchedIds = matchedLeads.map((l) => l.id)
    seg.updatedAt = nowStr
    saveLocalState()
    pushBusEvent(
      '05 线索库',
      '01 My工作台',
      crm.currentUser.value.name,
      `已建客群「${seg.name}」第 ${waveNo} 波次批量安排首联：新建 ${createdCount} 项、沿用 ${reusedCount} 项`
    )
    notifyToast(
      `客群「${seg.name}」第 ${waveNo} 波次首联已派发：新建 ${createdCount} 项，沿用 ${reusedCount} 项${skippedPoolCount ? `（${skippedPoolCount} 位公海未分配线索已跳过）` : ''}！`
    )
    return true
  }

  function refreshDynamicLeadSegment(segId: string) {
    const seg = localState.segments.find((s) => s.id === segId)
    if (!seg || seg.segmentType !== 'dynamic') return
    const prevIds = new Set(seg.lastMatchedIds || seg.batches[0]?.snapshotLeadIds || [])
    const nextList = evaluateLeadSegment(seg.conditions, seg.matchLogic)
    const nextIds = nextList.map((l) => l.id)
    const nextSet = new Set(nextIds)
    const added = nextIds.filter((id) => !prevIds.has(id)).length
    const removed = Array.from(prevIds).filter((id) => !nextSet.has(id)).length
    const nowStr = formatNowTimestamp()

    seg.lastMatchedIds = nextIds
    seg.lastRefreshDiff = { added, removed, refreshedAt: nowStr }
    seg.updatedAt = nowStr
    saveLocalState()
    notifyToast(
      `动态客群「${seg.name}」重算完成：当前命中 ${nextList.length} 人（新入群 +${added} 人，自动移出 -${removed} 人，不会自动发信）`,
      'info'
    )
  }

  function renameLeadSegment(segId: string, newName: string) {
    const clean = newName.trim()
    if (!clean) return
    const seg = localState.segments.find((s) => s.id === segId)
    if (!seg) return
    seg.name = clean
    seg.updatedAt = formatNowTimestamp()
    saveLocalState()
    notifyToast(`客群已重命名为「${clean}」`)
  }

  function duplicateLeadSegment(segId: string) {
    const seg = localState.segments.find((s) => s.id === segId)
    if (!seg) return
    const nowStr = formatNowTimestamp()
    const copy: LeadSegment = {
      ...JSON.parse(JSON.stringify(seg)),
      id: `lseg-${Date.now()}`,
      name: `${seg.name}（副本）`,
      ownerName: crm.currentUser.value.name,
      createdAt: nowStr,
      updatedAt: nowStr,
      isArchived: false,
      batches: [],
    }
    localState.segments.unshift(copy)
    saveLocalState()
    notifyToast(`已复制客群「${copy.name}」`)
  }

  function toggleArchiveLeadSegment(segId: string) {
    const seg = localState.segments.find((s) => s.id === segId)
    if (!seg) return
    seg.isArchived = !seg.isArchived
    seg.updatedAt = formatNowTimestamp()
    saveLocalState()
    notifyToast(seg.isArchived ? `已归档客群「${seg.name}」（原线索档案不受影响）` : `已恢复客群「${seg.name}」`, 'info')
  }

  // 分级删除规则（PDF P17）：有历史执行批次的客群禁止物理删除（仅可归档）；无执行批次的纯草稿/空副本允许创建人或主管删除
  function canDeleteLeadSegment(seg: LeadSegment, user: StaffMember): boolean {
    if (user.role === 'auditor') return false
    const hasExecutedBatch = seg.batches.some((b) => b.actionType !== '仅保存')
    if (hasExecutedBatch) return false
    if (user.role === 'admin' || user.role === 'manager') return true
    return seg.ownerName === user.name
  }

  function deleteLeadSegment(segId: string) {
    const seg = localState.segments.find((s) => s.id === segId)
    if (!seg) return
    if (!canDeleteLeadSegment(seg, crm.currentUser.value)) {
      notifyToast('保护拦截：该客群已有历史营销/派单批次或无权删除，请使用「归档」保留历史追溯', 'warning')
      return
    }
    localState.segments = localState.segments.filter((s) => s.id !== segId)
    saveLocalState()
    notifyToast(`已删除草稿客群「${seg.name}」`, 'info')
  }

  function addMemberToStaticSegment(segId: string, leadId: string) {
    const seg = localState.segments.find((s) => s.id === segId)
    if (!seg || seg.segmentType !== 'static') return
    if (!seg.staticLeadIds.includes(leadId)) {
      seg.staticLeadIds.push(leadId)
      seg.updatedAt = formatNowTimestamp()
      saveLocalState()
      notifyToast('已向固定客群补充成员（原批次历史统计不受影响）')
    }
  }

  function removeMemberFromStaticSegment(segId: string, leadId: string) {
    const seg = localState.segments.find((s) => s.id === segId)
    if (!seg || seg.segmentType !== 'static') return
    seg.staticLeadIds = seg.staticLeadIds.filter((id) => id !== leadId)
    seg.updatedAt = formatNowTimestamp()
    saveLocalState()
    notifyToast('已从固定客群移出该成员（原线索档案及历史批次统计保留）', 'info')
  }

  function convertLeadToCompany(params: {
    leadId: string
    mode: 'existing' | 'new'
    existingCompanyId?: string
    newCompanyPayload?: {
      name: string
      country: string
      city: string
      companyType: '采购商 (Buyer)' | '供应商 (Supplier)' | '贸易商 (Trader)' | '拆解加工厂 (Yard)'
      website: string
    }
    setAsPrimary: boolean
  }): string | null {
    const lead = crm.state.leads.find((l) => l.id === params.leadId)
    if (!lead) return null
    if (!canAssignOrConvertLeadForUser(lead, crm.currentUser.value)) {
      notifyToast('权限拦截：仅本人名下线索或主管/管理员可执行线索转化操作', 'warning')
      return null
    }
    const profile = getLeadProfile(lead)
    const nowStr = formatNowTimestamp()

    let targetCompanyId = ''
    let targetCompanyName = ''

    if (params.mode === 'existing' && params.existingCompanyId) {
      const comp = crm.state.companies.find((c) => c.id === params.existingCompanyId)
      if (!comp) return null
      if (comp.isBlacklisted) {
        notifyToast(`黑名单拦截：「${comp.name}」已被整企禁联，禁止关联转化！`, 'warning')
        return null
      }
      targetCompanyId = comp.id
      targetCompanyName = comp.name
      crm.addContactToCompany(comp.id, {
        leadCode: lead.leadCode,
        name: lead.name,
        title: lead.title,
        isPrimary: params.setAsPrimary,
        email: profile.email,
        phone: profile.phone,
        whatsapp: profile.whatsapp,
        platformAccount: profile.platform.platformAccount,
        mailStatus: lead.mailStatus === '可发送' ? 'deliverable' : lead.mailStatus === '已退订' ? 'unsubscribed' : 'bounced',
        employmentStatus: 'active',
        tenureStart: nowStr.slice(0, 7),
      })
    } else if (params.mode === 'new' && params.newCompanyPayload) {
      const created = crm.createCompanyAccount({
        name: params.newCompanyPayload.name,
        country: params.newCompanyPayload.country,
        city: params.newCompanyPayload.city,
        companyType: params.newCompanyPayload.companyType,
        mainMaterials: [lead.interestedMaterial],
        website: params.newCompanyPayload.website,
        firstSource: lead.source === '公开名录' ? '公开名录' : lead.source === '社媒' ? '社媒' : lead.source === '官网' ? '官网' : '展会',
        primaryContactName: lead.name,
        primaryContactTitle: lead.title,
        primaryContactEmail: profile.email,
        primaryContactPhone: profile.phone,
      })
      if (created.contacts[0]) {
        created.contacts[0].leadCode = lead.leadCode
        created.contacts[0].whatsapp = profile.whatsapp
        created.contacts[0].platformAccount = profile.platform.platformAccount
      }
      targetCompanyId = created.id
      targetCompanyName = created.name
    } else {
      return null
    }

    // 完整迁移历史邮件、会话、跟进至公司时间线
    profile.timelines.forEach((tl) => {
      crm.state.timelineEvents.unshift({
        id: `tl-mig-${tl.id}`,
        companyId: targetCompanyId,
        occurredAt: tl.occurredAt,
        category: tl.category === 'follow_up' ? 'sales_comm' : tl.category === 'email' ? 'email' : tl.category === 'chat' ? 'chat' : 'org_merge',
        direction: tl.direction,
        actor: tl.actor,
        contactName: lead.name,
        title: `[线索 ${lead.leadCode} 继承] ${tl.title}`,
        summary: tl.summary,
        obstacle: tl.obstacle,
        nextPlan: tl.nextPlan,
      })
    })

    // 完整迁移未结回访日程（保留原约定日期）
    let migratedTasks = 0
    crm.state.tasks.forEach((t) => {
      if (t.targetType === 'lead' && t.targetId === lead.id && t.status !== 'completed') {
        t.targetType = 'company'
        t.targetId = targetCompanyId
        t.targetName = targetCompanyName
        t.note = `${t.note} [已随线索 ${lead.leadCode} 转化为公司客户，完整继承原承诺日期]`
        migratedTasks += 1
      }
    })

    lead.convertedCompanyId = targetCompanyId
    if (!profile.tags.includes('已转客户')) {
      profile.tags.push('已转客户')
    }
    profile.timelines.unshift({
      id: `lt-conv-${Date.now()}`,
      leadId: lead.id,
      occurredAt: nowStr,
      category: 'system',
      direction: 'system',
      actor: crm.currentUser.value.name,
      title: `已转化为公司客户：${targetCompanyName}`,
      summary: `保留原线索编号 ${lead.leadCode}，完整迁移 ${profile.timelines.length} 条互动历史与 ${migratedTasks} 条未结回访日程。`,
    })
    profile.auditLogs.unshift({
      id: `la-conv-${Date.now()}`,
      occurredAt: nowStr,
      actor: crm.currentUser.value.name,
      action: '转化为公司客户',
      detail: `关联至 ${targetCompanyName} (${targetCompanyId})，继承历史与待办 ${migratedTasks} 项`,
    })

    saveLocalState()
    pushBusEvent(
      '05 线索库',
      '06 公司客户 / 01 My工作台',
      crm.currentUser.value.name,
      `将线索「${lead.name}」(${lead.leadCode}) 转化为公司客户「${targetCompanyName}」，继承 ${migratedTasks} 条未结日程`
    )
    notifyToast(`转化成功！「${lead.name}」已关联至「${targetCompanyName}」，历史与日程已完整继承！`)
    return targetCompanyId
  }

  function batchImportLeads(
    rows: {
      name: string
      gender: '男' | '女' | '未知'
      companyName: string
      industry: string
      title: string
      country: string
      city: string
      interestedMaterial: string
      email: string
      phone: string
      whatsapp: string
      linkedin: string
      source: '官网' | '展会' | '公开名录' | '历史合规表格' | '社媒'
      campaignOrSession: string
      inviterName: string
      inviterDept: string
      invitedAt: string
      newsSubscribed: boolean
      tags: string[]
    }[],
    options: { assignToMe: boolean; fileName: string }
  ): number {
    if (crm.currentUser.value.role === 'auditor') {
      notifyToast('权限拦截：审核岗不可批量导入线索', 'warning')
      return 0
    }
    const nowStr = formatNowTimestamp()
    const baseTs = Date.now()
    const ownerName = options.assignToMe ? crm.currentUser.value.name : null
    let importedCount = 0

    rows.forEach((row, idx) => {
      if (!row.name.trim() || !row.companyName.trim()) return
      if (isCompanyBlacklisted(row.companyName)) return

      const id = `lead-imp-${baseTs}-${idx}`
      const leadCode = `LD-2026-${Math.floor(500 + ((baseTs + idx * 17) % 450))}`
      const summarySource: SharedLeadSummary['source'] =
        row.source === '历史合规表格' ? '公开名录' : row.source

      const newLead: SharedLeadSummary = {
        id,
        leadCode,
        name: row.name.trim(),
        companyName: row.companyName.trim(),
        title: row.title.trim() || '采购负责人',
        country: row.country.trim() || '美国',
        interestedMaterial: row.interestedMaterial.trim() || '废铜',
        registerStatus: '未注册',
        source: summarySource,
        ownerName,
        mailStatus: row.email.trim() ? '可发送' : '退信',
        createdAt: nowStr.slice(0, 10),
      }
      crm.state.leads.unshift(newLead)

      const completeness = computeLeadCompleteness({
        name: newLead.name,
        companyName: newLead.companyName,
        title: newLead.title,
        country: newLead.country,
        email: row.email,
        phone: row.phone,
        whatsapp: row.whatsapp,
        linkedin: row.linkedin,
        city: row.city,
        industry: row.industry,
        gender: row.gender,
      })

      localState.profiles[id] = {
        leadId: id,
        gender: row.gender || '未知',
        industry: row.industry.trim() || '再生金属回收',
        email: row.email.trim(),
        phone: row.phone.trim(),
        whatsapp: row.whatsapp.trim() || undefined,
        linkedin: row.linkedin.trim() || undefined,
        city: row.city.trim() || '-',
        profileCompleteness: completeness,
        tags: row.tags.length ? row.tags : [row.source, 'Excel导入'],
        newsSubscribed: Boolean(row.newsSubscribed),
        lastContactAt: null,
        lastEffectiveCommAt: null,
        attribution: {
          firstSource: row.source,
          campaignOrSession: row.campaignOrSession.trim() || `Excel 批量导入 (${options.fileName})`,
          inviterName: row.inviterName.trim() || crm.currentUser.value.name,
          inviterDept: row.inviterDept.trim() || crm.currentUser.value.department,
          invitedAt: row.invitedAt.trim() || nowStr,
        },
        platform: {
          syncStatus: 'normal',
          profileCompleteness: completeness,
          leadsPosts: [],
          priceViews: [],
          newsSubscriptions: row.newsSubscribed ? ['每日废料行情与政策新闻'] : [],
          recentNewsReads: [],
        },
        timelines: [
          {
            id: `lt-imp-${baseTs}-${idx}`,
            leadId: id,
            occurredAt: nowStr,
            category: 'system',
            direction: 'system',
            actor: crm.currentUser.value.name,
            title: `Excel 批量导入建档（${row.source}）`,
            summary: `来源文件：${options.fileName} · 场次/渠道：${row.campaignOrSession || row.source}。`,
          },
        ],
        auditLogs: [
          {
            id: `la-imp-${baseTs}-${idx}`,
            occurredAt: nowStr,
            actor: crm.currentUser.value.name,
            action: 'Excel 批量导入',
            detail: `编号 ${leadCode}，文件 ${options.fileName}，${ownerName ? `归属 ${ownerName}` : '进入线索公海'}`,
          },
        ],
      }

      if (ownerName) {
        crm.upsertSharedTask({
          targetType: 'lead',
          targetId: id,
          targetName: `${newLead.name} (${newLead.companyName})`,
          contactName: newLead.name,
          taskCategory: '线索首联',
          title: `导入线索首联：联系 ${newLead.name}（${newLead.interestedMaterial}）`,
          dueDate: getDynamicDateOffset(1),
          dueTime: '10:30',
          ownerName,
          note: `来自 Excel 批量导入 (${options.fileName})`,
        })
      }

      importedCount += 1
    })

    if (importedCount > 0) {
      saveLocalState()
      pushBusEvent(
        '05 线索库',
        ownerName ? '01 My工作台 / 04 客户查重' : '04 客户查重',
        crm.currentUser.value.name,
        `通过 Excel (${options.fileName}) 批量导入 ${importedCount} 条线索${ownerName ? '至我的线索' : '至线索公海'}`
      )
      notifyToast(
        `批量导入成功：已入库 ${importedCount} 条线索${ownerName ? '（归入【我的线索】并生成首联待办）' : '（放入【线索公海】）'}！`
      )
    }
    return importedCount
  }

  return {
    localState,
    getLeadProfile,
    shouldMaskLeadForUser,
    canEditLeadForUser,
    canAssignOrConvertLeadForUser,
    isCompanyBlacklisted,
    evaluateLeadSegment,
    claimLeadFromPool,
    assignOrTransferLead,
    autoAssignLeadByRule,
    releaseLeadToPool,
    batchClaimLeadsFromPool,
    batchAssignLeads,
    batchScheduleFirstContactDirect,
    createNewLead,
    batchImportLeads,
    updateLeadProfile,
    sendQuickEmailToLead,
    recordLeadFollowUp,
    completeLeadTask,
    rescheduleLeadTask,
    addLeadTag,
    removeLeadTag,
    saveLeadSegmentAndExecute,
    getSegmentLiveLeads,
    executeExistingLeadSegment,
    refreshDynamicLeadSegment,
    renameLeadSegment,
    duplicateLeadSegment,
    toggleArchiveLeadSegment,
    canDeleteLeadSegment,
    deleteLeadSegment,
    addMemberToStaticSegment,
    removeMemberFromStaticSegment,
    convertLeadToCompany,
  }
}
