<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue'
import {
  CheckSquare,
  Crown,
  Edit3,
  Eye,
  EyeOff,
  Lock,
  Plus,
  Save,
  ShieldCheck,
  Trash2,
  X,
} from 'lucide-vue-next'
import {
  formatNowTimestamp,
  maskSensitiveText,
  notifyToast,
  useCrmStore,
} from '../../../shared/crmSharedStore'
import type {
  AccountPermissionProfile,
  DataVisibilityScope,
  Level3CategoryPerm,
  RolePermissionPreset,
} from '../adminTypes'
import { MODULE_LIST, useAdminState } from '../useAdminState'
import { useModalEsc } from '../useModalEsc'

const store = useCrmStore()
const {
  adminState,
  appendAuditLog,
  buildPermissionProfileForAccount,
  buildRoleDefaultLevel3Perms,
  syncModulesFromLevel3Perms,
  isCurrentUserAdmin,
  requireAdminAction,
} = useAdminState()

const selectedAccountId = ref<string>(adminState.accounts[0]?.id || 'staff-liu')

watch(
  () => adminState.accounts.map((a) => a.id),
  (ids) => {
    if (ids.length && !ids.includes(selectedAccountId.value)) {
      selectedAccountId.value = ids[0]
    }
  },
  { immediate: true }
)

const selectedAccount = computed(
  () => adminState.accounts.find((a) => a.id === selectedAccountId.value) || adminState.accounts[0]
)

// 仅唯一主管理员（刘刚 staff-liu）锁定最高权限，其余所有账号均支持直接使用角色权限或逐模块微调
const isPrimaryAdminLocked = computed(() => selectedAccount.value?.id === 'staff-liu')

function ensureStoredProfile(accountId: string): AccountPermissionProfile | null {
  const acc = adminState.accounts.find((a) => a.id === accountId)
  if (!acc) return null
  let prof = adminState.permissions.find((p) => p.accountId === acc.id)
  if (!prof) {
    prof = buildPermissionProfileForAccount(acc)
    adminState.permissions.push(prof)
  }
  return prof
}

function normalizeLevel3(list: Level3CategoryPerm[]): Level3CategoryPerm[] {
  return list.map((row) => ({
    ...row,
    canImport: typeof row.canImport === 'boolean' ? row.canImport : Boolean(row.canImportExport),
    canExport: typeof row.canExport === 'boolean' ? row.canExport : Boolean(row.canImportExport),
  }))
}

function cloneProfile(p: AccountPermissionProfile): AccountPermissionProfile {
  const copy = JSON.parse(JSON.stringify(p)) as AccountPermissionProfile
  copy.level3Perms = normalizeLevel3(copy.level3Perms)
  return copy
}

const draftProfile = ref<AccountPermissionProfile | null>(null)

function syncDraftFromSelected() {
  if (!selectedAccount.value) {
    draftProfile.value = null
    return
  }
  const stored = ensureStoredProfile(selectedAccount.value.id)
  draftProfile.value = stored ? cloneProfile(stored) : null
}

watch(
  () => [selectedAccountId.value, adminState.permissions.length],
  () => syncDraftFromSelected(),
  { immediate: true }
)

const canEditPerm = computed(() => isCurrentUserAdmin() && Boolean(draftProfile.value && !isPrimaryAdminLocked.value))

const isDirty = computed(() => {
  if (!selectedAccount.value || !draftProfile.value) return false
  const stored = adminState.permissions.find((p) => p.accountId === selectedAccount.value.id)
  if (!stored) return true
  return JSON.stringify(cloneProfile(stored)) !== JSON.stringify(draftProfile.value)
})

const scopeOptions: {
  key: DataVisibilityScope
  title: string
  desc: string
}[] = [
  {
    key: 'all_platform',
    title: '全平台全部数据',
    desc: '查看全公司所有部门线索、公司客户、公海池、黑名单与系统日志',
  },
  {
    key: 'department',
    title: '本部门数据 + 授权公海',
    desc: '查看本部门全部成员名下客户/线索与公海池',
  },
  {
    key: 'group',
    title: '本业务组数据 + 授权公海',
    desc: '组长级范围：查看本组跟进进度、逾期任务与授权公海',
  },
  {
    key: 'self_and_pool',
    title: '仅本人名下 + 授权公海',
    desc: '标准业务员范围：仅操作本人客户/线索，公海可配置联系方式脱敏',
  },
  {
    key: 'audit_only',
    title: '仅审批与风控资料',
    desc: '风控审核视角：侧重企业认证、背调与查重风控查阅',
  },
]

function onVisibilityScopeChange(nextScope: DataVisibilityScope) {
  if (!draftProfile.value || !canEditPerm.value) return
  draftProfile.value.visibilityScope = nextScope
  if (nextScope === 'all_platform') {
    draftProfile.value.maskUnclaimedPool = false
  } else if (nextScope === 'self_and_pool') {
    draftProfile.value.maskUnclaimedPool = true
  }
}

const liveMaskDemo = computed(() => {
  const prof = draftProfile.value
  const acc = selectedAccount.value
  const poolComp = store.state.companies.find((c) => !c.isBlacklisted && c.ownerName === null)
  const nonOwnedComp = store.state.companies.find((c) => !c.isBlacklisted && c.ownerName !== acc?.name)
  const comp = poolComp || nonOwnedComp || store.state.companies[0]
  const isPoolSample = Boolean(poolComp && comp?.id === poolComp.id)
  const contact = comp?.contacts?.[0]
  const rawEmail = contact?.email || 'leo.cruz@summitcopper.mx'
  const rawPhone = contact?.phone || '+52-81-5555-0199'

  const shouldMask = Boolean(
    prof &&
      !isPrimaryAdminLocked.value &&
      prof.visibilityScope !== 'all_platform' &&
      prof.maskUnclaimedPool
  )

  return {
    companyId: comp?.id || '',
    companyName: comp?.name || 'Summit Copper S.A. de C.V.',
    sampleKindLabel: isPoolSample ? '公海客户' : '非本人名下客户',
    shouldMask,
    emailDisplay: maskSensitiveText(rawEmail, shouldMask),
    phoneDisplay: maskSensitiveText(rawPhone, shouldMask),
  }
})

const columns = [
  ['canView', '查看'],
  ['canCreate', '新建'],
  ['canEdit', '编辑'],
  ['canDelete', '删除'],
  ['canImport', '导入'],
  ['canExport', '导出'],
  ['canAssign', '指派'],
] as const

type ColKey = (typeof columns)[number][0]

const moduleFilter = ref<string>('06-customers')
const search = ref('')

const visibleRows = computed(
  () =>
    draftProfile.value?.level3Perms.filter(
      (row) =>
        (!moduleFilter.value || row.moduleId === moduleFilter.value) &&
        (row.code + row.level2Name + row.level3Name).toLowerCase().includes(search.value.trim().toLowerCase())
    ) || []
)

function onCellChange(row: Level3CategoryPerm, key: ColKey) {
  if (key === 'canView' && !row.canView) {
    row.canCreate = false
    row.canEdit = false
    row.canDelete = false
    row.canImport = false
    row.canExport = false
    row.canAssign = false
  }
  row.canImportExport = Boolean(row.canImport || row.canExport)
}

function batchToggleVisibleModule(grantAll: boolean) {
  if (!canEditPerm.value) return
  visibleRows.value.forEach((row) => {
    row.canView = grantAll
    row.canCreate = grantAll
    row.canEdit = grantAll
    row.canDelete = grantAll
    row.canImport = grantAll
    row.canExport = grantAll
    row.canAssign = grantAll
    row.canImportExport = grantAll
  })
}

// ==================== 角色创建、编辑、删除与一键使用（仅管理员） ====================
const showRoleModal = ref(false)
const editingRoleId = ref<string | null>(null)
const roleModalModuleTab = ref<string>('06-customers')
const roleForm = reactive({
  name: '',
  desc: '',
  visibilityScope: 'self_and_pool' as DataVisibilityScope,
  maskUnclaimedPool: true,
  level3Perms: [] as Level3CategoryPerm[],
})

const roleModalVisibleRows = computed(() =>
  roleForm.level3Perms.filter((r) => !roleModalModuleTab.value || r.moduleId === roleModalModuleTab.value)
)

function openCreateRoleModal() {
  if (!requireAdminAction('创建角色')) return
  editingRoleId.value = null
  roleForm.name = ''
  roleForm.desc = ''
  roleForm.visibilityScope = 'self_and_pool'
  roleForm.maskUnclaimedPool = true
  roleForm.level3Perms = normalizeLevel3(buildRoleDefaultLevel3Perms('sales', false))
  roleModalModuleTab.value = '06-customers'
  showRoleModal.value = true
}

function openEditRoleModal(preset: RolePermissionPreset) {
  if (!requireAdminAction('编辑角色')) return
  if (preset.isBuiltIn) return
  editingRoleId.value = preset.id
  roleForm.name = preset.name
  roleForm.desc = preset.desc
  roleForm.visibilityScope = preset.visibilityScope
  roleForm.maskUnclaimedPool = preset.maskUnclaimedPool
  roleForm.level3Perms = normalizeLevel3(JSON.parse(JSON.stringify(preset.level3Perms)))
  roleModalModuleTab.value = '06-customers'
  showRoleModal.value = true
}

function batchToggleRoleModalRows(grantAll: boolean) {
  roleModalVisibleRows.value.forEach((row) => {
    row.canView = grantAll
    row.canCreate = grantAll
    row.canEdit = grantAll
    row.canDelete = grantAll
    row.canImport = grantAll
    row.canExport = grantAll
    row.canAssign = grantAll
    row.canImportExport = grantAll
  })
}

function confirmSaveRole() {
  if (!requireAdminAction('保存角色')) return
  const name = roleForm.name.trim()
  if (!name) {
    notifyToast('请填写角色名称', 'warning')
    return
  }
  if (
    adminState.rolePresets.some(
      (p) => p.id !== editingRoleId.value && p.name.toLowerCase() === name.toLowerCase()
    )
  ) {
    notifyToast('已存在同名角色，请使用其他角色名称', 'warning')
    return
  }

  roleForm.level3Perms.forEach((r) => {
    r.canImportExport = Boolean(r.canImport || r.canExport)
  })
  const clonedPerms = normalizeLevel3(JSON.parse(JSON.stringify(roleForm.level3Perms)))

  if (editingRoleId.value) {
    const target = adminState.rolePresets.find((p) => p.id === editingRoleId.value)
    if (!target) return
    target.name = name
    target.desc = roleForm.desc.trim() || `自定义角色「${name}」`
    target.visibilityScope = roleForm.visibilityScope
    target.maskUnclaimedPool = roleForm.maskUnclaimedPool
    target.level3Perms = clonedPerms
    appendAuditLog({
      actionCategory: '账号权限变更',
      actionType: '修改权限',
      targetEntity: '权限策略',
      targetLabel: `角色：${name}`,
      summary: `修改角色「${name}」的数据范围与模块权限配置`,
    })
    notifyToast(`已更新角色「${name}」！`)
  } else {
    const created: RolePermissionPreset = {
      id: `preset-role-${Date.now()}`,
      name,
      desc: roleForm.desc.trim() || `自定义角色「${name}」，可一键分配给任意成员使用`,
      isBuiltIn: false,
      baseRole: 'sales',
      visibilityScope: roleForm.visibilityScope,
      maskUnclaimedPool: roleForm.maskUnclaimedPool,
      level3Perms: clonedPerms,
    }
    adminState.rolePresets.push(created)
    appendAuditLog({
      actionCategory: '账号权限变更',
      actionType: '修改权限',
      targetEntity: '权限策略',
      targetLabel: `角色：${name}`,
      summary: `创建新角色「${name}」（启用 ${clonedPerms.filter((r) => r.canView).length} 个功能模块）`,
    })
    notifyToast(`已创建角色「${name}」！选中成员后点击「使用此角色权限」即可生效。`)
  }
  showRoleModal.value = false
}

function applyRolePreset(preset: RolePermissionPreset) {
  if (!requireAdminAction('为成员使用角色权限')) return
  const prof = draftProfile.value
  if (!prof) return
  if (isPrimaryAdminLocked.value) {
    notifyToast('主管理员账号（刘刚）默认锁定全平台最高权限！', 'warning')
    return
  }

  prof.visibilityScope = preset.visibilityScope
  prof.maskUnclaimedPool = preset.maskUnclaimedPool
  prof.level3Perms = normalizeLevel3(JSON.parse(JSON.stringify(preset.level3Perms)))
  prof.modules = syncModulesFromLevel3Perms(prof.modules, prof.level3Perms)

  notifyToast(`已为「${selectedAccount.value?.name}」载入角色「${preset.name}」的权限，点击【保存权限生效】即可落库！`, 'info')
}

function removeCustomPreset(preset: RolePermissionPreset) {
  if (!requireAdminAction('删除角色')) return
  if (preset.isBuiltIn) return
  adminState.rolePresets = adminState.rolePresets.filter((p) => p.id !== preset.id)
  appendAuditLog({
    actionCategory: '账号权限变更',
    actionType: '删除记录',
    targetLabel: `角色：${preset.name}`,
    summary: `删除自定义角色「${preset.name}」`,
  })
  notifyToast(`已删除角色「${preset.name}」`, 'info')
}

function deriveCompatibilityFlags(p: AccountPermissionProfile) {
  const l3 = p.level3Perms
  p.canImportData = l3.some((r) => r.canView && r.canImport)
  p.canExportData = l3.some((r) => r.canView && r.canExport)
  p.canDeleteRecord = l3.some((r) => r.canView && r.canDelete)
  p.canEditRecord = l3.some((r) => r.canView && r.canEdit)
  p.canAssignLead = l3.some((r) => r.moduleId === '05-leads' && r.canView && r.canAssign)
  p.canAssignCustomer = l3.some((r) => r.moduleId === '06-customers' && r.canView && r.canAssign)
  p.canBatchMarketing = l3.some((r) => r.code === '03-2-2' && r.canView && (r.canCreate || r.canEdit))
  p.canShareSegment = l3.some((r) => (r.code === '05-2-1' || r.code === '06-1-3') && r.canView && r.canAssign)
  p.canLiftBlacklist = l3.some((r) => r.code === '07-6-2' && r.canView && (r.canEdit || r.canDelete))
  p.canModifyPermissions = l3.some((r) => r.code === '07-2-3' && r.canView && r.canEdit)
}

function describeProfileSnapshot(p: AccountPermissionProfile): string {
  const enabledMods = p.modules.filter((m) => m.canView).length
  const enabledL3 = p.level3Perms.filter((r) => r.canView).length
  return `可见范围=${p.visibilityScope} · 公海脱敏=${p.maskUnclaimedPool ? '开启' : '关闭'} · 启用一级模块=${enabledMods}/7 · 启用子模块=${enabledL3}/${p.level3Perms.length}`
}

function saveAccountPermissions() {
  if (!requireAdminAction('修改账号权限')) return
  const draft = draftProfile.value
  const acc = selectedAccount.value
  if (!draft || !acc || !canEditPerm.value) return

  draft.level3Perms.forEach((r) => {
    r.canImportExport = Boolean(r.canImport || r.canExport)
  })
  draft.modules = syncModulesFromLevel3Perms(draft.modules, draft.level3Perms)
  deriveCompatibilityFlags(draft)

  const storedIdx = adminState.permissions.findIndex((p) => p.accountId === acc.id)
  const previous = storedIdx >= 0 ? cloneProfile(adminState.permissions[storedIdx]) : null
  const beforeSnap = previous ? describeProfileSnapshot(previous) : '初始默认配置'

  const changes = draft.level3Perms.flatMap((row) => {
    const old = previous?.level3Perms.find((item) => item.code === row.code)
    const changed = columns
      .filter(([key]) => Boolean(row[key]) !== Boolean(old?.[key]))
      .map(([key, label]) => (row[key] ? '+' : '−') + label)
    return changed.length ? [`${row.level3Name}(${changed.join('/')})`] : []
  })

  draft.updatedAt = formatNowTimestamp()
  draft.updatedBy = store.currentUser.value.name
  const committed = cloneProfile(draft)

  if (storedIdx >= 0) {
    adminState.permissions[storedIdx] = committed
  } else {
    adminState.permissions.push(committed)
  }
  draftProfile.value = cloneProfile(committed)

  const enabledModCount = committed.modules.filter((m) => m.canView).length
  const afterSnap = describeProfileSnapshot(committed)

  appendAuditLog({
    moduleCode: '07 平台管理',
    actionCategory: '账号权限变更',
    actionType: '修改权限',
    targetEntity: '权限策略',
    riskLevel: 'sensitive',
    targetLabel: `${committed.accountName} (${acc.roleLabel})`,
    summary: `更新账号「${committed.accountName}」可见范围与各模块权限${changes.length ? '：' + changes.slice(0, 6).join('；') : ''}`,
    beforeSnapshot: beforeSnap,
    afterSnapshot: afterSnap,
  })

  store.pushBusEvent(
    '07 平台管理',
    '01~07 全模块权限网关',
    store.currentUser.value.name,
    `更新账号「${committed.accountName}」模块权限（启用 ${enabledModCount} 个一级模块）`
  )

  notifyToast(`已保存账号「${committed.accountName}」的权限配置并写入系统日志！`)
}

useModalEsc([
  () => {
    if (showRoleModal.value) {
      showRoleModal.value = false
      return true
    }
    return false
  },
])
</script>

<template>
  <div class="perm-container-root">
    <div v-if="!isCurrentUserAdmin()" class="readonly-guard-bar">
      <Lock :size="15" />
      <span>
        当前视角为 <strong>{{ store.currentUser.value.name }}（{{ store.currentUser.value.roleLabel }}）</strong>，处于只读查阅模式；创建角色与调整成员权限仅限管理员操作。
      </span>
    </div>

    <div class="perm-layout">
      <!-- 左侧单账号选择器 -->
      <aside class="crm-card account-list-panel">
        <div class="alp-head">
          <h3>选择成员账号</h3>
          <p>选中任意成员后，可直接点击使用某个角色的权限，也可逐模块独立微调</p>
        </div>

        <div class="account-items">
          <button
            v-for="acc in adminState.accounts"
            :key="acc.id"
            type="button"
            class="acc-select-item"
            :class="{ active: acc.id === selectedAccountId }"
            @click="selectedAccountId = acc.id"
          >
            <div class="asi-top">
              <strong>{{ acc.name }}</strong>
              <span v-if="acc.id === 'staff-liu'" class="crm-badge crm-badge-brand">
                <Crown :size="11" />
                主管理员
              </span>
              <span v-else class="role-mini">{{ acc.roleLabel }}</span>
            </div>
            <div class="asi-sub">
              <span>{{ acc.department }}</span>
            </div>
          </button>
        </div>
      </aside>

      <!-- 右侧单账号权限矩阵详情 -->
      <div v-if="draftProfile && selectedAccount" class="perm-detail-panel">
        <!-- 顶部操作头 -->
        <section class="crm-card detail-header-card">
          <div class="dh-left">
            <div class="dh-title-line">
              <h3>{{ selectedAccount.name }} 的模块权限配置</h3>
              <span v-if="isPrimaryAdminLocked" class="crm-badge crm-badge-brand">
                <Lock :size="12" />
                主管理员默认锁定全平台最高权限
              </span>
              <span v-else class="crm-badge crm-badge-info">
                {{ selectedAccount.department }} · {{ selectedAccount.roleLabel }}
              </span>
              <span v-if="isDirty" class="crm-badge crm-badge-warning">有未保存修改</span>
            </div>
            <p class="dh-meta tabular-nums">
              上次更新：{{ draftProfile.updatedAt }} · 操作人：{{ draftProfile.updatedBy }}
            </p>
          </div>

          <div class="dh-actions">
            <button
              v-if="isDirty"
              type="button"
              class="crm-btn crm-btn-outline crm-btn-sm"
              @click="syncDraftFromSelected"
            >
              撤销改动
            </button>

            <button
              type="button"
              class="crm-btn crm-btn-primary"
              :disabled="!canEditPerm"
              @click="saveAccountPermissions"
            >
              <Save :size="15" />
              保存权限生效
            </button>
          </div>
        </section>

        <!-- 区块 1：角色预设管理（管理员独立创建角色，选中某人后一键使用该角色权限） -->
        <section class="crm-card perm-block">
          <div class="pb-head">
            <h4>
              <ShieldCheck :size="16" />
              1. 角色预设（管理员创建角色，选中成员可直接点击使用）
            </h4>
            <button
              v-if="isCurrentUserAdmin()"
              type="button"
              class="crm-btn crm-btn-primary crm-btn-sm"
              @click="openCreateRoleModal"
            >
              <Plus :size="14" />
              创建角色
            </button>
            <span v-else class="crm-badge crm-badge-neutral">仅管理员可管理角色</span>
          </div>

          <div class="preset-cards-grid">
            <div
              v-for="preset in adminState.rolePresets"
              :key="preset.id"
              class="preset-card"
            >
              <div class="pc-top">
                <div class="pc-name-wrap">
                  <strong>{{ preset.name }}</strong>
                  <span v-if="preset.isBuiltIn" class="pc-builtin">内置</span>
                </div>
                <div v-if="isCurrentUserAdmin()" class="pc-acts">
                  <button
                    type="button"
                    class="crm-btn crm-btn-soft crm-btn-sm"
                    :disabled="!canEditPerm"
                    @click="applyRolePreset(preset)"
                  >
                    使用此角色权限
                  </button>
                  <button
                    v-if="!preset.isBuiltIn"
                    type="button"
                    class="icon-act-btn"
                    title="编辑角色权限"
                    @click="openEditRoleModal(preset)"
                  >
                    <Edit3 :size="13" />
                  </button>
                  <button
                    v-if="!preset.isBuiltIn"
                    type="button"
                    class="icon-del-btn"
                    title="删除角色"
                    @click="removeCustomPreset(preset)"
                  >
                    <Trash2 :size="13" />
                  </button>
                </div>
              </div>
              <p>{{ preset.desc }}</p>
            </div>
          </div>
        </section>

        <!-- 区块 2：账号数据可见范围与公海脱敏 -->
        <section class="crm-card perm-block">
          <div class="pb-head">
            <h4>
              <Eye :size="16" />
              2. 数据可见范围与公海脱敏设置
            </h4>
            <label class="mask-toggle">
              <input
                v-model="draftProfile.maskUnclaimedPool"
                type="checkbox"
                :disabled="!canEditPerm || draftProfile.visibilityScope === 'all_platform'"
              />
              <span>未认领公海 / 非本人客户联系方式强制脱敏</span>
            </label>
          </div>

          <div class="scope-grid">
            <label
              v-for="sc in scopeOptions"
              :key="sc.key"
              class="scope-card"
              :class="{
                active: draftProfile.visibilityScope === sc.key,
                disabled: !canEditPerm,
              }"
            >
              <input
                type="radio"
                name="visibility-scope"
                :value="sc.key"
                :checked="draftProfile.visibilityScope === sc.key"
                :disabled="!canEditPerm"
                @change="onVisibilityScopeChange(sc.key)"
              />
              <div>
                <strong>{{ sc.title }}</strong>
                <p>{{ sc.desc }}</p>
              </div>
            </label>
          </div>

          <div class="mask-demo-bar">
            <div class="mdb-left">
              <component :is="liveMaskDemo.shouldMask ? EyeOff : Eye" :size="15" />
              <span>
                <strong>{{ selectedAccount.name }}</strong> 查看{{ liveMaskDemo.sampleKindLabel }}
                <button
                  type="button"
                  class="inline-company-link"
                  @click="liveMaskDemo.companyId && store.openCompanyDrawer(liveMaskDemo.companyId)"
                >
                  {{ liveMaskDemo.companyName }}
                </button>
                实时预览：
              </span>
            </div>
            <div class="mdb-right tabular-nums">
              <span class="crm-badge" :class="liveMaskDemo.shouldMask ? 'crm-badge-warning' : 'crm-badge-teal'">
                {{ liveMaskDemo.shouldMask ? '已自动脱敏' : '明文可见' }}
              </span>
              <code>邮箱：{{ liveMaskDemo.emailDisplay }}</code>
              <code>电话：{{ liveMaskDemo.phoneDisplay }}</code>
            </div>
          </div>
        </section>

        <!-- 区块 3：按一级分类向下的不同模块细粒度权限 -->
        <section class="crm-card perm-block">
          <div class="category-tools">
            <h4>
              <CheckSquare :size="16" />
              3. 各一级分类及下属模块权限（查看 / 新建 / 编辑 / 删除 / 导入 / 导出 / 指派）
            </h4>
            <div class="cat-right-tools">
              <input class="crm-input search-l3" v-model="search" placeholder="搜索模块或功能名称..." />
              <button
                type="button"
                class="crm-btn crm-btn-outline crm-btn-sm"
                :disabled="!canEditPerm"
                @click="batchToggleVisibleModule(true)"
              >
                本页全开
              </button>
              <button
                type="button"
                class="crm-btn crm-btn-outline crm-btn-sm"
                :disabled="!canEditPerm"
                @click="batchToggleVisibleModule(false)"
              >
                本页全关
              </button>
            </div>
          </div>

          <div class="l1-tabs-bar">
            <button
              type="button"
              class="l1-tab-btn"
              :class="{ active: moduleFilter === '' }"
              @click="moduleFilter = ''"
            >
              全部模块 ({{ draftProfile.level3Perms.length }})
            </button>
            <button
              v-for="mod in draftProfile.modules"
              :key="mod.moduleId"
              type="button"
              class="l1-tab-btn"
              :class="{ active: moduleFilter === mod.moduleId }"
              @click="moduleFilter = mod.moduleId"
            >
              {{ mod.moduleName }}
              <span class="l1-cnt tabular-nums">
                {{ draftProfile.level3Perms.filter((r) => r.moduleId === mod.moduleId && r.canView).length }}/{{ draftProfile.level3Perms.filter((r) => r.moduleId === mod.moduleId).length }}
              </span>
            </button>
          </div>

          <p class="cat-hint">
            所有查看、新建、编辑、删除、导入、导出及指派权限均直接按一级分类下各模块独立控制；关闭某模块的「查看」权限时，将自动同步取消该模块其余操作权限。
          </p>

          <div class="crm-table-wrap">
            <table class="crm-table categories">
              <thead>
                <tr>
                  <th>二级分类 / 模块功能</th>
                  <th v-for="[key, label] in columns" :key="key">{{ label }}</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="row in visibleRows" :key="row.code">
                  <td>
                    <small>{{ row.code }} · {{ row.level2Name }}</small>
                    <strong>{{ row.level3Name }}</strong>
                  </td>
                  <td v-for="[key, label] in columns" :key="key">
                    <input
                      type="checkbox"
                      :aria-label="row.level3Name + ' ' + label"
                      v-model="row[key]"
                      :disabled="!canEditPerm || (key !== 'canView' && !row.canView)"
                      @change="onCellChange(row, key)"
                    />
                  </td>
                </tr>
                <tr v-if="!visibleRows.length">
                  <td colspan="8" style="text-align: center; color: #78716C; padding: 20px">没有匹配的模块功能</td>
                </tr>
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </div>

    <!-- 弹窗：管理员独立创建 / 编辑角色及配置该角色全部模块权限 -->
    <div v-if="showRoleModal" class="modal-backdrop" @click.self="showRoleModal = false">
      <div class="crm-card modal-card modal-role-wide" role="dialog" aria-modal="true" aria-label="创建角色权限">
        <button type="button" class="crm-btn crm-btn-outline crm-btn-sm close-modal" @click="showRoleModal = false">
          <X :size="14" />
        </button>
        <div class="modal-head">
          <h3>{{ editingRoleId ? '编辑角色权限' : '创建新角色' }}</h3>
          <p>为该角色独立配置数据可见范围与 01~07 各模块权限；创建完成后，选中任意成员即可一键使用此角色权限。</p>
        </div>

        <div class="role-modal-body">
          <div class="rm-top-grid">
            <label class="field-item">
              <span>角色名称 *</span>
              <input v-model="roleForm.name" class="crm-input" placeholder="如：国际业务主管 / 外贸业务员 / 财务专员" />
            </label>
            <label class="field-item">
              <span>数据可见范围 *</span>
              <select v-model="roleForm.visibilityScope" class="crm-select">
                <option v-for="sc in scopeOptions" :key="sc.key" :value="sc.key">{{ sc.title }}</option>
              </select>
            </label>
            <label class="field-item span-2">
              <span>角色说明</span>
              <input v-model="roleForm.desc" class="crm-input" placeholder="简述该角色的业务职责与权限范围..." />
            </label>
            <label class="mask-toggle span-2">
              <input v-model="roleForm.maskUnclaimedPool" type="checkbox" :disabled="roleForm.visibilityScope === 'all_platform'" />
              <span>该角色查看未认领公海 / 非本人客户联系方式时自动脱敏</span>
            </label>
          </div>

          <div class="rm-mod-bar">
            <div class="l1-tabs-bar" style="margin-bottom: 0">
              <button
                v-for="m in MODULE_LIST"
                :key="m.id"
                type="button"
                class="l1-tab-btn"
                :class="{ active: roleModalModuleTab === m.id }"
                @click="roleModalModuleTab = m.id"
              >
                {{ m.name }}
                <span class="l1-cnt tabular-nums">
                  {{ roleForm.level3Perms.filter((r) => r.moduleId === m.id && r.canView).length }}/{{ roleForm.level3Perms.filter((r) => r.moduleId === m.id).length }}
                </span>
              </button>
            </div>
            <div style="display: flex; gap: 6px; flex-shrink: 0">
              <button type="button" class="crm-btn crm-btn-outline crm-btn-sm" @click="batchToggleRoleModalRows(true)">本模块全开</button>
              <button type="button" class="crm-btn crm-btn-outline crm-btn-sm" @click="batchToggleRoleModalRows(false)">本模块全关</button>
            </div>
          </div>

          <div class="crm-table-wrap rm-table-box">
            <table class="crm-table categories">
              <thead>
                <tr>
                  <th>二级分类 / 模块功能</th>
                  <th v-for="[key, label] in columns" :key="key">{{ label }}</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="row in roleModalVisibleRows" :key="row.code">
                  <td>
                    <small>{{ row.code }} · {{ row.level2Name }}</small>
                    <strong>{{ row.level3Name }}</strong>
                  </td>
                  <td v-for="[key, label] in columns" :key="key">
                    <input
                      type="checkbox"
                      :aria-label="row.level3Name + ' ' + label"
                      v-model="row[key]"
                      :disabled="key !== 'canView' && !row.canView"
                      @change="onCellChange(row, key)"
                    />
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>

        <div class="modal-foot">
          <button type="button" class="crm-btn crm-btn-outline" @click="showRoleModal = false">取消</button>
          <button type="button" class="crm-btn crm-btn-primary" @click="confirmSaveRole">
            {{ editingRoleId ? '保存角色修改' : '确认创建角色' }}
          </button>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.perm-container-root { display: flex; flex-direction: column; gap: 14px; }
.readonly-guard-bar {
  display: flex; align-items: center; gap: 9px; padding: 10px 14px; border-radius: 9px;
  background: var(--crm-warning-soft); border: 1px solid #eed7ae; color: var(--crm-warning); font-size: 12.5px;
}
.perm-layout { display: grid; grid-template-columns: 230px minmax(0, 1fr); gap: 16px; align-items: start; }
.account-list-panel { padding: 16px; position: sticky; top: 16px; }
.alp-head h3 { font-size: 14.5px; color: #1C1917; }
.alp-head p { margin-top: 4px; font-size: 12px; color: #78716C; line-height: 1.5; }
.account-items { margin-top: 12px; display: flex; flex-direction: column; gap: 6px; }
.acc-select-item {
  width: 100%; text-align: left; padding: 10px 11px; border-radius: 9px;
  border: 1px solid #EAE6DF; background: #FAF9F6; cursor: pointer; transition: all 0.14s;
}
.acc-select-item:hover { border-color: #D6D3CD; background: #F5F2EC; }
.acc-select-item.active { border-color: var(--crm-brand); background: #FFF5EC; }
.asi-top { display: flex; align-items: center; justify-content: space-between; gap: 6px; }
.asi-top strong { font-size: 13.5px; color: #1C1917; }
.role-mini { font-size: 11px; color: #78716C; }
.asi-sub { margin-top: 3px; font-size: 11.5px; color: #78716C; }

.perm-detail-panel { display: flex; flex-direction: column; gap: 14px; min-width: 0; }
.detail-header-card {
  padding: 16px 20px; display: flex; align-items: center; justify-content: space-between; gap: 14px; flex-wrap: wrap;
}
.dh-title-line { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
.dh-title-line h3 { font-size: 15.5px; color: #1C1917; }
.dh-meta { margin-top: 4px; font-size: 12px; color: #78716C; }
.dh-actions { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }

.perm-block { padding: 18px 20px; }
.pb-head { display: flex; align-items: center; justify-content: space-between; gap: 12px; flex-wrap: wrap; margin-bottom: 12px; }
.pb-head h4, .category-tools h4 { display: flex; align-items: center; gap: 7px; font-size: 14.5px; color: #1C1917; }
.mask-toggle { display: inline-flex; align-items: center; gap: 6px; font-size: 12.5px; color: #57534E; cursor: pointer; }

.preset-cards-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(260px, 1fr)); gap: 10px; }
.preset-card {
  padding: 12px 14px; border-radius: 9px; border: 1px solid #EAE6DF; background: #FAF9F6;
  display: flex; flex-direction: column; gap: 6px;
}
.pc-top { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
.pc-name-wrap { display: inline-flex; align-items: center; gap: 6px; }
.pc-name-wrap strong { font-size: 13.5px; color: #1C1917; }
.pc-builtin { font-size: 10.5px; padding: 1px 6px; border-radius: 4px; background: #F2EFEA; color: #78716C; }
.pc-acts { display: flex; align-items: center; gap: 4px; }
.preset-card p { font-size: 12px; color: #78716C; line-height: 1.5; }
.icon-act-btn, .icon-del-btn { border: 0; background: none; color: #78716C; cursor: pointer; padding: 4px; border-radius: 5px; }
.icon-act-btn:hover { background: #F3EDE6; color: #1C1917; }
.icon-del-btn:hover { background: var(--crm-danger-soft); color: var(--crm-danger); }

.scope-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(220px, 1fr)); gap: 10px; }
.scope-card {
  display: flex; align-items: flex-start; gap: 8px; padding: 11px 12px; border-radius: 9px;
  border: 1px solid #EAE6DF; background: #FAF9F6; cursor: pointer;
}
.scope-card.active { border-color: var(--crm-brand); background: #FFF5EC; }
.scope-card.disabled { opacity: 0.72; cursor: not-allowed; }
.scope-card strong { display: block; font-size: 13px; color: #1C1917; }
.scope-card p { margin-top: 3px; font-size: 11.5px; color: #78716C; line-height: 1.45; }

.mask-demo-bar {
  margin-top: 12px; padding: 10px 14px; border-radius: 9px; background: #F5F2EC; border: 1px solid #E5E0D8;
  display: flex; align-items: center; justify-content: space-between; gap: 10px; flex-wrap: wrap; font-size: 12px;
}
.mdb-left, .mdb-right { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
.mdb-right code { padding: 2px 6px; border-radius: 4px; background: #fff; border: 1px solid #E5E0D8; font-size: 11.5px; }
.inline-company-link { border: 0; background: none; padding: 0; color: #D95C12; font-weight: 600; cursor: pointer; text-decoration: underline; }

.category-tools { display: flex; align-items: center; justify-content: space-between; gap: 12px; flex-wrap: wrap; margin-bottom: 12px; }
.cat-right-tools { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
.search-l3 { width: 200px; height: 32px; }

.l1-tabs-bar { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; margin-bottom: 10px; }
.l1-tab-btn {
  display: inline-flex; align-items: center; gap: 5px; padding: 6px 10px; border-radius: 8px;
  border: 1px solid #E5E0D8; background: #FAF9F6; color: #57534E; font-size: 12px; cursor: pointer;
}
.l1-tab-btn:hover { background: #F3EDE6; color: #1C1917; }
.l1-tab-btn.active { background: #FFF5EC; border-color: var(--crm-brand); color: #C25311; font-weight: 600; }
.l1-cnt { font-size: 11px; padding: 1px 5px; border-radius: 99px; background: rgba(0, 0, 0, 0.06); }

.cat-hint { font-size: 12px; color: #78716C; margin-bottom: 12px; }
.categories td small { display: block; font-size: 11px; color: #78716C; }
.categories td strong { font-size: 13px; color: #1C1917; font-weight: 500; }
.categories th:not(:first-child), .categories td:not(:first-child) { text-align: center; width: 62px; }
.categories input[type='checkbox'] { width: 15px; height: 15px; accent-color: var(--crm-brand); cursor: pointer; }

.modal-backdrop { position: fixed; inset: 0; z-index: 95; background: var(--crm-overlay); display: flex; align-items: center; justify-content: center; padding: 20px; }
.modal-card { position: relative; width: min(500px, 100%); padding: 22px 24px; }
.modal-role-wide { width: min(860px, 100%); max-height: 90vh; display: flex; flex-direction: column; }
.close-modal { position: absolute; right: 16px; top: 16px; }
.modal-head h3 { font-size: 16px; color: #1C1917; }
.modal-head p { margin-top: 4px; font-size: 12.5px; color: #78716C; }
.role-modal-body { margin: 14px 0; display: flex; flex-direction: column; gap: 14px; overflow-y: auto; flex: 1; padding-right: 4px; }
.rm-top-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px; }
.rm-top-grid .span-2 { grid-column: 1 / -1; }
.rm-mod-bar { display: flex; align-items: center; justify-content: space-between; gap: 10px; flex-wrap: wrap; }
.rm-table-box { max-height: 290px; overflow-y: auto; }
.field-item { display: flex; flex-direction: column; gap: 6px; font-size: 12.5px; color: #57534E; }
.modal-foot { display: flex; justify-content: flex-end; gap: 8px; padding-top: 6px; border-top: 1px solid #EFECE6; }

@media (max-width: 960px) {
  .perm-layout { grid-template-columns: minmax(0, 1fr); }
  .account-list-panel { position: static; }
  .rm-top-grid { grid-template-columns: minmax(0, 1fr); }
}
</style>
