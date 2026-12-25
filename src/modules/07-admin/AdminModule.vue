<script setup lang="ts">
import { computed, defineAsyncComponent, onMounted, onUnmounted, ref, watch } from 'vue'
import {
  ArrowLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  Crown,
  ExternalLink,
  Info,
  RotateCcw,
  Search,
  X,
} from 'lucide-vue-next'
import { CrmPageHeader, CrmEmptyState } from '../../shared/ui'
import { useCrmStore } from '../../shared/crmSharedStore'
import type { PersonalSubTabKey } from './adminTypes'
import { moduleMeta } from './module.meta'
import { useAdminState } from './useAdminState'

import OrgAccountsTab from './components/OrgAccountsTab.vue'

const PermissionsTab = defineAsyncComponent(() => import('./components/PermissionsTab.vue'))
const FieldSettingsTab = defineAsyncComponent(() => import('./components/FieldSettingsTab.vue'))
const AuditSyncTab = defineAsyncComponent(() => import('./components/AuditSyncTab.vue'))
const OperationLogsTab = defineAsyncComponent(() => import('./components/OperationLogsTab.vue'))
const AiServiceTab = defineAsyncComponent(() => import('./components/AiServiceTab.vue'))
const CustomerRulesTab = defineAsyncComponent(() => import('./components/CustomerRulesTab.vue'))
const PersonalSettingsTab = defineAsyncComponent(() => import('./components/PersonalSettingsTab.vue'))
const PlatformLoginView = defineAsyncComponent(() => import('./components/PlatformLoginView.vue'))
const PlatformOrdersTab = defineAsyncComponent(() => import('./components/PlatformOrdersTab.vue'))

const store = useCrmStore()
const { adminState, isCurrentUserAdmin, resetAdminConfigToDefault } = useAdminState()

export type SecondaryMenuKey =
  | 'personal_account'
  | 'personal_notify'
  | 'personal_locale'
  | 'personal_email'
  | 'platform_login'
  | 'orders_all'
  | 'orders_pending'
  | 'orders_paid'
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

interface SubCategoryItem {
  key: SecondaryMenuKey
  label: string
  pageTitle?: string
  desc: string
  keywords: string
  badge?: string
  externalHint?: boolean
}

interface SecondaryCategory {
  id: string
  title: string
  summary: string
  items: SubCategoryItem[]
}

const activeMenuKey = ref<SecondaryMenuKey>('account_manage')
/**
 * null = 打开一级分类「平台管理」时的初始态：第二栏完整列出全部二级分类；
 * string = 点击某项二级分类后：第二栏切换为该二级分类向下的子分类列表。
 */
const drilledCategoryId = ref<string | null>(null)
const menuSearch = ref('')
const secondColCollapsed = ref(false)
const showMeetingNotes = ref(false)
const configVersion = ref(0)
watch(() => adminState.accounts, () => { configVersion.value++ })

// 仅还原进入本页时触发的折叠；并监听点击最左侧一级分类「平台管理」回到全部二级分类列表
let restoreSidebar: (() => void) | undefined
let cleanupPrimaryNavClick: (() => void) | undefined

onMounted(() => {
  drilledCategoryId.value = null

  const fold = document.querySelector<HTMLButtonElement>('.shell-root:not(.collapsed) .shell-topbar .fold')
  if (fold) {
    fold.click()
    const keepUserChoice = () => { restoreSidebar = undefined }
    fold.addEventListener('click', keepUserChoice, { once: true })
    restoreSidebar = () => {
      fold.removeEventListener('click', keepUserChoice)
      if (fold.closest('.shell-root.collapsed')) fold.click()
    }
  }

  const adminPrimaryBtn = document.querySelector<HTMLButtonElement>(
    '.shell-sidebar .nav-item[aria-label="平台管理"]'
  )
  if (adminPrimaryBtn) {
    const onPrimaryClick = () => {
      drilledCategoryId.value = null
      menuSearch.value = ''
    }
    adminPrimaryBtn.addEventListener('click', onPrimaryClick)
    cleanupPrimaryNavClick = () => adminPrimaryBtn.removeEventListener('click', onPrimaryClick)
  }
})

onUnmounted(() => {
  restoreSidebar?.()
  cleanupPrimaryNavClick?.()
})

const allCategories = computed<SecondaryCategory[]>(() => [
  {
    id: 'cat-personal',
    title: '个人设置',
    summary: '账号信息、对外名片、消息通知、语言时区与邮箱会话',
    items: [
      {
        key: 'personal_account',
        label: '账号信息',
        pageTitle: '个人设置',
        desc: '管理个人头像、登录账号、手机、微信绑定、密码修改、安全登录与对外名片信息',
        keywords: '个人 账号信息 头像 手机 微信 密码 安全登录 2fa 对外信息 社媒',
      },
      {
        key: 'personal_notify',
        label: '消息通知设置',
        pageTitle: '个人设置 · 消息通知设置',
        desc: '配置工作台日程到期提醒、客户实质回信、会员 30 天到期与审核状态变更通知',
        keywords: '消息 通知 提醒 日程 回信 到期 预警',
      },
      {
        key: 'personal_locale',
        label: '语言/时区设置',
        pageTitle: '个人设置 · 语言/时区设置',
        desc: '设置界面中英显示语言、个人所在时区、海外客户参考时区及日期格式',
        keywords: '语言 时区 英文 时间 日期格式',
      },
      {
        key: 'personal_email',
        label: '邮箱设置',
        pageTitle: '个人设置 · 邮箱与设备会话',
        desc: '管理主登录企业邮箱改绑、外贸业务备用邮箱验证绑定及在线登录终端下线',
        keywords: '邮箱 绑定 备用邮箱 验证码 登录设备 会话 下线',
        externalHint: true,
      },
    ],
  },
  {
    id: 'cat-org',
    title: '组织与权限',
    summary: '一级部门架构、员工账号启停交接与单账号模块权限',
    items: [
      {
        key: 'dept_manage',
        label: '部门管理',
        desc: '管理一级部门的创建、修改与删除，支持设置多名部门负责人并按人数点开查看账号',
        keywords: '部门 一级部门 编号 负责人 人数 账号',
        badge: `${adminState.departments.length}`,
      },
      {
        key: 'account_manage',
        label: '账号管理',
        desc: '管理员工登录账号、岗位角色分配、密码重置、启停与离职调岗交接',
        keywords: '账号 员工 岗位 启停 密码 交接',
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
    id: 'cat-orders',
    title: '订单管理',
    summary: '同步平台会员订单、核销水单、查看订单详情并同步客户会员周期',
    items: [
      {
        key: 'orders_all',
        label: '全部平台订单',
        desc: '同步现有平台会员订单（公司名、操作人、会员等级、年限、支付方式、订单号、支付状态）及独立订单详情页',
        keywords: '订单 会员等级 年限 支付方式 订单号 支付状态 电汇 水单 PI',
        badge: `${adminState.platformOrders.length}`,
      },
      {
        key: 'orders_pending',
        label: '待核销与待同步',
        desc: '集中处理银行电汇水单待核销、待支付及已付尚未同步至 06 客户会员周期的订单',
        keywords: '待核销 待支付 水单 同步会员周期',
        badge: `${
          adminState.platformOrders.filter(
            (o) =>
              o.paymentStatus === 'pending_verify' ||
              o.paymentStatus === 'unpaid' ||
              (o.paymentStatus === 'paid' && o.crmSyncState !== 'synced')
          ).length
        }`,
      },
      {
        key: 'orders_paid',
        label: '已支付生效订单',
        desc: '查阅全部已完成收款核验的平台会员订单与商业发票开具明细',
        keywords: '已支付 生效 发票 续费 新签',
      },
    ],
  },
  {
    id: 'cat-ai',
    title: 'AI 服务配置',
    summary: 'DeepSeek / ChatGPT / Gemini 网关、脱敏边界与提示词',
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
    id: 'cat-fields',
    title: '字段设置',
    summary: '公司客户与个人线索预设字段、自定义字段及展会字典',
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
    ],
  },
  {
    id: 'cat-rules',
    title: '客户与黑名单规则',
    summary: '超期回公海/回总库移除规则、豁免保护与整企黑名单',
    items: [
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
    id: 'cat-sync',
    title: '外部对接与日志',
    summary: '现有平台审核后台入口、同步异常监控与操作审计日志',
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
  {
    id: 'cat-login',
    title: '平台登录页',
    summary: '右侧表单 + 左侧贸易背景登录界面、2FA 验证与全屏预览',
    items: [
      {
        key: 'platform_login',
        label: '平台登录界面',
        desc: '企业邮箱/工号密码登录、防暴破锁定、2FA 二次验证、首次强制改密及全屏登录预览',
        keywords: '登录 退出 密码 验证码 切换账号 全屏',
      },
    ],
  },
])

const menuGroups = computed<SecondaryCategory[]>(() => {
  if (isCurrentUserAdmin()) return allCategories.value
  const id = store.currentUser.value.id
  const account = adminState.accounts.find((a) => a.id === id)
  if (account?.status !== 'active') {
    return allCategories.value.filter((g) => g.id === 'cat-login')
  }
  const profile = adminState.permissions.find((p) => p.accountId === id)
  const canViewAdmin = Boolean(
    profile?.modules?.some((m) => m.moduleId === '07-admin' && m.canView)
  )
  const auditOnly = account.role === 'auditor' || profile?.visibilityScope === 'audit_only'
  return allCategories.value
    .map((group) => {
      if (group.id === 'cat-personal' || group.id === 'cat-login') return group
      if (!canViewAdmin) return { ...group, items: [] }
      if (group.id === 'cat-orders') return group
      return {
        ...group,
        items: group.items.filter(
          (item) =>
            item.key === 'platform_audit' ||
            (!auditOnly && (item.key === 'platform_sync' || item.key === 'operation_logs'))
        ),
      }
    })
    .filter((group) => group.items.length)
})

watch(
  menuGroups,
  (groups) => {
    if (!groups.some((g) => g.items.some((item) => item.key === activeMenuKey.value))) {
      const preferred =
        groups.find((g) => g.id === 'cat-org')?.items[1]?.key ||
        groups[0]?.items[0]?.key ||
        'personal_account'
      activeMenuKey.value = preferred
    }
    if (
      drilledCategoryId.value &&
      !groups.some((g) => g.id === drilledCategoryId.value)
    ) {
      drilledCategoryId.value = null
    }
  },
  { immediate: true }
)

const activeDrilledCategory = computed<SecondaryCategory | null>(() => {
  if (!drilledCategoryId.value) return null
  return menuGroups.value.find((g) => g.id === drilledCategoryId.value) || null
})

function openSecondaryCategory(cat: SecondaryCategory) {
  drilledCategoryId.value = cat.id
  menuSearch.value = ''
  if (!cat.items.some((it) => it.key === activeMenuKey.value) && cat.items[0]) {
    activeMenuKey.value = cat.items[0].key
  }
}

function backToAllSecondaryCategories() {
  drilledCategoryId.value = null
  menuSearch.value = ''
}

function jumpToSubItem(catId: string, key: SecondaryMenuKey) {
  drilledCategoryId.value = catId
  activeMenuKey.value = key
  menuSearch.value = ''
}

const searchMatchedItems = computed(() => {
  const q = menuSearch.value.trim().toLowerCase()
  if (!q) return []
  const list: { catId: string; catTitle: string; item: SubCategoryItem }[] = []
  menuGroups.value.forEach((grp) => {
    grp.items.forEach((it) => {
      if (
        it.label.toLowerCase().includes(q) ||
        it.desc.toLowerCase().includes(q) ||
        it.keywords.toLowerCase().includes(q) ||
        grp.title.toLowerCase().includes(q)
      ) {
        list.push({ catId: grp.id, catTitle: grp.title, item: it })
      }
    })
  })
  return list
})

const activeCategoryOfCurrentKey = computed(() =>
  menuGroups.value.find((g) => g.items.some((i) => i.key === activeMenuKey.value)) || null
)

const currentActiveMeta = computed(() => {
  for (const grp of menuGroups.value) {
    const found = grp.items.find((i) => i.key === activeMenuKey.value)
    if (found) {
      return {
        groupId: grp.id,
        groupTitle: grp.title,
        ...found,
      }
    }
  }
  return {
    groupId: 'cat-org',
    groupTitle: '组织与权限',
    key: 'account_manage' as SecondaryMenuKey,
    label: '账号管理',
    pageTitle: '账号管理',
    desc: '管理员工登录账号、岗位角色分配与启停',
  }
})

const personalSubTab = computed<PersonalSubTabKey>(() => {
  if (activeMenuKey.value === 'personal_notify') return 'notification_prefs'
  if (activeMenuKey.value === 'personal_locale') return 'locale_timezone'
  if (activeMenuKey.value === 'personal_email') return 'email_settings'
  return 'account_info'
})

function switchFromPersonalToLogin() {
  jumpToSubItem('cat-login', 'platform_login')
}

function switchFromLoginToPersonal() {
  jumpToSubItem('cat-personal', 'personal_account')
}
</script>

<template>
  <div class="admin-three-col-workspace">
    <!-- ==================== 中间栏（第二栏）：二级分类总览 <-> 该二级分类向下的分类 ==================== -->
    <aside v-if="menuGroups.length" class="admin-second-sidebar" :class="{ collapsed: secondColCollapsed }">
      <!-- 顶部栏：未点进具体二级分类时显示「平台管理」，点进某项二级分类后显示「← 该二级分类名」 -->
      <div class="sec-sidebar-top">
        <template v-if="!secondColCollapsed">
          <button
            v-if="activeDrilledCategory"
            type="button"
            class="sec-back-cat-btn"
            title="返回查看平台管理全部二级分类"
            @click="backToAllSecondaryCategories"
          >
            <ArrowLeft :size="15" />
            <strong>{{ activeDrilledCategory.title }}</strong>
          </button>
          <strong v-else class="sec-sidebar-title">平台管理</strong>
        </template>

        <button
          type="button"
          class="collapse-sec-btn"
          :title="secondColCollapsed ? '展开菜单栏' : '收起菜单栏'"
          @click="secondColCollapsed = !secondColCollapsed"
        >
          <ChevronsRight v-if="secondColCollapsed" :size="16" />
          <ChevronsLeft v-else :size="16" />
        </button>
      </div>

      <!-- 搜索框（仅在列出全部二级分类或搜索时展示；下钻进入具体二级分类后呈现纯粹清爽的向下子分类列表） -->
      <div v-if="!secondColCollapsed && !activeDrilledCategory" class="sec-menu-search">
        <input
          v-model="menuSearch"
          type="text"
          placeholder="搜索分类或功能..."
          aria-label="搜索平台管理分类菜单"
        />
        <button
          v-if="menuSearch"
          type="button"
          class="clear-menu-search"
          aria-label="清空菜单搜索"
          @click="menuSearch = ''"
        >
          <X :size="13" />
        </button>
        <Search v-else :size="14" class="menu-search-icon" />
      </div>

      <nav v-if="!secondColCollapsed" class="sec-menu-tree" aria-label="平台管理分类导航">
        <!-- 状态 A：输入了搜索词，直达任意子项并下钻 -->
        <template v-if="menuSearch.trim()">
          <template v-if="searchMatchedItems.length">
            <button
              v-for="hit in searchMatchedItems"
              :key="hit.item.key"
              type="button"
              class="drilled-sub-item"
              :class="{ active: activeMenuKey === hit.item.key }"
              @click="jumpToSubItem(hit.catId, hit.item.key)"
            >
              <span class="sub-item-label">{{ hit.item.label }}</span>
              <span class="search-cat-tag">{{ hit.catTitle }}</span>
            </button>
          </template>
          <div v-else class="menu-empty-hint">未匹配到相关功能项</div>
        </template>

        <!-- 状态 B：已点开某个二级分类 -> 第二栏变为该二级分类向下的分类（对齐参考图红框 1） -->
        <template v-else-if="activeDrilledCategory">
          <div class="drilled-sub-list">
            <button
              v-for="item in activeDrilledCategory.items"
              :key="item.key"
              type="button"
              class="drilled-sub-item"
              :class="{ active: activeMenuKey === item.key }"
              @click="activeMenuKey = item.key"
            >
              <span class="sub-item-label">
                {{ item.label }}
                <ExternalLink v-if="item.externalHint" :size="12" class="ext-hint-icon" />
              </span>
              <em
                v-if="item.badge"
                class="sub-item-badge tabular-nums"
                :class="{ danger: item.key === 'blacklist_manage' || item.badge === '异常' }"
              >
                {{ item.badge }}
              </em>
            </button>
          </div>

          <button
            type="button"
            class="return-all-cats-link"
            @click="backToAllSecondaryCategories"
          >
            <ArrowLeft :size="13" />
            返回全部二级分类
          </button>
        </template>

        <!-- 状态 C：打开一级分类「平台管理」时 -> 全部二级分类正常列出（无前置小图标） -->
        <template v-else>
          <button
            v-for="cat in menuGroups"
            :key="cat.id"
            type="button"
            class="root-cat-item"
            :class="{ active: activeCategoryOfCurrentKey?.id === cat.id }"
            @click="openSecondaryCategory(cat)"
          >
            <span class="rci-title">{{ cat.title }}</span>
            <ChevronRight :size="14" class="rci-arrow" />
          </button>
        </template>
      </nav>

      <!-- 二级栏收缩态：紧凑首字快捷条 -->
      <nav v-else class="sec-collapsed-icons">
        <button
          v-for="grp in menuGroups"
          :key="grp.id"
          type="button"
          class="collapsed-grp-btn"
          :class="{ active: grp.items.some((i) => i.key === activeMenuKey) }"
          :title="`${grp.title}（点击展开该类向下子分类）`"
          @click="
            secondColCollapsed = false;
            openSecondaryCategory(grp)
          "
        >
          <span class="collapsed-char">{{ grp.title.slice(0, 2) === 'AI' ? 'AI' : grp.title.slice(0, 1) }}</span>
        </button>
      </nav>
    </aside>

    <!-- ==================== 右侧栏（第三栏）：当前选中项内容区 ==================== -->
    <section class="admin-third-content" :class="{ 'is-personal-mode': currentActiveMeta.groupId === 'cat-personal' }">
      <div class="content-sheet crm-card">
        <CrmPageHeader
          class="sheet-header"
          :title="menuGroups.length ? (currentActiveMeta.pageTitle || currentActiveMeta.label) : '平台管理'"
          :subtitle="
            menuGroups.length && currentActiveMeta.groupId !== 'cat-personal'
              ? currentActiveMeta.desc
              : undefined
          "
        >
          <template v-if="menuGroups.length && currentActiveMeta.groupId !== 'cat-personal'" #badges>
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
              v-if="currentActiveMeta.groupId !== 'cat-personal'"
              class="crm-btn crm-btn-outline crm-btn-sm"
              @click="showMeetingNotes = !showMeetingNotes"
            >
              <Info :size="13" />
              {{ showMeetingNotes ? '收起会议拍板' : '会议手写拍板' }}
            </button>

            <button
              v-if="isCurrentUserAdmin() && currentActiveMeta.groupId !== 'cat-personal'"
              class="crm-btn crm-btn-outline crm-btn-sm"
              title="将 07 平台管理恢复为初始演示配置"
              @click="resetAdminConfigToDefault"
            >
              <RotateCcw :size="13" />
              重置配置
            </button>
          </template>
        </CrmPageHeader>

        <!-- 可按需展开的会议手写批注核对条 -->
        <div v-if="showMeetingNotes && currentActiveMeta.groupId !== 'cat-personal'" class="handwritten-strip">
          <strong>📌 线下会议手写最新拍板落地核对（负责人：刘刚 · 总经理）：</strong>
          <ul>
            <li v-for="(note, idx) in moduleMeta.handwrittenNotes" :key="idx">
              {{ note }}
            </li>
          </ul>
        </div>

        <!-- 每个功能项对应的独立业务工作台内容 -->
        <CrmEmptyState
          v-if="!menuGroups.length"
          title="当前账号没有平台管理访问权限"
          description="可在测试环境切回刘刚视角，或联系管理员核对账号状态与模块权限。"
        />
        <div v-else :key="store.currentUser.value.id + configVersion" class="sheet-body">
          <PersonalSettingsTab
            v-if="currentActiveMeta.groupId === 'cat-personal'"
            :sub-tab="personalSubTab"
            @change-sub-tab="(tab) => {
              if (tab === 'notification_prefs') activeMenuKey = 'personal_notify'
              else if (tab === 'locale_timezone') activeMenuKey = 'personal_locale'
              else if (tab === 'email_settings') activeMenuKey = 'personal_email'
              else activeMenuKey = 'personal_account'
            }"
            @switch-to-login="switchFromPersonalToLogin"
          />
          <PlatformLoginView
            v-else-if="activeMenuKey === 'platform_login'"
            @open-personal-settings="switchFromLoginToPersonal"
          />
          <PlatformOrdersTab
            v-else-if="activeMenuKey === 'orders_all'"
            filter-preset="all"
          />
          <PlatformOrdersTab
            v-else-if="activeMenuKey === 'orders_pending'"
            filter-preset="pending"
          />
          <PlatformOrdersTab
            v-else-if="activeMenuKey === 'orders_paid'"
            filter-preset="paid"
          />
          <OrgAccountsTab v-else-if="activeMenuKey === 'dept_manage'" mode="departments" />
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
          <CrmEmptyState v-else title="请选择左侧分类菜单项" />
        </div>
      </div>
    </section>
  </div>
</template>

<style scoped>
.admin-three-col-workspace {
  margin: -22px calc(-1 * var(--crm-gutter)) -32px;
  min-height: calc(100vh - var(--crm-topbar-h));
  display: flex;
  align-items: stretch;
  min-width: 0;
  background: var(--crm-bg-canvas);
}

/* ==================== 第二栏：二级分类总览 <-> 向下子分类 ==================== */
.admin-second-sidebar {
  width: 220px;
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
  padding: 15px 12px 11px 16px;
  min-height: 52px;
  border-bottom: 1px solid var(--crm-divider);
}

.admin-second-sidebar.collapsed .sec-sidebar-top {
  justify-content: center;
  padding: 14px 6px;
}

.sec-sidebar-title {
  font-size: 16.5px;
  font-weight: 700;
  color: var(--crm-ink);
  letter-spacing: 0.01em;
}

.sec-back-cat-btn {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  border: 0;
  background: transparent;
  padding: 4px 6px;
  margin-left: -6px;
  border-radius: 6px;
  color: var(--crm-ink);
  cursor: pointer;
  transition: background-color 0.14s, color 0.14s;
}

.sec-back-cat-btn strong {
  font-size: 15.5px;
  font-weight: 700;
}

.sec-back-cat-btn:hover {
  background: var(--crm-bg-hover);
  color: var(--crm-brand-active);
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
  cursor: pointer;
  transition: background-color 0.15s, color 0.15s;
}

.collapse-sec-btn:hover {
  background: var(--crm-bg-hover);
  color: var(--crm-ink);
}

.sec-menu-search {
  position: relative;
  margin: 12px 12px 6px;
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
  cursor: pointer;
}

.sec-menu-tree {
  flex: 1;
  padding: 10px 10px 20px;
  display: flex;
  flex-direction: column;
  gap: 5px;
}

.root-cat-item {
  width: 100%;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  height: 38px;
  padding: 0 12px;
  border: 0;
  border-radius: 7px;
  background: transparent;
  color: var(--crm-text);
  font-size: 13.5px;
  text-align: left;
  cursor: pointer;
  transition: background-color 0.14s, color 0.14s;
}

.root-cat-item:hover {
  background: var(--crm-bg-subtle);
  color: var(--crm-ink);
}

.root-cat-item.active {
  background: var(--crm-brand-soft);
  color: var(--crm-brand-active);
  font-weight: 600;
}

.rci-title {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.rci-arrow {
  color: var(--crm-text-subtle);
  flex-shrink: 0;
}

.root-cat-item.active .rci-arrow {
  color: var(--crm-brand-active);
}

.collapsed-char {
  font-size: 12.5px;
  font-weight: 600;
}

/* 下钻后的子分类列表（对齐参考图红框 1 简洁排布） */
.drilled-sub-list {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.drilled-sub-item {
  width: 100%;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
  height: 38px;
  padding: 0 12px;
  border: 0;
  border-radius: 7px;
  background: transparent;
  color: var(--crm-text);
  font-size: 13.5px;
  text-align: left;
  cursor: pointer;
  transition: background-color 0.14s, color 0.14s;
}

.drilled-sub-item:hover {
  background: var(--crm-bg-subtle);
  color: var(--crm-ink);
}

.drilled-sub-item.active {
  background: var(--crm-brand-soft);
  color: var(--crm-brand-active);
  font-weight: 600;
}

.sub-item-label {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.ext-hint-icon {
  color: var(--crm-text-subtle);
}

.drilled-sub-item.active .ext-hint-icon {
  color: var(--crm-brand-active);
}

.search-cat-tag {
  font-size: 10.5px;
  padding: 1px 6px;
  border-radius: 4px;
  background: var(--crm-bg-hover);
  color: var(--crm-text-muted);
  flex-shrink: 0;
}

.return-all-cats-link {
  margin-top: 12px;
  padding: 8px 12px;
  border: 0;
  border-top: 1px solid var(--crm-divider);
  background: transparent;
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-size: 12px;
  color: var(--crm-text-muted);
  cursor: pointer;
  text-align: left;
}

.return-all-cats-link:hover {
  color: var(--crm-brand-active);
}

.sub-item-badge {
  font-style: normal;
  font-size: 11px;
  padding: 1px 6px;
  border-radius: 99px;
  background: var(--crm-bg-hover);
  color: var(--crm-text-muted);
}

.drilled-sub-item.active .sub-item-badge {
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
  padding-top: 10px;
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
  cursor: pointer;
}

.collapsed-grp-btn:hover {
  background: var(--crm-bg-hover);
}

.collapsed-grp-btn.active {
  background: var(--crm-brand-soft);
  color: var(--crm-brand);
}

/* ==================== 第三栏：右侧工作台内容 ==================== */
.admin-third-content {
  flex: 1;
  min-width: 0;
  padding: 18px 22px 28px;
  display: flex;
  flex-direction: column;
}

/* 个人设置模式对齐参考图：白色主工作区与左二栏无缝贴合、清爽平铺 */
.admin-third-content.is-personal-mode {
  padding: 0;
  background: #ffffff;
}

.admin-third-content.is-personal-mode .content-sheet {
  border: 0;
  border-radius: 0;
  box-shadow: none;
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
  padding: 16px 24px 14px;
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
  flex: 1;
}

.admin-third-content.is-personal-mode .sheet-body {
  padding: 0;
}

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

<!-- 直接按挂载中的 07 页面匹配，避免壳层更新折叠状态时覆盖手动添加的 class。 -->
<style>
@media (min-width: 761px) {
  .shell-root.collapsed:has(.admin-three-col-workspace) .shell-body > .shell-sidebar {
    width: 84px;
    padding: 14px 6px;
    background: #EAEEF3;
    border-right: 0;
    box-shadow: inset -1px 0 #D3DAE3;
  }

  .shell-root.collapsed:has(.admin-three-col-workspace) .shell-sidebar .sidebar-nav {
    gap: 6px;
  }

  .shell-root.collapsed:has(.admin-three-col-workspace) .shell-sidebar .nav-item {
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 5px;
    height: auto;
    min-height: 60px;
    padding: 9px 4px;
    border-radius: 9px;
    color: #44546A;
    text-align: center;
  }

  .shell-root.collapsed:has(.admin-three-col-workspace) .shell-sidebar .nav-item:hover {
    background: #DDE3EA;
    color: var(--crm-ink);
  }

  .shell-root.collapsed:has(.admin-three-col-workspace) .shell-sidebar .nav-item.active {
    position: relative;
    background: var(--crm-brand-soft);
    color: var(--crm-brand-active);
    box-shadow: inset 0 0 0 1px var(--crm-brand-border);
  }

  .shell-root.collapsed:has(.admin-three-col-workspace) .shell-sidebar .nav-item.active::before {
    content: '';
    position: absolute;
    inset: 12px auto 12px -6px;
    width: 3px;
    border-radius: 0 3px 3px 0;
    background: var(--crm-brand);
  }

  .shell-root.collapsed:has(.admin-three-col-workspace) .shell-sidebar .nav-item svg {
    width: 19px;
    height: 19px;
  }

  .shell-root.collapsed:has(.admin-three-col-workspace) .shell-sidebar .nav-item .nav-name {
    display: block;
    flex: none;
    font-size: 12px;
    line-height: 1.25;
    white-space: nowrap;
    color: inherit;
    letter-spacing: -0.01em;
  }
}
</style>
