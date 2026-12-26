<script setup lang="ts">
import { computed, reactive, ref } from 'vue'
import {
  ArrowDown,
  ArrowUp,
  Edit3,
  Eye,
  EyeOff,
  FileSpreadsheet,
  LayoutList,
  Lock,
  Plus,
  Search,
  Tag,
  Trash2,
  X,
} from 'lucide-vue-next'
import { CrmEmptyState } from '../../../shared/ui'
import { formatNowTimestamp, notifyToast, useCrmStore } from '../../../shared/crmSharedStore'
import type {
  CrmFieldConfig,
  FieldGroupCategory,
  FieldInputType,
  FieldTargetEntity,
} from '../adminTypes'
import { useAdminState } from '../useAdminState'
import { useModalEsc } from '../useModalEsc'

const props = defineProps<{
  entity?: FieldTargetEntity
}>()

const store = useCrmStore()
const { adminState, appendAuditLog, isCurrentUserAdmin, requireAdminAction } = useAdminState()

const internalEntity = ref<FieldTargetEntity>('company')
const activeEntity = computed<FieldTargetEntity>({
  get: () => props.entity || internalEntity.value,
  set: (v) => {
    internalEntity.value = v
  },
})
const sourceFilter = ref<'all' | 'preset' | 'custom'>('all')
const visibilityFilter = ref<'all' | 'shown' | 'hidden'>('all')
const keyword = ref('')

const inputTypeLabels: Record<FieldInputType, string> = {
  text: '单行文本',
  textarea: '多行长文本',
  select: '单选下拉字典',
  multiselect: '多选标签字典',
  number: '数值 / 吨数 / 金额',
  date: '日期选择',
  url: '网址链接',
  boolean: '是/否布尔开关',
}

const groupOptions: FieldGroupCategory[] = [
  '基础识别信息',
  '联系人与触达',
  '再生资源业务属性',
  '平台认证与会员',
  '跟进与风控状态',
  '自定义业务扩展',
]

const entityFields = computed(() =>
  adminState.fields
    .filter((f) => f.entity === activeEntity.value)
    .sort((a, b) => a.sortOrder - b.sortOrder)
)

const stats = computed(() => {
  const list = entityFields.value
  return {
    total: list.length,
    preset: list.filter((f) => f.isPreset).length,
    custom: list.filter((f) => !f.isPreset).length,
    visibleForm: list.filter((f) => f.visibleInForm).length,
    hiddenForm: list.filter((f) => !f.visibleInForm).length,
  }
})

const filteredFields = computed(() => {
  const q = keyword.value.trim().toLowerCase()
  return entityFields.value.filter((f) => {
    if (sourceFilter.value === 'preset' && !f.isPreset) return false
    if (sourceFilter.value === 'custom' && f.isPreset) return false
    if (visibilityFilter.value === 'shown' && !f.visibleInForm) return false
    if (visibilityFilter.value === 'hidden' && f.visibleInForm) return false
    if (!q) return true
    return (
      f.label.toLowerCase().includes(q) ||
      f.fieldKey.toLowerCase().includes(q) ||
      f.group.toLowerCase().includes(q) ||
      (f.options || []).some((o) => o.toLowerCase().includes(q))
    )
  })
})

const previewFormFields = computed(() =>
  entityFields.value.filter((f) => f.visibleInForm)
)

function toggleFormVisible(f: CrmFieldConfig) {
  if (!requireAdminAction('修改字段展示属性')) return
  if (f.coreLocked) {
    notifyToast(`核心主档字段「${f.label}」受跨模块契约锁定，不可隐藏！`, 'warning')
    return
  }
  f.visibleInForm = !f.visibleInForm
  let autoClearedRequired = false
  if (!f.visibleInForm && f.required) {
    f.required = false
    autoClearedRequired = true
  }
  f.updatedAt = formatNowTimestamp().slice(0, 10)
  appendAuditLog({
    actionCategory: '字段与字典设置',
    targetLabel: `${activeEntity.value === 'company' ? '06公司客户' : '05线索库'} · ${f.label}`,
    summary: `切换字段「${f.label} (${f.fieldKey})」表单录入状态为：${f.visibleInForm ? '展示' : '隐藏'}${autoClearedRequired ? '（已同步取消必填校验，防止隐藏字段阻塞表单提交）' : ''}`,
  })
  notifyToast(
    autoClearedRequired
      ? `字段「${f.label}」已设为隐藏，并自动取消必填校验（避免隐藏后无法提交表单）`
      : `字段「${f.label}」已设为表单${f.visibleInForm ? '展示' : '隐藏'}`
  )
}

function toggleTableVisible(f: CrmFieldConfig, event?: Event) {
  if (!requireAdminAction('修改字段列表列展示')) {
    if (event) (event.target as HTMLInputElement).checked = f.visibleInTable
    return
  }
  f.visibleInTable = !f.visibleInTable
  f.updatedAt = formatNowTimestamp().slice(0, 10)
}

function toggleRequired(f: CrmFieldConfig, event?: Event) {
  if (!requireAdminAction('修改字段必填校验')) {
    if (event) (event.target as HTMLInputElement).checked = f.required
    return
  }
  if (f.coreLocked) {
    if (event) (event.target as HTMLInputElement).checked = f.required
    notifyToast(`核心主档主键字段「${f.label}」必须保持必填`, 'warning')
    return
  }
  if (!f.required && !f.visibleInForm) {
    if (event) (event.target as HTMLInputElement).checked = false
    notifyToast(`字段「${f.label}」当前处于表单隐藏状态，请先开启「表单展示」再设为必填！`, 'warning')
    return
  }
  f.required = !f.required
  f.updatedAt = formatNowTimestamp().slice(0, 10)
}

function moveFieldOrder(f: CrmFieldConfig, dir: -1 | 1) {
  if (!requireAdminAction('调整字段顺序')) return
  // 先对当前主档全部字段按现有顺序归一化 1..N，防止相同 sortOrder 死锁
  const fullList = entityFields.value
  fullList.forEach((item, index) => {
    item.sortOrder = index + 1
  })
  // 在当前可见过滤结果中定位相邻项交换，保证筛选态下移动同样直观生效
  const visibleList = filteredFields.value
  const visIdx = visibleList.findIndex((x) => x.id === f.id)
  const targetVisIdx = visIdx + dir
  if (visIdx < 0 || targetVisIdx < 0 || targetVisIdx >= visibleList.length) return
  const neighbor = visibleList[targetVisIdx]
  const tmp = f.sortOrder
  f.sortOrder = neighbor.sortOrder
  neighbor.sortOrder = tmp
}

function removeCustomField(f: CrmFieldConfig) {
  if (!requireAdminAction('删除自定义字段')) return
  if (f.isPreset) {
    notifyToast('系统预设底层字段不可物理删除（可通过关闭“表单展示/列表展示”将其隐藏）', 'warning')
    return
  }
  adminState.fields = adminState.fields.filter((x) => x.id !== f.id)
  appendAuditLog({
    actionCategory: '字段与字典设置',
    riskLevel: 'sensitive',
    targetLabel: `${activeEntity.value === 'company' ? '06公司客户' : '05线索库'} · ${f.label}`,
    summary: `删除自定义扩展字段「${f.label} (${f.fieldKey})」`,
  })
  store.pushBusEvent(
    '07 平台管理',
    activeEntity.value === 'company' ? '06 公司客户' : '05 线索库',
    store.currentUser.value.name,
    `删除自定义字段「${f.label}」`
  )
  notifyToast(`已删除自定义字段「${f.label}」`, 'info')
}

// 新增 / 编辑字段弹窗（含字典项管理）
const showFieldModal = ref(false)
const editingFieldId = ref<string | null>(null)
const editingFieldObj = computed(() =>
  editingFieldId.value ? adminState.fields.find((x) => x.id === editingFieldId.value) || null : null
)
const fieldForm = reactive({
  label: '',
  fieldKey: '',
  group: '自定义业务扩展' as FieldGroupCategory,
  inputType: 'text' as FieldInputType,
  placeholder: '',
  required: false,
  visibleInForm: true,
  visibleInTable: true,
  optionsText: '',
})

function openCreateFieldModal() {
  if (!requireAdminAction('新增自定义字段')) return
  editingFieldId.value = null
  fieldForm.label = ''
  fieldForm.fieldKey = ''
  fieldForm.group = '自定义业务扩展'
  fieldForm.inputType = 'text'
  fieldForm.placeholder = '请输入填写提示说明'
  fieldForm.required = false
  fieldForm.visibleInForm = true
  fieldForm.visibleInTable = true
  fieldForm.optionsText = '选项A\n选项B'
  showFieldModal.value = true
}

function openEditFieldModal(f: CrmFieldConfig) {
  if (!requireAdminAction('编辑字段或标准字典')) return
  editingFieldId.value = f.id
  fieldForm.label = f.label
  fieldForm.fieldKey = f.fieldKey
  fieldForm.group = f.group
  fieldForm.inputType = f.inputType
  fieldForm.placeholder = f.placeholder
  fieldForm.required = f.required
  fieldForm.visibleInForm = f.visibleInForm
  fieldForm.visibleInTable = f.visibleInTable
  fieldForm.optionsText = (f.options || []).join('\n')
  showFieldModal.value = true
}

function saveFieldModal() {
  if (!requireAdminAction('保存字段与字典配置')) return
  if (!fieldForm.label.trim()) {
    notifyToast('请填写字段中文名称', 'warning')
    return
  }
  const existingTarget = editingFieldObj.value
  const effectiveInputType = existingTarget?.isPreset ? existingTarget.inputType : fieldForm.inputType
  const needsDict = effectiveInputType === 'select' || effectiveInputType === 'multiselect'
  const parsedOptions = needsDict
    ? fieldForm.optionsText
        .split(/\r?\n|,|，/)
        .map((s) => s.trim())
        .filter(Boolean)
    : undefined

  if (needsDict && (!parsedOptions || parsedOptions.length === 0)) {
    notifyToast('单选或多选字段请至少填写一个字典选项', 'warning')
    return
  }

  if (!fieldForm.visibleInForm && fieldForm.required) {
    notifyToast('隐藏字段不可同时设为必填，请取消勾选「设为必填」或开启「表单展示」', 'warning')
    return
  }

  const today = formatNowTimestamp().slice(0, 10)
  const targetModLabel = activeEntity.value === 'company' ? '06 公司客户' : '05 线索库'

  if (existingTarget) {
    existingTarget.label = fieldForm.label.trim()
    existingTarget.group = fieldForm.group
    if (!existingTarget.isPreset) {
      existingTarget.inputType = effectiveInputType
    }
    existingTarget.placeholder = fieldForm.placeholder.trim()
    if (!existingTarget.coreLocked) {
      existingTarget.required = fieldForm.required
      existingTarget.visibleInForm = fieldForm.visibleInForm
    }
    existingTarget.visibleInTable = fieldForm.visibleInTable
    existingTarget.options = needsDict ? parsedOptions : undefined
    existingTarget.updatedAt = today

    appendAuditLog({
      actionCategory: '字段与字典设置',
      targetLabel: `${targetModLabel} · ${existingTarget.label}`,
      summary: `更新${existingTarget.isPreset ? '预设字段字典/展示属性' : '自定义字段配置'}：${existingTarget.label}${needsDict ? `（共 ${parsedOptions?.length} 个字典项）` : ''}`,
    })
    store.pushBusEvent(
      '07 平台管理',
      targetModLabel,
      store.currentUser.value.name,
      `更新${targetModLabel}字段/字典「${existingTarget.label}」配置`
    )
    notifyToast(`已保存字段「${existingTarget.label}」配置！`)
  } else {
    const rawKey =
      fieldForm.fieldKey.trim().replace(/[^a-zA-Z0-9_]/g, '_') ||
      `custom_${activeEntity.value}_${Date.now().toString().slice(-4)}`
    const finalKey = rawKey.startsWith('custom_') ? rawKey : `custom_${rawKey}`
    if (entityFields.value.some((x) => x.fieldKey.toLowerCase() === finalKey.toLowerCase())) {
      notifyToast(`字段唯一编码「${finalKey}」已存在，请更换其他编码 Key！`, 'warning')
      return
    }
    const maxOrder = entityFields.value.reduce((m, x) => Math.max(m, x.sortOrder), 0)
    const created: CrmFieldConfig = {
      id: `fld-custom-${Date.now()}`,
      entity: activeEntity.value,
      fieldKey: finalKey,
      label: fieldForm.label.trim(),
      group: fieldForm.group,
      inputType: effectiveInputType,
      isPreset: false,
      visibleInForm: fieldForm.visibleInForm,
      visibleInTable: fieldForm.visibleInTable,
      required: fieldForm.required,
      placeholder: fieldForm.placeholder.trim() || `请填写${fieldForm.label.trim()}`,
      options: parsedOptions,
      sortOrder: maxOrder + 1,
      updatedAt: today,
    }
    adminState.fields.push(created)

    appendAuditLog({
      actionCategory: '字段与字典设置',
      riskLevel: 'sensitive',
      targetLabel: `${targetModLabel} · ${created.label}`,
      summary: `新增自定义业务字段「${created.label} (${created.fieldKey})」，类型：${inputTypeLabels[created.inputType]}`,
    })
    store.pushBusEvent(
      '07 平台管理',
      targetModLabel,
      store.currentUser.value.name,
      `为${targetModLabel}新增自定义字段「${created.label}」`
    )
    notifyToast(`已为【${targetModLabel}】新增自定义字段「${created.label}」！`)
  }

  showFieldModal.value = false
}

useModalEsc([
  () => {
    if (showFieldModal.value) {
      showFieldModal.value = false
      return true
    }
    return false
  },
])
</script>

<template>
  <div class="fields-container-root">
  <div class="fields-layout">
    <!-- 左侧主区：字段列表管理 -->
    <section class="crm-card fields-main-card">
      <div class="fm-top">
        <div v-if="!props.entity" class="entity-switcher">
          <button
            type="button"
            class="ent-btn"
            :class="{ active: activeEntity === 'company' }"
            @click="activeEntity = 'company'"
          >
            <FileSpreadsheet :size="15" />
            <span>06 公司客户字段（按企业主档）</span>
            <strong class="tabular-nums">
              {{ adminState.fields.filter((f) => f.entity === 'company').length }}
            </strong>
          </button>
          <button
            type="button"
            class="ent-btn"
            :class="{ active: activeEntity === 'lead' }"
            @click="activeEntity = 'lead'"
          >
            <LayoutList :size="15" />
            <span>05 线索库字段（按个人主档）</span>
            <strong class="tabular-nums">
              {{ adminState.fields.filter((f) => f.entity === 'lead').length }}
            </strong>
          </button>
        </div>
        <div v-else class="entity-fixed-heading">
          <strong>
            {{ activeEntity === 'company' ? '06 公司客户字段管理（企业主档预设 + 自定义字段）' : '05 线索库字段管理（个人主档预设 + 自定义字段）' }}
          </strong>
        </div>

        <button class="crm-btn crm-btn-primary" @click="openCreateFieldModal">
          <Plus :size="15" />
          新增自定义字段
        </button>
      </div>

      <div class="fm-summary-bar tabular-nums">
        <span>总字段：<strong>{{ stats.total }}</strong></span>
        <span>系统预设字段：<strong>{{ stats.preset }}</strong>（支持字典扩展/展示隐藏，禁止物理删除）</span>
        <span>自定义扩展字段：<strong class="brand-num">{{ stats.custom }}</strong>（支持新增/编辑/隐藏/删除）</span>
        <span>当前表单展示：<strong>{{ stats.visibleForm }}</strong> 项 · 已隐藏：<strong>{{ stats.hiddenForm }}</strong> 项</span>
      </div>

      <div class="fm-filters">
        <div class="search-wrap">
          <Search :size="15" class="s-icon" />
          <input
            v-model="keyword"
            class="crm-input s-input"
            placeholder="搜索字段名称、编码 key、分组或来源/展会字典项..."
          />
        </div>
        <select v-model="sourceFilter" class="crm-select">
          <option value="all">全部字段属性（预设 + 自定义）</option>
          <option value="preset">仅系统预设字段</option>
          <option value="custom">仅自定义扩展字段</option>
        </select>
        <select v-model="visibilityFilter" class="crm-select">
          <option value="all">全部展示状态</option>
          <option value="shown">表单展示中</option>
          <option value="hidden">已隐藏字段</option>
        </select>
      </div>

      <div v-if="filteredFields.length" class="crm-table-wrap">
        <table class="crm-table">
          <thead>
            <tr>
              <th>排序</th>
              <th>字段名称 / 唯一标识</th>
              <th>属性分类 & 控件类型</th>
              <th>标准字典项预览</th>
              <th>表单展示</th>
              <th>列表列展示</th>
              <th>是否必填</th>
              <th>操作</th>
            </tr>
          </thead>
          <tbody>
            <tr
              v-for="fld in filteredFields"
              :key="fld.id"
              :class="{ 'is-hidden-row': !fld.visibleInForm }"
            >
              <td>
                <div class="sort-btns">
                  <button type="button" title="上移" @click="moveFieldOrder(fld, -1)">
                    <ArrowUp :size="13" />
                  </button>
                  <button type="button" title="下移" @click="moveFieldOrder(fld, 1)">
                    <ArrowDown :size="13" />
                  </button>
                </div>
              </td>

              <td>
                <div class="fld-title-line">
                  <strong>{{ fld.label }}</strong>
                  <span v-if="fld.coreLocked" class="crm-badge crm-badge-neutral" title="底层契约主键锁定">
                    <Lock :size="11" />
                    主档核心
                  </span>
                </div>
                <code class="fld-key">{{ fld.fieldKey }}</code>
              </td>

              <td>
                <div class="badge-pair">
                  <span
                    class="crm-badge"
                    :class="fld.isPreset ? 'crm-badge-info' : 'crm-badge-brand'"
                  >
                    {{ fld.isPreset ? '系统预设' : '自定义字段' }}
                  </span>
                  <span class="type-text">{{ inputTypeLabels[fld.inputType] }}</span>
                </div>
                <div class="sub-group">{{ fld.group }}</div>
              </td>

              <td>
                <div v-if="fld.options && fld.options.length" class="dict-tags">
                  <span
                    v-for="opt in fld.options.slice(0, 3)"
                    :key="opt"
                    class="dict-chip"
                  >
                    {{ opt }}
                  </span>
                  <button
                    v-if="fld.options.length > 3"
                    type="button"
                    class="dict-more"
                    @click="openEditFieldModal(fld)"
                  >
                    +{{ fld.options.length - 3 }} 项字典
                  </button>
                </div>
                <span v-else class="muted-dash">—</span>
              </td>

              <td>
                <button
                  type="button"
                  class="vis-btn"
                  :class="fld.visibleInForm ? 'on' : 'off'"
                  :disabled="fld.coreLocked"
                  @click="toggleFormVisible(fld)"
                >
                  <component :is="fld.visibleInForm ? Eye : EyeOff" :size="13" />
                  {{ fld.visibleInForm ? '展示' : '已隐藏' }}
                </button>
              </td>

              <td>
                <input
                  type="checkbox"
                  :checked="fld.visibleInTable"
                  :disabled="!isCurrentUserAdmin()"
                  @change="toggleTableVisible(fld, $event)"
                />
              </td>

              <td>
                <input
                  type="checkbox"
                  :checked="fld.required"
                  :disabled="fld.coreLocked || !fld.visibleInForm || !isCurrentUserAdmin()"
                  :title="!fld.visibleInForm ? '表单隐藏字段不可设为必填' : undefined"
                  @change="toggleRequired(fld, $event)"
                />
              </td>

              <td>
                <div class="row-actions">
                  <button
                    class="crm-btn crm-btn-outline crm-btn-sm"
                    :title="fld.options ? '编辑字段与标准字典选项' : '编辑字段'"
                    @click="openEditFieldModal(fld)"
                  >
                    <component :is="fld.options ? Tag : Edit3" :size="13" />
                    {{ fld.options ? '维护字典' : '编辑' }}
                  </button>
                  <button
                    v-if="!fld.isPreset"
                    class="crm-btn crm-btn-danger crm-btn-sm"
                    title="删除自定义字段"
                    @click="removeCustomField(fld)"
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
        title="未找到匹配的字段配置"
        description="可切换筛选条件或点击右上角新增自定义业务扩展字段。"
      />
    </section>

    <!-- 右侧侧栏：录入表单实时预览 -->
    <aside class="crm-card form-preview-panel">
      <div class="fp-head">
        <h3>
          {{ activeEntity === 'company' ? '06 公司客户建档表单预览' : '05 线索录入表单预览' }}
        </h3>
        <p>实时同步左侧展示/隐藏、排序、必填星号与标准下拉字典配置效果</p>
      </div>

      <div class="fp-fields">
        <div v-for="pf in previewFormFields" :key="pf.id" class="fp-item">
          <div class="fp-label">
            <span>
              {{ pf.label }}
              <em v-if="pf.required" class="req-star">*</em>
            </span>
            <span v-if="!pf.isPreset" class="custom-dot">自定义</span>
          </div>

          <select
            v-if="pf.inputType === 'select' || pf.inputType === 'multiselect'"
            class="crm-select"
          >
            <option value="">{{ pf.placeholder || '请选择...' }}</option>
            <option v-for="opt in pf.options || []" :key="opt" :value="opt">{{ opt }}</option>
          </select>

          <textarea
            v-else-if="pf.inputType === 'textarea'"
            rows="2"
            class="crm-textarea"
            :placeholder="pf.placeholder"
          />

          <label v-else-if="pf.inputType === 'boolean'" class="bool-preview">
            <input type="checkbox" />
            <span>{{ pf.placeholder || '开启此标记' }}</span>
          </label>

          <input
            v-else
            :type="pf.inputType === 'number' ? 'number' : pf.inputType === 'date' ? 'date' : 'text'"
            class="crm-input"
            :placeholder="pf.placeholder"
          />
        </div>
      </div>
    </aside>

    <!-- 新增 / 编辑字段与字典弹窗 -->
    <div v-if="showFieldModal" class="modal-backdrop" @click.self="showFieldModal = false">
      <div class="crm-card modal-card" role="dialog" aria-modal="true" aria-label="字段与字典配置">
        <button class="crm-btn crm-btn-outline crm-btn-sm close-modal" aria-label="关闭弹窗" @click="showFieldModal = false">
          <X :size="14" />
        </button>
        <div class="modal-head">
          <h3>
            {{
              editingFieldId
                ? '编辑字段展示属性与标准字典选项'
                : `新增【${activeEntity === 'company' ? '06 公司客户' : '05 线索库'}】自定义字段`
            }}
          </h3>
          <p>支持配置首次来源、国际展会场次、主营废料品类等标准下拉字典，确保 7 人团队录入口径一致。</p>
        </div>

        <div class="modal-body form-grid-2">
          <label class="field-item">
            <span>字段显示名称 *</span>
            <input v-model="fieldForm.label" class="crm-input" placeholder="如：常用目的港 / 信用证账期" />
          </label>

          <label class="field-item">
            <span>字段唯一编码 Key</span>
            <input
              v-model="fieldForm.fieldKey"
              class="crm-input"
              :disabled="Boolean(editingFieldId)"
              placeholder="留空自动生成 custom_xxx"
            />
          </label>

          <label class="field-item">
            <span>所属业务分组</span>
            <select v-model="fieldForm.group" class="crm-select">
              <option v-for="g in groupOptions" :key="g" :value="g">{{ g }}</option>
            </select>
          </label>

          <label class="field-item">
            <span>字段控件类型{{ editingFieldObj?.isPreset ? '（系统预设类型锁定）' : '' }}</span>
            <select
              v-model="fieldForm.inputType"
              class="crm-select"
              :disabled="Boolean(editingFieldObj?.isPreset)"
            >
              <option v-for="(label, k) in inputTypeLabels" :key="k" :value="k">
                {{ label }}
              </option>
            </select>
          </label>

          <label class="field-item full-span">
            <span>填写引导提示语 (Placeholder)</span>
            <input v-model="fieldForm.placeholder" class="crm-input" />
          </label>

          <label
            v-if="
              (editingFieldObj?.isPreset ? editingFieldObj.inputType : fieldForm.inputType) === 'select' ||
              (editingFieldObj?.isPreset ? editingFieldObj.inputType : fieldForm.inputType) === 'multiselect'
            "
            class="field-item full-span"
          >
            <span>下拉标准字典选项（每行一个选项，如展会名称、来源渠道、废料规格） *</span>
            <textarea
              v-model="fieldForm.optionsText"
              rows="5"
              class="crm-textarea"
              placeholder="每行输入一个标准选项"
            />
          </label>

          <div class="field-item full-span check-inline-bar">
            <label>
              <input
                v-model="fieldForm.visibleInForm"
                type="checkbox"
                :disabled="Boolean(editingFieldObj?.coreLocked)"
                @change="() => { if (!fieldForm.visibleInForm) fieldForm.required = false }"
              />
              在新建/编辑表单中展示
            </label>
            <label><input v-model="fieldForm.visibleInTable" type="checkbox" /> 在列表视图列中展示</label>
            <label>
              <input
                v-model="fieldForm.required"
                type="checkbox"
                :disabled="Boolean(editingFieldObj?.coreLocked) || !fieldForm.visibleInForm"
              />
              设为必填校验字段{{ !fieldForm.visibleInForm ? '（隐藏态不可必填）' : '' }}
            </label>
          </div>
        </div>

        <div class="modal-foot">
          <button class="crm-btn crm-btn-outline" @click="showFieldModal = false">取消</button>
          <button class="crm-btn crm-btn-primary" @click="saveFieldModal">保存字段配置</button>
        </div>
      </div>
    </div>
  </div>
  </div>
</template>

<style scoped>
.fields-container-root {
  container-type: inline-size;
}

.fields-layout {
  display: grid;
  grid-template-columns: minmax(0, 1fr) 296px;
  gap: 16px;
  align-items: start;
}

.fields-main-card {
  padding: 20px 22px;
}

.fm-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  flex-wrap: wrap;
}

.entity-fixed-heading strong {
  font-size: 15px;
  color: var(--crm-ink);
}

.entity-switcher {
  display: flex;
  gap: 8px;
  flex-wrap: wrap;
}

.ent-btn {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  padding: 9px 14px;
  border-radius: 9px;
  border: 1px solid var(--crm-border-strong);
  background: #fff;
  font-size: 13px;
  font-weight: 500;
}

.ent-btn strong {
  padding: 1px 7px;
  border-radius: 99px;
  background: var(--crm-bg-hover);
  font-size: 12px;
}

.ent-btn.active {
  border-color: var(--crm-brand);
  background: var(--crm-brand-soft);
  color: var(--crm-brand-active);
}

.ent-btn.active strong {
  background: var(--crm-brand);
  color: #fff;
}

.fm-summary-bar {
  margin: 14px 0;
  padding: 10px 14px;
  border-radius: 8px;
  background: var(--crm-bg-subtle);
  border: 1px solid var(--crm-divider);
  display: flex;
  flex-wrap: wrap;
  gap: 16px;
  font-size: 12.5px;
  color: var(--crm-text-secondary);
}

.brand-num {
  color: var(--crm-brand);
}

.fm-filters {
  display: flex;
  gap: 10px;
  flex-wrap: wrap;
  margin-bottom: 14px;
}

.search-wrap {
  position: relative;
  flex: 1;
  min-width: 220px;
}

.s-icon {
  position: absolute;
  left: 11px;
  top: 50%;
  transform: translateY(-50%);
  color: var(--crm-text-subtle);
}

.s-input {
  width: 100%;
  padding-left: 34px;
}

.is-hidden-row {
  opacity: 0.62;
  background: var(--crm-bg-subtle);
}

.sort-btns {
  display: flex;
  flex-direction: column;
  gap: 3px;
}

.sort-btns button {
  width: 24px;
  height: 22px;
  display: grid;
  place-items: center;
  border-radius: 4px;
  border: 1px solid var(--crm-border);
  background: #fff;
  color: var(--crm-text-secondary);
}

.sort-btns button:hover {
  border-color: var(--crm-brand);
  color: var(--crm-brand);
}

.fld-title-line {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
}

.fld-key {
  font-family: var(--crm-font-mono);
  font-size: 11.5px;
  color: var(--crm-text-muted);
}

.badge-pair {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
}

.type-text {
  font-size: 12px;
  color: var(--crm-ink);
  font-weight: 500;
}

.sub-group {
  margin-top: 3px;
  font-size: 11.5px;
  color: var(--crm-text-muted);
}

.dict-tags {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
  max-width: 240px;
}

.dict-chip {
  font-size: 11px;
  padding: 2px 6px;
  border-radius: 5px;
  background: var(--crm-bg-subtle);
  border: 1px solid var(--crm-border);
  color: var(--crm-text-secondary);
}

.dict-more {
  font-size: 11px;
  padding: 2px 6px;
  border-radius: 5px;
  border: 1px dashed var(--crm-brand-border);
  background: var(--crm-brand-soft);
  color: var(--crm-brand-active);
}

.muted-dash {
  color: var(--crm-text-subtle);
}

.vis-btn {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 4px 9px;
  border-radius: 6px;
  font-size: 12px;
  font-weight: 500;
  border: 1px solid transparent;
}

.vis-btn.on {
  background: var(--crm-teal-soft);
  border-color: var(--crm-teal-border);
  color: var(--crm-teal);
}

.vis-btn.off {
  background: var(--crm-bg-hover);
  color: var(--crm-text-muted);
}

.row-actions {
  display: flex;
  gap: 6px;
}

/* 右侧表单实时预览 */
.form-preview-panel {
  padding: 18px;
  position: sticky;
  top: 78px;
}

.fp-head {
  padding-bottom: 12px;
  border-bottom: 1px solid var(--crm-divider);
}

.fp-head h3 {
  font-size: 14.5px;
  color: var(--crm-ink);
}

.fp-head p {
  margin-top: 4px;
  font-size: 12px;
  color: var(--crm-text-muted);
}

.fp-fields {
  margin-top: 14px;
  display: flex;
  flex-direction: column;
  gap: 11px;
  max-height: 620px;
  overflow-y: auto;
  padding-right: 4px;
}

.fp-item {
  display: flex;
  flex-direction: column;
  gap: 5px;
}

.fp-label {
  display: flex;
  align-items: center;
  justify-content: space-between;
  font-size: 12.5px;
  font-weight: 500;
  color: var(--crm-ink);
}

.req-star {
  color: var(--crm-danger);
  font-style: normal;
  margin-left: 2px;
}

.custom-dot {
  font-size: 10.5px;
  padding: 1px 6px;
  border-radius: 4px;
  background: var(--crm-brand-soft);
  color: var(--crm-brand-active);
}

.bool-preview {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  font-size: 12.5px;
  color: var(--crm-text-secondary);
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

.check-inline-bar {
  flex-direction: row;
  flex-wrap: wrap;
  gap: 18px;
  padding-top: 6px;
}

.check-inline-bar label {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  color: var(--crm-ink);
  cursor: pointer;
}

.modal-foot {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
}

@container (max-width: 960px) {
  .fields-layout {
    grid-template-columns: minmax(0, 1fr);
  }
  .form-preview-panel {
    position: static;
  }
}

@media (max-width: 1180px) {
  .fields-layout {
    grid-template-columns: minmax(0, 1fr);
  }
  .form-preview-panel {
    position: static;
  }
}

@media (max-width: 720px) {
  .form-grid-2 {
    grid-template-columns: minmax(0, 1fr);
  }
}
</style>
