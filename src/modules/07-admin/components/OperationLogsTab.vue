<script setup lang="ts">
import { computed, ref } from 'vue'
import {
  Download,
  Eye,
  FileClock,
  Radio,
  Search,
  ShieldAlert,
  X,
} from 'lucide-vue-next'
import { CrmEmptyState } from '../../../shared/ui'
import { formatNowTimestamp, notifyToast, useCrmStore } from '../../../shared/crmSharedStore'
import type { AdminAuditLogItem } from '../adminTypes'
import { useAdminState } from '../useAdminState'
import { useModalEsc } from '../useModalEsc'

const store = useCrmStore()
const { adminState, appendAuditLog, isCurrentUserAdmin } = useAdminState()

const keyword = ref('')
const categoryFilter = ref('all')
const riskFilter = ref<'all' | 'normal' | 'sensitive' | 'critical'>('all')
const selectedLogDetail = ref<AdminAuditLogItem | null>(null)

const categoryOptions = [
  '部门与账号管理',
  '账号权限变更',
  'AI模型与脱敏配置',
  '字段与字典设置',
  '客户回收规则',
  '黑名单风控加解锁',
  '平台审核与同步',
  '数据导入导出与指派',
]

function inferBusEventCategory(summary: string, source: string): AdminAuditLogItem['actionCategory'] {
  if (/黑名单|禁联/.test(summary)) return '黑名单风控加解锁'
  if (/认证|补件|同步|anomaly/.test(summary) || source.includes('同步')) return '平台审核与同步'
  if (/权限/.test(summary)) return '账号权限变更'
  if (/模型|AI|信用/.test(summary)) return 'AI模型与脱敏配置'
  if (/字段|字典/.test(summary)) return '字段与字典设置'
  if (/公海|移除|回收/.test(summary)) return '客户回收规则'
  return '数据导入导出与指派'
}

// 合并模块内结构化审计日志与其他模块 (01~06) 的跨模块总线事件，剔除 07 本模块自身脉冲防止双倍重复日志
const unifiedLogs = computed<AdminAuditLogItem[]>(() => {
  const busMapped: AdminAuditLogItem[] = store.busActivityLog.value
    .filter((ev) => !ev.sourceModule.startsWith('07'))
    .map((ev) => ({
      id: `bus-map-${ev.id}`,
      occurredAt: ev.time,
      actorName: ev.actor,
      actorRole: '跨模块业务联动',
      moduleCode: `${ev.sourceModule} → ${ev.targetModules}`,
      actionCategory: inferBusEventCategory(ev.summary, ev.sourceModule),
      riskLevel: 'normal',
      targetLabel: ev.targetModules,
      summary: ev.summary,
      ipAddress: '192.168.10.25',
    }))

  return [...adminState.auditLogs, ...busMapped].sort((a, b) =>
    b.occurredAt.localeCompare(a.occurredAt)
  )
})

const filteredLogs = computed(() => {
  const q = keyword.value.trim().toLowerCase()
  return unifiedLogs.value.filter((item) => {
    if (categoryFilter.value !== 'all' && item.actionCategory !== categoryFilter.value) return false
    if (riskFilter.value !== 'all' && item.riskLevel !== riskFilter.value) return false
    if (!q) return true
    return (
      item.actorName.toLowerCase().includes(q) ||
      item.moduleCode.toLowerCase().includes(q) ||
      item.targetLabel.toLowerCase().includes(q) ||
      item.summary.toLowerCase().includes(q)
    )
  })
})

const riskMeta = {
  normal: { label: '常规操作', badge: 'crm-badge-neutral' },
  sensitive: { label: '敏感变更', badge: 'crm-badge-warning' },
  critical: { label: '高危风控', badge: 'crm-badge-danger' },
}

function escapeCsvCell(raw: string): string {
  const singleLine = String(raw ?? '').replace(/\r?\n/g, ' ')
  // 防护 Excel / WPS CSV 公式注入
  const formulaSafe = /^\s*[=+\-@\t\r]/.test(singleLine) ? `'${singleLine}` : singleLine
  return `"${formulaSafe.replace(/"/g, '""')}"`
}

function canCurrentUserExportLogs(): boolean {
  if (isCurrentUserAdmin()) return true
  const cur = store.currentUser.value
  const prof = adminState.permissions.find(p => p.accountId === cur.id)
  return Boolean(prof?.canExportData && prof.modules.some(m =>
    m.moduleId === '07-admin' && m.canView && m.canExport))
}

function exportAuditCsv() {
  if (!canCurrentUserExportLogs()) {
    notifyToast(
      `导出权限拦截：当前视角（${store.currentUser.value.name}）未被授予数据导出权限，请由管理员或获授权主管导出！`,
      'warning'
    )
    return
  }
  const headers = ['操作时间', '操作人', '岗位角色', '涉及模块', '动作分类', '审计等级', '操作对象', '详细审计摘要', '终端IP']
  const rows = filteredLogs.value.map((l) => [
    l.occurredAt,
    l.actorName,
    l.actorRole,
    l.moduleCode,
    l.actionCategory,
    riskMeta[l.riskLevel].label,
    l.targetLabel,
    l.summary,
    l.ipAddress,
  ])

  const csvContent =
    '\uFEFF' +
    [headers.map(escapeCsvCell).join(','), ...rows.map((r) => r.map(escapeCsvCell).join(','))].join('\n')

  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = `SUNSHINE_CRM_平台操作审计日志_${formatNowTimestamp().slice(0, 10)}.csv`
  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)
  setTimeout(() => URL.revokeObjectURL(url), 1500)

  // 导出动作本身自动写入审计留痕（规划稿 P14：导出操作必须授权留痕）
  appendAuditLog({
    moduleCode: '07 平台管理',
    actionCategory: '数据导入导出与指派',
    riskLevel: 'sensitive',
    targetLabel: `平台审计日志报表 (${rows.length} 条)`,
    summary: `导出平台操作审计日志 CSV 报表，共 ${rows.length} 条记录`,
  })
  notifyToast(`已导出 ${rows.length} 条平台操作日志（本次导出行为已同步写入审计留痕）！`)
}

useModalEsc([
  () => {
    if (selectedLogDetail.value) {
      selectedLogDetail.value = null
      return true
    }
    return false
  },
])
</script>

<template>
  <div class="logs-tab-wrap">
    <section class="crm-card logs-card">
      <div class="sec-head">
        <div>
          <h3>
            <FileClock :size="18" />
            全平台操作审计日志管理（不可篡改 · 敏感权限与数据流转全程留痕）
          </h3>
          <p>
            自动汇聚部门与员工账号变更、账号模块级权限调整、AI 脱敏模型变更、字段字典增删、客户移除公海、黑名单加解锁、批量导出与跨模块总线写操作。
          </p>
        </div>

        <button class="crm-btn crm-btn-outline" @click="exportAuditCsv">
          <Download :size="15" />
          导出审计日志 CSV（自动留痕）
        </button>
      </div>

      <div class="filter-bar">
        <div class="search-wrap">
          <Search :size="15" class="s-icon" />
          <input
            v-model="keyword"
            class="crm-input s-input"
            placeholder="搜索操作人、目标企业/账号、涉及模块或日志详情..."
          />
        </div>

        <select v-model="categoryFilter" class="crm-select">
          <option value="all">全部操作审计分类</option>
          <option v-for="cat in categoryOptions" :key="cat" :value="cat">{{ cat }}</option>
        </select>

        <select v-model="riskFilter" class="crm-select">
          <option value="all">全部审计风险等级</option>
          <option value="critical">高危风控（拉黑 / 解封禁联）</option>
          <option value="sensitive">敏感变更（权限 / 导出 / 规则）</option>
          <option value="normal">常规操作与跨模块联动</option>
        </select>
      </div>

      <div v-if="filteredLogs.length" class="crm-table-wrap">
        <table class="crm-table">
          <thead>
            <tr>
              <th>发生时间 / IP</th>
              <th>操作人</th>
              <th>涉及模块 & 动作分类</th>
              <th>审计等级</th>
              <th>关联对象</th>
              <th>操作变更摘要</th>
              <th>详情快照</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="log in filteredLogs" :key="log.id">
              <td class="tabular-nums">
                <div class="time-main">{{ log.occurredAt }}</div>
                <div class="ip-sub">IP: {{ log.ipAddress }}</div>
              </td>

              <td>
                <strong>{{ log.actorName }}</strong>
                <div class="ip-sub">{{ log.actorRole }}</div>
              </td>

              <td>
                <div class="mod-line">
                  <Radio v-if="log.id.startsWith('bus-map-')" :size="12" style="color: var(--crm-teal)" />
                  <span>{{ log.moduleCode }}</span>
                </div>
                <div class="ip-sub">{{ log.actionCategory }}</div>
              </td>

              <td>
                <span class="crm-badge" :class="riskMeta[log.riskLevel].badge">
                  <ShieldAlert v-if="log.riskLevel === 'critical'" :size="11" />
                  {{ riskMeta[log.riskLevel].label }}
                </span>
              </td>

              <td>
                <strong class="target-col">{{ log.targetLabel }}</strong>
              </td>

              <td class="summary-col">
                {{ log.summary }}
              </td>

              <td>
                <button
                  class="crm-btn crm-btn-outline crm-btn-sm"
                  @click="selectedLogDetail = log"
                >
                  <Eye :size="13" />
                  审计快照
                </button>
              </td>
            </tr>
          </tbody>
        </table>
      </div>

      <CrmEmptyState
        v-else
        title="暂无符合筛选条件的操作日志"
        description="您可以清除筛选关键词，或在上方各管理页签执行一次配置保存查看实时审计写入。"
      />
    </section>

    <!-- 审计变更前后快照详情弹窗 -->
    <div v-if="selectedLogDetail" class="modal-backdrop" @click.self="selectedLogDetail = null">
      <div class="crm-card modal-card" role="dialog" aria-modal="true" aria-label="操作审计溯源快照详情">
        <button class="crm-btn crm-btn-outline crm-btn-sm close-modal" aria-label="关闭弹窗" @click="selectedLogDetail = null">
          <X :size="14" />
        </button>
        <div class="modal-head">
          <h3>操作审计溯源快照详情</h3>
          <p class="tabular-nums">
            审计流水号：<code>{{ selectedLogDetail.id }}</code> · 时间：{{ selectedLogDetail.occurredAt }}
          </p>
        </div>

        <div class="modal-body detail-grid">
          <div><span>操作执行人：</span><strong>{{ selectedLogDetail.actorName }}（{{ selectedLogDetail.actorRole }}）</strong></div>
          <div><span>终端来源 IP：</span><code>{{ selectedLogDetail.ipAddress }}</code></div>
          <div><span>关联功能模块：</span><strong>{{ selectedLogDetail.moduleCode }}</strong></div>
          <div><span>审计分类等级：</span><strong>{{ selectedLogDetail.actionCategory }} · {{ riskMeta[selectedLogDetail.riskLevel].label }}</strong></div>
          <div class="full-span"><span>作用目标对象：</span><strong>{{ selectedLogDetail.targetLabel }}</strong></div>
          <div class="full-span"><span>完整审计描述：</span><p class="detail-p">{{ selectedLogDetail.summary }}</p></div>

          <div v-if="selectedLogDetail.beforeSnapshot || selectedLogDetail.afterSnapshot" class="diff-box full-span">
            <div v-if="selectedLogDetail.beforeSnapshot" class="diff-row before">
              <span>变更前快照 (Before)：</span>
              <code>{{ selectedLogDetail.beforeSnapshot }}</code>
            </div>
            <div v-if="selectedLogDetail.afterSnapshot" class="diff-row after">
              <span>变更后快照 (After)：</span>
              <code>{{ selectedLogDetail.afterSnapshot }}</code>
            </div>
          </div>
        </div>

        <div class="modal-foot">
          <button class="crm-btn crm-btn-primary" @click="selectedLogDetail = null">关闭</button>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.logs-tab-wrap {
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.logs-card {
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

.sec-head h3 {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 16px;
  color: var(--crm-ink);
}

.sec-head p {
  margin-top: 5px;
  font-size: 12.5px;
  color: var(--crm-text-muted);
  line-height: 1.6;
}

.filter-bar {
  display: flex;
  gap: 10px;
  flex-wrap: wrap;
  margin-bottom: 14px;
}

.search-wrap {
  position: relative;
  flex: 1;
  min-width: 240px;
}

.s-icon {
  position: absolute;
  left: 11px;
  top: 50%;
  transform: translateY(-50%);
  color: var(--crm-text-subtle);
}

.s-input {
  width: 100%;
  padding-left: 34px;
}

.time-main {
  font-weight: 500;
  color: var(--crm-ink);
  white-space: nowrap;
}

.ip-sub {
  margin-top: 3px;
  font-size: 11.5px;
  color: var(--crm-text-muted);
}

.mod-line {
  display: flex;
  align-items: center;
  gap: 5px;
  font-weight: 500;
  color: var(--crm-ink);
}

.target-col {
  font-size: 12.5px;
  color: var(--crm-ink);
}

.summary-col {
  max-width: 360px;
  font-size: 12.5px;
  line-height: 1.55;
  color: var(--crm-text);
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
  width: min(640px, 100%);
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
  margin-top: 4px;
  font-size: 12px;
  color: var(--crm-text-muted);
}

.detail-grid {
  margin: 18px 0;
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 12px;
  font-size: 13px;
}

.detail-grid span {
  color: var(--crm-text-muted);
}

.full-span {
  grid-column: 1 / -1;
}

.detail-p {
  margin-top: 5px;
  padding: 10px 12px;
  border-radius: 8px;
  background: var(--crm-bg-subtle);
  line-height: 1.6;
}

.diff-box {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.diff-row {
  padding: 10px 12px;
  border-radius: 8px;
  font-size: 12px;
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.diff-row.before {
  background: var(--crm-danger-soft);
  border: 1px solid #f4c2bf;
}

.diff-row.after {
  background: var(--crm-teal-soft);
  border: 1px solid var(--crm-teal-border);
}

.diff-row code {
  font-family: var(--crm-font-mono);
  word-break: break-word;
}

.modal-foot {
  display: flex;
  justify-content: flex-end;
}

@media (max-width: 720px) {
  .detail-grid {
    grid-template-columns: minmax(0, 1fr);
  }
}
</style>
