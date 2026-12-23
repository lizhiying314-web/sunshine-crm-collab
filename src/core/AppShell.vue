<script setup lang="ts">
import { moduleOwner } from '../shared/mockSeedData'
import { computed, onMounted, onUnmounted, ref } from 'vue'
import {
  Search,
  Users,
  CheckCircle2,
  Clock,
  Layers,
  PanelsTopLeft, ChartNoAxesCombined, Mail, ScanSearch, ContactRound, Building2, Settings2,
  PanelLeftClose, PanelLeftOpen, ChevronDown,
  Sparkles,
  ChevronRight,
} from 'lucide-vue-next'
import { CRM_MODULES, getModuleById } from './moduleRegistry'
import { useCrmStore } from '../shared/crmSharedStore'
import TeamProgressDrawer from './TeamProgressDrawer.vue'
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
const searchInputRef = ref<HTMLInputElement | null>(null)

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
    searchInputRef.value?.focus()
    showSearchDropdown.value = true
  } else if (e.key === 'Escape') {
    showSearchDropdown.value = false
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

      <!-- 全局搜索 (跨公司、联系人、邮箱、线索) -->
      <div class="topbar-search-wrap" @focusout="onSearchBlur">
        <div class="topbar-search">
          <Search :size="15" class="search-icon" />
          <input
            ref="searchInputRef"
            v-model="store.globalSearchQuery.value"
            type="text"
            placeholder="全局搜索公司、联系人、邮箱或品类…"
            aria-label="全局搜索" title="全局搜索：公司名称、主档编号、联系人、邮箱、废铜/塑料品类… (⌘K)"
            @focus="showSearchDropdown = true"
          />
          <kbd class="search-kbd">⌘K</kbd>
        </div>

        <div
          v-if="showSearchDropdown && store.globalSearchQuery.value.trim()"
          class="search-dropdown crm-card"
        >
          <div class="search-dd-head">
            <span>跨库实时检索（同时检索线索库与公司客户）</span>
            <button type="button" class="dd-close" @click="showSearchDropdown = false">关闭</button>
          </div>

          <div v-if="store.globalSearchResults.value.companies.length" class="search-group">
            <div class="search-group-label">06 公司客户（按公司主档）</div>
            <button
              v-for="comp in store.globalSearchResults.value.companies"
              :key="comp.id"
              type="button"
              class="search-item"
              @click="selectSearchCompany(comp.id)"
            >
              <div>
                <strong>{{ comp.name }}</strong>
                <span class="search-meta">
                  {{ comp.country }} · {{ comp.currentTier }} · 负责人：{{ comp.ownerName || '公海' }}
                </span>
              </div>
              <span class="search-jump">打开公司档案 <ChevronRight :size="13" /></span>
            </button>
          </div>

          <div v-if="store.globalSearchResults.value.leads.length" class="search-group">
            <div class="search-group-label">05 线索库（按个人主档）</div>
            <button
              v-for="lead in store.globalSearchResults.value.leads"
              :key="lead.id"
              type="button"
              class="search-item"
              @click="selectSearchLead()"
            >
              <div>
                <strong>{{ lead.name }}</strong>
                <span class="search-meta">
                  {{ lead.companyName }} · {{ lead.interestedMaterial }} · 负责人：{{ lead.ownerName || '公海' }}
                </span>
              </div>
              <span class="search-jump">跳转线索库 <ChevronRight :size="13" /></span>
            </button>
          </div>

          <div
            v-if="!store.globalSearchResults.value.companies.length && !store.globalSearchResults.value.leads.length"
            class="search-empty"
          >
            未找到匹配的线索或公司客户，可前往「04 客户查重」执行七类标准化核查。
          </div>
        </div>
      </div>

      <!-- 右侧：7人实时进度入口 + 测试角色权限切换 -->
      <div class="topbar-actions">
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
            <option v-for="s in store.staffList" :key="s.id" :value="s.id">
              {{ s.name }} · {{ s.roleLabel }}
            </option>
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
              <component :is="moduleIcons[mod.meta.id]" :size="16" :stroke-width="1.8" />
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

      <!-- 主工作区：渲染当前选中的模块 -->
      <main class="shell-main">
        <component :is="currentModule.component" />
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
  padding: 0 26px 0 0;
  display: flex;
  align-items: center;
  gap: 14px;
}

.topbar-brand {
  display: flex;
  align-items: center;
  width: var(--crm-sidebar-w);
  justify-content: center;
  gap: 10px;
  cursor: pointer;
  flex-shrink: 0;
}

.brand-logo {
  height: 28px;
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
  border-radius: 6px;
  padding: 7px;
  background: transparent;
  color: var(--crm-text-muted);
}
.fold:hover { background: var(--crm-bg-hover); }
.topbar-search-wrap {
  position: relative;
  flex: 1;
  max-width: 440px;
  min-width: 0;
}

.topbar-search {
  display: flex;
  align-items: center;
  gap: 8px;
  height: 32px;
  padding: 0 10px 0 12px;
  background: var(--crm-bg-subtle);
  border: 1px solid var(--crm-border);
  border-radius: 8px;
  transition: all 0.16s ease;
}

.topbar-search:focus-within {
  background: #fff;
  border-color: var(--crm-brand);
  box-shadow: 0 0 0 3px rgba(237, 109, 30, 0.12);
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
  top: calc(100% + 6px);
  left: 0;
  right: 0;
  z-index: 60;
  padding: 10px;
  box-shadow: var(--crm-shadow-md);
  max-height: 400px;
  overflow-y: auto;
}

.search-dd-head {
  display: flex;
  justify-content: space-between;
  align-items: center;
  font-size: 12px;
  color: var(--crm-text-muted);
  padding: 4px 8px 8px;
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
  font-weight: 700;
  color: var(--crm-text-muted);
  padding: 4px 8px;
}

.search-item {
  width: 100%;
  display: flex;
  align-items: center;
  justify-content: space-between;
  text-align: left;
  gap: 8px;
  overflow-wrap: anywhere;
  padding: 10px;
  border: 0;
  background: transparent;
  border-radius: 8px;
}

.search-item:hover {
  background: var(--crm-brand-soft);
}

.search-meta {
  display: block;
  font-size: 12px;
  color: var(--crm-text-muted);
}

.search-jump {
  display: inline-flex;
  align-items: center;
  gap: 2px;
  font-size: 12px;
  font-weight: 600;
  color: var(--crm-brand);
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
  gap: 12px;
}


.collab-pill, .role-switcher {
  display: flex;
  align-items: center;
  gap: 9px;
  font-size: 13px;
  color: var(--crm-text-secondary);
}
.collab-pill { background: white; border: 1px solid var(--crm-border); padding: 6px 11px; border-radius: 8px; }
.collab-pill:hover, .role-switcher:hover { background: var(--crm-bg-subtle); }
.collab-count { font-size: 12px; color: var(--crm-teal); background: var(--crm-teal-soft); padding: 0 6px; border-radius: 5px; }
.role-switcher { position: relative; border-left: 1px solid var(--crm-border); padding-left: 20px; margin-left: 8px; }
.role-select { position: absolute; inset: 0; width: 100%; opacity: 0; cursor: pointer; }
.role-switcher:focus-within { outline: 2px solid var(--crm-brand); }
.avatar {
  display: grid;
  place-items: center;
  width: 30px;
  height: 30px;
  border-radius: 50%;
  color: var(--crm-brand-active);
  background: #ffe8d6;
  font-size: 15px;
  font-weight: 600;
}
.account { display: grid; margin-right: 8px; line-height: 1.4; }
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
  padding: 14px 10px;
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  height: calc(100vh - var(--crm-topbar-h));
  position: sticky;
  top: var(--crm-topbar-h);
  overflow-y: auto;
}

.sidebar-nav { display: grid; gap: 5px; }
.sidebar-section-title {
  color: var(--crm-text-muted);
  font-size: 12px;
  padding: 10px 16px 5px;
}
.sidebar-section-title:not(:first-child) { border-top: 1px solid var(--crm-border); margin-top: 13px; padding-top: 20px; }
.nav-item {
  display: flex;
  align-items: center;
  gap: 9px;
  height: 38px;
  padding: 0 12px;
  border: none;
  border-radius: 8px;
  background: transparent;
  color: var(--crm-text-secondary);
  text-align: left;
  transition: background .15s ease;
}
.nav-name { white-space: nowrap; flex: 1; font-weight: 500; font-size: 13.5px; }
.nav-owner-tag { font-size: 11px; color: var(--crm-text-subtle); white-space: nowrap; }
.nav-item.active .nav-owner-tag { color: #ce530a; opacity: 0.85; }
.nav-item:hover { background: var(--crm-bg-hover); }
.nav-item.active { color: #ce530a; background: #fff0e5; }
.nav-item.active .nav-name { font-weight: 600; }
.nav-status-dot {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  flex-shrink: 0;
}

.nav-status-dot.completed {
  background: var(--crm-success);
  box-shadow: 0 0 0 3px rgba(18, 166, 106, 0.16);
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
  padding: 10px 7px;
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
  padding: 10px;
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
  line-height: 1.45;
}

.footer-box-desc code {
  font-family: var(--crm-font-mono);
  color: var(--crm-brand-active);
}

.shell-main {
  flex: 1;
  min-width: 0;
  padding: 10px 18px 18px;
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
@media (max-width: 1360px) {
  .shell-main { padding: 10px 14px 16px; }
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
  .search-dropdown { position: fixed; left: 8px; right: 8px; top: var(--crm-topbar-h); }
  .shell-body { display: block; }
  .shell-root .shell-sidebar { position: static; width: 100%; height: auto; padding: 5px; }
  .sidebar-nav { grid-template-columns: repeat(7, 1fr); }
  .nav-item { justify-content: center; padding: 0; }
  .shell-main { padding: 12px; }
}
</style>
