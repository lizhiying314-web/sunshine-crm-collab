<script setup lang="ts">
import { computed, reactive, ref } from 'vue'
import { AlertTriangle, ArrowRightLeft, Building2, CheckCircle2, Plus, X } from 'lucide-vue-next'
import type { SharedLeadSummary } from '../../../shared/types'
import { useCrmStore } from '../../../shared/crmSharedStore'
import { useLeadsModuleStore } from '../leadLocalStore'

const props = defineProps<{
  lead: SharedLeadSummary
}>()

const emit = defineEmits<{
  close: []
  converted: [companyId: string]
}>()

const crm = useCrmStore()
const leadsStore = useLeadsModuleStore()

const profile = computed(() => leadsStore.getLeadProfile(props.lead))
const openTasks = computed(() =>
  crm.state.tasks.filter(
    (t) => t.targetType === 'lead' && t.targetId === props.lead.id && t.status !== 'completed'
  )
)

// 转化前企业查重：按公司名称模糊匹配已有公司
const matchedCompanies = computed(() => {
  const q = props.lead.companyName.trim().toLowerCase()
  const tokens = q.split(/\s+/).filter((t) => t.length >= 3)
  return crm.state.companies.filter((c) => {
    const cname = c.name.toLowerCase()
    if (cname === q || cname.includes(q) || q.includes(cname)) return true
    return tokens.some((tk) => cname.includes(tk))
  })
})

const mode = ref<'existing' | 'new'>(matchedCompanies.value.length > 0 ? 'existing' : 'new')
const selectedCompanyId = ref<string>(matchedCompanies.value[0]?.id || '')
const companySearchQuery = ref('')
const setAsPrimary = ref(false)

const filteredCompanies = computed(() => {
  const q = companySearchQuery.value.trim().toLowerCase()
  if (!q) return crm.state.companies
  return crm.state.companies.filter(
    (c) =>
      c.name.toLowerCase().includes(q) ||
      c.companyCode.toLowerCase().includes(q) ||
      c.country.toLowerCase().includes(q)
  )
})

const newCompanyForm = reactive({
  name: props.lead.companyName,
  country: props.lead.country,
  city: profile.value.city === '-' ? '' : profile.value.city,
  companyType: '采购商 (Buyer)' as '采购商 (Buyer)' | '供应商 (Supplier)' | '贸易商 (Trader)' | '拆解加工厂 (Yard)',
  website: '',
})

const selectedExistingCompany = computed(() =>
  crm.state.companies.find((c) => c.id === selectedCompanyId.value)
)

function handleConfirm() {
  const companyId = leadsStore.convertLeadToCompany({
    leadId: props.lead.id,
    mode: mode.value,
    existingCompanyId: mode.value === 'existing' ? selectedCompanyId.value : undefined,
    newCompanyPayload: mode.value === 'new' ? { ...newCompanyForm } : undefined,
    setAsPrimary: setAsPrimary.value,
  })
  if (companyId) {
    emit('converted', companyId)
  }
}
</script>

<template>
  <div class="lcm-backdrop" @click.self="emit('close')">
    <div class="lcm-modal crm-card">
      <header class="lcm-head">
        <div>
          <h3>转为公司客户（查重 & 完整继承历史）</h3>
          <p>
            线索 <strong>{{ lead.name }}</strong>（<code>{{ lead.leadCode }}</code>）·
            原公司名：{{ lead.companyName }}
          </p>
        </div>
        <button class="crm-btn crm-btn-outline crm-btn-sm" @click="emit('close')">
          <X :size="15" />
        </button>
      </header>

      <div class="lcm-body">
        <!-- 查重结果提示 -->
        <div class="lcm-dedup-box" :class="matchedCompanies.length ? 'found' : 'clean'">
          <div class="lcm-dedup-title">
            <AlertTriangle v-if="matchedCompanies.length" :size="16" />
            <CheckCircle2 v-else :size="16" />
            <strong v-if="matchedCompanies.length">
              查重命中 {{ matchedCompanies.length }} 家疑似已有公司档案，建议优先关联已有公司避免重复建档
            </strong>
            <strong v-else>
              查重未发现同名公司档案，可新建公司销售档案（企业未认证亦可先建档）
            </strong>
          </div>
          <div v-if="matchedCompanies.length" class="lcm-match-list">
            <span
              v-for="mc in matchedCompanies"
              :key="mc.id"
              class="crm-badge"
              :class="mc.isBlacklisted ? 'crm-badge-danger' : 'crm-badge-warning'"
            >
              {{ mc.name }} ({{ mc.companyCode }}) · {{ mc.ownerName || '公海' }}
              <template v-if="mc.isBlacklisted"> · [黑名单禁联]</template>
            </span>
          </div>
        </div>

        <!-- 转化模式切换 -->
        <div class="lcm-mode-tabs">
          <button
            class="lcm-mode-btn"
            :class="{ active: mode === 'existing' }"
            @click="mode = 'existing'"
          >
            <Building2 :size="15" />
            加入已有公司（新增任职联系人）
          </button>
          <button
            class="lcm-mode-btn"
            :class="{ active: mode === 'new' }"
            @click="mode = 'new'"
          >
            <Plus :size="15" />
            新建公司销售档案（认证状态单列）
          </button>
        </div>

        <!-- 加入已有公司 -->
        <div v-if="mode === 'existing'" class="lcm-panel">
          <label class="lcm-label">搜索并选择目标公司客户 *</label>
          <input
            v-model="companySearchQuery"
            class="crm-input lcm-full"
            placeholder="输入公司名称、编号或国家快速筛选..."
          />
          <select v-model="selectedCompanyId" class="crm-select lcm-full">
            <option value="" disabled>请选择要关联的目标公司...</option>
            <option
              v-for="c in filteredCompanies"
              :key="c.id"
              :value="c.id"
            >
              {{ c.name }} ({{ c.country }} · {{ c.companyCode }}){{ c.isBlacklisted ? ' [黑名单禁联]' : '' }}
            </option>
          </select>

          <div v-if="selectedExistingCompany?.isBlacklisted" class="lcm-blacklist-warn">
            <AlertTriangle :size="14" />
            <span>所选公司处于「黑名单整企禁联」状态，系统将拦截转化操作。</span>
          </div>

          <label class="lcm-checkbox">
            <input v-model="setAsPrimary" type="checkbox" />
            <span>将该线索设为此公司的「主联系人」</span>
          </label>
        </div>

        <!-- 新建公司 -->
        <div v-else class="lcm-panel lcm-grid">
          <div>
            <label class="lcm-label">公司名称 *</label>
            <input v-model="newCompanyForm.name" class="crm-input lcm-full" />
          </div>
          <div>
            <label class="lcm-label">国家 / 地区 *</label>
            <input v-model="newCompanyForm.country" class="crm-input lcm-full" />
          </div>
          <div>
            <label class="lcm-label">城市</label>
            <input v-model="newCompanyForm.city" class="crm-input lcm-full" placeholder="如 Houston, TX" />
          </div>
          <div>
            <label class="lcm-label">企业角色类型</label>
            <select v-model="newCompanyForm.companyType" class="crm-select lcm-full">
              <option value="采购商 (Buyer)">采购商 (Buyer)</option>
              <option value="供应商 (Supplier)">供应商 (Supplier)</option>
              <option value="贸易商 (Trader)">贸易商 (Trader)</option>
              <option value="拆解加工厂 (Yard)">拆解加工厂 (Yard)</option>
            </select>
          </div>
          <div class="lcm-col-2">
            <label class="lcm-label">公司官网（可选）</label>
            <input v-model="newCompanyForm.website" class="crm-input lcm-full" placeholder="https://..." />
          </div>
          <div class="lcm-col-2 lcm-note">
            新建销售档案默认认证状态为「未提交 (unsubmitted)」，与现有平台认证审核解耦。
          </div>
        </div>

        <!-- 完整继承清单 -->
        <div class="lcm-inherit-box">
          <h4>转化后自动完整继承以下历史数据：</h4>
          <ul>
            <li>保留原线索编号 <code>{{ lead.leadCode }}</code> 用于全链路溯源（线索仍留在「所有线索」中）</li>
            <li>迁移 <strong>{{ profile.timelines.length }}</strong> 条历史跟进、邮件与即时聊天记录至公司时间线</li>
            <li>迁移 <strong>{{ openTasks.length }}</strong> 条未结回访日程至公司名下，完整保留原约定日期</li>
          </ul>
        </div>
      </div>

      <footer class="lcm-foot">
        <button class="crm-btn crm-btn-outline" @click="emit('close')">取消</button>
        <button
          class="crm-btn crm-btn-primary"
          :disabled="(mode === 'existing' && (!selectedCompanyId || selectedExistingCompany?.isBlacklisted)) || (mode === 'new' && !newCompanyForm.name.trim())"
          @click="handleConfirm"
        >
          <ArrowRightLeft :size="15" />
          确认转化为公司客户
        </button>
      </footer>
    </div>
  </div>
</template>

<style scoped>
.lcm-backdrop {
  position: fixed;
  inset: 0;
  z-index: 95;
  background: rgba(15, 23, 42, 0.48);
  display: grid;
  place-items: center;
  padding: 20px;
}

.lcm-modal {
  width: min(640px, 100%);
  max-height: 90vh;
  display: flex;
  flex-direction: column;
  overflow: hidden;
}

.lcm-head {
  padding: 18px 22px;
  border-bottom: 1px solid var(--crm-border);
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
}

.lcm-head h3 {
  font-size: 16px;
  font-weight: 650;
  color: var(--crm-ink);
}

.lcm-head p {
  margin-top: 4px;
  font-size: 13px;
  color: var(--crm-text-secondary);
}

.lcm-body {
  padding: 18px 22px;
  overflow-y: auto;
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.lcm-dedup-box {
  padding: 12px 14px;
  border-radius: var(--crm-radius-md);
  border: 1px solid var(--crm-border);
}

.lcm-dedup-box.found {
  background: var(--crm-warning-soft);
  border-color: #FCD34D;
  color: #92400E;
}

.lcm-dedup-box.clean {
  background: var(--crm-teal-soft);
  border-color: var(--crm-teal-border);
  color: var(--crm-teal);
}

.lcm-dedup-title {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 13px;
}

.lcm-match-list {
  margin-top: 8px;
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.lcm-mode-tabs {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 10px;
}

.lcm-mode-btn {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  padding: 10px 12px;
  border-radius: var(--crm-radius-md);
  border: 1px solid var(--crm-border-strong);
  background: #fff;
  font-size: 13px;
  font-weight: 500;
  color: var(--crm-text-secondary);
}

.lcm-mode-btn.active {
  border-color: var(--crm-brand);
  background: var(--crm-brand-soft);
  color: var(--crm-brand-active);
  font-weight: 600;
}

.lcm-panel {
  padding: 14px;
  background: var(--crm-bg-subtle);
  border: 1px solid var(--crm-border);
  border-radius: var(--crm-radius-md);
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.lcm-grid {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 12px;
}

.lcm-col-2 {
  grid-column: span 2;
}

.lcm-label {
  display: block;
  font-size: 12px;
  font-weight: 500;
  color: var(--crm-text-secondary);
  margin-bottom: 4px;
}

.lcm-full {
  width: 100%;
}

.lcm-checkbox {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 13px;
  color: var(--crm-text);
}

.lcm-blacklist-warn {
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 12px;
  color: var(--crm-danger);
}

.lcm-note {
  font-size: 12px;
  color: var(--crm-text-muted);
}

.lcm-inherit-box {
  padding: 12px 14px;
  border-radius: var(--crm-radius-md);
  border: 1px dashed var(--crm-brand-border);
  background: #FFFBF7;
}

.lcm-inherit-box h4 {
  font-size: 13px;
  font-weight: 600;
  color: var(--crm-ink);
  margin-bottom: 6px;
}

.lcm-inherit-box ul {
  margin: 0;
  padding-left: 18px;
  font-size: 12.5px;
  color: var(--crm-text-secondary);
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.lcm-foot {
  padding: 14px 22px;
  border-top: 1px solid var(--crm-border);
  display: flex;
  justify-content: flex-end;
  gap: 10px;
  background: var(--crm-bg-subtle);
}
</style>
