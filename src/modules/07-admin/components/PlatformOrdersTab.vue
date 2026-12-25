<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue'
import {
  ArrowLeft,
  Building2,
  CheckCircle2,
  Copy,
  CreditCard,
  Download,
  ExternalLink,
  FileText,
  Plus,
  RefreshCw,
  Search,
  ShieldCheck,
  Sparkles,
  X,
} from 'lucide-vue-next'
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


const viewingOrder = computed<PlatformOrderItem | null>(() => {
  if (!selectedOrderId.value) return null
  return adminState.platformOrders.find((o) => o.id === selectedOrderId.value) || null
})

watch(viewingOrder, (ord) => {
  remarkDraft.value = ord?.remark || ''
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
    return (
      ord.orderNo.toLowerCase().includes(q) ||
      ord.companyName.toLowerCase().includes(q) ||
      ord.companyCode.toLowerCase().includes(q) ||
      ord.operatorName.toLowerCase().includes(q) ||
      ord.piNumber.toLowerCase().includes(q) ||
      ord.transactionRef.toLowerCase().includes(q)
    )
  })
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

function getMaskedBuyerEmail(ord: PlatformOrderItem): string {
  const comp = store.state.companies.find((c) => c.id === ord.companyId)
  if (!comp) return ord.buyerContactEmail
  const mask = shouldMaskCompanyForUser(comp, store.currentUser.value)
  return maskSensitiveText(ord.buyerContactEmail, mask)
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
  const now = formatNowTimestamp()
  ord.remark = remarkDraft.value.trim()
  ord.syncLogs.push({
    time: now,
    actor: store.currentUser.value.name,
    action: `更新订单财务/运营备注：${ord.remark || '（清空备注）'}`,
  })
  appendAuditLog({ actionCategory: '平台审核与同步', actionType: '编辑资料', targetEntity: '平台订单',
    targetLabel: ord.orderNo, companyId: ord.companyId, summary: '更新订单核对备注' })
  notifyToast('订单备注已保存并记入流转轨迹！')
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
    '操作人',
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
      o.operatorName,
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

          <button
            type="button"
            class="crm-btn crm-btn-soft crm-btn-sm"
            @click="store.openCompanyDrawer(viewingOrder.companyId)"
          >
            <Building2 :size="14" />
            查看 360 客户档案
          </button>

          <a
            :href="viewingOrder.platformOrderUrl"
            target="_blank"
            rel="noopener noreferrer"
            class="crm-btn crm-btn-outline crm-btn-sm ext-btn-link"
          >
            现有平台订单后台
            <ExternalLink :size="13" />
          </a>
        </div>
      </div>

      <!-- 订单主摘要头卡 -->
      <section class="crm-card detail-hero-card">
        <div class="dh-left">
          <div class="dh-no-line">
            <span class="dh-order-label">平台订单号</span>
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
            <span class="crm-badge" :class="getPaymentStatusMeta(viewingOrder.paymentStatus).cls">
              {{ getPaymentStatusMeta(viewingOrder.paymentStatus).label }}
            </span>
            <span
              class="crm-badge"
              :class="viewingOrder.crmSyncState === 'synced' ? 'crm-badge-teal' : 'crm-badge-warning'"
            >
              {{ viewingOrder.crmSyncState === 'synced' ? '已同步客户会员周期' : '待同步客户档案' }}
            </span>
          </div>

          <div class="dh-company-line">
            <button
              type="button"
              class="company-link-title"
              @click="store.openCompanyDrawer(viewingOrder.companyId)"
            >
              {{ viewingOrder.companyName }}
            </button>
            <span class="code-pill tabular-nums">{{ viewingOrder.companyCode }}</span>
            <span class="dh-sub-meta">{{ viewingOrder.country }} · 操作人：<strong>{{ viewingOrder.operatorName }}</strong>（{{ viewingOrder.operatorDept }}）</span>
          </div>
        </div>

        <div class="dh-amount-box tabular-nums">
          <span>实付订单金额 ({{ viewingOrder.currency }})</span>
          <strong>{{ formatAmount(viewingOrder.currency, viewingOrder.paidAmount) }}</strong>
          <small v-if="viewingOrder.discountAmount > 0">
            标准价 {{ formatAmount(viewingOrder.currency, viewingOrder.listAmount) }} · 已减免 {{ formatAmount(viewingOrder.currency, viewingOrder.discountAmount) }}
          </small>
        </div>
      </section>

      <!-- 四步履约与平台同步进度条 -->
      <section class="crm-card detail-stepper">
        <div class="step-node done">
          <span class="sn-idx">1</span>
          <div>
            <strong>平台生成订单 / PI</strong>
            <small class="tabular-nums">{{ viewingOrder.createdAt }}</small>
          </div>
        </div>
        <div
          class="step-node"
          :class="{
            done: viewingOrder.paymentStatus === 'paid',
            active: viewingOrder.paymentStatus === 'pending_verify' || viewingOrder.paymentStatus === 'unpaid',
          }"
        >
          <span class="sn-idx">2</span>
          <div>
            <strong>{{ viewingOrder.paymentMethod }}</strong>
            <small class="tabular-nums">
              {{ viewingOrder.paidAt || getPaymentStatusMeta(viewingOrder.paymentStatus).label }}
            </small>
          </div>
        </div>
        <div
          class="step-node"
          :class="{
            done: viewingOrder.crmSyncState === 'synced' && viewingOrder.paymentStatus === 'paid',
            active: viewingOrder.paymentStatus === 'paid' && viewingOrder.crmSyncState !== 'synced',
          }"
        >
          <span class="sn-idx">3</span>
          <div>
            <strong>同步 CRM 会员周期</strong>
            <small>{{ viewingOrder.crmSyncState === 'synced' ? '已写入 06 客户主档' : '待同步写入' }}</small>
          </div>
        </div>
        <div
          class="step-node"
          :class="{ done: viewingOrder.invoiceStatus === '已开具 Commercial Invoice' }"
        >
          <span class="sn-idx">4</span>
          <div>
            <strong>商业发票 (Invoice)</strong>
            <small>{{ viewingOrder.invoiceStatus }}</small>
          </div>
        </div>
      </section>

      <!-- 双栏结构化详情信息网格 -->
      <div class="detail-cards-grid">
        <!-- 卡片 1：会员等级、年限与生效权益 -->
        <section class="crm-card info-block-card">
          <h4>
            <ShieldCheck :size="16" />
            会员等级、购买年限与生效权益
          </h4>
          <dl class="detail-dl">
            <div>
              <dt>订单业务类型</dt>
              <dd>{{ viewingOrder.orderType }}</dd>
            </div>
            <div>
              <dt>开通会员等级</dt>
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
              <dt>会员生效周期</dt>
              <dd class="tabular-nums">{{ viewingOrder.periodStart }} 至 {{ viewingOrder.periodEnd }}</dd>
            </div>
            <div class="full-dl">
              <dt>包含平台交付权益</dt>
              <dd>{{ viewingOrder.deliverablesSummary }}</dd>
            </div>
          </dl>
        </section>

        <!-- 卡片 2：支付方式与财务凭证信息 -->
        <section class="crm-card info-block-card">
          <h4>
            <CreditCard :size="16" />
            支付结算与财务发票凭证
          </h4>
          <dl class="detail-dl">
            <div>
              <dt>支付方式</dt>
              <dd>{{ viewingOrder.paymentMethod }}</dd>
            </div>
            <div>
              <dt>支付状态</dt>
              <dd>
                <span class="crm-badge" :class="getPaymentStatusMeta(viewingOrder.paymentStatus).cls">
                  {{ getPaymentStatusMeta(viewingOrder.paymentStatus).label }}
                </span>
              </dd>
            </div>
            <div>
              <dt>形式发票号 (PI)</dt>
              <dd class="tabular-nums">{{ viewingOrder.piNumber }}</dd>
            </div>
            <div>
              <dt>商业发票状态</dt>
              <dd>{{ viewingOrder.invoiceStatus }}</dd>
            </div>
            <div class="full-dl">
              <dt>银行水单 / 支付网关流水号</dt>
              <dd class="tabular-nums mono-ref">{{ viewingOrder.transactionRef }}</dd>
            </div>
          </dl>
        </section>

        <!-- 卡片 3：企业客户与操作人归属 -->
        <section class="crm-card info-block-card">
          <h4>
            <Building2 :size="16" />
            签约公司客户与 CRM 操作人
          </h4>
          <dl class="detail-dl">
            <div>
              <dt>公司名称</dt>
              <dd>
                <button
                  type="button"
                  class="inline-company-jump"
                  @click="store.openCompanyDrawer(viewingOrder.companyId)"
                >
                  {{ viewingOrder.companyName }}
                  <ExternalLink :size="12" />
                </button>
              </dd>
            </div>
            <div>
              <dt>企业主档编号</dt>
              <dd class="tabular-nums">{{ viewingOrder.companyCode }}</dd>
            </div>
            <div>
              <dt>签约联系人</dt>
              <dd>{{ viewingOrder.buyerContactName }}（{{ viewingOrder.country }}）</dd>
            </div>
            <div>
              <dt>账单接收邮箱</dt>
              <dd>{{ getMaskedBuyerEmail(viewingOrder) }}</dd>
            </div>
            <div>
              <dt>CRM 操作人</dt>
              <dd><strong>{{ viewingOrder.operatorName }}</strong>（{{ viewingOrder.operatorDept }}）</dd>
            </div>
            <div>
              <dt>最近平台同步</dt>
              <dd class="tabular-nums">{{ viewingOrder.lastSyncedAt }}</dd>
            </div>
          </dl>
        </section>

        <!-- 卡片 4：平台订单同步日志与财务核对备注 -->
        <section class="crm-card info-block-card">
          <h4>
            <FileText :size="16" />
            平台同步轨迹与核对备注
          </h4>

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
              placeholder="补充订单水单核对、折扣特批或开票备注..."
            />
            <button
              type="button"
              class="crm-btn crm-btn-outline crm-btn-sm"
              @click="saveOrderRemark(viewingOrder)"
            >
              保存订单备注
            </button>
          </div>
        </section>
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
              placeholder="订单号 / 公司名 / 操作人"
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
                <th>操作人</th>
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
                    title="点击滑出 06 模块 360 客户档案抽屉"
                    @click="store.openCompanyDrawer(ord.companyId)"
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
                  <strong class="primary-cell">{{ ord.operatorName }}</strong>
                  <div class="sub-text">{{ ord.operatorDept }}</div>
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
            <span>CRM 操作人 *</span>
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
  padding: 18px 22px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 18px;
  flex-wrap: wrap;
  background: linear-gradient(135deg, #fffaf5 0%, #ffffff 65%);
  border: 1px solid var(--crm-brand-border);
}

.dh-left {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.dh-no-line {
  display: flex;
  align-items: center;
  gap: 8px;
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

.dh-company-line {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}

.company-link-title {
  border: 0;
  background: none;
  padding: 0;
  font-size: 15px;
  font-weight: 700;
  color: var(--crm-ink);
  cursor: pointer;
}

.company-link-title:hover {
  color: var(--crm-brand-active);
  text-decoration: underline;
}

.code-pill {
  font-family: var(--crm-font-mono);
  font-size: 11px;
  padding: 1px 6px;
  border-radius: 4px;
  background: var(--crm-bg-hover);
  color: var(--crm-text-secondary);
}

.dh-sub-meta {
  font-size: 12.5px;
  color: var(--crm-text-secondary);
}

.dh-amount-box {
  text-align: right;
  display: flex;
  flex-direction: column;
  gap: 3px;
}

.dh-amount-box span {
  font-size: 12px;
  color: var(--crm-text-muted);
}

.dh-amount-box strong {
  font-size: 24px;
  font-weight: 750;
  color: var(--crm-brand-active);
}

.dh-amount-box small {
  font-size: 11.5px;
  color: var(--crm-teal);
}

.detail-stepper {
  padding: 14px 18px;
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 12px;
}

.step-node {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 8px 10px;
  border-radius: 8px;
  background: var(--crm-bg-subtle);
  border: 1px solid var(--crm-border);
}

.step-node.done {
  background: #f5fbf9;
  border-color: var(--crm-teal-border);
}

.step-node.active {
  background: var(--crm-brand-soft);
  border-color: var(--crm-brand-border);
}

.sn-idx {
  width: 24px;
  height: 24px;
  border-radius: 50%;
  background: #ffffff;
  border: 1px solid var(--crm-border-strong);
  font-size: 12px;
  font-weight: 700;
  color: var(--crm-text-secondary);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
}

.step-node.done .sn-idx {
  background: var(--crm-teal);
  border-color: var(--crm-teal);
  color: #ffffff;
}

.step-node.active .sn-idx {
  background: var(--crm-brand);
  border-color: var(--crm-brand);
  color: #ffffff;
}

.step-node strong {
  display: block;
  font-size: 12.5px;
  color: var(--crm-ink);
}

.step-node small {
  display: block;
  margin-top: 2px;
  font-size: 11px;
  color: var(--crm-text-muted);
}

.detail-cards-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 14px;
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

.mono-ref {
  font-family: var(--crm-font-mono);
  font-size: 12px;
  padding: 4px 8px;
  border-radius: 6px;
  background: var(--crm-bg-subtle);
}

.inline-company-jump {
  border: 0;
  background: none;
  padding: 0;
  display: inline-flex;
  align-items: center;
  gap: 4px;
  font-size: 13px;
  font-weight: 600;
  color: var(--crm-brand-active);
  cursor: pointer;
}

.inline-company-jump:hover {
  text-decoration: underline;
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

@media (max-width: 1080px) {
  .detail-stepper {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }

  .detail-cards-grid {
    grid-template-columns: minmax(0, 1fr);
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
