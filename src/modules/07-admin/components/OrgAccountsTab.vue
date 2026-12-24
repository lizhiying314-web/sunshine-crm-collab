<script setup lang="ts">
import { computed, reactive, ref } from 'vue'
import {
  Building2,
  CheckCircle2,
  Crown,
  Edit3,
  ExternalLink,
  KeyRound,
  Plus,
  Power,
  Search,
  Trash2,
  UserCheck,
  UserPlus,
  Users,
  X,
} from 'lucide-vue-next'
import type { UserRole } from '../../../shared/types'
import { CrmEmptyState, CrmStatCard } from '../../../shared/ui'
import { formatNowTimestamp, notifyToast, useCrmStore } from '../../../shared/crmSharedStore'
import type { AdminAccountItem, DepartmentGroup } from '../adminTypes'
import { useAdminState } from '../useAdminState'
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
} = useAdminState()

// 支持由中间二级类目菜单直接驱动展示「部门管理」或「账号管理」
const internalSubView = ref<'accounts' | 'departments'>('accounts')
const subView = computed({
  get: () => props.mode || internalSubView.value,
  set: (v) => {
    internalSubView.value = v
  },
})

// ================= 部门统计与部门管理 =================
const deptKeyword = ref('')

function getDeptStats(dept: DepartmentGroup) {
  const members = adminState.accounts.filter(
    (a) => a.groupName === dept.groupName || (a.department === dept.deptName && adminState.departments.filter((d) => d.deptName === dept.deptName).length === 1)
  )
  const memberNames = new Set(members.map((m) => m.name))
  const companyCount = store.state.companies.filter(
    (c) => c.ownerName && memberNames.has(c.ownerName)
  ).length
  const leadCount = store.state.leads.filter(
    (l) => l.ownerName && memberNames.has(l.ownerName)
  ).length
  return {
    memberCount: members.length,
    memberNames: members.map((m) => m.name),
    companyCount,
    leadCount,
  }
}

const filteredDepartments = computed(() => {
  const q = deptKeyword.value.trim().toLowerCase()
  if (!q) return adminState.departments
  return adminState.departments.filter(
    (d) =>
      d.deptName.toLowerCase().includes(q) ||
      d.groupName.toLowerCase().includes(q) ||
      d.deptCode.toLowerCase().includes(q) ||
      d.leaderName.toLowerCase().includes(q)
  )
})

const showDeptModal = ref(false)
const editingDeptId = ref<string | null>(null)
const deptForm = reactive({
  deptName: '',
  groupName: '',
  parentDept: '平台总经办',
  leaderName: '黄家宝',
  status: 'active' as 'active' | 'disabled',
  description: '',
})

function openCreateDeptModal() {
  if (!requireAdminAction('新增组织部门')) return
  editingDeptId.value = null
  deptForm.deptName = '国际业务二部'
  deptForm.groupName = '亚太再生塑料组 (C组)'
  deptForm.parentDept = '平台总经办'
  deptForm.leaderName = '黄家宝'
  deptForm.status = 'active'
  deptForm.description = '负责东南亚与日韩再生颗粒供需撮合与会员开发'
  showDeptModal.value = true
}

function openEditDeptModal(dept: DepartmentGroup) {
  if (!requireAdminAction('编辑组织部门')) return
  editingDeptId.value = dept.id
  deptForm.deptName = dept.deptName
  deptForm.groupName = dept.groupName
  deptForm.parentDept = dept.parentDept || '正阳信息总部'
  deptForm.leaderName = dept.leaderName
  deptForm.status = dept.status || 'active'
  deptForm.description = dept.description
  showDeptModal.value = true
}

function handleSaveDept() {
  if (!requireAdminAction('保存组织部门配置')) return
  if (adminState.departments.some(d => d.id !== editingDeptId.value && d.groupName === deptForm.groupName.trim())) {
    notifyToast('业务组别名称已存在，请使用不同名称以区分员工归属', 'warning')
    return
  }
  if (!deptForm.deptName.trim() || !deptForm.groupName.trim()) {
    notifyToast('请填写完整的部门名称与业务组别名称', 'warning')
    return
  }

  if (editingDeptId.value) {
    const target = adminState.departments.find((d) => d.id === editingDeptId.value)
    if (!target) return
    const oldGroup = target.groupName
    const oldDept = target.deptName
    const before = `${target.deptName} / ${target.groupName}（负责人：${target.leaderName}）`

    target.deptName = deptForm.deptName.trim()
    target.groupName = deptForm.groupName.trim()
    target.parentDept = deptForm.parentDept.trim() || '正阳信息总部'
    target.leaderName = deptForm.leaderName.trim() || '刘刚'
    target.status = deptForm.status
    target.description = deptForm.description.trim()

    // 若组名或一级部门名变更，同步级联更新归属该组的员工账号
    if (oldGroup !== target.groupName || oldDept !== target.deptName) {
      adminState.accounts.forEach((a) => {
        if (a.groupName === oldGroup) {
          a.groupName = target.groupName
          a.department = target.deptName
        }
      })
    }

    appendAuditLog({
      actionCategory: '部门与账号管理',
      riskLevel: 'normal',
      targetLabel: `${target.deptName} · ${target.groupName}`,
      summary: `编辑部门与业务组信息，指定负责人：${target.leaderName}`,
      beforeSnapshot: before,
      afterSnapshot: `${target.deptName} / ${target.groupName}（负责人：${target.leaderName}）`,
    })
    notifyToast(`已更新部门组别「${target.deptName} · ${target.groupName}」`)
  } else {
    const maxDeptSeq = adminState.departments.reduce((max, d) => {
      const m = d.deptCode.match(/(\d+)$/)
      return m ? Math.max(max, Number(m[1])) : max
    }, 0)
    const nextCode = `DEPT-${String(maxDeptSeq + 1).padStart(2, '0')}`
    const created: DepartmentGroup = {
      id: `dept-${Date.now()}`,
      deptCode: nextCode,
      deptName: deptForm.deptName.trim(),
      groupName: deptForm.groupName.trim(),
      parentDept: deptForm.parentDept.trim() || '平台总经办',
      leaderName: deptForm.leaderName.trim() || '刘刚',
      status: deptForm.status,
      description: deptForm.description.trim() || '新建业务组织单元',
    }
    adminState.departments.push(created)

    appendAuditLog({
      actionCategory: '部门与账号管理',
      riskLevel: 'normal',
      targetLabel: `${created.deptName} / ${created.groupName}`,
      summary: `新增部门与业务组别（编号 ${created.deptCode}），负责人：${created.leaderName}`,
    })
    store.pushBusEvent(
      '07 平台管理',
      '02 数据看板 / 06 公司客户',
      store.currentUser.value.name,
      `新增部门组别「${created.deptName} · ${created.groupName}」`
    )
    notifyToast(`已新增部门组别：${created.deptName} · ${created.groupName}`)
  }

  showDeptModal.value = false
}

function toggleDeptStatus(dept: DepartmentGroup) {
  if (!requireAdminAction('启停组织部门')) return
  dept.status = dept.status === 'active' ? 'disabled' : 'active'
  appendAuditLog({
    actionCategory: '部门与账号管理',
    targetLabel: `${dept.deptName} · ${dept.groupName}`,
    summary: `${dept.status === 'active' ? '启用' : '停用'}部门组别「${dept.groupName}」`,
  })
  notifyToast(`部门组别「${dept.groupName}」已${dept.status === 'active' ? '启用' : '停用'}`)
}

function deleteDepartment(dept: DepartmentGroup) {
  if (!requireAdminAction('删除组织部门')) return
  const memberCount = getDeptStats(dept).memberCount
  if (memberCount > 0) {
    notifyToast(
      `无法直接删除：组别「${dept.groupName}」下仍有 ${memberCount} 名员工账号，请先在账号管理中调整其归属部门！`,
      'warning'
    )
    return
  }
  adminState.departments = adminState.departments.filter((d) => d.id !== dept.id)
  appendAuditLog({
    actionCategory: '部门与账号管理',
    riskLevel: 'sensitive',
    targetLabel: `${dept.deptName} · ${dept.groupName}`,
    summary: `删除空置部门组别「${dept.deptName} · ${dept.groupName}」`,
  })
  notifyToast(`已删除部门组别「${dept.groupName}」`, 'info')
}

// ================= 员工账号管理 =================
const keyword = ref('')
const deptFilter = ref('all')
const roleFilter = ref<'all' | UserRole>('all')
const statusFilter = ref<'all' | 'active' | 'disabled'>('all')
const expandedAssetAccountId = ref<string | null>(null)

const deptOptions = computed(() => {
  return Array.from(new Set(adminState.departments.map((d) => d.deptName)))
})

function getAccountAssets(staffName: string) {
  const companies = store.state.companies.filter((c) => c.ownerName === staffName)
  const leads = store.state.leads.filter((l) => l.ownerName === staffName)
  const openTasks = store.state.tasks.filter(
    (t) => t.ownerName === staffName && t.status !== 'completed'
  )
  return {
    companies,
    leads,
    openTasks,
  }
}

const filteredAccounts = computed(() => {
  const q = keyword.value.trim().toLowerCase()
  return adminState.accounts.filter((acc) => {
    if (deptFilter.value !== 'all' && !acc.department.includes(deptFilter.value)) return false
    if (roleFilter.value !== 'all' && acc.role !== roleFilter.value) return false
    if (statusFilter.value !== 'all' && acc.status !== statusFilter.value) return false
    if (!q) return true
    return (
      acc.name.toLowerCase().includes(q) ||
      acc.staffCode.toLowerCase().includes(q) ||
      acc.email.toLowerCase().includes(q) ||
      acc.groupName.toLowerCase().includes(q) ||
      acc.roleLabel.toLowerCase().includes(q)
    )
  })
})

const showAccountModal = ref(false)
const editingAccountId = ref<string | null>(null)
const accountForm = reactive({
  name: '',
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
  editingAccountId.value = null
  accountForm.name = ''
  accountForm.email = ''
  accountForm.phone = ''
  const firstDept = adminState.departments[1] || adminState.departments[0]
  accountForm.department = firstDept?.deptName || '国际业务一部'
  accountForm.groupName = firstDept?.groupName || '北美与欧洲大客户组 (A组)'
  accountForm.role = 'sales'
  accountForm.roleLabel = '业务员'
  accountForm.initialPassword = 'Sun@2026ChangeMe'
  accountForm.isSuperAdmin = false
  showAccountModal.value = true
}

function openEditAccountModal(acc: AdminAccountItem) {
  if (!requireAdminAction('编辑员工账号角色与归属')) return
  editingAccountId.value = acc.id
  accountForm.name = acc.name
  accountForm.email = acc.email
  accountForm.phone = acc.phone
  accountForm.department = acc.department
  accountForm.groupName = acc.groupName
  accountForm.role = acc.role
  accountForm.roleLabel = acc.roleLabel
  accountForm.initialPassword = ''
  accountForm.isSuperAdmin = acc.isSuperAdmin
  showAccountModal.value = true
}

function onGroupSelectChange() {
  const matchedDept = adminState.departments.find((d) => d.groupName === accountForm.groupName)
  if (matchedDept) {
    accountForm.department = matchedDept.deptName
  }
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
  const duplicate = adminState.accounts.some(a => a.id !== editingAccountId.value &&
    (a.name === accountForm.name.trim() || a.email.toLowerCase() === accountForm.email.trim().toLowerCase()))
  if (duplicate) {
    notifyToast('姓名或登录邮箱已存在，无法区分业务归属', 'warning')
    return
  }
  if (!accountForm.name.trim() || !accountForm.email.trim()) {
    notifyToast('请填写员工姓名与企业登录邮箱', 'warning')
    return
  }
  if (editingAccountId.value) {
    const target = adminState.accounts.find((a) => a.id === editingAccountId.value)
    if (!target) return
    if (target.id === 'staff-liu' && accountForm.role !== 'admin') {
      notifyToast('安全保护：系统最高管理员（刘刚）不可降级角色！', 'warning')
      return
    }
    const oldName = target.name
    const oldRole = target.role
    const newName = accountForm.name.trim()
    const before = `${target.name} · ${target.department}/${target.groupName} · ${target.roleLabel}`

    target.name = newName
    target.email = accountForm.email.trim()
    target.phone = accountForm.phone.trim() || '-'
    target.department = accountForm.department
    target.groupName = accountForm.groupName
    target.role = accountForm.role
    target.roleLabel = accountForm.roleLabel
    target.isSuperAdmin = target.id === 'staff-liu' ? true : accountForm.isSuperAdmin

    // 若姓名变更，事务级级联更新跨模块 Store 与部门/权限表中的负责人关联引用，防止产生数据孤岛
    if (oldName !== newName) {
      store.state.companies.forEach((c) => {
        if (c.ownerName === oldName) c.ownerName = newName
        c.deals.forEach((d) => {
          if (d.ownerName === oldName) d.ownerName = newName
        })
      })
      store.state.leads.forEach((l) => {
        if (l.ownerName === oldName) l.ownerName = newName
      })
      store.state.tasks.forEach((t) => {
        if (t.ownerName === oldName) t.ownerName = newName
      })
      store.state.companySegments.forEach((s) => {
        if (s.ownerName === oldName) s.ownerName = newName
      })
      adminState.departments.forEach((d) => {
        if (d.leaderName === oldName) d.leaderName = newName
      })
    }

    // 同步对应账号的权限档案姓名与角色基准
    const permIdx = adminState.permissions.findIndex((p) => p.accountId === target.id)
    if (permIdx >= 0) {
      if (oldRole !== target.role) {
        adminState.permissions[permIdx] = buildPermissionProfileForAccount(target)
      } else {
        adminState.permissions[permIdx].accountName = newName
        adminState.permissions[permIdx].isSuperAdmin = target.isSuperAdmin
      }
    } else {
      adminState.permissions.push(buildPermissionProfileForAccount(target))
    }

    appendAuditLog({
      actionCategory: '部门与账号管理',
      riskLevel: 'sensitive',
      targetLabel: `${target.name} (${target.staffCode})`,
      summary: `修改员工账号部门与岗位信息：${target.department} · ${target.groupName} · ${target.roleLabel}`,
      beforeSnapshot: before,
      afterSnapshot: `${target.name} · ${target.department}/${target.groupName} · ${target.roleLabel}`,
    })
    notifyToast(`已更新账号「${target.name}」的部门与岗位配置`)
  } else {
    const maxStaffSeq = adminState.accounts.reduce((max, a) => {
      const m = a.staffCode.match(/(\d+)$/)
      return m ? Math.max(max, Number(m[1])) : max
    }, 0)
    const nextNum = String(maxStaffSeq + 1).padStart(3, '0')
    const newAcc: AdminAccountItem = {
      id: `staff-custom-${Date.now()}`,
      staffCode: `SUN-${nextNum}`,
      name: accountForm.name.trim(),
      email: accountForm.email.trim(),
      phone: accountForm.phone.trim() || '138-0013-8899',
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
  }
  showAccountModal.value = false
}

// 历史沟通按公司 ID 关联。保留原记录、操作者和日期，接手人通过同一份档案查阅。
function collectHandover(name: string) {
  const assets = getAccountAssets(name)
  const companyIds = new Set(assets.companies.map(c => c.id))
  const leadIds = new Set(assets.leads.map(l => l.id))
  const deals = store.state.companies.flatMap(c => c.deals.filter(d =>
    d.ownerName === name && d.stage !== '赢单开通' && d.stage !== '未成交'
  ))
  const tasks = store.state.tasks.filter(t => t.status !== 'completed' &&
    (t.ownerName === name || (t.targetType === 'company' ? companyIds : leadIds).has(t.targetId)))
  const segments = store.state.companySegments.filter(s => s.ownerName === name)
  return { ...assets, deals, tasks, segments }
}

const handingOver = ref<AdminAccountItem | null>(null)
const recipientId = ref('')
const handoverMode = ref<'transfer' | 'leave'>('transfer')
const handoverAssets = computed(() => handingOver.value && collectHandover(handingOver.value.name))
const recipients = computed(() => adminState.accounts.filter(a =>
  a.id !== handingOver.value?.id && a.status === 'active' && a.role !== 'auditor' &&
  adminState.departments.some(d => d.groupName === a.groupName && d.status !== 'disabled')
))

function openHandover(acc: AdminAccountItem, leaving = false) {
  if (!requireAdminAction('办理业务交接')) return
  recipientId.value = ''
  handoverMode.value = leaving ? 'leave' : 'transfer'
  handingOver.value = acc
}

function confirmHandover() {
  if (!requireAdminAction('确认业务交接')) return
  const from = handingOver.value
  const to = recipients.value.find(a => a.id === recipientId.value)
  const assets = handoverAssets.value
  const leaving = handoverMode.value === 'leave'
  if (!assets || !from || !to || !adminState.accounts.includes(from) || (leaving && from.isSuperAdmin)) return
  const { companies, leads, deals, tasks, segments } = assets
  const now = formatNowTimestamp()
  const actor = store.currentUser.value.name
  const action = leaving ? '离职交接' : '调岗交接'
  const title = `${action}：${from.name} → ${to.name}`
  const summary = `${companies.length} 家客户、${leads.length} 条线索、${deals.length} 个在跟商机、${tasks.length} 条未结日程、${segments.length} 个客群。历史沟通及原承诺日期保留。`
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
  if (leaving) from.status = 'disabled'
  appendAuditLog({
    actionCategory: '数据导入导出与指派', riskLevel: 'sensitive', targetLabel: title,
    summary, beforeSnapshot: `${from.staffCode} · ${before}`,
    afterSnapshot: `${from.staffCode} · ${from.status}，接手人 ${to.staffCode}`,
  })
  store.pushBusEvent('07 平台管理', '01 My工作台 / 05 线索库 / 06 公司客户', actor, title + '，' + summary)
  handingOver.value = null
  notifyToast(`${title}，已移交 ${tasks.length} 条未结日程`)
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
  adminState.accounts = adminState.accounts.filter((a) => a.id !== acc.id)
  adminState.permissions = adminState.permissions.filter((p) => p.accountId !== acc.id)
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
  appendAuditLog({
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
          <strong>账号管理</strong>
          <span>员工账号开通、岗位部门分配、密码重置与启停管控（共 {{ adminState.accounts.length }} 人）</span>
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
          <span>一级部门与下属业务组别设置、部门负责人与职责范围维护（共 {{ adminState.departments.length }} 个部门组）</span>
        </div>
      </button>
    </div>

    <!-- ==================== 视图 1：账号管理 ==================== -->
    <section v-if="subView === 'accounts'" class="crm-card section-card">
      <div class="sec-head">
        <div>
          <h3>
            <Users :size="17" />
            员工账号管理
          </h3>
          <p>
            管理全平台员工登录账号、所属部门组别、岗位角色（管理员 / 组长 / 业务员 / 审核专员）、密码重置及账号启停状态。
          </p>
        </div>
        <div class="head-cta">
          <button class="crm-btn crm-btn-primary" @click="openCreateAccountModal">
            <UserPlus :size="15" />
            新增员工账号
          </button>
        </div>
      </div>

      <div class="filter-strip">
        <div class="search-box">
          <Search :size="15" class="search-icon" />
          <input
            v-model="keyword"
            class="crm-input search-input"
            placeholder="搜索员工姓名、工号、邮箱、业务组或岗位..."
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
              <th>员工账号 / 登录邮箱</th>
              <th>所属部门与业务组</th>
              <th>岗位角色</th>
              <th>名下负责数据（双主档分离）</th>
              <th>账号状态</th>
              <th>账号操作</th>
            </tr>
          </thead>
          <tbody>
            <template v-for="acc in filteredAccounts" :key="acc.id">
              <tr>
                <td>
                  <div class="acc-name-line">
                    <strong>{{ acc.name }}</strong>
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
                  <div class="sub-text">{{ acc.email }} · {{ acc.phone }}</div>
                </td>

                <td>
                  <div class="primary-cell">{{ acc.department }}</div>
                  <div class="sub-text">{{ acc.groupName }}</div>
                </td>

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
                  <div class="asset-pills tabular-nums">
                    <button
                      type="button"
                      class="asset-chip clickable"
                      title="点击展开查看名下公司客户并滑出 360 档案"
                      @click="
                        expandedAssetAccountId =
                          expandedAssetAccountId === acc.id ? null : acc.id
                      "
                    >
                      公司客户 <strong>{{ getAccountAssets(acc.name).companies.length }}</strong> 家
                    </button>
                    <span class="asset-chip">
                      个人线索 <strong>{{ getAccountAssets(acc.name).leads.length }}</strong> 人
                    </span>
                    <span
                      class="asset-chip"
                      :class="{ warn: getAccountAssets(acc.name).openTasks.length > 0 }"
                    >
                      待办日程 <strong>{{ getAccountAssets(acc.name).openTasks.length }}</strong> 条
                    </span>
                  </div>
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
                    <button class="crm-btn crm-btn-soft crm-btn-sm" title="离职或调岗交接" @click="openHandover(acc)">
                      <UserCheck :size="13" />交接
                    </button>
                    <button
                      class="crm-btn crm-btn-outline crm-btn-sm"
                      title="编辑账号部门与岗位"
                      @click="openEditAccountModal(acc)"
                    >
                      <Edit3 :size="13" />
                      编辑
                    </button>
                    <button
                      class="crm-btn crm-btn-outline crm-btn-sm"
                      title="重置该员工登录密码"
                      @click="openResetPasswordModal(acc)"
                    >
                      <KeyRound :size="13" />
                      重置密码
                    </button>
                    <button
                      class="crm-btn crm-btn-sm"
                      :class="acc.status === 'active' ? 'crm-btn-danger' : 'crm-btn-teal'"
                      :disabled="acc.isSuperAdmin"
                      @click="toggleAccountStatus(acc)"
                    >
                      <Power :size="13" />
                      {{ acc.status === 'active' ? '停用' : '启用' }}
                    </button>
                    <button
                      v-if="!acc.isSystemSeed && !acc.isSuperAdmin"
                      class="crm-btn crm-btn-danger crm-btn-sm"
                      title="删除新建账号"
                      @click="deleteCustomAccount(acc)"
                    >
                      <Trash2 :size="13" />
                    </button>
                    <button
                      v-if="canSwitchSandboxStaff(acc.id) && store.currentUser.value.id !== acc.id"
                      class="crm-btn crm-btn-soft crm-btn-sm"
                      title="切换顶栏测试视角验证该账号权限"
                      @click="store.switchCurrentUser(acc.id)"
                    >
                      <UserCheck :size="13" />
                      切视角
                    </button>
                  </div>
                </td>
              </tr>

              <!-- 展开该员工名下公司客户列表，支持一键穿透 360 档案抽屉 -->
              <tr v-if="expandedAssetAccountId === acc.id" class="asset-expand-row">
                <td colspan="6">
                  <div class="expand-box">
                    <div class="expand-title">
                      <span>
                        <strong>{{ acc.name }}</strong> 名下负责的公司客户档案（点击企业名称直接滑出 06 模块 360 客户档案抽屉）：
                      </span>
                      <button
                        class="crm-btn crm-btn-outline crm-btn-sm"
                        @click="expandedAssetAccountId = null"
                      >
                        收起
                      </button>
                    </div>
                    <div
                      v-if="getAccountAssets(acc.name).companies.length"
                      class="company-chip-list"
                    >
                      <button
                        v-for="comp in getAccountAssets(acc.name).companies"
                        :key="comp.id"
                        type="button"
                        class="company-jump-chip"
                        @click="store.openCompanyDrawer(comp.id)"
                      >
                        <strong>{{ comp.name }}</strong>
                        <span>
                          {{ comp.country }} · {{ comp.currentTier }} · {{ comp.membershipState }}
                        </span>
                        <ExternalLink :size="12" />
                      </button>
                    </div>
                    <div v-else class="empty-inline">
                      当前账号名下暂无负责的公司客户。
                    </div>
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
            部门与业务组架构管理
          </h3>
          <p>
            新增、编辑或停用公司部门及下属业务小组，指定部门/小组负责人，用于划分数据可见层级与看板统计维度。
          </p>
        </div>
        <div class="head-cta">
          <button class="crm-btn crm-btn-primary" @click="openCreateDeptModal">
            <Plus :size="15" />
            新增部门 / 业务组
          </button>
        </div>
      </div>

      <div class="filter-strip">
        <div class="search-box">
          <Search :size="15" class="search-icon" />
          <input
            v-model="deptKeyword"
            class="crm-input search-input"
            placeholder="搜索部门编号、一级部门名称、业务组名称或负责人..."
          />
        </div>
      </div>

      <div v-if="filteredDepartments.length" class="crm-table-wrap">
        <table class="crm-table">
          <thead>
            <tr>
              <th>部门编号 / 一级部门</th>
              <th>下属业务组别名称</th>
              <th>上级归属</th>
              <th>部门/组负责人</th>
              <th>在编人数 & 管辖业务量</th>
              <th>职责说明</th>
              <th>状态</th>
              <th>部门操作</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="dept in filteredDepartments" :key="dept.id">
              <td>
                <div class="acc-name-line">
                  <span class="code-pill tabular-nums">{{ dept.deptCode }}</span>
                  <strong>{{ dept.deptName }}</strong>
                </div>
              </td>
              <td>
                <strong class="primary-cell">{{ dept.groupName }}</strong>
              </td>
              <td>
                <span class="sub-text">{{ dept.parentDept || '正阳信息总部' }}</span>
              </td>
              <td>
                <span class="crm-badge crm-badge-brand">{{ dept.leaderName }}</span>
              </td>
              <td class="tabular-nums">
                <div class="asset-pills">
                  <span class="asset-chip">
                    成员 <strong>{{ getDeptStats(dept).memberCount }}</strong> 人
                  </span>
                  <span class="asset-chip">
                    客户 <strong>{{ getDeptStats(dept).companyCount }}</strong> 家
                  </span>
                  <span class="asset-chip">
                    线索 <strong>{{ getDeptStats(dept).leadCount }}</strong> 人
                  </span>
                </div>
                <div v-if="getDeptStats(dept).memberNames.length" class="sub-text">
                  成员：{{ getDeptStats(dept).memberNames.join('、') }}
                </div>
              </td>
              <td class="desc-col">{{ dept.description }}</td>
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
                    title="删除无成员的空部门组"
                    @click="deleteDepartment(dept)"
                  >
                    <Trash2 :size="13" />
                  </button>
                </div>
              </td>
            </tr>
          </tbody>
        </table>
      </div>

      <CrmEmptyState
        v-else
        title="未找到匹配的部门或业务组"
        description="点击右上角【新增部门 / 业务组】即可创建新的组织架构单元。"
      />
    </section>

    <!-- 弹窗 1：新增 / 编辑部门与业务组 -->
    <div v-if="showDeptModal" class="modal-backdrop" @click.self="showDeptModal = false">
      <div class="crm-card modal-card" role="dialog" aria-modal="true" aria-label="部门组别配置">
        <button class="crm-btn crm-btn-outline crm-btn-sm close-modal" aria-label="关闭弹窗" @click="showDeptModal = false">
          <X :size="14" />
        </button>
        <div class="modal-head">
          <h3>{{ editingDeptId ? '编辑部门与业务组信息' : '新增部门 / 业务小组' }}</h3>
          <p>用于划分组织归属、主管数据可见边界及看板团队分组。</p>
        </div>
        <div class="modal-body form-grid-2">
          <label class="field-item">
            <span>一级部门名称 *</span>
            <input v-model="deptForm.deptName" class="crm-input" placeholder="如：国际业务二部" />
          </label>
          <label class="field-item">
            <span>下属业务组别名称 *</span>
            <input v-model="deptForm.groupName" class="crm-input" placeholder="如：亚太再生塑料组 (C组)" />
          </label>
          <label class="field-item">
            <span>上级主管部门</span>
            <input v-model="deptForm.parentDept" class="crm-input" placeholder="如：平台总经办" />
          </label>
          <label class="field-item">
            <span>部门 / 小组负责人</span>
            <select v-model="deptForm.leaderName" class="crm-select">
              <option v-for="a in adminState.accounts" :key="a.id" :value="a.name">
                {{ a.name }}（{{ a.roleLabel }}）
              </option>
            </select>
          </label>
          <label class="field-item full-span">
            <span>部门职能与管辖说明</span>
            <textarea v-model="deptForm.description" rows="3" class="crm-textarea" />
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

    <div v-if="handingOver && handoverAssets" class="modal-backdrop" @click.self="handingOver = null">
      <form class="crm-card modal-card" role="dialog" aria-modal="true" aria-label="业务交接" @submit.prevent="confirmHandover">
        <div class="modal-head">
          <h3>{{ handingOver.name }} · 业务交接</h3>
          <p>历史沟通随公司档案保留，已结事项不变。未结日程保留原承诺日期和改期记录。</p>
        </div>
        <div class="modal-body form-grid-2">
          <CrmStatCard label="公司客户" :value="handoverAssets.companies.length" unit="家" />
          <CrmStatCard label="个人线索" :value="handoverAssets.leads.length" unit="人" />
          <CrmStatCard label="在跟商机" :value="handoverAssets.deals.length" unit="个" />
          <CrmStatCard label="未结日程" :value="handoverAssets.tasks.length" unit="条" tone="teal" />
          <label>交接方式
            <select v-model="handoverMode" class="crm-select">
              <option value="transfer">调岗 · 保留账号状态</option>
              <option v-if="!handingOver.isSuperAdmin" value="leave">离职 · 交接后停用账号</option>
            </select>
          </label>
          <label>接手人
            <select v-model="recipientId" class="crm-select" required>
              <option value="" disabled>请选择在职接手人</option>
              <option v-for="a in recipients" :key="a.id" :value="a.id">{{ a.name }} · {{ a.roleLabel }}</option>
            </select>
          </label>
        </div>
        <div class="modal-foot">
          <span v-if="handoverAssets.segments.length">同时移交 {{ handoverAssets.segments.length }} 个客群</span>
          <button type="button" class="crm-btn crm-btn-outline" @click="handingOver = null">取消</button>
          <button class="crm-btn crm-btn-primary" :disabled="!recipientId">{{ handoverMode === 'leave' ? '确认交接并停用' : '确认交接' }}</button>
        </div>
      </form>
    </div>

    <!-- 弹窗 2：新增 / 编辑员工账号 -->
    <div v-if="showAccountModal" class="modal-backdrop" @click.self="showAccountModal = false">
      <div class="crm-card modal-card" role="dialog" aria-modal="true" aria-label="员工账号配置">
        <button class="crm-btn crm-btn-outline crm-btn-sm close-modal" aria-label="关闭弹窗" @click="showAccountModal = false">
          <X :size="14" />
        </button>
        <div class="modal-head">
          <h3>{{ editingAccountId ? '编辑员工账号与部门归属' : '新增员工 CRM 账号' }}</h3>
          <p>创建账号后，系统将在【权限管理】中自动生成该员工独立的 01~07 模块权限档案，支持随时单独配置。</p>
        </div>
        <div class="modal-body form-grid-2">
          <label class="field-item">
            <span>员工姓名 *</span>
            <input v-model="accountForm.name" class="crm-input" placeholder="请输入真实姓名" />
          </label>
          <label class="field-item">
            <span>企业登录邮箱 *</span>
            <input v-model="accountForm.email" class="crm-input" placeholder="name@sunshinescrap.com" />
          </label>
          <label class="field-item">
            <span>手机号码</span>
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
            <span>归属业务组别 *</span>
            <select v-model="accountForm.groupName" class="crm-select" @change="onGroupSelectChange">
              <option v-for="d in adminState.departments" :key="d.id" :value="d.groupName">
                {{ d.deptName }} — {{ d.groupName }}
              </option>
            </select>
          </label>
          <label class="field-item">
            <span>所属一级部门</span>
            <input v-model="accountForm.department" class="crm-input" />
          </label>
          <label class="field-item" :class="{ 'full-span': Boolean(editingAccountId) }">
            <span>岗位职称展示标签</span>
            <input v-model="accountForm.roleLabel" class="crm-input" />
          </label>
          <label v-if="!editingAccountId" class="field-item">
            <span>初始登录密码</span>
            <input v-model="accountForm.initialPassword" class="crm-input" />
          </label>
        </div>
        <div class="modal-foot">
          <button class="crm-btn crm-btn-outline" @click="showAccountModal = false">取消</button>
          <button class="crm-btn crm-btn-primary" @click="handleSaveAccount">
            {{ editingAccountId ? '保存账号修改' : '确认创建账号' }}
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

.desc-col {
  max-width: 280px;
  font-size: 12.5px;
  color: var(--crm-text-secondary);
  line-height: 1.5;
}

.asset-pills {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.asset-chip {
  display: inline-flex;
  align-items: center;
  gap: 3px;
  padding: 3px 8px;
  border-radius: 6px;
  font-size: 12px;
  background: var(--crm-bg-subtle);
  border: 1px solid var(--crm-border);
  color: var(--crm-text-secondary);
}

.asset-chip.clickable {
  background: #fff;
  border-color: var(--crm-brand-border);
  color: var(--crm-brand-active);
}

.asset-chip.clickable:hover {
  background: var(--crm-brand-soft);
}

.asset-chip.warn {
  background: var(--crm-warning-soft);
  border-color: #f3d9a4;
  color: var(--crm-warning);
}

.row-actions {
  display: flex;
  gap: 6px;
  flex-wrap: wrap;
}

.asset-expand-row td {
  background: var(--crm-bg-subtle);
  padding: 12px 16px;
}

.expand-box {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.expand-title {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  font-size: 12.5px;
  color: var(--crm-text-secondary);
}

.company-chip-list {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.company-jump-chip {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  padding: 7px 12px;
  border-radius: 8px;
  border: 1px solid var(--crm-border-strong);
  background: #fff;
  font-size: 12.5px;
  text-align: left;
}

.company-jump-chip:hover {
  border-color: var(--crm-brand);
  color: var(--crm-brand-active);
}

.company-jump-chip span {
  font-size: 11.5px;
  color: var(--crm-text-muted);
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
  .form-grid-2 {
    grid-template-columns: minmax(0, 1fr);
  }
}
</style>
