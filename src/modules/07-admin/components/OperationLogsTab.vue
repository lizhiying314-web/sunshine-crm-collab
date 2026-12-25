<script setup lang="ts">
import { computed, ref } from 'vue'
import {
  Download,
  Eye,
  FileClock,
  Radio,
  ShieldAlert,
  X,
} from 'lucide-vue-next'
import { CrmEmptyState } from '../../../shared/ui'
import { formatNowTimestamp, notifyToast, useCrmStore } from '../../../shared/crmSharedStore'
import type { AdminAuditLogItem } from '../adminTypes'
import { useAdminState } from '../useAdminState'
import { classifyAction, classifyEntity } from '../operationHistory'
import { useModalEsc } from '../useModalEsc'

const store = useCrmStore()
const { adminState, appendAuditLog, isCurrentUserAdmin } = useAdminState()

const selectedLogDetail = ref<AdminAuditLogItem | null>(null)
const emptyFilters = () => ({
  keyword: '', actor: '', department: '', module: '', category: '', entity: '',
  risk: '', result: '', start: '', end: '', actions: [] as string[],
})
const filters = ref(emptyFilters())
const unifiedLogs = computed(() => adminState.auditLogs.map(log => {
  const employee = adminState.accounts.find(a => log.actorId ? a.id === log.actorId : a.name === log.actorName)
  return {
    ...log, actorDept: log.actorDept || employee?.department || '未登记',
    actorKey: log.actorId || employee?.id || log.actorName,
    actionType: log.actionType || classifyAction(log.summary,log.actionCategory),
    targetEntity: classifyEntity(log), resultStatus: log.resultStatus || '成功',
  }
}).sort((a,b) => b.occurredAt.localeCompare(a.occurredAt)))
const actorOptions = computed(() => {
  const options = new Map(unifiedLogs.value.map(log => [log.actorKey, log.actorName]))
  for (const acc of adminState.accounts) options.set(acc.id, acc.name + ' · ' + acc.staffCode)
  return options
})
function options(key: 'actorDept' | 'moduleCode' | 'targetEntity' | 'actionType' | 'actionCategory') {
  return [...new Set(unifiedLogs.value.map(row => row[key]))].sort()
}
const filteredLogs = computed(() => {
  const f = filters.value
  const query = f.keyword.trim().toLowerCase()
  return unifiedLogs.value.filter(l => {
    const date = l.occurredAt.slice(0,10)
    return (!f.start || date >= f.start) && (!f.end || date <= f.end) &&
      (!f.actor || l.actorKey === f.actor) && (!f.department || l.actorDept === f.department) &&
      (!f.module || l.moduleCode === f.module) && (!f.category || l.actionCategory === f.category) &&
      (!f.entity || l.targetEntity === f.entity) && (!f.risk || l.riskLevel === f.risk) &&
      (!f.result || l.resultStatus === f.result) && (!f.actions.length || f.actions.includes(l.actionType)) &&
      (!query || [l.id, l.actorName, actorOptions.value.get(l.actorKey), l.actorDept, l.moduleCode,
        l.targetLabel, l.summary, l.ipAddress, l.deviceLabel, l.actionType].join(' ').toLowerCase().includes(query))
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
  return Boolean(prof?.canExportData && prof.level3Perms.some(m =>
    m.code === '07-7-1' && m.canView && m.canImportExport))
}

function exportAuditCsv() {
  if (!canCurrentUserExportLogs()) {
    notifyToast(
      `导出权限拦截：当前视角（${store.currentUser.value.name}）未被授予数据导出权限，请由管理员或获授权主管导出！`,
      'warning'
    )
    return
  }
  const headers = ['操作时间','操作人','岗位角色','部门','操作类型','对象类型','结果','涉及模块','动作分类','审计等级','操作对象','详细审计摘要','终端IP','设备','流水号']
  const rows = filteredLogs.value.map((l) => [
    l.occurredAt,
    l.actorName,
    l.actorRole,
    l.actorDept,l.actionType,l.targetEntity,l.resultStatus,
    l.moduleCode,
    l.actionCategory,
    riskMeta[l.riskLevel].label,
    l.targetLabel,
    l.summary,
    l.ipAddress,
    l.deviceLabel || '—',l.id,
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
            账号操作记录
          </h3>
          <p>
            汇总本浏览器的测试记录、账号操作与跨模块事件。可多选操作类型，导出当前筛选结果。
          </p>
        </div>

        <button class="crm-btn crm-btn-outline" @click="exportAuditCsv">
          <Download :size="15" />
          导出 CSV
        </button>
      </div>

      <div class="log-filters">
        <input class="crm-input" v-model="filters.keyword" placeholder="搜索姓名、工号、对象、IP 或摘要" />
        <select v-model="filters.actor" class="crm-select" aria-label="账号"><option value="">全部账号</option>
          <option v-for="[id,name] in actorOptions" :value="id" :key="id">{{ name }}</option>
        </select>
        <select class="crm-select" v-model="filters.department" aria-label="部门"><option value="">全部部门</option>
          <option v-for="v in options('actorDept')" :key="v">{{ v }}</option>
        </select>
        <select class="crm-select" v-model="filters.module" aria-label="模块"><option value="">全部模块</option>
          <option v-for="v in options('moduleCode')" :key="v">{{ v }}</option>
        </select>
        <select class="crm-select" v-model="filters.entity" aria-label="对象"><option value="">全部对象</option>
          <option v-for="v in options('targetEntity')" :key="v">{{ v }}</option>
        </select>
        <select class="crm-select" v-model="filters.category" aria-label="分类"><option value="">全部分类</option>
          <option v-for="v in options('actionCategory')" :key="v">{{ v }}</option>
        </select>
        <select class="crm-select" v-model="filters.risk" aria-label="风险"><option value="">全部风险等级</option>
          <option v-for="(v,key) in riskMeta" :key="key" :value="key">{{ v.label }}</option>
        </select>
        <select class="crm-select" v-model="filters.result" aria-label="结果"><option value="">全部结果</option><option>成功</option><option>已拦截</option></select>
      </div>
      <div class="log-dates">
        操作日期 <input type="date" aria-label="开始日期" class="crm-input" v-model="filters.start" :max="filters.end" />
        至 <input type="date" aria-label="结束日期" class="crm-input" v-model="filters.end" :min="filters.start" />
        <span v-if="filters.end && filters.start > filters.end" role="alert">结束日期不能早于开始日期</span>
        <button class="crm-btn crm-btn-outline" @click="filters = emptyFilters()">重置筛选</button>
        <strong>共 {{ filteredLogs.length }} 条</strong>
      </div>
      <div class="action-picks">
        <label v-for="v in options('actionType')" :key="v" :class="{ picked: filters.actions.includes(v) }">
          <input v-model="filters.actions" type="checkbox" :value="v" /> {{ v }}
        </label>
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
                <div class="ip-sub">{{ log.actorDept }} · {{ log.actorRole }}</div>
              </td>

              <td>
                <div class="mod-line">
                  <Radio v-if="log.id.startsWith('bus-')" :size="12" style="color: var(--crm-teal)" />
                  <span>{{ log.moduleCode }}</span>
                </div>
                <div class="ip-sub">{{ log.actionType }} · {{ log.resultStatus }}</div>
              </td>

              <td>
                <span class="crm-badge" :class="riskMeta[log.riskLevel].badge">
                  <ShieldAlert v-if="log.riskLevel === 'critical'" :size="11" />
                  {{ riskMeta[log.riskLevel].label }}
                </span>
              </td>

              <td>
                <button v-if="log.companyId && store.state.companies.some(c => c.id === log.companyId)" class="crm-btn crm-btn-soft crm-btn-sm target-col" @click="store.openCompanyDrawer(log.companyId)">{{ log.targetLabel }}</button>
                <strong v-else class="target-col">{{ log.targetLabel }}</strong>
                <div class="ip-sub">{{ log.targetEntity }}</div>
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
          <div><span>操作与结果</span>{{ selectedLogDetail.actionType }} · {{ selectedLogDetail.resultStatus }}</div>
          <div><span>设备</span>{{ selectedLogDetail.deviceLabel || '未记录' }}</div>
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
.log-filters {display:grid; grid-template-columns:1.55fr 1.1fr 1fr 1fr; gap:10px}
.log-filters > * { min-width:0; width:100% }
.log-dates,.action-picks { display:flex; flex-wrap:wrap; gap:8px; align-items:center; font-size:13px; margin:14px 0 }
.log-dates input {width:157px}
.log-dates strong {margin-left:auto}
.action-picks label {display:flex; align-items:center; gap:5px; background:#f5f7fa; padding:6px 9px; border-radius:6px; cursor:pointer; font-size:12px}
.action-picks .picked {background:#fff1e7; color:#a34009}
.action-picks input {accent-color:var(--crm-brand)}
.logs-card .target-col {white-space:normal; overflow-wrap:anywhere; max-width:190px; height:auto}
</style>
