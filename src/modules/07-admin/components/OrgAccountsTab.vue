<script setup lang="ts">
import { computed, reactive, ref } from 'vue'
import {
  Building2,
  CheckCircle2,
  Crown,
  Edit3,
  Plus,
  Search,
  Trash2,
  UserPlus,
  Users,
  X,
} from 'lucide-vue-next'
import type { UserRole } from '../../../shared/types'
import { CrmEmptyState, CrmStatCard } from '../../../shared/ui'
import { formatNowTimestamp, notifyToast, useCrmStore } from '../../../shared/crmSharedStore'
import type { AdminAccountItem, DepartmentGroup } from '../adminTypes'
import { revokeAccountAllSessions, useAdminState } from '../useAdminState'
import AccountEditor from './AccountEditor.vue'
import { useModalEsc } from '../useModalEsc'

const props = defineProps<{
  mode?: 'accounts' | 'departments'
}>()

const store = useCrmStore()
const {
  adminState,
  appendAuditLog,
  buildPermissionProfileForAccount,
  isCurrentUserAdmin,
  requireAdminAction,
  setAccountPasswordByAdmin,
} = useAdminState()

// 支持由中间二级类目菜单直接驱动展示「部门管理」或「账号管理」
const internalSubView = ref<'accounts' | 'departments'>('accounts')
const subView = computed({
  get: () => props.mode || internalSubView.value,
  set: (v) => {
    internalSubView.value = v
  },
})

// ================= 一级部门统计与部门管理 =================
const deptKeyword = ref('')
const viewingMembersDeptId = ref<string | null>(null)

function getDeptMembers(dept: DepartmentGroup): AdminAccountItem[] {
  return adminState.accounts.filter((a) => a.department === dept.deptName)
}

const viewingMembersDept = computed(
  () => adminState.departments.find((d) => d.id === viewingMembersDeptId.value) || null
)

const viewingDeptAccounts = computed(() =>
  viewingMembersDept.value ? getDeptMembers(viewingMembersDept.value) : []
)

function openDeptMembersModal(dept: DepartmentGroup) {
  viewingMembersDeptId.value = dept.id
}

const filteredDepartments = computed(() => {
  const q = deptKeyword.value.trim().toLowerCase()
  if (!q) return adminState.departments
  return adminState.departments.filter(
    (d) =>
      d.deptCode.toLowerCase().includes(q) ||
      d.deptName.toLowerCase().includes(q) ||
      d.leaderNames.some((leader) => leader.toLowerCase().includes(q))
  )
})

function getNextDeptCode(): string {
  const maxDeptSeq = adminState.departments.reduce((max, d) => {
    const m = d.deptCode.match(/(\d+)$/)
    return m ? Math.max(max, Number(m[1])) : max
  }, 0)
  return `DEPT-${String(maxDeptSeq + 1).padStart(2, '0')}`
}

const showDeptModal = ref(false)
const editingDeptId = ref<string | null>(null)
const leaderDropdownOpen = ref(false)
const leaderSearch = ref('')
const deptForm = reactive({
  deptCode: '',
  deptName: '',
  leaderNames: [] as string[],
  status: 'active' as 'active' | 'disabled',
})

const filteredLeaderCandidates = computed(() => {
  const q = leaderSearch.value.trim().toLowerCase()
  if (!q) return adminState.accounts
  return adminState.accounts.filter(
    (a) =>
      a.name.toLowerCase().includes(q) ||
      a.englishName.toLowerCase().includes(q) ||
      a.department.toLowerCase().includes(q) ||
      a.roleLabel.toLowerCase().includes(q) ||
      a.staffCode.toLowerCase().includes(q)
  )
})

function toggleDeptLeader(staffName: string) {
  const idx = deptForm.leaderNames.indexOf(staffName)
  if (idx >= 0) {
    deptForm.leaderNames.splice(idx, 1)
  } else {
    deptForm.leaderNames.push(staffName)
  }
}

function openCreateDeptModal() {
  if (!requireAdminAction('新增一级部门')) return
  editingDeptId.value = null
  deptForm.deptCode = getNextDeptCode()
  deptForm.deptName = ''
  deptForm.leaderNames = []
  deptForm.status = 'active'
  leaderSearch.value = ''
  leaderDropdownOpen.value = false
  showDeptModal.value = true
}

function openEditDeptModal(dept: DepartmentGroup) {
  if (!requireAdminAction('修改一级部门')) return
  editingDeptId.value = dept.id
  deptForm.deptCode = dept.deptCode
  deptForm.deptName = dept.deptName
  deptForm.leaderNames = [...dept.leaderNames]
  deptForm.status = dept.status || 'active'
  leaderSearch.value = ''
  leaderDropdownOpen.value = false
  showDeptModal.value = true
}

function handleSaveDept() {
  if (!requireAdminAction('保存一级部门配置')) return
  const nextCode = deptForm.deptCode.trim()
  const nextName = deptForm.deptName.trim()
  if (!nextCode || !nextName) {
    notifyToast('请完整填写部门编号与一级部门名称', 'warning')
    return
  }
  if (
    adminState.departments.some(
      (d) => d.id !== editingDeptId.value && d.deptCode.toLowerCase() === nextCode.toLowerCase()
    )
  ) {
    notifyToast('部门编号已存在，请使用唯一的部门编号', 'warning')
    return
  }
  if (adminState.departments.some((d) => d.id !== editingDeptId.value && d.deptName === nextName)) {
    notifyToast('一级部门名称已存在，请勿重复创建', 'warning')
    return
  }

  const leaders = Array.from(new Set(deptForm.leaderNames.map((n) => n.trim()).filter(Boolean)))
  const leaderSummary = leaders.length ? leaders.join('、') : '暂未指定'

  if (editingDeptId.value) {
    const target = adminState.departments.find((d) => d.id === editingDeptId.value)
    if (!target) return
    const oldDeptName = target.deptName
    const before = `${target.deptCode} · ${target.deptName}（负责人：${
      target.leaderNames.join('、') || '暂未指定'
    }）`

    target.deptCode = nextCode
    target.deptName = nextName
    target.leaderNames = leaders
    target.status = deptForm.status

    // 若一级部门名称变更，同步级联更新归属该部门的员工账号与客户部门字段
    if (oldDeptName !== target.deptName) {
      adminState.accounts.forEach((a) => {
        if (a.department === oldDeptName) {
          a.department = target.deptName
        }
      })
      store.state.companies.forEach((c) => {
        if (c.department === oldDeptName) {
          c.department = target.deptName
        }
      })
    }

    appendAuditLog({
      actionCategory: '部门与账号管理',
      riskLevel: 'normal',
      targetLabel: `${target.deptCode} · ${target.deptName}`,
      summary: `修改一级部门信息，部门负责人：${leaderSummary}`,
      beforeSnapshot: before,
      afterSnapshot: `${target.deptCode} · ${target.deptName}（负责人：${leaderSummary}）`,
    })
    notifyToast(`已更新一级部门「${target.deptCode} · ${target.deptName}」`)
  } else {
    const created: DepartmentGroup = {
      id: `dept-${Date.now()}`,
      deptCode: nextCode,
      deptName: nextName,
      leaderNames: leaders,
      status: deptForm.status,
    }
    adminState.departments.push(created)

    appendAuditLog({
      actionCategory: '部门与账号管理',
      riskLevel: 'normal',
      targetLabel: `${created.deptCode} · ${created.deptName}`,
      summary: `新增一级部门（编号 ${created.deptCode}），部门负责人：${leaderSummary}`,
    })
    store.pushBusEvent(
      '07 平台管理',
      '02 数据看板 / 06 公司客户',
      store.currentUser.value.name,
      `新增一级部门「${created.deptCode} · ${created.deptName}」`
    )
    notifyToast(`已新增一级部门：${created.deptCode} · ${created.deptName}`)
  }

  showDeptModal.value = false
}

function toggleDeptStatus(dept: DepartmentGroup) {
  if (!requireAdminAction('启停一级部门')) return
  dept.status = dept.status === 'active' ? 'disabled' : 'active'
  appendAuditLog({
    actionCategory: '部门与账号管理',
    targetLabel: `${dept.deptCode} · ${dept.deptName}`,
    summary: `${dept.status === 'active' ? '启用' : '停用'}一级部门「${dept.deptName}」`,
  })
  notifyToast(`一级部门「${dept.deptName}」已${dept.status === 'active' ? '启用' : '停用'}`)
}

function deleteDepartment(dept: DepartmentGroup) {
  if (!requireAdminAction('删除一级部门')) return
  const memberCount = getDeptMembers(dept).length
  if (memberCount > 0) {
    notifyToast(
      `无法直接删除：一级部门「${dept.deptName}」下仍有 ${memberCount} 个员工账号，请先在账号管理中调整其归属部门！`,
      'warning'
    )
    return
  }
  adminState.departments = adminState.departments.filter((d) => d.id !== dept.id)
  appendAuditLog({
    actionCategory: '部门与账号管理',
    riskLevel: 'sensitive',
    targetLabel: `${dept.deptCode} · ${dept.deptName}`,
    summary: `删除空置一级部门「${dept.deptCode} · ${dept.deptName}」`,
  })
  notifyToast(`已删除一级部门「${dept.deptName}」`, 'info')
}

// ================= 员工账号管理 =================
const keyword = ref('')
const deptFilter = ref('all')
const roleFilter = ref<'all' | UserRole>('all')
const statusFilter = ref<'all' | 'active' | 'disabled'>('all')
const selected = ref<AdminAccountItem | null>(null)
const detail = ref(false)
const menu = ref<AdminAccountItem | null>(null)
const menuStyle = ref({})
function openActions(acc: AdminAccountItem, event: MouseEvent) {
  const rect = (event.currentTarget as HTMLElement).getBoundingClientRect()
  menuStyle.value = { top: Math.min(rect.bottom + 4, window.innerHeight - 270) + 'px', right: Math.max(8, window.innerWidth - rect.right) + 'px' }
  menu.value = acc
}

const deptOptions = computed(() => {
  return Array.from(new Set(adminState.departments.map((d) => d.deptName)))
})

const filteredAccounts = computed(() => {
  const q = keyword.value.trim().toLowerCase()
  return adminState.accounts.filter((acc) => {
    if (deptFilter.value !== 'all' && !acc.department.includes(deptFilter.value)) return false
    if (roleFilter.value !== 'all' && acc.role !== roleFilter.value) return false
    if (statusFilter.value !== 'all' && acc.status !== statusFilter.value) return false
    if (!q) return true
    return (
      acc.name.includes(q) || acc.englishName.toLowerCase().includes(q) || acc.phone.includes(q) ||
      acc.staffCode.toLowerCase().includes(q) ||
      acc.email.toLowerCase().includes(q) ||
      (acc.groupName || '').toLowerCase().includes(q) ||
      acc.roleLabel.toLowerCase().includes(q)
    )
  })
})

const showAccountModal = ref(false)
const accountForm = reactive({
  name: '', englishName: '',
  email: '',
  phone: '',
  department: '国际业务一部',
  groupName: '北美与欧洲大客户组 (A组)',
  role: 'sales' as UserRole,
  roleLabel: '业务员',
  initialPassword: '',
  isSuperAdmin: false,
})

function openCreateAccountModal() {
  if (!requireAdminAction('新增员工账号')) return
  accountForm.englishName = ''
  accountForm.name = ''
  accountForm.email = ''
  accountForm.phone = ''
  const firstDept =
    adminState.departments.find((d) => d.status !== 'disabled' && d.deptName !== '平台总经办') ||
    adminState.departments.find((d) => d.status !== 'disabled') ||
    adminState.departments[0]
  accountForm.department = firstDept?.deptName || '国际业务一部'
  accountForm.groupName = ''
  accountForm.role = 'sales'
  accountForm.roleLabel = '业务员'
  accountForm.initialPassword = 'Sun@2026ChangeMe'
  accountForm.isSuperAdmin = false
  showAccountModal.value = true
}

function syncRoleLabelByRole() {
  if (accountForm.role === 'admin') {
    accountForm.roleLabel = '系统管理员'
    accountForm.isSuperAdmin = true
  } else if (accountForm.role === 'manager') {
    accountForm.roleLabel = '业务组长 / 主管'
    accountForm.isSuperAdmin = false
  } else if (accountForm.role === 'auditor') {
    accountForm.roleLabel = '审核专员（仅阅审批）'
    accountForm.isSuperAdmin = false
  } else {
    accountForm.roleLabel = '业务员'
    accountForm.isSuperAdmin = false
  }
}

function handleSaveAccount() {
  if (!requireAdminAction('保存员工账号变更')) return
  const duplicate = adminState.accounts.some(a =>
    (a.name === accountForm.name.trim() || a.email.toLowerCase() === accountForm.email.trim().toLowerCase()))
  if (duplicate) {
    notifyToast('姓名或登录邮箱已存在，无法区分业务归属', 'warning')
    return
  }
  if (!accountForm.name.trim() || !accountForm.englishName.trim() ||
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(accountForm.email.trim()) ||
      !/^\+?[\d ()-]+$/.test(accountForm.phone) || !/^\d{7,16}$/.test(accountForm.phone.replace(/\D/g, '')) ||
      accountForm.initialPassword.trim().length < 6) {
    notifyToast('请填写中英文姓名、有效邮箱、手机号和至少 6 位初始密码', 'warning')
    return
  }
    const maxStaffSeq = adminState.accounts.reduce((max, a) => {
      const m = a.staffCode.match(/(\d+)$/)
      return m ? Math.max(max, Number(m[1])) : max
    }, 0)
    const nextNum = String(maxStaffSeq + 1).padStart(3, '0')
    const newAcc: AdminAccountItem = {
      id: `staff-custom-${Date.now()}`,
      staffCode: `SUN-${nextNum}`,
      name: accountForm.name.trim(),
      englishName: accountForm.englishName.trim(),
      email: accountForm.email.trim().toLowerCase(),
      phone: accountForm.phone.trim(),
      department: accountForm.department,
      groupName: accountForm.groupName,
      role: accountForm.role,
      roleLabel: accountForm.roleLabel,
      isSuperAdmin: accountForm.isSuperAdmin,
      isSystemSeed: false,
      status: 'active',
      lastLoginAt: '尚未首次登录',
    }
    adminState.accounts.push(newAcc)
    adminState.permissions.push(buildPermissionProfileForAccount(newAcc))
    setAccountPasswordByAdmin(
      newAcc.id,
      accountForm.initialPassword.trim() || 'Sun@2026ChangeMe',
      true
    )

    appendAuditLog({
      actionCategory: '部门与账号管理',
      riskLevel: 'sensitive',
      targetLabel: `${newAcc.name} (${newAcc.staffCode})`,
      summary: `开通新员工账号并自动生成【${newAcc.roleLabel}】01~07 模块权限配置`,
      afterSnapshot: `${newAcc.department} · ${newAcc.groupName} · ${newAcc.email}`,
    })
    store.pushBusEvent(
      '07 平台管理',
      '全平台账号中心',
      store.currentUser.value.name,
      `新增员工账号「${newAcc.name}（${newAcc.department} · ${newAcc.roleLabel}）」`
    )
    notifyToast(`已创建员工账号「${newAcc.name}」并生成独立权限配置！`)
  showAccountModal.value = false
}

// 历史沟通按公司 ID 关联。保留原记录、操作者和日期，接手人通过同一份档案查阅。
function collectHandover(name: string) {
  const assets = {
    companies: store.state.companies.filter(c => c.ownerName === name),
    leads: store.state.leads.filter(l => l.ownerName === name),
  }
  const companyIds = new Set(assets.companies.map(c => c.id))
  const leadIds = new Set(assets.leads.map(l => l.id))
  const dealCompanyMap = new Map<string, { companyId: string; companyName: string }>()
  const deals = store.state.companies.flatMap(c =>
    c.deals
      .filter(d => d.ownerName === name && d.stage !== '赢单开通' && d.stage !== '未成交')
      .map(d => {
        dealCompanyMap.set(d.id, { companyId: c.id, companyName: c.name })
        return d
      })
  )
  const tasks = store.state.tasks.filter(t => t.status !== 'completed' &&
    (t.ownerName === name || (t.targetType === 'company' ? companyIds : leadIds).has(t.targetId)))
  const segments = store.state.companySegments.filter(s => s.ownerName === name)
  return { ...assets, deals, tasks, segments, dealCompanyMap }
}

const handingOver = ref<AdminAccountItem | null>(null)
const recipientId = ref('')
const recipientDropdownOpen = ref(false)
const recipientSearch = ref('')
const handoverMode = ref<'all' | 'partial'>('all')
const disableAfterHandover = ref(false)
const handoverAssets = computed(() => handingOver.value && collectHandover(handingOver.value.name))
const selectedCompanyIds = ref<string[]>([])
const selectedLeadIds = ref<string[]>([])
const selectedDealIds = ref<string[]>([])
const selectedTaskIds = ref<string[]>([])
const selectedSegmentIds = ref<string[]>([])

// 业务交接资产多维筛选项
const hoTypeFilter = ref<'all' | 'companies' | 'leads' | 'deals' | 'tasks' | 'segments'>('all')
const hoKeyword = ref('')
const hoCountryFilter = ref('all')
const hoTierFilter = ref('all')
const hoPickView = ref<'all' | 'picked' | 'retained'>('all')

const hoCountryOptions = computed(() => {
  const list = handoverAssets.value?.companies.map((c) => c.country).filter(Boolean) || []
  return Array.from(new Set(list))
})

const filteredHoCompanies = computed(() => {
  const list = handoverAssets.value?.companies || []
  const q = hoKeyword.value.trim().toLowerCase()
  return list.filter((c) => {
    if (hoCountryFilter.value !== 'all' && c.country !== hoCountryFilter.value) return false
    if (hoTierFilter.value !== 'all' && c.currentTier !== hoTierFilter.value) return false
    const picked = selectedCompanyIds.value.includes(c.id)
    if (hoPickView.value === 'picked' && !picked) return false
    if (hoPickView.value === 'retained' && picked) return false
    if (!q) return true
    return (c.name + ' ' + c.companyCode + ' ' + c.country + ' ' + c.currentTier).toLowerCase().includes(q)
  })
})

const filteredHoLeads = computed(() => {
  const list = handoverAssets.value?.leads || []
  const q = hoKeyword.value.trim().toLowerCase()
  return list.filter((l) => {
    if (hoCountryFilter.value !== 'all' && l.country !== hoCountryFilter.value) return false
    const picked = selectedLeadIds.value.includes(l.id)
    if (hoPickView.value === 'picked' && !picked) return false
    if (hoPickView.value === 'retained' && picked) return false
    if (!q) return true
    return (l.name + ' ' + l.companyName + ' ' + l.leadCode + ' ' + l.country).toLowerCase().includes(q)
  })
})

const filteredHoDeals = computed(() => {
  const list = handoverAssets.value?.deals || []
  const q = hoKeyword.value.trim().toLowerCase()
  return list.filter((d) => {
    const picked = selectedDealIds.value.includes(d.id)
    if (hoPickView.value === 'picked' && !picked) return false
    if (hoPickView.value === 'retained' && picked) return false
    if (!q) return true
    return (d.title + ' ' + d.stage).toLowerCase().includes(q)
  })
})

const filteredHoTasks = computed(() => {
  const list = handoverAssets.value?.tasks || []
  const q = hoKeyword.value.trim().toLowerCase()
  return list.filter((t) => {
    const picked = selectedTaskIds.value.includes(t.id)
    if (hoPickView.value === 'picked' && !picked) return false
    if (hoPickView.value === 'retained' && picked) return false
    if (!q) return true
    return (t.title + ' ' + t.dueDate + ' ' + t.note).toLowerCase().includes(q)
  })
})

const filteredHoSegments = computed(() => {
  const list = handoverAssets.value?.segments || []
  const q = hoKeyword.value.trim().toLowerCase()
  return list.filter((s) => {
    const picked = selectedSegmentIds.value.includes(s.id)
    if (hoPickView.value === 'picked' && !picked) return false
    if (hoPickView.value === 'retained' && picked) return false
    if (!q) return true
    return s.name.toLowerCase().includes(q)
  })
})

function selectFilteredHandover(select: boolean) {
  const apply = (list: string[], ids: string[]) => {
    if (select) {
      for (const id of ids) if (!list.includes(id)) list.push(id)
    } else {
      const set = new Set(ids)
      for (let i = list.length - 1; i >= 0; i--) {
        if (set.has(list[i])) list.splice(i, 1)
      }
    }
  }
  if (hoTypeFilter.value === 'all' || hoTypeFilter.value === 'companies')
    apply(selectedCompanyIds.value, filteredHoCompanies.value.map((c) => c.id))
  if (hoTypeFilter.value === 'all' || hoTypeFilter.value === 'leads')
    apply(selectedLeadIds.value, filteredHoLeads.value.map((l) => l.id))
  if (hoTypeFilter.value === 'all' || hoTypeFilter.value === 'deals')
    apply(selectedDealIds.value, filteredHoDeals.value.map((d) => d.id))
  if (hoTypeFilter.value === 'all' || hoTypeFilter.value === 'tasks')
    apply(selectedTaskIds.value, filteredHoTasks.value.map((t) => t.id))
  if (hoTypeFilter.value === 'all' || hoTypeFilter.value === 'segments')
    apply(selectedSegmentIds.value, filteredHoSegments.value.map((s) => s.id))
}

function resetHoFilters() {
  hoTypeFilter.value = 'all'
  hoKeyword.value = ''
  hoCountryFilter.value = 'all'
  hoTierFilter.value = 'all'
  hoPickView.value = 'all'
}

const recipients = computed(() => adminState.accounts.filter(a =>
  a.id !== handingOver.value?.id && a.status === 'active' && a.role !== 'auditor' &&
  !adminState.departments.some(d => d.deptName === a.department && d.status === 'disabled')
))

const filteredRecipients = computed(() => {
  const q = recipientSearch.value.trim().toLowerCase()
  if (!q) return recipients.value
  return recipients.value.filter(
    (a) =>
      a.name.toLowerCase().includes(q) ||
      a.englishName.toLowerCase().includes(q) ||
      a.department.toLowerCase().includes(q) ||
      a.roleLabel.toLowerCase().includes(q) ||
      a.staffCode.toLowerCase().includes(q)
  )
})

const selectedRecipientAccount = computed(
  () => recipients.value.find((a) => a.id === recipientId.value) || null
)

function pickRecipient(acc: AdminAccountItem) {
  recipientId.value = acc.id
  recipientDropdownOpen.value = false
  recipientSearch.value = ''
}

function toggleIdInList(list: string[], id: string) {
  const idx = list.indexOf(id)
  if (idx >= 0) list.splice(idx, 1)
  else list.push(id)
}

function getLinkedItemsForCompany(companyId: string) {
  const assets = handoverAssets.value
  if (!assets) return { dealIds: [] as string[], taskIds: [] as string[] }
  const dealIds = assets.deals
    .filter((d) => assets.dealCompanyMap.get(d.id)?.companyId === companyId)
    .map((d) => d.id)
  const taskIds = assets.tasks
    .filter((t) => t.targetType === 'company' && t.targetId === companyId)
    .map((t) => t.id)
  return { dealIds, taskIds }
}

// 勾选/取消公司时，默认联动同步勾选/取消该公司名下的在跟商机与未结日程，避免客户和日程归属割裂
function toggleCompanyHandover(companyId: string) {
  const wasSelected = selectedCompanyIds.value.includes(companyId)
  toggleIdInList(selectedCompanyIds.value, companyId)
  const { dealIds, taskIds } = getLinkedItemsForCompany(companyId)
  if (!wasSelected) {
    let linkedCount = 0
    for (const id of dealIds) {
      if (!selectedDealIds.value.includes(id)) {
        selectedDealIds.value.push(id)
        linkedCount += 1
      }
    }
    for (const id of taskIds) {
      if (!selectedTaskIds.value.includes(id)) {
        selectedTaskIds.value.push(id)
        linkedCount += 1
      }
    }
    if (linkedCount > 0) {
      notifyToast(`已自动联动勾选该公司关联的 ${dealIds.length} 个商机与 ${taskIds.length} 条未结日程`, 'info')
    }
  } else {
    if (dealIds.length) {
      const set = new Set(dealIds)
      selectedDealIds.value = selectedDealIds.value.filter((id) => !set.has(id))
    }
    if (taskIds.length) {
      const set = new Set(taskIds)
      selectedTaskIds.value = selectedTaskIds.value.filter((id) => !set.has(id))
    }
  }
}

const unlinkedCompanyWarning = computed(() => {
  if (handoverMode.value !== 'partial' || !handoverAssets.value) return ''
  let missingDeals = 0
  let missingTasks = 0
  for (const cid of selectedCompanyIds.value) {
    const { dealIds, taskIds } = getLinkedItemsForCompany(cid)
    missingDeals += dealIds.filter((id) => !selectedDealIds.value.includes(id)).length
    missingTasks += taskIds.filter((id) => !selectedTaskIds.value.includes(id)).length
  }
  if (!missingDeals && !missingTasks) return ''
  return `注意：已选移交的公司名下还有 ${missingDeals} 个在跟商机、${missingTasks} 条未结日程未被勾选，如不一起移交将导致客户与跟进任务归属分离。`
})

function syncUnlinkedCompanyAssets() {
  for (const cid of selectedCompanyIds.value) {
    const { dealIds, taskIds } = getLinkedItemsForCompany(cid)
    for (const id of dealIds) if (!selectedDealIds.value.includes(id)) selectedDealIds.value.push(id)
    for (const id of taskIds) if (!selectedTaskIds.value.includes(id)) selectedTaskIds.value.push(id)
  }
  notifyToast('已将已选公司关联的全部商机与未结日程补全勾选！')
}

function selectAllHandover(selectAll: boolean) {
  const assets = handoverAssets.value
  if (!assets) return
  selectedCompanyIds.value = selectAll ? assets.companies.map(c => c.id) : []
  selectedLeadIds.value = selectAll ? assets.leads.map(l => l.id) : []
  selectedDealIds.value = selectAll ? assets.deals.map(d => d.id) : []
  selectedTaskIds.value = selectAll ? assets.tasks.map(t => t.id) : []
  selectedSegmentIds.value = selectAll ? assets.segments.map(s => s.id) : []
}

const handoverPickedCount = computed(() =>
  selectedCompanyIds.value.length +
  selectedLeadIds.value.length +
  selectedDealIds.value.length +
  selectedTaskIds.value.length +
  selectedSegmentIds.value.length
)

const handoverTotalCount = computed(() => {
  const a = handoverAssets.value
  if (!a) return 0
  return a.companies.length + a.leads.length + a.deals.length + a.tasks.length + a.segments.length
})

function onHandoverModeChange() {
  if (handoverMode.value === 'all') {
    selectAllHandover(true)
  } else {
    selectAllHandover(false)
    disableAfterHandover.value = false
  }
}

function openHandover(acc: AdminAccountItem, leaving = false) {
  if (!requireAdminAction('办理业务交接')) return
  recipientId.value = ''
  recipientDropdownOpen.value = false
  recipientSearch.value = ''
  handoverMode.value = 'all'
  disableAfterHandover.value = Boolean(leaving && !acc.isSuperAdmin)
  handingOver.value = acc
  resetHoFilters()
  const assets = collectHandover(acc.name)
  selectedCompanyIds.value = assets.companies.map(c => c.id)
  selectedLeadIds.value = assets.leads.map(l => l.id)
  selectedDealIds.value = assets.deals.map(d => d.id)
  selectedTaskIds.value = assets.tasks.map(t => t.id)
  selectedSegmentIds.value = assets.segments.map(s => s.id)
}

function confirmHandover() {
  if (!requireAdminAction('确认业务交接')) return
  const from = handingOver.value
  const to = recipients.value.find(a => a.id === recipientId.value)
  const assets = handoverAssets.value
  const leaving = Boolean(disableAfterHandover.value && handoverMode.value === 'all' && !from?.isSuperAdmin)
  if (!assets || !from || !to || !adminState.accounts.includes(from)) return

  const companies = handoverMode.value === 'all'
    ? assets.companies
    : assets.companies.filter(c => selectedCompanyIds.value.includes(c.id))
  const leads = handoverMode.value === 'all'
    ? assets.leads
    : assets.leads.filter(l => selectedLeadIds.value.includes(l.id))
  const deals = handoverMode.value === 'all'
    ? assets.deals
    : assets.deals.filter(d => selectedDealIds.value.includes(d.id))
  const tasks = handoverMode.value === 'all'
    ? assets.tasks
    : assets.tasks.filter(t => selectedTaskIds.value.includes(t.id))
  const segments = handoverMode.value === 'all'
    ? assets.segments
    : assets.segments.filter(s => selectedSegmentIds.value.includes(s.id))
  const pickedTotal = companies.length + leads.length + deals.length + tasks.length + segments.length
  const retainedCount = handoverTotalCount.value - pickedTotal

  if (pickedTotal === 0 && !leaving) {
    notifyToast('请至少勾选 1 项要移交的业务资产', 'warning')
    return
  }

  const now = formatNowTimestamp()
  const actor = store.currentUser.value.name
  const action = handoverMode.value === 'all' ? (leaving ? '全部移交并停用' : '全部移交') : '部分移交'
  const title = `${action}：${from.name} → ${to.name}`
  const summary = `交接 ${companies.length} 家客户、${leads.length} 条线索、${deals.length} 个商机、${tasks.length} 条未结日程、${segments.length} 个客群；保留原负责人名下 ${retainedCount} 项。`
  for (const c of companies) {
    c.ownerName = to.name
    c.department = to.department
    store.state.timelineEvents.unshift({
      id: `handover-${Date.now()}-${c.id}`, companyId: c.id, occurredAt: now,
      category: 'org_merge', direction: 'system', actor, title,
      summary: '原有沟通记录留档，未结日程按原承诺时间交接。'
    })
  }
  for (const item of [...leads, ...deals, ...segments]) item.ownerName = to.name
  for (const task of tasks) {
    task.note = `${task.note} [${now} ${action}：${task.ownerName} → ${to.name}]`
    task.ownerName = to.name
  }
  const before = from.status
  if (leaving) {
    from.status = 'disabled'
    revokeAccountAllSessions(from.id)
  }
  appendAuditLog({
    actionType: '转移/指派', targetEntity: '员工账号',
    actionCategory: '数据导入导出与指派', riskLevel: 'sensitive', targetLabel: title,
    summary, beforeSnapshot: `${from.staffCode} · ${before}`,
    afterSnapshot: `${from.staffCode} · ${from.status}，接手人 ${to.staffCode}`,
  })
  store.pushBusEvent('07 平台管理', '01 My工作台 / 05 线索库 / 06 公司客户', actor, title + '，' + summary)
  handingOver.value = null
  notifyToast(`${title}，已交接 ${handoverPickedCount.value} 项，保留 ${retainedCount} 项`)
}

function hasAssignments(acc: AdminAccountItem) {
  const { companies, leads, tasks, deals, segments } = collectHandover(acc.name)
  return Boolean(companies.length || leads.length || tasks.length || deals.length || segments.length)
}

function toggleAccountStatus(acc: AdminAccountItem) {
  if (!requireAdminAction('启停员工账号')) return
  if (acc.isSuperAdmin && acc.status === 'active') {
    notifyToast('安全保护：系统最高管理员（刘刚）账号不可停用！', 'warning')
    return
  }
  if (acc.status === 'active' && hasAssignments(acc)) return openHandover(acc, true)
  const prev = acc.status
  acc.status = acc.status === 'active' ? 'disabled' : 'active'
  if (acc.status === 'disabled') {
    revokeAccountAllSessions(acc.id)
  }
  appendAuditLog({
    actionCategory: '部门与账号管理',
    riskLevel: 'sensitive',
    targetLabel: `${acc.name} (${acc.staffCode})`,
    summary: acc.status === 'active' ? `恢复启用员工账号「${acc.name}」` : `停用冻结员工账号「${acc.name}」登录权限`,
    beforeSnapshot: `status = ${prev}`,
    afterSnapshot: `status = ${acc.status}`,
  })
  notifyToast(
    acc.status === 'active' ? `账号「${acc.name}」已恢复启用` : `账号「${acc.name}」已停用`,
    acc.status === 'active' ? 'success' : 'info'
  )
}

function deleteCustomAccount(acc: AdminAccountItem) {
  if (!requireAdminAction('删除员工账号')) return
  if (acc.isSuperAdmin || acc.isSystemSeed) {
    notifyToast('系统核心成员账号受保护不可物理删除（可使用“停用”冻结登录）', 'warning')
    return
  }
  if (hasAssignments(acc)) return openHandover(acc, true)
  revokeAccountAllSessions(acc.id)
  adminState.accounts = adminState.accounts.filter((a) => a.id !== acc.id)
  adminState.permissions = adminState.permissions.filter((p) => p.accountId !== acc.id)
  adminState.personalProfiles = adminState.personalProfiles.filter((p) => p.accountId !== acc.id)
  adminState.departments.forEach((d) => {
    d.leaderNames = d.leaderNames.filter((n) => n !== acc.name)
  })
  appendAuditLog({
    actionCategory: '部门与账号管理',
    riskLevel: 'sensitive',
    targetLabel: `${acc.name} (${acc.staffCode})`,
    summary: `删除自定义员工账号「${acc.name}」及关联权限档案`,
  })
  notifyToast(`已删除账号「${acc.name}」`, 'info')
}

// 重置登录密码弹窗
const resettingPasswordAcc = ref<AdminAccountItem | null>(null)
const newPasswordInput = ref('Sun@2026Reset!')

function openResetPasswordModal(acc: AdminAccountItem) {
  if (!isCurrentUserAdmin()) {
    notifyToast('权限拦截：仅管理员可重置员工登录密码（请切换为刘刚视角）', 'warning')
    return
  }
  resettingPasswordAcc.value = acc
  newPasswordInput.value = `Sun@${Math.floor(1000 + Math.random() * 9000)}!`
}

function confirmResetPassword() {
  if (!requireAdminAction('重置员工密码')) return
  const acc = resettingPasswordAcc.value
  if (!acc) return
  if (newPasswordInput.value.trim().length < 6) {
    notifyToast('新密码长度不能少于 6 位', 'warning')
    return
  }
  setAccountPasswordByAdmin(acc.id, newPasswordInput.value.trim(), true)
  appendAuditLog({
    actionType: '修改密码/安全手机', targetEntity: '员工账号',
    actionCategory: '部门与账号管理',
    riskLevel: 'sensitive',
    targetLabel: `${acc.name} (${acc.staffCode})`,
    summary: `管理员重置账号「${acc.name}」登录密码并强制下次登录修改`,
  })
  notifyToast(`已成功重置「${acc.name}」的登录密码并记录审计日志！`)
  resettingPasswordAcc.value = null
}

function canSwitchSandboxStaff(staffId: string): boolean {
  return store.staffList.some((s) => s.id === staffId)
}

useModalEsc([
  () => { if (!menu.value) return false; menu.value = null; return true },
  () => {
    if (!handingOver.value) return false
    handingOver.value = null
    return true
  },
  () => {
    if (resettingPasswordAcc.value) {
      resettingPasswordAcc.value = null
      return true
    }
    return false
  },
  () => {
    if (showAccountModal.value) {
      showAccountModal.value = false
      return true
    }
    return false
  },
  () => {
    if (viewingMembersDeptId.value) {
      viewingMembersDeptId.value = null
      return true
    }
    return false
  },
  () => {
    if (showDeptModal.value) {
      showDeptModal.value = false
      return true
    }
    return false
  },
])
</script>

<template>
  <div class="org-tab-wrap">
    <!-- 顶部二级切换（仅在未由外部二级菜单指定 mode 时显示） -->
    <div v-if="!props.mode" class="sub-switcher crm-card">
      <button
        type="button"
        class="sub-switch-btn"
        :class="{ active: subView === 'accounts' }"
        @click="subView = 'accounts'"
      >
        <Users :size="16" />
        <div>
          <strong>成员信息</strong>
          <span>成员账号开通、部门岗位维护、密码重置与可选式业务交接（共 {{ adminState.accounts.length }} 人）</span>
        </div>
      </button>

      <button
        type="button"
        class="sub-switch-btn"
        :class="{ active: subView === 'departments' }"
        @click="subView = 'departments'"
      >
        <Building2 :size="16" />
        <div>
          <strong>部门管理</strong>
          <span>管理一级部门创建、修改与删除，配置管理人员并查看部门账号（共 {{ adminState.departments.length }} 个部门）</span>
        </div>
      </button>
    </div>

    <!-- ==================== 视图 1：成员信息 ==================== -->
    <section v-if="subView === 'accounts'" class="crm-card section-card">
      <div class="sec-head">
        <div>
          <h3>
            <Users :size="17" />
            成员信息
          </h3>
          <p>
            管理全平台成员登录账号、所属部门、岗位角色、密码重置与账号启停；管理员在有权限状态下可直接修改单人全部信息，业务交接支持自由勾选哪些交接、哪些保留。
          </p>
        </div>
        <div class="head-cta">
          <button class="crm-btn crm-btn-primary" @click="openCreateAccountModal">
            <UserPlus :size="15" />
            新增成员
          </button>
        </div>
      </div>

      <div class="filter-strip">
        <div class="search-box">
          <Search :size="15" class="search-icon" />
          <input
            v-model="keyword"
            class="crm-input search-input"
            placeholder="搜索中英文名、工号、邮箱、手机号或岗位"
          />
        </div>
        <select v-model="deptFilter" class="crm-select">
          <option value="all">全部所属部门</option>
          <option v-for="d in deptOptions" :key="d" :value="d">{{ d }}</option>
        </select>
        <select v-model="roleFilter" class="crm-select">
          <option value="all">全部岗位角色</option>
          <option value="admin">系统管理员</option>
          <option value="manager">业务组长 / 主管</option>
          <option value="sales">一线业务员</option>
          <option value="auditor">风控审核专员</option>
        </select>
        <select v-model="statusFilter" class="crm-select">
          <option value="all">全部账号状态</option>
          <option value="active">正常启用中</option>
          <option value="disabled">已停用冻结</option>
        </select>
      </div>

      <div v-if="filteredAccounts.length" class="crm-table-wrap">
        <table class="crm-table">
          <thead>
            <tr>
              <th>成员信息 / 登录邮箱</th>
              <th>手机号</th><th>所属部门</th>
              <th>岗位角色</th>
              <th>账号状态</th>
              <th>操作</th>
            </tr>
          </thead>
          <tbody>
            <template v-for="acc in filteredAccounts" :key="acc.id">
              <tr>
                <td>
                  <div class="acc-name-line">
                    <strong>{{ acc.name }} · {{ acc.englishName }}</strong>
                    <span class="code-pill tabular-nums">{{ acc.staffCode }}</span>
                    <span v-if="acc.isSuperAdmin" class="crm-badge crm-badge-brand">
                      <Crown :size="12" />
                      最高权限
                    </span>
                    <span
                      v-if="store.currentUser.value.name === acc.name"
                      class="crm-badge crm-badge-teal"
                    >
                      当前视角
                    </span>
                  </div>
                  <div class="sub-text">{{ acc.email }}</div>
                </td>
                <td class="tabular-nums">{{ acc.phone }}</td>
                <td>{{ acc.department }}</td>

                <td>
                  <span
                    class="crm-badge"
                    :class="{
                      'crm-badge-brand': acc.role === 'admin',
                      'crm-badge-info': acc.role === 'manager',
                      'crm-badge-warning': acc.role === 'auditor',
                      'crm-badge-neutral': acc.role === 'sales',
                    }"
                  >
                    {{ acc.roleLabel }}
                  </span>
                </td>

                <td>
                  <span v-if="acc.status === 'active'" class="crm-badge crm-badge-success">
                    <CheckCircle2 :size="12" />
                    正常启用
                  </span>
                  <span v-else class="crm-badge crm-badge-danger">
                    已停用冻结
                  </span>
                  <div class="sub-text tabular-nums">登录：{{ acc.lastLoginAt }}</div>
                </td>

                <td>
                  <div class="row-actions">
                    <button class="crm-btn crm-btn-soft crm-btn-sm" @click="detail = true; selected = acc">详细</button>
                    <button class="crm-btn crm-btn-outline crm-btn-sm" :aria-label="acc.name + ' 更多操作'" @click="openActions(acc,$event)">···</button>
                  </div>
                </td>
              </tr>
            </template>
          </tbody>
        </table>
      </div>

      <CrmEmptyState
        v-else
        title="未找到匹配的员工账号"
        description="请尝试清空搜索词，或点击右上角【新增员工账号】。"
      />
    </section>

    <!-- ==================== 视图 2：部门管理 ==================== -->
    <section v-else class="crm-card section-card">
      <div class="sec-head">
        <div>
          <h3>
            <Building2 :size="17" />
            一级部门管理
          </h3>
          <p>
            管理一级部门的创建、修改、启停与删除；支持为部门配置一名或多名管理人员，点击部门账号可直接查看该部门下的全部成员账号。
          </p>
        </div>
        <div class="head-cta">
          <button class="crm-btn crm-btn-primary" @click="openCreateDeptModal">
            <Plus :size="15" />
            新增一级部门
          </button>
        </div>
      </div>

      <div class="filter-strip">
        <div class="search-box">
          <Search :size="15" class="search-icon" />
          <input
            v-model="deptKeyword"
            class="crm-input search-input"
            placeholder="搜索部门编号、部门名称或管理人员..."
          />
        </div>
      </div>

      <div v-if="filteredDepartments.length" class="crm-table-wrap">
        <table class="crm-table">
          <thead>
            <tr>
              <th>部门编号</th>
              <th>部门名称</th>
              <th>管理人员</th>
              <th>部门账号</th>
              <th>状态</th>
              <th>部门操作</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="dept in filteredDepartments" :key="dept.id">
              <td>
                <span class="code-pill tabular-nums">{{ dept.deptCode }}</span>
              </td>
              <td>
                <strong class="primary-cell">{{ dept.deptName }}</strong>
              </td>
              <td>
                <div v-if="dept.leaderNames.length" class="leader-badges">
                  <span
                    v-for="leader in dept.leaderNames"
                    :key="leader"
                    class="crm-badge crm-badge-brand"
                  >
                    {{ leader }}
                  </span>
                </div>
                <span v-else class="sub-text">暂未指定</span>
              </td>
              <td class="tabular-nums">
                <button
                  type="button"
                  class="dept-member-btn"
                  :title="`点击查看「${dept.deptName}」关联员工账号`"
                  @click="openDeptMembersModal(dept)"
                >
                  <Users :size="13" />
                  <strong>{{ getDeptMembers(dept).length }}</strong>
                  <span>人</span>
                  <span class="member-btn-hint">查看账号</span>
                </button>
              </td>
              <td>
                <span
                  class="crm-badge"
                  :class="dept.status !== 'disabled' ? 'crm-badge-success' : 'crm-badge-neutral'"
                >
                  {{ dept.status !== 'disabled' ? '启用中' : '已停用' }}
                </span>
              </td>
              <td>
                <div class="row-actions">
                  <button
                    class="crm-btn crm-btn-outline crm-btn-sm"
                    @click="openEditDeptModal(dept)"
                  >
                    <Edit3 :size="13" />
                    编辑
                  </button>
                  <button
                    class="crm-btn crm-btn-outline crm-btn-sm"
                    @click="toggleDeptStatus(dept)"
                  >
                    {{ dept.status !== 'disabled' ? '停用' : '启用' }}
                  </button>
                  <button
                    class="crm-btn crm-btn-danger crm-btn-sm"
                    title="删除无成员的一级部门"
                    @click="deleteDepartment(dept)"
                  >
                    <Trash2 :size="13" />
                    删除
                  </button>
                </div>
              </td>
            </tr>
          </tbody>
        </table>
      </div>

      <CrmEmptyState
        v-else
        title="未找到匹配的一级部门"
        description="点击右上角【新增一级部门】即可创建新的部门。"
      />
    </section>

    <!-- 弹窗 1：新增 / 编辑一级部门 -->
    <div v-if="showDeptModal" class="modal-backdrop" @click.self="showDeptModal = false">
      <div class="crm-card modal-card" role="dialog" aria-modal="true" aria-label="一级部门配置">
        <button class="crm-btn crm-btn-outline crm-btn-sm close-modal" aria-label="关闭弹窗" @click="showDeptModal = false">
          <X :size="14" />
        </button>
        <div class="modal-head">
          <h3>{{ editingDeptId ? '修改一级部门' : '新增一级部门' }}</h3>
          <p>部门编号与部门名称独立维护，可设置一名或多名管理人员。</p>
        </div>
        <div class="modal-body form-grid-2">
          <label class="field-item">
            <span>部门编号 *</span>
            <input v-model="deptForm.deptCode" class="crm-input tabular-nums" placeholder="如：DEPT-04" />
          </label>
          <label class="field-item">
            <span>部门名称 *</span>
            <input v-model="deptForm.deptName" class="crm-input" placeholder="如：国际业务二部" />
          </label>
          <div class="field-item full-span">
            <div class="leader-picker-head">
              <span>管理人员（可多选，已选 {{ deptForm.leaderNames.length }} 人）</span>
              <button
                v-if="deptForm.leaderNames.length"
                type="button"
                class="link-clear-btn"
                @click="deptForm.leaderNames = []"
              >
                清空已选
              </button>
            </div>
            <div class="leader-multi-combo">
              <div
                class="lmc-input-shell"
                :class="{ open: leaderDropdownOpen }"
                @click="leaderDropdownOpen = true"
              >
                <span
                  v-for="name in deptForm.leaderNames"
                  :key="name"
                  class="selected-leader-pill"
                >
                  {{ name }}
                  <button
                    type="button"
                    class="remove-leader-x"
                    :aria-label="`移除管理人员 ${name}`"
                    @click.stop="toggleDeptLeader(name)"
                  >
                    <X :size="12" />
                  </button>
                </span>
                <input
                  v-model="leaderSearch"
                  type="text"
                  class="lmc-search-input"
                  :placeholder="deptForm.leaderNames.length ? '继续搜索添加管理人员...' : '搜索姓名、部门或工号，可选择多人...'"
                  @focus="leaderDropdownOpen = true"
                />
                <button
                  type="button"
                  class="lmc-toggle-btn"
                  aria-label="展开或收起管理人员下拉列表"
                  @click.stop="leaderDropdownOpen = !leaderDropdownOpen"
                >
                  {{ leaderDropdownOpen ? '▴' : '▾' }}
                </button>
              </div>
              <div v-if="leaderDropdownOpen" class="lmc-dropdown crm-card">
                <button
                  v-for="a in filteredLeaderCandidates"
                  :key="a.id"
                  type="button"
                  class="lmc-opt"
                  :class="{ selected: deptForm.leaderNames.includes(a.name) }"
                  @click="toggleDeptLeader(a.name)"
                >
                  <span class="lmc-check">{{ deptForm.leaderNames.includes(a.name) ? '✓' : '' }}</span>
                  <strong>{{ a.name }}</strong>
                  <span class="rd-dept-tag">{{ a.department }}</span>
                  <small>{{ a.roleLabel }} · {{ a.staffCode }}</small>
                </button>
                <div v-if="!filteredLeaderCandidates.length" class="rd-empty">未匹配到对应成员</div>
                <div class="lmc-foot">
                  <button type="button" class="crm-btn crm-btn-outline crm-btn-sm" @click="leaderDropdownOpen = false">完成选择</button>
                </div>
              </div>
            </div>
          </div>
          <label class="field-item full-span">
            <span>部门状态</span>
            <select v-model="deptForm.status" class="crm-select">
              <option value="active">启用中</option>
              <option value="disabled">已停用</option>
            </select>
          </label>
        </div>
        <div class="modal-foot">
          <button class="crm-btn crm-btn-outline" @click="showDeptModal = false">取消</button>
          <button class="crm-btn crm-btn-primary" @click="handleSaveDept">
            {{ editingDeptId ? '保存部门修改' : '确认创建部门' }}
          </button>
        </div>
      </div>
    </div>

    <!-- 弹窗 1B：点击部门人数查看该部门下的员工账号 -->
    <div
      v-if="viewingMembersDept"
      class="modal-backdrop"
      @click.self="viewingMembersDeptId = null"
    >
      <div
        class="crm-card modal-card modal-card-wide"
        role="dialog"
        aria-modal="true"
        :aria-label="`${viewingMembersDept.deptName}部门账号列表`"
      >
        <button
          class="crm-btn crm-btn-outline crm-btn-sm close-modal"
          aria-label="关闭弹窗"
          @click="viewingMembersDeptId = null"
        >
          <X :size="14" />
        </button>
        <div class="modal-head">
          <div class="acc-name-line">
            <span class="code-pill tabular-nums">{{ viewingMembersDept.deptCode }}</span>
            <h3>{{ viewingMembersDept.deptName }} · 部门账号明细</h3>
            <span class="crm-badge crm-badge-info tabular-nums">
              共 {{ viewingDeptAccounts.length }} 个账号
            </span>
          </div>
          <p>
            管理人员：{{
              viewingMembersDept.leaderNames.length
                ? viewingMembersDept.leaderNames.join('、')
                : '暂未指定'
            }}
          </p>
        </div>

        <div class="modal-body">
          <div v-if="viewingDeptAccounts.length" class="crm-table-wrap">
            <table class="crm-table">
              <thead>
                <tr>
                  <th>员工工号</th>
                  <th>账号姓名</th>
                  <th>登录邮箱 / 手机号</th>
                  <th>岗位角色</th>
                  <th>账号状态</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="acc in viewingDeptAccounts" :key="acc.id">
                  <td>
                    <span class="code-pill tabular-nums">{{ acc.staffCode }}</span>
                  </td>
                  <td>
                    <div class="acc-name-line">
                      <strong>{{ acc.name }}</strong>
                      <span
                        v-if="viewingMembersDept.leaderNames.includes(acc.name)"
                        class="crm-badge crm-badge-brand"
                      >
                        管理人员
                      </span>
                      <span v-if="acc.isSuperAdmin" class="crm-badge crm-badge-teal">
                        <Crown :size="11" />
                        最高权限
                      </span>
                    </div>
                  </td>
                  <td>
                    <div class="primary-cell">{{ acc.email }}</div>
                    <div class="sub-text tabular-nums">{{ acc.phone }}</div>
                  </td>
                  <td>
                    <span class="crm-badge crm-badge-neutral">{{ acc.roleLabel }}</span>
                  </td>
                  <td>
                    <span v-if="acc.status === 'active'" class="crm-badge crm-badge-success">
                      正常启用
                    </span>
                    <span v-else class="crm-badge crm-badge-danger">已停用冻结</span>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
          <CrmEmptyState
            v-else
            title="该部门下暂无员工账号"
            description="可在【账号管理】中新增账号或将现有账号归属调整至本部门。"
          />
        </div>

        <div class="modal-foot">
          <button class="crm-btn crm-btn-primary" @click="viewingMembersDeptId = null">
            关闭
          </button>
        </div>
      </div>
    </div>

    <div v-if="handingOver && handoverAssets" class="modal-backdrop" @click.self="handingOver = null">
      <form class="crm-card modal-card modal-card-wide" role="dialog" aria-modal="true" aria-label="业务交接" @submit.prevent="confirmHandover">
        <button type="button" class="crm-btn crm-btn-outline crm-btn-sm close-modal" aria-label="关闭弹窗" @click="handingOver = null">
          <X :size="14" />
        </button>
        <div class="modal-head">
          <h3>{{ handingOver.name }} · 可选式业务交接</h3>
          <p>勾选需要移交给接手人的业务项，未勾选的项目将保留在原成员名下；已交接客户的历史沟通与未结日程原承诺日期自动保留。</p>
        </div>
        <div class="modal-body" style="display: flex; flex-direction: column; gap: 14px; max-height: 62vh; overflow-y: auto">
          <div class="form-grid-2">
            <label class="field-item">
              <span>交接方式 *</span>
              <select v-model="handoverMode" class="crm-select" @change="onHandoverModeChange">
                <option value="all">全部移交（自动全选名下全部资产）</option>
                <option value="partial">部分移交（按资产/客户分类手动选择）</option>
              </select>
            </label>
            <div class="field-item">
              <span>移交对象 *</span>
              <div class="recipient-picker">
                <button
                  type="button"
                  class="crm-input recipient-trigger"
                  @click="recipientDropdownOpen = !recipientDropdownOpen"
                >
                  <span v-if="selectedRecipientAccount">
                    <strong>{{ selectedRecipientAccount.name }}</strong>
                    <small> · {{ selectedRecipientAccount.department }}（{{ selectedRecipientAccount.roleLabel }}）</small>
                  </span>
                  <span v-else class="recipient-ph">请选择移交对象</span>
                  <span class="recipient-caret">▾</span>
                </button>
                <div v-if="recipientDropdownOpen" class="recipient-dropdown crm-card">
                  <div class="rd-search">
                    <Search :size="13" class="rd-s-ico" />
                    <input
                      v-model="recipientSearch"
                      type="text"
                      class="crm-input rd-s-in"
                      placeholder="按部门名称或成员姓名搜索..."
                    />
                  </div>
                  <div class="rd-list">
                    <button
                      v-for="a in filteredRecipients"
                      :key="a.id"
                      type="button"
                      class="rd-opt"
                      :class="{ selected: recipientId === a.id }"
                      @click="pickRecipient(a)"
                    >
                      <span class="rd-dept-tag">{{ a.department }}</span>
                      <strong>{{ a.name }}</strong>
                      <small>{{ a.roleLabel }} · {{ a.staffCode }}</small>
                    </button>
                    <div v-if="!filteredRecipients.length" class="rd-empty">未匹配到对应部门或成员</div>
                  </div>
                </div>
              </div>
            </div>
          </div>

          <label v-if="handoverMode === 'all' && !handingOver.isSuperAdmin" class="disable-after-check">
            <input v-model="disableAfterHandover" type="checkbox" />
            <span>全部移交完成后同时停用「{{ handingOver.name }}」的登录账号</span>
          </label>

          <!-- 业务交接资产筛选工具栏（部分移交时支持按资产类别/客户分类手动筛选勾选；全部移交自动全选） -->
          <div class="ho-filter-bar">
            <input v-model="hoKeyword" class="crm-input ho-kw" placeholder="搜索客户名、线索名、商机或日程..." />
            <select v-model="hoTypeFilter" class="crm-select ho-sel" aria-label="资产类型">
              <option value="all">全部资产 ({{ handoverTotalCount }})</option>
              <option value="companies">公司客户 ({{ handoverAssets.companies.length }})</option>
              <option value="leads">个人线索 ({{ handoverAssets.leads.length }})</option>
              <option value="deals">在跟商机 ({{ handoverAssets.deals.length }})</option>
              <option value="tasks">未结日程 ({{ handoverAssets.tasks.length }})</option>
              <option value="segments">客户客群 ({{ handoverAssets.segments.length }})</option>
            </select>
            <select v-model="hoCountryFilter" class="crm-select ho-sel" aria-label="国家筛选">
              <option value="all">全部国家</option>
              <option v-for="ctry in hoCountryOptions" :key="ctry" :value="ctry">{{ ctry }}</option>
            </select>
            <select v-model="hoTierFilter" class="crm-select ho-sel" aria-label="会员等级">
              <option value="all">全部等级</option>
              <option value="Diamond">Diamond</option>
              <option value="Gold">Gold</option>
              <option value="Silver">Silver</option>
              <option value="Bronze">Bronze</option>
              <option value="Basic">Basic</option>
              <option value="None">非付费</option>
            </select>
            <select v-if="handoverMode === 'partial'" v-model="hoPickView" class="crm-select ho-sel" aria-label="勾选状态">
              <option value="all">全部状态</option>
              <option value="picked">仅看已选移交</option>
              <option value="retained">仅看保留项</option>
            </select>
            <button type="button" class="crm-btn crm-btn-outline crm-btn-sm" @click="resetHoFilters">重置</button>
          </div>

          <div class="handover-toolbar">
            <span v-if="handoverMode === 'all'" class="tabular-nums">
              当前为<strong>全部移交</strong>：已自动全选名下全部 <strong>{{ handoverTotalCount }}</strong> 项资产（如需指定挑选，请切换为「部分移交」）。
            </span>
            <span v-else class="tabular-nums">
              部分移交：已手动勾选 <strong>{{ handoverPickedCount }}</strong> 项 · 保留原名下 <strong>{{ handoverTotalCount - handoverPickedCount }}</strong> 项（共 {{ handoverTotalCount }} 项）
            </span>
            <div v-if="handoverMode === 'partial'" style="display: flex; gap: 6px; flex-wrap: wrap">
              <button type="button" class="crm-btn crm-btn-soft crm-btn-sm" @click="selectFilteredHandover(true)">全选当前筛选</button>
              <button type="button" class="crm-btn crm-btn-outline crm-btn-sm" @click="selectFilteredHandover(false)">取消当前筛选</button>
              <button type="button" class="crm-btn crm-btn-outline crm-btn-sm" @click="selectAllHandover(false)">清空已选</button>
            </div>
          </div>

          <div v-if="unlinkedCompanyWarning" class="ho-link-warn" role="alert">
            <span>{{ unlinkedCompanyWarning }}</span>
            <button type="button" class="crm-btn crm-btn-soft crm-btn-sm" @click="syncUnlinkedCompanyAssets">
              一键补全联动勾选
            </button>
          </div>

          <div v-if="(hoTypeFilter === 'all' || hoTypeFilter === 'companies') && filteredHoCompanies.length" class="ho-group">
            <div class="ho-group-hd">
              <strong>公司客户（显示 {{ filteredHoCompanies.length }} / 已选 {{ handoverMode === 'all' ? handoverAssets.companies.length : selectedCompanyIds.length }} 家；勾选公司自动联动商机与未结日程）</strong>
            </div>
            <div class="ho-check-grid">
              <label v-for="c in filteredHoCompanies" :key="c.id" class="ho-check-item" :class="{ picked: handoverMode === 'all' || selectedCompanyIds.includes(c.id) }">
                <input type="checkbox" :disabled="handoverMode === 'all'" :checked="handoverMode === 'all' || selectedCompanyIds.includes(c.id)" @change="toggleCompanyHandover(c.id)" />
                <span><strong>{{ c.name }}</strong><small>{{ c.country }} · {{ c.currentTier }} · {{ c.companyCode }}</small></span>
                <em class="ho-state-tag">{{ handoverMode === 'all' || selectedCompanyIds.includes(c.id) ? '移交' : '保留' }}</em>
              </label>
            </div>
          </div>

          <div v-if="(hoTypeFilter === 'all' || hoTypeFilter === 'leads') && filteredHoLeads.length" class="ho-group">
            <div class="ho-group-hd">
              <strong>个人线索（显示 {{ filteredHoLeads.length }} / 已选 {{ handoverMode === 'all' ? handoverAssets.leads.length : selectedLeadIds.length }} 条）</strong>
            </div>
            <div class="ho-check-grid">
              <label v-for="l in filteredHoLeads" :key="l.id" class="ho-check-item" :class="{ picked: handoverMode === 'all' || selectedLeadIds.includes(l.id) }">
                <input type="checkbox" :disabled="handoverMode === 'all'" :checked="handoverMode === 'all' || selectedLeadIds.includes(l.id)" @change="toggleIdInList(selectedLeadIds, l.id)" />
                <span><strong>{{ l.name }}</strong><small>{{ l.companyName }} · {{ l.country }}</small></span>
                <em class="ho-state-tag">{{ handoverMode === 'all' || selectedLeadIds.includes(l.id) ? '移交' : '保留' }}</em>
              </label>
            </div>
          </div>

          <div v-if="(hoTypeFilter === 'all' || hoTypeFilter === 'deals') && filteredHoDeals.length" class="ho-group">
            <div class="ho-group-hd">
              <strong>在跟商机（显示 {{ filteredHoDeals.length }} / 已选 {{ handoverMode === 'all' ? handoverAssets.deals.length : selectedDealIds.length }} 个）</strong>
            </div>
            <div class="ho-check-grid">
              <label v-for="d in filteredHoDeals" :key="d.id" class="ho-check-item" :class="{ picked: handoverMode === 'all' || selectedDealIds.includes(d.id) }">
                <input type="checkbox" :disabled="handoverMode === 'all'" :checked="handoverMode === 'all' || selectedDealIds.includes(d.id)" @change="toggleIdInList(selectedDealIds, d.id)" />
                <span><strong>{{ d.title }}</strong><small>{{ d.stage }} · ${{ d.estimatedUsd }}</small></span>
                <em class="ho-state-tag">{{ handoverMode === 'all' || selectedDealIds.includes(d.id) ? '移交' : '保留' }}</em>
              </label>
            </div>
          </div>

          <div v-if="(hoTypeFilter === 'all' || hoTypeFilter === 'tasks') && filteredHoTasks.length" class="ho-group">
            <div class="ho-group-hd">
              <strong>未结日程（显示 {{ filteredHoTasks.length }} / 已选 {{ handoverMode === 'all' ? handoverAssets.tasks.length : selectedTaskIds.length }} 条）</strong>
            </div>
            <div class="ho-check-grid">
              <label v-for="t in filteredHoTasks" :key="t.id" class="ho-check-item" :class="{ picked: handoverMode === 'all' || selectedTaskIds.includes(t.id) }">
                <input type="checkbox" :disabled="handoverMode === 'all'" :checked="handoverMode === 'all' || selectedTaskIds.includes(t.id)" @change="toggleIdInList(selectedTaskIds, t.id)" />
                <span><strong>{{ t.title }}</strong><small>承诺日：{{ t.dueDate }}</small></span>
                <em class="ho-state-tag">{{ handoverMode === 'all' || selectedTaskIds.includes(t.id) ? '移交' : '保留' }}</em>
              </label>
            </div>
          </div>

          <div v-if="(hoTypeFilter === 'all' || hoTypeFilter === 'segments') && filteredHoSegments.length" class="ho-group">
            <div class="ho-group-hd">
              <strong>客户客群（显示 {{ filteredHoSegments.length }} / 已选 {{ handoverMode === 'all' ? handoverAssets.segments.length : selectedSegmentIds.length }} 个）</strong>
            </div>
            <div class="ho-check-grid">
              <label v-for="s in filteredHoSegments" :key="s.id" class="ho-check-item" :class="{ picked: handoverMode === 'all' || selectedSegmentIds.includes(s.id) }">
                <input type="checkbox" :disabled="handoverMode === 'all'" :checked="handoverMode === 'all' || selectedSegmentIds.includes(s.id)" @change="toggleIdInList(selectedSegmentIds, s.id)" />
                <span><strong>{{ s.name }}</strong><small>{{ s.segmentType === 'dynamic' ? '动态客群' : '固定客群' }} · {{ s.batches.length }} 个批次</small></span>
                <em class="ho-state-tag">{{ handoverMode === 'all' || selectedSegmentIds.includes(s.id) ? '移交' : '保留' }}</em>
              </label>
            </div>
          </div>

          <div v-if="!filteredHoCompanies.length && !filteredHoLeads.length && !filteredHoDeals.length && !filteredHoTasks.length && !filteredHoSegments.length" class="menu-empty-hint" style="padding: 18px; text-align: center; color: #78716C; background: #FAF9F6; border-radius: 8px">
            {{ handoverTotalCount ? '当前筛选条件下暂无匹配资产，请调整筛选条件。' : '该成员名下当前没有在跟客户、线索、商机或未结日程。' }}
          </div>
        </div>
        <div class="modal-foot">
          <button type="button" class="crm-btn crm-btn-outline" @click="handingOver = null">取消</button>
          <button class="crm-btn crm-btn-primary" :disabled="!recipientId">
            {{ handoverMode === 'all' ? (disableAfterHandover ? `确认全部移交(${handoverTotalCount}项)并停用` : `确认全部移交(${handoverTotalCount}项)`) : `确认部分移交(${handoverPickedCount}项)` }}
          </button>
        </div>
      </form>
    </div>

    <AccountEditor v-if="selected" :account="selected" :detail="detail" manage @close="selected = null" />
    <Teleport to="body">
      <div v-if="menu" class="action-mask" @click="menu = null" @wheel="menu = null">
        <div class="action-menu crm-card" :style="menuStyle">
          <button @click="detail = false; selected = menu">编辑</button>
          <button @click="openHandover(menu)">业务交接</button>
          <button @click="openResetPasswordModal(menu)">重置密码</button>
          <button :disabled="menu.isSuperAdmin" @click="toggleAccountStatus(menu)">{{ menu.status === 'active' ? '停用' : '启用' }}</button>
          <button v-if="!menu.isSystemSeed && !menu.isSuperAdmin" @click="deleteCustomAccount(menu)">删除账号</button>
          <button v-if="menu.status === 'active' && canSwitchSandboxStaff(menu.id) && store.currentUser.value.id !== menu.id" @click="store.switchCurrentUser(menu.id)">切换视角</button>
        </div>
      </div>
    </Teleport>
    <div v-if="showAccountModal" class="modal-backdrop" @click.self="showAccountModal = false">
      <div class="crm-card modal-card" role="dialog" aria-modal="true" aria-label="员工账号配置">
        <button class="crm-btn crm-btn-outline crm-btn-sm close-modal" aria-label="关闭弹窗" @click="showAccountModal = false">
          <X :size="14" />
        </button>
        <div class="modal-head">
          <h3>新增员工 CRM 账号</h3>
          <p>创建账号后，系统将在【权限管理】中自动生成该员工独立的 01~07 模块权限档案，支持随时单独配置。</p>
        </div>
        <div class="modal-body form-grid-2">
          <label class="field-item">
            <span>中文姓名 *</span>
            <input v-model="accountForm.name" class="crm-input" placeholder="请输入真实姓名" />
          </label>
          <label class="field-item">英文姓名 *<input v-model="accountForm.englishName" class="crm-input" /></label>
          <label class="field-item">
            <span>企业登录邮箱 *</span>
            <input v-model="accountForm.email" class="crm-input" placeholder="name@sunshinescrap.com" />
          </label>
          <label class="field-item">
            <span>手机号码 *</span>
            <input v-model="accountForm.phone" class="crm-input" placeholder="138-xxxx-xxxx" />
          </label>
          <label class="field-item">
            <span>系统角色权限基准 *</span>
            <select v-model="accountForm.role" class="crm-select" @change="syncRoleLabelByRole">
              <option value="sales">业务员 (Sales)</option>
              <option value="manager">业务组长 / 主管 (Manager)</option>
              <option value="auditor">风控审核岗 (Auditor · 仅阅审批)</option>
              <option value="admin">系统管理员 (Admin · 最高权限)</option>
            </select>
          </label>
          <label class="field-item">
            <span>所属一级部门 *</span>
            <select v-model="accountForm.department" class="crm-select">
              <option v-for="d in adminState.departments" :key="d.id" :value="d.deptName">
                {{ d.deptCode }} · {{ d.deptName }}
              </option>
            </select>
          </label>
          <label class="field-item">
            <span>职位</span>
            <input v-model="accountForm.roleLabel" class="crm-input" />
          </label>
          <label class="field-item">
            <span>初始登录密码 *</span>
            <input v-model="accountForm.initialPassword" type="password" class="crm-input" />
          </label>
        </div>
        <div class="modal-foot">
          <button class="crm-btn crm-btn-outline" @click="showAccountModal = false">取消</button>
          <button class="crm-btn crm-btn-primary" @click="handleSaveAccount">
            确认创建账号
          </button>
        </div>
      </div>
    </div>

    <!-- 弹窗 3：重置员工登录密码 -->
    <div v-if="resettingPasswordAcc" class="modal-backdrop" @click.self="resettingPasswordAcc = null">
      <div class="crm-card modal-card" role="dialog" aria-modal="true" aria-label="重置登录密码" style="width: min(460px, 100%)">
        <button class="crm-btn crm-btn-outline crm-btn-sm close-modal" aria-label="关闭弹窗" @click="resettingPasswordAcc = null">
          <X :size="14" />
        </button>
        <div class="modal-head">
          <h3>重置员工登录密码：{{ resettingPasswordAcc.name }}</h3>
          <p>工号：{{ resettingPasswordAcc.staffCode }} · 登录账号：{{ resettingPasswordAcc.email }}</p>
        </div>
        <div class="modal-body">
          <label class="field-item">
            <span>新临时登录密码（员工首次登录后须修改） *</span>
            <input v-model="newPasswordInput" class="crm-input" />
          </label>
        </div>
        <div class="modal-foot">
          <button class="crm-btn crm-btn-outline" @click="resettingPasswordAcc = null">取消</button>
          <button class="crm-btn crm-btn-primary" @click="confirmResetPassword">确认重置密码</button>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.action-mask { position:fixed; inset:0; z-index:4000 }
.action-menu { position:absolute; width:150px; display:grid; background:white; padding:6px; box-shadow:0 8px 32px #15264226 }
.action-menu button { padding:10px 14px; text-align:left; cursor:pointer; border:none; background:transparent; border-radius:6px }
.action-menu button:hover { background:#f1f5f9 }
.action-menu button:disabled { opacity:.45; cursor:not-allowed }
.handover-toolbar { display:flex; align-items:center; justify-content:space-between; gap:10px; flex-wrap:wrap; padding:10px 14px; border-radius:8px; background:#F5F2EC; border:1px solid #E5E0D8; font-size:12.5px; color:#57534E }
.ho-link-warn { display:flex; align-items:center; justify-content:space-between; gap:10px; flex-wrap:wrap; padding:10px 14px; border-radius:8px; background:#FFFBEB; border:1px solid #F5D093; color:#92400E; font-size:12.5px }
.ho-filter-bar { display:flex; align-items:center; gap:8px; flex-wrap:wrap }
.ho-kw { flex:1 1 160px; height:32px; font-size:12.5px }
.ho-sel { height:32px; font-size:12.5px; padding-inline:8px }
.recipient-picker { position:relative }
.recipient-trigger { width:100%; display:flex; align-items:center; justify-content:space-between; gap:8px; cursor:pointer; text-align:left; background:#fff }
.recipient-trigger small { color:#78716C; font-size:12px }
.recipient-ph { color:#A8A29E }
.recipient-caret { color:#78716C; flex-shrink:0 }
.recipient-dropdown { position:absolute; left:0; right:0; top:calc(100% + 4px); z-index:40; background:#fff; border:1px solid #E5E0D8; border-radius:9px; box-shadow:0 8px 24px rgba(41,37,36,0.12); padding:8px; display:flex; flex-direction:column; gap:6px }
.rd-search { position:relative }
.rd-s-ico { position:absolute; left:9px; top:50%; transform:translateY(-50%); color:#A8A29E }
.rd-s-in { width:100%; height:30px; padding-left:28px; font-size:12px }
.rd-list { max-height:190px; overflow-y:auto; display:flex; flex-direction:column; gap:3px }
.rd-opt { border:0; background:transparent; width:100%; text-align:left; padding:7px 9px; border-radius:7px; display:flex; align-items:center; gap:7px; cursor:pointer; font-size:12.5px }
.rd-opt:hover { background:#F5F2EC }
.rd-opt.selected { background:#FFF5EC; color:#C25311 }
.rd-dept-tag { font-size:11px; padding:1px 6px; border-radius:4px; background:#F2EFEA; color:#57534E; flex-shrink:0 }
.rd-opt strong { color:#1C1917 }
.rd-opt small { color:#78716C; font-size:11.5px; margin-left:auto }
.rd-empty { padding:12px; text-align:center; font-size:12px; color:#78716C }
.leader-multi-combo { position:relative }
.lmc-input-shell {
  min-height:38px; padding:4px 8px; border-radius:8px; border:1px solid var(--crm-border-strong);
  background:#fff; display:flex; align-items:center; flex-wrap:wrap; gap:6px; cursor:text;
}
.lmc-input-shell.open { border-color:var(--crm-brand); box-shadow:var(--crm-focus-ring) }
.lmc-search-input {
  flex:1 1 120px; min-width:100px; height:26px; border:0; outline:0; background:transparent; font-size:12.5px; color:#1C1917;
}
.lmc-toggle-btn { border:0; background:none; color:#78716C; cursor:pointer; padding:2px 4px; font-size:12px }
.lmc-dropdown {
  position:absolute; left:0; right:0; top:calc(100% + 4px); z-index:45; background:#fff;
  border:1px solid #E5E0D8; border-radius:9px; box-shadow:0 10px 26px rgba(41,37,36,0.14);
  padding:6px; max-height:230px; overflow-y:auto; display:flex; flex-direction:column; gap:3px;
}
.lmc-opt {
  border:0; background:transparent; width:100%; text-align:left; padding:7px 9px; border-radius:7px;
  display:flex; align-items:center; gap:8px; cursor:pointer; font-size:12.5px;
}
.lmc-opt:hover { background:#F5F2EC }
.lmc-opt.selected { background:#FFF5EC }
.lmc-check {
  width:16px; height:16px; border-radius:4px; border:1px solid #D6D3CD; background:#fff;
  display:grid; place-items:center; font-size:11px; font-weight:700; color:#fff; flex-shrink:0;
}
.lmc-opt.selected .lmc-check { background:var(--crm-brand); border-color:var(--crm-brand) }
.lmc-opt strong { color:#1C1917 }
.lmc-opt small { color:#78716C; font-size:11.5px; margin-left:auto }
.lmc-foot { display:flex; justify-content:flex-end; padding-top:6px; margin-top:4px; border-top:1px solid #EFECE6 }
.disable-after-check { display:inline-flex; align-items:center; gap:7px; font-size:12.5px; color:#57534E; cursor:pointer }
.handover-toolbar strong { color:#1C1917 }
.ho-group { display:flex; flex-direction:column; gap:8px }
.ho-group-hd { font-size:12.5px; color:#1C1917 }
.ho-check-grid { display:grid; grid-template-columns:repeat(2,minmax(0,1fr)); gap:8px }
.ho-check-item { display:flex; align-items:center; gap:8px; padding:8px 10px; border-radius:8px; border:1px solid #EAE6DF; background:#FAF9F6; cursor:pointer; font-size:12px }
.ho-check-item.picked { background:#FFF5EC; border-color:#F2D6BE }
.ho-check-item span { flex:1; min-width:0; display:flex; flex-direction:column; gap:2px }
.ho-check-item strong { color:#1C1917; overflow:hidden; text-overflow:ellipsis; white-space:nowrap }
.ho-check-item small { color:#78716C; font-size:11px }
.ho-state-tag { font-style:normal; font-size:11px; padding:1px 6px; border-radius:4px; background:#EAE6DF; color:#57534E }
.ho-check-item.picked .ho-state-tag { background:#ED6D1E; color:#fff }
.org-tab-wrap {
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.sub-switcher {
  padding: 10px;
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 10px;
}

.sub-switch-btn {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 12px 16px;
  border-radius: 10px;
  border: 1px solid var(--crm-border);
  background: var(--crm-bg-subtle);
  text-align: left;
  transition: all 0.15s;
}

.sub-switch-btn strong {
  display: block;
  font-size: 14px;
  color: var(--crm-ink);
}

.sub-switch-btn span {
  display: block;
  margin-top: 2px;
  font-size: 12px;
  color: var(--crm-text-muted);
}

.sub-switch-btn.active {
  border-color: var(--crm-brand);
  background: var(--crm-brand-soft);
}

.sub-switch-btn.active strong {
  color: var(--crm-brand-active);
}

.section-card {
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

.sec-head > div:first-child {
  flex: 1;
  min-width: 240px;
}

.sec-head h3 {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 16px;
  color: var(--crm-ink);
}

.sec-head p {
  margin-top: 4px;
  font-size: 12.5px;
  color: var(--crm-text-muted);
  line-height: 1.6;
}

.head-cta {
  display: flex;
  gap: 8px;
  flex-wrap: wrap;
}

.filter-strip {
  display: flex;
  gap: 10px;
  margin-bottom: 14px;
  flex-wrap: wrap;
}

.search-box {
  position: relative;
  flex: 1;
  min-width: 220px;
}

.search-icon {
  position: absolute;
  left: 11px;
  top: 50%;
  transform: translateY(-50%);
  color: var(--crm-text-subtle);
}

.search-input {
  width: 100%;
  padding-left: 34px;
}

.acc-name-line {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
}

.code-pill {
  display: inline-block;
  white-space: nowrap;
  font-family: var(--crm-font-mono);
  font-size: 11px;
  padding: 1px 6px;
  border-radius: 4px;
  background: var(--crm-bg-hover);
  color: var(--crm-text-secondary);
}

.primary-cell {
  font-weight: 500;
  color: var(--crm-ink);
}

.sub-text {
  margin-top: 3px;
  font-size: 12px;
  color: var(--crm-text-muted);
}

.leader-badges {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.dept-member-btn {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 5px 11px;
  border-radius: 8px;
  font-size: 12.5px;
  background: #fff;
  border: 1px solid var(--crm-brand-border);
  color: var(--crm-brand-active);
  cursor: pointer;
  transition: all 0.15s;
}

.dept-member-btn:hover {
  background: var(--crm-brand-soft);
  border-color: var(--crm-brand);
}

.dept-member-btn .member-btn-hint {
  margin-left: 2px;
  padding-left: 6px;
  border-left: 1px solid var(--crm-brand-border);
  font-size: 11.5px;
  color: var(--crm-text-secondary);
}

.dept-member-btn:hover .member-btn-hint {
  color: var(--crm-brand-active);
}

.leader-picker-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.link-clear-btn {
  border: 0;
  background: none;
  padding: 0;
  font-size: 12px;
  color: var(--crm-brand-active);
  cursor: pointer;
}

.link-clear-btn:hover {
  text-decoration: underline;
}

.selected-leaders-bar {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  padding: 8px 10px;
  border-radius: 8px;
  background: var(--crm-brand-soft);
  border: 1px solid var(--crm-brand-border);
}

.selected-leader-pill {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 3px 8px;
  border-radius: 999px;
  background: #fff;
  border: 1px solid var(--crm-brand-border);
  color: var(--crm-brand-active);
  font-size: 12px;
  font-weight: 500;
}

.remove-leader-x {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  border: 0;
  background: none;
  padding: 1px;
  color: var(--crm-brand-active);
  cursor: pointer;
  border-radius: 50%;
}

.remove-leader-x:hover {
  background: var(--crm-brand-soft);
}

.leader-checkbox-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 8px;
  max-height: 210px;
  overflow-y: auto;
  padding: 2px;
}

.leader-option-btn {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 8px 10px;
  border-radius: 8px;
  border: 1px solid var(--crm-border);
  background: var(--crm-bg-subtle);
  text-align: left;
  cursor: pointer;
  transition: all 0.14s;
}

.leader-option-btn:hover {
  border-color: var(--crm-brand-border);
  background: #fff;
}

.leader-option-btn.selected {
  border-color: var(--crm-brand);
  background: var(--crm-brand-soft);
}

.leader-check-indicator {
  width: 16px;
  height: 16px;
  border-radius: 4px;
  border: 1px solid var(--crm-border-strong);
  background: #fff;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  color: var(--crm-brand);
  flex: none;
}

.leader-option-btn.selected .leader-check-indicator {
  border-color: var(--crm-brand);
}

.leader-opt-main {
  display: flex;
  flex-direction: column;
  min-width: 0;
}

.leader-opt-main strong {
  font-size: 13px;
  color: var(--crm-ink);
}

.leader-opt-main small {
  font-size: 11.5px;
  color: var(--crm-text-muted);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.row-actions {
  display: flex;
  gap: 6px;
  flex-wrap: wrap;
}

.empty-inline {
  font-size: 12.5px;
  color: var(--crm-text-muted);
}

/* Modal Styles */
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
  max-height: 92vh;
  overflow-y: auto;
  padding: 22px 26px;
  box-shadow: var(--crm-shadow-md);
}

.modal-card.modal-card-wide {
  width: min(780px, 100%);
}

.modal-card.modal-card-wide :deep(.crm-table) {
  min-width: 0;
  width: 100%;
}

.close-modal {
  position: absolute;
  right: 20px;
  top: 20px;
}

.modal-head {
  padding-right: 36px;
}

.modal-head h3 {
  font-size: 17px;
  color: var(--crm-ink);
}

.modal-head p {
  margin-top: 6px;
  font-size: 12.5px;
  color: var(--crm-text-muted);
  line-height: 1.6;
}

.modal-body {
  margin: 18px 0;
}

.form-grid-2 {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 14px;
}

.field-item {
  display: flex;
  flex-direction: column;
  gap: 6px;
  font-size: 12.5px;
  color: var(--crm-text-secondary);
}

.field-item.full-span {
  grid-column: 1 / -1;
}

.modal-foot {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
}

@media (max-width: 820px) {
  .sub-switcher,
  .form-grid-2,
  .leader-checkbox-grid {
    grid-template-columns: minmax(0, 1fr);
  }
}
</style>
