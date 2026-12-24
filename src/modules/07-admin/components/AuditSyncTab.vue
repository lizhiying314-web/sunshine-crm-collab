<script setup lang="ts">
import { computed, ref } from 'vue'
import {
  AlertCircle,
  BadgeCheck,
  CheckCircle2,
  ExternalLink,
  RefreshCw,
  Store,
  Wrench,
} from 'lucide-vue-next'
import type { CompanyAccount, StoreStatus, VerificationStatus } from '../../../shared/types'
import { canEditCompanyForUser, formatNowTimestamp, maskSensitiveText, notifyToast, shouldMaskCompanyForUser, useCrmStore } from '../../../shared/crmSharedStore'
import type { PlatformSyncTicket } from '../adminTypes'
import { useAdminState } from '../useAdminState'

const props = defineProps<{
  mode?: 'audit_entry' | 'data_sync'
}>()

const store = useCrmStore()
const { adminState, appendAuditLog, isCurrentUserAdmin, requireAdminAction } = useAdminState()

function canOperateCompanySync(comp: CompanyAccount): boolean {
  const cur = store.currentUser.value
  if (cur.role === 'auditor') {
    notifyToast('权限拦截：审核专员在 CRM 内仅查阅审批资料，不可直接改写同步状态（规划稿 P14）', 'warning')
    return false
  }
  if (isCurrentUserAdmin() && canEditCompanyForUser(comp, cur)) {
    return true
  }
  notifyToast('权限拦截：仅管理员可模拟外部审核回调', 'warning')
  return false
}

const auditFilter = ref<'all' | 'pending_action' | 'verified_online'>('all')

const verStatusMeta: Record<VerificationStatus, { label: string; badge: string }> = {
  unsubmitted: { label: '未提交认证（已先行建档）', badge: 'crm-badge-neutral' },
  pending_review: { label: '待现有平台初审', badge: 'crm-badge-warning' },
  rejected_notified: { label: '1. 驳回 · 销售已提醒补件', badge: 'crm-badge-danger' },
  resubmitted_pending: { label: '2. 客户已重交 · 待平台复审', badge: 'crm-badge-info' },
  verified: { label: '3. 审核员已通过申请', badge: 'crm-badge-success' },
}

const storeStatusMeta: Record<StoreStatus, { label: string; badge: string }> = {
  not_created: { label: '未建店', badge: 'crm-badge-neutral' },
  draft: { label: '装修草稿', badge: 'crm-badge-neutral' },
  pending_audit: { label: '店铺视频/图集待审', badge: 'crm-badge-warning' },
  rejected: { label: '店铺审核驳回', badge: 'crm-badge-danger' },
  online: { label: '店铺已上线展示', badge: 'crm-badge-teal' },
}

const auditCompanies = computed(() => {
  return store.state.companies.filter((c) => {
    if (c.isBlacklisted) return false
    if (auditFilter.value === 'pending_action') {
      return (
        c.verificationStatus === 'rejected_notified' ||
        c.verificationStatus === 'resubmitted_pending' ||
        c.verificationStatus === 'pending_review' ||
        c.storeStatus === 'pending_audit' ||
        c.storeStatus === 'rejected'
      )
    }
    if (auditFilter.value === 'verified_online') {
      return c.verificationStatus === 'verified' && c.storeStatus === 'online'
    }
    return true
  })
})

// 同步企业认证三态分离结果（PDF P14 核心规则：销售已提醒补件 / 客户已重新提交 / 审核员已通过申请 必须独立记录）
function triggerVerificationSync(
  comp: CompanyAccount,
  targetStatus: 'rejected_notified' | 'resubmitted_pending' | 'verified'
) {
  if (!canOperateCompanySync(comp)) return
  const prev = comp.verificationStatus
  store.syncVerificationProgress(comp.id, targetStatus)
  appendAuditLog({
    moduleCode: '07 平台管理 / 06 公司客户',
    actionCategory: '平台审核与同步',
    riskLevel: 'normal',
    targetLabel: `${comp.name} (${comp.companyCode})`,
    summary: `独立同步企业认证三态流转：${verStatusMeta[prev].label} → ${verStatusMeta[targetStatus].label}`,
    beforeSnapshot: `verificationStatus = ${prev}`,
    afterSnapshot: `verificationStatus = ${targetStatus}`,
  })
}

// 同步店铺上线审核回调（与企业认证、会员开通各自独立记录！）
function syncStoreAuditOnline(comp: CompanyAccount) {
  if (!canOperateCompanySync(comp)) return
  const prev = comp.storeStatus
  const nowStr = formatNowTimestamp()
  comp.storeStatus = 'online'
  comp.storeAuditNote = `现有平台后台于 ${nowStr} 审核通过店招与货场实景视频并正式上线`

  store.state.timelineEvents.unshift({
    id: `tl-store-${Date.now()}`,
    companyId: comp.id,
    occurredAt: nowStr,
    category: 'platform_event',
    direction: 'system',
    actor: store.currentUser.value.name,
    title: '平台状态同步：会员企业店铺审核通过并上线',
    summary: comp.storeAuditNote,
  })

  appendAuditLog({
    moduleCode: '07 平台管理 / 06 公司客户',
    actionCategory: '平台审核与同步',
    targetLabel: `${comp.name} (店铺审核)`,
    summary: `同步现有平台店铺上线审核通过结果（与企业认证、会员周期各自独立存储）`,
    beforeSnapshot: `storeStatus = ${prev}`,
    afterSnapshot: 'storeStatus = online',
  })

  store.pushBusEvent(
    '07 平台管理',
    '06 公司客户',
    store.currentUser.value.name,
    `同步「${comp.name}」会员企业店铺视频审核通过上线`
  )
  notifyToast(`已同步「${comp.name}」店铺审核通过状态！`)
}

function jumpToSunshinePlatformAudit(comp: CompanyAccount, targetType: 'enterprise' | 'store') {
  const url =
    targetType === 'enterprise'
      ? comp.platformAuditUrl
      : `https://admin.sunshinescrap.com/audit/store/${comp.companyCode}`
  window.open(url, '_blank', 'noopener,noreferrer')
  notifyToast(`已在新窗口打开现有 SUNSHINE 平台审核后台入口：${url}`, 'info')
}

// 平台数据同步：幂等校验演练与 syncStatus = anomaly 异常工单人工核实修复
function simulateIdempotentPush() {
  if (!requireAdminAction('模拟重复推送')) return
  const sample = adminState.syncTickets.find(t => t.isHistoricalBackfill)
  if (!sample) return
  const duplicate = adminState.syncTickets.find(t => t.eventId === sample.eventId &&
    t.companyCode === sample.companyCode && t.platformAccount === sample.platformAccount)
  if (!duplicate) return
  duplicate.lastSyncAt = formatNowTimestamp()
  notifyToast('幂等网关校验通过：重复事件 ID 只记一次，历史补录已自动豁免生成过期任务！', 'info')
}

// 动态对齐 store 内公司的真实 syncStatus，避免单独点击顶栏“重置测试数据”后工单状态与公司主档脱节
function platformAccountText(ticket: PlatformSyncTicket) {
  const company = store.state.companies.find(c => c.id === ticket.companyId)
  return maskSensitiveText(ticket.platformAccount, !company || shouldMaskCompanyForUser(company, store.currentUser.value))
}

const displaySyncTickets = computed(() =>
  adminState.syncTickets.map((tk) => {
    const comp = store.state.companies.find((c) => c.id === tk.companyId)
    if (tk.eventType === '企业行为流同步' && comp) {
      return {
        ...tk,
        syncState: comp.syncStatus === 'anomaly' ? ('anomaly' as const) : ('synced' as const),
      }
    }
    return tk
  })
)

function resolveSyncAnomalyTicket(ticket: PlatformSyncTicket) {
  if (!requireAdminAction('人工核实修复平台数据同步异常工单')) return
  const realTicket = adminState.syncTickets.find((x) => x.id === ticket.id) || ticket
  const comp = store.state.companies.find((c) => c.id === realTicket.companyId)
  const nowStr = formatNowTimestamp()
  realTicket.syncState = 'synced'
  realTicket.lastSyncAt = nowStr
  realTicket.resolvedNote = `已由 ${store.currentUser.value.name} 于 ${nowStr} 完成集团子公司账号归属核实并恢复实时行为流`

  if (comp && comp.syncStatus === 'anomaly') {
    comp.syncStatus = 'normal'
    // 修复同步状态不会产生用户行为，保留最近活跃时间及原评级。
  }

  appendAuditLog({
    moduleCode: '07 平台管理 / 06 公司客户',
    actionCategory: '平台审核与同步',
    riskLevel: 'sensitive',
    targetLabel: `${ticket.companyName} (${ticket.eventId})`,
    summary: `人工核实解决平台数据同步异常工单，将企业 syncStatus 由 anomaly 恢复为 normal`,
    beforeSnapshot: 'syncStatus = anomaly',
    afterSnapshot: 'syncStatus = normal (行为日志恢复对齐)',
  })

  store.pushBusEvent(
    '07 平台管理',
    '06 公司客户 / 02 数据看板',
    store.currentUser.value.name,
    `人工修复「${ticket.companyName}」SSO 归属同步异常，恢复 syncStatus = normal`
  )
  notifyToast(`已完成「${ticket.companyName}」同步异常核实，企业状态已恢复为正常同步！`)
}
</script>

<template>
  <div class="audit-sync-wrap">
    <!-- 模块 1：会议手写拍板 1 —— 现有平台审核联动入口 & 企业认证三态独立记录 -->
    <section v-if="!props.mode || props.mode === 'audit_entry'" class="crm-card block-card">
      <div class="sec-head">
        <div>
          <div class="title-with-tag">
            <h3>
              <BadgeCheck :size="18" style="color: var(--crm-brand)" />
              企业资质认证 & 店铺上线审核联动入口（对接现有 SUNSHINE 平台后台）
            </h3>
            <span class="crm-badge crm-badge-brand">会议手写拍板落地</span>
          </div>
          <p>
            落实会议手写批注：「目前审核类的放在自己现在的平台；CRM 做对应的入口」。严格将<strong>①销售已提醒客户补件</strong>、<strong>②客户已重新提交（自动结案销售补件日程）</strong>、<strong>③审核员已通过申请</strong>作为三个截然不同的状态独立同步记录，且<strong>企业认证、会员开通、店铺上线</strong>三者状态各自独立。
          </p>
        </div>

        <div class="filter-pills">
          <button
            type="button"
            class="pill-btn"
            :class="{ active: auditFilter === 'all' }"
            @click="auditFilter = 'all'"
          >
            全部在册企业
          </button>
          <button
            type="button"
            class="pill-btn"
            :class="{ active: auditFilter === 'pending_action' }"
            @click="auditFilter = 'pending_action'"
          >
            待补件 / 待审核队列
          </button>
          <button
            type="button"
            class="pill-btn"
            :class="{ active: auditFilter === 'verified_online' }"
            @click="auditFilter = 'verified_online'"
          >
            双审通过已上线
          </button>
        </div>
      </div>

      <div class="crm-table-wrap">
        <table class="crm-table">
          <thead>
            <tr>
              <th>公司客户 / 负责人</th>
              <th>企业资质认证状态（三态分离记录）</th>
              <th>会员店铺上线状态（独立于认证）</th>
              <th>模拟平台状态回调同步</th>
              <th>现有平台审核后台直达入口</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="comp in auditCompanies" :key="comp.id">
              <td>
                <button
                  type="button"
                  class="comp-link"
                  @click="store.openCompanyDrawer(comp.id)"
                >
                  {{ comp.name }}
                </button>
                <div class="sub-line tabular-nums">
                  {{ comp.companyCode }} · {{ comp.country }} · 销售：{{ comp.ownerName || '公海' }}
                </div>
              </td>

              <td>
                <span class="crm-badge" :class="verStatusMeta[comp.verificationStatus].badge">
                  {{ verStatusMeta[comp.verificationStatus].label }}
                </span>
                <div class="note-line">{{ comp.verificationVersionNote }}</div>
              </td>

              <td>
                <span class="crm-badge" :class="storeStatusMeta[comp.storeStatus].badge">
                  <Store :size="12" />
                  {{ storeStatusMeta[comp.storeStatus].label }}
                </span>
                <div class="note-line">
                  会员：<strong>{{ comp.currentTier }}</strong> · {{ comp.storeAuditNote }}
                </div>
              </td>

              <td>
                <span v-if="!isCurrentUserAdmin()" class="muted-sync-tip">仅查阅 · 由现有平台审核</span>
                <div v-else class="sync-btns">
                  <span v-if="comp.verificationStatus === 'unsubmitted'" class="muted-sync-tip">
                    待企业在平台提交资质
                  </span>
                  <button
                    v-if="comp.verificationStatus === 'pending_review'"
                    class="crm-btn crm-btn-outline crm-btn-sm"
                    @click="triggerVerificationSync(comp, 'rejected_notified')"
                  >
                    记为①已提醒补件
                  </button>
                  <button
                    v-if="comp.verificationStatus === 'rejected_notified'"
                    class="crm-btn crm-btn-soft crm-btn-sm"
                    title="同步客户已重交后，系统自动办结 01 工作台中的认证补件待办！"
                    @click="triggerVerificationSync(comp, 'resubmitted_pending')"
                  >
                    同步②客户已重交
                  </button>
                  <button
                    v-if="
                      comp.verificationStatus === 'pending_review' ||
                      comp.verificationStatus === 'resubmitted_pending'
                    "
                    class="crm-btn crm-btn-teal crm-btn-sm"
                    @click="triggerVerificationSync(comp, 'verified')"
                  >
                    同步③审核通过
                  </button>
                  <button
                    v-if="comp.storeStatus === 'pending_audit' || comp.storeStatus === 'rejected'"
                    class="crm-btn crm-btn-teal crm-btn-sm"
                    @click="syncStoreAuditOnline(comp)"
                  >
                    同步店铺过审上线
                  </button>
                  <span
                    v-if="comp.verificationStatus === 'verified' && comp.storeStatus === 'online'"
                    class="done-hint"
                  >
                    <CheckCircle2 :size="13" />
                    双态正常在线
                  </span>
                </div>
              </td>

              <td>
                <div class="jump-group">
                  <button
                    class="crm-btn crm-btn-primary crm-btn-sm"
                    @click="jumpToSunshinePlatformAudit(comp, 'enterprise')"
                  >
                    <ExternalLink :size="13" />
                    资质审核台
                  </button>
                  <button
                    class="crm-btn crm-btn-outline crm-btn-sm"
                    @click="jumpToSunshinePlatformAudit(comp, 'store')"
                  >
                    <Store :size="13" />
                    店铺审核台
                  </button>
                </div>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </section>

    <!-- 模块 2：平台数据同步（身份匹配幂等去重 & syncStatus = anomaly 异常工单） -->
    <section v-if="!props.mode || props.mode === 'data_sync'" class="crm-card block-card">
      <div class="sec-head">
        <div>
          <h3>
            <RefreshCw :size="17" style="color: var(--crm-teal)" />
            平台行为数据同步监控（幂等关联去重 & 同步异常 `syncStatus = anomaly` 工单）
          </h3>
          <p>
            采用 <code>平台登录账号 + 企业编号 + 事件 ID</code> 联合主键幂等写入：重复推送只记一次，历史补录绝不触发过期跟进任务；归属冲突或接口延迟自动标记 <code>syncStatus = anomaly</code>，防止看板与客群将其误判为“从未登录/未沟通”。
          </p>
        </div>

        <button class="crm-btn crm-btn-outline" @click="simulateIdempotentPush">
          <RefreshCw :size="14" />
          模拟重复事件推送（幂等校验测试）
        </button>
      </div>

      <div class="crm-table-wrap">
        <table class="crm-table">
          <thead>
            <tr>
              <th>事件 ID / 发生时间</th>
              <th>匹配企业与平台账号</th>
              <th>同步事件类别</th>
              <th>状态与幂等 / 异常原因</th>
              <th>人工核实操作</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="tk in displaySyncTickets" :key="tk.id">
              <td class="tabular-nums">
                <code>{{ tk.eventId }}</code>
                <div class="sub-line">最后同步：{{ tk.lastSyncAt }}</div>
              </td>

              <td>
                <button
                  type="button"
                  class="comp-link"
                  @click="store.openCompanyDrawer(tk.companyId)"
                >
                  {{ tk.companyName }}
                </button>
                <div class="sub-line">{{ tk.companyCode }} · {{ platformAccountText(tk) }}</div>
              </td>

              <td>
                <span>{{ tk.eventType }}</span>
                <div v-if="tk.isHistoricalBackfill" class="crm-badge crm-badge-neutral" style="margin-top: 4px">
                  历史数据补录（免派过期任务）
                </div>
              </td>

              <td class="reason-col">
                <span
                  v-if="tk.syncState === 'anomaly'"
                  class="crm-badge crm-badge-danger"
                >
                  <AlertCircle :size="12" />
                  syncStatus = anomaly (异常保护中)
                </span>
                <span
                  v-else-if="tk.syncState === 'conflict_pending'"
                  class="crm-badge crm-badge-warning"
                >
                  待平台审批回调
                </span>
                <span
                  v-else-if="tk.syncState === 'idempotent_skipped'"
                  class="crm-badge crm-badge-info"
                >
                  幂等命中已去重跳过
                </span>
                <span v-else class="crm-badge crm-badge-success">
                  同步正常
                </span>
                <div class="note-line">{{ tk.resolvedNote || tk.failReason }}</div>
              </td>

              <td>
                <button
                  v-if="tk.syncState === 'anomaly'"
                  class="crm-btn crm-btn-teal crm-btn-sm"
                  @click="resolveSyncAnomalyTicket(tk)"
                >
                  <Wrench :size="13" />
                  人工核实并恢复正常
                </button>
                <button
                  class="crm-btn crm-btn-outline crm-btn-sm"
                  style="margin-left: 4px"
                  @click="store.openCompanyDrawer(tk.companyId)"
                >
                  查看档案
                </button>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </section>
  </div>
</template>

<style scoped>
.audit-sync-wrap {
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.block-card {
  padding: 20px 22px;
}

.sec-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 16px;
  flex-wrap: wrap;
  margin-bottom: 16px;
}

.title-with-tag {
  display: flex;
  align-items: center;
  gap: 10px;
  flex-wrap: wrap;
}

.sec-head h3 {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 16px;
  color: var(--crm-ink);
}

.sec-head p {
  margin-top: 6px;
  font-size: 12.5px;
  color: var(--crm-text-muted);
  line-height: 1.65;
  max-width: 880px;
}

.filter-pills {
  display: flex;
  gap: 6px;
  flex-wrap: wrap;
}

.pill-btn {
  padding: 6px 12px;
  border-radius: 99px;
  border: 1px solid var(--crm-border-strong);
  background: #fff;
  font-size: 12.5px;
  font-weight: 500;
}

.pill-btn.active {
  border-color: var(--crm-brand);
  background: var(--crm-brand-soft);
  color: var(--crm-brand-active);
}

.comp-link {
  border: 0;
  background: none;
  padding: 0;
  font-size: 13.5px;
  font-weight: 600;
  color: var(--crm-ink);
  text-align: left;
  cursor: pointer;
}

.comp-link:hover {
  color: var(--crm-brand);
  text-decoration: underline;
}

.sub-line {
  margin-top: 3px;
  font-size: 11.5px;
  color: var(--crm-text-muted);
}

.note-line {
  margin-top: 5px;
  font-size: 12px;
  color: var(--crm-text-secondary);
  line-height: 1.5;
  max-width: 310px;
}

.reason-col .note-line {
  max-width: 380px;
}

.sync-btns,
.jump-group {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  align-items: center;
}

.done-hint {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  font-size: 12px;
  color: var(--crm-teal);
  font-weight: 500;
}

.muted-sync-tip {
  font-size: 12px;
  color: var(--crm-text-muted);
}
</style>
