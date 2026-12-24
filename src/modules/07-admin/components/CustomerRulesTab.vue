<script setup lang="ts">
import { computed, reactive, ref } from 'vue'
import {
  AlertTriangle,
  Ban,
  Clock,
  ExternalLink,
  Plus,
  RotateCcw,
  Save,
  ShieldAlert,
  ShieldCheck,
  Unlock,
  X,
} from 'lucide-vue-next'
import type { CompanyAccount, SharedLeadSummary } from '../../../shared/types'
import { formatNowTimestamp, notifyToast, useCrmStore } from '../../../shared/crmSharedStore'
import { useAdminState } from '../useAdminState'

const props = defineProps<{
  mode?: 'recycle_rules' | 'blacklist_center'
}>()

const store = useCrmStore()
const { adminState, appendAuditLog, isCurrentUserAdmin } = useAdminState()

// 支持由中间二级菜单分别独立打开「客户与线索回收规则」与「黑名单设置」
const internalZone = ref<'recycle_rules' | 'blacklist_center'>('recycle_rules')
const subZone = computed({
  get: () => props.mode || internalZone.value,
  set: (v) => {
    internalZone.value = v
  },
})

function daysSinceDateStr(dateStr: string | null): number | null {
  if (!dateStr) return null
  const clean = dateStr.slice(0, 10)
  if (!/^\d{4}-\d{2}-\d{2}$/.test(clean)) return null
  const [y, m, d] = clean.split('-').map(Number)
  const targetUtc = Date.UTC(y, m - 1, d)
  // 以演示基准日 2026-12-24 计算未联系/未有效沟通天数
  const refUtc = Date.UTC(2026, 11, 24)
  return Math.max(0, Math.round((refUtc - targetUtc) / 86400000))
}

// 实时扫描当前私海公司客户的回收命中与豁免保护状态
const companyRecycleInspection = computed(() => {
  const rules = adminState.recycleRules
  return store.state.companies
    .filter((c) => !c.isBlacklisted && c.ownerName !== null)
    .map((c) => {
      const daysNoContact = daysSinceDateStr(c.lastContactAt) ?? daysSinceDateStr(c.createdAt) ?? 0
      const daysNoEffective = daysSinceDateStr(c.lastEffectiveCommAt) ?? 99
      const hasOpenTask = store.state.tasks.some(
        (t) => t.targetType === 'company' && t.targetId === c.id && t.status !== 'completed'
      )
      const isPaidInTerm =
        c.membershipState === '付费在期·尚未续签' || c.membershipState === '付费在期·已续签'

      const overThreshold =
        daysNoContact >= rules.customerNoContactDays ||
        daysNoEffective >= rules.customerNoEffectiveCommDays

      let exemptReason = ''
      if (rules.exemptSyncAnomalyRecords && c.syncStatus === 'anomaly') {
        exemptReason = '同步异常保护 (syncStatus=anomaly)'
      } else if (rules.exemptActivePaidMembers && isPaidInTerm) {
        exemptReason = `在期付费会员豁免 (${c.currentTier})`
      } else if (rules.exemptWithOpenTaskSchedule && hasOpenTask) {
        exemptReason = '已有未结明确回访日程豁免'
      }

      return {
        company: c,
        daysNoContact,
        daysNoEffective,
        overThreshold,
        exemptReason,
        canReleaseNow: overThreshold && !exemptReason,
      }
    })
})

const privateLeadsInspection = computed(() => {
  const rules = adminState.recycleRules
  return store.state.leads
    .filter((l) => l.ownerName !== null)
    .map((l) => {
      const daysHeld = daysSinceDateStr(l.createdAt) ?? 0
      const hasOpenTask = store.state.tasks.some(
        (t) => t.targetType === 'lead' && t.targetId === l.id && t.status !== 'completed'
      )
      const overDays = daysHeld >= rules.leadNoFollowUpDays
      return {
        lead: l,
        daysHeld,
        hasOpenTask,
        shouldReturnToLeadPool: overDays && !hasOpenTask,
      }
    })
})

function releaseCompanyToPublicPool(comp: CompanyAccount, manualReason: string) {
  const prevOwner = comp.ownerName || '未知'
  comp.ownerName = null
  comp.department = '公海池（国际业务授权可见）'
  comp.followUpStage = 'public_pool'

  store.state.timelineEvents.unshift({
    id: `tl-pool-${Date.now()}`,
    companyId: comp.id,
    occurredAt: formatNowTimestamp(),
    category: 'org_merge',
    direction: 'system',
    actor: store.currentUser.value.name,
    title: '客户超期移除至公司公海池',
    summary: `原负责人：${prevOwner} · 触发依据：${manualReason}。联系方式已对非主管业务员恢复自动脱敏。`,
  })

  appendAuditLog({
    moduleCode: '07 平台管理 / 06 公司客户',
    actionCategory: '客户回收规则',
    riskLevel: 'sensitive',
    targetLabel: `${comp.name} (${comp.companyCode})`,
    summary: `按客户移除规则将「${comp.name}」从 ${prevOwner} 私海移入公司公海池`,
    beforeSnapshot: `ownerName = ${prevOwner}`,
    afterSnapshot: 'ownerName = null (公海可认领)',
  })

  store.pushBusEvent(
    '07 平台管理',
    '06 公司客户 (公海池)',
    store.currentUser.value.name,
    `按客户移除规则将「${comp.name}」从 ${prevOwner} 名下释放回公司公海`
  )
  notifyToast(`已将「${comp.name}」移除回【06 公司客户 · 公海池】！`)
}

function releaseLeadToTotalLeadPool(lead: SharedLeadSummary) {
  const prevOwner = lead.ownerName || '未知'
  lead.ownerName = null
  appendAuditLog({
    moduleCode: '07 平台管理 / 05 线索库',
    actionCategory: '客户回收规则',
    riskLevel: 'normal',
    targetLabel: `${lead.name} (${lead.leadCode})`,
    summary: `按线索超期规则将个人线索「${lead.name}（${lead.companyName}）」从 ${prevOwner} 名下移除回总的线索库公海`,
    beforeSnapshot: `ownerName = ${prevOwner}`,
    afterSnapshot: 'ownerName = null (总线索库待认领)',
  })
  store.pushBusEvent(
    '07 平台管理',
    '05 线索库 (总线索库)',
    store.currentUser.value.name,
    `个人线索「${lead.name}」超期未转化，已移除回总的线索库`
  )
  notifyToast(`已将线索「${lead.name}」从 ${prevOwner} 私海移除回【05 总线索库】！`)
}

function saveRecycleRules() {
  adminState.recycleRules.updatedAt = formatNowTimestamp()
  adminState.recycleRules.updatedBy = store.currentUser.value.name
  const r = adminState.recycleRules

  appendAuditLog({
    actionCategory: '客户回收规则',
    riskLevel: 'sensitive',
    targetLabel: '线索移除总线索库 & 客户移除公海规则',
    summary: `保存回收规则（模式=${r.meetingExecutionMode === 'auto_recycle' ? '自动移除生效' : '周二早会待定·仅到期提醒'}）：线索 ${r.leadNoFirstContactDays}天未首联/${r.leadNoFollowUpDays}天未跟进回总线索库；客户 ${r.customerNoContactDays}天未联系/${r.customerNoEffectiveCommDays}天无实质沟通回公海`,
  })

  store.pushBusEvent(
    '07 平台管理',
    '05 线索库 / 06 公司客户 / 01 My工作台',
    store.currentUser.value.name,
    `更新线索与客户超期移除规则（客户 ${r.customerNoEffectiveCommDays} 天无有效沟通回公海，含 3 项豁免保护）`
  )
  notifyToast('线索与客户超期移除规则及豁免白名单已保存生效！')
}

// ================== 独立黑名单风控管理专区 ==================
const blacklistedCompanies = computed(() =>
  store.state.companies.filter((c) => c.isBlacklisted)
)

const normalCompaniesForBlacklist = computed(() =>
  store.state.companies.filter((c) => !c.isBlacklisted)
)

const unsubscribedContactsSummary = computed(() => {
  const list: { companyId: string; companyName: string; contactName: string; email: string }[] = []
  store.state.companies.forEach((c) => {
    c.contacts.forEach((ct) => {
      if (ct.mailStatus === 'unsubscribed') {
        list.push({
          companyId: c.id,
          companyName: c.name,
          contactName: ct.name,
          email: ct.email,
        })
      }
    })
  })
  return list
})

const newDomainInput = ref('')
const newKeywordInput = ref('')

function addBlockedDomain() {
  const d = newDomainInput.value.trim().toLowerCase()
  if (!d) return
  if (!adminState.blacklistPolicy.blockedDomains.includes(d)) {
    adminState.blacklistPolicy.blockedDomains.push(d)
    newDomainInput.value = ''
    notifyToast(`已添加禁联高危邮箱域名：@${d}`)
  }
}

function removeBlockedDomain(d: string) {
  adminState.blacklistPolicy.blockedDomains = adminState.blacklistPolicy.blockedDomains.filter(
    (x) => x !== d
  )
}

function addRiskKeyword() {
  const kw = newKeywordInput.value.trim()
  if (!kw) return
  if (!adminState.blacklistPolicy.riskKeywords.includes(kw)) {
    adminState.blacklistPolicy.riskKeywords.push(kw)
    newKeywordInput.value = ''
    notifyToast(`已添加风控拦截特征词：${kw}`)
  }
}

function removeRiskKeyword(kw: string) {
  adminState.blacklistPolicy.riskKeywords = adminState.blacklistPolicy.riskKeywords.filter(
    (x) => x !== kw
  )
}

// 新增企业拉黑弹窗
const showAddBlacklistModal = ref(false)
const blacklistForm = reactive({
  companyId: '',
  reason: '经风控核查存在伪造装柜单据与贸易欺诈高危风险，执行整企禁联封锁',
  approvedBy: '刘刚（总经理） & 平台风控组双人复核',
})

function openAddBlacklistModal() {
  blacklistForm.companyId = normalCompaniesForBlacklist.value[0]?.id || ''
  showAddBlacklistModal.value = true
}

function confirmAddBlacklist() {
  const comp = store.state.companies.find((c) => c.id === blacklistForm.companyId)
  if (!comp) {
    notifyToast('请选择要加入黑名单的企业', 'warning')
    return
  }
  if (!blacklistForm.reason.trim()) {
    notifyToast('请填写拉黑禁联原因以备合规审计', 'warning')
    return
  }
  comp.isBlacklisted = true
  comp.blacklistReason = blacklistForm.reason.trim()
  comp.blacklistApprovedBy = blacklistForm.approvedBy.trim() || store.currentUser.value.name
  comp.followUpStage = 'closed'

  // 自动关闭该企业未结外联待办日程，防止误触达
  let frozenTasks = 0
  store.state.tasks.forEach((t) => {
    if (t.targetType === 'company' && t.targetId === comp.id && t.status !== 'completed') {
      t.status = 'completed'
      t.note = `${t.note} | [整企黑名单禁联自动终止外联待办]`
      frozenTasks += 1
    }
  })

  store.state.timelineEvents.unshift({
    id: `tl-blk-${Date.now()}`,
    companyId: comp.id,
    occurredAt: formatNowTimestamp(),
    category: 'org_merge',
    direction: 'system',
    actor: store.currentUser.value.name,
    title: '列入【整企黑名单禁联】',
    summary: `禁联原因：${comp.blacklistReason} · 复核人：${comp.blacklistApprovedBy}（已自动拦截邮件群发、客群派单并冻结 ${frozenTasks} 条未结任务）`,
  })

  appendAuditLog({
    moduleCode: '07 平台管理 / 06 公司客户',
    actionCategory: '黑名单风控加解锁',
    riskLevel: 'critical',
    targetLabel: `${comp.name} (${comp.companyCode})`,
    summary: `执行整企拉黑禁联：${comp.blacklistReason}（同步终止 ${frozenTasks} 条未结外联任务）`,
    beforeSnapshot: 'isBlacklisted = false',
    afterSnapshot: `isBlacklisted = true · 审批=${comp.blacklistApprovedBy}`,
  })

  store.pushBusEvent(
    '07 平台管理',
    '06 公司客户 / 03 邮件 / 01 My工作台',
    store.currentUser.value.name,
    `将「${comp.name}」列入整企黑名单禁联，全链路拦截发信与派单`
  )

  notifyToast(`已将「${comp.name}」列入整企黑名单并全链路冻结外联！`, 'warning')
  showAddBlacklistModal.value = false
}

// 解除黑名单限制（仅授权管理员可操作 — PDF P11/P17 铁律）
const liftingCompany = ref<CompanyAccount | null>(null)
const liftReason = ref('经法务与海外买方补充银行结汇凭证核实误报，批准解除整企黑名单限制并退回公海观察')

function openLiftModal(comp: CompanyAccount) {
  if (adminState.blacklistPolicy.onlyAdminCanLiftBlacklist && !isCurrentUserAdmin()) {
    notifyToast('风控拦截：解除企业黑名单限制仅限系统最高管理员（请切换为刘刚视角操作）！', 'warning')
    return
  }
  liftingCompany.value = comp
}

function confirmLiftBlacklist() {
  const comp = liftingCompany.value
  if (!comp) return
  if (!liftReason.value.trim()) {
    notifyToast('请填写解除黑名单复核依据', 'warning')
    return
  }

  comp.isBlacklisted = false
  comp.followUpStage = comp.ownerName ? 'paused' : 'public_pool'
  const prevReason = comp.blacklistReason || '历史风控禁联'
  comp.blacklistReason = undefined

  store.state.timelineEvents.unshift({
    id: `tl-unblk-${Date.now()}`,
    companyId: comp.id,
    occurredAt: formatNowTimestamp(),
    category: 'org_merge',
    direction: 'system',
    actor: store.currentUser.value.name,
    title: '管理员授权解除【整企黑名单禁联】',
    summary: `解封复核依据：${liftReason.value.trim()}（原禁联记录归档留存）`,
  })

  appendAuditLog({
    moduleCode: '07 平台管理 / 06 公司客户',
    actionCategory: '黑名单风控加解锁',
    riskLevel: 'critical',
    targetLabel: `${comp.name} (${comp.companyCode})`,
    summary: `管理员授权解除整企黑名单限制：${liftReason.value.trim()}`,
    beforeSnapshot: `isBlacklisted = true (${prevReason})`,
    afterSnapshot: `isBlacklisted = false · 状态恢复为 ${comp.followUpStage}`,
  })

  store.pushBusEvent(
    '07 平台管理',
    '06 公司客户 / 03 邮件',
    store.currentUser.value.name,
    `管理员解除「${comp.name}」黑名单禁联限制并留痕`
  )

  notifyToast(`已授权解除「${comp.name}」黑名单限制并完成高敏审计留痕！`)
  liftingCompany.value = null
}
</script>

<template>
  <div class="rules-tab-wrap">
    <!-- 顶部双专区独立切换栏（仅在未由中间二级菜单直接指定 mode 时展示） -->
    <div v-if="!props.mode" class="zone-switcher crm-card">
      <button
        type="button"
        class="zone-btn"
        :class="{ active: subZone === 'recycle_rules' }"
        @click="subZone = 'recycle_rules'"
      >
        <Clock :size="16" />
        <div>
          <strong>线索与客户超期移除规则</strong>
          <span>线索移除回总的线索库 · 客户移除回公海 · 豁免白名单</span>
        </div>
      </button>

      <button
        type="button"
        class="zone-btn danger-zone"
        :class="{ active: subZone === 'blacklist_center' }"
        @click="subZone = 'blacklist_center'"
      >
        <Ban :size="16" />
        <div>
          <strong>黑名单风控设置（独立专区）</strong>
          <span>整企禁联单独管控 ({{ blacklistedCompanies.length }} 家) · 全链路发信/派单拦截</span>
        </div>
      </button>
    </div>

    <!-- ==================== 专区 A：线索与客户超期移除规则 ==================== -->
    <template v-if="subZone === 'recycle_rules'">
      <!-- 会议手写 × 标记可开关策略提醒横幅 -->
      <section class="meeting-note-card crm-card">
        <div class="mn-left">
          <span class="crm-badge crm-badge-warning">会议手写 × 标记拍板开关</span>
          <div>
            <strong>周二早会确认项：自动超期移除规则可一键切换「自动划转」或「仅到期预警暂缓自动移除」</strong>
            <p>
              功能树上「◆ 分配与回收规则」旁标有手写 <code>×</code> 记号；本面板已做成灵活可开关配置，方便早会定稿后零代码即时切换运行模式。
            </p>
          </div>
        </div>
        <div class="mn-right">
          <select v-model="adminState.recycleRules.meetingExecutionMode" class="crm-select">
            <option value="auto_recycle">模式一：正式启用超期自动移除（豁免客户除外）</option>
            <option value="remind_only_paused">模式二：首期简化 · 仅发到期预警不自动移除（手工调配）</option>
          </select>
          <button class="crm-btn crm-btn-primary" @click="saveRecycleRules">
            <Save :size="15" />
            保存规则生效
          </button>
        </div>
      </section>

      <!-- 双主档移除阈值并排设置：05 线索 -> 总线索库 vs 06 客户 -> 公海 -->
      <div class="dual-rules-grid">
        <!-- 左：05 线索移除回总线索库 -->
        <section class="crm-card rule-card">
          <div class="rc-head">
            <div>
              <span class="crm-badge crm-badge-info">个人主档 · 05 线索库</span>
              <h3>线索超期移除规则（移除回「总的线索库」）</h3>
            </div>
            <label class="switch-pill">
              <input v-model="adminState.recycleRules.leadRecycleEnabled" type="checkbox" />
              <span>{{ adminState.recycleRules.leadRecycleEnabled ? '规则开启' : '已暂停' }}</span>
            </label>
          </div>

          <p class="rc-desc">
            销售认领或获分配进入「我的线索」后，若超期未首联或持续未跟进且尚未转化为公司客户，系统自动将其释放回<strong>05 总的线索库</strong>供其他同事重新认领。
          </p>

          <div class="threshold-list tabular-nums">
            <div class="th-row">
              <span>认领后超过多久<strong>未首次联系</strong>移回总线索库：</span>
              <div class="num-unit">
                <input
                  v-model.number="adminState.recycleRules.leadNoFirstContactDays"
                  type="number"
                  min="1"
                  max="90"
                  class="crm-input num-input"
                />
                <span>天</span>
              </div>
            </div>

            <div class="th-row">
              <span>跟进中超过多久<strong>无新跟进记录</strong>移回总线索库：</span>
              <div class="num-unit">
                <input
                  v-model.number="adminState.recycleRules.leadNoFollowUpDays"
                  type="number"
                  min="3"
                  max="180"
                  class="crm-input num-input"
                />
                <span>天</span>
              </div>
            </div>

            <div class="th-row">
              <span>即将移除前提前多少天推送工作台预警提醒：</span>
              <div class="num-unit">
                <input
                  v-model.number="adminState.recycleRules.leadWarnBeforeDays"
                  type="number"
                  min="1"
                  max="15"
                  class="crm-input num-input"
                />
                <span>天</span>
              </div>
            </div>

            <div class="th-row">
              <span>单名业务员私海同时持有未转化线索上限：</span>
              <div class="num-unit">
                <input
                  v-model.number="adminState.recycleRules.leadMaxHoldPerSales"
                  type="number"
                  min="20"
                  max="2000"
                  class="crm-input num-input"
                />
                <span>人</span>
              </div>
            </div>
          </div>
        </section>

        <!-- 右：06 公司客户移除回公海 -->
        <section class="crm-card rule-card">
          <div class="rc-head">
            <div>
              <span class="crm-badge crm-badge-brand">企业主档 · 06 公司客户</span>
              <h3>公司客户超期移除规则（移除回「客户公海」）</h3>
            </div>
            <label class="switch-pill">
              <input v-model="adminState.recycleRules.customerRecycleEnabled" type="checkbox" />
              <span>{{ adminState.recycleRules.customerRecycleEnabled ? '规则开启' : '已暂停' }}</span>
            </label>
          </div>

          <p class="rc-desc">
            严格区分<strong>最近联系时间（单向发信）</strong>与<strong>最近有效沟通时间（客户实质回复）</strong>双时间戳，防止靠群发营销邮件刷假活跃占压优质客户资源。
          </p>

          <div class="threshold-list tabular-nums">
            <div class="th-row">
              <span>公海认领后超过多久<strong>未完成首联</strong>移回公海：</span>
              <div class="num-unit">
                <input
                  v-model.number="adminState.recycleRules.customerNoFirstContactDays"
                  type="number"
                  min="1"
                  max="60"
                  class="crm-input num-input"
                />
                <span>天</span>
              </div>
            </div>

            <div class="th-row">
              <span>超过多久<strong>完全未联系 (lastContactAt)</strong> 移回公海：</span>
              <div class="num-unit">
                <input
                  v-model.number="adminState.recycleRules.customerNoContactDays"
                  type="number"
                  min="7"
                  max="180"
                  class="crm-input num-input"
                />
                <span>天</span>
              </div>
            </div>

            <div class="th-row">
              <span>超过多久<strong>无客户实质回复 (lastEffectiveCommAt)</strong> 移回公海：</span>
              <div class="num-unit">
                <input
                  v-model.number="adminState.recycleRules.customerNoEffectiveCommDays"
                  type="number"
                  min="14"
                  max="365"
                  class="crm-input num-input"
                />
                <span>天</span>
              </div>
            </div>

            <div class="th-row">
              <span>掉落公海前提前多少天通知负责人及组长：</span>
              <div class="num-unit">
                <input
                  v-model.number="adminState.recycleRules.customerWarnBeforeDays"
                  type="number"
                  min="1"
                  max="30"
                  class="crm-input num-input"
                />
                <span>天</span>
              </div>
            </div>
          </div>
        </section>
      </div>

      <!-- 强制回收豁免白名单规则 + 实时沙盒检测与一键释放演练 -->
      <section class="crm-card rule-card">
        <div class="rc-head">
          <div>
            <h3>
              <ShieldCheck :size="17" style="vertical-align: -3px; color: var(--crm-teal)" />
              超期回收豁免保护条件 & 当前在库数据实时扫描验证
            </h3>
            <p class="rc-desc" style="margin: 4px 0 0">
              对在期付费会员、已有明确未结回访日程或数据同步异常的客户自动予以保护豁免，绝不误踢回公海。
            </p>
          </div>
        </div>

        <div class="exempt-bar">
          <label><input v-model="adminState.recycleRules.exemptActivePaidMembers" type="checkbox" /> 在期付费会员（Bronze~Diamond）自动豁免</label>
          <label><input v-model="adminState.recycleRules.exemptWithOpenTaskSchedule" type="checkbox" /> 已有未结明确回访日程约定自动豁免</label>
          <label><input v-model="adminState.recycleRules.exemptSyncAnomalyRecords" type="checkbox" /> 平台同步异常 (syncStatus=anomaly) 强制豁免</label>
          <label><input v-model="adminState.recycleRules.exemptDisputePendingReview" type="checkbox" /> 归属争议复核中客户需主管审批</label>
        </div>

        <div class="crm-table-wrap" style="margin-top: 14px">
          <table class="crm-table">
            <thead>
              <tr>
                <th>对象类型 & 名称</th>
                <th>当前负责人</th>
                <th>距上次联系 / 有效回复</th>
                <th>规则扫描判定结果</th>
                <th>验证与档案穿透</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="item in companyRecycleInspection" :key="item.company.id">
                <td>
                  <span class="crm-badge crm-badge-brand">公司客户</span>
                  <button
                    type="button"
                    class="link-btn"
                    @click="store.openCompanyDrawer(item.company.id)"
                  >
                    {{ item.company.name }}
                    <ExternalLink :size="12" />
                  </button>
                </td>
                <td>{{ item.company.ownerName }}</td>
                <td class="tabular-nums">
                  未联系 {{ item.daysNoContact }} 天 · 无实质回复 {{ item.daysNoEffective }} 天
                </td>
                <td>
                  <span v-if="item.exemptReason" class="crm-badge crm-badge-teal">
                    豁免保护：{{ item.exemptReason }}
                  </span>
                  <span v-else-if="item.canReleaseNow" class="crm-badge crm-badge-warning">
                    已触达超期阈值 · 待移入公海
                  </span>
                  <span v-else class="crm-badge crm-badge-neutral">
                    正常活跃跟进周期内
                  </span>
                </td>
                <td>
                  <button
                    class="crm-btn crm-btn-outline crm-btn-sm"
                    @click="
                      releaseCompanyToPublicPool(
                        item.company,
                        item.overThreshold ? '超期未有效沟通规则释放' : '管理员手工释放回客户公海'
                      )
                    "
                  >
                    <RotateCcw :size="13" />
                    移入客户公海
                  </button>
                </td>
              </tr>

              <tr v-for="lItem in privateLeadsInspection" :key="lItem.lead.id">
                <td>
                  <span class="crm-badge crm-badge-info">个人线索</span>
                  <strong style="margin-left: 6px">{{ lItem.lead.name }}</strong>
                  <span class="muted-company">（{{ lItem.lead.companyName }}）</span>
                </td>
                <td>{{ lItem.lead.ownerName }}</td>
                <td class="tabular-nums">建档跟进已 {{ lItem.daysHeld }} 天</td>
                <td>
                  <span v-if="lItem.hasOpenTask" class="crm-badge crm-badge-teal">
                    已有未结首联日程保护
                  </span>
                  <span v-else-if="lItem.shouldReturnToLeadPool" class="crm-badge crm-badge-warning">
                    超 {{ adminState.recycleRules.leadNoFollowUpDays }} 天未转化 · 可回总线索库
                  </span>
                  <span v-else class="crm-badge crm-badge-neutral">跟进保护期内</span>
                </td>
                <td>
                  <button
                    class="crm-btn crm-btn-outline crm-btn-sm"
                    @click="releaseLeadToTotalLeadPool(lItem.lead)"
                  >
                    <RotateCcw :size="13" />
                    移回总线索库
                  </button>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>
    </template>

    <!-- ==================== 专区 B：独立黑名单风控设置中心 ==================== -->
    <template v-else>
      <!-- 双层拦截机制对比与全局风控开关 -->
      <section class="crm-card blacklist-policy-card">
        <div class="sec-head">
          <div>
            <h3>
              <ShieldAlert :size="18" style="color: var(--crm-danger)" />
              企业级黑名单全局拦截策略（单独隔离放置 · 全链路强制阻断）
            </h3>
            <p>
              严格执行 PDF P11 & P17 双层拦截准则：<strong>企业级黑名单 (`isBlacklisted = true`)</strong> 整家企业全链路禁联；<strong>个人级邮件退订 (`mailStatus = unsubscribed`)</strong> 仅排除该邮箱群发，不影响同企业其他联系人正常业务跟进。
            </p>
          </div>
          <button class="crm-btn crm-btn-danger" @click="openAddBlacklistModal">
            <Plus :size="15" />
            新增拉黑禁联企业
          </button>
        </div>

        <div class="policy-switches">
          <label><input v-model="adminState.blacklistPolicy.interceptBatchImport" type="checkbox" /> 04/05 批量导入命中黑名单域名自动拦截</label>
          <label><input v-model="adminState.blacklistPolicy.interceptSegmentEmail" type="checkbox" /> 03/06 客群营销群发邮件强制剔除禁联企业</label>
          <label><input v-model="adminState.blacklistPolicy.interceptPoolClaimAndAssign" type="checkbox" /> 05/06 公海认领与批量派单强制冻结</label>
          <label><input v-model="adminState.blacklistPolicy.requireDualApprovalForFraud" type="checkbox" /> 欺诈风控拉黑须组长 + 审核岗双人复核</label>
          <label><input v-model="adminState.blacklistPolicy.onlyAdminCanLiftBlacklist" type="checkbox" /> 仅系统最高管理员可解除黑名单限制</label>
        </div>

        <!-- 禁联高危域名库 & 欺诈特征词配置 -->
        <div class="domain-kw-grid">
          <div class="dk-box">
            <h4>高危邮箱域名黑名单（导入与注册自动预警拦截）</h4>
            <div class="tag-list">
              <span
                v-for="dom in adminState.blacklistPolicy.blockedDomains"
                :key="dom"
                class="danger-tag"
              >
                @{{ dom }}
                <button type="button" @click="removeBlockedDomain(dom)">×</button>
              </span>
            </div>
            <div class="add-inline">
              <input
                v-model="newDomainInput"
                class="crm-input"
                placeholder="输入禁联域名，如 scam-metals.org"
                @keyup.enter="addBlockedDomain"
              />
              <button class="crm-btn crm-btn-outline crm-btn-sm" @click="addBlockedDomain">添加域名</button>
            </div>
          </div>

          <div class="dk-box">
            <h4>贸易欺诈风险特征词（触发风控复核工单）</h4>
            <div class="tag-list">
              <span
                v-for="kw in adminState.blacklistPolicy.riskKeywords"
                :key="kw"
                class="warn-tag"
              >
                {{ kw }}
                <button type="button" @click="removeRiskKeyword(kw)">×</button>
              </span>
            </div>
            <div class="add-inline">
              <input
                v-model="newKeywordInput"
                class="crm-input"
                placeholder="输入风控特征词..."
                @keyup.enter="addRiskKeyword"
              />
              <button class="crm-btn crm-btn-outline crm-btn-sm" @click="addRiskKeyword">添加特征词</button>
            </div>
          </div>
        </div>
      </section>

      <!-- 整企黑名单实时管控表（与 06 公司客户共享同一底层列表） -->
      <section class="crm-card rule-card">
        <div class="rc-head">
          <div>
            <h3>当前整企黑名单禁联名录（共 {{ blacklistedCompanies.length }} 家，计客户总量时单独剥离单列）</h3>
            <p class="rc-desc" style="margin: 4px 0 0">
              点击企业名称可滑出 360 档案核查历史证据；解除黑名单须验证管理员身份并强制记录解封审批依据。
            </p>
          </div>
        </div>

        <div class="crm-table-wrap">
          <table class="crm-table">
            <thead>
              <tr>
                <th>禁联企业 / 编号</th>
                <th>国家与类型</th>
                <th>封禁原因与风控证据说明</th>
                <th>审批复核记录</th>
                <th>管理员管控操作</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="comp in blacklistedCompanies" :key="comp.id">
                <td>
                  <div class="blk-name">
                    <span class="crm-badge crm-badge-danger">整企禁联</span>
                    <button
                      type="button"
                      class="link-btn"
                      @click="store.openCompanyDrawer(comp.id)"
                    >
                      {{ comp.name }}
                      <ExternalLink :size="12" />
                    </button>
                  </div>
                  <div class="sub-code tabular-nums">{{ comp.companyCode }} · {{ comp.website }}</div>
                </td>
                <td>{{ comp.country }} · {{ comp.companyType }}</td>
                <td class="reason-cell">{{ comp.blacklistReason || '涉嫌虚假单据风控封禁' }}</td>
                <td>{{ comp.blacklistApprovedBy || '风控双人审批' }}</td>
                <td>
                  <button class="crm-btn crm-btn-outline crm-btn-sm" @click="openLiftModal(comp)">
                    <Unlock :size="13" />
                    授权解除禁联
                  </button>
                </td>
              </tr>
            </tbody>
          </table>
        </div>

        <!-- 附：个人级邮件退订独立对照清单（区分整企拉黑与单个邮箱退订） -->
        <div v-if="unsubscribedContactsSummary.length" class="unsub-contrast-box">
          <div class="uc-title">
            <AlertTriangle :size="14" />
            对照隔离：个人级营销邮件退订名单（非黑名单！仅排除该联系人邮箱群发，同公司其他联系人正常跟进）
          </div>
          <div class="uc-items">
            <span v-for="u in unsubscribedContactsSummary" :key="u.email" class="uc-pill">
              <strong>{{ u.contactName }}</strong> ({{ u.email }}) — 所属企业：
              <button type="button" class="link-btn" @click="store.openCompanyDrawer(u.companyId)">
                {{ u.companyName }}
              </button>
            </span>
          </div>
        </div>
      </section>
    </template>

    <!-- 新增企业拉黑弹窗 -->
    <div v-if="showAddBlacklistModal" class="modal-backdrop" @click.self="showAddBlacklistModal = false">
      <div class="crm-card modal-card">
        <button class="crm-btn crm-btn-outline crm-btn-sm close-modal" @click="showAddBlacklistModal = false">
          <X :size="14" />
        </button>
        <div class="modal-head">
          <h3>新增整企黑名单禁联管控</h3>
          <p>列入黑名单后，该企业在 06 公司客户、03 邮件群发、客群回访派单与公海认领中将被全链路强制冻结拦截。</p>
        </div>
        <div class="modal-body" style="display: flex; flex-direction: column; gap: 12px">
          <label class="field-item">
            <span>选择目标公司客户 *</span>
            <select v-model="blacklistForm.companyId" class="crm-select">
              <option v-for="c in normalCompaniesForBlacklist" :key="c.id" :value="c.id">
                {{ c.name }} ({{ c.companyCode }} · {{ c.country }} · 负责人: {{ c.ownerName || '公海' }})
              </option>
            </select>
          </label>
          <label class="field-item">
            <span>风控封禁原因与证据工单说明 *</span>
            <textarea v-model="blacklistForm.reason" rows="3" class="crm-textarea" />
          </label>
          <label class="field-item">
            <span>联合审批复核人</span>
            <input v-model="blacklistForm.approvedBy" class="crm-input" />
          </label>
        </div>
        <div class="modal-foot">
          <button class="crm-btn crm-btn-outline" @click="showAddBlacklistModal = false">取消</button>
          <button class="crm-btn crm-btn-danger" @click="confirmAddBlacklist">确认执行整企禁联</button>
        </div>
      </div>
    </div>

    <!-- 管理员授权解除黑名单弹窗 -->
    <div v-if="liftingCompany" class="modal-backdrop" @click.self="liftingCompany = null">
      <div class="crm-card modal-card">
        <button class="crm-btn crm-btn-outline crm-btn-sm close-modal" @click="liftingCompany = null">
          <X :size="14" />
        </button>
        <div class="modal-head">
          <h3>管理员授权解除黑名单禁联：{{ liftingCompany.name }}</h3>
          <p>此操作属于高危敏感权限变更，解封依据将永久写入客户 360 档案时间线与平台操作审计日志。</p>
        </div>
        <div class="modal-body">
          <label class="field-item">
            <span>解封复核依据与证明材料编号 *</span>
            <textarea v-model="liftReason" rows="3" class="crm-textarea" />
          </label>
        </div>
        <div class="modal-foot">
          <button class="crm-btn crm-btn-outline" @click="liftingCompany = null">取消</button>
          <button class="crm-btn crm-btn-primary" @click="confirmLiftBlacklist">确认解除限制并留痕</button>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.rules-tab-wrap {
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.zone-switcher {
  padding: 10px;
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 10px;
}

.zone-btn {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 12px 16px;
  border-radius: 10px;
  border: 1px solid var(--crm-border);
  background: var(--crm-bg-subtle);
  text-align: left;
  transition: all 0.15s;
}

.zone-btn strong {
  display: block;
  font-size: 14px;
  color: var(--crm-ink);
}

.zone-btn span {
  display: block;
  margin-top: 2px;
  font-size: 12px;
  color: var(--crm-text-muted);
}

.zone-btn.active {
  border-color: var(--crm-brand);
  background: var(--crm-brand-soft);
}

.zone-btn.danger-zone.active {
  border-color: #e48b87;
  background: var(--crm-danger-soft);
}

.zone-btn.danger-zone.active strong {
  color: var(--crm-danger);
}

.meeting-note-card {
  padding: 16px 20px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  flex-wrap: wrap;
  background: #fffdf8;
  border-color: #f2d49b;
}

.mn-left {
  display: flex;
  align-items: flex-start;
  gap: 12px;
  flex: 1;
  min-width: 280px;
}

.mn-left strong {
  font-size: 13.5px;
  color: var(--crm-ink);
}

.mn-left p {
  margin-top: 4px;
  font-size: 12px;
  color: var(--crm-text-secondary);
}

.mn-right {
  display: flex;
  align-items: center;
  gap: 10px;
  flex-wrap: wrap;
}

.dual-rules-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 16px;
}

.rule-card,
.blacklist-policy-card {
  padding: 20px 22px;
}

.rc-head,
.sec-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
  flex-wrap: wrap;
}

.rc-head h3,
.sec-head h3 {
  margin-top: 6px;
  font-size: 15.5px;
  color: var(--crm-ink);
  display: flex;
  align-items: center;
  gap: 7px;
}

.sec-head p,
.rc-desc {
  margin: 10px 0 14px;
  font-size: 12.5px;
  color: var(--crm-text-muted);
  line-height: 1.6;
}

.switch-pill {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 5px 10px;
  border-radius: 99px;
  background: var(--crm-bg-subtle);
  border: 1px solid var(--crm-border);
  font-size: 12.5px;
  font-weight: 500;
  cursor: pointer;
}

.threshold-list {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.th-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 10px 12px;
  border-radius: 8px;
  background: var(--crm-bg-subtle);
  border: 1px solid var(--crm-divider);
  font-size: 12.5px;
}

.num-unit {
  display: flex;
  align-items: center;
  gap: 6px;
}

.num-input {
  width: 74px;
  height: 32px;
  text-align: center;
  font-weight: 600;
}

.exempt-bar,
.policy-switches {
  display: flex;
  flex-wrap: wrap;
  gap: 12px 20px;
  padding: 12px 14px;
  border-radius: 9px;
  background: var(--crm-teal-soft);
  border: 1px solid var(--crm-teal-border);
  font-size: 12.5px;
}

.policy-switches {
  background: var(--crm-danger-soft);
  border-color: #f4c2bf;
}

.exempt-bar label,
.policy-switches label {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  cursor: pointer;
  font-weight: 500;
}

.link-btn {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  margin-left: 6px;
  border: 0;
  background: none;
  padding: 0;
  font-weight: 600;
  color: var(--crm-brand-active);
  cursor: pointer;
}

.link-btn:hover {
  text-decoration: underline;
}

.muted-company {
  font-size: 12px;
  color: var(--crm-text-muted);
}

.domain-kw-grid {
  margin-top: 14px;
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 14px;
}

.dk-box {
  padding: 14px;
  border-radius: 10px;
  border: 1px solid var(--crm-border);
  background: var(--crm-bg-subtle);
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.dk-box h4 {
  font-size: 13px;
  color: var(--crm-ink);
}

.tag-list {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.danger-tag,
.warn-tag {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 3px 8px;
  border-radius: 6px;
  font-size: 12px;
  font-family: var(--crm-font-mono);
}

.danger-tag {
  background: var(--crm-danger-soft);
  color: var(--crm-danger);
  border: 1px solid #f4c2bf;
}

.warn-tag {
  background: var(--crm-warning-soft);
  color: var(--crm-warning);
  border: 1px solid #f2d49b;
  font-family: var(--crm-font-sans);
}

.danger-tag button,
.warn-tag button {
  border: 0;
  background: none;
  padding: 0 2px;
  font-size: 14px;
  line-height: 1;
}

.add-inline {
  margin-top: auto;
  display: flex;
  gap: 8px;
}

.add-inline .crm-input {
  flex: 1;
  height: 32px;
}

.blk-name {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 4px;
}

.sub-code {
  margin-top: 4px;
  font-size: 11.5px;
  color: var(--crm-text-muted);
}

.reason-cell {
  max-width: 340px;
  font-size: 12.5px;
  line-height: 1.55;
}

.unsub-contrast-box {
  margin-top: 16px;
  padding: 12px 14px;
  border-radius: 9px;
  background: var(--crm-bg-subtle);
  border: 1px dashed var(--crm-border-strong);
}

.uc-title {
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 12.5px;
  font-weight: 600;
  color: var(--crm-text-secondary);
  margin-bottom: 8px;
}

.uc-items {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  font-size: 12px;
}

.uc-pill {
  padding: 4px 10px;
  border-radius: 6px;
  background: #fff;
  border: 1px solid var(--crm-border);
}

/* Modal */
.modal-backdrop {
  position: fixed;
  inset: 0;
  z-index: 95;
  background: var(--crm-overlay);
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 20px;
}

.modal-card {
  position: relative;
  width: min(580px, 100%);
  padding: 22px 26px;
  box-shadow: var(--crm-shadow-md);
}

.close-modal {
  position: absolute;
  right: 20px;
  top: 20px;
}

.modal-head h3 {
  font-size: 17px;
}
.modal-head p {
  margin-top: 5px;
  font-size: 12.5px;
  color: var(--crm-text-muted);
}

.modal-body {
  margin: 18px 0;
}

.field-item {
  display: flex;
  flex-direction: column;
  gap: 6px;
  font-size: 12.5px;
  color: var(--crm-text-secondary);
}

.modal-foot {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
}

@media (max-width: 1024px) {
  .dual-rules-grid,
  .domain-kw-grid,
  .zone-switcher {
    grid-template-columns: minmax(0, 1fr);
  }
}
</style>
