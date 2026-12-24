<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import {
  AlertTriangle,
  CheckSquare,
  Crown,
  Eye,
  EyeOff,
  Lock,
  RotateCcw,
  Save,
  ShieldCheck,
  Sliders,
} from 'lucide-vue-next'
import type { UserRole } from '../../../shared/types'
import {
  formatNowTimestamp,
  maskSensitiveText,
  notifyToast,
  useCrmStore,
} from '../../../shared/crmSharedStore'
import type {
  AccountPermissionProfile,
  DataVisibilityScope,
  ModuleGranularPerm,
} from '../adminTypes'
import { useAdminState } from '../useAdminState'

const store = useCrmStore()
const {
  adminState,
  appendAuditLog,
  buildPermissionProfileForAccount,
  buildRoleDefaultModules,
  isCurrentUserAdmin,
  requireAdminAction,
} = useAdminState()

const selectedAccountId = ref<string>(adminState.accounts[0]?.id || 'staff-liu')

// 当账号被删除或重置时，自动回退选中首个合法账号，杜绝悬空 ID
watch(
  () => adminState.accounts.map((a) => a.id),
  (ids) => {
    if (ids.length && !ids.includes(selectedAccountId.value)) {
      selectedAccountId.value = ids[0]
    }
  },
  { immediate: true }
)

const selectedAccount = computed(() =>
  adminState.accounts.find((a) => a.id === selectedAccountId.value) || adminState.accounts[0]
)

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

function cloneProfile(p: AccountPermissionProfile): AccountPermissionProfile {
  return JSON.parse(JSON.stringify(p)) as AccountPermissionProfile
}

// 草稿隔离模式：所有界面勾选均作用于 draftProfile，非管理员或未点【保存权限生效】绝不静默篡改持久化状态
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

const canEditPerm = computed(() => isCurrentUserAdmin() && Boolean(draftProfile.value && !draftProfile.value.isSuperAdmin))

const isDirty = computed(() => {
  if (!selectedAccount.value || !draftProfile.value) return false
  const stored = adminState.permissions.find((p) => p.accountId === selectedAccount.value.id)
  if (!stored) return true
  return JSON.stringify(stored) !== JSON.stringify(draftProfile.value)
})

const scopeOptions: {
  key: DataVisibilityScope
  title: string
  desc: string
}[] = [
  {
    key: 'all_platform',
    title: '全平台全部数据（最高权限）',
    desc: '查看全公司所有部门线索、公司客户、公海池、黑名单与系统审计日志',
  },
  {
    key: 'department',
    title: '本部门数据 + 授权公海',
    desc: '查看本部门全部成员名下客户/线索与公海池，默认免除同部门联系方式脱敏',
  },
  {
    key: 'group',
    title: '本业务组数据 + 授权公海',
    desc: '组长级范围：查看所在业务小组成员跟进进度、逾期任务与授权公海',
  },
  {
    key: 'self_and_pool',
    title: '仅本人名下 + 授权公海（公海脱敏）',
    desc: '标准业务员范围：仅操作本人客户/线索；公海及他人名下联系方式强制脱敏保护',
  },
  {
    key: 'audit_only',
    title: '仅审批资料查阅（禁止认领与外联）',
    desc: '风控审核岗专属：仅核验企业认证与店铺审核资料，严禁认领线索/客户或群发邮件',
  },
]

function onVisibilityScopeChange(nextScope: DataVisibilityScope) {
  if (!draftProfile.value) return
  draftProfile.value.visibilityScope = nextScope
  if (nextScope === 'all_platform') {
    draftProfile.value.maskUnclaimedPool = false
  } else if (nextScope === 'self_and_pool') {
    draftProfile.value.maskUnclaimedPool = true
  }
}

const globalPermKeys = [
  { key: 'canImportData', label: '数据批量导入', tag: '导入' },
  { key: 'canExportData', label: '数据列表导出', tag: '高敏留痕' },
  { key: 'canEditRecord', label: '档案编辑修改', tag: '写权限' },
  { key: 'canDeleteRecord', label: '档案物理删除', tag: '高危管控' },
  { key: 'canAssignLead', label: '05 线索指派/转交', tag: '调配' },
  { key: 'canAssignCustomer', label: '06 客户指派/转交', tag: '调配' },
  { key: 'canBatchMarketing', label: '客群批量营销发信', tag: '外联' },
  { key: 'canShareSegment', label: '客群跨团队共享', tag: '协同' },
  { key: 'canLiftBlacklist', label: '解除黑名单禁联', tag: '仅管理员' },
  { key: 'canModifyPermissions', label: '修改账号与模块权限', tag: '最高权限' },
] as const

// 联动 store 真实公海/非本人公司演示脱敏规则，精准响应当前草稿可见范围与脱敏开关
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
      !prof.isSuperAdmin &&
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

// 全面审核岗合规冲突检测（规划稿 P14）
const auditorComplianceWarning = computed(() => {
  const prof = draftProfile.value
  if (!prof || selectedAccount.value?.role !== 'auditor') return ''
  const hasGlobalViolation =
    prof.visibilityScope !== 'audit_only' ||
    prof.canImportData ||
    prof.canModifyPermissions ||
    prof.canShareSegment ||
    prof.canLiftBlacklist ||
    prof.canExportData ||
    prof.canEditRecord ||
    prof.canDeleteRecord ||
    prof.canAssignLead ||
    prof.canAssignCustomer ||
    prof.canBatchMarketing
  const hasModuleViolation = prof.modules.some(
    (m) =>
      m.canView &&
      (m.canCreate || m.canEdit || m.canDelete || m.canImport || m.canExport || m.canAssign || m.canSpecial)
  )
  if (hasGlobalViolation || hasModuleViolation) {
    return '合规预警（规划稿 P14）：当前账号为【审核专员】，规范要求审核岗只看审批资料且禁止认领线索/客户、导出或发起外联营销，建议点击套用「审核岗隔离」模板。'
  }
  return ''
})

function onModuleViewToggle(mod: ModuleGranularPerm) {
  if (!mod.canView) {
    mod.canCreate = false
    mod.canEdit = false
    mod.canDelete = false
    mod.canImport = false
    mod.canExport = false
    mod.canAssign = false
    mod.canSpecial = false
  }
}

function applyPresetTemplate(preset: 'super_admin' | 'manager' | 'sales' | 'auditor') {
  if (!requireAdminAction('套用账号权限模板')) return
  const prof = draftProfile.value
  if (!prof) return
  if (prof.isSuperAdmin && preset !== 'super_admin') {
    notifyToast('最高管理员账号默认锁定最高全权，防止系统无人可管！如需定制普通权限请选择其他员工账号。', 'warning')
    return
  }

  const roleMap: Record<typeof preset, UserRole> = {
    super_admin: 'admin',
    manager: 'manager',
    sales: 'sales',
    auditor: 'auditor',
  }

  prof.modules = buildRoleDefaultModules(roleMap[preset], preset === 'super_admin')

  if (preset === 'super_admin') {
    prof.visibilityScope = 'all_platform'
    prof.maskUnclaimedPool = false
    prof.canImportData = true
    prof.canExportData = true
    prof.canDeleteRecord = true
    prof.canEditRecord = true
    prof.canAssignLead = true
    prof.canAssignCustomer = true
    prof.canBatchMarketing = true
    prof.canShareSegment = true
    prof.canLiftBlacklist = true
    prof.canModifyPermissions = true
  } else if (preset === 'manager') {
    prof.visibilityScope = 'department'
    prof.maskUnclaimedPool = false
    prof.canImportData = true
    prof.canExportData = true
    prof.canDeleteRecord = false
    prof.canEditRecord = true
    prof.canAssignLead = true
    prof.canAssignCustomer = true
    prof.canBatchMarketing = true
    prof.canShareSegment = true
    prof.canLiftBlacklist = false
    prof.canModifyPermissions = false
  } else if (preset === 'auditor') {
    prof.visibilityScope = 'audit_only'
    prof.maskUnclaimedPool = false
    prof.canImportData = false
    prof.canExportData = false
    prof.canDeleteRecord = false
    prof.canEditRecord = false
    prof.canAssignLead = false
    prof.canAssignCustomer = false
    prof.canBatchMarketing = false
    prof.canShareSegment = false
    prof.canLiftBlacklist = false
    prof.canModifyPermissions = false
  } else {
    prof.visibilityScope = 'self_and_pool'
    prof.maskUnclaimedPool = true
    prof.canImportData = true
    prof.canExportData = false
    prof.canDeleteRecord = false
    prof.canEditRecord = true
    prof.canAssignLead = false
    prof.canAssignCustomer = false
    prof.canBatchMarketing = true
    prof.canShareSegment = false
    prof.canLiftBlacklist = false
    prof.canModifyPermissions = false
  }

  notifyToast(`已载入预设模板至编辑草稿，点击右上角【保存权限生效】即可正式落库留痕！`, 'info')
}

function toggleModuleFullRow(mod: ModuleGranularPerm, enableAll: boolean) {
  if (!requireAdminAction('修改模块级权限')) return
  if (draftProfile.value?.isSuperAdmin && !enableAll) {
    notifyToast('最高管理员核心模块权限受系统锁保护', 'warning')
    return
  }
  mod.canView = enableAll
  mod.canCreate = enableAll
  mod.canEdit = enableAll
  mod.canDelete = enableAll
  mod.canImport = enableAll
  mod.canExport = enableAll
  mod.canAssign = enableAll
  mod.canSpecial = enableAll
}

function describeProfileSnapshot(p: AccountPermissionProfile): string {
  const enabledMods = p.modules.filter((m) => m.canView).length
  return `可见范围=${p.visibilityScope} · 公海脱敏=${p.maskUnclaimedPool ? '开启' : '免脱敏'} · 启用模块=${enabledMods}/7 · 导出=${p.canExportData ? '允许' : '禁止'} · 删除=${p.canDeleteRecord ? '允许' : '禁止'} · 指派=${p.canAssignCustomer ? '允许' : '禁止'}`
}

function saveAccountPermissions() {
  if (!requireAdminAction('修改他人账号权限')) return
  const draft = draftProfile.value
  const acc = selectedAccount.value
  if (!draft || !acc) return
  if (auditorComplianceWarning.value) {
    notifyToast('审核岗仅能查阅审批资料，请先套用审核岗隔离模板。', 'warning')
    return
  }

  const storedIdx = adminState.permissions.findIndex((p) => p.accountId === acc.id)
  const beforeSnap = storedIdx >= 0 ? describeProfileSnapshot(adminState.permissions[storedIdx]) : '初始默认配置'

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
    riskLevel: 'sensitive',
    targetLabel: `${committed.accountName} (${acc.roleLabel})`,
    summary: `单独保存账号「${committed.accountName}」的数据可见范围与 01~07 模块细粒度权限矩阵`,
    beforeSnapshot: beforeSnap,
    afterSnapshot: afterSnap,
  })

  store.pushBusEvent(
    '07 平台管理',
    '01~07 全模块权限网关',
    store.currentUser.value.name,
    `更新账号「${committed.accountName}」独立可见范围与功能模块权限（启用 ${enabledModCount} 个模块）`
  )

  notifyToast(`已保存账号「${committed.accountName}」的专属可见范围与 7 大功能模块权限配置并写入审计日志！`)
}
</script>

<template>
  <div class="perm-container-root">
    <!-- 非管理员只读保护提示 -->
    <div v-if="!isCurrentUserAdmin()" class="readonly-guard-bar">
      <Lock :size="15" />
      <span>
        当前视角为 <strong>{{ store.currentUser.value.name }}（{{ store.currentUser.value.roleLabel }}）</strong>，处于只读查阅模式；修改账号可见范围与功能模块权限须切换至系统最高管理员（刘刚）视角。
      </span>
    </div>

    <div class="perm-layout">
      <!-- 左侧单账号选择器 -->
      <aside class="crm-card account-list-panel">
        <div class="alp-head">
          <h3>按单个账号独立配置</h3>
          <p>选择任意员工单独定制可见范围与每个模块的读写指派权限</p>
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
              <span v-if="acc.isSuperAdmin" class="crm-badge crm-badge-brand">
                <Crown :size="11" />
                最高权限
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
              <h3>{{ selectedAccount.name }} 的专属权限策略</h3>
              <span v-if="draftProfile.isSuperAdmin" class="crm-badge crm-badge-brand">
                <Lock :size="12" />
                管理员账号拥有全平台最高权限
              </span>
              <span v-else class="crm-badge crm-badge-info">
                {{ selectedAccount.department }} · {{ selectedAccount.roleLabel }}
              </span>
              <span v-if="isDirty" class="crm-badge crm-badge-warning">有未保存修改</span>
            </div>
            <p class="dh-meta tabular-nums">
              上次授权更新：{{ draftProfile.updatedAt }} · 授权人：{{ draftProfile.updatedBy }}
            </p>
          </div>

          <div class="dh-actions">
            <div class="preset-group">
              <span class="preset-label">快捷基准：</span>
              <button
                class="crm-btn crm-btn-outline crm-btn-sm"
                :disabled="!canEditPerm"
                @click="applyPresetTemplate('super_admin')"
              >
                管理员全权
              </button>
              <button
                class="crm-btn crm-btn-outline crm-btn-sm"
                :disabled="!canEditPerm"
                @click="applyPresetTemplate('manager')"
              >
                组长模板
              </button>
              <button
                class="crm-btn crm-btn-outline crm-btn-sm"
                :disabled="!canEditPerm"
                @click="applyPresetTemplate('sales')"
              >
                业务员模板
              </button>
              <button
                class="crm-btn crm-btn-outline crm-btn-sm"
                :disabled="!canEditPerm"
                @click="applyPresetTemplate('auditor')"
              >
                审核岗隔离
              </button>
            </div>

            <button
              v-if="isDirty"
              class="crm-btn crm-btn-outline"
              @click="syncDraftFromSelected"
            >
              撤销改动
            </button>

            <button
              class="crm-btn crm-btn-primary"
              :disabled="!isCurrentUserAdmin() || draftProfile.isSuperAdmin"
              @click="saveAccountPermissions"
            >
              <Save :size="15" />
              保存权限生效
            </button>
          </div>
        </section>

        <!-- 审核岗合规拦截提醒 -->
        <div v-if="auditorComplianceWarning" class="compliance-alert">
          <AlertTriangle :size="16" />
          <span>{{ auditorComplianceWarning }}</span>
        </div>

        <!-- 区块 A：单账号可见范围 & 公海脱敏实时联动预览 -->
        <section class="crm-card perm-block">
          <div class="pb-head">
            <h4>
              <Eye :size="16" />
              1. 账号数据可见范围与公海脱敏保护（每个账号单独生效）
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

          <!-- 跨模块真实企业脱敏联动演示条 -->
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
                时的实时字段渲染效果：
              </span>
            </div>
            <div class="mdb-right tabular-nums">
              <span class="crm-badge" :class="liveMaskDemo.shouldMask ? 'crm-badge-warning' : 'crm-badge-teal'">
                {{ liveMaskDemo.shouldMask ? '已自动脱敏保护' : '明文可见（已授权）' }}
              </span>
              <code>邮箱：{{ liveMaskDemo.emailDisplay }}</code>
              <code>电话：{{ liveMaskDemo.phoneDisplay }}</code>
            </div>
          </div>
        </section>

        <!-- 区块 B：全局高敏业务操作单独授权 -->
        <section class="crm-card perm-block">
          <div class="pb-head">
            <h4>
              <ShieldCheck :size="16" />
              2. 全局敏感操作权限开关（导入导出、删除编辑、线索/客户指派、权限修改与解封留痕）
            </h4>
          </div>

          <div class="global-perm-grid">
            <label
              v-for="gp in globalPermKeys"
              :key="gp.key"
              class="gp-switch-item"
              :class="{ checked: draftProfile[gp.key], disabled: !canEditPerm }"
            >
              <input
                v-model="draftProfile[gp.key]"
                type="checkbox"
                :disabled="!canEditPerm"
              />
              <span class="gp-name">{{ gp.label }}</span>
              <span class="gp-tag">{{ gp.tag }}</span>
            </label>
          </div>
        </section>

        <!-- 区块 C：01~07 按功能模块单独设置细粒度权限矩阵 -->
        <section class="crm-card perm-block">
          <div class="pb-head">
            <h4>
              <Sliders :size="16" />
              3. 按一级功能模块（01 My工作台 ~ 07 平台管理）单独设置细粒度操作权限
            </h4>
            <span class="pb-hint">支持针对每个业务模块分别控制访问、录入、编辑、删除、导入导出与指派权限</span>
          </div>

          <div class="crm-table-wrap">
            <table class="crm-table matrix-table">
              <thead>
                <tr>
                  <th>功能模块</th>
                  <th>模块查看</th>
                  <th>新建/录入</th>
                  <th>编辑修改</th>
                  <th>物理删除</th>
                  <th>批量导入</th>
                  <th>数据导出</th>
                  <th>指派/转交</th>
                  <th>模块专属业务权限</th>
                  <th>快捷行控制</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="mod in draftProfile.modules" :key="mod.moduleId">
                  <td>
                    <strong>{{ mod.moduleName }}</strong>
                  </td>
                  <td>
                    <input
                      v-model="mod.canView"
                      type="checkbox"
                      :disabled="!canEditPerm"
                      @change="onModuleViewToggle(mod)"
                    />
                  </td>
                  <td>
                    <input
                      v-model="mod.canCreate"
                      type="checkbox"
                      :disabled="!canEditPerm || !mod.canView"
                    />
                  </td>
                  <td>
                    <input
                      v-model="mod.canEdit"
                      type="checkbox"
                      :disabled="!canEditPerm || !mod.canView"
                    />
                  </td>
                  <td>
                    <input
                      v-model="mod.canDelete"
                      type="checkbox"
                      :disabled="!canEditPerm || !mod.canView"
                    />
                  </td>
                  <td>
                    <input
                      v-model="mod.canImport"
                      type="checkbox"
                      :disabled="!canEditPerm || !mod.canView"
                    />
                  </td>
                  <td>
                    <input
                      v-model="mod.canExport"
                      type="checkbox"
                      :disabled="!canEditPerm || !mod.canView"
                    />
                  </td>
                  <td>
                    <input
                      v-model="mod.canAssign"
                      type="checkbox"
                      :disabled="!canEditPerm || !mod.canView"
                    />
                  </td>
                  <td>
                    <label class="special-cell">
                      <input
                        v-model="mod.canSpecial"
                        type="checkbox"
                        :disabled="!canEditPerm || !mod.canView"
                      />
                      <span>{{ mod.specialLabel }}</span>
                    </label>
                  </td>
                  <td>
                    <div v-if="canEditPerm" class="row-mini-btns">
                      <button
                        type="button"
                        class="mini-link"
                        title="全选本模块"
                        @click="toggleModuleFullRow(mod, true)"
                      >
                        <CheckSquare :size="13" />
                        全开
                      </button>
                      <button
                        type="button"
                        class="mini-link muted"
                        title="关闭本模块"
                        @click="toggleModuleFullRow(mod, false)"
                      >
                        <RotateCcw :size="12" />
                        禁用
                      </button>
                    </div>
                    <span v-else-if="draftProfile.isSuperAdmin" class="crm-badge crm-badge-brand">最高权限全开</span>
                    <span v-else class="crm-badge crm-badge-neutral">只读</span>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </div>
  </div>
</template>

<style scoped>
.perm-container-root {
  container-type: inline-size;
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.readonly-guard-bar {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 10px 14px;
  border-radius: 8px;
  background: var(--crm-warning-soft);
  border: 1px solid #f2d49b;
  color: var(--crm-warning);
  font-size: 12.5px;
}

.perm-layout {
  display: grid;
  grid-template-columns: 216px minmax(0, 1fr);
  gap: 16px;
  align-items: start;
}

.account-list-panel {
  padding: 14px;
}

.alp-head h3 {
  font-size: 14.5px;
  color: var(--crm-ink);
}

.alp-head p {
  margin-top: 4px;
  font-size: 12px;
  color: var(--crm-text-muted);
  line-height: 1.5;
}

.account-items {
  margin-top: 12px;
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.acc-select-item {
  width: 100%;
  text-align: left;
  padding: 9px 11px;
  border-radius: 9px;
  border: 1px solid var(--crm-border);
  background: #fff;
  transition: all 0.15s;
}

.acc-select-item:hover {
  border-color: var(--crm-brand-border);
  background: var(--crm-bg-subtle);
}

.acc-select-item.active {
  border-color: var(--crm-brand);
  background: var(--crm-brand-soft);
}

.asi-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
}

.asi-top strong {
  font-size: 13.5px;
  color: var(--crm-ink);
}

.role-mini {
  font-size: 11px;
  color: var(--crm-text-secondary);
}

.asi-sub {
  margin-top: 3px;
  font-size: 11.5px;
  color: var(--crm-text-muted);
}

.perm-detail-panel {
  display: flex;
  flex-direction: column;
  gap: 14px;
  min-width: 0;
}

.detail-header-card {
  padding: 16px 18px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  flex-wrap: wrap;
}

.dh-title-line {
  display: flex;
  align-items: center;
  gap: 10px;
  flex-wrap: wrap;
}

.dh-title-line h3 {
  font-size: 16px;
  color: var(--crm-ink);
}

.dh-meta {
  margin-top: 4px;
  font-size: 12px;
  color: var(--crm-text-muted);
}

.dh-actions {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}

.preset-group {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
}

.preset-label {
  font-size: 12px;
  color: var(--crm-text-muted);
}

.compliance-alert {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 12px 16px;
  border-radius: 10px;
  background: var(--crm-warning-soft);
  border: 1px solid #f2d49b;
  color: var(--crm-warning);
  font-size: 12.5px;
}

.perm-block {
  padding: 16px 18px;
}

.pb-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  flex-wrap: wrap;
  margin-bottom: 14px;
}

.pb-head h4 {
  display: flex;
  align-items: center;
  gap: 7px;
  font-size: 14.5px;
  color: var(--crm-ink);
}

.pb-hint {
  font-size: 12px;
  color: var(--crm-text-muted);
}

.mask-toggle {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  font-size: 12.5px;
  font-weight: 500;
  color: var(--crm-ink);
  cursor: pointer;
}

/* 自适应网格：在 1280×800 与 1440×900 三栏净宽下保持舒展可读，绝不挤压单字折行 */
.scope-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(230px, 1fr));
  gap: 10px;
}

.scope-card {
  display: flex;
  align-items: flex-start;
  gap: 9px;
  padding: 11px 13px;
  border-radius: 9px;
  border: 1px solid var(--crm-border);
  background: var(--crm-bg-subtle);
  cursor: pointer;
}

.scope-card.active {
  border-color: var(--crm-brand);
  background: var(--crm-brand-soft);
}

.scope-card.disabled {
  opacity: 0.72;
  cursor: not-allowed;
}

.scope-card strong {
  display: block;
  font-size: 12.5px;
  color: var(--crm-ink);
}

.scope-card p {
  margin-top: 3px;
  font-size: 11.5px;
  color: var(--crm-text-muted);
  line-height: 1.45;
}

.mask-demo-bar {
  margin-top: 12px;
  padding: 10px 14px;
  border-radius: 8px;
  background: var(--crm-bg-subtle);
  border: 1px dashed var(--crm-border-strong);
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  flex-wrap: wrap;
  font-size: 12.5px;
}

.mdb-left {
  display: flex;
  align-items: center;
  gap: 7px;
  color: var(--crm-text-secondary);
}

.inline-company-link {
  border: 0;
  background: none;
  padding: 0 2px;
  color: var(--crm-brand-active);
  font-weight: 600;
  text-decoration: underline;
}

.mdb-right {
  display: flex;
  align-items: center;
  gap: 10px;
  flex-wrap: wrap;
}

.mdb-right code {
  font-family: var(--crm-font-mono);
  font-size: 12px;
  padding: 2px 7px;
  border-radius: 5px;
  background: #fff;
  border: 1px solid var(--crm-border);
}

.global-perm-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(195px, 1fr));
  gap: 9px;
}

.gp-switch-item {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 9px 11px;
  border-radius: 8px;
  border: 1px solid var(--crm-border);
  background: var(--crm-bg-subtle);
  font-size: 12.5px;
  cursor: pointer;
}

.gp-switch-item.checked {
  background: #fff;
  border-color: var(--crm-teal-border);
}

.gp-switch-item.disabled {
  cursor: not-allowed;
  opacity: 0.78;
}

.gp-name {
  font-weight: 500;
  color: var(--crm-ink);
  flex: 1;
  min-width: 0;
}

.gp-tag {
  font-size: 10.5px;
  padding: 1px 6px;
  border-radius: 4px;
  background: var(--crm-bg-hover);
  color: var(--crm-text-muted);
  white-space: nowrap;
}

.matrix-table th,
.matrix-table td {
  padding: 11px 10px;
}

.special-cell {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-size: 12px;
  cursor: pointer;
}

.row-mini-btns {
  display: flex;
  align-items: center;
  gap: 8px;
}

.mini-link {
  display: inline-flex;
  align-items: center;
  gap: 3px;
  border: 0;
  background: none;
  padding: 2px 4px;
  font-size: 12px;
  color: var(--crm-brand-active);
}

.mini-link.muted {
  color: var(--crm-text-muted);
}

@container (max-width: 780px) {
  .perm-layout {
    grid-template-columns: minmax(0, 1fr);
  }
  .account-items {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(170px, 1fr));
  }
}
</style>
