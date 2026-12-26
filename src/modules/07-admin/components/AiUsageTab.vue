<script setup lang="ts">
import { computed, ref } from 'vue'
import {
  Activity,
  AlertTriangle,
  BarChart3,
  Coins,
  Cpu,
  Download,
  ExternalLink,
  Layers,
  Search,
  Sparkles,
  Users,
} from 'lucide-vue-next'
import { CrmEmptyState, CrmStatCard } from '../../../shared/ui'
import { formatNowTimestamp, notifyToast, useCrmStore } from '../../../shared/crmSharedStore'
import type { AiUsageRecord, AiUsageStatus, LlmProviderType } from '../adminTypes'
import { useAdminState } from '../useAdminState'

const store = useCrmStore()
const { adminState, appendAuditLog } = useAdminState()

const rangeFilter = ref<'today' | '7d' | '30d' | 'all'>('all')
const providerFilter = ref<'all' | LlmProviderType>('all')
const scenarioFilter = ref<string>('all')
const actorFilter = ref<string>('all')
const statusFilter = ref<'all' | AiUsageStatus>('all')
const keyword = ref('')
const breakdownTab = ref<'model' | 'scenario' | 'member'>('model')

const USD_TO_CNY = 7.2

const latestLogDateStr = computed(() => {
  const first = adminState.aiUsageLogs[0]?.calledAt?.slice(0, 10)
  return first || formatNowTimestamp().slice(0, 10)
})

function daysDiffFromLatest(dateStr: string): number {
  const parse = (s: string) => {
    const [y, m, d] = s.slice(0, 10).split('-').map(Number)
    return Date.UTC(y || 2026, (m || 1) - 1, d || 1)
  }
  return Math.round((parse(latestLogDateStr.value) - parse(dateStr)) / 86400000)
}

const scenarioOptions = computed(() => {
  const map = new Map<string, string>()
  adminState.aiTemplates.forEach((t) => map.set(t.key, t.title))
  adminState.aiUsageLogs.forEach((l) => {
    if (!map.has(l.scenarioKey)) map.set(l.scenarioKey, l.scenarioTitle)
  })
  return Array.from(map.entries()).map(([key, title]) => ({ key, title }))
})

const actorOptions = computed(() => {
  const names = new Set<string>()
  adminState.accounts.forEach((a) => names.add(a.name))
  adminState.aiUsageLogs.forEach((l) => names.add(l.actorName))
  return Array.from(names)
})

const filteredLogs = computed<AiUsageRecord[]>(() => {
  const q = keyword.value.trim().toLowerCase()
  return adminState.aiUsageLogs.filter((log) => {
    if (rangeFilter.value === 'today' && log.calledAt.slice(0, 10) !== latestLogDateStr.value) return false
    if (rangeFilter.value === '7d' && daysDiffFromLatest(log.calledAt) > 6) return false
    if (rangeFilter.value === '30d' && daysDiffFromLatest(log.calledAt) > 29) return false
    if (providerFilter.value !== 'all' && log.provider !== providerFilter.value) return false
    if (scenarioFilter.value !== 'all' && log.scenarioKey !== scenarioFilter.value) return false
    if (actorFilter.value !== 'all' && log.actorName !== actorFilter.value) return false
    if (statusFilter.value !== 'all' && log.status !== statusFilter.value) return false
    if (!q) return true
    return (
      log.actorName.toLowerCase().includes(q) ||
      log.scenarioTitle.toLowerCase().includes(q) ||
      log.modelBrand.toLowerCase().includes(q) ||
      log.modelId.toLowerCase().includes(q) ||
      (log.companyName || '').toLowerCase().includes(q) ||
      (log.note || '').toLowerCase().includes(q)
    )
  })
})

function resetFilters() {
  rangeFilter.value = 'all'
  providerFilter.value = 'all'
  scenarioFilter.value = 'all'
  actorFilter.value = 'all'
  statusFilter.value = 'all'
  keyword.value = ''
}

const kpiStats = computed(() => {
  const list = filteredLogs.value
  const totalCalls = list.length
  const okCalls = list.filter((l) => l.status === 'success' || l.status === 'fallback_success').length
  const fallbackCalls = list.filter((l) => l.status === 'fallback_success').length
  const issueCalls = list.filter((l) => l.status === 'failed' || l.status === 'quota_blocked').length
  const promptTokens = list.reduce((s, l) => s + l.promptTokens, 0)
  const completionTokens = list.reduce((s, l) => s + l.completionTokens, 0)
  const totalTokens = list.reduce((s, l) => s + l.totalTokens, 0)
  const totalCostUsd = list.reduce((s, l) => s + l.estimatedCostUsd, 0)
  const avgLatencyMs = totalCalls
    ? Math.round(list.reduce((s, l) => s + l.latencyMs, 0) / totalCalls)
    : 0
  const successRate = totalCalls ? Math.round((okCalls / totalCalls) * 1000) / 10 : 100
  return {
    totalCalls,
    okCalls,
    fallbackCalls,
    issueCalls,
    promptTokens,
    completionTokens,
    totalTokens,
    totalCostUsd,
    totalCostCny: totalCostUsd * USD_TO_CNY,
    avgLatencyMs,
    successRate,
  }
})

// 维度 1：按大模型统计
const modelBreakdown = computed(() => {
  const map = new Map<
    string,
    {
      modelConfigId: string
      brand: string
      modelId: string
      provider: LlmProviderType
      calls: number
      okCalls: number
      promptTokens: number
      completionTokens: number
      totalTokens: number
      costUsd: number
      totalLatency: number
    }
  >()
  for (const log of filteredLogs.value) {
    const key = log.modelConfigId || log.modelId
    let row = map.get(key)
    if (!row) {
      row = {
        modelConfigId: key,
        brand: log.modelBrand,
        modelId: log.modelId,
        provider: log.provider,
        calls: 0,
        okCalls: 0,
        promptTokens: 0,
        completionTokens: 0,
        totalTokens: 0,
        costUsd: 0,
        totalLatency: 0,
      }
      map.set(key, row)
    }
    row.calls += 1
    if (log.status === 'success' || log.status === 'fallback_success') row.okCalls += 1
    row.promptTokens += log.promptTokens
    row.completionTokens += log.completionTokens
    row.totalTokens += log.totalTokens
    row.costUsd += log.estimatedCostUsd
    row.totalLatency += log.latencyMs
  }
  const totalTok = kpiStats.value.totalTokens || 1
  return Array.from(map.values())
    .map((r) => ({
      ...r,
      avgLatency: r.calls ? Math.round(r.totalLatency / r.calls) : 0,
      successRate: r.calls ? Math.round((r.okCalls / r.calls) * 1000) / 10 : 100,
      tokenShare: Math.round((r.totalTokens / totalTok) * 1000) / 10,
    }))
    .sort((a, b) => b.totalTokens - a.totalTokens)
})

// 维度 2：按 AI 业务场景统计
const scenarioBreakdown = computed(() => {
  const map = new Map<
    string,
    {
      scenarioKey: string
      title: string
      moduleLabel: string
      calls: number
      okCalls: number
      totalTokens: number
      costUsd: number
      modelHits: Record<string, number>
    }
  >()
  for (const log of filteredLogs.value) {
    let row = map.get(log.scenarioKey)
    if (!row) {
      row = {
        scenarioKey: log.scenarioKey,
        title: log.scenarioTitle,
        moduleLabel: log.moduleLabel,
        calls: 0,
        okCalls: 0,
        totalTokens: 0,
        costUsd: 0,
        modelHits: {},
      }
      map.set(log.scenarioKey, row)
    }
    row.calls += 1
    if (log.status === 'success' || log.status === 'fallback_success') row.okCalls += 1
    row.totalTokens += log.totalTokens
    row.costUsd += log.estimatedCostUsd
    const shortModel = log.modelBrand.split(' ')[0]
    row.modelHits[shortModel] = (row.modelHits[shortModel] || 0) + 1
  }
  const totalCalls = kpiStats.value.totalCalls || 1
  return Array.from(map.values())
    .map((r) => {
      const topModel = Object.entries(r.modelHits).sort((a, b) => b[1] - a[1])[0]?.[0] || '—'
      return {
        ...r,
        topModel,
        callShare: Math.round((r.calls / totalCalls) * 1000) / 10,
      }
    })
    .sort((a, b) => b.calls - a.calls)
})

// 维度 3：按员工成员与单日配额统计
const memberBreakdown = computed(() => {
  const map = new Map<
    string,
    {
      actorId: string
      actorName: string
      actorDept: string
      totalCalls: number
      todayCalls: number
      totalTokens: number
      costUsd: number
      dailyQuotaCap: number
    }
  >()

  const getDailyQuotaForActor = (actorId: string): number => {
    const acc = adminState.accounts.find((a) => a.id === actorId)
    const role = acc?.role || 'sales'
    const quotas = adminState.aiTemplates
      .filter((t) => t.enabled && t.allowedRoles.includes(role) && (t.dailyQuotaPerUser || 0) > 0)
      .map((t) => t.dailyQuotaPerUser || 0)
    if (!quotas.length) return 0
    return quotas.reduce((sum, q) => sum + q, 0)
  }

  for (const log of filteredLogs.value) {
    const key = log.actorId || log.actorName
    let row = map.get(key)
    if (!row) {
      row = {
        actorId: key,
        actorName: log.actorName,
        actorDept: log.actorDept,
        totalCalls: 0,
        todayCalls: 0,
        totalTokens: 0,
        costUsd: 0,
        dailyQuotaCap: getDailyQuotaForActor(key),
      }
      map.set(key, row)
    }
    row.totalCalls += 1
    if (log.calledAt.slice(0, 10) === latestLogDateStr.value) {
      row.todayCalls += 1
    }
    row.totalTokens += log.totalTokens
    row.costUsd += log.estimatedCostUsd
  }

  return Array.from(map.values())
    .map((r) => ({
      ...r,
      quotaPct: r.dailyQuotaCap > 0 ? Math.min(100, Math.round((r.todayCalls / r.dailyQuotaCap) * 100)) : 0,
    }))
    .sort((a, b) => b.totalCalls - a.totalCalls)
})

function formatTokens(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(2)}M`
  if (n >= 10_000) return `${(n / 1_000).toFixed(1)}k`
  return n.toLocaleString('en-US')
}

function formatUsd(n: number): string {
  return `$${n.toFixed(4)}`
}

function getStatusMeta(status: AiUsageStatus) {
  switch (status) {
    case 'success':
      return { label: '调用成功', cls: 'crm-badge-success' }
    case 'fallback_success':
      return { label: '降级成功', cls: 'crm-badge-warning' }
    case 'quota_blocked':
      return { label: '权限/配额拦截', cls: 'crm-badge-neutral' }
    case 'failed':
      return { label: '上游失败', cls: 'crm-badge-danger' }
  }
}

function exportUsageCsv() {
  const uid = store.currentUser.value.id
  const profile = adminState.permissions.find((p) => p.accountId === uid)
  const canExport =
    profile?.isSuperAdmin ||
    (profile?.canExportData &&
      profile.level3Perms.some((p) => p.code === '07-4-3' && p.canView && (p.canExport ?? p.canImportExport)))
  if (!canExport) {
    notifyToast('当前账号没有「AI用量与费用查询」导出权限', 'warning')
    return
  }
  if (!filteredLogs.value.length) {
    notifyToast('当前筛选条件下没有可导出的用量记录', 'warning')
    return
  }
  const headers = [
    '调用时间',
    '调用成员',
    '所属部门',
    '业务模块',
    'AI业务场景',
    '命中大模型',
    'Model ID',
    '关联客户',
    '输入Tokens',
    '输出Tokens',
    '总Tokens',
    '预估费用(USD)',
    '响应耗时(ms)',
    '状态',
    '备注',
  ]
  const esc = (v: string | number | undefined) => `"${String(v ?? '').replace(/"/g, '""')}"`
  const rows = filteredLogs.value.map((l) =>
    [
      l.calledAt,
      l.actorName,
      l.actorDept,
      l.moduleLabel,
      l.scenarioTitle,
      l.modelBrand,
      l.modelId,
      l.companyName || '—',
      l.promptTokens,
      l.completionTokens,
      l.totalTokens,
      l.estimatedCostUsd.toFixed(4),
      l.latencyMs,
      getStatusMeta(l.status).label,
      l.note || '',
    ]
      .map(esc)
      .join(',')
  )
  const csv = '\uFEFF' + [headers.map(esc).join(','), ...rows].join('\r\n')
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = `SUNSHINE_CRM_AI大模型用量账单_${new Date().toISOString().slice(0, 10)}.csv`
  a.click()
  URL.revokeObjectURL(url)
  appendAuditLog({
    actionCategory: '数据导入导出与指派',
    actionType: '导出数据',
    targetEntity: '系统规则',
    riskLevel: 'sensitive',
    targetLabel: 'AI 大模型用量账单',
    summary: `导出 AI 大模型调用与费用明细 CSV（共 ${filteredLogs.value.length} 条，累计 ${formatTokens(kpiStats.value.totalTokens)} Tokens）`,
  })
  notifyToast(`已导出 ${filteredLogs.value.length} 条 AI 大模型用量记录！`)
}
</script>

<template>
  <div class="ai-usage-wrap">
    <!-- 1. 顶部 4 项核心用量 KPI -->
    <div class="usage-kpi-grid">
      <CrmStatCard
        label="筛选期总调用次数"
        :value="`${kpiStats.totalCalls} 次`"
        :hint="`成功率 ${kpiStats.successRate}% · 容灾降级 ${kpiStats.fallbackCalls} 次`"
        tone="brand"
      />
      <CrmStatCard
        label="累计消耗 Tokens"
        :value="formatTokens(kpiStats.totalTokens)"
        :hint="`输入 ${formatTokens(kpiStats.promptTokens)} · 输出 ${formatTokens(kpiStats.completionTokens)}`"
        tone="teal"
      />
      <CrmStatCard
        label="预估模型费用 (USD)"
        :value="formatUsd(kpiStats.totalCostUsd)"
        :hint="`约合 ¥${kpiStats.totalCostCny.toFixed(2)}（按各模型公开单价估算）`"
        tone="info"
      />
      <CrmStatCard
        label="平均响应耗时 / 异常"
        :value="`${kpiStats.avgLatencyMs} ms`"
        :hint="kpiStats.issueCalls ? `异常/拦截 ${kpiStats.issueCalls} 次（需排查）` : '全部请求正常响应，无阻断异常'"
        :tone="kpiStats.issueCalls ? 'warning' : 'success'"
      />
    </div>

    <!-- 2. 多维筛选 + 导出 -->
    <section class="crm-card usage-card">
      <div class="usage-filter-row">
        <div class="usage-range-pills" role="group" aria-label="时间范围">
          <button type="button" :class="{ active: rangeFilter === 'today' }" @click="rangeFilter = 'today'">今日</button>
          <button type="button" :class="{ active: rangeFilter === '7d' }" @click="rangeFilter = '7d'">近 7 天</button>
          <button type="button" :class="{ active: rangeFilter === '30d' }" @click="rangeFilter = '30d'">近 30 天</button>
          <button type="button" :class="{ active: rangeFilter === 'all' }" @click="rangeFilter = 'all'">全部</button>
        </div>

        <select v-model="providerFilter" class="crm-select compact-ctl" aria-label="大模型筛选">
          <option value="all">全部大模型</option>
          <option value="deepseek">DeepSeek</option>
          <option value="openai">ChatGPT (OpenAI)</option>
          <option value="gemini">Google Gemini</option>
          <option value="custom">自定义模型</option>
        </select>

        <select v-model="scenarioFilter" class="crm-select compact-ctl" aria-label="AI 场景筛选">
          <option value="all">全部业务场景</option>
          <option v-for="sc in scenarioOptions" :key="sc.key" :value="sc.key">{{ sc.title }}</option>
        </select>

        <select v-model="actorFilter" class="crm-select compact-ctl" aria-label="成员筛选">
          <option value="all">全部成员</option>
          <option v-for="name in actorOptions" :key="name" :value="name">{{ name }}</option>
        </select>

        <select v-model="statusFilter" class="crm-select compact-ctl" aria-label="调用状态">
          <option value="all">全部状态</option>
          <option value="success">调用成功</option>
          <option value="fallback_success">降级成功</option>
          <option value="quota_blocked">权限/配额拦截</option>
          <option value="failed">上游失败</option>
        </select>

        <div class="usage-search-box">
          <Search :size="14" class="us-icon" />
          <input
            v-model="keyword"
            class="crm-input compact-ctl us-input"
            placeholder="搜索客户名 / 模型 / 备注..."
          />
        </div>

        <button type="button" class="crm-btn crm-btn-outline crm-btn-sm" @click="resetFilters">重置</button>
        <button type="button" class="crm-btn crm-btn-soft crm-btn-sm" @click="exportUsageCsv">
          <Download :size="13" />
          导出账单
        </button>
      </div>

      <!-- 3. 三维度聚合统计面板 -->
      <div class="breakdown-head">
        <div class="bd-tabs">
          <button type="button" :class="{ active: breakdownTab === 'model' }" @click="breakdownTab = 'model'">
            <Cpu :size="14" />
            按大模型汇总 ({{ modelBreakdown.length }})
          </button>
          <button type="button" :class="{ active: breakdownTab === 'scenario' }" @click="breakdownTab = 'scenario'">
            <Sparkles :size="14" />
            按 AI 场景汇总 ({{ scenarioBreakdown.length }})
          </button>
          <button type="button" :class="{ active: breakdownTab === 'member' }" @click="breakdownTab = 'member'">
            <Users :size="14" />
            按成员与配额汇总 ({{ memberBreakdown.length }})
          </button>
        </div>
        <span class="bd-note">
          <Coins :size="13" />
          演示单价口径：DeepSeek / Gemini / GPT-4o 按输入输出 Token 阶梯估算（接入后端后读取真实账单）
        </span>
      </div>

      <!-- 汇总视图 A：按大模型 -->
      <div v-if="breakdownTab === 'model'" class="crm-table-wrap">
        <table v-if="modelBreakdown.length" class="crm-table">
          <thead>
            <tr>
              <th>大模型网关 / Model ID</th>
              <th>调用次数</th>
              <th>Tokens 消耗（入 / 出 / 合计）</th>
              <th>Token 占比</th>
              <th>预估费用</th>
              <th>平均耗时 / 成功率</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="m in modelBreakdown" :key="m.modelConfigId">
              <td>
                <div class="model-cell-line">
                  <span class="prov-pill" :class="m.provider">{{ m.provider.toUpperCase() }}</span>
                  <div>
                    <strong>{{ m.brand }}</strong>
                    <div class="sub-mono">{{ m.modelId }}</div>
                  </div>
                </div>
              </td>
              <td class="tabular-nums"><strong>{{ m.calls }}</strong> 次</td>
              <td class="tabular-nums">
                <strong>{{ formatTokens(m.totalTokens) }}</strong>
                <div class="sub-muted">入 {{ formatTokens(m.promptTokens) }} / 出 {{ formatTokens(m.completionTokens) }}</div>
              </td>
              <td>
                <div class="bar-cell tabular-nums">
                  <div class="bar-track"><span class="bar-fill" :style="{ width: `${Math.max(4, m.tokenShare)}%` }"></span></div>
                  <span>{{ m.tokenShare }}%</span>
                </div>
              </td>
              <td class="tabular-nums">
                <strong class="cost-val">{{ formatUsd(m.costUsd) }}</strong>
                <div class="sub-muted">≈ ¥{{ (m.costUsd * USD_TO_CNY).toFixed(2) }}</div>
              </td>
              <td class="tabular-nums">
                <span>{{ m.avgLatency }} ms</span>
                <div class="sub-muted">成功率 {{ m.successRate }}%</div>
              </td>
            </tr>
          </tbody>
        </table>
        <CrmEmptyState v-else title="暂无匹配的模型用量统计" description="请放宽筛选条件后再查看。" />
      </div>

      <!-- 汇总视图 B：按 AI 业务场景 -->
      <div v-else-if="breakdownTab === 'scenario'" class="crm-table-wrap">
        <table v-if="scenarioBreakdown.length" class="crm-table">
          <thead>
            <tr>
              <th>AI 业务场景</th>
              <th>所属模块</th>
              <th>主要命中模型</th>
              <th>调用次数 / 占比</th>
              <th>累计 Tokens</th>
              <th>预估费用</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="sc in scenarioBreakdown" :key="sc.scenarioKey">
              <td><strong>{{ sc.title }}</strong></td>
              <td><span class="crm-badge crm-badge-neutral">{{ sc.moduleLabel }}</span></td>
              <td><span class="crm-badge crm-badge-brand">{{ sc.topModel }}</span></td>
              <td>
                <div class="bar-cell tabular-nums">
                  <strong>{{ sc.calls }} 次</strong>
                  <div class="bar-track"><span class="bar-fill teal" :style="{ width: `${Math.max(4, sc.callShare)}%` }"></span></div>
                  <span>{{ sc.callShare }}%</span>
                </div>
              </td>
              <td class="tabular-nums">{{ formatTokens(sc.totalTokens) }}</td>
              <td class="tabular-nums"><strong class="cost-val">{{ formatUsd(sc.costUsd) }}</strong></td>
            </tr>
          </tbody>
        </table>
        <CrmEmptyState v-else title="暂无匹配的场景统计" description="请放宽筛选条件后再查看。" />
      </div>

      <!-- 汇总视图 C：按成员与日配额 -->
      <div v-else class="crm-table-wrap">
        <table v-if="memberBreakdown.length" class="crm-table">
          <thead>
            <tr>
              <th>员工成员 / 部门</th>
              <th>筛选期调用次数</th>
              <th>最新一日用量 vs 综合日配额</th>
              <th>累计 Tokens</th>
              <th>预估费用</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="u in memberBreakdown" :key="u.actorId">
              <td>
                <strong>{{ u.actorName }}</strong>
                <div class="sub-muted">{{ u.actorDept }}</div>
              </td>
              <td class="tabular-nums"><strong>{{ u.totalCalls }}</strong> 次</td>
              <td>
                <div v-if="u.dailyQuotaCap > 0" class="bar-cell tabular-nums">
                  <span>{{ u.todayCalls }} / {{ u.dailyQuotaCap }} 次</span>
                  <div class="bar-track">
                    <span
                      class="bar-fill"
                      :class="{ warn: u.quotaPct >= 80 }"
                      :style="{ width: `${Math.max(3, u.quotaPct)}%` }"
                    ></span>
                  </div>
                  <span>{{ u.quotaPct }}%</span>
                </div>
                <span v-else class="sub-muted">不限次（最新一日 {{ u.todayCalls }} 次）</span>
              </td>
              <td class="tabular-nums">{{ formatTokens(u.totalTokens) }}</td>
              <td class="tabular-nums"><strong class="cost-val">{{ formatUsd(u.costUsd) }}</strong></td>
            </tr>
          </tbody>
        </table>
        <CrmEmptyState v-else title="暂无匹配的成员统计" description="请放宽筛选条件后再查看。" />
      </div>
    </section>

    <!-- 4. 调用明细流水表 -->
    <section class="crm-card usage-card">
      <div class="detail-head">
        <h3>
          <BarChart3 :size="16" />
          大模型调用流水明细（共 {{ filteredLogs.length }} 条）
        </h3>
        <span class="detail-tip">
          <Layers :size="13" />
          在「AI服务场景设置」中执行连通测试也会实时记入本流水；点击关联客户可直达 360 档案
        </span>
      </div>

      <div v-if="filteredLogs.length" class="crm-table-wrap">
        <table class="crm-table">
          <thead>
            <tr>
              <th>调用时间</th>
              <th>调用成员</th>
              <th>AI 业务场景</th>
              <th>命中大模型</th>
              <th>关联客户</th>
              <th>Tokens (入/出)</th>
              <th>预估费用 / 耗时</th>
              <th>状态与说明</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="log in filteredLogs" :key="log.id">
              <td class="tabular-nums nowrap">{{ log.calledAt }}</td>
              <td>
                <strong>{{ log.actorName }}</strong>
                <div class="sub-muted">{{ log.actorDept }}</div>
              </td>
              <td>
                <strong>{{ log.scenarioTitle }}</strong>
                <div class="sub-muted">{{ log.moduleLabel }}</div>
              </td>
              <td>
                <span class="prov-pill small" :class="log.provider">{{ log.provider.toUpperCase() }}</span>
                <span class="model-name-inline">{{ log.modelBrand.split(' ')[0] }}</span>
                <div class="sub-mono">{{ log.modelId }}</div>
              </td>
              <td>
                <button
                  v-if="log.companyId && log.companyName"
                  type="button"
                  class="comp-link-btn"
                  @click="store.openCompanyDrawer(log.companyId)"
                >
                  {{ log.companyName }}
                  <ExternalLink :size="11" />
                </button>
                <span v-else class="sub-muted">—</span>
              </td>
              <td class="tabular-nums">
                <strong>{{ formatTokens(log.totalTokens) }}</strong>
                <div class="sub-muted">{{ formatTokens(log.promptTokens) }} / {{ formatTokens(log.completionTokens) }}</div>
              </td>
              <td class="tabular-nums">
                <strong class="cost-val">{{ formatUsd(log.estimatedCostUsd) }}</strong>
                <div class="sub-muted">{{ log.latencyMs }} ms</div>
              </td>
              <td>
                <span class="crm-badge" :class="getStatusMeta(log.status).cls">
                  <AlertTriangle v-if="log.status === 'failed'" :size="11" />
                  <Activity v-else-if="log.status === 'fallback_success'" :size="11" />
                  {{ getStatusMeta(log.status).label }}
                </span>
                <div v-if="log.note" class="log-note">{{ log.note }}</div>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
      <CrmEmptyState
        v-else
        title="暂无符合条件的 AI 调用流水"
        description="可切换筛选条件，或在「AI服务场景设置」中点击连通测试生成实时调用记录。"
      />
    </section>
  </div>
</template>

<style scoped>
.ai-usage-wrap {
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.usage-kpi-grid {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 12px;
}

.usage-card {
  padding: 18px 20px;
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.usage-filter-row {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}

.usage-range-pills {
  display: inline-flex;
  border: 1px solid #e2dcd2;
  border-radius: 8px;
  overflow: hidden;
  background: #faf9f6;
}

.usage-range-pills button {
  border: 0;
  background: transparent;
  padding: 6px 11px;
  font-size: 12.5px;
  color: var(--crm-text-secondary);
  cursor: pointer;
}

.usage-range-pills button.active {
  background: var(--crm-brand);
  color: #ffffff;
  font-weight: 600;
}

.compact-ctl {
  height: 32px;
  font-size: 12.5px;
  padding-block: 0;
}

.usage-search-box {
  position: relative;
  flex: 1 1 170px;
  min-width: 150px;
}

.us-icon {
  position: absolute;
  left: 10px;
  top: 50%;
  transform: translateY(-50%);
  color: var(--crm-text-subtle);
}

.us-input {
  width: 100%;
  padding-left: 30px;
}

.breakdown-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  flex-wrap: wrap;
  padding-top: 8px;
  border-top: 1px solid var(--crm-divider);
}

.bd-tabs {
  display: flex;
  gap: 6px;
  flex-wrap: wrap;
}

.bd-tabs button {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 6px 12px;
  border-radius: 8px;
  border: 1px solid #e5dfd5;
  background: #faf9f6;
  color: var(--crm-text-secondary);
  font-size: 12.5px;
  font-weight: 500;
  cursor: pointer;
}

.bd-tabs button.active {
  background: var(--crm-brand-soft);
  border-color: var(--crm-brand);
  color: var(--crm-brand-active);
  font-weight: 600;
}

.bd-note {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  font-size: 11.5px;
  color: var(--crm-text-muted);
}

.model-cell-line {
  display: flex;
  align-items: center;
  gap: 8px;
}

.prov-pill {
  display: inline-flex;
  align-items: center;
  padding: 3px 7px;
  border-radius: 5px;
  font-size: 10.5px;
  font-weight: 700;
  font-family: var(--crm-font-mono);
  background: var(--crm-bg-hover);
  color: var(--crm-ink);
}

.prov-pill.small {
  padding: 1px 5px;
  font-size: 10px;
  margin-right: 5px;
}

.prov-pill.deepseek {
  background: #eef4ff;
  color: #2656c9;
}

.prov-pill.openai {
  background: #edf7f4;
  color: #0f766e;
}

.prov-pill.gemini {
  background: #fff5ec;
  color: #b94a0c;
}

.model-name-inline {
  font-size: 13px;
  font-weight: 600;
  color: var(--crm-ink);
}

.sub-mono {
  font-family: var(--crm-font-mono);
  font-size: 11px;
  color: var(--crm-text-muted);
  margin-top: 2px;
}

.sub-muted {
  font-size: 11.5px;
  color: var(--crm-text-muted);
  margin-top: 2px;
}

.bar-cell {
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 140px;
}

.bar-track {
  flex: 1;
  height: 7px;
  border-radius: 999px;
  background: #f0ece5;
  overflow: hidden;
}

.bar-fill {
  display: block;
  height: 100%;
  border-radius: 999px;
  background: var(--crm-brand);
}

.bar-fill.teal {
  background: var(--crm-teal);
}

.bar-fill.warn {
  background: #d97706;
}

.cost-val {
  color: var(--crm-ink);
  font-weight: 600;
}

.detail-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  flex-wrap: wrap;
}

.detail-head h3 {
  display: flex;
  align-items: center;
  gap: 7px;
  font-size: 15px;
  color: var(--crm-ink);
}

.detail-tip {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  font-size: 12px;
  color: var(--crm-text-muted);
}

.nowrap {
  white-space: nowrap;
}

.comp-link-btn {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  border: 0;
  background: none;
  padding: 0;
  color: var(--crm-brand-active);
  font-size: 12.5px;
  font-weight: 600;
  cursor: pointer;
  text-align: left;
}

.comp-link-btn:hover {
  text-decoration: underline;
}

.log-note {
  margin-top: 4px;
  font-size: 11.5px;
  color: var(--crm-text-muted);
  max-width: 240px;
  line-height: 1.45;
}

@media (max-width: 1120px) {
  .usage-kpi-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}

@media (max-width: 680px) {
  .usage-kpi-grid {
    grid-template-columns: minmax(0, 1fr);
  }
}
</style>
