<script setup lang="ts">
import { computed, defineAsyncComponent, onMounted, onUnmounted, reactive, ref, watch } from 'vue'
import {
  Bot,
  ChevronDown,
  ChevronsLeft,
  ChevronsRight,
  Crown,
  Info,
  Link2,
  RotateCcw,
  Search,
  ShieldCheck,
  SlidersHorizontal,
  X,
} from 'lucide-vue-next'
import { CrmPageHeader, CrmEmptyState } from '../../shared/ui'
import { useCrmStore } from '../../shared/crmSharedStore'
import { moduleMeta } from './module.meta'
import { useAdminState } from './useAdminState'

import OrgAccountsTab from './components/OrgAccountsTab.vue'
import PermissionsTab from './components/PermissionsTab.vue'
import FieldSettingsTab from './components/FieldSettingsTab.vue'
import AuditSyncTab from './components/AuditSyncTab.vue'
import OperationLogsTab from './components/OperationLogsTab.vue'

const AiServiceTab = defineAsyncComponent(() => import('./components/AiServiceTab.vue'))
const CustomerRulesTab = defineAsyncComponent(() => import('./components/CustomerRulesTab.vue'))

const store = useCrmStore()
const { adminState, isCurrentUserAdmin, resetAdminConfigToDefault } = useAdminState()

export type SecondaryMenuKey =
  | 'dept_manage'
  | 'account_manage'
  | 'perm_manage'
  | 'ai_models'
  | 'ai_prompts'
  | 'fields_company'
  | 'fields_lead'
  | 'recycle_rules'
  | 'blacklist_manage'
  | 'platform_audit'
  | 'platform_sync'
  | 'operation_logs'

interface SecondaryMenuItem {
  key: SecondaryMenuKey
  label: string
  desc: string
  keywords: string
  badge?: string
}

interface MenuCategoryGroup {
  id: string
  title: string
  icon: typeof ShieldCheck
  items: SecondaryMenuItem[]
}

const activeMenuKey = ref<SecondaryMenuKey>('account_manage')
const menuSearch = ref('')
const secondColCollapsed = ref(false)
const showMeetingNotes = ref(false)
const configVersion = ref(0)
watch(() => adminState.accounts, () => { configVersion.value++ })

// 记录各分类分组的展开/收缩状态（默认展开，点击可随时收缩/展开）
const expandedGroups = reactive<Record<string, boolean>>({
  'grp-org': true,
  'grp-ai': true,
  'grp-rules': true,
  'grp-sync': true,
})

function toggleGroup(groupId: string) {
  expandedGroups[groupId] = !expandedGroups[groupId]
}

// 进入 07 平台管理时，自动将最左侧全局一级类目导航切换为「紧凑图标 + 一级类目名称」窄栏模式（形成标准三栏结构）
// 若用户在页内手动点击了顶栏折叠按钮，则尊重用户手动意向不再在离开时反向覆盖
let autoCollapsedPrimarySidebar = false
let programmingFoldClick = false
let detachFoldListener: (() => void) | null = null

onMounted(() => {
  const shellRoot = document.querySelector('.shell-root')
  if (shellRoot) {
    shellRoot.classList.add('admin-compact-rail')
  }
  const foldBtn = document.querySelector('.shell-topbar .fold') as HTMLButtonElement | null
  if (foldBtn) {
    const onManualFold = () => {
      if (!programmingFoldClick) {
        autoCollapsedPrimarySidebar = false
      }
    }
    foldBtn.addEventListener('click', onManualFold)
    detachFoldListener = () => foldBtn.removeEventListener('click', onManualFold)
  }

  if (shellRoot && foldBtn && !shellRoot.classList.contains('collapsed')) {
    programmingFoldClick = true
    foldBtn.click()
    programmingFoldClick = false
    autoCollapsedPrimarySidebar = true
  }
})

onUnmounted(() => {
  if (detachFoldListener) {
    detachFoldListener()
    detachFoldListener = null
  }
  const shellRoot = document.querySelector('.shell-root')
  if (shellRoot) {
    shellRoot.classList.remove('admin-compact-rail')
  }
  if (autoCollapsedPrimarySidebar) {
    const foldBtn = document.querySelector('.shell-topbar .fold') as HTMLButtonElement | null
    if (shellRoot && foldBtn && shellRoot.classList.contains('collapsed')) {
      programmingFoldClick = true
      foldBtn.click()
      programmingFoldClick = false
    }
  }
})

const allGroups = computed<MenuCategoryGroup[]>(() => [
  {
    id: 'grp-org',
    title: '组织与权限',
    icon: ShieldCheck,
    items: [
      {
        key: 'dept_manage',
        label: '部门管理',
        desc: '管理一级部门、下属业务组别、部门负责人与职责架构',
        keywords: '部门 业务组 组织 组长 架构',
        badge: `${adminState.departments.length}`,
      },
      {
        key: 'account_manage',
        label: '账号管理',
        desc: '管理员工登录账号、岗位角色分配、密码重置与账号启停',
        keywords: '账号 员工 岗位 启停 密码',
        badge: `${adminState.accounts.filter((a) => a.status === 'active').length}`,
      },
      {
        key: 'perm_manage',
        label: '权限管理',
        desc: '按单个账号设置数据可见范围、公海脱敏及 01~07 各模块读写指派权限',
        keywords: '权限 可见范围 导入 导出 删除 指派 管理员 脱敏',
      },
    ],
  },
  {
    id: 'grp-ai',
    title: 'AI 服务配置',
    icon: Bot,
    items: [
      {
        key: 'ai_models',
        label: '大模型网关接入',
        desc: '接入 DeepSeek、ChatGPT、Gemini 等多模型网关与外部读取脱敏字段边界',
        keywords: 'ai 模型 deepseek chatgpt gemini 脱敏 密钥',
        badge: `${adminState.llmModels.filter((m) => m.enabled).length}`,
      },
      {
        key: 'ai_prompts',
        label: '提示词与场景权限',
        desc: '分别管理企业背调、S/A/B/C 信用预评与双语跟进话术模板及适用岗位开关',
        keywords: '提示词 prompt 背调 信用评级 跟进话术 岗位',
      },
    ],
  },
  {
    id: 'grp-rules',
    title: '字段与客户规则',
    icon: SlidersHorizontal,
    items: [
      {
        key: 'fields_company',
        label: '公司客户字段',
        desc: '维护 06 公司客户预设字段、自定义扩展字段、展示隐藏及首次来源/展会标准字典',
        keywords: '公司 客户 字段 自定义 预设 隐藏 必填 展会 来源 字典',
        badge: `${adminState.fields.filter((f) => f.entity === 'company').length}`,
      },
      {
        key: 'fields_lead',
        label: '线索库字段',
        desc: '维护 05 线索库个人主档预设字段、自定义字段、展示隐藏、删除与表单预览',
        keywords: '线索 字段 自定义 预设 隐藏 删除',
        badge: `${adminState.fields.filter((f) => f.entity === 'lead').length}`,
      },
      {
        key: 'recycle_rules',
        label: '客户与线索回收规则',
        desc: '自定义超期未联系移除规则：线索移除回总线索库、客户移除回公海及豁免保护',
        keywords: '客户规则 回收 移除 公海 总线索库 豁免 早会',
      },
      {
        key: 'blacklist_manage',
        label: '黑名单设置',
        desc: '独立放置整企黑名单禁联风控策略、禁联域名词库及管理员授权解除限制',
        keywords: '黑名单 禁联 拉黑 解封 欺诈 域名',
        badge: `${store.state.companies.filter((c) => c.isBlacklisted).length}`,
      },
    ],
  },
  {
    id: 'grp-sync',
    title: '外部对接与日志',
    icon: Link2,
    items: [
      {
        key: 'platform_audit',
        label: '现有平台审核入口',
        desc: '同步企业认证三态（提醒补件/客户重交/审核通过）与店铺状态，一键跳转现有审核后台',
        keywords: '审核 认证 店铺 补件 跳转 后台',
      },
      {
        key: 'platform_sync',
        label: '平台数据同步监控',
        desc: '平台账号+企业编号+事件ID幂等去重校验，排查 syncStatus=anomaly 同步异常工单',
        keywords: '数据同步 幂等 异常 anomaly 冲突',
        badge: store.state.companies.some((c) => c.syncStatus === 'anomaly') ? '异常' : undefined,
      },
      {
        key: 'operation_logs',
        label: '平台操作日志',
        desc: '全平台权限修改、导入导出、指派、规则与黑名单敏感操作审计留痕及报表导出',
        keywords: '日志 审计 操作记录 留痕 导出',
      },
    ],
  },
])

const menuGroups = computed(() => {
  if (isCurrentUserAdmin()) return allGroups.value
  const id = store.currentUser.value.id
  const account = adminState.accounts.find(a => a.id === id)
  const profile = adminState.permissions.find(p => p.accountId === id)
  if (account?.status !== 'active' || !profile?.modules?.some(m => m.moduleId === '07-admin' && m.canView)) return []
  const auditOnly = account.role === 'auditor' || profile.visibilityScope === 'audit_only'
  return allGroups.value.map(group => ({
    ...group,
    items: group.items.filter(item => item.key === 'platform_audit' ||
      (!auditOnly && (item.key === 'platform_sync' || item.key === 'operation_logs')))
  })).filter(group => group.items.length)
})

watch(menuGroups, groups => {
  if (!groups.some(g => g.items.some(item => item.key === activeMenuKey.value))) {
    activeMenuKey.value = groups[0]?.items[0]?.key ?? 'account_manage'
  }
}, { immediate: true })

const filteredMenuGroups = computed(() => {
  const q = menuSearch.value.trim().toLowerCase()
  if (!q) return menuGroups.value
  return menuGroups.value
    .map((grp) => ({
      ...grp,
      items: grp.items.filter(
        (it) =>
          it.label.toLowerCase().includes(q) ||
          it.desc.toLowerCase().includes(q) ||
          it.keywords.toLowerCase().includes(q) ||
          grp.title.toLowerCase().includes(q)
      ),
    }))
    .filter((grp) => grp.items.length > 0)
})

const currentActiveMeta = computed(() => {
  for (const grp of menuGroups.value) {
    const found = grp.items.find((i) => i.key === activeMenuKey.value)
    if (found) {
      return {
        groupTitle: grp.title,
        ...found,
      }
    }
  }
  return {
    groupTitle: '组织与权限',
    key: 'account_manage' as SecondaryMenuKey,
    label: '账号管理',
    desc: '管理员工登录账号、岗位角色分配与启停',
  }
})
</script>

<template>
  <div class="admin-three-col-workspace">
    <!-- ==================== 中间栏（第二栏）：二级类目垂直菜单树 ==================== -->
    <aside v-if="menuGroups.length" class="admin-second-sidebar" :class="{ collapsed: secondColCollapsed }">
      <div class="sec-sidebar-top">
        <strong v-if="!secondColCollapsed" class="sec-sidebar-title">平台管理</strong>
        <button
          type="button"
          class="collapse-sec-btn"
          :title="secondColCollapsed ? '展开二级菜单栏' : '收起二级菜单栏'"
          @click="secondColCollapsed = !secondColCollapsed"
        >
          <ChevronsRight v-if="secondColCollapsed" :size="16" />
          <ChevronsLeft v-else :size="16" />
        </button>
      </div>

      <!-- 页内菜单搜索框（对齐参考图「请搜索该页菜单」） -->
      <div v-if="!secondColCollapsed" class="sec-menu-search">
        <input
          v-model="menuSearch"
          type="text"
          placeholder="请搜索该页菜单"
          aria-label="搜索平台管理二级菜单"
        />
        <button
          v-if="menuSearch"
          type="button"
          class="clear-menu-search"
          aria-label="清空菜单搜索"
          title="清空菜单搜索"
          @click="menuSearch = ''"
        >
          <X :size="13" />
        </button>
        <Search v-else :size="14" class="menu-search-icon" />
      </div>

      <!-- 分组可折叠的二级类目列表 -->
      <nav v-if="!secondColCollapsed" class="sec-menu-tree" aria-label="平台管理二级类目">
        <template v-if="filteredMenuGroups.length">
          <div v-for="grp in filteredMenuGroups" :key="grp.id" class="menu-cat-block">
            <button
              type="button"
              class="menu-cat-header"
              :aria-expanded="Boolean(expandedGroups[grp.id] || menuSearch.trim())"
              @click="toggleGroup(grp.id)"
            >
              <component :is="grp.icon" :size="14" class="cat-icon" />
              <span>{{ grp.title }}</span>
              <ChevronDown
                :size="14"
                class="cat-arrow"
                :class="{ folded: !expandedGroups[grp.id] && !menuSearch.trim() }"
              />
            </button>

            <div
              v-show="expandedGroups[grp.id] || Boolean(menuSearch.trim())"
              class="menu-sub-list"
            >
              <button
                v-for="item in grp.items"
                :key="item.key"
                type="button"
                class="menu-sub-item"
                :class="{ active: activeMenuKey === item.key }"
                @click="activeMenuKey = item.key"
              >
                <span class="sub-item-label">{{ item.label }}</span>
                <em
                  v-if="item.badge"
                  class="sub-item-badge tabular-nums"
                  :class="{ danger: item.key === 'blacklist_manage' || item.badge === '异常' }"
                >
                  {{ item.badge }}
                </em>
              </button>
            </div>
          </div>
        </template>

        <div v-else class="menu-empty-hint">
          未匹配到相关菜单项
        </div>
      </nav>

      <!-- 二级栏收缩态：紧凑分组图标快捷条 -->
      <nav v-else class="sec-collapsed-icons">
        <button
          v-for="grp in menuGroups"
          :key="grp.id"
          type="button"
          class="collapsed-grp-btn"
          :class="{ active: grp.items.some((i) => i.key === activeMenuKey) }"
          :title="`${grp.title}（点击展开菜单）`"
          @click="
            secondColCollapsed = false;
            expandedGroups[grp.id] = true;
            activeMenuKey = grp.items[0].key
          "
        >
          <component :is="grp.icon" :size="17" />
        </button>
      </nav>
    </aside>

    <!-- ==================== 右侧栏（第三栏）：当前二级类目的专属内容区 ==================== -->
    <section class="admin-third-content">
      <div class="content-sheet crm-card">
        <!-- 右侧内容面板顶栏（对齐参考图：清晰二级类目标题 + 底部分割线 + 右侧轻量工具按钮） -->
        <CrmPageHeader class="sheet-header"
          :title="menuGroups.length ? currentActiveMeta.label : '平台管理'"
          :subtitle="menuGroups.length ? currentActiveMeta.desc : undefined">
          <template v-if="menuGroups.length" #badges>
            <span class="sh-breadcrumb">{{ currentActiveMeta.groupTitle }}</span>
          </template>
          <template #actions>
            <span
              class="crm-badge"
              :class="isCurrentUserAdmin() ? 'crm-badge-teal' : 'crm-badge-warning'"
            >
              <Crown v-if="isCurrentUserAdmin()" :size="12" />
              视角：{{ store.currentUser.value.name }}（{{
                isCurrentUserAdmin() ? '最高权限' : store.currentUser.value.roleLabel
              }}）
            </span>

            <button
              v-if="store.currentUser.value.id !== 'staff-liu'"
              class="crm-btn crm-btn-soft crm-btn-sm"
              @click="store.switchCurrentUser('staff-liu')"
            >
              <Crown :size="13" />
              切回刘刚最高权限
            </button>

            <button
              class="crm-btn crm-btn-outline crm-btn-sm"
              @click="showMeetingNotes = !showMeetingNotes"
            >
              <Info :size="13" />
              {{ showMeetingNotes ? '收起会议拍板' : '会议手写拍板' }}
            </button>

            <button
              class="crm-btn crm-btn-outline crm-btn-sm"
              v-if="isCurrentUserAdmin()"
              title="将 07 平台管理恢复为初始演示配置"
              @click="resetAdminConfigToDefault"
            >
              <RotateCcw :size="13" />
              重置配置
            </button>
          </template>
        </CrmPageHeader>

        <!-- 可按需展开的会议手写批注核对条 -->
        <div v-if="showMeetingNotes" class="handwritten-strip">
          <strong>📌 线下会议手写最新拍板落地核对（负责人：刘刚 · 总经理）：</strong>
          <ul>
            <li v-for="(note, idx) in moduleMeta.handwrittenNotes" :key="idx">
              {{ note }}
            </li>
          </ul>
        </div>

        <!-- 每个二级类目对应的独立业务工作台内容 -->
        <CrmEmptyState v-if="!menuGroups.length" title="当前账号没有平台管理访问权限"
          description="可在测试环境切回刘刚视角，或联系管理员核对账号状态与模块权限。" />
        <div v-else :key="store.currentUser.value.id + configVersion" class="sheet-body">
          <OrgAccountsTab v-if="activeMenuKey === 'dept_manage'" mode="departments" />
          <OrgAccountsTab v-else-if="activeMenuKey === 'account_manage'" mode="accounts" />
          <PermissionsTab v-else-if="activeMenuKey === 'perm_manage'" />
          <AiServiceTab v-else-if="activeMenuKey === 'ai_models'" mode="models_and_boundary" />
          <AiServiceTab v-else-if="activeMenuKey === 'ai_prompts'" mode="prompts" />
          <FieldSettingsTab v-else-if="activeMenuKey === 'fields_company'" entity="company" />
          <FieldSettingsTab v-else-if="activeMenuKey === 'fields_lead'" entity="lead" />
          <CustomerRulesTab v-else-if="activeMenuKey === 'recycle_rules'" mode="recycle_rules" />
          <CustomerRulesTab v-else-if="activeMenuKey === 'blacklist_manage'" mode="blacklist_center" />
          <AuditSyncTab v-else-if="activeMenuKey === 'platform_audit'" mode="audit_entry" />
          <AuditSyncTab v-else-if="activeMenuKey === 'platform_sync'" mode="data_sync" />
          <OperationLogsTab v-else-if="activeMenuKey === 'operation_logs'" />
          <CrmEmptyState v-else title="请选择左侧二级菜单项" />
        </div>
      </div>
    </section>
  </div>
</template>

<style scoped>
/* 抵消外层 shell-main 默认内边距，使中间二级菜单栏与最左侧一级模块栏无缝紧贴形成标准三栏 */
.admin-three-col-workspace {
  margin: -22px calc(-1 * var(--crm-gutter)) -32px;
  min-height: calc(100vh - var(--crm-topbar-h));
  display: flex;
  align-items: stretch;
  min-width: 0;
  background: var(--crm-bg-canvas);
}

/* ==================== 第二栏：二级类目垂直树 ==================== */
.admin-second-sidebar {
  width: 218px;
  flex-shrink: 0;
  background: #ffffff;
  border-right: 1px solid var(--crm-border);
  display: flex;
  flex-direction: column;
  position: sticky;
  top: var(--crm-topbar-h);
  height: calc(100vh - var(--crm-topbar-h));
  overflow-y: auto;
  transition: width 0.18s ease;
}

.admin-second-sidebar.collapsed {
  width: 50px;
}

.sec-sidebar-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 16px 14px 10px 18px;
  min-height: 52px;
}

.admin-second-sidebar.collapsed .sec-sidebar-top {
  justify-content: center;
  padding: 14px 6px;
}

.sec-sidebar-title {
  font-size: 17px;
  font-weight: 700;
  color: var(--crm-ink);
  letter-spacing: 0.01em;
}

.collapse-sec-btn {
  width: 26px;
  height: 26px;
  border-radius: 6px;
  border: 0;
  background: transparent;
  color: var(--crm-text-muted);
  display: grid;
  place-items: center;
  transition: background-color 0.15s, color 0.15s;
}

.collapse-sec-btn:hover {
  background: var(--crm-bg-hover);
  color: var(--crm-ink);
}

.sec-menu-search {
  position: relative;
  margin: 2px 14px 12px;
}

.sec-menu-search input {
  width: 100%;
  height: 32px;
  padding: 0 28px 0 10px;
  border-radius: 6px;
  border: 1px solid var(--crm-border-strong);
  background: var(--crm-bg-subtle);
  font-size: 12.5px;
  outline: none;
  transition: border-color 0.15s, background-color 0.15s;
}

.sec-menu-search input:focus {
  background: #fff;
  border-color: var(--crm-brand);
}

.menu-search-icon,
.clear-menu-search {
  position: absolute;
  right: 8px;
  top: 50%;
  transform: translateY(-50%);
  color: var(--crm-text-subtle);
}

.clear-menu-search {
  border: 0;
  background: none;
  padding: 2px;
  display: grid;
  place-items: center;
}

.sec-menu-tree {
  flex: 1;
  padding: 0 10px 20px;
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.menu-cat-block {
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.menu-cat-header {
  width: 100%;
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 8px 8px;
  border: 0;
  border-radius: 6px;
  background: transparent;
  color: var(--crm-text-secondary);
  font-size: 12.5px;
  font-weight: 600;
  text-align: left;
}

.menu-cat-header:hover {
  background: var(--crm-bg-subtle);
  color: var(--crm-ink);
}

.cat-icon {
  color: var(--crm-text-muted);
  flex-shrink: 0;
}

.cat-arrow {
  margin-left: auto;
  color: var(--crm-text-subtle);
  transition: transform 0.18s ease;
}

.cat-arrow.folded {
  transform: rotate(-90deg);
}

.menu-sub-list {
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.menu-sub-item {
  width: 100%;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
  height: 36px;
  padding: 0 10px 0 30px;
  border: 0;
  border-radius: 6px;
  background: transparent;
  color: var(--crm-text);
  font-size: 13px;
  text-align: left;
  transition: background-color 0.14s, color 0.14s;
}

.menu-sub-item:hover {
  background: var(--crm-bg-subtle);
  color: var(--crm-ink);
}

.menu-sub-item.active {
  background: var(--crm-brand-soft);
  color: var(--crm-brand-active);
  font-weight: 600;
}

.sub-item-label {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.sub-item-badge {
  font-style: normal;
  font-size: 11px;
  padding: 1px 6px;
  border-radius: 99px;
  background: var(--crm-bg-hover);
  color: var(--crm-text-muted);
}

.menu-sub-item.active .sub-item-badge {
  background: #fde4cf;
  color: var(--crm-brand-active);
}

.sub-item-badge.danger {
  background: var(--crm-danger-soft);
  color: var(--crm-danger);
}

.menu-empty-hint {
  padding: 24px 12px;
  text-align: center;
  font-size: 12px;
  color: var(--crm-text-muted);
}

.sec-collapsed-icons {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 8px;
  padding-top: 8px;
}

.collapsed-grp-btn {
  width: 34px;
  height: 34px;
  border-radius: 8px;
  border: 0;
  background: transparent;
  color: var(--crm-text-secondary);
  display: grid;
  place-items: center;
}

.collapsed-grp-btn:hover {
  background: var(--crm-bg-hover);
}

.collapsed-grp-btn.active {
  background: var(--crm-brand-soft);
  color: var(--crm-brand);
}

/* ==================== 第三栏：右侧二级类目内容工作台 ==================== */
.admin-third-content {
  flex: 1;
  min-width: 0;
  padding: 18px 22px 28px;
  display: flex;
  flex-direction: column;
}

.content-sheet {
  flex: 1;
  background: #ffffff;
  border-radius: 10px;
  padding: 0;
  display: flex;
  flex-direction: column;
  min-width: 0;
}

.sheet-header {
  margin-bottom: 0;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  flex-wrap: wrap;
  padding: 18px 24px 15px;
  border-bottom: 1px solid var(--crm-divider);
}

.sheet-header :deep(h1) {
  font-size: 16.5px;
  font-weight: 650;
  color: var(--crm-ink);
}

.sh-breadcrumb {
  font-size: 11.5px;
  padding: 2px 8px;
  border-radius: 5px;
  background: var(--crm-bg-subtle);
  border: 1px solid var(--crm-border);
  color: var(--crm-text-muted);
}

.sheet-header :deep(.sph-sub) {
  margin-top: 4px;
  font-size: 12.5px;
  color: var(--crm-text-muted);
}

.sheet-header :deep(.sph-actions) {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}

.handwritten-strip {
  margin: 14px 24px 0;
  padding: 12px 16px;
  border-radius: 8px;
  background: #fffaf3;
  border: 1px solid var(--crm-brand-border);
  font-size: 12.5px;
  color: var(--crm-text);
}

.handwritten-strip strong {
  color: var(--crm-brand-active);
}

.handwritten-strip ul {
  margin: 6px 0 0;
  padding-left: 18px;
  display: flex;
  flex-direction: column;
  gap: 4px;
  line-height: 1.55;
}

.sheet-body {
  container-type: inline-size;
  padding: 18px 24px 24px;
  min-width: 0;
}

/* 让右侧单页卡片自然融入白色主面板，消除双层重边框 */
.sheet-body :deep(.section-card),
.sheet-body :deep(.logs-card),
.sheet-body :deep(.fields-main-card),
.sheet-body :deep(.block-card) {
  border: 0;
  box-shadow: none;
  padding: 0;
}

@media (min-width: 1191px) and (max-height: 820px) {
  .admin-three-col-workspace {
    margin-block: -18px -20px;
  }
}

@media (max-width: 760px) {
  .admin-three-col-workspace {
    margin: -12px;
    flex-direction: column;
  }
  .admin-second-sidebar,
  .admin-second-sidebar.collapsed {
    position: static;
    width: 100%;
    height: auto;
    border-right: 0;
    border-bottom: 1px solid var(--crm-border);
  }
  .admin-third-content {
    padding: 12px;
  }
  .sheet-header,
  .sheet-body {
    padding-inline: 14px;
  }
}
</style>

<!-- 仅在 07 平台管理激活且左侧一级导航处于收缩窄栏时生效：展示「上方图标 + 下方一级类目名称」三栏对比质感 -->
<style>
@media (min-width: 761px) {
  body .shell-root.admin-compact-rail.collapsed .shell-body > .shell-sidebar {
    width: 84px;
    padding: 14px 6px;
    background: linear-gradient(180deg, #263152 0%, #172036 100%);
    border-right: 0;
  }

  body .shell-root.admin-compact-rail.collapsed .shell-sidebar .sidebar-nav {
    gap: 6px;
  }

  body .shell-root.admin-compact-rail.collapsed .shell-sidebar .nav-item {
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 5px;
    height: auto;
    min-height: 60px;
    padding: 9px 4px;
    border-radius: 9px;
    color: rgba(255, 255, 255, 0.78);
    text-align: center;
  }

  body .shell-root.admin-compact-rail.collapsed .shell-sidebar .nav-item:hover {
    background: rgba(255, 255, 255, 0.1);
    color: #ffffff;
  }

  body .shell-root.admin-compact-rail.collapsed .shell-sidebar .nav-item.active {
    background: var(--crm-brand);
    color: #ffffff;
    box-shadow: 0 4px 12px rgba(237, 109, 30, 0.32);
  }

  body .shell-root.admin-compact-rail.collapsed .shell-sidebar .nav-item svg {
    width: 19px;
    height: 19px;
  }

  body .shell-root.admin-compact-rail.collapsed .shell-sidebar .nav-item .nav-name {
    display: block !important;
    flex: none;
    font-size: 12px;
    line-height: 1.25;
    white-space: nowrap;
    color: inherit;
    letter-spacing: -0.01em;
  }
}

@media (min-width: 761px) and (max-width: 1120px) {
  body .shell-root.admin-compact-rail .shell-body > .shell-sidebar {
    width: 84px;
    padding: 14px 6px;
    background: linear-gradient(180deg, #263152 0%, #172036 100%);
    border-right: 0;
  }

  body .shell-root.admin-compact-rail .shell-sidebar .nav-item {
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 5px;
    height: auto;
    min-height: 60px;
    padding: 9px 4px;
    border-radius: 9px;
    color: rgba(255, 255, 255, 0.78);
    text-align: center;
  }

  body .shell-root.admin-compact-rail .shell-sidebar .nav-item:hover {
    background: rgba(255, 255, 255, 0.1);
    color: #ffffff;
  }

  body .shell-root.admin-compact-rail .shell-sidebar .nav-item.active {
    background: var(--crm-brand);
    color: #ffffff;
  }

  body .shell-root.admin-compact-rail .shell-sidebar .nav-item .nav-name {
    display: block !important;
    flex: none;
    font-size: 12px;
    line-height: 1.25;
    white-space: nowrap;
    color: inherit;
  }
}
</style>
