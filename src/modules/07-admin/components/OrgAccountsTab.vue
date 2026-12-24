<script setup lang="ts">
import { computed, reactive, ref } from 'vue'
import {
  ArrowRightLeft,
  Building2,
  CheckCircle2,
  Crown,
  Edit3,
  ExternalLink,
  Plus,
  Power,
  Search,
  ShieldAlert,
  UserCheck,
  UserPlus,
  Users,
  X,
} from 'lucide-vue-next'
import type { UserRole } from '../../../shared/types'
import { formatNowTimestamp, notifyToast, useCrmStore } from '../../../shared/crmSharedStore'
import type { AdminAccountItem } from '../adminTypes'
import { useAdminState } from '../useAdminState'

const store = useCrmStore()
const { adminState, appendAuditLog, buildPermissionProfileForAccount, isCurrentUserAdmin } = useAdminState()

const keyword = ref('')
const deptFilter = ref('all')
const statusFilter = ref<'all' | 'active' | 'disabled' | 'handover_done'>('all')
const expandedAssetAccountId = ref<string | null>(null)

const deptOptions = computed(() => {
  return Array.from(new Set(adminState.departments.map((d) => d.deptName)))
})

function getAccountAssets(staffName: string) {
  const companies = store.state.companies.filter((c) => c.ownerName === staffName)
  const leads = store.state.leads.filter((l) => l.ownerName === staffName)
  const openTasks = store.state.tasks.filter((t) => t.ownerName === staffName && t.status !== 'completed')
  let dealCount = 0
  let dealAmountUsd = 0
  store.state.companies.forEach((c) => {
    c.deals.forEach((d) => {
      if (d.ownerName === staffName && d.stage !== '未成交') {
        dealCount += 1
        dealAmountUsd += d.estimatedUsd || 0
      }
    })
  })
  const timelineCount = store.state.timelineEvents.filter((e) => e.actor.includes(staffName)).length
  return {
    companies,
    leads,
    openTasks,
    dealCount,
    dealAmountUsd,
    timelineCount,
  }
}

const filteredAccounts = computed(() => {
  const q = keyword.value.trim().toLowerCase()
  return adminState.accounts.filter((acc) => {
    if (deptFilter.value !== 'all' && !acc.department.includes(deptFilter.value)) return false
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

// 新增/编辑部门组别弹窗
const showDeptModal = ref(false)
const deptForm = reactive({
  deptName: '国际业务二部',
  groupName: '亚太再生塑料组 (C组)',
  leaderName: '黄家宝',
  description: '负责东南亚与日韩再生颗粒供需撮合与会员开发',
})

function handleCreateDept() {
  if (!deptForm.deptName.trim() || !deptForm.groupName.trim()) {
    notifyToast('请填写完整的部门名称与业务组名称', 'warning')
    return
  }
  adminState.departments.push({
    id: `dept-${Date.now()}`,
    deptName: deptForm.deptName.trim(),
    groupName: deptForm.groupName.trim(),
    leaderName: deptForm.leaderName.trim() || '刘刚',
    description: deptForm.description.trim() || '新建业务组织单元',
  })
  appendAuditLog({
    actionCategory: '组织与离职交接',
    riskLevel: 'normal',
    targetLabel: `${deptForm.deptName} / ${deptForm.groupName}`,
    summary: `新增组织部门与业务组别，指定负责人：${deptForm.leaderName}`,
  })
  store.pushBusEvent(
    '07 平台管理',
    '02 数据看板 / 06 公司客户',
    store.currentUser.value.name,
    `新增部门组别「${deptForm.deptName} · ${deptForm.groupName}」`
  )
  notifyToast(`已新增组织组别：${deptForm.deptName} · ${deptForm.groupName}`)
  showDeptModal.value = false
}

// 新增 / 编辑员工账号弹窗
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
  isSuperAdmin: false,
})

function openCreateAccountModal() {
  editingAccountId.value = null
  accountForm.name = ''
  accountForm.email = ''
  accountForm.phone = ''
  accountForm.department = '国际业务一部'
  accountForm.groupName = adminState.departments[1]?.groupName || '北美与欧洲大客户组 (A组)'
  accountForm.role = 'sales'
  accountForm.roleLabel = '业务员'
  accountForm.isSuperAdmin = false
  showAccountModal.value = true
}

function openEditAccountModal(acc: AdminAccountItem) {
  editingAccountId.value = acc.id
  accountForm.name = acc.name
  accountForm.email = acc.email
  accountForm.phone = acc.phone
  accountForm.department = acc.department
  accountForm.groupName = acc.groupName
  accountForm.role = acc.role
  accountForm.roleLabel = acc.roleLabel
  accountForm.isSuperAdmin = acc.isSuperAdmin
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
  if (!accountForm.name.trim() || !accountForm.email.trim()) {
    notifyToast('请填写员工姓名与企业工作邮箱', 'warning')
    return
  }
  if (editingAccountId.value) {
    const target = adminState.accounts.find((a) => a.id === editingAccountId.value)
    if (!target) return
    const before = `${target.department}/${target.groupName} · ${target.roleLabel}`
    target.name = accountForm.name.trim()
    target.email = accountForm.email.trim()
    target.phone = accountForm.phone.trim() || '-'
    target.department = accountForm.department
    target.groupName = accountForm.groupName
    target.role = accountForm.role
    target.roleLabel = accountForm.roleLabel
    target.isSuperAdmin = accountForm.isSuperAdmin

    appendAuditLog({
      actionCategory: '组织与离职交接',
      riskLevel: 'sensitive',
      targetLabel: `${target.name} (${target.staffCode})`,
      summary: `调整员工组织岗位信息：${target.department} · ${target.roleLabel}`,
      beforeSnapshot: before,
      afterSnapshot: `${target.department}/${target.groupName} · ${target.roleLabel}`,
    })
    notifyToast(`已更新账号「${target.name}」的部门与岗位配置`)
  } else {
    const nextNum = String(adminState.accounts.length + 1).padStart(3, '0')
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
      status: 'active',
      lastLoginAt: '尚未首次登录',
    }
    adminState.accounts.push(newAcc)
    adminState.permissions.push(buildPermissionProfileForAccount(newAcc))
    appendAuditLog({
      actionCategory: '组织与离职交接',
      riskLevel: 'sensitive',
      targetLabel: `${newAcc.name} (${newAcc.staffCode})`,
      summary: `开通新员工账号并自动初始化【${newAcc.roleLabel}】模块级权限矩阵`,
      afterSnapshot: `${newAcc.department} · ${newAcc.groupName} · ${newAcc.email}`,
    })
    store.pushBusEvent(
      '07 平台管理',
      '全平台账号中心',
      store.currentUser.value.name,
      `新建员工账号「${newAcc.name}（${newAcc.roleLabel}）」并初始化模块权限`
    )
    notifyToast(`已创建员工账号「${newAcc.name}」并生成独立权限档案！`)
  }
  showAccountModal.value = false
}

function toggleAccountStatus(acc: AdminAccountItem) {
  if (!isCurrentUserAdmin() && store.currentUser.value.role !== 'manager') {
    notifyToast('权限拦截：仅管理员或主管可启停员工账号', 'warning')
    return
  }
  if (acc.isSuperAdmin && acc.status === 'active') {
    notifyToast('安全保护：系统最高管理员（刘刚）账号不可停用！', 'warning')
    return
  }
  const prev = acc.status
  acc.status = acc.status === 'active' ? 'disabled' : 'active'
  appendAuditLog({
    actionCategory: '组织与离职交接',
    riskLevel: 'sensitive',
    targetLabel: `${acc.name} (${acc.staffCode})`,
    summary: acc.status === 'active' ? `恢复启用员工账号「${acc.name}」` : `停用冻结员工账号「${acc.name}」登录会话`,
    beforeSnapshot: `status = ${prev}`,
    afterSnapshot: `status = ${acc.status}`,
  })
  notifyToast(
    acc.status === 'active' ? `账号「${acc.name}」已恢复启用` : `账号「${acc.name}」已停用（建议同步办理业务交接）`,
    acc.status === 'active' ? 'success' : 'info'
  )
}

// 离职 / 调岗一键交接中心（核心业务规则 4-1）
const showHandoverModal = ref(false)
const handoverForm = reactive({
  fromAccountId: 'staff-chen',
  toAccountId: 'staff-li',
  handoverType: 'transfer_post' as 'resign_disable' | 'transfer_post',
  reason: '岗位轮换调整，名下在跟客户、商机、线索及未结日程同步转交新负责人并保留原定承诺回访日期',
})

function openHandoverFor(acc?: AdminAccountItem) {
  if (acc) {
    handoverForm.fromAccountId = acc.id
    const candidate = adminState.accounts.find(
      (a) => a.id !== acc.id && a.status === 'active' && a.role !== 'auditor'
    )
    if (candidate) handoverForm.toAccountId = candidate.id
  }
  showHandoverModal.value = true
}

const fromAccount = computed(() =>
  adminState.accounts.find((a) => a.id === handoverForm.fromAccountId)
)
const toAccount = computed(() =>
  adminState.accounts.find((a) => a.id === handoverForm.toAccountId)
)

const receiverCandidates = computed(() =>
  adminState.accounts.filter(
    (a) => a.id !== handoverForm.fromAccountId && a.status === 'active' && a.role !== 'auditor'
  )
)

const handoverPreview = computed(() => {
  if (!fromAccount.value) {
    return { companies: [], leads: [], openTasks: [], dealCount: 0, dealAmountUsd: 0, timelineCount: 0 }
  }
  return getAccountAssets(fromAccount.value.name)
})

function executeOneClickHandover() {
  if (!fromAccount.value || !toAccount.value) {
    notifyToast('请选择有效的移交员工与接手新负责人', 'warning')
    return
  }
  if (fromAccount.value.id === toAccount.value.id) {
    notifyToast('移交人与接手负责人不能为同一账号', 'warning')
    return
  }
  if (toAccount.value.role === 'auditor') {
    notifyToast('合规拦截：审核专员不可接手跟进销售线索或公司客户（规划稿 P14）', 'warning')
    return
  }

  const fromName = fromAccount.value.name
  const toName = toAccount.value.name
  const preview = handoverPreview.value
  const companyCount = preview.companies.length
  const leadCount = preview.leads.length
  const taskCount = preview.openTasks.length
  const dealCount = preview.dealCount
  const reasonText =
    handoverForm.reason.trim() ||
    (handoverForm.handoverType === 'resign_disable' ? '员工离职一键交接' : '内部调岗一键交接')

  // 1. 同步转交所有名下公司客户及公司级未结日程（内部自动保留 dueDate/dueTime 并写时间线）
  preview.companies.forEach((comp) => {
    store.transferCompanyOwner(comp.id, toName, reasonText)
  })

  // 2. 同步转交所有在跟商机负责人
  store.state.companies.forEach((comp) => {
    comp.deals.forEach((d) => {
      if (d.ownerName === fromName && d.stage !== '未成交') {
        d.ownerName = toName
      }
    })
  })

  // 3. 同步转交 05 线索库中的个人线索（双主档独立移交，不与客户家数混加）
  store.state.leads.forEach((lead) => {
    if (lead.ownerName === fromName) {
      lead.ownerName = toName
    }
  })

  // 4. 同步转交线索级未结日程任务，并严格保留原承诺日期与时间
  store.state.tasks.forEach((task) => {
    if (task.ownerName === fromName && task.status !== 'completed') {
      task.ownerName = toName
      task.note = `${task.note} [一键交接 ${fromName} → ${toName}，保留原承诺日期 ${task.dueDate}]`
    }
  })

  // 5. 更新账号状态与交接记录
  const nowStr = formatNowTimestamp()
  fromAccount.value.handoverTo = toName
  fromAccount.value.handoverAt = nowStr
  if (handoverForm.handoverType === 'resign_disable' && !fromAccount.value.isSuperAdmin) {
    fromAccount.value.status = 'handover_done'
  }

  appendAuditLog({
    moduleCode: '07 平台管理',
    actionCategory: '组织与离职交接',
    riskLevel: 'critical',
    targetLabel: `${fromName} → ${toName}`,
    summary: `完成${handoverForm.handoverType === 'resign_disable' ? '离职停用' : '调岗'}一键交接：移交公司客户 ${companyCount} 家、商机 ${dealCount} 笔、个人线索 ${leadCount} 人、未结日程 ${taskCount} 条（全部保留原承诺日期）`,
    beforeSnapshot: `原负责人=${fromName} (客户${companyCount}家 / 线索${leadCount}人 / 未结日程${taskCount}条)`,
    afterSnapshot: `新负责人=${toName} · 账号状态=${fromAccount.value.status}`,
  })

  store.pushBusEvent(
    '07 平台管理',
    '06 公司客户 / 05 线索库 / 01 My工作台',
    store.currentUser.value.name,
    `执行一键业务交接（${fromName} → ${toName}）：同步转交 ${companyCount} 家公司、${leadCount} 人线索、${dealCount} 笔商机与 ${taskCount} 条未结日程（原承诺日期不变）`
  )

  notifyToast(
    `交接完成！已将 ${fromName} 名下 ${companyCount} 家客户、${leadCount} 人线索及 ${taskCount} 条未结日程完整移交 ${toName}（保留原定承诺日期）`
  )
  showHandoverModal.value = false
}

function canSwitchSandboxStaff(staffId: string): boolean {
  return store.staffList.some((s) => s.id === staffId)
}
</script>

<template>
  <div class="org-tab-wrap">
    <!-- 顶部部门与业务组别矩阵 -->
    <section class="crm-card section-card">
      <div class="sec-head">
        <div>
          <h3>
            <Building2 :size="17" />
            组织架构与业务组别设置
          </h3>
          <p>按部门与业务小组划分数据管辖层级（主管看本组/本部门，审核岗物理隔离于风控审核组）。</p>
        </div>
        <button class="crm-btn crm-btn-outline crm-btn-sm" @click="showDeptModal = true">
          <Plus :size="14" />
          新增部门 / 业务组
        </button>
      </div>

      <div class="dept-grid">
        <div v-for="dept in adminState.departments" :key="dept.id" class="dept-item">
          <div class="dept-top">
            <span class="crm-badge crm-badge-brand">{{ dept.deptName }}</span>
            <span class="dept-leader">负责人：<strong>{{ dept.leaderName }}</strong></span>
          </div>
          <h4>{{ dept.groupName }}</h4>
          <p>{{ dept.description }}</p>
          <div class="dept-foot tabular-nums">
            <span>
              在编成员：
              <strong>
                {{
                  adminState.accounts.filter(
                    (a) => a.groupName === dept.groupName || a.department === dept.deptName
                  ).length
                }}
              </strong>
              人
            </span>
          </div>
        </div>
      </div>
    </section>

    <!-- 员工账号启停与离职一键交接主表 -->
    <section class="crm-card section-card">
      <div class="sec-head">
        <div>
          <h3>
            <Users :size="17" />
            员工账号管理与离职 / 调岗一键交接
          </h3>
          <p>
            支持管理岗位启停及跨模块一键资产交接；注意双主档原则：<strong>公司客户（按家）</strong>与<strong>个人线索（按人）</strong>分别独立统计与移交，未结日程自动保留原承诺日期。
          </p>
        </div>
        <div class="head-cta">
          <button class="crm-btn crm-btn-soft" @click="openHandoverFor()">
            <ArrowRightLeft :size="15" />
            离职 / 调岗一键交接
          </button>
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
        <select v-model="statusFilter" class="crm-select">
          <option value="all">全部账号状态</option>
          <option value="active">正常启用中</option>
          <option value="disabled">已停用冻结</option>
          <option value="handover_done">已离职交接办结</option>
        </select>
      </div>

      <div class="crm-table-wrap">
        <table class="crm-table">
          <thead>
            <tr>
              <th>员工账号 / 联系方式</th>
              <th>所属部门与组别</th>
              <th>岗位角色</th>
              <th>名下跨模块实时资产（双主档分离）</th>
              <th>账号状态</th>
              <th>管理与交接操作</th>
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
                      客户 <strong>{{ getAccountAssets(acc.name).companies.length }}</strong> 家
                    </button>
                    <span class="asset-chip">
                      线索 <strong>{{ getAccountAssets(acc.name).leads.length }}</strong> 人
                    </span>
                    <span class="asset-chip">
                      商机 <strong>{{ getAccountAssets(acc.name).dealCount }}</strong> 笔
                    </span>
                    <span
                      class="asset-chip"
                      :class="{ warn: getAccountAssets(acc.name).openTasks.length > 0 }"
                    >
                      未结日程 <strong>{{ getAccountAssets(acc.name).openTasks.length }}</strong> 条
                    </span>
                  </div>
                  <div v-if="acc.handoverTo" class="handover-note">
                    最近交接：已于 {{ acc.handoverAt }} 转交至 <strong>{{ acc.handoverTo }}</strong>
                  </div>
                </td>

                <td>
                  <span
                    v-if="acc.status === 'active'"
                    class="crm-badge crm-badge-success"
                  >
                    <CheckCircle2 :size="12" />
                    正常启用
                  </span>
                  <span
                    v-else-if="acc.status === 'handover_done'"
                    class="crm-badge crm-badge-warning"
                  >
                    已离职交接
                  </span>
                  <span v-else class="crm-badge crm-badge-danger">
                    已停用冻结
                  </span>
                  <div class="sub-text tabular-nums">登录：{{ acc.lastLoginAt }}</div>
                </td>

                <td>
                  <div class="row-actions">
                    <button
                      class="crm-btn crm-btn-outline crm-btn-sm"
                      title="编辑部门岗位"
                      @click="openEditAccountModal(acc)"
                    >
                      <Edit3 :size="13" />
                      编辑
                    </button>
                    <button
                      v-if="acc.role !== 'auditor'"
                      class="crm-btn crm-btn-soft crm-btn-sm"
                      title="办理离职或调岗一键交接"
                      @click="openHandoverFor(acc)"
                    >
                      <ArrowRightLeft :size="13" />
                      交接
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
                      v-if="canSwitchSandboxStaff(acc.id) && store.currentUser.value.id !== acc.id"
                      class="crm-btn crm-btn-outline crm-btn-sm"
                      title="切换顶栏测试视角验证该岗位权限"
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
                      当前员工名下暂无在跟公司客户（可能已交接移出或属审核专员岗位）。
                    </div>
                  </div>
                </td>
              </tr>
            </template>
          </tbody>
        </table>
      </div>
    </section>

    <!-- 弹窗 1：新增部门与业务组 -->
    <div v-if="showDeptModal" class="modal-backdrop" @click.self="showDeptModal = false">
      <div class="crm-card modal-card">
        <button class="crm-btn crm-btn-outline crm-btn-sm close-modal" @click="showDeptModal = false">
          <X :size="14" />
        </button>
        <div class="modal-head">
          <h3>新增部门 / 业务小组</h3>
          <p>用于划分主管管理边界与业绩看板归属组别。</p>
        </div>
        <div class="modal-body form-grid-2">
          <label class="field-item">
            <span>一级部门名称 *</span>
            <input v-model="deptForm.deptName" class="crm-input" placeholder="如：国际业务二部" />
          </label>
          <label class="field-item">
            <span>下属业务组别名称 *</span>
            <input v-model="deptForm.groupName" class="crm-input" placeholder="如：亚太再生塑料组" />
          </label>
          <label class="field-item">
            <span>组长 / 部门负责人</span>
            <input v-model="deptForm.leaderName" class="crm-input" placeholder="如：黄家宝" />
          </label>
          <label class="field-item full-span">
            <span>管辖职责说明</span>
            <textarea v-model="deptForm.description" rows="2" class="crm-textarea" />
          </label>
        </div>
        <div class="modal-foot">
          <button class="crm-btn crm-btn-outline" @click="showDeptModal = false">取消</button>
          <button class="crm-btn crm-btn-primary" @click="handleCreateDept">保存部门组别</button>
        </div>
      </div>
    </div>

    <!-- 弹窗 2：新增 / 编辑员工账号 -->
    <div v-if="showAccountModal" class="modal-backdrop" @click.self="showAccountModal = false">
      <div class="crm-card modal-card">
        <button class="crm-btn crm-btn-outline crm-btn-sm close-modal" @click="showAccountModal = false">
          <X :size="14" />
        </button>
        <div class="modal-head">
          <h3>{{ editingAccountId ? '编辑员工岗位与部门归属' : '开通新员工 CRM 账号' }}</h3>
          <p>创建后系统将在【权限管理】中自动生成该账号专属的 01~07 模块级权限档案，可随时单独微调。</p>
        </div>
        <div class="modal-body form-grid-2">
          <label class="field-item">
            <span>员工姓名 *</span>
            <input v-model="accountForm.name" class="crm-input" placeholder="请输入真实姓名" />
          </label>
          <label class="field-item">
            <span>企业工作邮箱 *</span>
            <input v-model="accountForm.email" class="crm-input" placeholder="name@sunshinescrap.com" />
          </label>
          <label class="field-item">
            <span>联系电话</span>
            <input v-model="accountForm.phone" class="crm-input" placeholder="138-xxxx-xxxx" />
          </label>
          <label class="field-item">
            <span>系统角色权限基准 *</span>
            <select v-model="accountForm.role" class="crm-select" @change="syncRoleLabelByRole">
              <option value="sales">业务员 (Sales)</option>
              <option value="manager">业务组长 / 主管 (Manager)</option>
              <option value="auditor">风控审核岗 (Auditor · 禁止认领外联)</option>
              <option value="admin">系统管理员 (Admin · 最高权限)</option>
            </select>
          </label>
          <label class="field-item">
            <span>所属部门</span>
            <input v-model="accountForm.department" class="crm-input" />
          </label>
          <label class="field-item">
            <span>所属业务组别</span>
            <select v-model="accountForm.groupName" class="crm-select">
              <option v-for="d in adminState.departments" :key="d.id" :value="d.groupName">
                {{ d.groupName }}
              </option>
            </select>
          </label>
          <label class="field-item full-span">
            <span>岗位职称展示标签</span>
            <input v-model="accountForm.roleLabel" class="crm-input" />
          </label>
        </div>
        <div class="modal-foot">
          <button class="crm-btn crm-btn-outline" @click="showAccountModal = false">取消</button>
          <button class="crm-btn crm-btn-primary" @click="handleSaveAccount">
            {{ editingAccountId ? '保存修改' : '确认创建并初始化权限' }}
          </button>
        </div>
      </div>
    </div>

    <!-- 弹窗 3：离职 / 调岗一键交接中心 -->
    <div v-if="showHandoverModal" class="modal-backdrop" @click.self="showHandoverModal = false">
      <div class="crm-card modal-card handover-modal">
        <button class="crm-btn crm-btn-outline crm-btn-sm close-modal" @click="showHandoverModal = false">
          <X :size="14" />
        </button>
        <div class="modal-head">
          <h3>
            <ArrowRightLeft :size="18" style="vertical-align: -3px; color: var(--crm-brand)" />
            办理员工离职 / 调岗一键业务交接
          </h3>
          <p>
            严格遵循产品规划稿 P8 & P14：交接时将名下<strong>公司客户、在跟商机、个人线索、历史沟通时间线及未结日程</strong>一键同步转交接手人，并<strong>100% 保留原定承诺回访日期</strong>。
          </p>
        </div>

        <div class="modal-body">
          <div class="form-grid-2">
            <label class="field-item">
              <span>移交员工（原负责人） *</span>
              <select v-model="handoverForm.fromAccountId" class="crm-select">
                <option
                  v-for="a in adminState.accounts.filter((x) => x.role !== 'auditor')"
                  :key="a.id"
                  :value="a.id"
                >
                  {{ a.name }}（{{ a.roleLabel }} · 客户 {{ getAccountAssets(a.name).companies.length }} 家）
                </option>
              </select>
            </label>

            <label class="field-item">
              <span>接手新负责人（不可选审核岗） *</span>
              <select v-model="handoverForm.toAccountId" class="crm-select">
                <option v-for="r in receiverCandidates" :key="r.id" :value="r.id">
                  {{ r.name }}（{{ r.roleLabel }} · {{ r.groupName }}）
                </option>
              </select>
            </label>

            <label class="field-item full-span">
              <span>交接场景类型</span>
              <div class="radio-cards">
                <label
                  class="radio-card"
                  :class="{ active: handoverForm.handoverType === 'transfer_post' }"
                >
                  <input v-model="handoverForm.handoverType" type="radio" value="transfer_post" />
                  <div>
                    <strong>内部调岗 / 辖区重划交接</strong>
                    <span>移交全部名下业务资产，保留原员工账号正常登录状态</span>
                  </div>
                </label>
                <label
                  class="radio-card"
                  :class="{ active: handoverForm.handoverType === 'resign_disable' }"
                >
                  <input v-model="handoverForm.handoverType" type="radio" value="resign_disable" />
                  <div>
                    <strong>离职办结并停用原账号</strong>
                    <span>全量资产无缝移交接手人，同时冻结原账号登录权限并写入审计日志</span>
                  </div>
                </label>
              </div>
            </label>
          </div>

          <!-- 实时交接资产清单核对 -->
          <div class="handover-preview-box">
            <div class="hp-title">
              <ShieldAlert :size="15" />
              即将同步转交的跨模块资产核对清单（{{ fromAccount?.name }} → {{ toAccount?.name }}）
            </div>

            <div class="hp-stats tabular-nums">
              <div class="hp-stat">
                <span>公司客户档案（06模块）</span>
                <strong>{{ handoverPreview.companies.length }} <small>家</small></strong>
              </div>
              <div class="hp-stat">
                <span>个人线索主档（05模块）</span>
                <strong>{{ handoverPreview.leads.length }} <small>人</small></strong>
              </div>
              <div class="hp-stat">
                <span>在跟商机与 PI</span>
                <strong>
                  {{ handoverPreview.dealCount }} <small>笔 (${{ handoverPreview.dealAmountUsd.toLocaleString() }})</small>
                </strong>
              </div>
              <div class="hp-stat highlight">
                <span>未结日程（01工作台保留原日期）</span>
                <strong>{{ handoverPreview.openTasks.length }} <small>条</small></strong>
              </div>
            </div>

            <div v-if="handoverPreview.openTasks.length" class="hp-task-list">
              <div class="hp-sub-label">未结日程原承诺日期保留预览：</div>
              <div v-for="t in handoverPreview.openTasks" :key="t.id" class="hp-task-row tabular-nums">
                <span class="crm-badge crm-badge-warning">{{ t.taskCategory }}</span>
                <strong>{{ t.targetName }}</strong>
                <span>{{ t.title }}</span>
                <span class="due-keep">承诺日保持：{{ t.dueDate }} {{ t.dueTime }}</span>
              </div>
            </div>
          </div>

          <label class="field-item" style="margin-top: 14px">
            <span>交接审批备注（将同步写入每家客户 360 档案时间线与操作审计日志）</span>
            <textarea v-model="handoverForm.reason" rows="2" class="crm-textarea" />
          </label>
        </div>

        <div class="modal-foot">
          <button class="crm-btn crm-btn-outline" @click="showHandoverModal = false">取消</button>
          <button class="crm-btn crm-btn-primary" @click="executeOneClickHandover">
            <ArrowRightLeft :size="15" />
            确认一键同步转交并留痕
          </button>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.org-tab-wrap {
  display: flex;
  flex-direction: column;
  gap: 18px;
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

.dept-grid {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 12px;
}

.dept-item {
  padding: 14px 16px;
  border-radius: 10px;
  border: 1px solid var(--crm-border);
  background: var(--crm-bg-subtle);
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.dept-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
  flex-wrap: wrap;
}

.dept-leader {
  font-size: 12px;
  color: var(--crm-text-secondary);
}

.dept-item h4 {
  font-size: 14px;
  color: var(--crm-ink);
}

.dept-item p {
  font-size: 12px;
  color: var(--crm-text-muted);
  line-height: 1.55;
  flex: 1;
}

.dept-foot {
  padding-top: 8px;
  border-top: 1px dashed var(--crm-border);
  font-size: 12px;
  color: var(--crm-text-secondary);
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

.handover-note {
  margin-top: 5px;
  font-size: 11.5px;
  color: var(--crm-teal);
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
  width: min(680px, 100%);
  max-height: 92vh;
  overflow-y: auto;
  padding: 22px 26px;
  box-shadow: var(--crm-shadow-md);
}

.handover-modal {
  width: min(760px, 100%);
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

.radio-cards {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 10px;
}

.radio-card {
  display: flex;
  align-items: flex-start;
  gap: 10px;
  padding: 12px 14px;
  border-radius: 10px;
  border: 1px solid var(--crm-border-strong);
  background: #fff;
  cursor: pointer;
}

.radio-card.active {
  border-color: var(--crm-brand);
  background: var(--crm-brand-soft);
}

.radio-card strong {
  display: block;
  font-size: 13px;
  color: var(--crm-ink);
}

.radio-card span {
  display: block;
  margin-top: 2px;
  font-size: 11.5px;
  color: var(--crm-text-muted);
}

.handover-preview-box {
  margin-top: 16px;
  padding: 14px 16px;
  border-radius: 10px;
  background: var(--crm-bg-subtle);
  border: 1px solid var(--crm-border);
}

.hp-title {
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 13px;
  font-weight: 600;
  color: var(--crm-ink);
  margin-bottom: 12px;
}

.hp-stats {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 10px;
}

.hp-stat {
  padding: 10px 12px;
  border-radius: 8px;
  background: #fff;
  border: 1px solid var(--crm-border);
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.hp-stat.highlight {
  border-color: var(--crm-teal-border);
  background: var(--crm-teal-soft);
}

.hp-stat span {
  font-size: 11.5px;
  color: var(--crm-text-muted);
}

.hp-stat strong {
  font-size: 18px;
  color: var(--crm-ink);
}

.hp-stat small {
  font-size: 12px;
  font-weight: 500;
}

.hp-task-list {
  margin-top: 12px;
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.hp-sub-label {
  font-size: 12px;
  font-weight: 500;
  color: var(--crm-text-secondary);
}

.hp-task-row {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
  padding: 7px 10px;
  border-radius: 6px;
  background: #fff;
  border: 1px solid var(--crm-divider);
  font-size: 12px;
}

.due-keep {
  margin-left: auto;
  font-weight: 600;
  color: var(--crm-teal);
}

.modal-foot {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
}

@media (max-width: 1260px) {
  .dept-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}

@media (max-width: 820px) {
  .dept-grid,
  .form-grid-2,
  .radio-cards,
  .hp-stats {
    grid-template-columns: minmax(0, 1fr);
  }
}
</style>
