<script setup lang="ts">
import { moduleOwner } from '../shared/mockSeedData'
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import {
  Search,
  Users,
  CheckCircle2,
  Clock,
  Layers,
  Bell,
  X,
  PanelsTopLeft, ChartNoAxesCombined, Mail, ScanSearch, ContactRound, Building2, Settings2,
  PanelLeftClose, PanelLeftOpen, ChevronDown, RotateCcw, Link2,
  Sparkles,
  ChevronRight,
} from 'lucide-vue-next'
import { CRM_MODULES, getModuleById } from './moduleRegistry'
import { notifyToast, useCrmStore } from '../shared/crmSharedStore'
import type { ModuleId } from '../shared/types'
import TeamProgressDrawer from './TeamProgressDrawer.vue'
import ModuleErrorBoundary from './ModuleErrorBoundary.vue'
import CompanyDetailDrawer from '../modules/06-customers/CompanyDetailDrawer.vue'

const moduleIcons = {
  '01-workbench': PanelsTopLeft, '02-dashboard': ChartNoAxesCombined, '03-email': Mail,
  '04-dedup': ScanSearch, '05-leads': ContactRound, '06-customers': Building2, '07-admin': Settings2,
}
const collapsed = ref(false)
const logoUrl = `${import.meta.env.BASE_URL}sunshine-logo.png`
const store = useCrmStore()
const showTeamDrawer = ref(false)
const showSearchDropdown = ref(false)
const showAlertsPopover = ref(false)
const activeSearchIdx = ref(0)
const searchInputRef = ref<HTMLInputElement | null>(null)

interface SearchNavOption {
  key: string
  group: string
  title: string
  meta: string
  actionLabel: string
  run: () => void
}

const matchedModules = computed(() => {
  const q = store.globalSearchQuery.value.trim().toLowerCase()
  if (!q) return CRM_MODULES
  return CRM_MODULES.filter((m) => {
    const ownerName = moduleOwner(m.meta.id).name.toLowerCase()
    return (
      m.meta.name.toLowerCase().includes(q) ||
      m.meta.code.toLowerCase().includes(q) ||
      ownerName.includes(q) ||
      m.meta.summary.toLowerCase().includes(q)
    )
  })
})

const flatSearchOptions = computed<SearchNavOption[]>(() => {
  const q = store.globalSearchQuery.value.trim()
  const list: SearchNavOption[] = []

  if (!q) {
    // 空输入聚焦时提供快捷业务入口 + 7人模块直达
    list.push({
      key: 'act-seg-builder',
      group: '快捷业务动作',
      title: '创建公司客群（高级筛选器）',
      meta: '06 公司客户 · 按公司去重筛选并批量派发续费回访',
      actionLabel: '立即前往',
      run: () => store.navigateToModule('06-customers', undefined, 'segment_builder'),
    })
    list.push({
      key: 'act-my-seg',
      group: '快捷业务动作',
      title: '查看我的客群与批次跟踪进度',
      meta: '06 公司客户 · 复盘回访完成、逾期与续签结果',
      actionLabel: '立即前往',
      run: () => store.navigateToModule('06-customers', undefined, 'my_segments'),
    })
    CRM_MODULES.forEach((m) => {
      const owner = moduleOwner(m.meta.id)
      list.push({
        key: `mod-${m.meta.id}`,
        group: '7人模块快速跳转（支持直接搜负责人姓名）',
        title: `${m.meta.code} ${m.meta.name}`,
        meta: `负责人：${owner.name}（${owner.roleLabel}）`,
        actionLabel: '切换模块',
        run: () => store.navigateToModule(m.meta.id),
      })
    })
    return list
  }

  matchedModules.value.forEach((m) => {
    const owner = moduleOwner(m.meta.id)
    list.push({
      key: `mod-${m.meta.id}`,
      group: '功能模块与负责人',
      title: `${m.meta.code} ${m.meta.name}`,
      meta: `负责人：${owner.name}（${owner.roleLabel}）`,
      actionLabel: '进入模块',
      run: () => store.navigateToModule(m.meta.id),
    })
  })

  store.globalSearchResults.value.companies.forEach((comp) => {
    list.push({
      key: `comp-${comp.id}`,
      group: '06 公司客户（按公司主档）',
      title: comp.name,
      meta: `${comp.companyCode} · ${comp.country} · ${comp.currentTier} · 负责人：${comp.ownerName || '公海'}`,
      actionLabel: '打开 360 档案',
      run: () => selectSearchCompany(comp.id),
    })
  })

  store.globalSearchResults.value.leads.forEach((lead) => {
    list.push({
      key: `lead-${lead.id}`,
      group: '05 线索库（按个人主档）',
      title: lead.name,
      meta: `${lead.companyName} · ${lead.interestedMaterial} · 负责人：${lead.ownerName || '公海'}`,
      actionLabel: '跳转线索库',
      run: () => selectSearchLead(),
    })
  })

  return list
})

const groupedSearchSections = computed(() => {
  const groups: { name: string; items: { opt: SearchNavOption; idx: number }[] }[] = []
  flatSearchOptions.value.forEach((opt, idx) => {
    let g = groups.find((x) => x.name === opt.group)
    if (!g) {
      g = { name: opt.group, items: [] }
      groups.push(g)
    }
    g.items.push({ opt, idx })
  })
  return groups
})

watch(
  () => store.globalSearchQuery.value,
  () => {
    activeSearchIdx.value = 0
  }
)

function triggerSearchOption(opt: SearchNavOption) {
  showSearchDropdown.value = false
  store.globalSearchQuery.value = ''
  opt.run()
}

function onSearchInputKeydown(e: KeyboardEvent) {
  if (!showSearchDropdown.value) showSearchDropdown.value = true
  const total = flatSearchOptions.value.length
  if (!total) return
  if (e.key === 'ArrowDown') {
    e.preventDefault()
    activeSearchIdx.value = (activeSearchIdx.value + 1) % total
  } else if (e.key === 'ArrowUp') {
    e.preventDefault()
    activeSearchIdx.value = (activeSearchIdx.value - 1 + total) % total
  } else if (e.key === 'Enter') {
    e.preventDefault()
    const target = flatSearchOptions.value[activeSearchIdx.value]
    if (target) triggerSearchOption(target)
  } else if (e.key === 'Escape') {
    showSearchDropdown.value = false
    searchInputRef.value?.blur()
  }
}

function handleAlertClick(item: { companyId?: string; moduleId?: ModuleId }) {
  showAlertsPopover.value = false
  if (item.companyId) {
    store.openCompanyDrawer(item.companyId)
  } else if (item.moduleId) {
    store.navigateToModule(item.moduleId)
  }
}

const currentModule = computed(() => getModuleById(store.activeModuleId.value))

const completedModulesCount = computed(
  () => CRM_MODULES.filter((m) => m.meta.status === 'completed').length
)

const selectedDrawerCompany = computed(() =>
  store.state.companies.find((c) => c.id === store.selectedCompanyIdForDrawer.value) || null
)

function onSearchBlur(event: FocusEvent) {
  if (!(event.currentTarget as HTMLElement).contains(event.relatedTarget as Node | null)) {
    showSearchDropdown.value = false
  }
}

function handleKeydown(e: KeyboardEvent) {
  if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
    e.preventDefault()
    showAlertsPopover.value = false
    searchInputRef.value?.focus()
    showSearchDropdown.value = true
  } else if (e.key === 'Escape') {
    // 按浮层优先级依次优雅关闭（弹窗 -> 顶栏浮层 -> 协作抽屉 -> 360客户抽屉）
    if (document.querySelector('.modal-backdrop')) return
    if (showSearchDropdown.value) {
      showSearchDropdown.value = false
      searchInputRef.value?.blur()
    } else if (showAlertsPopover.value) {
      showAlertsPopover.value = false
    } else if (showTeamDrawer.value) {
      showTeamDrawer.value = false
    } else if (store.selectedCompanyIdForDrawer.value) {
      store.closeCompanyDrawer()
    }
  }
}

function selectSearchCompany(companyId: string) {
  showSearchDropdown.value = false
  store.globalSearchQuery.value = ''
  store.openCompanyDrawer(companyId)
}

function selectSearchLead() {
  showSearchDropdown.value = false
  store.globalSearchQuery.value = ''
  store.navigateToModule('05-leads')
}

async function copyDeepLink() {
  await navigator.clipboard.writeText(window.location.href)
  notifyToast('已复制当前页面深链接（同事点开可直接定位到当前模块/档案）！', 'info')
}

onMounted(() => window.addEventListener('keydown', handleKeydown))
onUnmounted(() => window.removeEventListener('keydown', handleKeydown))
</script>

<template>
  <div class="shell-root" :class="{ collapsed }">
    <!-- 顶部通栏：严格对齐 PDF P1「品牌标识 / 全局搜索 / 个人账号与设置」+ 7人测试环境协作看板入口 -->
    <header class="shell-topbar">
      <div class="topbar-brand" @click="store.navigateToModule('06-customers')">
        <img :src="logoUrl" alt="SUNSHINE" class="brand-logo" />
        <div class="brand-divider"></div>
        <span class="brand-crm-tag" title="CRM 平台测试环境 · 7人模块化实时协作基座">CRM</span>
      </div>
      <button type="button" class="fold" :aria-label="collapsed ? '展开导航' : '收起导航'" @click="collapsed = !collapsed">
        <PanelLeftOpen v-if="collapsed" :size="18" /><PanelLeftClose v-else :size="18" />
      </button>

      <!-- 全局搜索 & 键盘快捷导航面板 (跨模块/负责人、公司、联系人、邮箱、线索) -->
      <div class="topbar-search-wrap" @focusout="onSearchBlur">
        <div class="topbar-search">
          <Search :size="15" class="search-icon" />
          <input
            ref="searchInputRef"
            v-model="store.globalSearchQuery.value"
            type="text"
            placeholder="全局搜索公司、联系人、邮箱、模块或负责人姓名…"
            aria-label="全局搜索"
            title="支持 ↑↓ 键盘选择、Enter 直达 (⌘K)"
            @focus="showSearchDropdown = true"
            @keydown="onSearchInputKeydown"
          />
          <button
            v-if="store.globalSearchQuery.value"
            type="button"
            class="search-clear"
            aria-label="清空搜索"
            @click="store.globalSearchQuery.value = ''; searchInputRef?.focus()"
          >
            <X :size="13" />
          </button>
          <kbd class="search-kbd">⌘K</kbd>
        </div>

        <div v-if="showSearchDropdown" class="search-dropdown crm-card">
          <div class="search-dd-head">
            <span>
              {{ store.globalSearchQuery.value.trim() ? '跨库实时检索（支持 ↑↓ 选择 · Enter 直达）' : '快捷导航与业务直达（↑↓ 选择 · Enter 跳转）' }}
            </span>
            <button type="button" class="dd-close" @click="showSearchDropdown = false">Esc 关闭</button>
          </div>

          <div v-for="sec in groupedSearchSections" :key="sec.name" class="search-group">
            <div class="search-group-label">{{ sec.name }}</div>
            <button
              v-for="entry in sec.items"
              :key="entry.opt.key"
              type="button"
              class="search-item"
              :class="{ highlighted: activeSearchIdx === entry.idx }"
              @mouseenter="activeSearchIdx = entry.idx"
              @click="triggerSearchOption(entry.opt)"
            >
              <div>
                <strong>{{ entry.opt.title }}</strong>
                <span class="search-meta">{{ entry.opt.meta }}</span>
              </div>
              <span class="search-jump">{{ entry.opt.actionLabel }} <ChevronRight :size="13" /></span>
            </button>
          </div>

          <div v-if="!flatSearchOptions.length" class="search-empty">
            未找到匹配项，可前往「04 客户查重（吴欣华）」执行七类标准化核查。
          </div>
        </div>
      </div>

      <!-- 右侧：分享链接 + 业务提醒中心 + 沙盒重置 + 7人实时进度入口 + 测试角色权限切换 -->
      <div class="topbar-actions">
        <button
          type="button"
          class="icon-pill"
          title="复制当前模块/客户档案的直达深链接"
          aria-label="复制当前页面分享链接"
          @click="copyDeepLink"
        >
          <Link2 :size="15" />
        </button>

        <div class="alerts-wrap">
          <button
            type="button"
            class="icon-pill alert-btn"
            :aria-expanded="showAlertsPopover"
            aria-label="实时业务提醒"
            title="当前视角下的待办与异常提醒（公海回信/逾期/补件/续签）"
            @click="showAlertsPopover = !showAlertsPopover"
          >
            <Bell :size="15" />
            <span v-if="store.roleAlerts.value.length" class="alert-badge">
              {{ store.roleAlerts.value.length }}
            </span>
          </button>

          <div v-if="showAlertsPopover" class="alerts-popover crm-card">
            <div class="alerts-head">
              <div>
                <strong>待处理提醒 ({{ store.roleAlerts.value.length }})</strong>
                <span>视角：{{ store.currentUser.value.name }} · {{ store.currentUser.value.roleLabel }}</span>
              </div>
              <button type="button" class="dd-close" @click="showAlertsPopover = false">关闭</button>
            </div>
            <div v-if="store.roleAlerts.value.length" class="alerts-list">
              <button
                v-for="al in store.roleAlerts.value"
                :key="al.id"
                type="button"
                class="alert-row"
                @click="handleAlertClick(al)"
              >
                <div class="alert-row-top">
                  <span
                    class="crm-badge"
                    :class="
                      al.level === 'urgent'
                        ? 'crm-badge-danger'
                        : al.level === 'warning'
                          ? 'crm-badge-warning'
                          : 'crm-badge-info'
                    "
                  >
                    {{ al.badge }}
                  </span>
                  <strong>{{ al.title }}</strong>
                </div>
                <span class="alert-desc">{{ al.desc }}</span>
              </button>
            </div>
            <div v-else class="search-empty">当前视角下暂无紧急逾期或待办异常。</div>
          </div>
        </div>

        <button
          v-if="store.sandboxEditCount.value > 0"
          type="button"
          class="sandbox-reset-pill"
          title="当前浏览器已自动保存你的测试改动，点击可一键恢复初始基线数据"
          @click="store.resetSandboxData()"
        >
          <span class="pulse-dot"></span>
          <RotateCcw :size="13" />
          <span>重置测试数据 ({{ store.sandboxEditCount.value }})</span>
        </button>

        <button type="button" class="collab-pill" aria-label="7 人协作进展" @click="showTeamDrawer = true">
          <Users :size="16" />
          <span>协作进展</span>
          <strong class="collab-count" title="7 人协作进展 · 底座已就绪">{{ completedModulesCount }} / 7</strong>
        </button>

        <div class="role-switcher">
          <span class="avatar">{{ store.currentUser.value.name.slice(0, 1) }}</span>
          <div class="account">
            <strong>{{ store.currentUser.value.name }}</strong>
            <span>{{ store.currentUser.value.roleLabel }}</span>
          </div>
          <ChevronDown :size="15" />
          <select
            :value="store.currentUser.value.id"
            class="role-select"
            aria-label="切换登录账号与权限视角"
            @change="store.switchCurrentUser(($event.target as HTMLSelectElement).value)"
          >
            <optgroup label="7人项目团队视角">
              <option v-for="s in store.staffList.filter((x) => x.role !== 'auditor')" :key="s.id" :value="s.id">
                {{ s.name }} · {{ s.roleLabel }}
              </option>
            </optgroup>
            <optgroup label="特殊岗位权限测试">
              <option v-for="s in store.staffList.filter((x) => x.role === 'auditor')" :key="s.id" :value="s.id">
                {{ s.name }} · {{ s.roleLabel }}
              </option>
            </optgroup>
          </select>
        </div>
      </div>
    </header>

    <div class="shell-body">
      <!-- 左侧 7 大一级模块导航（标明 7 位负责人与完成状态） -->
      <aside class="shell-sidebar">
        <nav class="sidebar-nav">
          <template v-for="mod in CRM_MODULES" :key="mod.meta.id">
            <div v-if="['01','04','07'].includes(mod.meta.code)" class="sidebar-section-title">
              {{ mod.meta.code === '01' ? '工作空间' : mod.meta.code === '04' ? '客户管理' : '系统管理' }}
            </div>
            <button
              :aria-current="store.activeModuleId.value === mod.meta.id ? 'page' : undefined"
              :aria-label="mod.meta.name"
              :title="mod.meta.code + ' ' + mod.meta.name + ' · 负责人：' + moduleOwner(mod.meta.id).name"
              type="button"
              class="nav-item"
              :class="{ active: store.activeModuleId.value === mod.meta.id }"
              @click="store.navigateToModule(mod.meta.id)"
            >
              <component :is="moduleIcons[mod.meta.id]" :size="17" :stroke-width="1.8" />
              <span class="nav-name">{{ mod.meta.name }}</span>
              <span class="nav-owner-tag">{{ moduleOwner(mod.meta.id).name }}</span>
              <span
                class="nav-status-dot"
                :class="mod.meta.status"
                :title="mod.meta.status === 'completed' ? '已完成核心逻辑接入' : 'AI 协作任务舱已就绪'"
              ></span>
            </button>
          </template>
        </nav>

        <!-- 底部：前台官网联动说明与 Codex 视觉升级提示 -->
        <details class="sidebar-footer">
          <summary><Layers :size="16" /> 协作测试环境 <ChevronDown :size="14" /></summary>
          <div class="footer-box">
            <div class="footer-box-title">
              <Layers :size="13" />
              <span>前台官网数据映射</span>
            </div>
            <p class="footer-box-desc">
              已对齐 SUNSHINE 官网 V1.0.1 双市场（SUNSHINE Leads / Supply &amp; Demand）、五档会员与企业店铺。
            </p>
          </div>
          <div class="footer-box codex-hint">
            <div class="footer-box-title">
              <Sparkles :size="13" />
              <span>Codex 视觉升级已就绪</span>
            </div>
            <p class="footer-box-desc">
              视觉变量已抽离至 <code>tokens.css</code>，根目录附带 <code>CODEX_DESIGN_BRIEF.md</code>。
            </p>
          </div>
        </details>
      </aside>

      <!-- 主工作区：包裹模块级容错隔离舱，防止单人 AI 模块报错连累全站 -->
      <main class="shell-main">
        <ModuleErrorBoundary
          :module-id="currentModule.meta.id"
          :module-name="`${currentModule.meta.code} ${currentModule.meta.name}`"
          :owner-name="moduleOwner(currentModule.meta.id).name"
          :folder-path="currentModule.folderPath"
          @fallback="store.navigateToModule('06-customers')"
        >
          <component :is="currentModule.component" />
        </ModuleErrorBoundary>
      </main>
    </div>

    <!-- 全局跨模块可唤起的「06 公司客户 360 深度档案抽屉」 -->
    <CompanyDetailDrawer
      v-if="selectedDrawerCompany"
      :company="selectedDrawerCompany"
      @close="store.closeCompanyDrawer()"
    />

    <!-- 7 人团队协作进度与 GitHub 同步指南抽屉 -->
    <TeamProgressDrawer v-if="showTeamDrawer" @close="showTeamDrawer = false" />

    <!-- 全局轻提示 Toast -->
    <transition name="toast-fade">
      <div v-if="store.toastMessage.value" class="global-toast" :class="store.toastMessage.value.type">
        <CheckCircle2 v-if="store.toastMessage.value.type === 'success'" :size="16" />
        <Clock v-else :size="16" />
        <span>{{ store.toastMessage.value.text }}</span>
      </div>
    </transition>
  </div>
</template>

<style scoped>
.shell-root {
  min-height: 100vh;
  display: flex;
  flex-direction: column;
  background: var(--crm-bg-canvas);
}

.shell-topbar {
  position: sticky;
  top: 0;
  z-index: 40;
  height: var(--crm-topbar-h);
  background: var(--crm-bg-surface);
  border-bottom: 1px solid var(--crm-border);
  padding: 0 var(--crm-gutter) 0 0;
  display: flex;
  align-items: center;
  gap: 12px;
}

.topbar-brand {
  display: flex;
  align-items: center;
  width: var(--crm-sidebar-w);
  justify-content: center;
  gap: 12px;
  cursor: pointer;
  flex-shrink: 0;
}

.brand-logo {
  height: 30px;
  width: auto;
}

.brand-divider {
  width: 1px;
  height: 22px;
  background: var(--crm-border);
}

.brand-crm-tag { font-size: 16px; font-weight: 700; letter-spacing: .02em; }
.fold {
  display: grid;
  place-items: center;
  border: 0;
  border-radius: 8px;
  padding: 9px;
  background: transparent;
  color: var(--crm-text-muted);
}
.fold:hover { background: var(--crm-bg-hover); }
.topbar-search-wrap {
  position: relative;
  flex: 1;
  max-width: 480px;
  min-width: 0;
}

.topbar-search {
  display: flex;
  align-items: center;
  gap: 10px;
  height: var(--crm-control-h);
  padding: 0 10px 0 14px;
  background: var(--crm-bg-subtle);
  border: 1px solid var(--crm-border);
  border-radius: 10px;
  transition: border-color .16s, box-shadow .16s, background-color .16s;
}

.topbar-search:focus-within {
  background: #fff;
  border-color: var(--crm-brand);
  box-shadow: var(--crm-focus-ring);
}

.search-icon {
  color: var(--crm-text-subtle);
  flex-shrink: 0;
}

.topbar-search input {
  flex: 1;
  min-width: 0;
  border: 0;
  outline: 0;
  background: transparent;
  font-size: 13px;
}

.search-kbd {
  font-family: var(--crm-font-mono);
  font-size: 12px;
  padding: 1px 6px;
  border-radius: 4px;
  background: #fff;
  border: 1px solid var(--crm-border);
  color: var(--crm-text-muted);
}

.search-dropdown {
  position: absolute;
  top: calc(100% + 10px);
  left: 0;
  right: 0;
  z-index: 60;
  padding: 12px;
  box-shadow: var(--crm-shadow-md);
  max-height: min(480px, 75vh);
  overflow-y: auto;
}

.search-dd-head {
  display: flex;
  justify-content: space-between;
  align-items: center;
  font-size: 12px;
  color: var(--crm-text-muted);
  padding: 6px 10px 12px;
  border-bottom: 1px solid var(--crm-border);
}

.dd-close {
  border: 0;
  background: none;
  color: var(--crm-brand);
  font-size: 12px;
}

.search-group {
  margin-top: 8px;
}

.search-group-label {
  font-size: 12px;
  font-weight: 600;
  color: var(--crm-text-muted);
  padding: 6px 10px;
}

.search-item {
  width: 100%;
  display: flex;
  align-items: center;
  justify-content: space-between;
  text-align: left;
  gap: 8px;
  overflow-wrap: anywhere;
  padding: 12px 10px;
  border: 0;
  background: transparent;
  border-radius: 8px;
}

.search-item:hover,
.search-item.highlighted {
  background: var(--crm-brand-soft);
}

.search-clear {
  display: grid;
  place-items: center;
  padding: 2px;
  border: 0;
  border-radius: 4px;
  background: transparent;
  color: var(--crm-text-muted);
}
.search-clear:hover {
  background: var(--crm-bg-hover);
  color: var(--crm-ink);
}

.alerts-wrap {
  position: relative;
}

.alert-btn {
  position: relative;
}

.alert-badge {
  position: absolute;
  top: -2px;
  right: -2px;
  min-width: 19px;
  height: 19px;
  padding: 0 4px;
  border-radius: 999px;
  background: var(--crm-danger);
  color: #fff;
  font-size: 11px;
  font-weight: 700;
  display: grid;
  place-items: center;
  border: 2px solid #fff;
}

.alerts-popover {
  position: absolute;
  top: calc(100% + 10px);
  right: 0;
  width: min(392px, 94vw);
  z-index: 65;
  padding: 12px;
  box-shadow: var(--crm-shadow-md);
}

.alerts-head {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  padding: 6px 10px 14px;
  border-bottom: 1px solid var(--crm-border);
}

.alerts-head strong {
  display: block;
  font-size: 15px;
  color: var(--crm-ink);
  margin-bottom: 3px;
}

.alerts-head span {
  font-size: 12px;
  color: var(--crm-text-muted);
}

.alerts-list {
  margin-top: 6px;
  max-height: min(440px, 65vh);
  overflow-y: auto;
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.alert-row {
  width: 100%;
  text-align: left;
  padding: 12px 10px;
  border: 0;
  border-radius: 8px;
  background: transparent;
  transition: background 0.14s ease;
  flex: none;
}

.alert-row:hover {
  background: var(--crm-bg-subtle);
}

.alert-row-top {
  display: flex;
  align-items: center;
  gap: 9px;
  margin-bottom: 5px;
  font-size: 13px;
  color: var(--crm-ink);
}

.alert-desc {
  display: block;
  font-size: 12px;
  color: var(--crm-text-muted);
  line-height: 1.65;
}

.search-meta {
  display: block;
  font-size: 12px;
  color: var(--crm-text-muted);
  margin-top: 3px;
}

.search-jump {
  display: inline-flex;
  align-items: center;
  gap: 2px;
  font-size: 12px;
  font-weight: 600;
  color: var(--crm-brand-active);
  white-space: nowrap;
}

.search-empty {
  padding: 16px;
  text-align: center;
  font-size: 12.5px;
  color: var(--crm-text-muted);
}

.topbar-actions {
  margin-left: auto;
  display: flex;
  align-items: center;
  gap: 8px;
}


.collab-pill, .role-switcher {
  display: flex;
  align-items: center;
  gap: 9px;
  font-size: 13px;
  color: var(--crm-text-secondary);
}
.collab-pill { background: white; border: 1px solid var(--crm-border); padding: 0 12px; border-radius: 9px; height: 38px; margin-left: 4px; }
.collab-pill:hover, .role-switcher:hover, .icon-pill:hover { background: var(--crm-bg-subtle); }
.icon-pill {
  display: grid;
  place-items: center;
  width: 38px;
  height: 38px;
  border-radius: 8px;
  border: none;
  background: transparent;
  color: var(--crm-text-secondary);
  transition: background-color .16s, color .16s;
}
.sandbox-reset-pill {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  height: 36px;
  padding: 0 10px;
  border-radius: 8px;
  border: 1px solid var(--crm-brand-border);
  background: var(--crm-brand-soft);
  color: var(--crm-brand-active);
  font-size: 12px;
  font-weight: 600;
  white-space: nowrap;
}
.sandbox-reset-pill:hover { background: #ffe7d4; }
.pulse-dot {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: var(--crm-brand);
  box-shadow: 0 0 0 3px rgba(237, 109, 30, 0.2);
}
.collab-count { font-size: 12px; color: var(--crm-teal); background: var(--crm-teal-soft); padding: 2px 7px; border-radius: 5px; font-weight: 600; }
.role-switcher { position: relative; border-left: 1px solid var(--crm-border); padding-left: 18px; margin-left: 10px; }
.role-select { position: absolute; inset: 0; width: 100%; opacity: 0; cursor: pointer; }
.role-switcher:focus-within { outline: 2px solid var(--crm-brand); }
.avatar {
  display: grid;
  place-items: center;
  width: 36px;
  height: 36px;
  border-radius: 50%;
  color: var(--crm-brand-active);
  background: #FBEADC;
  font-size: 15px;
  font-weight: 600;
}
.account { display: grid; margin-right: 5px; line-height: 1.5; }
.account strong { color: var(--crm-ink); font-size: 14px; }
.account span { color: var(--crm-text-muted); font-size: 12px; }

.shell-body {
  flex: 1;
  display: flex;
  min-width: 0;
}

.shell-sidebar {
  width: var(--crm-sidebar-w);
  flex-shrink: 0;
  background: var(--crm-bg-surface);
  border-right: 1px solid var(--crm-border);
  padding: 18px 12px 14px;
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  height: calc(100vh - var(--crm-topbar-h));
  position: sticky;
  top: var(--crm-topbar-h);
  overflow-y: auto;
}

.sidebar-nav { display: grid; gap: 5px; grid-template-columns: minmax(0, 1fr); }
.sidebar-section-title {
  color: var(--crm-text-muted);
  font-size: 12px;
  padding: 10px 12px 6px;
  letter-spacing: .04em;
  font-weight: 500;
}
.sidebar-section-title:not(:first-child) { border-top: 1px solid var(--crm-divider); margin-top: 16px; padding-top: 22px; }
.nav-item {
  display: flex;
  align-items: center;
  gap: 9px;
  height: 44px;
  padding: 0 11px;
  border: none;
  border-radius: 9px;
  background: transparent;
  color: var(--crm-text-secondary);
  text-align: left;
  transition: background .15s ease;
}
.nav-item svg { flex: none; }
.nav-name { white-space: nowrap; flex: 1; font-weight: 500; font-size: 14px; }
.nav-owner-tag { font-size: 12px; color: var(--crm-text-muted); white-space: nowrap; }
.nav-item.active .nav-owner-tag { color: var(--crm-brand-active); opacity: 1; }
.nav-item:hover { background: var(--crm-bg-hover); }
.nav-item.active { color: var(--crm-brand-active); background: var(--crm-brand-soft); }
.nav-item.active .nav-name { font-weight: 600; }
.nav-status-dot {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  flex-shrink: 0;
}

.nav-status-dot.completed {
  background: var(--crm-success);
  box-shadow: 0 0 0 3px var(--crm-teal-soft);
}

.nav-status-dot.in_progress {
  background: var(--crm-amber);
}

.nav-status-dot.blueprint_ready {
  background: #CBD5E1;
}

.sidebar-footer { margin-top: 24px; }
.sidebar-footer summary {
  white-space: nowrap;
  padding: 12px 11px;
  font-size: 13px;
  color: var(--crm-text-muted);
  cursor: pointer;
  list-style: none;
  display: flex;
  align-items: center;
  gap: 8px;
}
.sidebar-footer summary svg:last-child { margin-left: auto; }
.sidebar-footer[open] summary svg:last-child { transform: rotate(180deg); }
.sidebar-footer summary:hover { color: var(--crm-text); }
.footer-box {
  overflow-wrap: anywhere;
  margin-top: 6px;
  padding: 12px;
  border-radius: 10px;
  background: var(--crm-bg-subtle);
  border: 1px solid var(--crm-border);
}

.footer-box.codex-hint {
  background: #FFFBF7;
  border-color: #FDE2CC;
}

.footer-box-title {
  display: flex;
  align-items: center;
  gap: 5px;
  font-size: 11.5px;
  font-weight: 700;
  color: var(--crm-ink);
  margin-bottom: 4px;
}

.footer-box-desc {
  font-size: 12px;
  color: var(--crm-text-muted);
  line-height: 1.65;
}

.footer-box-desc code {
  font-family: var(--crm-font-mono);
  color: var(--crm-brand-active);
}

.shell-main {
  flex: 1;
  min-width: 0;
  padding: 22px var(--crm-gutter) 32px;
}

.global-toast {
  position: fixed;
  bottom: 24px;
  right: 24px;
  z-index: 120;
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 11px 16px;
  border-radius: 10px;
  background: var(--crm-ink);
  color: #fff;
  font-size: 13px;
  font-weight: 500;
  box-shadow: var(--crm-shadow-md);
  max-width: min(520px, calc(100vw - 48px));
  pointer-events: none;
}

.global-toast.warning {
  background: #991B1B;
}

.toast-fade-enter-active,
.toast-fade-leave-active {
  transition: all 0.22s ease;
}
.toast-fade-enter-from,
.toast-fade-leave-to {
  opacity: 0;
  transform: translateY(10px);
}

.collapsed .shell-sidebar { width: 68px; }
.collapsed :is(.sidebar-section-title, .nav-name, .nav-owner-tag, .nav-status-dot, .sidebar-footer) { display: none; }
.collapsed .nav-item { justify-content: center; }
@media (min-width: 1191px) and (max-height: 820px) {
  .shell-main { padding-block: 18px 20px; }
}
@media (max-width: 1360px) {
  .nav-item { gap: 7px; padding-inline: 8px; }
  .shell-sidebar { padding-inline: 10px; }
  .sidebar-section-title { padding-inline: 8px; }
}
@media (max-width: 1120px) {
  .shell-sidebar { width: 68px; }
  .sidebar-section-title, .nav-name, .nav-owner-tag, .nav-status-dot, .sidebar-footer, .fold { display: none; }
}
@media (max-width: 760px) {
  .shell-topbar { gap: 10px; padding: 0 10px; }
  .topbar-brand { width: auto; }
  .brand-logo { height: 24px; }
  .brand-crm-tag, .brand-divider, .account, .search-kbd, .collab-pill span, .collab-count { display: none; }
  .role-switcher { padding: 0; margin: 0; border: none; gap: 1px; }
  .topbar-actions { gap: 6px; }
  .alerts-popover { position: fixed; right: 8px; top: var(--crm-topbar-h); }
  .search-dropdown { position: fixed; left: 8px; right: 8px; top: var(--crm-topbar-h); }
  .shell-body { display: block; }
  .shell-root .shell-sidebar { position: static; width: 100%; height: auto; padding: 5px; }
  .sidebar-nav { grid-template-columns: repeat(7, 1fr); }
  .nav-item { justify-content: center; padding: 0; }
  .shell-main { padding: 12px; }
}
</style>
