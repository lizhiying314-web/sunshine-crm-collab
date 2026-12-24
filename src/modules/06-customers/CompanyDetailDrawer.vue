<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue'
import {
  X,
  ShieldAlert,
  ExternalLink,
  Clock,
  CheckCircle2,
  Sparkles,
  Building2,
  Users,
  Activity,
  Award,
  FileCheck2,
  Copy,
  Send,
  CalendarClock,
  UserCheck,
  AlertCircle,
} from 'lucide-vue-next'
import type {
  CompanyAccount,
  CreditGrade,
  DealOpportunity,
  MembershipGrantType,
  MembershipTier,
  TimelineEvent,
} from '../../shared/types'
import {
  canEditCompanyForUser,
  canTransferCompanyForUser,
  maskSensitiveText,
  notifyToast,
  shouldMaskCompanyForUser,
  useCrmStore,
} from '../../shared/crmSharedStore'

const props = defineProps<{
  company: CompanyAccount
}>()

const emit = defineEmits<{ (e: 'close'): void }>()
const store = useCrmStore()

type DrawerTab = 'timeline' | 'platform' | 'credit' | 'membership' | 'contacts' | 'profile'
const activeTab = ref<DrawerTab>('timeline')
const timelineFilter = ref<'all' | TimelineEvent['category']>('all')
const drawerElRef = ref<HTMLElement | null>(null)
const lostDealTargetId = ref<string | null>(null)
const lostDealForm = reactive({
  reason: '客户本季度采购预算暂缓，约定下月复查货源需求',
  recheckDate: '2027-01-15',
})

// 未认领公海客户或他人私海客户对普通销售脱敏；审核岗/本人/主管只读或可写校验（PDF P14）
const shouldMaskContacts = computed(() =>
  shouldMaskCompanyForUser(props.company, store.currentUser.value)
)

const canEditThisCompany = computed(() =>
  canEditCompanyForUser(props.company, store.currentUser.value)
)

const canTransferThisCompany = computed(() =>
  canTransferCompanyForUser(props.company, store.currentUser.value)
)

const readonlyReason = computed(() => {
  if (props.company.isBlacklisted) return null // 黑名单已有专门红色警示条
  if (store.currentUser.value.role === 'auditor') {
    return '当前为「平台审核岗」视角：仅查阅企业资质与店铺审核资料，不可认领客户、记录销售跟进或转交归属（规划稿 P14）。'
  }
  if (props.company.ownerName === null) {
    return '当前公司位于公海池：普通业务员视角下联系方式已脱敏，点击右上角「认领至我的客户」后即可解锁完整联系信息并登记跟进。'
  }
  if (!canEditThisCompany.value) {
    return `当前公司归属于「${props.company.ownerName}」：跨业务员查阅时联系方式已脱敏且处于只读保护状态（组长/总经理视角可跨组督办转派）。`
  }
  return null
})

const companyEvents = computed(() => {
  return store.state.timelineEvents
    .filter((e) => e.companyId === props.company.id)
    .filter((e) => (timelineFilter.value === 'all' ? true : e.category === timelineFilter.value))
})

const openCompanyTasks = computed(() =>
  store.state.tasks.filter(
    (t) => t.targetType === 'company' && t.targetId === props.company.id && t.status !== 'completed'
  )
)

// 1. 记录新跟进 & 可选安排下次日程表单
const followUpForm = reactive({
  contactName: '',
  communicationMode: 'inbound_effective' as 'outbound_only' | 'inbound_effective',
  channel: 'sales_comm' as TimelineEvent['category'],
  title: '',
  summary: '',
  obstacle: '',
  scheduleNext: false,
  nextTaskCategory: '常规跟进' as '续费回访' | '客户回信' | '线索首联' | '认证补件' | '常规跟进',
  nextTitle: '',
  nextDate: '2026-12-26',
  nextTime: '14:30',
})

// 2. 信用评估人工确认表单
const creditForm = reactive({
  grade: props.company.aiCredit.confirmedGrade === 'Unrated'
    ? props.company.aiCredit.suggestedGrade
    : props.company.aiCredit.confirmedGrade,
  note: props.company.aiCredit.reviewNote || '',
})

// 3. 新增联系人表单
const showAddContact = ref(false)
const newContactForm = reactive({
  name: '',
  title: '',
  email: '',
  phone: '',
  whatsapp: '',
  isPrimary: false,
})

// 4. 新增会员周期表单
const showAddPeriod = ref(false)
const newPeriodForm = reactive({
  periodLabel: '2027 年度续签会员',
  tier: 'Gold' as MembershipTier,
  grantType: 'paid_annual' as MembershipGrantType,
  startDate: '2026-12-27',
  endDate: '2027-12-26',
  amountUsd: 999,
  approver: '',
})

// 5. 任务改期 / 办结迷你状态
const rescheduleTargetId = ref<string | null>(null)
const rescheduleDate = ref('2026-12-27')
const rescheduleReason = ref('客户采购会推迟，约定新时间回访')

// 6. 归属转交表单
const transferForm = reactive({
  newOwner: '',
  reason: '按北美/欧洲区域分工调整客户归属，未结任务一并移交',
})

watch(
  () => props.company,
  (comp) => {
    transferForm.newOwner = ''
    lostDealTargetId.value = null
    drawerElRef.value?.scrollTo({ top: 0, behavior: 'smooth' })
    const primary = comp.contacts.find((c) => c.isPrimary) || comp.contacts[0]
    followUpForm.contactName = primary?.name || '主联系人'
    creditForm.grade =
      comp.aiCredit.confirmedGrade === 'Unrated' ? comp.aiCredit.suggestedGrade : comp.aiCredit.confirmedGrade
    creditForm.note = comp.aiCredit.reviewNote || ''
  },
  { immediate: true }
)

function submitFollowUp() {
  if (!followUpForm.title.trim() || !followUpForm.summary.trim()) {
    notifyToast('请填写跟进主题与沟通结论', 'warning')
    return
  }
  if (props.company.isBlacklisted) {
    notifyToast('黑名单禁联企业禁止登记对外营销联系！', 'warning')
    return
  }
  store.recordCompanyFollowUp({
    companyId: props.company.id,
    contactName: followUpForm.contactName || '主联系人',
    communicationMode: followUpForm.communicationMode,
    channel: followUpForm.channel,
    title: followUpForm.title.trim(),
    summary: followUpForm.summary.trim(),
    obstacle: followUpForm.obstacle.trim() || undefined,
    nextPlan: followUpForm.scheduleNext ? `${followUpForm.nextDate} ${followUpForm.nextTitle}` : undefined,
  })

  if (followUpForm.scheduleNext && followUpForm.nextTitle.trim()) {
    const res = store.upsertSharedTask({
      targetType: 'company',
      targetId: props.company.id,
      targetName: props.company.name,
      contactName: followUpForm.contactName || '主联系人',
      taskCategory: followUpForm.nextTaskCategory,
      title: followUpForm.nextTitle.trim(),
      dueDate: followUpForm.nextDate,
      dueTime: followUpForm.nextTime,
      ownerName: props.company.ownerName || store.currentUser.value.name,
      note: `由公司档案跟进创建，已同步至 My工作台`,
    })
    if (!res.created) {
      notifyToast('提示：该公司同类型未结任务已存在，已自动沿用原未结任务（同一事项不重复派单）', 'info')
    }
  }

  followUpForm.title = ''
  followUpForm.summary = ''
  followUpForm.obstacle = ''
  followUpForm.scheduleNext = false
}

function handleUseAiDraft() {
  activeTab.value = 'timeline'
  followUpForm.communicationMode = 'outbound_only'
  followUpForm.channel = 'email'
  followUpForm.title = '发送 AI 背调参谋定制英文跟进邮件'
  followUpForm.summary = props.company.aiCredit.englishReplyDraft
  notifyToast('已将英文回复草稿填入「跟进与时间线」表单，确认后即可提交！', 'info')
}

async function copyEnglishDraft() {
  await navigator.clipboard.writeText(props.company.aiCredit.englishReplyDraft)
  notifyToast('已复制 AI 英文回复草稿！')
}

function submitCreditConfirm() {
  store.confirmCompanyCreditGrade(props.company.id, creditForm.grade as CreditGrade, creditForm.note)
}

function submitNewContact() {
  if (!newContactForm.name.trim()) {
    notifyToast('请输入联系人姓名', 'warning')
    return
  }
  store.addContactToCompany(props.company.id, {
    name: newContactForm.name.trim(),
    title: newContactForm.title.trim() || '业务联系人',
    isPrimary: newContactForm.isPrimary,
    email: newContactForm.email.trim(),
    phone: newContactForm.phone.trim(),
    whatsapp: newContactForm.whatsapp.trim() || undefined,
    mailStatus: newContactForm.email.trim() ? 'deliverable' : 'missing',
    employmentStatus: 'active',
    tenureStart: '2026-12',
  })
  newContactForm.name = ''
  newContactForm.title = ''
  newContactForm.email = ''
  newContactForm.phone = ''
  newContactForm.whatsapp = ''
  newContactForm.isPrimary = false
  showAddContact.value = false
}

function submitNewPeriod() {
  store.addMembershipPeriod(props.company.id, {
    periodLabel: newPeriodForm.periodLabel,
    tier: newPeriodForm.tier,
    grantType: newPeriodForm.grantType,
    startDate: newPeriodForm.startDate,
    endDate: newPeriodForm.endDate,
    amountUsd: Number(newPeriodForm.amountUsd) || 0,
    approver: newPeriodForm.approver || store.currentUser.value.name,
    renewalStatus:
      newPeriodForm.grantType === 'paid_annual' || newPeriodForm.grantType === 'upgrade_diff'
        ? 'renewed'
        : 'trial_active',
    quotas: {
      marketViewsLimit: newPeriodForm.tier === 'Bronze' ? 20 : 'Unlimited',
      marketViewsUsed: 0,
      leadsViewsLimit: 30,
      leadsViewsUsed: 0,
      activePostsCount: props.company.sunshineLeadsPosts.length,
      serviceDeliverables: '新周期权益额度已初始化（注：店铺上线仍需在现有平台后台通过审核）',
    },
    outcomes: {
      validSupplyDemandPosts: 0,
      unlockedPartners: 0,
      directChatsInitiated: 0,
      inquiriesReceived: 0,
      effectiveReplies: 0,
    },
  })
  showAddPeriod.value = false
}

function submitReschedule(taskId: string) {
  store.rescheduleTask(taskId, rescheduleDate.value, '15:00', rescheduleReason.value)
  rescheduleTargetId.value = null
}

function verificationLabel(status: CompanyAccount['verificationStatus']) {
  const map: Record<CompanyAccount['verificationStatus'], { text: string; cls: string }> = {
    unsubmitted: { text: '未提交认证（销售先行建档）', cls: 'crm-badge-neutral' },
    pending_review: { text: '待现有平台审核', cls: 'crm-badge-info' },
    rejected_notified: { text: '认证驳回 · 已提醒客户补件', cls: 'crm-badge-danger' },
    resubmitted_pending: { text: '客户已重交补件 · 待审核岗复审', cls: 'crm-badge-warning' },
    verified: { text: '企业认证已通过', cls: 'crm-badge-success' },
  }
  return map[status]
}

function storeStatusLabel(status: CompanyAccount['storeStatus']) {
  const map: Record<CompanyAccount['storeStatus'], { text: string; cls: string }> = {
    not_created: { text: '未建店铺', cls: 'crm-badge-neutral' },
    draft: { text: '店铺草稿', cls: 'crm-badge-neutral' },
    pending_audit: { text: '店招/视频待审（未上线）', cls: 'crm-badge-warning' },
    rejected: { text: '店铺审核驳回', cls: 'crm-badge-danger' },
    online: { text: '店铺已上线', cls: 'crm-badge-success' },
  }
  return map[status]
}

const dealStages: DealOpportunity['stage'][] = [
  '初步接洽',
  '意向与体验',
  '报价及形式发票(PI)',
  '收款核验',
  '赢单开通',
]
</script>

<template>
  <div class="detail-backdrop" @click.self="emit('close')">
    <div ref="drawerElRef" class="detail-drawer" role="dialog" aria-modal="true" :aria-label="company.name">
      <!-- 1. 顶部企业标识头 -->
      <header class="detail-header">
        <div class="dh-left">
          <div class="dh-code-row">
            <span class="dh-code">{{ company.companyCode }}</span>
            <span class="crm-badge crm-badge-neutral">{{ company.country }} · {{ company.city }}</span>
            <span class="crm-badge crm-badge-brand">{{ company.companyType }}</span>
            <span
              class="crm-badge"
              :class="company.aiCredit.confirmedGrade === 'Unrated' ? 'crm-badge-neutral' : 'crm-badge-teal'"
            >
              信用评估：{{
                company.aiCredit.confirmedGrade === 'Unrated'
                  ? `待确认 (AI建议 ${company.aiCredit.suggestedGrade})`
                  : `${company.aiCredit.confirmedGrade} 级`
              }}
            </span>
          </div>
          <h2 class="dh-name">{{ company.name }}</h2>
          <div class="dh-materials">
            主营品类：<strong>{{ company.mainMaterials.join(' / ') }}</strong>
            <template v-if="company.isriSpecs"> · 国际标准：<code>{{ company.isriSpecs }}</code></template>
          </div>
        </div>

        <div class="dh-actions">
          <button
            v-if="company.ownerName === null && !company.isBlacklisted"
            type="button"
            class="crm-btn crm-btn-primary"
            @click="store.claimCompanyFromPool(company.id)"
          >
            <UserCheck :size="15" /> 认领至「我的客户」
          </button>
          <button type="button" class="crm-btn crm-btn-outline" @click="emit('close')">
            <X :size="15" /> 关闭档案
          </button>
        </div>
      </header>

      <!-- 黑名单禁联警示条 -->
      <div v-if="company.isBlacklisted" class="blacklist-banner">
        <ShieldAlert :size="18" />
        <div>
          <strong>【整企禁联黑名单】禁止任何对外营销发信、客群派单或公海流转！</strong>
          <p>封禁原因：{{ company.blacklistReason }}（复核审批：{{ company.blacklistApprovedBy }}）</p>
        </div>
      </div>

      <!-- 权限脱敏与只读保护提示条（PDF P14） -->
      <div v-else-if="readonlyReason" class="readonly-banner">
        <AlertCircle :size="16" />
        <span>{{ readonlyReason }}</span>
      </div>

      <!-- 2. 固定跟进摘要卡（严格对齐 PDF P13：展示负责人、跟进次数、最近联系、有效沟通、平台行为与下次日程） -->
      <section class="pinned-summary">
        <div class="ps-grid">
          <div class="ps-item">
            <span class="ps-label">当前负责人 / 阶段</span>
            <strong class="ps-val">{{ company.ownerName || '公海（待认领）' }}</strong>
            <span class="ps-sub">阶段：{{ company.followUpStage === 'following' ? '跟进中' : company.followUpStage === 'public_pool' ? '公海' : company.followUpStage === 'pending_first' ? '待首联' : company.followUpStage }}</span>
          </div>
          <div class="ps-item">
            <span class="ps-label">最近联系时间（单向发出即更）</span>
            <strong class="ps-val tabular-nums">{{ company.lastContactAt || '暂无记录' }}</strong>
            <span class="ps-sub">累计跟进 {{ company.followUpCount }} 次</span>
          </div>
          <div class="ps-item highlight-comm">
            <span class="ps-label">最近有效沟通（客户实质回复）</span>
            <strong class="ps-val tabular-nums" :class="{ 'text-danger': company.effectiveCommCount30d === 0 && company.syncStatus !== 'anomaly' }">
              {{ company.lastEffectiveCommAt || '暂无实质回复' }}
            </strong>
            <span class="ps-sub">近 30 天有效沟通：<strong>{{ company.effectiveCommCount30d }} 次</strong></span>
          </div>
          <div class="ps-item">
            <span class="ps-label">最近平台行为 / 会员到期</span>
            <strong v-if="company.syncStatus === 'anomaly'" class="ps-val text-warning">
              ⚠ 同步异常待核实（勿判未活跃）
            </strong>
            <strong v-else class="ps-val tabular-nums">
              {{ company.browsingInterests.lastActiveAt || '尚未登录' }}
            </strong>
            <span class="ps-sub">
              会员：{{ company.currentTier }}（{{ company.membershipExpireDate ? `${company.membershipExpireDate} 到期` : company.membershipState }}）
            </span>
          </div>
        </div>

        <!-- 当前障碍与关联工作台未结任务条 -->
        <div class="ps-bottom-bar">
          <div class="ps-obstacle">
            <AlertCircle :size="14" class="obs-icon" />
            <span><strong>最近阻碍 / 关注点：</strong>{{ company.currentObstacle || '推进顺畅，暂无阻碍记录' }}</span>
          </div>

          <div v-if="openCompanyTasks.length" class="ps-task-strip">
            <div v-for="task in openCompanyTasks" :key="task.id" class="ps-task-chip">
              <CalendarClock :size="14" />
              <span>
                下次日程（与 My工作台共用）：<strong>{{ task.dueDate }} {{ task.dueTime }} · {{ task.title }}</strong>
                <em v-if="task.status === 'overdue'" class="overdue-tag">已逾期</em>
              </span>
              <button
                type="button"
                class="crm-btn crm-btn-outline crm-btn-sm"
                @click="rescheduleTargetId = rescheduleTargetId === task.id ? null : task.id"
              >
                改期
              </button>
              <button
                type="button"
                class="crm-btn crm-btn-teal crm-btn-sm"
                @click="store.completeTaskAndOptionalNext(task.id, '已完成客户回访并核对意向')"
              >
                记为完成
              </button>

              <div v-if="rescheduleTargetId === task.id" class="reschedule-pop">
                <input v-model="rescheduleDate" type="date" class="crm-input" />
                <input v-model="rescheduleReason" type="text" class="crm-input" placeholder="改期原因（保留原时间轨迹）" />
                <button type="button" class="crm-btn crm-btn-primary crm-btn-sm" @click="submitReschedule(task.id)">
                  确认改期
                </button>
              </div>
            </div>
          </div>
        </div>
      </section>

      <!-- 3. 六大业务标签栏 -->
      <nav class="detail-tabs">
        <button type="button" :class="{ active: activeTab === 'timeline' }" @click="activeTab = 'timeline'">
          <Clock :size="14" /> 跟进与统一时间线
        </button>
        <button type="button" :class="{ active: activeTab === 'platform' }" @click="activeTab = 'platform'">
          <Activity :size="14" /> 企业平台动态（双市场/审核）
        </button>
        <button type="button" :class="{ active: activeTab === 'credit' }" @click="activeTab = 'credit'">
          <Sparkles :size="14" /> AI 背调与信用评估
        </button>
        <button type="button" :class="{ active: activeTab === 'membership' }" @click="activeTab = 'membership'">
          <Award :size="14" /> 商机与会员周期 ({{ company.membershipPeriods.length }})
        </button>
        <button type="button" :class="{ active: activeTab === 'contacts' }" @click="activeTab = 'contacts'">
          <Users :size="14" /> 联系人与关联企业 ({{ company.contacts.length }})
        </button>
        <button type="button" :class="{ active: activeTab === 'profile' }" @click="activeTab = 'profile'">
          <Building2 :size="14" /> 企业资料与归属交接
        </button>
      </nav>

      <!-- 4. 标签页主体内容 -->
      <div class="detail-body" :key="activeTab">
        <!-- TAB 1: 跟进与统一时间线 -->
        <div v-if="activeTab === 'timeline'" class="tab-pane">
          <div class="crm-card form-box">
            <h3>记录本次沟通 &amp; 安排下次回访（同步至 01 My工作台）</h3>
            <div class="form-grid-2">
              <label class="field">
                <span>沟通对象（公司联系人）</span>
                <select v-model="followUpForm.contactName" class="crm-select">
                  <option v-for="ct in company.contacts" :key="ct.id" :value="ct.name">
                    {{ ct.name }} ({{ ct.title }})
                  </option>
                </select>
              </label>
              <label class="field">
                <span>沟通性质（规划稿 P7 核心口径区分）</span>
                <select v-model="followUpForm.communicationMode" class="crm-select">
                  <option value="inbound_effective">客户作出实质回复 / 双向沟通（更新最近有效沟通时间）</option>
                  <option value="outbound_only">销售单向发信 / 留言未回（仅更新最近联系时间）</option>
                </select>
              </label>
              <label class="field">
                <span>渠道分类</span>
                <select v-model="followUpForm.channel" class="crm-select">
                  <option value="sales_comm">电话 / 会议跟进</option>
                  <option value="email">往来邮件归档</option>
                  <option value="chat">WhatsApp / 微信即时会话</option>
                </select>
              </label>
              <label class="field">
                <span>沟通摘要标题</span>
                <input v-model="followUpForm.title" class="crm-input" placeholder="如：核对 2027 续签 PI 与新供应商需求" />
              </label>
            </div>
            <label class="field mt-8">
              <span>沟通详细结论</span>
              <textarea v-model="followUpForm.summary" rows="2" class="crm-textarea" placeholder="记录客户真实反馈、采购规格或报价异议…"></textarea>
            </label>
            <div class="form-grid-2 mt-8">
              <label class="field">
                <span>当前阻碍（选填，将更新顶部固定摘要）</span>
                <input v-model="followUpForm.obstacle" class="crm-input" placeholder="如：等待采购总监审批预算 / 缺少营业执照扫描件" />
              </label>
              <div class="field checkbox-row">
                <label class="chk-label">
                  <input v-model="followUpForm.scheduleNext" type="checkbox" />
                  <span>同时约定下一步日程任务（自动防重并同步工作台）</span>
                </label>
              </div>
            </div>

            <div v-if="followUpForm.scheduleNext" class="next-task-subbox">
              <select v-model="followUpForm.nextTaskCategory" class="crm-select">
                <option value="续费回访">续费回访</option>
                <option value="客户回信">客户回信</option>
                <option value="认证补件">认证补件</option>
                <option value="常规跟进">常规跟进</option>
              </select>
              <input v-model="followUpForm.nextTitle" class="crm-input" placeholder="下次待办事项内容…" />
              <input v-model="followUpForm.nextDate" type="date" class="crm-input" />
              <input v-model="followUpForm.nextTime" type="time" class="crm-input" />
            </div>

            <div class="form-footer">
              <button
                type="button"
                class="crm-btn crm-btn-primary"
                :disabled="!canEditThisCompany"
                @click="submitFollowUp"
              >
                <Send :size="13" /> {{ canEditThisCompany ? '保存跟进记录' : '只读保护（请先认领或切换负责人）' }}
              </button>
            </div>
          </div>

          <!-- 统一时间线过滤与列表 -->
          <div class="timeline-header">
            <h3>企业统一时间线（汇总全联系人沟通、平台行为、组织与合并轨迹）</h3>
            <div class="tl-filters">
              <button type="button" :class="{ active: timelineFilter === 'all' }" @click="timelineFilter = 'all'">全部</button>
              <button type="button" :class="{ active: timelineFilter === 'sales_comm' }" @click="timelineFilter = 'sales_comm'">跟进记录</button>
              <button type="button" :class="{ active: timelineFilter === 'email' }" @click="timelineFilter = 'email'">邮件</button>
              <button type="button" :class="{ active: timelineFilter === 'chat' }" @click="timelineFilter = 'chat'">即时会话</button>
              <button type="button" :class="{ active: timelineFilter === 'platform_event' }" @click="timelineFilter = 'platform_event'">平台事件</button>
              <button type="button" :class="{ active: timelineFilter === 'org_merge' }" @click="timelineFilter = 'org_merge'">变更与合并</button>
            </div>
          </div>

          <div class="timeline-list">
            <div v-for="ev in companyEvents" :key="ev.id" class="tl-card crm-card">
              <div class="tl-card-head">
                <span class="tl-time tabular-nums">{{ ev.occurredAt }}</span>
                <span
                  class="crm-badge"
                  :class="
                    ev.direction === 'inbound_effective'
                      ? 'crm-badge-success'
                      : ev.direction === 'outbound_only'
                        ? 'crm-badge-neutral'
                        : 'crm-badge-info'
                  "
                >
                  {{
                    ev.direction === 'inbound_effective'
                      ? '有效双向沟通'
                      : ev.direction === 'outbound_only'
                        ? '单向触达'
                        : '平台/系统事件'
                  }}
                </span>
                <strong>{{ ev.title }}</strong>
                <span class="tl-actor">经办/触发：{{ ev.actor }} <template v-if="ev.contactName">· 联系人：{{ ev.contactName }}</template></span>
              </div>
              <p class="tl-summary">{{ ev.summary }}</p>
              <div v-if="ev.obstacle || ev.nextPlan" class="tl-tags">
                <span v-if="ev.obstacle" class="tl-obstacle">阻碍：{{ ev.obstacle }}</span>
                <span v-if="ev.nextPlan" class="tl-next">下一步：{{ ev.nextPlan }}</span>
              </div>
            </div>
          </div>
        </div>

        <!-- TAB 2: 企业平台动态（对齐 SUNSHINE 官网 V1.0.1 + 手写批注“跳转现有平台审核”） -->
        <div v-else-if="activeTab === 'platform'" class="tab-pane">
          <!-- 8 节点全链路状态总览（PDF P13: 独立展示归属、注册、资料、企业认证、会员、店铺、发布和解锁） -->
          <div class="crm-card chain-box">
            <div class="chain-top">
              <h3>SUNSHINE 客户全链路状态总览（认证与店铺各自独立记录）</h3>
              <span v-if="company.syncStatus === 'anomaly'" class="crm-badge crm-badge-warning">
                数据同步延迟异常 · 严禁直接判定为未活跃
              </span>
            </div>
            <div class="chain-steps">
              <div class="chain-step done">
                <span>1. 客户归属</span>
                <strong>{{ company.ownerName || '公海' }}</strong>
              </div>
              <div class="chain-step" :class="{ done: company.isRegistered }">
                <span>2. 平台注册</span>
                <strong>{{ company.isRegistered ? '已注册账号' : '未注册' }}</strong>
              </div>
              <div class="chain-step" :class="{ done: company.profileCompleteness >= 80 }">
                <span>3. 企业资料</span>
                <strong>完整度 {{ company.profileCompleteness }}%</strong>
              </div>
              <div class="chain-step" :class="{ done: company.verificationStatus === 'verified' }">
                <span>4. 企业认证</span>
                <strong>{{ verificationLabel(company.verificationStatus).text }}</strong>
              </div>
              <div class="chain-step" :class="{ done: company.currentTier !== 'None' }">
                <span>5. 会员等级</span>
                <strong>{{ company.currentTier }} ({{ company.membershipState }})</strong>
              </div>
              <div class="chain-step" :class="{ done: company.storeStatus === 'online' }">
                <span>6. 店铺上线</span>
                <strong>{{ storeStatusLabel(company.storeStatus).text }}</strong>
              </div>
              <div class="chain-step" :class="{ done: company.sunshineLeadsPosts.length > 0 }">
                <span>7. 供求发布</span>
                <strong>有效 {{ company.sunshineLeadsPosts.length }} 条</strong>
              </div>
              <div class="chain-step" :class="{ done: (company.membershipPeriods[0]?.outcomes.unlockedPartners || 0) > 0 }">
                <span>8. 商机解锁</span>
                <strong>已解锁 {{ company.membershipPeriods[0]?.outcomes.unlockedPartners || 0 }} 家</strong>
              </div>
            </div>

            <!-- 顶部权益余量条 -->
            <div v-if="company.membershipPeriods[0]" class="quota-bar">
              <div>
                <span>Supply &amp; Demand Market 查看额度：</span>
                <strong>
                  已用 {{ company.membershipPeriods[0].quotas.marketViewsUsed }} /
                  {{ company.membershipPeriods[0].quotas.marketViewsLimit === 'Unlimited' ? '无限次' : `${company.membershipPeriods[0].quotas.marketViewsLimit} 次/月` }}
                </strong>
              </div>
              <div>
                <span>SUNSHINE Leads 联系查看额度：</span>
                <strong>
                  已用 {{ company.membershipPeriods[0].quotas.leadsViewsUsed }} / {{ company.membershipPeriods[0].quotas.leadsViewsLimit }} 次/月
                </strong>
              </div>
              <div>
                <span>运营交付进度：</span>
                <strong>{{ company.membershipPeriods[0].quotas.serviceDeliverables }}</strong>
              </div>
            </div>
          </div>

          <!-- 会议手写批注落地：审核类放在现有平台后台，CRM 提供对应状态与跳转入口 -->
          <div class="audit-bridge-grid">
            <div class="crm-card audit-card">
              <div class="audit-head">
                <div>
                  <span class="audit-eyebrow">企业资质认证状态（区分提醒补件/重交/通过）</span>
                  <h4><span class="crm-badge" :class="verificationLabel(company.verificationStatus).cls">{{ verificationLabel(company.verificationStatus).text }}</span></h4>
                </div>
                <a :href="company.platformAuditUrl" target="_blank" rel="noopener" class="crm-btn crm-btn-outline crm-btn-sm">
                  前往现有平台审核后台 <ExternalLink :size="12" />
                </a>
              </div>
              <p class="audit-note">版本与审核意见：{{ company.verificationVersionNote }}</p>
              <div v-if="!company.isBlacklisted" class="audit-sim-bar">
                <span class="sim-label">状态流转联调（P14/P20 三态分离）：</span>
                <button
                  v-if="company.verificationStatus === 'rejected_notified'"
                  type="button"
                  class="crm-btn crm-btn-soft crm-btn-sm"
                  @click="store.syncVerificationProgress(company.id, 'resubmitted_pending')"
                >
                  标记客户已重交补件（自动结案补件任务）
                </button>
                <button
                  v-if="company.verificationStatus === 'resubmitted_pending' || store.currentUser.value.role === 'auditor' || store.currentUser.value.role === 'manager'"
                  v-show="company.verificationStatus !== 'verified'"
                  type="button"
                  class="crm-btn crm-btn-teal crm-btn-sm"
                  @click="store.syncVerificationProgress(company.id, 'verified')"
                >
                  同步平台审核已通过
                </button>
              </div>
            </div>

            <div class="crm-card audit-card">
              <div class="audit-head">
                <div>
                  <span class="audit-eyebrow">Member Store 企业店铺审核状态</span>
                  <h4><span class="crm-badge" :class="storeStatusLabel(company.storeStatus).cls">{{ storeStatusLabel(company.storeStatus).text }}</span></h4>
                </div>
                <a :href="company.platformAuditUrl + '/store'" target="_blank" rel="noopener" class="crm-btn crm-btn-outline crm-btn-sm">
                  前往现有平台店铺审核 <ExternalLink :size="12" />
                </a>
              </div>
              <p class="audit-note">店招/简介/图集视频进度：{{ company.storeAuditNote }}</p>
            </div>
          </div>

          <!-- 双市场行为明细：SUNSHINE Leads + Supply & Demand Market -->
          <div class="crm-card market-card">
            <h3>SUNSHINE Leads 供求发布与解锁记录</h3>
            <div v-if="company.sunshineLeadsPosts.length" class="crm-table-wrap mt-8">
              <table class="crm-table">
              <thead>
                <tr>
                  <th>供求编号</th>
                  <th>方向</th>
                  <th>材料规格</th>
                  <th>数量/吨位</th>
                  <th>发布状态</th>
                  <th>已解锁互动对象</th>
                  <th>更新时间</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="p in company.sunshineLeadsPosts" :key="p.postCode">
                  <td><code>{{ p.postCode }}</code></td>
                  <td>
                    <span class="crm-badge" :class="p.direction === 'Buy' ? 'crm-badge-info' : 'crm-badge-brand'">
                      {{ p.direction === 'Buy' ? '采购求购 (Buy)' : '现货供应 (Sell)' }}
                    </span>
                  </td>
                  <td><strong>{{ p.material }}</strong></td>
                  <td>{{ p.quantity }}</td>
                  <td>{{ p.status === 'published' ? '审核通过展示中' : '草稿/待审(不计激活)' }}</td>
                  <td>{{ p.unlockedTargets.join('、') || '暂无解锁' }}</td>
                  <td class="tabular-nums">{{ p.updatedAt }}</td>
                </tr>
              </tbody>
              </table>
            </div>
            <p v-else class="empty-tip">该企业暂未在 SUNSHINE Leads 发布供求（若为体验期供应商，运营需核对权限、销售协助发布首条供应激活）。</p>
          </div>

          <div class="audit-bridge-grid">
            <div class="crm-card market-card">
              <h3>Supply &amp; Demand Market 及站内直联记录</h3>
              <ul v-if="company.marketInteractions.length" class="simple-list">
                <li v-for="m in company.marketInteractions" :key="m.id">
                  <div>
                    <span class="crm-badge crm-badge-neutral">{{ m.marketType }}</span>
                    <strong> {{ m.action }}</strong> → {{ m.counterparty }}
                  </div>
                  <span class="list-meta">
                    {{ m.occurredAt }} ·
                    <em :class="m.hasReply ? 'text-ok' : 'text-warn'">{{ m.hasReply ? '已有站内回应' : '暂无站内对话（需核实站外联系）' }}</em>
                  </span>
                </li>
              </ul>
              <p v-else class="empty-tip">暂无会员供需市场互动记录。</p>
            </div>

            <div class="crm-card market-card">
              <h3>行情价格订阅与搜索浏览兴趣（下次沟通切入话题）</h3>
              <div class="interest-group">
                <span>搜索关键词：</span>
                <strong>{{ company.browsingInterests.searchKeywords.join('、') || '暂无记录' }}</strong>
              </div>
              <div class="interest-group">
                <span>官网每日价格订阅：</span>
                <strong>{{ company.browsingInterests.priceSubscriptions.join('、') || '暂无订阅' }}</strong>
              </div>
              <div class="interest-group">
                <span>行业政策资讯阅读：</span>
                <strong>{{ company.browsingInterests.newsTopics.join('、') || '暂无记录' }}</strong>
              </div>
            </div>
          </div>
        </div>

        <!-- TAB 3: AI 背调与信用评估（手写批注重点圈注：信用评估 + 三维度分开看） -->
        <div v-else-if="activeTab === 'credit'" class="tab-pane">
          <div class="credit-tri-grid">
            <div class="crm-card tri-card highlight">
              <span class="tri-label">1. 企业信用评估（实力与合规）</span>
              <strong class="tri-big">
                {{
                  company.aiCredit.confirmedGrade === 'Unrated'
                    ? `待确认（AI预评 ${company.aiCredit.suggestedGrade} 级）`
                    : `${company.aiCredit.confirmedGrade} 级信用客户`
                }}
              </strong>
              <span class="tri-foot">
                {{ company.aiCredit.confirmedBy ? `由 ${company.aiCredit.confirmedBy} 于 ${company.aiCredit.confirmedAt} 复核` : '等待销售/主管人工核对背调依据后确认' }}
              </span>
            </div>
            <div class="crm-card tri-card">
              <span class="tri-label">2. 平台活跃度（独立维度）</span>
              <strong class="tri-big">{{ company.aiCredit.platformActivityLevel }}</strong>
              <span class="tri-foot">不与企业自身规模信用混同</span>
            </div>
            <div class="crm-card tri-card">
              <span class="tri-label">3. 付费 / 续签意向（独立维度）</span>
              <strong class="tri-big">{{ company.aiCredit.paymentIntentLevel }}</strong>
              <span class="tri-foot">结合近期沟通反馈与商机阶段评估</span>
            </div>
          </div>

          <div class="crm-card form-box">
            <h3>AI 企业背调档案与可核查依据</h3>
            <div class="bg-check-rows">
              <div><span>企业规模与场地：</span><strong>{{ company.aiCredit.companyScale }}</strong></div>
              <div><span>海关进出口提单记录：</span><strong>{{ company.aiCredit.importExportRecords }}</strong></div>
              <div><span>行业新闻与合规扫描：</span><strong>{{ company.aiCredit.newsAndCompliance }}</strong></div>
              <div>
                <span>数据核查来源依据：</span>
                <span v-for="src in company.aiCredit.evidenceSources" :key="src" class="crm-badge crm-badge-neutral mr-6">{{ src }}</span>
              </div>
            </div>

            <!-- 人工确认信用评估操作台 -->
            <div class="credit-confirm-box">
              <h4><FileCheck2 :size="15" /> 人工复核确认「企业信用评估等级」（S / A / B / C 级）</h4>
              <div class="cc-controls">
                <select v-model="creditForm.grade" class="crm-select">
                  <option value="S">S 级（头部战略核心伙伴 / 大型跨国集团）</option>
                  <option value="A">A 级（正规自有货场/工厂，高频进出口提单）</option>
                  <option value="B">B 级（中小型合规贸易/拆解企业）</option>
                  <option value="C">C 级（资质存疑 / 空壳或高风险禁联）</option>
                </select>
                <input
                  v-model="creditForm.note"
                  type="text"
                  class="crm-input flex-1"
                  placeholder="填写人工确认理由（如：已核实美国海关年提单量及APR认证）"
                />
                <button type="button" class="crm-btn crm-btn-primary" @click="submitCreditConfirm">
                  确认评级并留痕
                </button>
              </div>
            </div>
          </div>

          <div class="crm-card form-box">
            <div class="ai-coach-head">
              <h3>AI 跟进障碍诊断与英文回复建议</h3>
              <div class="ai-btns">
                <button type="button" class="crm-btn crm-btn-outline crm-btn-sm" @click="copyEnglishDraft">
                  <Copy :size="12" /> 复制英文草稿
                </button>
                <button type="button" class="crm-btn crm-btn-soft crm-btn-sm" @click="handleUseAiDraft">
                  一键带入跟进记录
                </button>
              </div>
            </div>
            <p class="coach-obstacle"><strong>障碍分析：</strong>{{ company.aiCredit.currentObstacleAnalysis }}</p>
            <ul v-if="company.aiCredit.suggestedTopics.length" class="coach-topics">
              <li v-for="tp in company.aiCredit.suggestedTopics" :key="tp">建议切入点：{{ tp }}</li>
            </ul>
            <div class="draft-box">{{ company.aiCredit.englishReplyDraft }}</div>
          </div>
        </div>

        <!-- TAB 4: 商机与会员周期（续费前会员使用成果核对 — PDF P19） -->
        <div v-else-if="activeTab === 'membership'" class="tab-pane">
          <div class="crm-card form-box">
            <div class="sec-head-inline">
              <h3>在跟商机推进（初步接洽 → 意向体验 → 报价及形式发票 PI → 收款核验 → 赢单开通）</h3>
            </div>
            <div v-if="company.deals.length" class="deal-list">
              <div v-for="deal in company.deals" :key="deal.id" class="deal-item">
                <div class="deal-top">
                  <div>
                    <strong>{{ deal.title }}</strong>
                    <span class="deal-meta">
                      预估金额：<strong>${{ deal.estimatedUsd }}</strong> · 预计成交：{{ deal.expectedCloseDate }}
                      <template v-if="deal.piNumber"> · 形式发票：<code>{{ deal.piNumber }}</code></template>
                    </span>
                  </div>
                  <span class="crm-badge crm-badge-brand">当前：{{ deal.stage }}</span>
                </div>
                <div class="stage-stepper">
                  <button
                    v-for="st in dealStages"
                    :key="st"
                    type="button"
                    class="stage-pill"
                    :class="{ current: deal.stage === st }"
                    :disabled="!canEditThisCompany"
                    @click="store.advanceDealStage(company.id, deal.id, st)"
                  >
                    {{ st }}
                  </button>
                  <button
                    type="button"
                    class="stage-pill lost-pill"
                    :class="{ current: deal.stage === '未成交' }"
                    :disabled="!canEditThisCompany"
                    @click="lostDealTargetId = lostDealTargetId === deal.id ? null : deal.id"
                  >
                    暂未成交 (登记原因与复查日)
                  </button>
                </div>
                <div v-if="deal.lostReason" class="cell-sub mt-4" style="color: #B45309">
                  未成交原因：{{ deal.lostReason }} <template v-if="deal.recheckDate">· 预约复查日：{{ deal.recheckDate }}</template>
                </div>
                <div v-if="lostDealTargetId === deal.id" class="lost-deal-box">
                  <input v-model="lostDealForm.reason" class="crm-input flex-1" placeholder="填写未成交/未续签原因（必填）" />
                  <input v-model="lostDealForm.recheckDate" type="date" class="crm-input" title="后续复查回访日期" />
                  <button
                    type="button"
                    class="crm-btn crm-btn-primary crm-btn-sm"
                    @click="store.markDealLostWithRecheck(company.id, deal.id, lostDealForm.reason, lostDealForm.recheckDate); lostDealTargetId = null"
                  >
                    确认并派发复查日程
                  </button>
                </div>
              </div>
            </div>
            <p v-else class="empty-tip">当前暂无未结商机。</p>
          </div>

          <!-- 会员多期台账与使用成果核对 -->
          <div class="crm-card form-box">
            <div class="sec-head-inline">
              <div>
                <h3>多期会员台账 &amp; 续费前使用成果核对（采购商看货源回应，供应商看有效询盘）</h3>
                <p class="sub-caption">严格区分活动赠送(3M/6M)、特批体验、实付年费与再次赠送；Diamond 钻石档仅限平台定向邀约授牌。</p>
              </div>
              <button type="button" class="crm-btn crm-btn-primary crm-btn-sm" @click="showAddPeriod = !showAddPeriod">
                {{ showAddPeriod ? '收起表单' : '+ 登记会员开通 / 续签 / 体验' }}
              </button>
            </div>

            <div v-if="showAddPeriod" class="sub-create-panel">
              <div class="form-grid-3">
                <label class="field">
                  <span>周期说明</span>
                  <input v-model="newPeriodForm.periodLabel" class="crm-input" />
                </label>
                <label class="field">
                  <span>会员档位（对齐官网五档）</span>
                  <select v-model="newPeriodForm.tier" class="crm-select">
                    <option value="Bronze">Bronze 铜牌会员 ($399/年)</option>
                    <option value="Silver">Silver 银牌会员 ($599/年)</option>
                    <option value="Gold">Gold 金牌会员 ($999/年)</option>
                    <option value="Diamond">Diamond 钻石战略伙伴 (定向邀约)</option>
                    <option value="Basic">Basic 免费账号</option>
                  </select>
                </label>
                <label class="field">
                  <span>开通方式（统计口径严格区分）</span>
                  <select v-model="newPeriodForm.grantType" class="crm-select">
                    <option value="paid_annual">实付年费开通（计入付费/续签）</option>
                    <option value="gift_3m">3个月活动赠送体验</option>
                    <option value="special_trial_6m">6个月特批体验</option>
                    <option value="upgrade_diff">升级补差额</option>
                    <option value="second_gift">再次延长赠送（单列·不计转正或续费）</option>
                  </select>
                </label>
                <label class="field">
                  <span>起始日期</span>
                  <input v-model="newPeriodForm.startDate" type="date" class="crm-input" />
                </label>
                <label class="field">
                  <span>到期日期</span>
                  <input v-model="newPeriodForm.endDate" type="date" class="crm-input" />
                </label>
                <label class="field">
                  <span>实收金额 (USD)</span>
                  <input v-model="newPeriodForm.amountUsd" type="number" class="crm-input" />
                </label>
              </div>
              <div class="form-footer">
                <button type="button" class="crm-btn crm-btn-primary crm-btn-sm" @click="submitNewPeriod">
                  保存新会员周期记录
                </button>
              </div>
            </div>

            <div v-for="mp in company.membershipPeriods" :key="mp.id" class="period-card">
              <div class="period-head">
                <div>
                  <strong>{{ mp.periodLabel }}</strong>
                  <span class="crm-badge crm-badge-brand ml-8">{{ mp.tier }}</span>
                  <span class="crm-badge crm-badge-neutral ml-6">
                    {{
                      mp.grantType === 'paid_annual'
                        ? '实付年费'
                        : mp.grantType === 'gift_3m'
                          ? '3个月活动赠送'
                          : mp.grantType === 'special_trial_6m'
                            ? '6个月特批体验'
                            : mp.grantType === 'second_gift'
                              ? '再次赠送(单列)'
                              : '基础注册'
                    }}
                  </span>
                </div>
                <span class="tabular-nums period-dates">{{ mp.startDate }} ~ {{ mp.endDate }} · 实收 ${{ mp.amountUsd }}</span>
              </div>

              <div class="outcome-grid">
                <div class="outcome-cell">
                  <span>本周期有效供求</span>
                  <strong>{{ mp.outcomes.validSupplyDemandPosts }} 条</strong>
                </div>
                <div class="outcome-cell">
                  <span>已解锁伙伴</span>
                  <strong>{{ mp.outcomes.unlockedPartners }} 家</strong>
                </div>
                <div class="outcome-cell">
                  <span>主动发起直联</span>
                  <strong>{{ mp.outcomes.directChatsInitiated }} 次</strong>
                </div>
                <div class="outcome-cell">
                  <span>收到询盘 / 报盘</span>
                  <strong>{{ mp.outcomes.inquiriesReceived }} 条</strong>
                </div>
                <div class="outcome-cell highlight">
                  <span>获得实质有效回复</span>
                  <strong>{{ mp.outcomes.effectiveReplies }} 家</strong>
                </div>
              </div>
            </div>
          </div>
        </div>

        <!-- TAB 5: 联系人与关联企业 -->
        <div v-else-if="activeTab === 'contacts'" class="tab-pane">
          <div class="crm-card form-box">
            <div class="sec-head-inline">
              <div>
                <h3>公司联系人名录（沿用个人线索结构，保留原线索编号与在职周期）</h3>
                <p v-if="shouldMaskContacts" class="text-warning text-xs">
                  提示：当前公司处于公海未认领状态，邮箱与电话已自动脱敏；认领至「我的客户」后可查看完整号码。
                </p>
              </div>
              <button type="button" class="crm-btn crm-btn-primary crm-btn-sm" @click="showAddContact = !showAddContact">
                {{ showAddContact ? '取消' : '+ 新增公司联系人' }}
              </button>
            </div>

            <div v-if="showAddContact" class="sub-create-panel">
              <div class="form-grid-3">
                <input v-model="newContactForm.name" class="crm-input" placeholder="姓名（必填）" />
                <input v-model="newContactForm.title" class="crm-input" placeholder="职位（如 Purchasing Manager）" />
                <input v-model="newContactForm.email" class="crm-input" placeholder="工作邮箱" />
                <input v-model="newContactForm.phone" class="crm-input" placeholder="电话号码" />
                <input v-model="newContactForm.whatsapp" class="crm-input" placeholder="WhatsApp（选填）" />
                <label class="chk-label">
                  <input v-model="newContactForm.isPrimary" type="checkbox" />
                  <span>设为主联系人（客群邮件默认收件人）</span>
                </label>
              </div>
              <div class="form-footer">
                <button type="button" class="crm-btn crm-btn-primary crm-btn-sm" @click="submitNewContact">保存联系人</button>
              </div>
            </div>

            <div class="crm-table-wrap mt-8">
              <table class="crm-table">
              <thead>
                <tr>
                  <th>联系人 / 原线索号</th>
                  <th>职位</th>
                  <th>工作邮箱 / 平台账号</th>
                  <th>电话 / WhatsApp</th>
                  <th>发信状态</th>
                  <th>任职起止与跨企提示</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="ct in company.contacts" :key="ct.id">
                  <td>
                    <strong>{{ ct.name }}</strong>
                    <span v-if="ct.isPrimary" class="crm-badge crm-badge-brand ml-6">主联系人</span>
                    <span v-if="ct.leadCode" class="block-meta">继承线索：{{ ct.leadCode }}</span>
                  </td>
                  <td>{{ ct.title }}</td>
                  <td>
                    <div>{{ maskSensitiveText(ct.email, shouldMaskContacts) }}</div>
                    <span v-if="ct.platformAccount" class="block-meta">已绑平台账号</span>
                  </td>
                  <td class="tabular-nums">{{ maskSensitiveText(ct.phone, shouldMaskContacts) }}</td>
                  <td>
                    <span
                      class="crm-badge"
                      :class="ct.mailStatus === 'deliverable' ? 'crm-badge-success' : 'crm-badge-danger'"
                    >
                      {{ ct.mailStatus === 'deliverable' ? '可发送' : ct.mailStatus === 'unsubscribed' ? '已退订(群发自动排除)' : '退信/缺失' }}
                    </span>
                  </td>
                  <td>
                    <span :class="ct.employmentStatus === 'left' ? 'text-danger' : ''">
                      {{ ct.employmentStatus === 'active' ? `在职 (${ct.tenureStart} 至今)` : `已离职/调任 (${ct.tenureStart} ~ ${ct.tenureEnd})` }}
                    </span>
                    <div v-if="ct.alsoAtCompanies?.length" class="block-meta">
                      关联任职：{{ ct.alsoAtCompanies.join('；') }}
                    </div>
                  </td>
                </tr>
              </tbody>
              </table>
            </div>
          </div>

          <div class="crm-card form-box">
            <h3>关联企业与集团关系（母子公司分别独立建档，沟通按发生时身份归档）</h3>
            <div v-if="company.relatedCompanies.length" class="rel-list">
              <div v-for="rel in company.relatedCompanies" :key="rel.companyName" class="rel-row">
                <div>
                  <span class="crm-badge crm-badge-info">{{ rel.relation }}</span>
                  <strong class="ml-8">{{ rel.companyName }}</strong>
                  <p class="block-meta mt-4">{{ rel.note }}</p>
                </div>
                <button type="button" class="crm-btn crm-btn-outline crm-btn-sm" @click="store.openCompanyDrawer(rel.companyId)">
                  切换查看关联档案
                </button>
              </div>
            </div>
            <p v-else class="empty-tip">暂无登记的母子公司或跨企业任职关联记录。</p>
          </div>
        </div>

        <!-- TAB 6: 企业基础资料与归属交接 -->
        <div v-else-if="activeTab === 'profile'" class="tab-pane">
          <div class="crm-card form-box">
            <h3>企业主档资料维护</h3>
            <div class="form-grid-2">
              <label class="field">
                <span>企业英文/全称</span>
                <input v-model="company.name" class="crm-input" />
              </label>
              <label class="field">
                <span>企业类型</span>
                <select v-model="company.companyType" class="crm-select">
                  <option value="采购商 (Buyer)">采购商 (Buyer)</option>
                  <option value="供应商 (Supplier)">供应商 (Supplier)</option>
                  <option value="贸易商 (Trader)">贸易商 (Trader)</option>
                  <option value="拆解加工厂 (Yard)">拆解加工厂 (Yard)</option>
                </select>
              </label>
              <label class="field">
                <span>企业官网主域名</span>
                <input v-model="company.website" class="crm-input" />
              </label>
              <label class="field">
                <span>经营地址</span>
                <input v-model="company.address" class="crm-input" />
              </label>
              <label class="field">
                <span>首次建档来源（净新增统计锚点）</span>
                <input :value="company.firstSource" disabled class="crm-input" />
              </label>
              <label class="field">
                <span>跨展会接触历史（多次参展全部保留）</span>
                <input :value="company.exhibitionHistory.join('；') || '无展会接触记录'" disabled class="crm-input" />
              </label>
            </div>
            <div class="form-footer">
              <button type="button" class="crm-btn crm-btn-primary" @click="notifyToast('企业基础资料已更新保存！')">
                保存资料修改
              </button>
            </div>
          </div>

          <div class="crm-card form-box">
            <h3>办理客户归属转交（未结日程任务自动同步移交 — 规划稿 P8/P14）</h3>
            <div class="form-grid-3">
              <label class="field">
                <span>接手负责人</span>
                <select v-model="transferForm.newOwner" class="crm-select" :disabled="!canTransferThisCompany">
                  <option disabled value="">请选择接手人</option>
                  <option
                    v-for="person in store.staffList.filter((p) => p.role !== 'auditor')"
                    :key="person.id"
                    :value="person.name"
                    :disabled="person.name === company.ownerName"
                  >
                    {{ person.name }} · {{ person.roleLabel }}
                  </option>
                </select>
              </label>
              <label class="field" style="grid-column: span 2">
                <span>转交原因说明（保留原负责人与承诺日期记录）</span>
                <input v-model="transferForm.reason" class="crm-input" />
              </label>
            </div>
            <div class="form-footer">
              <button
                type="button"
                class="crm-btn crm-btn-soft"
                :disabled="!canTransferThisCompany || !transferForm.newOwner || transferForm.newOwner === company.ownerName"
                @click="store.transferCompanyOwner(company.id, transferForm.newOwner, transferForm.reason)"
              >
                确认转交客户及未结日程
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.detail-backdrop {
  position: fixed;
  inset: 0;
  z-index: 85;
  background: var(--crm-overlay);
  display: flex;
  justify-content: flex-end;
}

.detail-drawer {
  width: min(1120px, 96vw);
  overflow-y: auto;
  overscroll-behavior: contain;
  height: 100vh;
  background: var(--crm-bg-canvas);
  box-shadow: var(--crm-shadow-drawer);
  display: flex;
  flex-direction: column;
  --drawer-inset: 28px;
  overflow-wrap: anywhere;
}

.detail-header {
  padding: 22px var(--drawer-inset) 16px;
  background: #fff;
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 16px;
  flex: none;
}

.dh-code-row {
  display: flex;
  align-items: center;
  gap: 10px;
  flex-wrap: wrap;
  margin-bottom: 6px;
}

.dh-code {
  font-family: var(--crm-font-mono);
  font-size: 12px;
  font-weight: 700;
  color: var(--crm-text-muted);
}

.dh-name {
  font-size: 23px;
  color: var(--crm-ink);
  font-weight: 650;
  line-height: 1.35;
}

.dh-materials {
  margin-top: 5px;
  font-size: 13px;
  color: var(--crm-text-secondary);
}

.dh-actions {
  display: flex;
  gap: 8px;
  flex-shrink: 0;
}

.blacklist-banner {
  background: var(--crm-danger-soft);
  border-bottom: 0;
  color: #9B3633;
  padding: 12px var(--drawer-inset);
  display: flex;
  align-items: center;
  gap: 10px;
  font-size: 12.5px;
  line-height: 1.65;
}

.readonly-banner {
  background: var(--crm-info-soft);
  border-bottom: 0;
  color: var(--crm-info);
  padding: 10px var(--drawer-inset);
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 12.5px;
}

.pinned-summary {
  background: #fff;
  border-bottom: 1px solid var(--crm-divider);
  padding: 0 var(--drawer-inset) 14px;
  flex: none;
}

.ps-grid {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 12px;
}

.ps-item {
  padding: 12px 16px;
  border-radius: 10px;
  background: var(--crm-bg-subtle);
  display: flex;
  flex-direction: column;
}

.ps-item.highlight-comm {
  background: var(--crm-teal-soft);
}

.ps-label {
  font-size: 12px;
  color: var(--crm-text-muted);
}

.ps-val {
  font-size: 16px;
  color: var(--crm-ink);
  margin: 4px 0;
  font-weight: 600;
}

.ps-sub {
  font-size: 12px;
  color: var(--crm-text-secondary);
}

.text-danger {
  color: var(--crm-danger);
}

.text-warning {
  color: var(--crm-warning);
}

.ps-bottom-bar {
  margin-top: 14px;
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.ps-obstacle {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 13px;
  color: var(--crm-text-secondary);
}

.obs-icon {
  color: var(--crm-brand);
  flex-shrink: 0;
}

.ps-task-strip {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.ps-task-chip {
  position: relative;
  display: flex;
  align-items: center;
  gap: 10px;
  flex-wrap: wrap;
  padding: 10px 14px;
  border-radius: 10px;
  background: #F2F6FA;
  font-size: 13px;
  color: #41566D;
}

.overdue-tag {
  margin-left: 6px;
  padding: 3px 7px;
  border-radius: 4px;
  background: var(--crm-danger-soft);
  color: var(--crm-danger);
  font-style: normal;
  font-size: 12px;
  font-weight: 600;
}

.reschedule-pop {
  width: 100%;
  display: flex;
  gap: 10px;
  margin-top: 2px;
  align-items: center;
}

.ps-task-chip > span { flex: 1; }
.reschedule-pop input[type="text"] { flex: 1; }
.blacklist-banner + .pinned-summary, .readonly-banner + .pinned-summary { padding-top: 14px; }

.detail-tabs {
  flex: none;
  justify-content: space-between;
  background: #fff;
  border-bottom: 1px solid var(--crm-border);
  padding: 0 var(--drawer-inset);
  display: flex;
  gap: 12px;
  overflow-x: auto;
}

.detail-tabs button {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  height: 50px;
  padding: 0 3px;
  border: 0;
  border-bottom: 2px solid transparent;
  background: none;
  font-size: 13px;
  font-weight: 500;
  color: var(--crm-text-secondary);
  white-space: nowrap;
}

.detail-tabs button:hover { color: var(--crm-brand-active); }
.detail-tabs button.active {
  color: var(--crm-brand-active);
  border-bottom-color: var(--crm-brand);
  font-weight: 600;
}

.detail-body {
  min-height: 290px;
  flex: 1;
  overflow-y: auto;
  padding: 20px var(--drawer-inset) 40px;
}

.tab-pane {
  display: flex;
  flex-direction: column;
  gap: 18px;
}

.form-box,
.chain-box,
.audit-card,
.market-card {
  padding: 22px 24px;
}

.form-box h3,
.chain-box h3,
.market-card h3 {
  font-size: 15px;
  color: var(--crm-ink);
  margin-bottom: 16px;
  font-weight: 600;
}

.form-grid-2 {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 14px 20px;
}

.form-grid-3 {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 14px 16px;
}

.field {
  display: flex;
  flex-direction: column;
  gap: 6px;
  font-size: 13px;
  color: var(--crm-text-secondary);
  min-width: 0;
}

.mt-8 {
  margin-top: 8px;
}

.mt-4 {
  margin-top: 4px;
}

.ml-6 {
  margin-left: 6px;
}

.ml-8 {
  margin-left: 8px;
}

.mr-6 {
  margin-right: 6px;
}

.flex-1 {
  flex: 1;
}

.checkbox-row {
  justify-content: flex-end;
}

.chk-label {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-size: 12.5px;
  font-weight: 600;
  color: var(--crm-ink);
  cursor: pointer;
}

.next-task-subbox {
  margin-top: 14px;
  padding: 14px;
  border-radius: 8px;
  background: var(--crm-bg-subtle);
  border: 1px solid var(--crm-divider);
  display: grid;
  grid-template-columns: 150px minmax(0,1fr) 155px 125px;
  gap: 12px;
}

.form-footer {
  margin-top: 18px;
  display: flex;
  justify-content: flex-end;
}

.timeline-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 8px;
}

.timeline-header h3 {
  font-size: 15px;
}

.tl-filters {
  display: flex;
  gap: 4px;
}

.tl-filters button {
  flex: 1 0 auto;
  padding: 7px 12px;
  border-radius: 8px;
  border: 1px solid transparent;
  background: transparent;
  font-size: 12px;
  color: var(--crm-text-secondary);
}

.tl-filters button:hover { background: var(--crm-bg-hover); }
.tl-filters button.active {
  background: white;
  color: var(--crm-brand-active);
  border-color: var(--crm-border);
  box-shadow: var(--crm-shadow-xs);
  font-weight: 600;
}

.timeline-list {
  margin-left: 7px;
  padding-left: 24px;
  border-left: 1px solid var(--crm-border-strong);
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.tl-card::before {
  content: '';
  position: absolute;
  left: -31px;
  top: 24px;
  width: 11px;
  height: 11px;
  background: var(--crm-success);
  border: 2px solid white;
  border-radius: 50%;
  box-shadow: 0 0 0 1px var(--crm-teal-border);
}
.tl-card {
  position: relative;
  padding: 18px 22px;
}

.tl-card-head {
  display: flex;
  align-items: center;
  gap: 10px;
  flex-wrap: wrap;
  margin-bottom: 9px;
  font-size: 14px;
}

.tl-time {
  font-size: 12px;
  color: var(--crm-text-muted);
}

.tl-actor {
  margin-left: auto;
  font-size: 12px;
  color: var(--crm-text-muted);
}

.tl-summary {
  font-size: 13.5px;
  color: var(--crm-text-secondary);
  line-height: 1.8;
  white-space: pre-wrap;
}

.tl-tags {
  margin-top: 12px;
  display: flex;
  gap: 8px 18px;
  font-size: 12px;
  flex-wrap: wrap;
  line-height: 1.65;
}

.tl-obstacle {
  color: #B45309;
}

.tl-next {
  color: var(--crm-teal);
}

.chain-top {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 10px;
}

.chain-steps {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: 12px;
}

.chain-step {
  padding: 12px 14px;
  border-radius: 10px;
  background: var(--crm-bg-subtle);
  border: 1px solid var(--crm-divider);
  display: flex;
  flex-direction: column;
  gap: 5px;
}

.chain-step.done {
  background: var(--crm-teal-soft);
  border-color: transparent;
}

.chain-step span {
  font-size: 12px;
  color: var(--crm-text-muted);
}

.chain-step strong {
  font-size: 13px;
  color: var(--crm-ink);
  font-weight: 600;
}

.quota-bar {
  margin-top: 16px;
  padding: 12px 16px;
  border-radius: 8px;
  background: var(--crm-bg-subtle);
  border: 0;
  display: flex;
  flex-wrap: wrap;
  gap: 10px 20px;
  font-size: 13px;
}

.audit-bridge-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 18px;
}

.audit-head {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  gap: 10px;
}

.audit-eyebrow {
  font-size: 12px;
  color: var(--crm-text-muted);
  display: block;
  margin-bottom: 4px;
}

.audit-note {
  margin-top: 12px;
  font-size: 13px;
  color: var(--crm-text-secondary);
  line-height: 1.7;
}

.audit-sim-bar {
  margin-top: 14px;
  padding-top: 14px;
  border-top: 1px solid var(--crm-divider);
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}

.sim-label {
  font-size: 12px;
  color: var(--crm-text-muted);
}

.lost-deal-box {
  margin-top: 10px;
  display: flex;
  gap: 8px;
  flex-wrap: wrap;
}

.simple-list {
  list-style: none;
  padding: 0;
  margin: 0;
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.simple-list li {
  padding: 12px 14px;
  border-radius: 8px;
  background: var(--crm-bg-subtle);
  font-size: 13px;
  line-height: 1.65;
}

.list-meta {
  display: block;
  margin-top: 3px;
  font-size: 12px;
  color: var(--crm-text-muted);
}

.text-ok {
  color: var(--crm-teal);
  font-style: normal;
}

.text-warn {
  color: var(--crm-danger);
  font-style: normal;
}

.interest-group {
  padding: 10px 0;
  border-bottom: 1px solid var(--crm-divider);
  font-size: 12.5px;
  line-height: 1.7;
}

.credit-tri-grid {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 16px;
}

.tri-card {
  padding: 18px 20px;
  display: flex;
  flex-direction: column;
  gap: 7px;
}

.tri-card.highlight {
  border-color: var(--crm-teal-border);
  background: #F5FBF9;
}

.tri-label {
  font-size: 12px;
  color: var(--crm-text-muted);
}

.tri-big {
  font-size: 22px;
  color: var(--crm-ink);
}

.tri-foot {
  font-size: 12px;
  color: var(--crm-text-secondary);
}

.bg-check-rows {
  display: flex;
  flex-direction: column;
  gap: 12px;
  font-size: 13px;
  line-height: 1.75;
}

.bg-check-rows span {
  color: var(--crm-text-muted);
}

.credit-confirm-box {
  margin-top: 18px;
  padding: 16px 18px;
  border-radius: 10px;
  background: var(--crm-bg-subtle);
  border: 1px solid var(--crm-divider);
}

.credit-confirm-box h4 {
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 13.5px;
  margin-bottom: 12px;
}

.cc-controls {
  display: flex;
  gap: 10px;
  flex-wrap: wrap;
}

.ai-coach-head {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 8px;
}

.ai-btns {
  display: flex;
  gap: 8px;
}

.coach-obstacle {
  font-size: 13px;
  color: var(--crm-text-secondary);
  margin-bottom: 8px;
}

.coach-topics {
  margin: 0 0 14px;
  padding-left: 18px;
  font-size: 13px;
  color: var(--crm-teal);
  line-height: 1.75;
}

.draft-box {
  padding: 16px 18px;
  border-radius: 8px;
  background: var(--crm-bg-subtle);
  border: 1px solid var(--crm-divider);
  font-size: 13px;
  color: var(--crm-ink);
  line-height: 1.8;
}

.sec-head-inline {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  gap: 12px;
  margin-bottom: 16px;
}

.sub-caption {
  font-size: 12px;
  color: var(--crm-text-muted);
}

.sub-create-panel {
  padding: 16px 18px;
  border-radius: 10px;
  background: var(--crm-bg-subtle);
  border: 1px solid var(--crm-border);
  margin-bottom: 16px;
}

.deal-item {
  padding: 16px 18px;
  border-radius: 10px;
  background: var(--crm-bg-subtle);
  border: 1px solid var(--crm-border);
}

.deal-top {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  margin-bottom: 14px;
  gap: 12px;
}

.deal-meta {
  display: block;
  font-size: 12px;
  color: var(--crm-text-muted);
  margin-top: 2px;
}

.stage-stepper {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.stage-pill {
  flex: 1 0 auto;
  padding: 9px 10px;
  border-radius: 8px;
  border: 1px solid var(--crm-border);
  background: #fff;
  font-size: 12px;
}

.stage-pill.current {
  background: var(--crm-brand-soft);
  border-color: var(--crm-brand-border);
  color: var(--crm-brand-active);
  font-weight: 600;
}

.period-card {
  padding: 18px;
  border-radius: 10px;
  border: 1px solid var(--crm-border);
  margin-top: 14px;
}

.period-head {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 14px;
  font-size: 13px;
}

.period-dates {
  font-size: 12px;
  color: var(--crm-text-muted);
}

.outcome-grid {
  display: grid;
  grid-template-columns: repeat(5, 1fr);
  gap: 12px;
}

.outcome-cell {
  padding: 12px 14px;
  border-radius: 8px;
  background: var(--crm-bg-subtle);
  display: flex;
  flex-direction: column;
  gap: 5px;
}

.outcome-cell.highlight {
  background: var(--crm-teal-soft);
  color: #065F46;
}

.outcome-cell span {
  font-size: 12px;
  color: var(--crm-text-muted);
}

.outcome-cell strong {
  font-size: 15px;
}

.block-meta {
  display: block;
  font-size: 12px;
  color: var(--crm-text-muted);
}

.rel-row {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 14px 16px;
  border-radius: 8px;
  background: var(--crm-bg-subtle);
  gap: 12px;
}

.empty-tip {
  font-size: 13px;
  color: var(--crm-text-muted);
  line-height: 1.7;
}

.form-box > .mt-8 { margin-top: 14px; }
.sec-head-inline h3, .chain-top h3, .ai-coach-head h3 { margin-bottom: 4px; }
.stage-pill.lost-pill.current { color: var(--crm-danger); background: var(--crm-danger-soft); border-color: #EBC8C4; }
.deal-item + .deal-item { margin-top: 12px; }
.tri-card.highlight .tri-big, .chain-step.done strong { color: var(--crm-teal); }
.stage-pill:hover { border-color: var(--crm-brand); }
.chain-top, .audit-head, .ai-coach-head, .timeline-header, .tl-filters, .period-head { flex-wrap: wrap; gap: 8px; }
@media (max-height: 820px) {
  .detail-header { padding-block: 16px 12px; }
  .ps-item { padding-block: 10px; }
  .ps-bottom-bar { margin-top: 10px; gap: 8px; }
  .ps-task-chip { padding-block: 8px; }
  .detail-tabs button { height: 46px; }
}
@media (max-width: 960px), (max-height: 680px) {
  .detail-drawer { display: block; }
  .detail-tabs { position: sticky; top: 0; z-index: 1; gap: 20px; }
  .detail-body { overflow: visible; }
  .ps-grid, .outcome-grid, .chain-steps { grid-template-columns: repeat(2, minmax(0,1fr)); }
}
@media (max-width: 760px) {
  .detail-drawer { width: 100%; --drawer-inset: 12px; }
  .next-task-subbox { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .form-box, .chain-box, .audit-card, .market-card { padding: 16px; }
  .detail-header, .dh-actions, .ps-task-chip, .ai-btns, .sec-head-inline, .tl-tags, .reschedule-pop, .deal-top { flex-wrap: wrap; }
  .detail-drawer .crm-badge { white-space: normal; }
  .form-grid-2, .form-grid-3, .credit-tri-grid, .audit-bridge-grid { grid-template-columns: minmax(0,1fr); }
}
</style>
