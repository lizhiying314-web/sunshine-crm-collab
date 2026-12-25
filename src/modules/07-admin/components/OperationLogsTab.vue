<script setup lang="ts">
import { computed, ref } from 'vue'
import {
  Download,
  Eye,
  FileClock,
  Radio,
  X,
} from 'lucide-vue-next'
import { CrmEmptyState } from '../../../shared/ui'
import { formatNowTimestamp, notifyToast, useCrmStore } from '../../../shared/crmSharedStore'
import type { AdminAuditLogItem } from '../adminTypes'
import { useAdminState } from '../useAdminState'
import { classifyAction } from '../operationHistory'
import { useModalEsc } from '../useModalEsc'

const store = useCrmStore()
const { adminState, appendAuditLog, isCurrentUserAdmin } = useAdminState()

function getDefaultLastMonthRange() {
  const now = new Date()
  const seed = new Date(2026, 11, 25)
  const end = now.getTime() > seed.getTime() ? now : seed
  const start = new Date(end.getFullYear(), end.getMonth() - 1, end.getDate())
  const fmt = (d: Date) =>
    `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
  return { start: fmt(start), end: fmt(end) }
}

const selectedLogDetail = ref<AdminAuditLogItem | null>(null)
const emptyFilters = () => {
  const defRange = getDefaultLastMonthRange()
  return {
    keyword: '',
    actor: '',
    department: '',
    module: '',
    start: defRange.start,
    end: defRange.end,
    actions: [] as string[],
  }
}
const filters = ref(emptyFilters())

const unifiedLogs = computed(() =>
  adminState.auditLogs
    .map((log) => {
      const employee = adminState.accounts.find((a) =>
        log.actorId ? a.id === log.actorId : a.name === log.actorName
      )
      return {
        ...log,
        actorDept: log.actorDept || employee?.department || '未登记',
        actorKey: log.actorId || employee?.id || log.actorName,
        staffCode: employee?.staffCode || '',
        actionType: log.actionType || classifyAction(log.summary, log.actionCategory),
        resultStatus: log.resultStatus || '成功',
      }
    })
    .sort((a, b) => b.occurredAt.localeCompare(a.occurredAt))
)

const actorOptions = computed(() => {
  const options = new Map(unifiedLogs.value.map((log) => [log.actorKey, log.actorName]))
  for (const acc of adminState.accounts) options.set(acc.id, acc.name + ' · ' + acc.staffCode)
  return options
})

function options(key: 'actorDept' | 'moduleCode' | 'actionType') {
  return [...new Set(unifiedLogs.value.map((row) => row[key]))].sort()
}

const filteredLogs = computed(() => {
  const f = filters.value
  const query = f.keyword.trim().toLowerCase()
  return unifiedLogs.value.filter((l) => {
    const date = l.occurredAt.slice(0, 10)
    return (
      (!f.start || date >= f.start) &&
      (!f.end || date <= f.end) &&
      (!f.actor || l.actorKey === f.actor) &&
      (!f.department || l.actorDept === f.department) &&
      (!f.module || l.moduleCode === f.module) &&
      (!f.actions.length || f.actions.includes(l.actionType)) &&
      (!query ||
        [
          l.id,
          l.actorName,
          l.staffCode,
          l.actorDept,
          l.moduleCode,
          l.summary,
          l.ipAddress,
          l.deviceLabel,
          l.actionType,
        ]
          .join(' ')
          .toLowerCase()
          .includes(query))
    )
  })
})

function escapeCsvCell(raw: string): string {
  const singleLine = String(raw ?? '').replace(/\r?\n/g, ' ')
  const formulaSafe = /^\s*[=+\-@\t\r]/.test(singleLine) ? `'${singleLine}` : singleLine
  return `"${formulaSafe.replace(/"/g, '""')}"`
}

function canCurrentUserExportLogs(): boolean {
  if (isCurrentUserAdmin()) return true
  const cur = store.currentUser.value
  const prof = adminState.permissions.find((p) => p.accountId === cur.id)
  return Boolean(
    prof?.level3Perms.some((m) => m.code === '07-7-1' && m.canView && (m.canExport ?? m.canImportExport))
  )
}

function exportAuditCsv() {
  if (!canCurrentUserExportLogs()) {
    notifyToast(`当前账号（${store.currentUser.value.name}）未被授予系统日志导出权限！`, 'warning')
    return
  }
  const headers = ['操作时间', '终端IP', '操作账号', '部门', '岗位角色', '所属模块', '操作类型', '详细操作内容', '设备']
  const rows = filteredLogs.value.map((l) => [
    l.occurredAt,
    l.ipAddress,
    l.staffCode ? `${l.actorName} (${l.staffCode})` : l.actorName,
    l.actorDept,
    l.actorRole,
    l.moduleCode,
    l.actionType,
    l.summary,
    l.deviceLabel || '—',
  ])

  const csvContent =
    '\uFEFF' +
    [headers.map(escapeCsvCell).join(','), ...rows.map((r) => r.map(escapeCsvCell).join(','))].join('\n')

  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = `SUNSHINE_CRM_系统日志_${formatNowTimestamp().slice(0, 10)}.csv`
  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)
  setTimeout(() => URL.revokeObjectURL(url), 1500)

  appendAuditLog({
    moduleCode: '07 平台管理',
    actionCategory: '数据导入导出与指派',
    actionType: '导出数据',
    targetLabel: `系统日志报表 (${rows.length} 条)`,
    summary: `导出系统日志 CSV 报表，共 ${rows.length} 条记录`,
  })
  notifyToast(`已导出 ${rows.length} 条系统日志！`)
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
            系统日志
          </h3>
          <p>
            完整记录所有账号在系统内的全部操作：什么时间、使用哪个 IP、哪个账号在哪个模块进行了什么操作。
          </p>
        </div>

        <button class="crm-btn crm-btn-outline" @click="exportAuditCsv">
          <Download :size="15" />
          导出 CSV
        </button>
      </div>

      <div class="log-filters">
        <input class="crm-input" v-model="filters.keyword" placeholder="搜索账号姓名、工号、IP、模块或操作内容" />
        <select v-model="filters.actor" class="crm-select" aria-label="操作账号">
          <option value="">全部账号</option>
          <option v-for="[id, name] in actorOptions" :value="id" :key="id">{{ name }}</option>
        </select>
        <select class="crm-select" v-model="filters.department" aria-label="部门">
          <option value="">全部部门</option>
          <option v-for="v in options('actorDept')" :key="v">{{ v }}</option>
        </select>
        <select class="crm-select" v-model="filters.module" aria-label="所属模块">
          <option value="">全部模块</option>
          <option v-for="v in options('moduleCode')" :key="v">{{ v }}</option>
        </select>
      </div>

      <div class="log-dates">
        操作时间
        <input type="date" aria-label="开始日期" class="crm-input" v-model="filters.start" :max="filters.end" />
        至
        <input type="date" aria-label="结束日期" class="crm-input" v-model="filters.end" :min="filters.start" />
        <span v-if="filters.end && filters.start > filters.end" role="alert" style="color: var(--crm-danger)">结束日期不能早于开始日期</span>
        <button class="crm-btn crm-btn-outline crm-btn-sm" @click="filters = emptyFilters()">重置筛选</button>
        <strong class="tabular-nums">共 {{ filteredLogs.length }} 条记录</strong>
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
              <th>操作时间 / IP</th>
              <th>操作账号</th>
              <th>所属模块</th>
              <th>操作内容</th>
              <th>详情</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="log in filteredLogs" :key="log.id">
              <td class="tabular-nums">
                <div class="time-main">{{ log.occurredAt }}</div>
                <div class="ip-sub">IP: {{ log.ipAddress }}</div>
              </td>

              <td>
                <div class="actor-line">
                  <strong>{{ log.actorName }}</strong>
                  <span v-if="log.staffCode" class="code-mini tabular-nums">{{ log.staffCode }}</span>
                </div>
                <div class="ip-sub">{{ log.actorDept }} · {{ log.actorRole }}</div>
              </td>

              <td>
                <div class="mod-line">
                  <Radio v-if="log.id.startsWith('bus-')" :size="12" style="color: var(--crm-teal)" />
                  <span>{{ log.moduleCode }}</span>
                </div>
                <div class="ip-sub">{{ log.actionType }}</div>
              </td>

              <td class="summary-col">
                {{ log.summary }}
              </td>

              <td>
                <button class="crm-btn crm-btn-outline crm-btn-sm" @click="selectedLogDetail = log">
                  <Eye :size="13" />
                  详情
                </button>
              </td>
            </tr>
          </tbody>
        </table>
      </div>

      <CrmEmptyState
        v-else
        title="暂无符合筛选条件的系统日志"
        description="您可以清除筛选条件，或在系统内执行任意操作查看实时记录。"
      />
    </section>

    <!-- 系统日志详情弹窗 -->
    <div v-if="selectedLogDetail" class="modal-backdrop" @click.self="selectedLogDetail = null">
      <div class="crm-card modal-card" role="dialog" aria-modal="true" aria-label="系统日志详情">
        <button class="crm-btn crm-btn-outline crm-btn-sm close-modal" aria-label="关闭弹窗" @click="selectedLogDetail = null">
          <X :size="14" />
        </button>
        <div class="modal-head">
          <h3>系统操作日志详情</h3>
          <p class="tabular-nums">时间：{{ selectedLogDetail.occurredAt }} · 流水号：<code>{{ selectedLogDetail.id }}</code></p>
        </div>

        <div class="modal-body detail-grid">
          <div><span>操作账号：</span><strong>{{ selectedLogDetail.actorName }}（{{ selectedLogDetail.actorRole }}）</strong></div>
          <div><span>终端 IP：</span><code>{{ selectedLogDetail.ipAddress }}</code></div>
          <div><span>所属模块：</span><strong>{{ selectedLogDetail.moduleCode }}</strong></div>
          <div><span>操作终端：</span>{{ selectedLogDetail.deviceLabel || 'Web 浏览器' }}</div>
          <div class="full-span">
            <span>详细操作内容：</span>
            <p class="detail-p">{{ selectedLogDetail.summary }}</p>
          </div>

          <div v-if="selectedLogDetail.beforeSnapshot || selectedLogDetail.afterSnapshot" class="diff-box full-span">
            <div v-if="selectedLogDetail.beforeSnapshot" class="diff-row before">
              <span>变更前：</span>
              <code>{{ selectedLogDetail.beforeSnapshot }}</code>
            </div>
            <div v-if="selectedLogDetail.afterSnapshot" class="diff-row after">
              <span>变更后：</span>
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
.logs-tab-wrap { display: flex; flex-direction: column; gap: 16px; }
.logs-card { padding: 20px 22px; }
.sec-head { display: flex; align-items: flex-start; justify-content: space-between; gap: 16px; flex-wrap: wrap; margin-bottom: 16px; }
.sec-head h3 { display: flex; align-items: center; gap: 8px; font-size: 16px; color: #1C1917; }
.sec-head p { margin-top: 5px; font-size: 12.5px; color: #78716C; line-height: 1.6; }

.log-filters { display: grid; grid-template-columns: 1.8fr 1.1fr 1fr 1fr; gap: 10px; }
.log-filters > * { min-width: 0; width: 100%; }
.log-dates, .action-picks { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; font-size: 13px; margin: 12px 0; color: #57534E; }
.action-picks label {
  display: inline-flex; align-items: center; gap: 5px; padding: 4px 9px; border-radius: 99px;
  background: #FAF9F6; border: 1px solid #EAE6DF; font-size: 12px; cursor: pointer;
}
.action-picks label.picked { background: #FFF5EC; border-color: var(--crm-brand); color: #C25311; font-weight: 500; }

.time-main { font-weight: 500; color: #1C1917; white-space: nowrap; }
.ip-sub { margin-top: 3px; font-size: 11.5px; color: #78716C; }
.actor-line { display: flex; align-items: center; gap: 6px; }
.code-mini { font-size: 10.5px; padding: 1px 5px; border-radius: 4px; background: #F5F2EC; color: #57534E; }
.mod-line { display: flex; align-items: center; gap: 5px; font-weight: 500; color: #1C1917; }
.summary-col { max-width: 440px; font-size: 12.5px; line-height: 1.55; color: #292524; }

.modal-backdrop { position: fixed; inset: 0; z-index: 95; background: var(--crm-overlay); display: flex; align-items: center; justify-content: center; padding: 20px; }
.modal-card { position: relative; width: min(600px, 100%); padding: 22px 26px; box-shadow: var(--crm-shadow-md); }
.close-modal { position: absolute; right: 20px; top: 20px; }
.modal-head h3 { font-size: 17px; color: #1C1917; }
.modal-head p { margin-top: 4px; font-size: 12px; color: #78716C; }
.detail-grid { margin: 18px 0; display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px; font-size: 13px; }
.detail-grid span { color: #78716C; }
.full-span { grid-column: 1 / -1; }
.detail-p { margin-top: 5px; padding: 10px 12px; border-radius: 8px; background: #FAF9F6; border: 1px solid #EAE6DF; line-height: 1.6; }
.diff-box { display: flex; flex-direction: column; gap: 8px; }
.diff-row { padding: 10px 12px; border-radius: 8px; font-size: 12px; display: flex; flex-direction: column; gap: 4px; }
.diff-row.before { background: var(--crm-danger-soft); border: 1px solid #f4c2bf; }
.diff-row.after { background: var(--crm-teal-soft); border: 1px solid var(--crm-teal-border); }
.diff-row code { font-family: var(--crm-font-mono); word-break: break-word; }
.modal-foot { display: flex; justify-content: flex-end; }

@media (max-width: 820px) {
  .log-filters { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .detail-grid { grid-template-columns: minmax(0, 1fr); }
}
</style>
