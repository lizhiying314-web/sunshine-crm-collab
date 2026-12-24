<script setup lang="ts">
import { computed, ref } from 'vue'
import {
  BadgeCheck,
  Bot,
  Crown,
  FileClock,
  Info,
  RotateCcw,
  ShieldCheck,
  SlidersHorizontal,
  TableProperties,
  Users,
} from 'lucide-vue-next'
import { CrmPageHeader, CrmStatCard } from '../../shared/ui'
import { useCrmStore } from '../../shared/crmSharedStore'
import { moduleMeta } from './module.meta'
import { useAdminState } from './useAdminState'

import OrgAccountsTab from './components/OrgAccountsTab.vue'
import PermissionsTab from './components/PermissionsTab.vue'
import AiServiceTab from './components/AiServiceTab.vue'
import FieldSettingsTab from './components/FieldSettingsTab.vue'
import CustomerRulesTab from './components/CustomerRulesTab.vue'
import AuditSyncTab from './components/AuditSyncTab.vue'
import OperationLogsTab from './components/OperationLogsTab.vue'

const store = useCrmStore()
const { adminState, isCurrentUserAdmin, resetAdminConfigToDefault } = useAdminState()

type AdminTabKey =
  | 'org'
  | 'permissions'
  | 'ai'
  | 'fields'
  | 'rules'
  | 'audit_sync'
  | 'logs'

const activeTab = ref<AdminTabKey>('org')
const showMeetingNotes = ref(false)

const navTabs = computed(() => [
  {
    key: 'org' as AdminTabKey,
    label: '组织与账号',
    icon: Users,
    badge: `${adminState.accounts.filter((a) => a.status === 'active').length}`,
  },
  {
    key: 'permissions' as AdminTabKey,
    label: '权限管理',
    icon: ShieldCheck,
    badge: '7模块',
  },
  {
    key: 'ai' as AdminTabKey,
    label: 'AI 服务配置',
    icon: Bot,
    badge: `${adminState.llmModels.filter((m) => m.enabled).length}模型`,
  },
  {
    key: 'fields' as AdminTabKey,
    label: '字段设置',
    icon: TableProperties,
    badge: `${adminState.fields.length}`,
  },
  {
    key: 'rules' as AdminTabKey,
    label: '客户规则与黑名单',
    icon: SlidersHorizontal,
    badge: `${store.state.companies.filter((c) => c.isBlacklisted).length}禁联`,
  },
  {
    key: 'audit_sync' as AdminTabKey,
    label: '审核入口与数据同步',
    icon: BadgeCheck,
    badge: `${store.state.companies.filter((c) => c.syncStatus === 'anomaly').length}异常`,
  },
  {
    key: 'logs' as AdminTabKey,
    label: '平台操作日志',
    icon: FileClock,
    badge: `${adminState.auditLogs.length + store.busActivityLog.value.length}`,
  },
])

const kpiMetrics = computed(() => {
  const activeAcc = adminState.accounts.filter((a) => a.status === 'active').length
  const totalAcc = adminState.accounts.length
  const enabledLlms = adminState.llmModels.filter((m) => m.enabled)
  const customFieldsCount = adminState.fields.filter((f) => !f.isPreset).length
  const blacklistedCount = store.state.companies.filter((c) => c.isBlacklisted).length
  const anomalyCount = store.state.companies.filter((c) => c.syncStatus === 'anomaly').length
  const pendingAuditCount = store.state.companies.filter(
    (c) =>
      !c.isBlacklisted &&
      (c.verificationStatus === 'rejected_notified' ||
        c.verificationStatus === 'resubmitted_pending' ||
        c.storeStatus === 'pending_audit')
  ).length

  return {
    activeAcc,
    totalAcc,
    enabledLlmCount: enabledLlms.length,
    enabledLlmNames: enabledLlms.map((m) => m.provider.toUpperCase()).join(' / '),
    totalFieldsCount: adminState.fields.length,
    customFieldsCount,
    blacklistedCount,
    anomalyCount,
    pendingAuditCount,
    totalLogCount: adminState.auditLogs.length + store.busActivityLog.value.length,
  }
})
</script>

<template>
  <div class="admin-module-page">
    <!-- 标准共享头部组件 CrmPageHeader -->
    <CrmPageHeader
      code="07"
      title="平台管理"
      subtitle="管理组织部门与离职一键交接、按账号定制 01~07 模块细粒度权限、配置 DeepSeek/ChatGPT/Gemini 多模型与脱敏边界、维护线索/客户字段字典、超期移除规则及黑名单独立风控与全局审计日志。"
    >
      <template #badges>
        <span class="crm-badge crm-badge-brand">负责人：刘刚 · 总经理</span>
        <span
          class="crm-badge"
          :class="isCurrentUserAdmin() ? 'crm-badge-teal' : 'crm-badge-warning'"
        >
          <Crown v-if="isCurrentUserAdmin()" :size="12" />
          当前视角：{{ store.currentUser.value.name }}（{{
            isCurrentUserAdmin() ? '系统最高权限' : `${store.currentUser.value.roleLabel} · 部分高敏操作受限`
          }}）
        </span>
      </template>

      <template #actions>
        <button
          v-if="store.currentUser.value.id !== 'staff-liu'"
          class="crm-btn crm-btn-soft"
          @click="store.switchCurrentUser('staff-liu')"
        >
          <Crown :size="14" />
          切换刘刚（总经理）最高权限视角
        </button>
        <button
          class="crm-btn crm-btn-outline"
          @click="showMeetingNotes = !showMeetingNotes"
        >
          <Info :size="14" />
          {{ showMeetingNotes ? '收起会议手写拍板' : '会议手写拍板核对' }}
        </button>
        <button
          class="crm-btn crm-btn-outline"
          title="恢复 07 平台管理默认配置数据"
          @click="resetAdminConfigToDefault"
        >
          <RotateCcw :size="14" />
          重置配置基线
        </button>
      </template>
    </CrmPageHeader>

    <!-- 可展开：线下会议手写批注落地核对面板 -->
    <section v-if="showMeetingNotes" class="crm-card handwritten-banner">
      <div class="hb-title">📌 线下分工会议手写最新拍板落地清单（07 平台管理 · 刘刚）</div>
      <ul>
        <li v-for="(note, idx) in moduleMeta.handwrittenNotes" :key="idx">
          {{ note }}
        </li>
      </ul>
    </section>

    <!-- 标准共享指标卡组件 CrmStatCard（点击直达对应子页签） -->
    <section class="admin-kpi-grid">
      <CrmStatCard
        label="在编启用账号 / 组织组别"
        :value="`${kpiMetrics.activeAcc} / ${kpiMetrics.totalAcc}`"
        unit="人"
        :hint="`${adminState.departments.length} 个业务组 · 支持离职/调岗一键交接保留原承诺日期`"
        tone="default"
        clickable
        :active="activeTab === 'org' || activeTab === 'permissions'"
        @click="activeTab = 'org'"
      />

      <CrmStatCard
        label="已启用 AI 大模型网关"
        :value="kpiMetrics.enabledLlmCount"
        unit="个模型"
        :hint="`在线：${kpiMetrics.enabledLlmNames || '暂无'} · 外部传输脱敏红线已开启`"
        tone="brand"
        clickable
        :active="activeTab === 'ai'"
        @click="activeTab = 'ai'"
      />

      <CrmStatCard
        label="主档字段字典 / 黑名单风控"
        :value="`${kpiMetrics.totalFieldsCount} 项`"
        :unit="`含自定义 ${kpiMetrics.customFieldsCount} 项`"
        :hint="`整企黑名单独立管控 ${kpiMetrics.blacklistedCount} 家 · 线索回总库/客户回公海`"
        tone="danger"
        clickable
        :active="activeTab === 'fields' || activeTab === 'rules'"
        @click="activeTab = 'rules'"
      />

      <CrmStatCard
        label="现有平台审核联动 & 审计日志"
        :value="kpiMetrics.totalLogCount"
        unit="条审计记录"
        :hint="`待补件/待审企业 ${kpiMetrics.pendingAuditCount} 家 · 同步异常保护 ${kpiMetrics.anomalyCount} 家`"
        tone="teal"
        clickable
        :active="activeTab === 'audit_sync' || activeTab === 'logs'"
        @click="activeTab = 'logs'"
      />
    </section>

    <!-- 二级功能模块切换导航 -->
    <nav class="crm-card admin-subnav" aria-label="平台管理二级导航">
      <button
        v-for="tab in navTabs"
        :key="tab.key"
        type="button"
        class="subnav-tab"
        :class="{ active: activeTab === tab.key }"
        @click="activeTab = tab.key"
      >
        <component :is="tab.icon" :size="15" />
        <span>{{ tab.label }}</span>
        <em class="tab-count tabular-nums">{{ tab.badge }}</em>
      </button>
    </nav>

    <!-- 二级工作区主体 -->
    <main class="admin-tab-stage">
      <OrgAccountsTab v-if="activeTab === 'org'" />
      <PermissionsTab v-else-if="activeTab === 'permissions'" />
      <AiServiceTab v-else-if="activeTab === 'ai'" />
      <FieldSettingsTab v-else-if="activeTab === 'fields'" />
      <CustomerRulesTab v-else-if="activeTab === 'rules'" />
      <AuditSyncTab v-else-if="activeTab === 'audit_sync'" />
      <OperationLogsTab v-else-if="activeTab === 'logs'" />
    </main>
  </div>
</template>

<style scoped>
.admin-module-page {
  display: flex;
  flex-direction: column;
  gap: 16px;
  min-width: 0;
}

.handwritten-banner {
  padding: 14px 18px;
  background: #fffaf3;
  border-color: var(--crm-brand-border);
}

.hb-title {
  font-size: 13.5px;
  font-weight: 600;
  color: var(--crm-brand-active);
  margin-bottom: 8px;
}

.handwritten-banner ul {
  margin: 0;
  padding-left: 18px;
  display: flex;
  flex-direction: column;
  gap: 5px;
  font-size: 12.5px;
  color: var(--crm-text);
  line-height: 1.6;
}

.admin-kpi-grid {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 14px;
}

.admin-subnav {
  padding: 6px;
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
}

.subnav-tab {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  height: 38px;
  padding: 0 13px;
  border-radius: 9px;
  border: 1px solid transparent;
  background: transparent;
  font-size: 13px;
  font-weight: 500;
  color: var(--crm-text-secondary);
  transition: all 0.15s;
}

.subnav-tab:hover {
  background: var(--crm-bg-subtle);
  color: var(--crm-ink);
}

.subnav-tab.active {
  background: var(--crm-brand-soft);
  border-color: var(--crm-brand-border);
  color: var(--crm-brand-active);
  font-weight: 600;
}

.tab-count {
  font-style: normal;
  font-size: 11px;
  padding: 1px 6px;
  border-radius: 99px;
  background: var(--crm-bg-hover);
  color: var(--crm-text-secondary);
}

.subnav-tab.active .tab-count {
  background: var(--crm-brand);
  color: #fff;
}

.admin-tab-stage {
  min-width: 0;
}

@media (max-width: 1180px) {
  .admin-kpi-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}

@media (max-width: 680px) {
  .admin-kpi-grid {
    grid-template-columns: minmax(0, 1fr);
  }
}
</style>
