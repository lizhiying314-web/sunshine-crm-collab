<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue'
import {
  ArrowLeft,
  Building2,
  Check,
  CheckCircle2,
  ChevronRight,
  Copy,
  CreditCard,
  Download,
  ExternalLink,
  FileText,
  Lock,
  Plus,
  RefreshCw,
  Search,
  ShieldCheck,
  Sparkles,
  User,
  X,
} from 'lucide-vue-next'
import type { CompanyContact } from '../../../shared/types'
import { CrmEmptyState } from '../../../shared/ui'
import {
  formatNowTimestamp,
  maskSensitiveText,
  notifyToast,
  shouldMaskCompanyForUser,
  useCrmStore,
} from '../../../shared/crmSharedStore'
import type {
  OrderMembershipTier,
  OrderPaymentMethod,
  OrderPaymentStatus,
  PlatformOrderItem,
} from '../adminTypes'
import { canAccountPerform, useAdminState } from '../useAdminState'
import { useModalEsc } from '../useModalEsc'
import OrderDateRangePicker from './OrderDateRangePicker.vue'


const store = useCrmStore()
const { adminState, appendAuditLog } = useAdminState()
function requireOrderAction(action: 'canEdit' | 'canCreate') {
  const id = store.currentUser.value.id
  const profile = adminState.permissions.find(p => p.accountId === id)
  if (canAccountPerform(id, '07-3-1', action) && (action === 'canCreate' || profile?.canEditRecord)) return true
  notifyToast('当前账号没有这一订单操作权限', 'warning')
  return false
}

const keyword = ref('')
const tierFilter = ref<'all' | OrderMembershipTier>('all')
const statusFilter = ref<'all' | OrderPaymentStatus>('all')
const methodFilter = ref<'all' | OrderPaymentMethod>('all')

// 当前正在查看的独立「订单详情页」ID（null 表示列表态）
const selectedOrderId = ref<string | null>(null)
const remarkDraft = ref('')
const showInvoiceModal = ref(false)
const showContactModal = ref(false)

const viewingOrder = computed<PlatformOrderItem | null>(() => {
  if (!selectedOrderId.value) return null
  return adminState.platformOrders.find((o) => o.id === selectedOrderId.value) || null
})

watch(viewingOrder, () => {
  remarkDraft.value = ''
  showInvoiceModal.value = false
  showContactModal.value = false
})

const startDate = ref('')
const endDate = ref('')
const dateField = ref<'createdAt' | 'paidAt'>('createdAt')

function clearFilters() {
  startDate.value = endDate.value = keyword.value = ''
  dateField.value = 'createdAt'
  tierFilter.value = statusFilter.value = methodFilter.value = 'all'
}

const filteredOrders = computed(() => {
  const q = keyword.value.trim().toLowerCase()
  return adminState.platformOrders.filter((ord) => {
    const date = ord[dateField.value]?.slice(0, 10)
    if (startDate.value && (!date || date < startDate.value)) return false
    if (endDate.value && (!date || date > endDate.value)) return false

    if (tierFilter.value !== 'all' && ord.membershipTier !== tierFilter.value) return false
    if (statusFilter.value !== 'all' && ord.paymentStatus !== statusFilter.value) return false
    if (methodFilter.value !== 'all' && ord.paymentMethod !== methodFilter.value) return false

    if (!q) return true
    const ownerInfo = getOrderCustomerOwner(ord)
    return (
      ord.orderNo.toLowerCase().includes(q) ||
      ord.companyName.toLowerCase().includes(q) ||
      ord.companyCode.toLowerCase().includes(q) ||
      ownerInfo.ownerName.toLowerCase().includes(q) ||
      ord.operatorName.toLowerCase().includes(q) ||
      ord.piNumber.toLowerCase().includes(q) ||
      ord.transactionRef.toLowerCase().includes(q)
    )
  })
})

function getOrderCustomerOwner(ord: PlatformOrderItem): {
  hasOwner: boolean
  ownerName: string
  dept: string
} {
  const comp = store.state.companies.find((c) => c.id === ord.companyId)
  if (comp) {
    if (comp.ownerName && comp.ownerName.trim()) {
      return {
        hasOwner: true,
        ownerName: comp.ownerName,
        dept: comp.department || ord.operatorDept || '',
      }
    }
    return {
      hasOwner: false,
      ownerName: '无归属（公海）',
      dept: '公司公海池',
    }
  }
  if (ord.operatorName && ord.operatorName.trim() && ord.operatorName !== '无归属（公海）') {
    return {
      hasOwner: true,
      ownerName: ord.operatorName,
      dept: ord.operatorDept || '',
    }
  }
  return {
    hasOwner: false,
    ownerName: '无归属（公海）',
    dept: '公司公海池',
  }
}

function getMaskedBuyerContact(ord: PlatformOrderItem): string {
  const comp = store.state.companies.find((c) => c.id === ord.companyId)
  const mask = comp ? shouldMaskCompanyForUser(comp, store.currentUser.value) : false
  const maskedEmail = maskSensitiveText(ord.buyerContactEmail, mask)
  const matchedContact = comp?.contacts.find(
    (ct) => ct.email === ord.buyerContactEmail || ct.name === ord.buyerContactName
  ) || comp?.contacts[0]
  const phone = matchedContact?.phone ? maskSensitiveText(matchedContact.phone, mask) : ''
  return phone ? `${maskedEmail} / ${phone}` : maskedEmail
}

function getOrderInvoiceCode(ord: PlatformOrderItem): string {
  if (ord.invoiceStatus === '已开具 Commercial Invoice') {
    return ord.piNumber.replace(/^PI-/, 'INV-')
  }
  return ord.piNumber
}

function getOrderCompany(ord: PlatformOrderItem) {
  return store.state.companies.find((c) => c.id === ord.companyId) || null
}

function getOrderContactRecord(ord: PlatformOrderItem): CompanyContact | null {
  const comp = getOrderCompany(ord)
  if (!comp) return null
  return (
    comp.contacts.find(
      (ct) => ct.email === ord.buyerContactEmail || ct.name === ord.buyerContactName
    ) ||
    comp.contacts.find((ct) => ct.isPrimary) ||
    comp.contacts[0] ||
    null
  )
}

function hasLevel3ViewPerm(accountId: string, code: string): boolean {
  const profile = adminState.permissions.find((p) => p.accountId === accountId)
  if (!profile) return false
  if (profile.isSuperAdmin) return true
  return profile.level3Perms.some((p) => p.code === code && p.canView)
}

function getCustomerViewPermission(ord: PlatformOrderItem): { allowed: boolean; reason?: string } {
  const comp = getOrderCompany(ord)
  if (!comp) return { allowed: false, reason: '该订单尚未关联 CRM 公司档案' }
  const user = store.currentUser.value
  const profile = adminState.permissions.find((p) => p.accountId === user.id)
  if (profile?.isSuperAdmin || user.role === 'admin') return { allowed: true }

  const hasCustomerModuleView =
    hasLevel3ViewPerm(user.id, '06-1-1') ||
    hasLevel3ViewPerm(user.id, '06-1-2')
  if (!hasCustomerModuleView) {
    return { allowed: false, reason: '当前账号暂无「06 公司客户」查看权限' }
  }

  const scope = profile?.visibilityScope || 'self_and_pool'
  if (scope === 'all_platform' || scope === 'audit_only') return { allowed: true }
  if (scope === 'department') {
    if (!comp.ownerName || comp.ownerName === user.name || comp.department === user.department) {
      return { allowed: true }
    }
    return { allowed: false, reason: '仅支持查看本部门及公海客户详情' }
  }
  if (scope === 'self_and_pool') {
    if (!comp.ownerName || comp.ownerName === user.name) return { allowed: true }
    return { allowed: false, reason: '该客户归属其他业务员，当前账号无查看权限' }
  }
  if (comp.ownerName === user.name) return { allowed: true }
  return { allowed: false, reason: '仅支持查看本人名下客户详情' }
}

function getContactViewPermission(ord: PlatformOrderItem): {
  allowed: boolean
  masked: boolean
  reason?: string
} {
  const custPerm = getCustomerViewPermission(ord)
  if (!custPerm.allowed) return { allowed: false, masked: true, reason: custPerm.reason }
  const user = store.currentUser.value
  const profile = adminState.permissions.find((p) => p.accountId === user.id)
  if (profile?.isSuperAdmin || user.role === 'admin') return { allowed: true, masked: false }

  if (!hasLevel3ViewPerm(user.id, '06-2-1')) {
    return { allowed: false, masked: true, reason: '当前账号暂无「联系人详情」查看权限' }
  }
  const comp = getOrderCompany(ord)
  const masked = comp ? shouldMaskCompanyForUser(comp, user) : false
  return { allowed: true, masked }
}

function openOrderCustomerDetail(ord: PlatformOrderItem) {
  const perm = getCustomerViewPermission(ord)
  if (!perm.allowed) {
    notifyToast(perm.reason || '当前账号无权查看该客户详情', 'warning')
    return
  }
  store.openCompanyDrawer(ord.companyId)
}

function openOrderContactDetail(ord: PlatformOrderItem) {
  const perm = getContactViewPermission(ord)
  if (!perm.allowed) {
    notifyToast(perm.reason || '当前账号无权查看该联系人详情', 'warning')
    return
  }
  showContactModal.value = true
}

function getMailStatusMeta(status?: CompanyContact['mailStatus']) {
  switch (status) {
    case 'deliverable':
      return { label: '邮件可达', cls: 'crm-badge-success' }
    case 'unsubscribed':
      return { label: '已退订', cls: 'crm-badge-warning' }
    case 'bounced':
      return { label: '已退信', cls: 'crm-badge-danger' }
    default:
      return { label: '未校验', cls: 'crm-badge-neutral' }
  }
}

const activeOrderContact = computed(() => {
  if (!viewingOrder.value) return null
  const ord = viewingOrder.value
  const comp = getOrderCompany(ord)
  const ct = getOrderContactRecord(ord)
  const perm = getContactViewPermission(ord)
  const mask = perm.masked
  return {
    name: ct?.name || ord.buyerContactName,
    title: ct?.title || '订单提交人',
    isPrimary: ct?.isPrimary ?? true,
    employmentStatus: ct?.employmentStatus || 'active',
    email: maskSensitiveText(ct?.email || ord.buyerContactEmail, mask),
    phone: ct?.phone ? maskSensitiveText(ct.phone, mask) : '暂未登记',
    whatsapp: ct?.whatsapp ? maskSensitiveText(ct.whatsapp, mask) : '暂未登记',
    platformAccount: ct?.platformAccount || '未关联平台登录账号',
    mailStatus: ct?.mailStatus,
    tenureStart: ct?.tenureStart || '—',
    tenureEnd: ct?.tenureEnd || '',
    leadCode: ct?.leadCode || '',
    alsoAtCompanies: ct?.alsoAtCompanies || [],
    companyName: comp?.name || ord.companyName,
    companyCode: comp?.companyCode || ord.companyCode,
    country: ord.country,
    masked: mask,
  }
})

function formatAmount(currency: 'USD' | 'CNY', amount: number): string {
  const sym = currency === 'CNY' ? '¥' : '$'
  return `${sym}${amount.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
}

function getTierBadgeInfo(tier: OrderMembershipTier) {
  switch (tier) {
    case 'Diamond':
      return { label: 'Diamond 钻石', cls: 'tier-diamond' }
    case 'Gold':
      return { label: 'Gold 金牌', cls: 'tier-gold' }
    case 'Silver':
      return { label: 'Silver 银牌', cls: 'tier-silver' }
    case 'Bronze':
      return { label: 'Bronze 铜牌', cls: 'tier-bronze' }
  }
}

function getPaymentStatusMeta(status: OrderPaymentStatus) {
  switch (status) {
    case 'paid':
      return { label: '已支付', cls: 'crm-badge-success' }
    case 'pending_verify':
      return { label: '水单待核销', cls: 'crm-badge-warning' }
    case 'unpaid':
      return { label: '待支付', cls: 'crm-badge-info' }
    case 'refunded':
      return { label: '已退款', cls: 'crm-badge-danger' }
    case 'cancelled':
      return { label: '已关闭', cls: 'crm-badge-neutral' }
  }
}

function openOrderDetail(ord: PlatformOrderItem) {
  selectedOrderId.value = ord.id
}

async function copyOrderNo(orderNo: string) {
  try {
    await navigator.clipboard.writeText(orderNo)
    notifyToast(`已复制订单号：${orderNo}`)
  } catch {
    notifyToast(`订单号：${orderNo}`, 'info')
  }
}

// ==================== 核心业务联动动作 ====================
function handlePullPlatformOrders() {
  if (!requireOrderAction('canEdit')) return
  const now = formatNowTimestamp()
  adminState.platformOrders.forEach((o) => {
    o.lastSyncedAt = now
  })

  // 若尚未拉取过 Cedar Metals 最新续签订单，则演示增量拉取一笔真实平台新订单
  const demoOrderNo = 'ORD-20261225-8910'
  if (!adminState.platformOrders.some((o) => o.orderNo === demoOrderNo)) {
    const cedar = store.state.companies.find((c) => c.id === 'comp-cedar')
    adminState.platformOrders.unshift({
      id: `ord-pull-${Date.now()}`,
      orderNo: demoOrderNo,
      companyId: cedar?.id || 'comp-cedar',
      companyCode: cedar?.companyCode || 'CUS-2026-0319',
      companyName: cedar?.name || 'Cedar Metals Corp.',
      country: '美国 · Atlanta',
      buyerContactName: cedar?.contacts[0]?.name || 'Nathan Brooks',
      buyerContactEmail: cedar?.contacts[0]?.email || 'nbrooks@cedarmetals.example.com',
      operatorName: cedar?.ownerName || '黄家宝',
      operatorDept: '国际业务一部',
      orderType: '新签开通',
      membershipTier: 'Silver',
      durationYears: '1 年',
      yearCount: 1,
      periodStart: '2026-12-25',
      periodEnd: '2027-12-24',
      paymentMethod: 'Stripe 企业信用卡',
      paymentStatus: 'paid',
      currency: 'USD',
      listAmount: 3800,
      discountAmount: 0,
      paidAmount: 3800,
      piNumber: 'PI-SUN-2026-1225',
      transactionRef: 'ch_3Qa19CedarSyncLive',
      invoiceStatus: '已开具 Commercial Invoice',
      crmSyncState: 'pending_sync',
      createdAt: now,
      paidAt: now,
      lastSyncedAt: now,
      platformOrderUrl: `https://admin.sunshinescrap.com/orders/${demoOrderNo}`,
      deliverablesSummary: 'Silver 银牌会员 1 年新签 · 完整企业店铺 + 无限供需市场查看',
      remark: '刚从 SUNSHINE 官网订单中心增量拉取的新成交订单，待一键同步写入客户会员周期。',
      syncLogs: [
        { time: now, actor: 'SUNSHINE 平台订单同步接口', action: `增量拉取新支付订单 ${demoOrderNo} ($3,800.00)` },
      ],
    })
    appendAuditLog({
      actionCategory: '平台审核与同步',
      targetLabel: demoOrderNo,
      summary: `从 SUNSHINE 平台后台增量拉取新成交订单 ${demoOrderNo}（Cedar Metals Corp. · Silver 1年）`,
    })
    store.pushBusEvent(
      '07 平台订单同步',
      '06 公司客户 / 02 数据看板',
      store.currentUser.value.name,
      `增量同步平台新支付订单 ${demoOrderNo}（Cedar Metals Corp. · $3,800.00）`
    )
    notifyToast(`同步完成：从平台拉取到 1 笔新成交订单（${demoOrderNo}）并刷新全部同步时间戳！`)
  } else {
    appendAuditLog({
      actionCategory: '平台审核与同步',
      targetLabel: '平台订单队列',
      summary: `执行平台订单全量对账刷新（共核对 ${adminState.platformOrders.length} 笔订单状态无差异）`,
    })
    notifyToast(`已完成与 SUNSHINE 平台订单后台对账同步（共 ${adminState.platformOrders.length} 笔订单最新）！`)
  }
}

function confirmWirePaymentReceived(ord: PlatformOrderItem) {
  if (!requireOrderAction('canEdit')) return
  const now = formatNowTimestamp()
  ord.paymentStatus = 'paid'
  ord.paidAt = now
  ord.invoiceStatus = '已开具 Commercial Invoice'
  ord.lastSyncedAt = now
  ord.syncLogs.push({
    time: now,
    actor: store.currentUser.value.name,
    action: `核验银行电汇水单到账 ${formatAmount(ord.currency, ord.paidAmount)}，订单状态更新为【已支付】`,
  })
  appendAuditLog({
    actionCategory: '平台审核与同步',
    riskLevel: 'sensitive',
    targetLabel: `${ord.orderNo} (${ord.companyName})`,
    summary: `确认订单 ${ord.orderNo} 银行电汇水单核销到账 ${formatAmount(ord.currency, ord.paidAmount)}`,
  })
  notifyToast(`已确认订单 ${ord.orderNo} 到账！现在可一键同步开通客户会员周期。`)
}

function syncOrderToCompanyMembership(ord: PlatformOrderItem) {
  if (!requireOrderAction('canEdit')) return
  if (ord.paymentStatus !== 'paid') {
    notifyToast('仅【已支付】状态的订单可同步开通客户会员周期', 'warning')
    return
  }
  const now = formatNowTimestamp()
  const comp = store.state.companies.find((c) => c.id === ord.companyId)
  if (comp) {
    store.addMembershipPeriod(comp.id, {
      periodLabel: `${ord.periodStart.slice(0, 4)}-${ord.periodEnd.slice(0, 4)} ${ord.membershipTier} (${ord.durationYears})`,
      tier: ord.membershipTier,
      grantType: ord.orderType === '升级补差' ? 'upgrade_diff' : 'paid_annual',
      startDate: ord.periodStart,
      endDate: ord.periodEnd,
      amountUsd: ord.currency === 'USD' ? ord.paidAmount : Math.round(ord.paidAmount / 7.2),
      approver: store.currentUser.value.name,
      renewalStatus: ord.orderType === '到期续费' ? 'renewed' : 'converted_to_paid',
      quotas: {
        marketViewsLimit: ord.membershipTier === 'Bronze' ? 20 : 'Unlimited',
        marketViewsUsed: 0,
        leadsViewsLimit: ord.membershipTier === 'Bronze' ? 30 : 120,
        leadsViewsUsed: 0,
        activePostsCount: comp.sunshineLeadsPosts?.length ?? 0,
        serviceDeliverables: ord.deliverablesSummary,
      },
      outcomes: {
        validSupplyDemandPosts: comp.sunshineLeadsPosts?.length ?? 0,
        unlockedPartners: 0,
        directChatsInitiated: 0,
        inquiriesReceived: 0,
        effectiveReplies: 0,
      },
    })
  }

  ord.crmSyncState = 'synced'
  ord.lastSyncedAt = now
  ord.syncLogs.push({
    time: now,
    actor: store.currentUser.value.name,
    action: `已将 ${ord.membershipTier}（${ord.durationYears}：${ord.periodStart} ~ ${ord.periodEnd}）会员权益同步写入 06 客户档案`,
  })

  appendAuditLog({
    actionCategory: '平台审核与同步',
    targetLabel: `${ord.orderNo} (${ord.companyName})`,
    summary: `将已支付订单 ${ord.orderNo} 同步写入客户「${ord.companyName}」会员周期档案（${ord.membershipTier} · ${ord.durationYears}）`,
  })
  store.pushBusEvent(
    '07 平台订单管理',
    '06 公司客户 / 02 数据看板',
    store.currentUser.value.name,
    `订单 ${ord.orderNo} 同步开通「${ord.companyName}」${ord.membershipTier}（${ord.durationYears}）会员周期`
  )
}

function saveOrderRemark(ord: PlatformOrderItem) {
  if (!requireOrderAction('canEdit')) return
  const content = remarkDraft.value.trim()
  if (!content) {
    notifyToast('请输入订单修改或核对备注内容', 'warning')
    return
  }
  const now = formatNowTimestamp()
  ord.remark = content
  ord.syncLogs.unshift({
    time: now,
    actor: store.currentUser.value.name,
    action: content,
  })
  remarkDraft.value = ''
  appendAuditLog({
    actionCategory: '平台审核与同步',
    actionType: '编辑资料',
    targetEntity: '平台订单',
    targetLabel: ord.orderNo,
    companyId: ord.companyId,
    summary: `新增订单修改备注：${content}`,
  })
  notifyToast('订单修改备注已保存！')
}

// ==================== 创建订单弹窗（完整对齐订单详情页全部字段，支持关联选择客户） ====================
const showCreateModal = ref(false)
const createForm = reactive({
  companyId: '',
  buyerContactName: '',
  buyerContactEmail: '',
  operatorName: '黄家宝',
  orderType: '新签开通' as PlatformOrderItem['orderType'],
  membershipTier: 'Gold' as OrderMembershipTier,
  yearCount: 1,
  periodStart: '2026-12-25',
  periodEnd: '2027-12-24',
  paymentMethod: '国际电汇 (T/T Wire)' as OrderPaymentMethod,
  paymentStatus: 'pending_verify' as OrderPaymentStatus,
  currency: 'USD' as 'USD' | 'CNY',
  listAmount: 6800,
  discountAmount: 0,
  paidAmount: 6800,
  piNumber: '',
  transactionRef: '',
  invoiceStatus: '待开票' as PlatformOrderItem['invoiceStatus'],
  deliverablesSummary: '',
  remark: '',
})

const selectableCompanies = computed(() =>
  store.state.companies.filter((c) => !c.isBlacklisted)
)

const tierDefaultPrices: Record<OrderMembershipTier, number> = {
  Bronze: 1980,
  Silver: 3800,
  Gold: 6800,
  Diamond: 12000,
}

function syncPeriodEndFromStart() {
  const m = createForm.periodStart.match(/^(\d{4})-(\d{2})-(\d{2})$/)
  if (!m) return
  const endY = Number(m[1]) + Number(createForm.yearCount || 1)
  const d = new Date(endY, Number(m[2]) - 1, Number(m[3]) - 1)
  createForm.periodEnd = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

function recalcSuggestedAmount() {
  const unit = tierDefaultPrices[createForm.membershipTier] || 6800
  const baseUsd = unit * createForm.yearCount
  const listAmt = createForm.currency === 'CNY' ? Math.round(baseUsd * 7.2) : baseUsd
  createForm.listAmount = listAmt
  createForm.paidAmount = Math.max(0, listAmt - (Number(createForm.discountAmount) || 0))
  createForm.deliverablesSummary = `${createForm.membershipTier} 会员 ${createForm.yearCount} 年期标准平台权益套餐`
  syncPeriodEndFromStart()
}

function syncPaidFromDiscount() {
  createForm.paidAmount = Math.max(0, (Number(createForm.listAmount) || 0) - (Number(createForm.discountAmount) || 0))
}

function openCreateOrderModal() {
  if (!requireOrderAction('canCreate')) return
  const firstComp = selectableCompanies.value[0]
  createForm.companyId = firstComp?.id || ''
  createForm.orderType = '新签开通'
  createForm.membershipTier = 'Gold'
  createForm.yearCount = 1
  createForm.periodStart = '2026-12-25'
  createForm.paymentMethod = '国际电汇 (T/T Wire)'
  createForm.paymentStatus = 'pending_verify'
  createForm.currency = 'USD'
  createForm.discountAmount = 0
  createForm.invoiceStatus = '待开票'
  createForm.piNumber = `PI-SUN-2026-${Math.floor(1300 + Math.random() * 600)}`
  createForm.transactionRef = ''
  createForm.remark = ''
  onCreateCompanyChange()
  recalcSuggestedAmount()
  showCreateModal.value = true
}

function onCreateCompanyChange() {
  const comp = store.state.companies.find((c) => c.id === createForm.companyId)
  if (!comp) return
  if (comp.ownerName) createForm.operatorName = comp.ownerName
  const primaryCt = comp.contacts.find((ct) => ct.isPrimary) || comp.contacts[0]
  createForm.buyerContactName = primaryCt?.name || 'Procurement Desk'
  createForm.buyerContactEmail = primaryCt?.email || 'billing@buyer.example.com'
}

function handleCreateOrderSubmit() {
  if (!requireOrderAction('canCreate')) return
  const comp = store.state.companies.find((c) => c.id === createForm.companyId)
  if (!comp) {
    notifyToast('请选择订单关联的公司客户', 'warning')
    return
  }
  if (!(createForm.paidAmount > 0)) {
    notifyToast('请输入大于 0 的实付订单金额', 'warning')
    return
  }

  const now = formatNowTimestamp()
  const seq = String(Math.floor(8920 + Math.random() * 900))
  const orderNo = `ORD-20261225-${seq}`
  const operatorAcc = adminState.accounts.find((a) => a.name === createForm.operatorName)
  const primaryCt = comp.contacts.find((ct) => ct.isPrimary) || comp.contacts[0]

  const newOrd: PlatformOrderItem = {
    id: `ord-${Date.now()}`,
    orderNo,
    companyId: comp.id,
    companyCode: comp.companyCode,
    companyName: comp.name,
    country: `${comp.country} · ${comp.city}`,
    buyerContactName: createForm.buyerContactName.trim() || primaryCt?.name || 'Procurement Desk',
    buyerContactEmail: createForm.buyerContactEmail.trim() || primaryCt?.email || 'billing@buyer.example.com',
    operatorName: createForm.operatorName,
    operatorDept: operatorAcc?.department || comp.department || '国际业务一部',
    orderType: createForm.orderType,
    membershipTier: createForm.membershipTier,
    durationYears: `${createForm.yearCount} 年`,
    yearCount: createForm.yearCount,
    periodStart: createForm.periodStart || '2026-12-25',
    periodEnd: createForm.periodEnd || '2027-12-24',
    paymentMethod: createForm.paymentMethod,
    paymentStatus: createForm.paymentStatus,
    currency: createForm.currency,
    listAmount: Number(createForm.listAmount) || createForm.paidAmount,
    discountAmount: Number(createForm.discountAmount) || 0,
    paidAmount: Number(createForm.paidAmount),
    piNumber: createForm.piNumber.trim() || `PI-SUN-2026-${seq}`,
    transactionRef: createForm.transactionRef.trim() || '待补充支付流水号',
    invoiceStatus: createForm.invoiceStatus,
    crmSyncState: 'pending_sync',
    createdAt: now,
    paidAt: createForm.paymentStatus === 'paid' ? now : null,
    lastSyncedAt: now,
    platformOrderUrl: `https://admin.sunshinescrap.com/orders/${orderNo}`,
    deliverablesSummary: createForm.deliverablesSummary.trim() || `${createForm.membershipTier} 会员 ${createForm.yearCount} 年期标准平台权益套餐`,
    remark: createForm.remark.trim() || '管理员在 CRM 创建的会员订单',
    syncLogs: [
      {
        time: now,
        actor: store.currentUser.value.name,
        action: `创建会员订单 ${orderNo}（${comp.name} · ${createForm.membershipTier} ${createForm.yearCount}年）`,
      },
    ],
  }

  adminState.platformOrders.unshift(newOrd)
  appendAuditLog({
    actionCategory: '平台审核与同步',
    actionType: '订单与会员核销',
    riskLevel: 'sensitive',
    targetLabel: `${orderNo} (${comp.name})`,
    summary: `创建会员订单 ${orderNo}：${createForm.membershipTier} ${createForm.yearCount}年，金额 ${formatAmount(newOrd.currency, newOrd.paidAmount)}，操作人：${newOrd.operatorName}`,
  })
  showCreateModal.value = false
  selectedOrderId.value = newOrd.id
  notifyToast(`已创建订单 ${orderNo} 并打开订单详情页！`)
}

function exportOrdersCsv() {
  const profile = adminState.permissions.find(p => p.accountId === store.currentUser.value.id)
  if (!profile?.canExportData || !profile.level3Perms.some(p => p.code === '07-3-1' && p.canView && p.canImportExport)) {
    return notifyToast('当前账号没有订单导出权限', 'warning')
  }
  if (!filteredOrders.value.length) {
    notifyToast('当前筛选条件下没有可导出的订单记录', 'warning')
    return
  }
  const headers = [
    '订单号',
    '公司名',
    '企业编号',
    '客户归属',
    '会员等级',
    '年限',
    '订单类型',
    '币种',
    '实付金额',
    '支付方式',
    '支付状态',
    'CRM同步状态',
    '形式发票PI号',
    '创建时间',
  ]
  const escapeCsv = (val: string | number) => `"${String(val ?? '').replace(/"/g, '""')}"`
  const rows = filteredOrders.value.map((o) =>
    [
      o.orderNo,
      o.companyName,
      o.companyCode,
      getOrderCustomerOwner(o).ownerName,
      o.membershipTier,
      o.durationYears,
      o.orderType,
      o.currency,
      o.paidAmount,
      o.paymentMethod,
      getPaymentStatusMeta(o.paymentStatus).label,
      o.crmSyncState === 'synced' ? '已同步客户档案' : '待同步档案',
      o.piNumber,
      o.createdAt,
    ]
      .map(escapeCsv)
      .join(',')
  )
  const csvContent = '\uFEFF' + [headers.map(escapeCsv).join(','), ...rows].join('\r\n')
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = `SUNSHINE_CRM_平台同步订单报表_${new Date().toISOString().slice(0, 10)}.csv`
  a.click()
  URL.revokeObjectURL(url)
  appendAuditLog({
    actionCategory: '数据导入导出与指派',
    riskLevel: 'sensitive',
    targetLabel: '平台订单报表',
    summary: `导出平台同步订单 CSV 报表（共 ${filteredOrders.value.length} 笔）`,
  })
  notifyToast(`已导出 ${filteredOrders.value.length} 笔平台订单报表！`)
}

useModalEsc([
  () => {
    if (showContactModal.value) {
      showContactModal.value = false
      return true
    }
    if (showInvoiceModal.value) {
      showInvoiceModal.value = false
      return true
    }
    if (showCreateModal.value) {
      showCreateModal.value = false
      return true
    }
    return false
  },
])
</script>

<template>
  <div class="orders-tab-wrap">
    <!-- ==================== 视图 A：独立「订单详情页」 ==================== -->
    <div v-if="viewingOrder" class="order-detail-page">
      <!-- 顶部返回与核心动作条 -->
      <div class="detail-topbar">
        <button
          type="button"
          class="crm-btn crm-btn-outline crm-btn-sm"
          @click="selectedOrderId = null"
        >
          <ArrowLeft :size="14" />
          返回订单列表
        </button>

        <div class="detail-top-actions">
          <button
            v-if="viewingOrder.paymentStatus === 'pending_verify'"
            type="button"
            class="crm-btn crm-btn-teal crm-btn-sm"
            @click="confirmWirePaymentReceived(viewingOrder)"
          >
            <CheckCircle2 :size="14" />
            确认水单核销到账
          </button>

          <button
            v-if="viewingOrder.paymentStatus === 'paid' && viewingOrder.crmSyncState !== 'synced'"
            type="button"
            class="crm-btn crm-btn-primary crm-btn-sm"
            @click="syncOrderToCompanyMembership(viewingOrder)"
          >
            <Sparkles :size="14" />
            同步开通会员周期至 06 客户档案
          </button>
        </div>
      </div>

      <!-- 顶部摘要卡：订单身份 + 放大状态与金额 -->
      <section class="crm-card detail-hero-card">
        <div class="dh-left">
          <div class="dh-no-line">
            <span class="dh-order-label">订单编号</span>
            <strong class="dh-order-no tabular-nums">{{ viewingOrder.orderNo }}</strong>
            <button
              type="button"
              class="copy-chip-btn"
              title="复制订单号"
              @click="copyOrderNo(viewingOrder.orderNo)"
            >
              <Copy :size="12" />
              复制
            </button>
            <span class="crm-badge crm-badge-brand">{{ viewingOrder.orderType }}</span>
            <span class="dh-source-tag">
              {{ viewingOrder.id.startsWith('ord-1') || viewingOrder.id.startsWith('ord-pull') ? '官网平台同步' : 'CRM 后台创建' }}
            </span>
          </div>

          <div class="dh-base-grid">
            <div class="dh-base-item">
              <span class="dh-item-label">签约客户</span>
              <button
                type="button"
                class="entity-jump-link"
                :class="{ locked: !getCustomerViewPermission(viewingOrder).allowed }"
                :title="getCustomerViewPermission(viewingOrder).allowed ? '点击查看客户 360 详情' : getCustomerViewPermission(viewingOrder).reason"
                @click="openOrderCustomerDetail(viewingOrder)"
              >
                <Building2 :size="14" />
                <span>{{ viewingOrder.companyName }}</span>
                <ChevronRight v-if="getCustomerViewPermission(viewingOrder).allowed" :size="14" />
                <Lock v-else :size="12" />
              </button>
            </div>
            <div class="dh-base-item">
              <span class="dh-item-label">国家 / 地区</span>
              <strong class="dh-item-val">{{ viewingOrder.country }}</strong>
            </div>
            <div class="dh-base-item">
              <span class="dh-item-label">客户归属</span>
              <div class="dh-owner-val">
                <span
                  class="crm-badge"
                  :class="getOrderCustomerOwner(viewingOrder).hasOwner ? 'crm-badge-teal' : 'crm-badge-neutral'"
                >
                  {{ getOrderCustomerOwner(viewingOrder).hasOwner ? '有归属' : '无归属' }}
                </span>
                <strong class="dh-item-val">{{ getOrderCustomerOwner(viewingOrder).ownerName }}</strong>
              </div>
            </div>
            <div class="dh-base-item">
              <span class="dh-item-label">订单创建时间</span>
              <strong class="dh-item-val tabular-nums">{{ viewingOrder.createdAt }}</strong>
            </div>
          </div>
        </div>

        <div class="dh-highlight-side">
          <div class="dh-status-box">
            <span class="dh-hl-label">订单支付状态</span>
            <span class="dh-status-lg" :class="getPaymentStatusMeta(viewingOrder.paymentStatus).cls">
              {{ getPaymentStatusMeta(viewingOrder.paymentStatus).label }}
            </span>
          </div>
          <div class="dh-amount-box tabular-nums">
            <span class="dh-hl-label">实付金额 ({{ viewingOrder.currency }})</span>
            <strong class="dh-amount-lg">{{ formatAmount(viewingOrder.currency, viewingOrder.paidAmount) }}</strong>
            <small v-if="viewingOrder.discountAmount > 0">
              原价 {{ formatAmount(viewingOrder.currency, viewingOrder.listAmount) }} · 减免 {{ formatAmount(viewingOrder.currency, viewingOrder.discountAmount) }}
            </small>
          </div>
        </div>
      </section>

      <!-- 订单流程（连线 5 步履约进度） -->
      <section class="crm-card detail-flow-card">
        <div class="flow-track">
          <div class="flow-step done">
            <div class="flow-node">
              <span class="flow-dot"><Check :size="13" /></span>
              <span class="flow-line"></span>
            </div>
            <div class="flow-meta">
              <strong>创建订单</strong>
              <small class="tabular-nums">{{ viewingOrder.createdAt }}</small>
            </div>
          </div>

          <div class="flow-step done">
            <div class="flow-node">
              <span class="flow-dot"><Check :size="13" /></span>
              <span class="flow-line"></span>
            </div>
            <div class="flow-meta">
              <strong>支付方式</strong>
              <small>{{ viewingOrder.paymentMethod }}</small>
            </div>
          </div>

          <div
            class="flow-step"
            :class="{
              done: viewingOrder.paymentStatus === 'paid',
              active: viewingOrder.paymentStatus === 'pending_verify' || viewingOrder.paymentStatus === 'unpaid',
            }"
          >
            <div class="flow-node">
              <span class="flow-dot">
                <Check v-if="viewingOrder.paymentStatus === 'paid'" :size="13" />
                <template v-else>3</template>
              </span>
              <span class="flow-line"></span>
            </div>
            <div class="flow-meta">
              <strong>{{ getPaymentStatusMeta(viewingOrder.paymentStatus).label }}</strong>
              <small class="tabular-nums">{{ viewingOrder.paidAt || '待确认到账' }}</small>
            </div>
          </div>

          <div
            class="flow-step"
            :class="{
              done: viewingOrder.invoiceStatus === '已开具 Commercial Invoice',
              active: viewingOrder.paymentStatus === 'paid' && viewingOrder.invoiceStatus === '待开票',
            }"
          >
            <div class="flow-node">
              <span class="flow-dot">
                <Check v-if="viewingOrder.invoiceStatus === '已开具 Commercial Invoice'" :size="13" />
                <template v-else>4</template>
              </span>
              <span class="flow-line"></span>
            </div>
            <div class="flow-meta">
              <strong>发票开具</strong>
              <small>{{ viewingOrder.invoiceStatus === '已开具 Commercial Invoice' ? '已开具发票' : viewingOrder.invoiceStatus }}</small>
            </div>
          </div>

          <div
            class="flow-step"
            :class="{
              done: viewingOrder.crmSyncState === 'synced' && viewingOrder.paymentStatus === 'paid',
              active: viewingOrder.paymentStatus === 'paid' && viewingOrder.crmSyncState !== 'synced',
            }"
          >
            <div class="flow-node">
              <span class="flow-dot">
                <Check v-if="viewingOrder.crmSyncState === 'synced' && viewingOrder.paymentStatus === 'paid'" :size="13" />
                <template v-else>5</template>
              </span>
            </div>
            <div class="flow-meta">
              <strong>权益发放</strong>
              <small>{{ viewingOrder.crmSyncState === 'synced' && viewingOrder.paymentStatus === 'paid' ? '已发放生效' : '待同步发放' }}</small>
            </div>
          </div>
        </div>
      </section>

      <!-- 主体双栏排版：左列交易产品与结算 / 右列签约客户与修改记录 -->
      <div class="detail-main-grid">
        <div class="detail-col-primary">
          <!-- 订单产品 -->
          <section class="crm-card info-block-card">
            <div class="card-head-row">
              <h4>
                <ShieldCheck :size="16" />
                订单产品
              </h4>
              <span
                class="crm-badge"
                :class="viewingOrder.crmSyncState === 'synced' ? 'crm-badge-teal' : 'crm-badge-warning'"
              >
                {{ viewingOrder.crmSyncState === 'synced' ? '权益已同步至客户档案' : '待同步权益' }}
              </span>
            </div>
            <dl class="detail-dl detail-dl-3">
              <div>
                <dt>业务类型</dt>
                <dd>{{ viewingOrder.orderType }}</dd>
              </div>
              <div>
                <dt>开通等级</dt>
                <dd>
                  <span class="tier-pill" :class="getTierBadgeInfo(viewingOrder.membershipTier).cls">
                    {{ getTierBadgeInfo(viewingOrder.membershipTier).label }}
                  </span>
                </dd>
              </div>
              <div>
                <dt>购买年限</dt>
                <dd class="tabular-nums"><strong>{{ viewingOrder.durationYears }}</strong></dd>
              </div>
              <div>
                <dt>生效时间</dt>
                <dd class="tabular-nums">{{ viewingOrder.periodStart }}</dd>
              </div>
              <div>
                <dt>失效时间</dt>
                <dd class="tabular-nums">{{ viewingOrder.periodEnd }}</dd>
              </div>
              <div>
                <dt>最近同步时间</dt>
                <dd class="tabular-nums">{{ viewingOrder.lastSyncedAt }}</dd>
              </div>
            </dl>
            <div class="entitlement-box">
              <span class="entitlement-label">包含权益</span>
              <p>{{ viewingOrder.deliverablesSummary }}</p>
            </div>
          </section>

          <!-- 支付与结算 -->
          <section class="crm-card info-block-card">
            <div class="card-head-row">
              <h4>
                <CreditCard :size="16" />
                支付与结算
              </h4>
              <span class="crm-badge" :class="getPaymentStatusMeta(viewingOrder.paymentStatus).cls">
                {{ getPaymentStatusMeta(viewingOrder.paymentStatus).label }}
              </span>
            </div>
            <dl class="detail-dl">
              <div>
                <dt>支付方式</dt>
                <dd>{{ viewingOrder.paymentMethod }}</dd>
              </div>
              <div>
                <dt>支付完成时间</dt>
                <dd class="tabular-nums">{{ viewingOrder.paidAt || '尚未完成支付' }}</dd>
              </div>
              <div class="full-dl">
                <dt>支付流水 / 银行水单号</dt>
                <dd class="ref-copy-row">
                  <code class="mono-inline">{{ viewingOrder.transactionRef }}</code>
                  <button
                    type="button"
                    class="copy-chip-btn"
                    title="复制流水号"
                    @click="copyOrderNo(viewingOrder.transactionRef)"
                  >
                    <Copy :size="11" />
                    复制
                  </button>
                </dd>
              </div>
              <div>
                <dt>形式发票号 (PI)</dt>
                <dd class="tabular-nums mono-inline">{{ viewingOrder.piNumber }}</dd>
              </div>
              <div>
                <dt>商业发票号 (Invoice)</dt>
                <dd class="tabular-nums mono-inline">
                  {{ viewingOrder.invoiceStatus === '已开具 Commercial Invoice' ? getOrderInvoiceCode(viewingOrder) : '暂未开具' }}
                </dd>
              </div>
              <div class="full-dl">
                <dt>发票查看链接</dt>
                <dd>
                  <button
                    v-if="viewingOrder.invoiceStatus === '已开具 Commercial Invoice'"
                    type="button"
                    class="invoice-view-link"
                    @click="showInvoiceModal = true"
                  >
                    <FileText :size="14" />
                    查看电子商业发票（{{ getOrderInvoiceCode(viewingOrder) }}）
                    <ExternalLink :size="12" />
                  </button>
                  <span v-else class="invoice-pending-tag">
                    {{ viewingOrder.invoiceStatus === '已作废' ? '发票已作废，无有效查看链接' : '暂未开具商业发票（到账开票后可在此预览）' }}
                  </span>
                </dd>
              </div>
            </dl>

            <!-- 费用明细汇总条 -->
            <div class="amount-breakdown-bar tabular-nums">
              <div class="ab-cell">
                <span>标准挂牌价</span>
                <strong>{{ formatAmount(viewingOrder.currency, viewingOrder.listAmount) }}</strong>
              </div>
              <div class="ab-cell">
                <span>优惠减免</span>
                <strong :class="{ 'discount-val': viewingOrder.discountAmount > 0 }">
                  {{ viewingOrder.discountAmount > 0 ? `- ${formatAmount(viewingOrder.currency, viewingOrder.discountAmount)}` : formatAmount(viewingOrder.currency, 0) }}
                </strong>
              </div>
              <div class="ab-cell ab-final">
                <span>实付总额 ({{ viewingOrder.currency }})</span>
                <strong>{{ formatAmount(viewingOrder.currency, viewingOrder.paidAmount) }}</strong>
              </div>
            </div>
          </section>
        </div>

        <div class="detail-col-secondary">
          <!-- 签约公司 -->
          <section class="crm-card info-block-card">
            <h4>
              <Building2 :size="16" />
              签约公司
            </h4>
            <dl class="detail-dl">
              <div class="full-dl">
                <dt>公司名称</dt>
                <dd>
                  <button
                    type="button"
                    class="entity-jump-link"
                    :class="{ locked: !getCustomerViewPermission(viewingOrder).allowed }"
                    :title="getCustomerViewPermission(viewingOrder).allowed ? '点击打开客户 360 档案' : getCustomerViewPermission(viewingOrder).reason"
                    @click="openOrderCustomerDetail(viewingOrder)"
                  >
                    <span>{{ viewingOrder.companyName }}</span>
                    <ChevronRight v-if="getCustomerViewPermission(viewingOrder).allowed" :size="14" />
                    <Lock v-else :size="12" />
                  </button>
                </dd>
              </div>
              <div>
                <dt>客户编号</dt>
                <dd class="tabular-nums mono-inline">{{ viewingOrder.companyCode }}</dd>
              </div>
              <div>
                <dt>客户归属人</dt>
                <dd>
                  <template v-if="getOrderCustomerOwner(viewingOrder).hasOwner">
                    <strong>{{ getOrderCustomerOwner(viewingOrder).ownerName }}</strong>
                    <span v-if="getOrderCustomerOwner(viewingOrder).dept" class="owner-dept-sub">
                      （{{ getOrderCustomerOwner(viewingOrder).dept }}）
                    </span>
                  </template>
                  <span v-else class="crm-badge crm-badge-neutral">无归属（公海）</span>
                </dd>
              </div>
              <div class="full-dl">
                <dt>订单提交人（联系人）</dt>
                <dd class="contact-jump-row">
                  <button
                    type="button"
                    class="entity-jump-link"
                    :class="{ locked: !getContactViewPermission(viewingOrder).allowed }"
                    :title="getContactViewPermission(viewingOrder).allowed ? '点击查看联系人详情' : getContactViewPermission(viewingOrder).reason"
                    @click="openOrderContactDetail(viewingOrder)"
                  >
                    <User :size="14" />
                    <span>{{ viewingOrder.buyerContactName }}</span>
                    <ChevronRight v-if="getContactViewPermission(viewingOrder).allowed" :size="14" />
                    <Lock v-else :size="12" />
                  </button>
                  <span v-if="getOrderContactRecord(viewingOrder)?.title" class="contact-title-pill">
                    {{ getOrderContactRecord(viewingOrder)?.title }}
                  </span>
                </dd>
              </div>
              <div class="full-dl">
                <dt>提交人联系方式</dt>
                <dd class="tabular-nums">{{ getMaskedBuyerContact(viewingOrder) }}</dd>
              </div>
            </dl>
          </section>

          <!-- 订单备注（用于订单修改记录） -->
          <section class="crm-card info-block-card remark-panel">
            <div class="remark-card-head">
              <h4>
                <FileText :size="16" />
                订单备注
              </h4>
              <span class="remark-sub-tip">订单修改与核对记录</span>
            </div>

            <ul class="order-timeline">
              <li v-for="(lg, idx) in viewingOrder.syncLogs" :key="idx">
                <span class="tl-dot"></span>
                <div class="tl-content">
                  <div class="tl-meta tabular-nums">
                    <span>{{ lg.time }}</span>
                    <strong>{{ lg.actor }}</strong>
                  </div>
                  <p>{{ lg.action }}</p>
                </div>
              </li>
            </ul>

            <div class="remark-edit-box">
              <textarea
                v-model="remarkDraft"
                rows="2"
                class="crm-textarea"
                placeholder="记录订单修改说明、水单核对结果、折扣调整或开票备注..."
              />
              <button
                type="button"
                class="crm-btn crm-btn-primary crm-btn-sm"
                @click="saveOrderRemark(viewingOrder)"
              >
                添加修改备注
              </button>
            </div>
          </section>
        </div>
      </div>
    </div>

    <!-- ==================== 视图 B：平台同步订单列表 ==================== -->
    <template v-else>
      <section class="crm-card section-card">
        <div class="sec-head">
          <h3>会员订单</h3>
          <div class="head-actions">
            <button type="button" class="crm-btn crm-btn-soft" @click="handlePullPlatformOrders">
              <RefreshCw :size="14" />
              同步平台最新订单
            </button>
            <button type="button" class="crm-btn crm-btn-outline" @click="exportOrdersCsv">
              <Download :size="14" />
              导出订单
            </button>
            <button type="button" class="crm-btn crm-btn-primary" @click="openCreateOrderModal">
              <Plus :size="14" />
              创建订单
            </button>
          </div>
        </div>

        <!-- 所有筛选项合并至单行：搜索 + 等级 + 状态 + 支付方式 + 时间维度 + 双月日期范围选择器 + 重置 -->
        <div class="order-single-filter-row">
          <div class="search-box order-search-box">
            <Search :size="14" class="search-icon" />
            <input
              v-model="keyword"
              class="crm-input search-input compact-ctl"
              placeholder="订单号 / 公司名 / 客户归属"
            />
          </div>

          <select v-model="tierFilter" class="crm-select compact-ctl" aria-label="会员等级">
            <option value="all">全部等级</option>
            <option value="Diamond">Diamond</option>
            <option value="Gold">Gold</option>
            <option value="Silver">Silver</option>
            <option value="Bronze">Bronze</option>
          </select>

          <select v-model="statusFilter" class="crm-select compact-ctl" aria-label="支付状态">
            <option value="all">全部状态</option>
            <option value="paid">已支付</option>
            <option value="pending_verify">水单待核销</option>
            <option value="unpaid">待支付</option>
            <option value="refunded">已退款</option>
            <option value="cancelled">已关闭</option>
          </select>

          <select v-model="methodFilter" class="crm-select compact-ctl" aria-label="支付方式">
            <option value="all">全部方式</option>
            <option value="国际电汇 (T/T Wire)">国际电汇</option>
            <option value="Stripe 企业信用卡">Stripe 信用卡</option>
            <option value="PayPal 跨境商户">PayPal</option>
            <option value="人民币对公转账">人民币对公</option>
            <option value="线下展会水单核销">展会水单</option>
          </select>

          <select class="crm-select compact-ctl" v-model="dateField" aria-label="筛选时间类型">
            <option value="createdAt">订单时间</option>
            <option value="paidAt">支付时间</option>
          </select>

          <OrderDateRangePicker
            v-model:start="startDate"
            v-model:end="endDate"
            :label="dateField === 'createdAt' ? '订单日期' : '支付日期'"
          />

          <button type="button" class="crm-btn crm-btn-outline compact-btn" @click="clearFilters">重置</button>
        </div>
        <div v-if="endDate && startDate > endDate" class="date-err-tip" role="alert">结束日期不能早于开始日期</div>

        <!-- 订单数据主表 -->
        <div v-if="filteredOrders.length" class="crm-table-wrap">
          <table class="crm-table">
            <thead>
              <tr>
                <th>订单号</th>
                <th>公司名</th>
                <th>会员等级</th>
                <th>年限</th>
                <th>支付方式 / 金额</th>
                <th>支付状态</th>
                <th>客户归属</th>
                <th>操作</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="ord in filteredOrders" :key="ord.id">
                <td>
                  <button
                    type="button"
                    class="order-no-link tabular-nums"
                    title="点击打开订单详情页"
                    @click="openOrderDetail(ord)"
                  >
                    {{ ord.orderNo }}
                  </button>
                  <div class="sub-text tabular-nums">{{ ord.createdAt }} · {{ ord.orderType }}</div>
                </td>

                <td>
                  <button
                    type="button"
                    class="company-cell-btn"
                    :title="getCustomerViewPermission(ord).allowed ? '点击查看客户 360 详情' : getCustomerViewPermission(ord).reason"
                    @click="openOrderCustomerDetail(ord)"
                  >
                    {{ ord.companyName }}
                  </button>
                  <div class="sub-text tabular-nums">{{ ord.companyCode }} · {{ ord.country }}</div>
                </td>

                <td>
                  <span class="tier-pill" :class="getTierBadgeInfo(ord.membershipTier).cls">
                    {{ getTierBadgeInfo(ord.membershipTier).label }}
                  </span>
                </td>

                <td class="tabular-nums">
                  <strong>{{ ord.durationYears }}</strong>
                  <div class="sub-text">{{ ord.periodStart.slice(0, 10) }} 起</div>
                </td>

                <td>
                  <strong class="amount-cell tabular-nums">
                    {{ formatAmount(ord.currency, ord.paidAmount) }}
                  </strong>
                  <div class="sub-text">{{ ord.paymentMethod }}</div>
                </td>

                <td>
                  <div class="status-stack">
                    <span class="crm-badge" :class="getPaymentStatusMeta(ord.paymentStatus).cls">
                      {{ getPaymentStatusMeta(ord.paymentStatus).label }}
                    </span>
                    <span
                      v-if="ord.paymentStatus === 'paid'"
                      class="sync-mini-tag"
                      :class="ord.crmSyncState === 'synced' ? 'ok' : 'pending'"
                    >
                      {{ ord.crmSyncState === 'synced' ? '已同步档案' : '待同步档案' }}
                    </span>
                  </div>
                </td>

                <td>
                  <template v-if="getOrderCustomerOwner(ord).hasOwner">
                    <strong class="primary-cell">{{ getOrderCustomerOwner(ord).ownerName }}</strong>
                    <div class="sub-text">{{ getOrderCustomerOwner(ord).dept }}</div>
                  </template>
                  <template v-else>
                    <span class="crm-badge crm-badge-neutral">无归属（公海）</span>
                  </template>
                </td>

                <td>
                  <button
                    type="button"
                    class="crm-btn crm-btn-soft crm-btn-sm"
                    @click="openOrderDetail(ord)"
                  >
                    订单详情
                  </button>
                </td>
              </tr>
            </tbody>
          </table>
        </div>

        <CrmEmptyState
          v-else
          title="未找到匹配的平台订单"
          description="请尝试调整筛选条件，或点击右上角【同步平台最新订单】拉取平台数据。"
        />
      </section>
    </template>

    <!-- 弹窗：创建订单（完整对齐订单详情页字段，支持关联选择客户） -->
    <div v-if="showCreateModal" class="modal-backdrop" @click.self="showCreateModal = false">
      <div class="crm-card modal-card create-order-modal" role="dialog" aria-modal="true" aria-label="创建会员订单">
        <button
          type="button"
          class="crm-btn crm-btn-outline crm-btn-sm close-modal"
          aria-label="关闭弹窗"
          @click="showCreateModal = false"
        >
          <X :size="14" />
        </button>
        <div class="modal-head">
          <h3>创建会员订单</h3>
          <p>选择关联的 06 公司客户后将自动带出联系人与账单邮箱，请按订单详情字段完整填写。</p>
        </div>

        <div class="modal-body form-grid-2" style="max-height: 66vh; overflow-y: auto; padding-right: 4px">
          <label class="field-item full-span">
            <span>关联公司客户 *</span>
            <select
              v-model="createForm.companyId"
              class="crm-select"
              @change="onCreateCompanyChange"
            >
              <option v-for="c in selectableCompanies" :key="c.id" :value="c.id">
                {{ c.name }}（{{ c.companyCode }} · {{ c.country }} · 当前 {{ c.currentTier }}）
              </option>
            </select>
          </label>

          <label class="field-item">
            <span>签约联系人</span>
            <input v-model="createForm.buyerContactName" class="crm-input" placeholder="自动关联主联系人，可修改" />
          </label>

          <label class="field-item">
            <span>账单接收邮箱</span>
            <input v-model="createForm.buyerContactEmail" type="email" class="crm-input" placeholder="billing@company.com" />
          </label>

          <label class="field-item">
            <span>客户归属人 *</span>
            <select v-model="createForm.operatorName" class="crm-select">
              <option
                v-for="a in adminState.accounts.filter((x) => x.role !== 'auditor')"
                :key="a.id"
                :value="a.name"
              >
                {{ a.name }}（{{ a.department }}）
              </option>
            </select>
          </label>

          <label class="field-item">
            <span>订单业务类型 *</span>
            <select v-model="createForm.orderType" class="crm-select">
              <option value="新签开通">新签开通</option>
              <option value="到期续费">到期续费</option>
              <option value="升级补差">升级补差</option>
              <option value="定向授牌">定向授牌</option>
            </select>
          </label>

          <label class="field-item">
            <span>开通会员等级 *</span>
            <select
              v-model="createForm.membershipTier"
              class="crm-select"
              @change="recalcSuggestedAmount"
            >
              <option value="Bronze">Bronze 铜牌会员</option>
              <option value="Silver">Silver 银牌会员</option>
              <option value="Gold">Gold 金牌会员</option>
              <option value="Diamond">Diamond 钻石会员</option>
            </select>
          </label>

          <label class="field-item">
            <span>购买年限 *</span>
            <select
              v-model.number="createForm.yearCount"
              class="crm-select tabular-nums"
              @change="recalcSuggestedAmount"
            >
              <option :value="1">1 年</option>
              <option :value="2">2 年</option>
              <option :value="3">3 年</option>
              <option :value="5">5 年</option>
            </select>
          </label>

          <label class="field-item">
            <span>会员生效开始日期 *</span>
            <input v-model="createForm.periodStart" type="date" class="crm-input tabular-nums" @change="syncPeriodEndFromStart" />
          </label>

          <label class="field-item">
            <span>会员生效结束日期 *</span>
            <input v-model="createForm.periodEnd" type="date" class="crm-input tabular-nums" />
          </label>

          <label class="field-item">
            <span>支付方式 *</span>
            <select v-model="createForm.paymentMethod" class="crm-select">
              <option value="国际电汇 (T/T Wire)">国际电汇 (T/T Wire)</option>
              <option value="人民币对公转账">人民币对公转账</option>
              <option value="线下展会水单核销">线下展会水单核销</option>
              <option value="Stripe 企业信用卡">Stripe 企业信用卡</option>
              <option value="PayPal 跨境商户">PayPal 跨境商户</option>
            </select>
          </label>

          <label class="field-item">
            <span>支付状态 *</span>
            <select v-model="createForm.paymentStatus" class="crm-select">
              <option value="pending_verify">水单待核销</option>
              <option value="paid">已支付</option>
              <option value="unpaid">待支付</option>
            </select>
          </label>

          <label class="field-item">
            <span>结算币种</span>
            <select
              v-model="createForm.currency"
              class="crm-select"
              @change="recalcSuggestedAmount"
            >
              <option value="USD">USD 美元 ($)</option>
              <option value="CNY">CNY 人民币 (¥)</option>
            </select>
          </label>

          <label class="field-item">
            <span>标准价</span>
            <input v-model.number="createForm.listAmount" type="number" min="0" class="crm-input tabular-nums" @input="syncPaidFromDiscount" />
          </label>

          <label class="field-item">
            <span>优惠减免金额</span>
            <input v-model.number="createForm.discountAmount" type="number" min="0" class="crm-input tabular-nums" @input="syncPaidFromDiscount" />
          </label>

          <label class="field-item">
            <span>实付订单金额 *</span>
            <input v-model.number="createForm.paidAmount" type="number" min="1" class="crm-input tabular-nums" />
          </label>

          <label class="field-item">
            <span>形式发票号 (PI No.)</span>
            <input v-model="createForm.piNumber" class="crm-input tabular-nums" />
          </label>

          <label class="field-item">
            <span>商业发票状态 (Invoice)</span>
            <select v-model="createForm.invoiceStatus" class="crm-select">
              <option value="待开票">待开票</option>
              <option value="已开具 Commercial Invoice">已开具 Commercial Invoice</option>
              <option value="已作废">已作废</option>
            </select>
          </label>

          <label class="field-item full-span">
            <span>银行水单 / 支付网关流水号</span>
            <input
              v-model="createForm.transactionRef"
              class="crm-input tabular-nums"
              placeholder="如：SWIFT-CHASUS33-... 或 Stripe 流水号"
            />
          </label>

          <label class="field-item full-span">
            <span>包含平台交付权益</span>
            <input v-model="createForm.deliverablesSummary" class="crm-input" placeholder="如：Gold 金牌会员 1 年期 · 完整企业店铺 + 无限供需查看" />
          </label>

          <label class="field-item full-span">
            <span>订单核对备注</span>
            <input
              v-model="createForm.remark"
              class="crm-input"
              placeholder="选填，如展会现场签约优惠说明..."
            />
          </label>
        </div>

        <div class="modal-foot">
          <button type="button" class="crm-btn crm-btn-outline" @click="showCreateModal = false">
            取消
          </button>
          <button type="button" class="crm-btn crm-btn-primary" @click="handleCreateOrderSubmit">
            确认创建并查看详情
          </button>
        </div>
      </div>
    </div>

    <!-- 弹窗：商业发票电子凭证预览 -->
    <div v-if="showInvoiceModal && viewingOrder" class="modal-backdrop" @click.self="showInvoiceModal = false">
      <div class="crm-card modal-card invoice-preview-modal" role="dialog" aria-modal="true" aria-label="电子商业发票预览">
        <button
          type="button"
          class="crm-btn crm-btn-outline crm-btn-sm close-modal"
          aria-label="关闭发票预览"
          @click="showInvoiceModal = false"
        >
          <X :size="14" />
        </button>
        <div class="modal-head">
          <h3>COMMERCIAL INVOICE · 电子商业发票</h3>
          <p>发票编号：{{ getOrderInvoiceCode(viewingOrder) }} · 关联平台订单 {{ viewingOrder.orderNo }}</p>
        </div>
        <div class="modal-body invoice-sheet">
          <div class="inv-head-bar">
            <div>
              <strong>SUNSHINE INTERNATIONAL RECYCLING PLATFORM</strong>
              <div class="sub-text">正阳信息 · SUNSHINE 国际再生资源 B2B 交易平台</div>
            </div>
            <span class="crm-badge crm-badge-success">已开具生效</span>
          </div>
          <dl class="inv-grid">
            <div>
              <dt>付款方（Bill To）</dt>
              <dd><strong>{{ viewingOrder.companyName }}</strong>（{{ viewingOrder.companyCode }}）</dd>
            </div>
            <div>
              <dt>国家 / 地区</dt>
              <dd>{{ viewingOrder.country }}</dd>
            </div>
            <div>
              <dt>订单提交人</dt>
              <dd>{{ viewingOrder.buyerContactName }}</dd>
            </div>
            <div>
              <dt>开票金额</dt>
              <dd class="tabular-nums inv-amt">{{ formatAmount(viewingOrder.currency, viewingOrder.paidAmount) }} ({{ viewingOrder.currency }})</dd>
            </div>
            <div>
              <dt>服务项目</dt>
              <dd>{{ viewingOrder.orderType }} · {{ viewingOrder.membershipTier }} 会员（{{ viewingOrder.durationYears }}）</dd>
            </div>
            <div>
              <dt>服务周期</dt>
              <dd class="tabular-nums">{{ viewingOrder.periodStart }} 至 {{ viewingOrder.periodEnd }}</dd>
            </div>
            <div>
              <dt>支付方式</dt>
              <dd>{{ viewingOrder.paymentMethod }}</dd>
            </div>
            <div>
              <dt>支付流水凭证</dt>
              <dd class="tabular-nums">{{ viewingOrder.transactionRef }}</dd>
            </div>
          </dl>
        </div>
        <div class="modal-foot">
          <button
            type="button"
            class="crm-btn crm-btn-outline"
            @click="copyOrderNo(getOrderInvoiceCode(viewingOrder))"
          >
            <Copy :size="13" />
            复制发票号
          </button>
          <button type="button" class="crm-btn crm-btn-primary" @click="showInvoiceModal = false">
            关闭预览
          </button>
        </div>
      </div>
    </div>

    <!-- 弹窗：联系人详情（受权限与公海脱敏策略保护） -->
    <div v-if="showContactModal && viewingOrder && activeOrderContact" class="modal-backdrop" @click.self="showContactModal = false">
      <div class="crm-card modal-card contact-detail-modal" role="dialog" aria-modal="true" aria-label="联系人详情">
        <button
          type="button"
          class="crm-btn crm-btn-outline crm-btn-sm close-modal"
          aria-label="关闭联系人详情"
          @click="showContactModal = false"
        >
          <X :size="14" />
        </button>

        <div class="contact-modal-hero">
          <div class="contact-avatar">{{ activeOrderContact.name.slice(0, 1).toUpperCase() }}</div>
          <div class="contact-hero-info">
            <div class="contact-name-row">
              <h3>{{ activeOrderContact.name }}</h3>
              <span v-if="activeOrderContact.isPrimary" class="crm-badge crm-badge-brand">主联系人</span>
              <span
                class="crm-badge"
                :class="activeOrderContact.employmentStatus === 'active' ? 'crm-badge-success' : 'crm-badge-neutral'"
              >
                {{ activeOrderContact.employmentStatus === 'active' ? '在职' : '已离职' }}
              </span>
            </div>
            <p class="contact-sub-row">
              {{ activeOrderContact.title }} ·
              <button
                type="button"
                class="inline-text-link"
                @click="showContactModal = false; openOrderCustomerDetail(viewingOrder)"
              >
                {{ activeOrderContact.companyName }}
              </button>
            </p>
          </div>
        </div>

        <div v-if="activeOrderContact.masked" class="contact-mask-banner">
          该客户当前处于未认领公海状态，联系方式已按权限策略脱敏展示。
        </div>

        <div class="modal-body">
          <dl class="inv-grid">
            <div>
              <dt>工作邮箱</dt>
              <dd class="contact-email-cell">
                <span class="tabular-nums">{{ activeOrderContact.email }}</span>
                <span
                  v-if="activeOrderContact.mailStatus"
                  class="crm-badge"
                  :class="getMailStatusMeta(activeOrderContact.mailStatus).cls"
                >
                  {{ getMailStatusMeta(activeOrderContact.mailStatus).label }}
                </span>
              </dd>
            </div>
            <div>
              <dt>联系电话</dt>
              <dd class="tabular-nums">{{ activeOrderContact.phone }}</dd>
            </div>
            <div>
              <dt>WhatsApp</dt>
              <dd class="tabular-nums">{{ activeOrderContact.whatsapp }}</dd>
            </div>
            <div>
              <dt>SUNSHINE 平台账号</dt>
              <dd class="tabular-nums mono-inline">{{ activeOrderContact.platformAccount }}</dd>
            </div>
            <div>
              <dt>所属国家 / 地区</dt>
              <dd>{{ activeOrderContact.country }}</dd>
            </div>
            <div>
              <dt>任职时间</dt>
              <dd class="tabular-nums">
                {{ activeOrderContact.tenureStart }}{{ activeOrderContact.tenureEnd ? ` 至 ${activeOrderContact.tenureEnd}` : ' 至今' }}
              </dd>
            </div>
            <div v-if="activeOrderContact.leadCode">
              <dt>原线索编号</dt>
              <dd class="tabular-nums mono-inline">{{ activeOrderContact.leadCode }}</dd>
            </div>
            <div v-if="activeOrderContact.alsoAtCompanies.length">
              <dt>跨企业任职记录</dt>
              <dd>{{ activeOrderContact.alsoAtCompanies.join('、') }}</dd>
            </div>
          </dl>
        </div>

        <div class="modal-foot">
          <button
            type="button"
            class="crm-btn crm-btn-outline"
            @click="showContactModal = false; openOrderCustomerDetail(viewingOrder)"
          >
            <Building2 :size="14" />
            查看所属公司详情
          </button>
          <button type="button" class="crm-btn crm-btn-primary" @click="showContactModal = false">
            关闭
          </button>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.filter-strip input[type=date] { width: 156px; }
.orders-tab-wrap {
  display: flex;
  flex-direction: column;
  gap: 16px;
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
  font-size: 16px;
  color: var(--crm-ink);
}

.sec-head p {
  margin-top: 4px;
  font-size: 12.5px;
  color: var(--crm-text-muted);
  line-height: 1.55;
}

.head-actions {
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

.order-no-link {
  border: 0;
  background: none;
  padding: 0;
  font-family: var(--crm-font-mono);
  font-size: 12.5px;
  font-weight: 700;
  color: var(--crm-brand-active);
  cursor: pointer;
  text-align: left;
}

.order-no-link:hover {
  text-decoration: underline;
}

.company-cell-btn {
  border: 0;
  background: none;
  padding: 0;
  font-size: 13.5px;
  font-weight: 600;
  color: var(--crm-ink);
  cursor: pointer;
  text-align: left;
}

.company-cell-btn:hover {
  color: var(--crm-brand-active);
  text-decoration: underline;
}

.primary-cell {
  font-size: 13px;
  color: var(--crm-ink);
}

.amount-cell {
  font-size: 13.5px;
  color: var(--crm-ink);
}

.sub-text {
  margin-top: 3px;
  font-size: 11.5px;
  color: var(--crm-text-muted);
}

.tier-pill {
  display: inline-flex;
  align-items: center;
  padding: 2px 8px;
  border-radius: 6px;
  font-size: 12px;
  font-weight: 600;
  white-space: nowrap;
}

.tier-diamond {
  background: #eef3fb;
  color: #1f487e;
  border: 1px solid #c9d8ef;
}

.tier-gold {
  background: #fef6e4;
  color: #9a5d0a;
  border: 1px solid #f0d7a1;
}

.tier-silver {
  background: #f2f5f8;
  color: #415267;
  border: 1px solid #d5dde7;
}

.tier-bronze {
  background: #fcf1ea;
  color: #a64d1f;
  border: 1px solid #edd0bf;
}

.status-stack {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 4px;
}

.sync-mini-tag {
  font-size: 11px;
}

.sync-mini-tag.ok {
  color: var(--crm-teal);
}

.sync-mini-tag.pending {
  color: var(--crm-warning);
}

/* ==================== 独立「订单详情页」样式 ==================== */
.order-detail-page {
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.detail-topbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  flex-wrap: wrap;
}

.detail-top-actions {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}

.ext-btn-link {
  text-decoration: none;
}

.detail-hero-card {
  padding: 20px 24px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 24px;
  flex-wrap: wrap;
  background: linear-gradient(135deg, #fffaf5 0%, #ffffff 68%);
  border: 1px solid var(--crm-brand-border);
}

.dh-left {
  display: flex;
  flex-direction: column;
  gap: 14px;
  flex: 1;
  min-width: 300px;
}

.dh-no-line {
  display: flex;
  align-items: center;
  gap: 10px;
  flex-wrap: wrap;
}

.dh-order-label {
  font-size: 12px;
  color: var(--crm-text-muted);
}

.dh-order-no {
  font-family: var(--crm-font-mono);
  font-size: 17px;
  color: var(--crm-ink);
}

.dh-created-time {
  font-size: 12px;
  color: var(--crm-text-muted);
  padding-left: 8px;
  border-left: 1px solid var(--crm-border-strong);
}

.dh-base-grid {
  display: flex;
  align-items: flex-start;
  gap: 28px;
  flex-wrap: wrap;
}

.dh-base-item {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.dh-item-label {
  font-size: 11.5px;
  color: var(--crm-text-muted);
}

.dh-item-val {
  font-size: 14px;
  font-weight: 600;
  color: var(--crm-ink);
}

.dh-owner-val {
  display: inline-flex;
  align-items: center;
  gap: 6px;
}

.dh-highlight-side {
  display: flex;
  align-items: stretch;
  gap: 20px;
  padding-left: 22px;
  border-left: 1px dashed var(--crm-brand-border);
  flex-wrap: wrap;
}

.dh-status-box {
  display: flex;
  flex-direction: column;
  justify-content: center;
  align-items: flex-end;
  gap: 6px;
}

.dh-hl-label {
  font-size: 11.5px;
  color: var(--crm-text-muted);
}

.dh-status-lg {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  padding: 7px 16px;
  border-radius: 10px;
  font-size: 17px;
  font-weight: 700;
  letter-spacing: 0.02em;
  white-space: nowrap;
}

.dh-status-lg.crm-badge-success {
  background: #e9f7f2;
  color: #0e7a5a;
  border: 1px solid #b5e3d3;
}

.dh-status-lg.crm-badge-warning {
  background: #fef5e7;
  color: #b45309;
  border: 1px solid #f5d093;
}

.dh-status-lg.crm-badge-info {
  background: #eef4ff;
  color: #2563eb;
  border: 1px solid #bfdbfe;
}

.dh-status-lg.crm-badge-danger {
  background: #fef2f2;
  color: #b91c1c;
  border: 1px solid #fecaca;
}

.dh-status-lg.crm-badge-neutral {
  background: #f5f5f4;
  color: #57534e;
  border: 1px solid #d6d3d1;
}

.dh-amount-box {
  text-align: right;
  display: flex;
  flex-direction: column;
  justify-content: center;
  gap: 4px;
}

.dh-amount-lg {
  font-size: 28px;
  line-height: 1.15;
  font-weight: 800;
  color: var(--crm-brand-active);
  letter-spacing: -0.02em;
}

.dh-amount-box small {
  font-size: 11.5px;
  color: var(--crm-teal);
}

.dh-source-tag {
  font-size: 11.5px;
  padding: 2px 8px;
  border-radius: 999px;
  background: #f5f2ec;
  color: var(--crm-text-secondary);
  border: 1px solid #e6e0d6;
}

.entity-jump-link {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  border: 0;
  background: none;
  padding: 0;
  font-size: 14px;
  font-weight: 600;
  color: var(--crm-brand-active);
  cursor: pointer;
  text-align: left;
  transition: color 0.15s ease;
}

.entity-jump-link:hover {
  color: #c2410c;
  text-decoration: underline;
}

.entity-jump-link.locked {
  color: var(--crm-text-muted);
  cursor: not-allowed;
}

.entity-jump-link.locked:hover {
  color: var(--crm-text-muted);
  text-decoration: none;
}

.detail-flow-card {
  padding: 18px 22px;
}

.flow-track {
  display: grid;
  grid-template-columns: repeat(5, minmax(0, 1fr));
  gap: 0;
}

.flow-step {
  display: flex;
  flex-direction: column;
  gap: 8px;
  min-width: 0;
  padding-right: 12px;
}

.flow-node {
  display: flex;
  align-items: center;
  gap: 0;
}

.flow-dot {
  width: 26px;
  height: 26px;
  border-radius: 50%;
  background: #faf9f6;
  border: 1.5px solid #d6d3cd;
  color: #78716c;
  font-size: 12px;
  font-weight: 700;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
}

.flow-line {
  flex: 1;
  height: 2px;
  margin: 0 8px;
  background: #e7e5e0;
  border-radius: 2px;
}

.flow-step.done .flow-dot {
  background: var(--crm-teal);
  border-color: var(--crm-teal);
  color: #ffffff;
}

.flow-step.done .flow-line {
  background: #86d3c3;
}

.flow-step.active .flow-dot {
  background: var(--crm-brand);
  border-color: var(--crm-brand);
  color: #ffffff;
  box-shadow: 0 0 0 4px rgba(234, 88, 12, 0.14);
}

.flow-meta strong {
  display: block;
  font-size: 13px;
  color: var(--crm-ink);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.flow-meta small {
  display: block;
  margin-top: 2px;
  font-size: 11.5px;
  color: var(--crm-text-muted);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.detail-main-grid {
  display: grid;
  grid-template-columns: minmax(0, 1.28fr) minmax(0, 1fr);
  gap: 14px;
  align-items: start;
}

.detail-col-primary,
.detail-col-secondary {
  display: flex;
  flex-direction: column;
  gap: 14px;
  min-width: 0;
}

.card-head-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding-bottom: 10px;
  border-bottom: 1px solid var(--crm-divider);
}

.card-head-row h4 {
  padding-bottom: 0;
  border-bottom: 0;
}

.detail-dl-3 {
  grid-template-columns: repeat(3, minmax(0, 1fr));
}

.entitlement-box {
  padding: 10px 12px;
  border-radius: 8px;
  background: #faf9f6;
  border: 1px solid #ece7df;
}

.entitlement-label {
  display: block;
  font-size: 11.5px;
  color: var(--crm-text-muted);
  margin-bottom: 4px;
}

.entitlement-box p {
  margin: 0;
  font-size: 13px;
  color: var(--crm-ink);
  line-height: 1.55;
}

.ref-copy-row {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}

.amount-breakdown-bar {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 10px;
  padding: 12px 14px;
  border-radius: 10px;
  background: #faf9f6;
  border: 1px solid #ece7df;
}

.ab-cell {
  display: flex;
  flex-direction: column;
  gap: 3px;
}

.ab-cell span {
  font-size: 11.5px;
  color: var(--crm-text-muted);
}

.ab-cell strong {
  font-size: 14px;
  color: var(--crm-ink);
}

.ab-cell .discount-val {
  color: var(--crm-teal);
}

.ab-cell.ab-final strong {
  font-size: 16px;
  color: var(--crm-brand-active);
}

.contact-jump-row {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}

.contact-title-pill {
  font-size: 11.5px;
  padding: 2px 8px;
  border-radius: 6px;
  background: #f5f2ec;
  color: var(--crm-text-secondary);
}

.remark-panel .order-timeline {
  max-height: 220px;
  overflow-y: auto;
  padding-right: 4px;
}

.contact-detail-modal {
  width: min(580px, 100%);
}

.contact-modal-hero {
  display: flex;
  align-items: center;
  gap: 14px;
  padding-right: 36px;
  padding-bottom: 14px;
  border-bottom: 1px solid var(--crm-divider);
}

.contact-avatar {
  width: 48px;
  height: 48px;
  border-radius: 50%;
  background: #fff3e6;
  border: 1px solid #f7c79c;
  color: var(--crm-brand-active);
  font-size: 18px;
  font-weight: 700;
  display: flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
}

.contact-hero-info {
  min-width: 0;
}

.contact-name-row {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}

.contact-name-row h3 {
  margin: 0;
  font-size: 17px;
  color: var(--crm-ink);
}

.contact-sub-row {
  margin: 4px 0 0;
  font-size: 12.5px;
  color: var(--crm-text-muted);
}

.inline-text-link {
  border: 0;
  background: none;
  padding: 0;
  font-size: 12.5px;
  font-weight: 600;
  color: var(--crm-brand-active);
  cursor: pointer;
}

.inline-text-link:hover {
  text-decoration: underline;
}

.contact-mask-banner {
  margin-top: 12px;
  padding: 8px 12px;
  border-radius: 8px;
  background: #fef7e8;
  border: 1px solid #f3d79b;
  font-size: 12px;
  color: #9a5d0a;
}

.contact-email-cell {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
}

.info-block-card {
  padding: 18px 20px;
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.info-block-card h4 {
  display: flex;
  align-items: center;
  gap: 7px;
  font-size: 14.5px;
  color: var(--crm-ink);
  padding-bottom: 10px;
  border-bottom: 1px solid var(--crm-divider);
}

.detail-dl {
  margin: 0;
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 12px 14px;
}

.detail-dl > div {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.detail-dl > div.full-dl {
  grid-column: 1 / -1;
}

.detail-dl dt {
  font-size: 11.5px;
  color: var(--crm-text-muted);
}

.detail-dl dd {
  margin: 0;
  font-size: 13px;
  color: var(--crm-ink);
  line-height: 1.5;
  word-break: break-word;
}

.copy-chip-btn {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 2px 7px;
  border-radius: 5px;
  border: 1px solid var(--crm-border-strong);
  background: #ffffff;
  font-size: 11.5px;
  color: var(--crm-text-secondary);
  cursor: pointer;
}

.copy-chip-btn:hover {
  border-color: var(--crm-brand);
  color: var(--crm-brand-active);
}

.mono-inline {
  font-family: var(--crm-font-mono);
  font-size: 12.5px;
}

.invoice-view-link {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 6px 12px;
  border-radius: 8px;
  border: 1px solid var(--crm-brand-border);
  background: #fff7ed;
  color: var(--crm-brand-active);
  font-size: 12.5px;
  font-weight: 600;
  cursor: pointer;
  transition: background 0.15s ease, border-color 0.15s ease;
}

.invoice-view-link:hover {
  background: #ffedd5;
  border-color: var(--crm-brand);
}

.invoice-pending-tag {
  font-size: 12.5px;
  color: var(--crm-text-muted);
}

.company-strip-dl {
  margin: 0;
  display: grid;
  grid-template-columns: repeat(5, minmax(0, 1fr));
  gap: 14px;
}

.company-strip-dl > div {
  display: flex;
  flex-direction: column;
  gap: 5px;
  min-width: 0;
}

.company-strip-dl dt {
  font-size: 11.5px;
  color: var(--crm-text-muted);
}

.company-strip-dl dd {
  margin: 0;
  font-size: 13px;
  color: var(--crm-ink);
  line-height: 1.5;
  word-break: break-word;
}

.owner-dept-sub {
  font-size: 12px;
  color: var(--crm-text-muted);
}

.remark-card-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  flex-wrap: wrap;
  padding-bottom: 10px;
  border-bottom: 1px solid var(--crm-divider);
}

.remark-card-head h4 {
  padding-bottom: 0;
  border-bottom: 0;
}

.remark-sub-tip {
  font-size: 12px;
  color: var(--crm-text-muted);
}

.invoice-preview-modal {
  width: min(620px, 100%);
}

.invoice-sheet {
  padding: 16px 18px;
  border-radius: 10px;
  border: 1px solid #e7e5e4;
  background: #faf9f6;
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.inv-head-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding-bottom: 12px;
  border-bottom: 1px solid #e7e5e4;
}

.inv-grid {
  margin: 0;
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 12px 16px;
}

.inv-grid > div {
  display: flex;
  flex-direction: column;
  gap: 3px;
}

.inv-grid dt {
  font-size: 11.5px;
  color: var(--crm-text-muted);
}

.inv-grid dd {
  margin: 0;
  font-size: 13px;
  color: var(--crm-ink);
}

.inv-amt {
  font-size: 15px !important;
  font-weight: 700;
  color: var(--crm-brand-active) !important;
}

.order-timeline {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.order-timeline li {
  display: flex;
  align-items: flex-start;
  gap: 10px;
}

.tl-dot {
  margin-top: 6px;
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: var(--crm-brand);
  flex-shrink: 0;
}

.tl-content {
  flex: 1;
  min-width: 0;
}

.tl-meta {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 11.5px;
  color: var(--crm-text-muted);
}

.tl-meta strong {
  color: var(--crm-ink);
}

.tl-content p {
  margin: 2px 0 0;
  font-size: 12.5px;
  color: var(--crm-text-secondary);
  line-height: 1.5;
}

.remark-edit-box {
  margin-top: auto;
  padding-top: 10px;
  border-top: 1px dashed var(--crm-border);
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  gap: 8px;
}

.remark-edit-box .crm-textarea {
  width: 100%;
}

/* Modal */
.modal-backdrop {
  position: fixed;
  inset: 0;
  z-index: 210;
  background: var(--crm-overlay);
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 20px;
}

.modal-card {
  position: relative;
  width: min(640px, 100%);
  max-height: 90vh;
  overflow-y: auto;
  padding: 22px 24px;
  box-shadow: var(--crm-shadow-md);
}

.close-modal {
  position: absolute;
  right: 18px;
  top: 18px;
}

.modal-head {
  padding-right: 36px;
}

.modal-head h3 {
  font-size: 16.5px;
  color: var(--crm-ink);
}

.modal-head p {
  margin-top: 5px;
  font-size: 12.5px;
  color: var(--crm-text-muted);
}

.modal-body {
  margin: 16px 0;
}

.form-grid-2 {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 12px;
}

.field-item {
  display: flex;
  flex-direction: column;
  gap: 5px;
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

@media (max-width: 1180px) {
  .flow-track {
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 12px;
  }

  .flow-line {
    display: none;
  }

  .detail-main-grid {
    grid-template-columns: minmax(0, 1fr);
  }

  .detail-dl-3 {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }

  .dh-highlight-side {
    border-left: 0;
    padding-left: 0;
    width: 100%;
    justify-content: flex-start;
  }

  .dh-status-box,
  .dh-amount-box {
    align-items: flex-start;
    text-align: left;
  }
}

.order-single-filter-row {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: nowrap;
  overflow-x: auto;
  padding-bottom: 4px;
  margin-bottom: 12px;
}

.order-search-box {
  flex: 1 1 180px;
  min-width: 150px;
}

.compact-ctl {
  height: 34px;
  font-size: 12.5px;
  padding-inline: 8px;
  border-color: #D6D3CD;
  color: #292524;
  background: #FFFFFF;
  flex-shrink: 0;
}

.order-search-box .search-input {
  width: 100%;
  padding-left: 30px;
}

.compact-date {
  width: 128px;
}

.date-sep {
  color: #78716C;
  font-size: 12px;
  flex-shrink: 0;
}

.compact-btn {
  height: 34px;
  padding: 0 11px;
  font-size: 12.5px;
  flex-shrink: 0;
  white-space: nowrap;
}

.date-err-tip {
  margin-bottom: 10px;
  font-size: 12px;
  color: var(--crm-danger);
}

@media (max-width: 720px) {
  .detail-stepper,
  .form-grid-2,
  .detail-dl {
    grid-template-columns: minmax(0, 1fr);
  }
}
</style>
