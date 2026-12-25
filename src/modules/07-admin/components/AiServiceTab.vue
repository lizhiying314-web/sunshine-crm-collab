<script setup lang="ts">
import { computed, onUnmounted, reactive, ref } from 'vue'
import {
  Activity,
  Bot,
  CheckCircle2,
  ExternalLink,
  KeyRound,
  Plus,
  Save,
  Shield,
  Sparkles,
  Trash2,
  X,
  Zap,
} from 'lucide-vue-next'
import type { UserRole } from '../../../shared/types'
import { formatNowTimestamp, notifyToast, useCrmStore } from '../../../shared/crmSharedStore'
import type { AiFunctionKey, LlmModelConfig, LlmProviderType } from '../adminTypes'
import { useAdminState } from '../useAdminState'
import { useModalEsc } from '../useModalEsc'

const props = defineProps<{
  mode?: 'models_and_boundary' | 'prompts'
}>()

const store = useCrmStore()
const { adminState, appendAuditLog, isCurrentUserAdmin, requireAdminAction } = useAdminState()

const activeScenarioKey = ref<AiFunctionKey>('backcheck')
const previewCompanyId = ref<string>(store.state.companies[0]?.id || 'comp-meridian')
const testingModelIds = reactive(new Set<string>())
const testTimers = new Map<string, ReturnType<typeof setTimeout>>()

onUnmounted(() => {
  testTimers.forEach((timer) => clearTimeout(timer))
  testTimers.clear()
})

const activeScenario = computed(
  () =>
    adminState.aiTemplates.find((t) => t.key === activeScenarioKey.value) ||
    adminState.aiTemplates[0] || {
      key: 'backcheck' as const,
      title: '企业背调模型',
      subtitle: '',
      enabled: true,
      assignedModelConfigId: '',
      allowedRoles: ['admin', 'manager', 'sales'] as UserRole[],
      requireHumanConfirm: false,
      systemPrompt: '',
      variables: [],
      updatedAt: '',
    }
)

const previewCompany = computed(
  () => store.state.companies.find((c) => c.id === previewCompanyId.value) || store.state.companies[0]
)

// 主力模型停用时，自动路由至已启用的容灾备用 Fallback 模型或任一在线模型
const assignedModelForScenario = computed(() => {
  const primary = adminState.llmModels.find(
    (m) => m.id === activeScenario.value.assignedModelConfigId && m.enabled
  )
  if (primary) return primary
  const fallback = adminState.llmModels.find((m) => m.isFallback && m.enabled)
  if (fallback) return fallback
  return adminState.llmModels.find((m) => m.enabled) || adminState.llmModels[0]
})

const isUsingFallbackRoute = computed(() => {
  const configured = adminState.llmModels.find(
    (m) => m.id === activeScenario.value.assignedModelConfigId
  )
  return Boolean(configured && !configured.enabled && assignedModelForScenario.value?.id !== configured.id)
})

const roleLabels: { role: UserRole; label: string }[] = [
  { role: 'admin', label: '系统管理员' },
  { role: 'manager', label: '业务组长/主管' },
  { role: 'sales', label: '一线业务员' },
  { role: 'auditor', label: '风控审核专员' },
]

function toggleRoleInScenario(role: UserRole) {
  if (!requireAdminAction('修改 AI 场景适用岗位')) return
  const list = activeScenario.value.allowedRoles
  const idx = list.indexOf(role)
  if (idx >= 0) {
    if (list.length === 1) {
      notifyToast('至少保留一个授权可用岗位', 'warning')
      return
    }
    list.splice(idx, 1)
  } else {
    list.push(role)
  }
}

function insertVariableToPrompt(variable: string) {
  if (!requireAdminAction('编辑 AI 提示词模板')) return
  activeScenario.value.systemPrompt = `${activeScenario.value.systemPrompt} ${variable}`
}

function onToggleModelEnabled(model: LlmModelConfig, event: Event) {
  if (!requireAdminAction('启停大模型网关')) {
    ;(event.target as HTMLInputElement).checked = model.enabled
    return
  }
  const checked = (event.target as HTMLInputElement).checked
  if (!checked && adminState.llmModels.filter((m) => m.enabled).length <= 1) {
    ;(event.target as HTMLInputElement).checked = true
    notifyToast('至少需保留 1 个处于启用状态的大语言模型网关！', 'warning')
    return
  }
  model.enabled = checked
  appendAuditLog({ actionCategory: 'AI模型与脱敏配置', targetLabel: model.brandName,
    summary: (checked ? '启用' : '停用') + '模型 ' + model.modelId })
}

// 模拟模型网关连通性测速（支持多卡并发且卸载安全清理）
function testModelConnection(model: LlmModelConfig) {
  if (!requireAdminAction('测试模型连通性') || testingModelIds.has(model.id)) return
  testingModelIds.add(model.id)
  const existing = testTimers.get(model.id)
  if (existing) clearTimeout(existing)

  const timer = setTimeout(() => {
    const simulatedMs =
      model.provider === 'deepseek'
        ? Math.floor(290 + Math.random() * 130)
        : model.provider === 'gemini'
          ? Math.floor(360 + Math.random() * 150)
          : Math.floor(420 + Math.random() * 160)
    model.latencyMs = simulatedMs
    model.lastTestedAt = formatNowTimestamp()
    model.healthStatus = 'healthy'
    testingModelIds.delete(model.id)
    testTimers.delete(model.id)
    notifyToast(`模型网关「${model.brandName} · ${model.modelId}」模拟测试完成，响应耗时 ${simulatedMs} ms！`)
  }, 320)

  testTimers.set(model.id, timer)
}

function setFallbackModel(target: LlmModelConfig) {
  if (!requireAdminAction('设置容灾备用模型')) return
  adminState.llmModels.forEach((m) => {
    m.isFallback = m.id === target.id
  })
  appendAuditLog({ actionCategory: 'AI模型与脱敏配置', targetLabel: target.brandName,
    summary: '切换备用模型为 ' + target.modelId })
  notifyToast(`已将「${target.brandName}」设为全局高可用容灾备用 (Fallback) 模型`, 'info')
}

// 新增自定义大语言模型接入弹窗
const showAddModelModal = ref(false)
const editingModelId = ref<string | null>(null)
const modelForm = reactive({
  provider: 'deepseek' as LlmProviderType,
  brandName: 'DeepSeek (深度求索)',
  modelId: 'deepseek-reasoner',
  accessMode: '企业合规代理网关' as LlmModelConfig['accessMode'],
  endpointUrl: 'https://api.deepseek.com/v1/chat/completions',
  apiKeyInput: '',
  temperature: 0.3,
  maxTokens: 4096,
})

function onProviderPresetChange() {
  if (modelForm.provider === 'deepseek') {
    modelForm.brandName = 'DeepSeek (深度求索)'
    modelForm.modelId = 'deepseek-reasoner'
    modelForm.endpointUrl = 'https://api.deepseek.com/v1/chat/completions'
  } else if (modelForm.provider === 'openai') {
    modelForm.brandName = 'ChatGPT (OpenAI)'
    modelForm.modelId = 'o3-mini'
    modelForm.endpointUrl = 'https://ai-gateway.sunshinescrap.com/openai/v1'
  } else if (modelForm.provider === 'gemini') {
    modelForm.brandName = 'Google Gemini'
    modelForm.modelId = 'gemini-2.5-flash'
    modelForm.endpointUrl = 'https://ai-gateway.sunshinescrap.com/gemini/v1beta'
  } else {
    modelForm.brandName = '通义千问 / Claude (OpenAI 兼容接口)'
    modelForm.modelId = 'qwen-max-latest'
    modelForm.endpointUrl = 'https://dashscope.aliyuncs.com/compatible-mode/v1'
  }
}

function openCreateModelModal() {
  if (!requireAdminAction('新增接入大模型')) return
  editingModelId.value = null
  modelForm.provider = 'custom'
  onProviderPresetChange()
  modelForm.apiKeyInput = ''
  showAddModelModal.value = true
}

function openEditModelModal(m: LlmModelConfig) {
  if (!requireAdminAction('配置大模型密钥与参数')) return
  editingModelId.value = m.id
  modelForm.provider = m.provider
  modelForm.brandName = m.brandName
  modelForm.modelId = m.modelId
  modelForm.accessMode = m.accessMode
  modelForm.endpointUrl = m.endpointUrl
  modelForm.apiKeyInput = ''
  modelForm.temperature = m.temperature
  modelForm.maxTokens = m.maxTokens
  showAddModelModal.value = true
}

function maskApiKey(raw: string): string {
  const trimmed = raw.trim()
  if (!trimmed) return 'sk-gw-88a1************9f3c'
  if (trimmed.length <= 8) return `${trimmed.slice(0, 2)}****`
  return `${trimmed.slice(0, 6)}************${trimmed.slice(-4)}`
}

function normalizeTemperature(val: number): number {
  const n = Number(val)
  if (!Number.isFinite(n)) return 0.3
  return Math.min(1, Math.max(0, Number(n.toFixed(2))))
}

function saveModelConfig() {
  if (!requireAdminAction('保存大模型配置')) return
  if (!modelForm.brandName.trim() || !modelForm.modelId.trim() || !modelForm.endpointUrl.trim()) {
    notifyToast('请填写模型品牌名称、Model ID 与接口地址', 'warning')
    return
  }
  const safeTemp = normalizeTemperature(modelForm.temperature)
  const safeTokens = Math.max(256, Number(modelForm.maxTokens) || 4096)

  if (editingModelId.value) {
    const target = adminState.llmModels.find((x) => x.id === editingModelId.value)
    if (!target) return
    target.provider = modelForm.provider
    target.brandName = modelForm.brandName.trim()
    target.modelId = modelForm.modelId.trim()
    target.accessMode = modelForm.accessMode
    target.endpointUrl = modelForm.endpointUrl.trim()
    if (modelForm.apiKeyInput.trim()) {
      target.apiKeyMasked = maskApiKey(modelForm.apiKeyInput)
    }
    target.temperature = safeTemp
    target.maxTokens = safeTokens

    appendAuditLog({
      actionCategory: 'AI模型与脱敏配置',
      riskLevel: 'sensitive',
      targetLabel: `${target.brandName} (${target.modelId})`,
      summary: `更新大语言模型接入端点与采样参数（接入方式：${target.accessMode}，Temp=${safeTemp}）`,
    })
    notifyToast(`已更新大模型「${target.brandName}」接入参数！`)
  } else {
    const created: LlmModelConfig = {
      id: `llm-${Date.now()}`,
      provider: modelForm.provider,
      brandName: modelForm.brandName.trim(),
      modelId: modelForm.modelId.trim(),
      accessMode: modelForm.accessMode,
      endpointUrl: modelForm.endpointUrl.trim(),
      apiKeyMasked: maskApiKey(modelForm.apiKeyInput),
      temperature: safeTemp,
      maxTokens: safeTokens,
      enabled: true,
      isPrimaryFor: [],
      isFallback: false,
      latencyMs: null,
      lastTestedAt: null,
      healthStatus: 'untested',
    }
    adminState.llmModels.push(created)
    appendAuditLog({
      actionCategory: 'AI模型与脱敏配置',
      riskLevel: 'sensitive',
      targetLabel: `${created.brandName} (${created.modelId})`,
      summary: `新增接入大语言模型网关：${created.brandName} · ${created.endpointUrl}`,
    })
    store.pushBusEvent(
      '07 平台管理',
      '06 公司客户 AI 参谋 / 03 邮件话术助手',
      store.currentUser.value.name,
      `新增接入大语言模型「${created.brandName} (${created.modelId})」`
    )
    notifyToast(`已成功接入新大模型「${created.brandName} (${created.modelId})」！`)
  }
  showAddModelModal.value = false
}

function removeCustomModel(m: LlmModelConfig) {
  if (!requireAdminAction('移除大模型网关')) return
  if (adminState.llmModels.length <= 1) {
    notifyToast('至少需保留一个可用大模型网关', 'warning')
    return
  }
  if (m.enabled && adminState.llmModels.filter((x) => x.enabled).length <= 1) {
    notifyToast('当前模型为唯一启用中的模型，请先启用其他模型后再移除！', 'warning')
    return
  }
  adminState.llmModels = adminState.llmModels.filter((x) => x.id !== m.id)
  const replacement =
    adminState.llmModels.find((x) => x.isFallback && x.enabled) ||
    adminState.llmModels.find((x) => x.enabled) ||
    adminState.llmModels[0]
  if (replacement) {
    adminState.aiTemplates.forEach((tpl) => {
      if (tpl.assignedModelConfigId === m.id) {
        tpl.assignedModelConfigId = replacement.id
      }
    })
    if (m.isFallback) {
      replacement.isFallback = true
    }
  }
  appendAuditLog({
    actionCategory: 'AI模型与脱敏配置',
    riskLevel: 'sensitive',
    targetLabel: `${m.brandName} (${m.modelId})`,
    summary: `移除自定义大模型配置「${m.brandName}」，关联场景已自动平迁至 ${replacement?.brandName || '默认网关'}`,
  })
  notifyToast(`已移除模型配置「${m.brandName}」`, 'info')
}

// 真实客户数据脱敏载荷与试运行预览（完整联动全部 9 项脱敏白名单与拦截开关）
const sanitizedPayloadPreview = computed(() => {
  const c = previewCompany.value
  if (!c) return ''
  const b = adminState.aiBoundary
  const primaryCt = c.contacts.find((x) => x.isPrimary) || c.contacts[0]
  const lines: string[] = []
  if (b.allowCompanyBasic) lines.push(`企业主档: ${c.name} (${c.country} · ${c.companyType})`)
  if (b.allowMaterialsAndSpecs)
    lines.push(`主营品类: ${c.mainMaterials.join(', ')}${c.isriSpecs ? ` [${c.isriSpecs}]` : ''}`)
  if (b.allowCustomsSummary) lines.push(`规模与海关摘要: ${c.aiCredit.companyScale} | ${c.aiCredit.importExportRecords}`)
  if (b.allowPlatformOutcomes) {
    const p = c.membershipPeriods[0]
    lines.push(
      `周期互动成果: 档位=${c.currentTier} · 供求=${p?.outcomes.validSupplyDemandPosts ?? 0}条 · 有效询盘回复=${p?.outcomes.effectiveReplies ?? 0}次`
    )
  }
  if (b.allowBrowsingTopics) {
    const topics = [
      ...c.browsingInterests.priceSubscriptions,
      ...c.browsingInterests.newsTopics,
    ]
    lines.push(`行情与政策阅读偏好: ${topics.length ? topics.join(' / ') : '暂无订阅记录'}`)
  }
  if (b.allowMaskedContactRole) {
    lines.push(
      `对接人角色: ${primaryCt?.title || 'Purchasing Manager'} (私人手机=${b.blockRawPhoneAndWhatsapp ? '[REDACTED_PHONE]' : primaryCt?.phone || '-'} · 邮箱=${b.blockRawPersonalEmail ? '[REDACTED_EMAIL]' : primaryCt?.email || '-'})`
    )
  }
  const latestDeal = c.deals[0]
  lines.push(
    `报价与财务单据保护: ${
      b.blockPiPriceAndBankSlip
        ? '[REDACTED_PI_AND_BANK_SLIP 商业底价与水单已本地剥离]'
        : latestDeal
          ? `商机报价 $${latestDeal.estimatedUsd} (${latestDeal.piNumber || '待出PI'})`
          : '无在跟PI'
    }`
  )
  return lines.join('\n')
})

const renderedAiOutputPreview = computed(() => {
  const c = previewCompany.value
  if (!c) return ''
  if (!activeScenario.value.enabled) return '此功能已停用'
  if (activeScenarioKey.value === 'backcheck') {
    return `【${assignedModelForScenario.value?.brandName} 背调输出】\n• 规模核验：${c.aiCredit.companyScale}\n• 海关提单：${c.aiCredit.importExportRecords}\n• 合规记录：${c.aiCredit.newsAndCompliance}\n• 证据来源：${c.aiCredit.evidenceSources.join(' / ')}`
  }
  if (activeScenarioKey.value === 'credit') {
    return `【${assignedModelForScenario.value?.brandName} 信用预评建议】\n• 建议信用等级：${c.aiCredit.suggestedGrade} 级（当前人工确认：${c.aiCredit.confirmedGrade}）\n• 独立维度拆分（严禁混同）：平台活跃度=[${c.aiCredit.platformActivityLevel}] · 付费意向=[${c.aiCredit.paymentIntentLevel}]\n• 人工复核提示：需业务员或主管在 06 模块核对提单后点击确认生效并留痕。`
  }
  if (activeScenarioKey.value === 'customs_compliance') return c.aiCredit.importExportRecords + ' · ' + c.aiCredit.newsAndCompliance
  if (activeScenarioKey.value === 'email_polish') return c.aiCredit.englishReplyDraft
  if (activeScenarioKey.value === 'dedup_normalize') return c.name.trim().toUpperCase().replace(/\\s+/g, ' ')
  return `【${assignedModelForScenario.value?.brandName} 双语跟进建议】\n• 破冰切入点：${c.aiCredit.suggestedTopics.join('；') || '结合近期再生行情发起问候'}\n• 英文回复草稿：\n"${c.aiCredit.englishReplyDraft}"`
})

function saveAiServiceAll() {
  if (!requireAdminAction('保存 AI 服务配置与脱敏边界')) return
  activeScenario.value.updatedAt = formatNowTimestamp()
  const b = adminState.aiBoundary
  appendAuditLog({
    moduleCode: '07 平台管理',
    actionCategory: 'AI模型与脱敏配置',
    riskLevel: 'sensitive',
    targetLabel: `${activeScenario.value.title} → ${assignedModelForScenario.value?.brandName}`,
    summary: `保存多模型网关路由、脱敏读取字段白名单与【${activeScenario.value.title}】提示词模板`,
    afterSnapshot: `启用模型=${adminState.llmModels.filter((m) => m.enabled).map((m) => m.brandName).join(' / ')} · 电话脱敏=${b.blockRawPhoneAndWhatsapp ? '开启' : '关闭'} · 邮箱脱敏=${b.blockRawPersonalEmail ? '开启' : '关闭'} · PI水单禁传=${b.blockPiPriceAndBankSlip ? '开启' : '关闭'}`,
  })
  store.pushBusEvent(
    '07 平台管理',
    '06 公司客户 (AI背调与信用) / 03 邮件',
    store.currentUser.value.name,
    `更新 AI 服务配置：「${activeScenario.value.title}」绑定 ${assignedModelForScenario.value?.brandName}`
  )
  notifyToast('AI 多模型接入网关、数据脱敏边界与提示词模板已保存并同步全平台！')
}

useModalEsc([
  () => {
    if (showAddModelModal.value) {
      showAddModelModal.value = false
      return true
    }
    return false
  },
])
</script>

<template>
  <div class="ai-tab-wrap">
    <!-- 区块 1：多语言大模型网关接入（DeepSeek / ChatGPT / Gemini / 自定义） -->
    <section v-if="!props.mode || props.mode === 'models_and_boundary'" class="crm-card ai-card">
      <div class="sec-head">
        <div>
          <h3>
            <Bot :size="17" />
            大模型服务配置
          </h3>
          <p>管理 DeepSeek、ChatGPT、Gemini 等外部大模型服务接入；每个场景可独立指定模型，主模型停用时优先启用备用模型。</p>
        </div>
        <div class="head-actions">
          <button class="crm-btn crm-btn-outline" @click="openCreateModelModal">
            <Plus :size="15" />
            新增接入大模型
          </button>
          <button class="crm-btn crm-btn-primary" @click="saveAiServiceAll">
            <Save :size="15" />
            保存全部 AI 配置
          </button>
        </div>
      </div>

      <div class="llm-grid">
        <div
          v-for="m in adminState.llmModels"
          :key="m.id"
          class="llm-item"
          :class="{ disabled: !m.enabled, fallback: m.isFallback }"
        >
          <div class="llm-top">
            <div class="provider-badge" :class="m.provider">
              {{ m.provider.toUpperCase() }}
            </div>
            <div class="llm-title-box">
              <strong>{{ m.brandName }}</strong>
              <code>{{ m.modelId }}</code>
            </div>
            <label class="enable-switch">
              <input
                type="checkbox"
                :checked="m.enabled"
                :disabled="!isCurrentUserAdmin()"
                @change="onToggleModelEnabled(m, $event)"
              />
              <span>{{ m.enabled ? '已启用' : '已停用' }}</span>
            </label>
          </div>

          <div class="llm-meta-list tabular-nums">
            <div><span>接入方式：</span><strong>{{ m.accessMode }}</strong></div>
            <div class="endpoint-line"><span>接口端点：</span><code>{{ m.endpointUrl }}</code></div>
            <div>
              <span>密钥掩码：</span>
              <code>{{ m.apiKeyMasked }}</code>
              <span class="param-pill">Temp {{ m.temperature }} · Max {{ m.maxTokens }}</span>
            </div>
          </div>

          <div class="llm-status-bar tabular-nums">
            <span v-if="m.latencyMs" class="crm-badge crm-badge-success">
              <CheckCircle2 :size="12" />
              模拟 {{ m.latencyMs }} ms
            </span>
            <span v-else class="crm-badge crm-badge-neutral">待连通性测试</span>

            <span v-if="m.isFallback" class="crm-badge crm-badge-info">容灾备用 Fallback</span>
            <span
              v-for="sc in adminState.aiTemplates.filter((t) => t.assignedModelConfigId === m.id)"
              :key="sc.key"
              class="crm-badge crm-badge-brand"
            >
              {{ sc.title }}
            </span>
          </div>

          <div class="llm-foot">
            <button
              class="crm-btn crm-btn-outline crm-btn-sm"
              :disabled="testingModelIds.has(m.id)"
              @click="testModelConnection(m)"
            >
              <Activity :size="13" />
              {{ testingModelIds.has(m.id) ? '测速中...' : '连通性测速' }}
            </button>
            <button class="crm-btn crm-btn-outline crm-btn-sm" @click="openEditModelModal(m)">
              <KeyRound :size="13" />
              配置密钥/参数
            </button>
            <button
              v-if="!m.isFallback"
              class="crm-btn crm-btn-soft crm-btn-sm"
              @click="setFallbackModel(m)"
            >
              设为备用
            </button>
            <button
              v-if="m.provider === 'custom'"
              class="crm-btn crm-btn-danger crm-btn-sm"
              title="移除自定义模型网关"
              aria-label="移除自定义模型网关"
              @click="removeCustomModel(m)"
            >
              <Trash2 :size="13" />
            </button>
          </div>
        </div>
      </div>
    </section>

    <!-- 区块 2：允许读取的脱敏字段范围与隐私拦截红线 -->
    <section v-if="!props.mode || props.mode === 'models_and_boundary'" class="crm-card ai-card">
      <div class="sec-head" style="margin-bottom: 12px">
        <div>
          <h3>
            <Shield :size="17" />
            外部大模型数据脱敏读取范围（字段级安全网关）
          </h3>
          <p>在向 DeepSeek / ChatGPT / Gemini 发起请求前，CRM 网关自动剥离未授权敏感字段，防止客户私密通讯录与底价外泄。</p>
        </div>
      </div>

      <div class="boundary-cols">
        <div class="boundary-box allow">
          <h4>✅ 允许 AI 模型读取的脱敏业务字段</h4>
          <div class="check-grid">
            <label><input v-model="adminState.aiBoundary.allowCompanyBasic" type="checkbox" :disabled="!isCurrentUserAdmin()" /> 企业名称、国家城市与经营类型</label>
            <label><input v-model="adminState.aiBoundary.allowMaterialsAndSpecs" type="checkbox" :disabled="!isCurrentUserAdmin()" /> 主营废料品类与 ISRI 标准牌号</label>
            <label><input v-model="adminState.aiBoundary.allowCustomsSummary" type="checkbox" :disabled="!isCurrentUserAdmin()" /> 企业规模与海关进出口提单统计摘要</label>
            <label><input v-model="adminState.aiBoundary.allowPlatformOutcomes" type="checkbox" :disabled="!isCurrentUserAdmin()" /> 会员周期使用成果（供求数/询盘回复数）</label>
            <label><input v-model="adminState.aiBoundary.allowBrowsingTopics" type="checkbox" :disabled="!isCurrentUserAdmin()" /> 平台每日价格订阅与政策新闻阅读标签</label>
            <label><input v-model="adminState.aiBoundary.allowMaskedContactRole" type="checkbox" :disabled="!isCurrentUserAdmin()" /> 联系人职务头衔（不含私人直拨号码）</label>
          </div>
        </div>

        <div class="boundary-box block">
          <h4>🛡️ 强制脱敏与禁传隐私红线（网关级剥离）</h4>
          <div class="check-grid single-col">
            <label>
              <input v-model="adminState.aiBoundary.blockRawPhoneAndWhatsapp" type="checkbox" :disabled="!isCurrentUserAdmin()" />
              <span><strong>拦截未脱敏手机与 WhatsApp 号码</strong>（发送前自动替换为 `[REDACTED_PHONE]`）</span>
            </label>
            <label>
              <input v-model="adminState.aiBoundary.blockRawPersonalEmail" type="checkbox" :disabled="!isCurrentUserAdmin()" />
              <span><strong>拦截未脱敏联系人直邮地址</strong>（仅保留企业公开主域名用于官网背调核验）</span>
            </label>
            <label>
              <input v-model="adminState.aiBoundary.blockPiPriceAndBankSlip" type="checkbox" :disabled="!isCurrentUserAdmin()" />
              <span><strong>禁传形式发票 (PI) 特批折扣底价与银行水单附件</strong>（商业机密本地隔离）</span>
            </label>
          </div>
        </div>
      </div>
    </section>

    <!-- 区块 3：企业背调、S/A/B/C 信用预评、双语跟进建议 提示词模板与试运行 -->
    <section v-if="!props.mode || props.mode === 'prompts'" class="crm-card ai-card">
      <div class="sec-head" style="margin-bottom: 12px">
        <div>
          <h3>
            <Sparkles :size="17" />
            AI服务场景设置
          </h3>
          <p>按具体业务场景分别配置启停开关、调用的大模型服务、适用岗位与系统提示词模板。</p>
        </div>
        <button class="crm-btn crm-btn-primary" @click="saveAiServiceAll">
          <Save :size="15" />
          保存场景设置
        </button>
      </div>
      <div class="prompt-card-top">
        <div class="scenario-tabs">
        <button
          v-for="tpl in adminState.aiTemplates"
          :key="tpl.key"
          type="button"
          class="sc-tab-btn"
          :class="{ active: activeScenarioKey === tpl.key }"
          @click="activeScenarioKey = tpl.key"
        >
          <Sparkles :size="14" />
          <span>{{ tpl.title }} · {{ adminState.llmModels.find(m => m.id === tpl.assignedModelConfigId)?.brandName }}</span>
          <span class="crm-badge" :class="tpl.enabled ? 'crm-badge-teal' : 'crm-badge-neutral'">
            {{ tpl.enabled ? '开启' : '停用' }}
          </span>
        </button>
        </div>
      </div>

      <div class="prompt-workbench">
        <!-- 左：场景开关、指定大模型、适用岗位、Prompt 编辑 -->
        <div class="pw-left">
          <div class="pw-row">
            <label class="inline-switch">
              <input :disabled="!isCurrentUserAdmin()" v-model="activeScenario.enabled" type="checkbox" />
              <strong>启用「{{ activeScenario.title }}」能力</strong>
            </label>

            <label v-if="activeScenario.key === 'credit'" class="inline-switch teal-lock">
              <input v-model="activeScenario.requireHumanConfirm" type="checkbox" disabled />
              <span>强制人工复核确认留痕（会议圈注铁律）</span>
            </label>
          </div>

          <p class="sc-sub">{{ activeScenario.moduleLabel }} · {{ activeScenario.subtitle }}</p>
          <p v-if="isUsingFallbackRoute" class="sc-sub">指定模型已停用，当前使用 {{ assignedModelForScenario?.brandName }}</p>

          <div class="form-grid-2" style="margin-top: 12px">
            <label class="field-item">
              <span>指定调用的大语言模型网关</span>
              <select :disabled="!isCurrentUserAdmin()" v-model="activeScenario.assignedModelConfigId" class="crm-select">
                <option
                  v-for="m in adminState.llmModels"
                  :key="m.id"
                  :value="m.id"
                >
                  {{ m.brandName }} — {{ m.modelId }}{{ !m.enabled ? ' (已停用)' : '' }}
                </option>
              </select>
            </label>

            <div class="field-item">
              <span>允许调用本 AI 功能的适用岗位</span>
              <div class="role-checks">
                <label v-for="r in roleLabels" :key="r.role" class="role-chip">
                  <input
                    type="checkbox"
                    :checked="activeScenario.allowedRoles.includes(r.role)"
                    @change="toggleRoleInScenario(r.role)"
                  />
                  <span>{{ r.label }}</span>
                </label>
              </div>
            </div>
          </div>

          <div class="var-bar">
            <span>点击插入动态脱敏变量：</span>
            <button
              v-for="v in activeScenario.variables"
              :key="v"
              type="button"
              class="var-chip"
              @click="insertVariableToPrompt(v)"
            >
              {{ v }}
            </button>
          </div>

          <label class="field-item">
            <span>系统提示词模板 (System Prompt)</span>
            <textarea
              :disabled="!isCurrentUserAdmin()" v-model="activeScenario.systemPrompt"
              rows="5"
              class="crm-textarea mono-area"
            />
          </label>
        </div>

        <!-- 右：真实客户脱敏输入与模型试运行输出预览 -->
        <div class="pw-right">
          <div class="preview-head">
            <span>
              <Zap :size="14" />
              真实客户沙盒试运行预览
            </span>
            <div class="preview-target">
              <select v-model="previewCompanyId" class="crm-select" style="height: 32px">
                <option
                  v-for="c in store.state.companies.filter((x) => !x.isBlacklisted)"
                  :key="c.id"
                  :value="c.id"
                >
                  {{ c.name }} ({{ c.country }})
                </option>
              </select>
              <button
                v-if="previewCompany"
                class="crm-btn crm-btn-outline crm-btn-sm"
                title="滑出 360 客户档案对照"
                @click="store.openCompanyDrawer(previewCompany.id)"
              >
                <ExternalLink :size="13" />
                360档案
              </button>
            </div>
          </div>

          <div class="payload-box">
            <div class="box-label">
              1. 经脱敏边界过滤后模拟发送给 {{ assignedModelForScenario?.brandName }} 的上下文
              <span v-if="isUsingFallbackRoute" class="crm-badge crm-badge-warning">主力停用 · 已自动路由至备用模型</span>：
            </div>
            <pre>{{ sanitizedPayloadPreview }}</pre>
          </div>

          <div class="output-box">
            <div class="box-label">2. 模型响应结构化预览：</div>
            <pre>{{ renderedAiOutputPreview }}</pre>
          </div>
        </div>
      </div>
    </section>

    <!-- 新增 / 编辑大模型接入弹窗 -->
    <div v-if="showAddModelModal" class="modal-backdrop" @click.self="showAddModelModal = false">
      <div class="crm-card modal-card" role="dialog" aria-modal="true" aria-label="大语言模型接入配置">
        <button class="crm-btn crm-btn-outline crm-btn-sm close-modal" aria-label="关闭弹窗" @click="showAddModelModal = false">
          <X :size="14" />
        </button>
        <div class="modal-head">
          <h3>{{ editingModelId ? '配置大模型密钥与接口参数' : '新增接入大语言模型 (LLM)' }}</h3>
          <p>支持接入 DeepSeek、ChatGPT (OpenAI)、Google Gemini 以及任意兼容 OpenAI 协议的模型端点。</p>
        </div>
        <div class="modal-body form-grid-2">
          <label class="field-item">
            <span>模型厂商协议类型</span>
            <select v-model="modelForm.provider" class="crm-select" @change="onProviderPresetChange">
              <option value="deepseek">DeepSeek (深度求索)</option>
              <option value="openai">ChatGPT (OpenAI)</option>
              <option value="gemini">Google Gemini</option>
              <option value="custom">自定义兼容模型 (Qwen / Claude / 私有化)</option>
            </select>
          </label>
          <label class="field-item">
            <span>显示品牌名称 *</span>
            <input v-model="modelForm.brandName" class="crm-input" />
          </label>
          <label class="field-item">
            <span>模型标识 (Model ID) *</span>
            <input v-model="modelForm.modelId" class="crm-input" placeholder="如 deepseek-chat / gpt-4o / gemini-2.5-pro" />
          </label>
          <label class="field-item">
            <span>网络接入方式</span>
            <select v-model="modelForm.accessMode" class="crm-select">
              <option value="官方 API 直连">官方 API 直连</option>
              <option value="企业合规代理网关">企业合规代理网关</option>
              <option value="私有云专有端点">私有云专有端点</option>
            </select>
          </label>
          <label class="field-item full-span">
            <span>API Endpoint 接口地址 *</span>
            <input v-model="modelForm.endpointUrl" class="crm-input" />
          </label>
          <label class="field-item full-span">
            <span>API Key 密钥（保存后自动加密掩码显示）</span>
            <input
              v-model="modelForm.apiKeyInput"
              type="password"
              class="crm-input"
              placeholder="留空则保持当前已配置的密钥不变"
            />
          </label>
          <label class="field-item">
            <span>采样温度 (Temperature: 0 ~ 1)</span>
            <input v-model.number="modelForm.temperature" type="number" step="0.1" min="0" max="1" class="crm-input" />
          </label>
          <label class="field-item">
            <span>最大输出 Token 数</span>
            <input v-model.number="modelForm.maxTokens" type="number" step="512" class="crm-input" />
          </label>
        </div>
        <div class="modal-foot">
          <button class="crm-btn crm-btn-outline" @click="showAddModelModal = false">取消</button>
          <button class="crm-btn crm-btn-primary" @click="saveModelConfig">确认保存模型</button>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.ai-tab-wrap {
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.ai-card {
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

.head-actions {
  display: flex;
  gap: 8px;
  flex-wrap: wrap;
}

.llm-grid {
  display: grid;
  grid-template-columns:minmax(0,1fr);
  gap: 14px;
}

.llm-item {
  padding: 16px;
  border-radius: 12px;
  border: 1px solid var(--crm-border-strong);
  background: #fff;
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.llm-item.disabled {
  opacity: 0.62;
  background: var(--crm-bg-subtle);
}

.llm-top {
  display: flex;
  align-items: center;
  gap: 10px;
}

.provider-badge {
  padding: 4px 8px;
  border-radius: 6px;
  font-size: 11px;
  font-weight: 700;
  font-family: var(--crm-font-mono);
  background: var(--crm-bg-hover);
  color: var(--crm-ink);
}

.provider-badge.deepseek {
  background: #eef4ff;
  color: #2656c9;
}
.provider-badge.openai {
  background: #edf7f4;
  color: #0f766e;
}
.provider-badge.gemini {
  background: #fff5ec;
  color: #b94a0c;
}

.llm-title-box {
  flex: 1;
  min-width: 0;
}

.llm-title-box strong {
  display: block;
  font-size: 14px;
  color: var(--crm-ink);
}

.llm-title-box code {
  font-family: var(--crm-font-mono);
  font-size: 11.5px;
  color: var(--crm-text-muted);
}

.enable-switch {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  font-size: 12px;
  font-weight: 500;
  cursor: pointer;
}

.llm-meta-list {
  display: flex;
  flex-direction: column;
  gap: 5px;
  font-size: 12px;
  color: var(--crm-text-secondary);
  padding: 10px 12px;
  border-radius: 8px;
  background: var(--crm-bg-subtle);
}

.llm-meta-list span {
  color: var(--crm-text-muted);
}

.endpoint-line {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.llm-meta-list code {
  font-family: var(--crm-font-mono);
  font-size: 11.5px;
  color: var(--crm-ink);
}

.param-pill {
  margin-left: 6px;
  font-size: 11px;
  padding: 1px 6px;
  border-radius: 4px;
  background: #fff;
  border: 1px solid var(--crm-border);
}

.llm-status-bar {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.llm-foot {
  margin-top: auto;
  display: flex;
  gap: 6px;
  flex-wrap: wrap;
}

.boundary-cols {
  display: grid;
  grid-template-columns: 1.25fr 1fr;
  gap: 14px;
}

.boundary-box {
  padding: 14px 16px;
  border-radius: 10px;
  border: 1px solid var(--crm-border);
}

.boundary-box.allow {
  background: var(--crm-teal-soft);
  border-color: var(--crm-teal-border);
}

.boundary-box.block {
  background: var(--crm-danger-soft);
  border-color: #f5c6c4;
}

.boundary-box h4 {
  font-size: 13.5px;
  color: var(--crm-ink);
  margin-bottom: 10px;
}

.check-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 8px 12px;
  font-size: 12.5px;
}

.check-grid.single-col {
  grid-template-columns: minmax(0, 1fr);
}

.check-grid label {
  display: flex;
  align-items: flex-start;
  gap: 7px;
  cursor: pointer;
}

.prompt-card-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  flex-wrap: wrap;
  padding-bottom: 14px;
  border-bottom: 1px solid var(--crm-divider);
}

.scenario-tabs {
  display: flex;
  gap: 8px;
  flex-wrap: wrap;
}

.sc-tab-btn {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  padding: 9px 14px;
  border-radius: 9px;
  border: 1px solid var(--crm-border-strong);
  background: #fff;
  font-size: 13px;
  font-weight: 500;
}

.sc-tab-btn.active {
  border-color: var(--crm-brand);
  background: var(--crm-brand-soft);
  color: var(--crm-brand-active);
}

.prompt-workbench {
  margin-top: 16px;
  display: grid;
  grid-template-columns: 1.2fr 1fr;
  gap: 18px;
}

.pw-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  flex-wrap: wrap;
}

.inline-switch {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  font-size: 13.5px;
  cursor: pointer;
}

.teal-lock {
  font-size: 12px;
  color: var(--crm-teal);
  font-weight: 600;
}

.sc-sub {
  margin-top: 4px;
  font-size: 12.5px;
  color: var(--crm-text-muted);
}

.role-checks {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.role-chip {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 6px 9px;
  border-radius: 7px;
  border: 1px solid var(--crm-border);
  background: var(--crm-bg-subtle);
  font-size: 12px;
  cursor: pointer;
}

.var-bar {
  margin: 12px 0 10px;
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px;
  font-size: 12px;
  color: var(--crm-text-muted);
}

.var-chip {
  font-family: var(--crm-font-mono);
  font-size: 11.5px;
  padding: 3px 8px;
  border-radius: 5px;
  border: 1px solid var(--crm-brand-border);
  background: var(--crm-brand-soft);
  color: var(--crm-brand-active);
}

.mono-area {
  font-family: var(--crm-font-sans);
  font-size: 13px;
}

.pw-right {
  padding: 14px 16px;
  border-radius: 11px;
  background: var(--crm-bg-subtle);
  border: 1px solid var(--crm-border);
  display: flex;
  flex-direction: column;
  gap: 10px;
  min-width: 0;
}

.preview-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  flex-wrap: wrap;
  font-size: 13px;
  font-weight: 600;
  color: var(--crm-ink);
}

.preview-target {
  display: flex;
  align-items: center;
  gap: 6px;
}

.payload-box,
.output-box {
  padding: 10px 12px;
  border-radius: 8px;
  background: #fff;
  border: 1px solid var(--crm-border);
}

.box-label {
  font-size: 11.5px;
  font-weight: 600;
  color: var(--crm-text-secondary);
  margin-bottom: 6px;
}

.payload-box pre,
.output-box pre {
  margin: 0;
  white-space: pre-wrap;
  word-break: break-word;
  font-family: var(--crm-font-sans);
  font-size: 12px;
  line-height: 1.55;
  color: var(--crm-text);
}

/* Modal */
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

.modal-head h3 {
  font-size: 17px;
}
.modal-head p {
  margin-top: 5px;
  font-size: 12.5px;
  color: var(--crm-text-muted);
}

.modal-body {
  margin: 18px 0;
}

.form-grid-2 {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 12px;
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

@media (max-width: 1220px) {
  .prompt-workbench,
  .boundary-cols {
    grid-template-columns: minmax(0, 1fr);
  }
}

@media (max-width: 780px) {
  .llm-grid,
  .check-grid,
  .form-grid-2 {
    grid-template-columns: minmax(0, 1fr);
  }
}

.llm-grid .llm-item { display:grid; grid-template-columns:minmax(0,1fr) minmax(0,1.45fr); gap:12px 24px; align-items:center }
.llm-item > * { min-width:0; flex-wrap:wrap; overflow-wrap:anywhere }
.llm-grid .llm-foot { justify-content:flex-end; border:0; padding:0; margin:0 }
.llm-grid .llm-status-bar { border:0; margin:0; padding:0 }
.scenario-tabs { flex-wrap:wrap }
.prompt-workbench > * { min-width:0 }
@media(max-width:900px) { .llm-grid .llm-item {grid-template-columns:minmax(0,1fr)} }
</style>
