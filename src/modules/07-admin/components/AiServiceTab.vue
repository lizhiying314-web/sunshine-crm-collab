<script setup lang="ts">
import { computed, onUnmounted, reactive, ref, watch } from 'vue'
import {
  Activity,
  ArrowRight,
  Bot,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  KeyRound,
  Plus,
  RotateCcw,
  Save,
  Search,
  Shield,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  X,
} from 'lucide-vue-next'
import type { UserRole } from '../../../shared/types'
import { formatNowTimestamp, notifyToast, useCrmStore } from '../../../shared/crmSharedStore'
import type {
  AiFunctionKey,
  AiOutputLanguage,
  AiScenarioTemplate,
  LlmModelConfig,
  LlmProviderType,
} from '../adminTypes'
import { useAdminState } from '../useAdminState'
import { useModalEsc } from '../useModalEsc'

const props = defineProps<{
  mode?: 'models_and_boundary' | 'prompts'
}>()

const store = useCrmStore()
const { adminState, appendAuditLog, isCurrentUserAdmin, requireAdminAction } = useAdminState()

function cloneJson<T>(val: T): T {
  return JSON.parse(JSON.stringify(val)) as T
}

// 本地草稿态：页面内切换模型/参数/脱敏开关不会自动静默生效，必须点击「保存」才持久化并写入日志
const draftBoundary = reactive(cloneJson(adminState.aiBoundary))
const draftTemplates = ref<AiScenarioTemplate[]>(cloneJson(adminState.aiTemplates))
let lastSyncedSnapshot = JSON.stringify({
  boundary: adminState.aiBoundary,
  templates: adminState.aiTemplates,
})

function syncDraftsFromStore() {
  Object.assign(draftBoundary, cloneJson(adminState.aiBoundary))
  draftTemplates.value = cloneJson(adminState.aiTemplates)
  lastSyncedSnapshot = JSON.stringify({
    boundary: adminState.aiBoundary,
    templates: adminState.aiTemplates,
  })
}

watch(
  () =>
    JSON.stringify({
      boundary: adminState.aiBoundary,
      templates: adminState.aiTemplates,
    }),
  (nextSnap) => {
    if (nextSnap !== lastSyncedSnapshot) {
      syncDraftsFromStore()
    }
  }
)

const hasUnsavedAiChanges = computed(() => {
  const currentDraftSnap = JSON.stringify({
    boundary: draftBoundary,
    templates: draftTemplates.value,
  })
  const savedSnap = JSON.stringify({
    boundary: adminState.aiBoundary,
    templates: adminState.aiTemplates,
  })
  return currentDraftSnap !== savedSnap
})

function discardAiDraftChanges() {
  syncDraftsFromStore()
  notifyToast('已放弃未保存的 AI 配置修改，恢复为当前生效配置', 'info')
}

const selectedScenarioKey = ref<AiFunctionKey>(draftTemplates.value[0]?.key || 'backcheck')
const scenarioModuleFilter = ref<string>('all')
const scenarioKeyword = ref('')
const batchTargetModelId = ref('')
const showAdvancedParams = ref(false)
const showAddScenarioModal = ref(false)
const testingScenarioKeys = reactive(new Set<string>())
const scenarioTestResults = reactive<Record<string, { modelName: string; latencyMs: number; at: string }>>({})
const testingModelIds = reactive(new Set<string>())
const testTimers = new Map<string, ReturnType<typeof setTimeout>>()

const newScenarioForm = reactive({
  moduleLabel: '06 公司客户',
  title: '',
  subtitle: '',
  assignedModelConfigId: '',
  fallbackModelConfigId: '',
  temperature: 0.3,
  maxTokens: 2048,
  outputLanguage: 'zh' as AiOutputLanguage,
  dailyQuotaPerUser: 50,
  requireHumanConfirm: false,
  systemPrompt: '',
})

onUnmounted(() => {
  testTimers.forEach((timer) => clearTimeout(timer))
  testTimers.clear()
})

const scenarioModuleOptions = computed(() => {
  const mods = Array.from(new Set(draftTemplates.value.map((t) => t.moduleLabel || '全平台')))
  return ['all', ...mods]
})

const filteredScenarios = computed(() => {
  const q = scenarioKeyword.value.trim().toLowerCase()
  return draftTemplates.value.filter((t) => {
    if (scenarioModuleFilter.value !== 'all' && (t.moduleLabel || '全平台') !== scenarioModuleFilter.value) {
      return false
    }
    if (!q) return true
    return (
      t.title.toLowerCase().includes(q) ||
      (t.subtitle || '').toLowerCase().includes(q) ||
      (t.moduleLabel || '').toLowerCase().includes(q)
    )
  })
})

watch(
  filteredScenarios,
  (list) => {
    if (list.length && !list.some((t) => t.key === selectedScenarioKey.value)) {
      selectedScenarioKey.value = list[0].key
    }
  },
  { immediate: true }
)

const activeScenario = computed<AiScenarioTemplate | null>(() => {
  return (
    draftTemplates.value.find((t) => t.key === selectedScenarioKey.value) ||
    filteredScenarios.value[0] ||
    null
  )
})

const enabledScenarioCount = computed(
  () => draftTemplates.value.filter((t) => t.enabled).length
)

const dirtyScenarioKeys = computed(() => {
  const dirty = new Set<string>()
  for (const draft of draftTemplates.value) {
    const saved = adminState.aiTemplates.find((s) => s.key === draft.key)
    if (!saved || JSON.stringify(draft) !== JSON.stringify(saved)) {
      dirty.add(draft.key)
    }
  }
  return dirty
})

const activePrivacySummary = computed(() => {
  const b = draftBoundary
  const blocked: string[] = []
  if (b.blockRawPhoneAndWhatsapp) blocked.push('手机/WhatsApp')
  if (b.blockRawPersonalEmail) blocked.push('原始直邮')
  if (b.blockPiPriceAndBankSlip) blocked.push('PI底价/水单')
  return blocked.length ? `已自动屏蔽：${blocked.join(' · ')}` : '提示：当前未开启强制脱敏红线'
})

const outputLangLabels: Record<AiOutputLanguage, string> = {
  zh: '简体中文',
  en: '商务英文',
  bilingual: '中英双语',
  auto: '跟随客户国家',
}

function getShortModelName(modelIdOrConfigId?: string): string {
  if (!modelIdOrConfigId) return '未指定'
  if (modelIdOrConfigId === 'none') return '不降级'
  const m = adminState.llmModels.find((x) => x.id === modelIdOrConfigId)
  if (!m) return '已移除'
  return m.brandName.split(' ')[0]
}

function applyBatchPrimaryModel() {
  if (!requireAdminAction('批量切换 AI 场景主模型')) return
  if (!batchTargetModelId.value) {
    notifyToast('请先选择要批量切换的目标大模型', 'warning')
    return
  }
  const targetModel = adminState.llmModels.find((m) => m.id === batchTargetModelId.value)
  if (!targetModel) return
  let affected = 0
  for (const tpl of filteredScenarios.value) {
    if (tpl.enabled && tpl.assignedModelConfigId !== targetModel.id) {
      tpl.assignedModelConfigId = targetModel.id
      if (tpl.fallbackModelConfigId === targetModel.id) {
        tpl.fallbackModelConfigId = ''
      }
      affected += 1
    }
  }
  batchTargetModelId.value = ''
  if (!affected) {
    notifyToast('当前列表中已启用的场景均已使用该主模型', 'info')
    return
  }
  notifyToast(`已将当前筛选的 ${affected} 个启用场景主模型批量切换为「${targetModel.brandName}」（请点击保存生效）`)
}

function revertSingleScenarioDraft(tpl: AiScenarioTemplate) {
  const saved = adminState.aiTemplates.find((s) => s.key === tpl.key)
  if (!saved) return
  const idx = draftTemplates.value.findIndex((t) => t.key === tpl.key)
  if (idx >= 0) {
    draftTemplates.value[idx] = cloneJson(saved)
    notifyToast(`已还原「${tpl.title}」的未保存修改`, 'info')
  }
}

function getConfiguredPrimaryModel(tpl: AiScenarioTemplate): LlmModelConfig | undefined {
  return adminState.llmModels.find((m) => m.id === tpl.assignedModelConfigId)
}

function getEffectiveModelForScenario(tpl: AiScenarioTemplate): LlmModelConfig | undefined {
  const primary = adminState.llmModels.find(
    (m) => m.id === tpl.assignedModelConfigId && m.enabled
  )
  if (primary) return primary
  // 严格遵守授权备用模型边界：禁止静默回落到未经授权的其他模型
  if (tpl.fallbackModelConfigId === 'none') return undefined
  if (tpl.fallbackModelConfigId) {
    return adminState.llmModels.find(
      (m) => m.id === tpl.fallbackModelConfigId && m.enabled
    )
  }
  return adminState.llmModels.find((m) => m.isFallback && m.enabled)
}

function isScenarioUsingFallback(tpl: AiScenarioTemplate): boolean {
  const configured = getConfiguredPrimaryModel(tpl)
  const effective = getEffectiveModelForScenario(tpl)
  return Boolean(configured && !configured.enabled && effective && effective.id !== configured.id)
}

function isScenarioBlockedNoModel(tpl: AiScenarioTemplate): boolean {
  return tpl.enabled && !getEffectiveModelForScenario(tpl)
}

function estimateTestCostUsd(provider: LlmProviderType, promptTokens: number, completionTokens: number): number {
  const rates: Record<LlmProviderType, { inPer1k: number; outPer1k: number }> = {
    deepseek: { inPer1k: 0.00027, outPer1k: 0.0011 },
    gemini: { inPer1k: 0.00125, outPer1k: 0.01 },
    openai: { inPer1k: 0.0025, outPer1k: 0.01 },
    custom: { inPer1k: 0.001, outPer1k: 0.004 },
  }
  const r = rates[provider] || rates.custom
  return Number(((promptTokens / 1000) * r.inPer1k + (completionTokens / 1000) * r.outPer1k).toFixed(4))
}

function testScenarioRoute(tpl: AiScenarioTemplate) {
  if (!requireAdminAction('测试 AI 场景模型连通性') || testingScenarioKeys.has(tpl.key)) return
  const model = getEffectiveModelForScenario(tpl)
  if (!model) {
    notifyToast(`「${tpl.title}」主模型与授权备用均不可用，按安全策略已阻断调用`, 'warning')
    return
  }
  const usedFallback = isScenarioUsingFallback(tpl)
  testingScenarioKeys.add(tpl.key)
  const timerKey = `sc-${tpl.key}`
  const existing = testTimers.get(timerKey)
  if (existing) clearTimeout(existing)

  const timer = setTimeout(() => {
    const ms =
      model.provider === 'deepseek'
        ? Math.floor(260 + Math.random() * 140)
        : model.provider === 'gemini'
          ? Math.floor(330 + Math.random() * 150)
          : Math.floor(390 + Math.random() * 170)
    const now = formatNowTimestamp()
    const promptTokens = Math.floor(680 + Math.random() * 520)
    const completionTokens = Math.floor(320 + Math.random() * 440)
    const user = store.currentUser.value
    const acc = adminState.accounts.find((a) => a.id === user.id)

    scenarioTestResults[tpl.key] = {
      modelName: `${model.brandName.split(' ')[0]} · ${model.modelId}`,
      latencyMs: ms,
      at: now.slice(11),
    }

    // 同步记入 AI 用量流水，可在「AI用量与费用查询」页实时追溯
    adminState.aiUsageLogs.unshift({
      id: `aiu-test-${Date.now()}`,
      calledAt: now,
      actorId: user.id,
      actorName: user.name,
      actorDept: acc?.department || user.department,
      scenarioKey: tpl.key,
      scenarioTitle: tpl.title,
      moduleLabel: tpl.moduleLabel || '全平台',
      modelConfigId: model.id,
      modelBrand: model.brandName,
      modelId: model.modelId,
      provider: model.provider,
      promptTokens,
      completionTokens,
      totalTokens: promptTokens + completionTokens,
      estimatedCostUsd: estimateTestCostUsd(model.provider, promptTokens, completionTokens),
      latencyMs: ms,
      status: usedFallback ? 'fallback_success' : 'success',
      note: usedFallback ? '场景连通测试（触发授权备用降级）' : '场景连通测试（模拟探针）',
    })

    testingScenarioKeys.delete(tpl.key)
    testTimers.delete(timerKey)
    notifyToast(`「${tpl.title}」→ ${model.brandName} 测试通过（${ms} ms，已记入 AI 用量流水）`)
  }, 300)
  testTimers.set(timerKey, timer)
}

function openAddScenarioModal() {
  if (!requireAdminAction('新增 AI 业务场景')) return
  const firstEnabled = adminState.llmModels.find((m) => m.enabled) || adminState.llmModels[0]
  newScenarioForm.moduleLabel = '06 公司客户'
  newScenarioForm.title = ''
  newScenarioForm.subtitle = ''
  newScenarioForm.assignedModelConfigId = firstEnabled?.id || ''
  newScenarioForm.fallbackModelConfigId = ''
  newScenarioForm.temperature = 0.3
  newScenarioForm.maxTokens = 2048
  newScenarioForm.outputLanguage = 'zh'
  newScenarioForm.dailyQuotaPerUser = 50
  newScenarioForm.requireHumanConfirm = false
  newScenarioForm.systemPrompt = '请结合企业主档 {{company_name}}（{{country}}）输出结构化分析结果。'
  showAddScenarioModal.value = true
}

function submitNewScenario() {
  if (!requireAdminAction('新增 AI 业务场景')) return
  if (!newScenarioForm.title.trim()) {
    notifyToast('请填写 AI 功能名称', 'warning')
    return
  }
  const key = `custom_${Date.now()}`
  const created: AiScenarioTemplate = {
    key,
    moduleLabel: newScenarioForm.moduleLabel,
    title: newScenarioForm.title.trim(),
    subtitle: newScenarioForm.subtitle.trim() || '自定义扩展 AI 业务场景',
    enabled: true,
    assignedModelConfigId: newScenarioForm.assignedModelConfigId || adminState.llmModels[0]?.id || '',
    fallbackModelConfigId: newScenarioForm.fallbackModelConfigId,
    temperature: newScenarioForm.temperature,
    maxTokens: newScenarioForm.maxTokens,
    outputLanguage: newScenarioForm.outputLanguage,
    dailyQuotaPerUser: newScenarioForm.dailyQuotaPerUser,
    isCustom: true,
    allowedRoles: ['admin', 'manager', 'sales'],
    requireHumanConfirm: newScenarioForm.requireHumanConfirm,
    variables: ['{{company_name}}', '{{country}}', '{{main_materials}}'],
    systemPrompt: newScenarioForm.systemPrompt.trim() || '请按平台规范输出分析结果。',
    updatedAt: formatNowTimestamp(),
  }
  adminState.aiTemplates.push(cloneJson(created))
  draftTemplates.value.push(cloneJson(created))
  selectedScenarioKey.value = created.key
  lastSyncedSnapshot = JSON.stringify({
    boundary: adminState.aiBoundary,
    templates: adminState.aiTemplates,
  })
  appendAuditLog({
    moduleCode: '07 平台管理',
    actionCategory: 'AI模型与脱敏配置',
    targetLabel: created.title,
    summary: `新增自定义 AI 功能场景「${created.title}」（${created.moduleLabel}）`,
  })
  showAddScenarioModal.value = false
  notifyToast(`已新增 AI 场景「${created.title}」！`)
}

function removeCustomScenario(tpl: AiScenarioTemplate) {
  if (!requireAdminAction('删除自定义 AI 场景') || !tpl.isCustom) return
  adminState.aiTemplates = adminState.aiTemplates.filter((t) => t.key !== tpl.key)
  draftTemplates.value = draftTemplates.value.filter((t) => t.key !== tpl.key)
  if (selectedScenarioKey.value === tpl.key) {
    selectedScenarioKey.value = draftTemplates.value[0]?.key || 'backcheck'
  }
  lastSyncedSnapshot = JSON.stringify({
    boundary: adminState.aiBoundary,
    templates: adminState.aiTemplates,
  })
  appendAuditLog({
    moduleCode: '07 平台管理',
    actionCategory: 'AI模型与脱敏配置',
    targetLabel: tpl.title,
    summary: `删除自定义 AI 功能场景「${tpl.title}」`,
  })
  notifyToast(`已删除自定义场景「${tpl.title}」`, 'info')
}

const roleLabels: { role: UserRole; label: string }[] = [
  { role: 'admin', label: '管理员' },
  { role: 'manager', label: '组长' },
  { role: 'sales', label: '业务员' },
  { role: 'auditor', label: '审核员' },
]

function toggleRoleForScenario(tpl: AiScenarioTemplate, role: UserRole) {
  if (!requireAdminAction('修改 AI 场景适用岗位')) return
  const list = tpl.allowedRoles
  const idx = list.indexOf(role)
  if (idx >= 0) {
    if (list.length === 1) {
      notifyToast('至少保留一个适用岗位', 'warning')
      return
    }
    list.splice(idx, 1)
  } else {
    list.push(role)
  }
}

function insertVariableToActivePrompt(variable: string) {
  if (!requireAdminAction('编辑 AI 提示词模板') || !activeScenario.value) return
  const base = activeScenario.value.systemPrompt || ''
  activeScenario.value.systemPrompt = base.endsWith(' ') || !base ? `${base}${variable}` : `${base} ${variable}`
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

function saveAiServiceAll() {
  if (!requireAdminAction('保存 AI 服务配置与脱敏边界')) return
  const now = formatNowTimestamp()
  const nextBoundary = cloneJson(draftBoundary)
  const nextTemplates = cloneJson(draftTemplates.value).map((tpl) => ({
    ...tpl,
    updatedAt: now,
  }))

  Object.assign(adminState.aiBoundary, nextBoundary)
  adminState.aiTemplates = nextTemplates
  draftTemplates.value = cloneJson(nextTemplates)
  lastSyncedSnapshot = JSON.stringify({
    boundary: adminState.aiBoundary,
    templates: adminState.aiTemplates,
  })

  const b = adminState.aiBoundary
  const routeSummary = adminState.aiTemplates
    .filter((t) => t.enabled)
    .map((t) => `${t.title}→${getEffectiveModelForScenario(t)?.brandName || '无可用授权模型'}`)
    .join('；')
  appendAuditLog({
    moduleCode: '07 平台管理',
    actionCategory: 'AI模型与脱敏配置',
    riskLevel: 'sensitive',
    targetLabel: 'AI 服务与场景模型配置',
    summary: `保存 AI 模型路由与脱敏配置（${routeSummary || '全部场景已停用'}）`,
    afterSnapshot: `启用模型=${adminState.llmModels.filter((m) => m.enabled).map((m) => m.brandName).join(' / ')} · 电话脱敏=${b.blockRawPhoneAndWhatsapp ? '开启' : '关闭'} · 邮箱脱敏=${b.blockRawPersonalEmail ? '开启' : '关闭'} · PI水单禁传=${b.blockPiPriceAndBankSlip ? '开启' : '关闭'}`,
  })
  store.pushBusEvent(
    '07 平台管理',
    '06 公司客户 (AI背调与信用) / 03 邮件',
    store.currentUser.value.name,
    `更新 AI 服务场景模型配置（共启用 ${adminState.aiTemplates.filter((t) => t.enabled).length} 项场景）`
  )
  notifyToast('AI 服务配置已保存并同步全平台！')
}

useModalEsc([
  () => {
    if (showAddScenarioModal.value) {
      showAddScenarioModal.value = false
      return true
    }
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
    <div v-if="hasUnsavedAiChanges" class="unsaved-ai-bar" role="status">
      <span>当前页面有 <strong>未保存的 AI 配置修改</strong>（修改仅在点击「保存」后生效，刷新不会提前覆盖）</span>
      <div class="head-actions">
        <button type="button" class="crm-btn crm-btn-outline crm-btn-sm" @click="discardAiDraftChanges">
          放弃修改
        </button>
        <button type="button" class="crm-btn crm-btn-primary crm-btn-sm" @click="saveAiServiceAll">
          <Save :size="13" />
          立即保存生效
        </button>
      </div>
    </div>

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
            <label><input v-model="draftBoundary.allowCompanyBasic" type="checkbox" :disabled="!isCurrentUserAdmin()" /> 企业名称、国家城市与经营类型</label>
            <label><input v-model="draftBoundary.allowMaterialsAndSpecs" type="checkbox" :disabled="!isCurrentUserAdmin()" /> 主营废料品类与 ISRI 标准牌号</label>
            <label><input v-model="draftBoundary.allowCustomsSummary" type="checkbox" :disabled="!isCurrentUserAdmin()" /> 企业规模与海关进出口提单统计摘要</label>
            <label><input v-model="draftBoundary.allowPlatformOutcomes" type="checkbox" :disabled="!isCurrentUserAdmin()" /> 会员周期使用成果（供求数/询盘回复数）</label>
            <label><input v-model="draftBoundary.allowBrowsingTopics" type="checkbox" :disabled="!isCurrentUserAdmin()" /> 平台每日价格订阅与政策新闻阅读标签</label>
            <label><input v-model="draftBoundary.allowMaskedContactRole" type="checkbox" :disabled="!isCurrentUserAdmin()" /> 联系人职务头衔（不含私人直拨号码）</label>
          </div>
        </div>

        <div class="boundary-box block">
          <h4>🛡️ 强制脱敏与禁传隐私红线（网关级剥离）</h4>
          <div class="check-grid single-col">
            <label>
              <input v-model="draftBoundary.blockRawPhoneAndWhatsapp" type="checkbox" :disabled="!isCurrentUserAdmin()" />
              <span><strong>拦截未脱敏手机与 WhatsApp 号码</strong>（发送前自动替换为 `[REDACTED_PHONE]`）</span>
            </label>
            <label>
              <input v-model="draftBoundary.blockRawPersonalEmail" type="checkbox" :disabled="!isCurrentUserAdmin()" />
              <span><strong>拦截未脱敏联系人直邮地址</strong>（仅保留企业公开主域名用于官网背调核验）</span>
            </label>
            <label>
              <input v-model="draftBoundary.blockPiPriceAndBankSlip" type="checkbox" :disabled="!isCurrentUserAdmin()" />
              <span><strong>禁传形式发票 (PI) 特批折扣底价与银行水单附件</strong>（商业机密本地隔离）</span>
            </label>
          </div>
        </div>
      </div>
    </section>

    <!-- 区块 3：AI 服务场景设置（左右分栏 Master-Detail 工作台） -->
    <section v-if="!props.mode || props.mode === 'prompts'" class="crm-card ai-card sc-workbench-card">
      <!-- 顶部精简操作栏：概览 + 批量切模型 + 新增 + 统一保存 -->
      <div class="sc-top-toolbar">
        <div class="sc-head-title-group">
          <h3>
            <Sparkles :size="17" />
            AI服务场景设置
          </h3>
          <span class="crm-badge crm-badge-teal tabular-nums">
            已启用 {{ enabledScenarioCount }} / {{ draftTemplates.length }}
          </span>
        </div>

        <div class="head-actions">
          <div class="batch-model-ctl">
            <select
              v-model="batchTargetModelId"
              :disabled="!isCurrentUserAdmin()"
              class="crm-select batch-sel"
              aria-label="批量切换主模型"
            >
              <option value="">批量切换主模型...</option>
              <option v-for="m in adminState.llmModels.filter((x) => x.enabled)" :key="m.id" :value="m.id">
                全部启用场景 → {{ m.brandName.split(' ')[0] }}
              </option>
            </select>
            <button
              v-if="batchTargetModelId"
              type="button"
              class="crm-btn crm-btn-soft crm-btn-sm"
              @click="applyBatchPrimaryModel"
            >
              应用
            </button>
          </div>
          <button type="button" class="crm-btn crm-btn-outline crm-btn-sm" @click="openAddScenarioModal">
            <Plus :size="14" />
            新增场景
          </button>
          <button type="button" class="crm-btn crm-btn-primary crm-btn-sm" @click="saveAiServiceAll">
            <Save :size="14" />
            {{ hasUnsavedAiChanges ? `保存修改 (${dirtyScenarioKeys.size})` : '保存配置' }}
          </button>
        </div>
      </div>

      <!-- 主工作区：左列场景目录 + 右列当前场景详情配置 -->
      <div class="sc-master-detail">
        <!-- 左栏：场景目录列表 -->
        <aside class="sc-list-pane" aria-label="AI 场景列表">
          <div class="sc-list-filters">
            <div class="sc-list-search">
              <Search :size="13" class="sc-s-icon" />
              <input
                v-model="scenarioKeyword"
                class="crm-input sc-s-input"
                placeholder="搜索场景或模块..."
              />
            </div>
            <select v-model="scenarioModuleFilter" class="crm-select sc-mod-sel" aria-label="按模块筛选">
              <option v-for="mod in scenarioModuleOptions" :key="mod" :value="mod">
                {{ mod === 'all' ? `全部模块 (${draftTemplates.length})` : mod }}
              </option>
            </select>
          </div>

          <div class="sc-list-items">
            <button
              v-for="tpl in filteredScenarios"
              :key="tpl.key"
              type="button"
              class="sc-nav-item"
              :class="{
                active: activeScenario?.key === tpl.key,
                'is-off': !tpl.enabled,
              }"
              @click="selectedScenarioKey = tpl.key"
            >
              <div class="sc-nav-row-top">
                <span
                  class="sc-status-dot"
                  :class="
                    !tpl.enabled
                      ? 'off'
                      : isScenarioBlockedNoModel(tpl)
                        ? 'blocked'
                        : isScenarioUsingFallback(tpl)
                          ? 'fallback'
                          : 'on'
                  "
                ></span>
                <strong class="sc-nav-title">{{ tpl.title }}</strong>
                <span v-if="dirtyScenarioKeys.has(tpl.key)" class="sc-dirty-dot" title="有未保存修改">未保存</span>
              </div>

              <div class="sc-nav-row-meta tabular-nums">
                <span class="mod-pill-mini">{{ tpl.moduleLabel || '全平台' }}</span>
                <span
                  class="model-chip-mini"
                  :class="getConfiguredPrimaryModel(tpl)?.provider || 'custom'"
                >
                  {{ getShortModelName(tpl.assignedModelConfigId) }}
                </span>
                <span class="quota-mini">
                  {{ tpl.dailyQuotaPerUser ? `${tpl.dailyQuotaPerUser}次/日` : '不限次' }}
                </span>
              </div>
            </button>

            <div v-if="!filteredScenarios.length" class="sc-list-empty">
              未匹配到相关 AI 场景
            </div>
          </div>
        </aside>

        <!-- 右栏：当前选中场景的专属配置工作台 -->
        <div v-if="activeScenario" class="sc-detail-pane">
          <!-- 头部：场景信息 + 开关 + 连通测试 -->
          <div class="sc-detail-head">
            <div class="sc-detail-title-col">
              <div class="sc-detail-badges">
                <span class="mod-pill">{{ activeScenario.moduleLabel || '全平台' }}</span>
                <span v-if="activeScenario.requireHumanConfirm" class="crm-badge crm-badge-teal">强制人工复核</span>
                <span v-if="scenarioTestResults[activeScenario.key]" class="crm-badge crm-badge-success tabular-nums">
                  <CheckCircle2 :size="11" />
                  最近测试 {{ scenarioTestResults[activeScenario.key]?.latencyMs }} ms
                </span>
              </div>
              <h4>{{ activeScenario.title }}</h4>
              <p v-if="activeScenario.subtitle" class="sc-detail-sub">{{ activeScenario.subtitle }}</p>
            </div>

            <div class="sc-detail-actions">
              <button
                type="button"
                class="crm-btn crm-btn-outline crm-btn-sm"
                :disabled="!activeScenario.enabled || testingScenarioKeys.has(activeScenario.key)"
                @click="testScenarioRoute(activeScenario)"
              >
                <Activity :size="13" />
                {{ testingScenarioKeys.has(activeScenario.key) ? '测试中...' : '连通测试' }}
              </button>
              <label class="pill-switch" :title="activeScenario.enabled ? '点击停用' : '点击启用'">
                <input
                  v-model="activeScenario.enabled"
                  type="checkbox"
                  :disabled="!isCurrentUserAdmin()"
                />
                <span class="pill-track"></span>
                <span class="pill-label">{{ activeScenario.enabled ? '已启用' : '已停用' }}</span>
              </label>
              <button
                v-if="activeScenario.isCustom"
                type="button"
                class="icon-del-btn"
                title="删除此自定义场景"
                aria-label="删除自定义场景"
                @click="removeCustomScenario(activeScenario)"
              >
                <Trash2 :size="13" />
              </button>
            </div>
          </div>

          <!-- 1. 模型路由与容灾策略 -->
          <div class="sc-section-block">
            <div class="sc-sec-hd">
              <strong>1. 模型路由与容灾策略</strong>
              <span class="route-chain-pill">
                主：{{ getShortModelName(activeScenario.assignedModelConfigId) }}
                <ArrowRight :size="12" />
                备：{{ activeScenario.fallbackModelConfigId === '' ? '跟随全局备用' : getShortModelName(activeScenario.fallbackModelConfigId) }}
              </span>
            </div>

            <div class="sc-routing-box">
              <label class="sc-field">
                <div class="sc-field-head">
                  <span>主调用模型</span>
                  <span
                    v-if="getConfiguredPrimaryModel(activeScenario)"
                    class="provider-mini"
                    :class="getConfiguredPrimaryModel(activeScenario)?.provider"
                  >
                    {{ getConfiguredPrimaryModel(activeScenario)?.provider.toUpperCase() }}
                  </span>
                </div>
                <select
                  v-model="activeScenario.assignedModelConfigId"
                  :disabled="!isCurrentUserAdmin() || !activeScenario.enabled"
                  class="crm-select sc-select"
                >
                  <option v-for="m in adminState.llmModels" :key="m.id" :value="m.id">
                    {{ m.brandName }} · {{ m.modelId }}{{ !m.enabled ? ' (已停用)' : '' }}
                  </option>
                </select>
              </label>

              <label class="sc-field">
                <div class="sc-field-head">
                  <span>容灾备用模型（仅允许授权备用）</span>
                </div>
                <select
                  v-model="activeScenario.fallbackModelConfigId"
                  :disabled="!isCurrentUserAdmin() || !activeScenario.enabled"
                  class="crm-select sc-select"
                >
                  <option value="">跟随全局备用模型</option>
                  <option value="none">不降级（主模型停用时直接报错）</option>
                  <option
                    v-for="m in adminState.llmModels.filter((x) => x.id !== activeScenario?.assignedModelConfigId)"
                    :key="m.id"
                    :value="m.id"
                  >
                    {{ m.brandName }} · {{ m.modelId }}{{ !m.enabled ? ' (已停用)' : '' }}
                  </option>
                </select>
              </label>
            </div>

            <div v-if="isScenarioUsingFallback(activeScenario)" class="sc-fallback-strip">
              主模型已停用，当前自动路由至授权备用模型：<strong>{{ getEffectiveModelForScenario(activeScenario)?.brandName }}</strong>
            </div>
            <div v-else-if="isScenarioBlockedNoModel(activeScenario)" class="sc-fallback-strip sc-blocked-strip">
              主模型与授权备用模型均不可用（按严格安全策略已暂停调用，不会越权切换至未授权模型）
            </div>
          </div>

          <!-- 2. 访问权限、单人配额与复核红线 -->
          <div class="sc-section-block">
            <div class="sc-sec-hd">
              <strong>2. 适用岗位、配额与复核要求</strong>
            </div>

            <div class="sc-access-grid">
              <div class="sc-access-roles">
                <span class="sc-sub-label">允许调用的岗位</span>
                <div class="role-pills-inline">
                  <button
                    v-for="r in roleLabels"
                    :key="r.role"
                    type="button"
                    class="role-toggle-pill"
                    :class="{ active: activeScenario.allowedRoles.includes(r.role) }"
                    :disabled="!isCurrentUserAdmin() || !activeScenario.enabled"
                    @click="toggleRoleForScenario(activeScenario, r.role)"
                  >
                    {{ r.label }}
                  </button>
                </div>
              </div>

              <label class="sc-param-cell">
                <span>单人每日调用上限</span>
                <select
                  v-model.number="activeScenario.dailyQuotaPerUser"
                  :disabled="!isCurrentUserAdmin() || !activeScenario.enabled"
                  class="crm-select sc-param-select tabular-nums"
                >
                  <option :value="30">30 次 / 人·日</option>
                  <option :value="50">50 次 / 人·日</option>
                  <option :value="100">100 次 / 人·日</option>
                  <option :value="200">200 次 / 人·日</option>
                  <option :value="0">不限次数</option>
                </select>
              </label>
            </div>

            <label class="sc-human-check">
              <input
                v-model="activeScenario.requireHumanConfirm"
                type="checkbox"
                :disabled="!isCurrentUserAdmin() || !activeScenario.enabled"
              />
              <span>要求 AI 输出结果必须经人工复核确认后才能写入正式客户档案（信用评级等高敏场景建议开启）</span>
            </label>
          </div>

          <!-- 3. 系统提示词（内置所见即所得，告别割裂弹窗） -->
          <div class="sc-section-block">
            <div class="sc-sec-hd">
              <strong>3. 系统提示词模板 (System Prompt)</strong>
              <span class="privacy-mini-pill">
                <Shield :size="12" />
                {{ activePrivacySummary }}
              </span>
            </div>

            <div class="var-bar" style="margin: 0">
              <span>点击插入业务变量：</span>
              <button
                v-for="v in activeScenario.variables"
                :key="v"
                type="button"
                class="var-chip"
                :disabled="!isCurrentUserAdmin() || !activeScenario.enabled"
                @click="insertVariableToActivePrompt(v)"
              >
                {{ v }}
              </button>
            </div>

            <textarea
              v-model="activeScenario.systemPrompt"
              :disabled="!isCurrentUserAdmin() || !activeScenario.enabled"
              rows="5"
              class="crm-textarea mono-area"
              placeholder="请输入该场景的系统提示词指令..."
            />
          </div>

          <!-- 4. 进阶推理参数（折叠式，不喧宾夺主） -->
          <div class="sc-adv-box">
            <button
              type="button"
              class="sc-adv-toggle"
              @click="showAdvancedParams = !showAdvancedParams"
            >
              <span class="sc-adv-left">
                <SlidersHorizontal :size="14" />
                <strong>进阶推理参数</strong>
                <small class="tabular-nums">
                  {{ outputLangLabels[activeScenario.outputLanguage || 'zh'] }} · Temp {{ activeScenario.temperature ?? 0.3 }} · 上限 {{ (activeScenario.maxTokens || 2048).toLocaleString() }} Tokens
                </small>
              </span>
              <ChevronDown v-if="showAdvancedParams" :size="15" />
              <ChevronRight v-else :size="15" />
            </button>

            <div v-if="showAdvancedParams" class="sc-adv-grid">
              <label class="sc-param-cell">
                <span>输出语言</span>
                <select
                  v-model="activeScenario.outputLanguage"
                  :disabled="!isCurrentUserAdmin() || !activeScenario.enabled"
                  class="crm-select sc-param-select"
                >
                  <option value="zh">简体中文</option>
                  <option value="en">商务英文</option>
                  <option value="bilingual">中英双语</option>
                  <option value="auto">跟随客户国家</option>
                </select>
              </label>

              <label class="sc-param-cell">
                <span>生成温度 (Temperature)</span>
                <select
                  v-model.number="activeScenario.temperature"
                  :disabled="!isCurrentUserAdmin() || !activeScenario.enabled"
                  class="crm-select sc-param-select tabular-nums"
                >
                  <option :value="0.1">0.1 · 极严谨（核验/评级）</option>
                  <option :value="0.2">0.2 · 精准（背调报告）</option>
                  <option :value="0.4">0.4 · 均衡</option>
                  <option :value="0.6">0.6 · 灵活（邮件/话术）</option>
                  <option :value="0.8">0.8 · 创意</option>
                </select>
              </label>

              <label class="sc-param-cell">
                <span>最大输出 Token 上限</span>
                <select
                  v-model.number="activeScenario.maxTokens"
                  :disabled="!isCurrentUserAdmin() || !activeScenario.enabled"
                  class="crm-select sc-param-select tabular-nums"
                >
                  <option :value="1024">1,024 Tokens</option>
                  <option :value="2048">2,048 Tokens</option>
                  <option :value="4096">4,096 Tokens</option>
                  <option :value="8192">8,192 Tokens</option>
                </select>
              </label>
            </div>
          </div>

          <!-- 右栏底部：单场景还原与全局保存提示 -->
          <div class="sc-detail-foot">
            <span class="sc-foot-meta tabular-nums">
              最近保存：{{ activeScenario.updatedAt }}
            </span>
            <div class="head-actions">
              <button
                v-if="dirtyScenarioKeys.has(activeScenario.key)"
                type="button"
                class="crm-btn crm-btn-outline crm-btn-sm"
                @click="revertSingleScenarioDraft(activeScenario)"
              >
                <RotateCcw :size="13" />
                还原此场景修改
              </button>
              <button
                type="button"
                class="crm-btn crm-btn-primary crm-btn-sm"
                :disabled="!hasUnsavedAiChanges"
                @click="saveAiServiceAll"
              >
                <Save :size="13" />
                保存全部配置生效
              </button>
            </div>
          </div>
        </div>
      </div>
    </section>

    <!-- 弹窗：新增自定义 AI 功能场景 -->
    <div v-if="showAddScenarioModal" class="modal-backdrop" @click.self="showAddScenarioModal = false">
      <div class="crm-card modal-card" role="dialog" aria-modal="true" aria-label="新增 AI 功能场景">
        <button
          type="button"
          class="crm-btn crm-btn-outline crm-btn-sm close-modal"
          aria-label="关闭弹窗"
          @click="showAddScenarioModal = false"
        >
          <X :size="14" />
        </button>
        <div class="modal-head">
          <h3>新增 AI 功能场景</h3>
        </div>
        <div class="modal-body form-grid-2">
          <label class="field-item">
            <span>所属模块 *</span>
            <select v-model="newScenarioForm.moduleLabel" class="crm-select">
              <option value="01 My工作台">01 My工作台</option>
              <option value="02 数据看板">02 数据看板</option>
              <option value="03 邮件">03 邮件</option>
              <option value="04 客户查重">04 客户查重</option>
              <option value="05 线索库">05 线索库</option>
              <option value="06 公司客户">06 公司客户</option>
            </select>
          </label>
          <label class="field-item">
            <span>AI 功能名称 *</span>
            <input v-model="newScenarioForm.title" class="crm-input" placeholder="如：外商报价邮件意向评分" />
          </label>
          <label class="field-item full-span">
            <span>业务用途说明</span>
            <input v-model="newScenarioForm.subtitle" class="crm-input" placeholder="一句话说明该 AI 场景用于什么业务动作" />
          </label>
          <label class="field-item">
            <span>主调用模型</span>
            <select v-model="newScenarioForm.assignedModelConfigId" class="crm-select">
              <option v-for="m in adminState.llmModels" :key="m.id" :value="m.id">
                {{ m.brandName }} · {{ m.modelId }}
              </option>
            </select>
          </label>
          <label class="field-item">
            <span>容灾备用模型</span>
            <select v-model="newScenarioForm.fallbackModelConfigId" class="crm-select">
              <option value="">跟随全局备用</option>
              <option value="none">不降级</option>
              <option v-for="m in adminState.llmModels" :key="m.id" :value="m.id">
                {{ m.brandName }} · {{ m.modelId }}
              </option>
            </select>
          </label>
          <label class="field-item">
            <span>生成温度</span>
            <select v-model.number="newScenarioForm.temperature" class="crm-select">
              <option :value="0.1">0.1 · 极严谨</option>
              <option :value="0.2">0.2 · 精准</option>
              <option :value="0.4">0.4 · 均衡</option>
              <option :value="0.6">0.6 · 灵活</option>
              <option :value="0.8">0.8 · 创意</option>
            </select>
          </label>
          <label class="field-item">
            <span>输出上限</span>
            <select v-model.number="newScenarioForm.maxTokens" class="crm-select">
              <option :value="1024">1,024 Tokens</option>
              <option :value="2048">2,048 Tokens</option>
              <option :value="4096">4,096 Tokens</option>
              <option :value="8192">8,192 Tokens</option>
            </select>
          </label>
          <label class="field-item">
            <span>输出语言</span>
            <select v-model="newScenarioForm.outputLanguage" class="crm-select">
              <option value="zh">简体中文</option>
              <option value="en">商务英文</option>
              <option value="bilingual">中英双语</option>
              <option value="auto">跟随客户国家</option>
            </select>
          </label>
          <label class="field-item">
            <span>单人日配额</span>
            <select v-model.number="newScenarioForm.dailyQuotaPerUser" class="crm-select">
              <option :value="30">30 次/日</option>
              <option :value="50">50 次/日</option>
              <option :value="100">100 次/日</option>
              <option :value="200">200 次/日</option>
              <option :value="0">不限次</option>
            </select>
          </label>
          <label class="field-item full-span">
            <span>系统提示词 (System Prompt)</span>
            <textarea v-model="newScenarioForm.systemPrompt" rows="4" class="crm-textarea mono-area" />
          </label>
        </div>
        <div class="modal-foot">
          <button type="button" class="crm-btn crm-btn-outline" @click="showAddScenarioModal = false">取消</button>
          <button type="button" class="crm-btn crm-btn-primary" @click="submitNewScenario">确认新增</button>
        </div>
      </div>
    </div>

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

.unsaved-ai-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  flex-wrap: wrap;
  padding: 10px 16px;
  border-radius: 10px;
  background: #fffbeb;
  border: 1px solid #f5d093;
  color: #92400e;
  font-size: 13px;
}

.sc-blocked-strip {
  background: #fef2f2 !important;
  border-color: #fecaca !important;
  color: #b91c1c !important;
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

.sc-head-title-group {
  display: flex;
  align-items: center;
  gap: 10px;
  flex-wrap: wrap;
}

.sc-filter-bar {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
  margin-bottom: 16px;
}

.sc-filter-pill {
  padding: 5px 12px;
  border-radius: 999px;
  border: 1px solid #dfd9cf;
  background: #ffffff;
  color: var(--crm-text-secondary);
  font-size: 12.5px;
  cursor: pointer;
  transition: all 0.15s ease;
}

.sc-filter-pill:hover {
  border-color: var(--crm-brand);
  color: var(--crm-brand-active);
}

.sc-filter-pill.active {
  background: var(--crm-brand-soft);
  border-color: var(--crm-brand);
  color: var(--crm-brand-active);
  font-weight: 600;
}

.scenario-cards-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 14px;
}

.sc-config-card {
  padding: 16px 18px;
  border-radius: 12px;
  border: 1px solid #e5dfd5;
  background: #ffffff;
  display: flex;
  flex-direction: column;
  gap: 12px;
  transition: border-color 0.15s ease, box-shadow 0.15s ease;
}

.sc-config-card:hover {
  border-color: #d6ccc0;
  box-shadow: 0 4px 14px rgba(41, 37, 36, 0.04);
}

.sc-config-card.is-off {
  background: #faf9f6;
  opacity: 0.72;
}

.sc-card-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
}

.sc-card-title-wrap {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
  min-width: 0;
}

.sc-card-title {
  font-size: 14.5px;
  color: var(--crm-ink);
}

.sc-card-head-right {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-shrink: 0;
}

.icon-del-btn {
  width: 26px;
  height: 26px;
  border-radius: 6px;
  border: 1px solid #f2c9c7;
  background: #fff5f5;
  color: #b91c1c;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
}

.pill-switch {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  cursor: pointer;
  user-select: none;
}

.pill-switch input {
  position: absolute;
  opacity: 0;
  width: 0;
  height: 0;
}

.pill-track {
  position: relative;
  width: 34px;
  height: 19px;
  border-radius: 999px;
  background: #d6d3cd;
  transition: background 0.18s ease;
}

.pill-track::after {
  content: '';
  position: absolute;
  left: 2px;
  top: 2px;
  width: 15px;
  height: 15px;
  border-radius: 50%;
  background: #ffffff;
  box-shadow: 0 1px 3px rgba(0, 0, 0, 0.18);
  transition: transform 0.18s ease;
}

.pill-switch input:checked + .pill-track {
  background: var(--crm-brand);
}

.pill-switch input:checked + .pill-track::after {
  transform: translateX(15px);
}

.pill-label {
  font-size: 12px;
  font-weight: 500;
  color: var(--crm-text-secondary);
}

.mod-pill {
  display: inline-flex;
  align-items: center;
  padding: 2px 8px;
  border-radius: 6px;
  font-size: 11.5px;
  font-weight: 500;
  background: #f5f2ec;
  color: var(--crm-text-secondary);
  white-space: nowrap;
}

.sc-routing-box {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 10px;
  padding: 12px;
  border-radius: 9px;
  background: #faf9f6;
  border: 1px solid #ece7df;
}

.sc-field {
  display: flex;
  flex-direction: column;
  gap: 5px;
  min-width: 0;
}

.sc-field-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
  font-size: 11.5px;
  color: var(--crm-text-muted);
}

.provider-mini {
  padding: 1px 6px;
  border-radius: 4px;
  font-size: 10px;
  font-weight: 700;
  font-family: var(--crm-font-mono);
  background: #ece7df;
  color: var(--crm-ink);
}

.provider-mini.deepseek {
  background: #eef4ff;
  color: #2656c9;
}

.provider-mini.openai {
  background: #edf7f4;
  color: #0f766e;
}

.provider-mini.gemini {
  background: #fff5ec;
  color: #b94a0c;
}

.sc-select {
  height: 34px;
  font-size: 12.5px;
  width: 100%;
}

.sc-fallback-strip {
  padding: 6px 10px;
  border-radius: 7px;
  background: #fef7e8;
  border: 1px solid #f3d79b;
  font-size: 12px;
  color: #9a5d0a;
}

.sc-params-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 8px 10px;
}

.sc-param-cell {
  display: flex;
  flex-direction: column;
  gap: 4px;
  min-width: 0;
}

.sc-param-cell span {
  font-size: 11px;
  color: var(--crm-text-muted);
}

.sc-param-select {
  height: 31px;
  padding-inline: 7px;
  font-size: 12px;
  width: 100%;
}

.sc-roles-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  flex-wrap: wrap;
}

.sc-roles-label {
  font-size: 12px;
  color: var(--crm-text-muted);
  white-space: nowrap;
}

.role-pills-inline {
  display: flex;
  align-items: center;
  gap: 5px;
  flex-wrap: wrap;
}

.role-toggle-pill {
  padding: 3px 10px;
  border-radius: 999px;
  border: 1px solid #dfd9cf;
  background: #ffffff;
  color: var(--crm-text-muted);
  font-size: 12px;
  cursor: pointer;
  transition: all 0.15s ease;
  white-space: nowrap;
}

.role-toggle-pill:hover:not(:disabled) {
  border-color: var(--crm-brand);
  color: var(--crm-brand-active);
}

.role-toggle-pill.active {
  background: var(--crm-brand-soft);
  border-color: var(--crm-brand-border);
  color: var(--crm-brand-active);
  font-weight: 600;
}

.role-toggle-pill:disabled {
  cursor: not-allowed;
  opacity: 0.65;
}

.sc-card-foot {
  margin-top: auto;
  padding-top: 10px;
  border-top: 1px solid var(--crm-divider);
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  flex-wrap: wrap;
}

.sc-prompt-meta {
  font-size: 12px;
  color: var(--crm-text-muted);
}

.sc-foot-actions {
  display: flex;
  align-items: center;
  gap: 6px;
}

.prompt-modal-title-row {
  display: flex;
  align-items: center;
  gap: 10px;
  flex-wrap: wrap;
}

@media (max-width: 1240px) {
  .scenario-cards-grid {
    grid-template-columns: minmax(0, 1fr);
  }
}

@media (max-width: 720px) {
  .sc-routing-box,
  .sc-params-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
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
  cursor: pointer;
}

.mono-area {
  font-family: var(--crm-font-sans);
  font-size: 13px;
  line-height: 1.6;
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
@media (max-width: 900px) {
  .llm-grid .llm-item {
    grid-template-columns: minmax(0, 1fr);
  }
}

/* ==================== 重新设计：AI服务场景设置 左右分栏工作台 ==================== */
.sc-workbench-card {
  padding: 18px 20px;
}

.sc-top-toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  flex-wrap: wrap;
  padding-bottom: 14px;
  margin-bottom: 14px;
  border-bottom: 1px solid var(--crm-divider);
}

.sc-top-toolbar h3 {
  display: flex;
  align-items: center;
  gap: 7px;
  font-size: 16px;
  color: var(--crm-ink);
}

.batch-model-ctl {
  display: inline-flex;
  align-items: center;
  gap: 6px;
}

.batch-sel {
  height: 30px;
  font-size: 12px;
  padding-block: 0;
  min-width: 165px;
}

.sc-master-detail {
  display: grid;
  grid-template-columns: 296px minmax(0, 1fr);
  gap: 16px;
  align-items: start;
}

.sc-list-pane {
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 12px;
  border-radius: 12px;
  background: #faf9f6;
  border: 1px solid #ece7df;
}

.sc-list-filters {
  display: flex;
  flex-direction: column;
  gap: 7px;
}

.sc-list-search {
  position: relative;
}

.sc-s-icon {
  position: absolute;
  left: 9px;
  top: 50%;
  transform: translateY(-50%);
  color: var(--crm-text-subtle);
}

.sc-s-input {
  width: 100%;
  height: 32px;
  padding-left: 28px;
  font-size: 12.5px;
  background: #ffffff;
}

.sc-mod-sel {
  height: 30px;
  font-size: 12px;
  padding-block: 0;
  background: #ffffff;
}

.sc-list-items {
  display: flex;
  flex-direction: column;
  gap: 6px;
  max-height: 620px;
  overflow-y: auto;
  padding-right: 2px;
}

.sc-nav-item {
  width: 100%;
  text-align: left;
  padding: 10px 12px;
  border-radius: 9px;
  border: 1px solid transparent;
  background: #ffffff;
  display: flex;
  flex-direction: column;
  gap: 6px;
  cursor: pointer;
  transition: border-color 0.15s, background-color 0.15s, box-shadow 0.15s;
}

.sc-nav-item:hover {
  border-color: #dfd8cc;
}

.sc-nav-item.active {
  border-color: var(--crm-brand);
  background: #fff9f4;
  box-shadow: 0 2px 8px rgba(217, 92, 18, 0.08);
}

.sc-nav-item.is-off {
  opacity: 0.62;
}

.sc-nav-row-top {
  display: flex;
  align-items: center;
  gap: 7px;
  min-width: 0;
}

.sc-status-dot {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  flex-shrink: 0;
}

.sc-status-dot.on {
  background: #10b981;
}

.sc-status-dot.fallback {
  background: #f59e0b;
}

.sc-status-dot.blocked {
  background: #ef4444;
}

.sc-status-dot.off {
  background: #a8a29e;
}

.sc-nav-title {
  flex: 1;
  min-width: 0;
  font-size: 13px;
  color: var(--crm-ink);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.sc-dirty-dot {
  font-size: 10.5px;
  padding: 1px 6px;
  border-radius: 999px;
  background: #fef3c7;
  color: #b45309;
  font-weight: 600;
  flex-shrink: 0;
}

.sc-nav-row-meta {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
  font-size: 11px;
}

.mod-pill-mini {
  padding: 1px 6px;
  border-radius: 4px;
  background: #f3efe8;
  color: var(--crm-text-secondary);
}

.model-chip-mini {
  padding: 1px 6px;
  border-radius: 4px;
  font-weight: 600;
  background: #f1f5f9;
  color: #334155;
}

.model-chip-mini.deepseek {
  background: #eef4ff;
  color: #2656c9;
}

.model-chip-mini.openai {
  background: #edf7f4;
  color: #0f766e;
}

.model-chip-mini.gemini {
  background: #fff5ec;
  color: #b94a0c;
}

.quota-mini {
  margin-left: auto;
  color: var(--crm-text-muted);
}

.sc-list-empty {
  padding: 20px 10px;
  text-align: center;
  font-size: 12.5px;
  color: var(--crm-text-muted);
}

.sc-detail-pane {
  min-width: 0;
  padding: 18px 20px;
  border-radius: 12px;
  border: 1px solid #e7e2d9;
  background: #ffffff;
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.sc-detail-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 14px;
  flex-wrap: wrap;
  padding-bottom: 14px;
  border-bottom: 1px solid var(--crm-divider);
}

.sc-detail-title-col {
  flex: 1;
  min-width: 220px;
}

.sc-detail-badges {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
  margin-bottom: 6px;
}

.sc-detail-title-col h4 {
  margin: 0;
  font-size: 16.5px;
  color: var(--crm-ink);
}

.sc-detail-sub {
  margin: 4px 0 0;
  font-size: 12.5px;
  color: var(--crm-text-muted);
  line-height: 1.55;
}

.sc-detail-actions {
  display: flex;
  align-items: center;
  gap: 10px;
  flex-wrap: wrap;
}

.sc-section-block {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.sc-sec-hd {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  flex-wrap: wrap;
}

.sc-sec-hd strong {
  font-size: 13.5px;
  color: var(--crm-ink);
}

.route-chain-pill {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 2px 10px;
  border-radius: 999px;
  background: #faf9f6;
  border: 1px solid #e6e0d6;
  font-size: 11.5px;
  color: var(--crm-text-secondary);
}

.sc-access-grid {
  display: grid;
  grid-template-columns: minmax(0, 1.35fr) minmax(0, 1fr);
  gap: 14px;
  align-items: end;
}

.sc-access-roles {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.sc-sub-label {
  font-size: 12px;
  color: var(--crm-text-muted);
}

.sc-human-check {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 9px 12px;
  border-radius: 8px;
  background: #faf9f6;
  border: 1px solid #ece7df;
  font-size: 12.5px;
  color: var(--crm-text-secondary);
  cursor: pointer;
}

.privacy-mini-pill {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  font-size: 11.5px;
  padding: 2px 9px;
  border-radius: 999px;
  background: var(--crm-teal-soft);
  color: var(--crm-teal);
}

.sc-adv-box {
  border-radius: 10px;
  border: 1px solid #ece7df;
  background: #faf9f6;
  overflow: hidden;
}

.sc-adv-toggle {
  width: 100%;
  border: 0;
  background: transparent;
  padding: 11px 14px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  color: var(--crm-ink);
  cursor: pointer;
}

.sc-adv-left {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
  font-size: 13px;
}

.sc-adv-left small {
  color: var(--crm-text-muted);
  font-size: 12px;
}

.sc-adv-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 12px;
  padding: 0 14px 14px;
  border-top: 1px solid #ece7df;
  padding-top: 12px;
}

.sc-detail-foot {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  flex-wrap: wrap;
  padding-top: 12px;
  border-top: 1px solid var(--crm-divider);
}

.sc-foot-meta {
  font-size: 12px;
  color: var(--crm-text-muted);
}

@media (max-width: 1060px) {
  .sc-master-detail {
    grid-template-columns: minmax(0, 1fr);
  }
  .sc-list-items {
    max-height: 260px;
  }
  .sc-access-grid,
  .sc-adv-grid {
    grid-template-columns: minmax(0, 1fr);
  }
}
</style>
