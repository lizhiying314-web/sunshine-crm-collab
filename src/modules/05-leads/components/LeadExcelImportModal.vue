<script setup lang="ts">
import { computed, ref } from 'vue'
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  ShieldAlert,
  Upload,
  X,
} from 'lucide-vue-next'
import { notifyToast, useCrmStore } from '../../../shared/crmSharedStore'
import {
  downloadLeadExcelTemplate,
  parseLeadExcelFile,
  type ExcelLeadImportRow,
} from '../leadExcelUtils'
import { useLeadsModuleStore } from '../leadLocalStore'

const emit = defineEmits<{
  close: []
  imported: [count: number]
}>()

const crm = useCrmStore()
const leadsStore = useLeadsModuleStore()

const fileInputRef = ref<HTMLInputElement | null>(null)
const isDragging = ref(false)
const parsing = ref(false)
const parseError = ref('')
const fileName = ref('')
const rawRows = ref<ExcelLeadImportRow[]>([])
const assignToMe = ref(true)
const skipDuplicates = ref(true)

type RowStatus = 'new' | 'duplicate' | 'blacklisted' | 'invalid'

interface EvaluatedRow {
  row: ExcelLeadImportRow
  status: RowStatus
  reason: string
}

const evaluatedRows = computed<EvaluatedRow[]>(() => {
  const existingEmails = new Set(
    crm.state.leads
      .map((l) => leadsStore.getLeadProfile(l).email.trim().toLowerCase())
      .filter(Boolean)
  )
  const existingPersonKeys = new Set(
    crm.state.leads.map(
      (l) => `${l.name.trim().toLowerCase()}|${l.companyName.trim().toLowerCase()}`
    )
  )
  const seenEmailsInFile = new Set<string>()
  const seenPersonInFile = new Set<string>()

  return rawRows.value.map((row) => {
    if (!row.name.trim() || !row.companyName.trim()) {
      return { row, status: 'invalid', reason: '缺少必填项（联系人姓名或所属公司）' }
    }
    if (leadsStore.isCompanyBlacklisted(row.companyName)) {
      return { row, status: 'blacklisted', reason: '命中黑名单整企禁联，已自动拦截' }
    }

    const emailLower = row.email.trim().toLowerCase()
    const personKey = `${row.name.trim().toLowerCase()}|${row.companyName.trim().toLowerCase()}`

    if (emailLower && existingEmails.has(emailLower)) {
      return { row, status: 'duplicate', reason: `邮箱 ${row.email} 已存在于线索库` }
    }
    if (existingPersonKeys.has(personKey)) {
      return { row, status: 'duplicate', reason: '线索库已存在同名同公司联系人' }
    }
    if (emailLower && seenEmailsInFile.has(emailLower)) {
      return { row, status: 'duplicate', reason: '导入文件内存在重复邮箱' }
    }
    if (seenPersonInFile.has(personKey)) {
      return { row, status: 'duplicate', reason: '导入文件内存在重复姓名+公司' }
    }

    if (emailLower) seenEmailsInFile.add(emailLower)
    seenPersonInFile.add(personKey)
    return { row, status: 'new', reason: '校验通过，可新增入库' }
  })
})

const summary = computed(() => {
  let newCount = 0
  let dupCount = 0
  let blackCount = 0
  let invalidCount = 0
  for (const item of evaluatedRows.value) {
    if (item.status === 'new') newCount++
    else if (item.status === 'duplicate') dupCount++
    else if (item.status === 'blacklisted') blackCount++
    else invalidCount++
  }
  const importable = skipDuplicates.value ? newCount : newCount + dupCount
  return { total: evaluatedRows.value.length, newCount, dupCount, blackCount, invalidCount, importable }
})

async function handleFile(file: File) {
  parseError.value = ''
  parsing.value = true
  fileName.value = file.name
  try {
    rawRows.value = await parseLeadExcelFile(file)
  } catch (err: any) {
    rawRows.value = []
    parseError.value = err?.message || '解析 Excel 文件失败，请检查文件格式'
  } finally {
    parsing.value = false
  }
}

function onFileInputChange(e: Event) {
  const input = e.target as HTMLInputElement
  const file = input.files?.[0]
  if (file) void handleFile(file)
  input.value = ''
}

function onDrop(e: DragEvent) {
  isDragging.value = false
  const file = e.dataTransfer?.files?.[0]
  if (file) void handleFile(file)
}

function handleDownloadTemplate() {
  downloadLeadExcelTemplate()
  notifyToast('已下载标准线索导入模板「SUNSHINE_线索批量导入模板.xlsx」！', 'info')
}

function handleConfirmImport() {
  const rowsToImport = evaluatedRows.value
    .filter((item) => item.status === 'new' || (!skipDuplicates.value && item.status === 'duplicate'))
    .map((item) => item.row)

  if (rowsToImport.length === 0) {
    notifyToast('没有可导入的有效线索行', 'warning')
    return
  }

  const count = leadsStore.batchImportLeads(rowsToImport, {
    assignToMe: assignToMe.value,
    fileName: fileName.value || 'Excel 批量导入',
  })
  emit('imported', count)
}
</script>

<template>
  <div class="leim-backdrop" @click.self="emit('close')">
    <div class="leim-modal crm-card">
      <header class="leim-head">
        <div>
          <h3><FileSpreadsheet :size="17" /> Excel 批量导入线索（含查重与禁联拦截）</h3>
          <p>支持导入标准 .xlsx（Excel / WPS）与 .csv 表格，自动按邮箱/姓名+公司查重并拦截黑名单禁联企业</p>
        </div>
        <button class="crm-btn crm-btn-outline crm-btn-sm" @click="emit('close')">
          <X :size="15" />
        </button>
      </header>

      <div class="leim-body">
        <!-- 第 1 步：下载模板与上传文件 -->
        <div class="leim-step-bar">
          <div>
            <strong>第 1 步：下载标准导入模板</strong>
            <span>模板内置 19 个标准字段与 2 条示例数据（带 * 为必填项）</span>
          </div>
          <button class="crm-btn crm-btn-soft crm-btn-sm" @click="handleDownloadTemplate">
            <Download :size="14" />
            下载 Excel 模板 (.xlsx)
          </button>
        </div>

        <div
          class="leim-dropzone"
          :class="{ dragging: isDragging }"
          @dragover.prevent="isDragging = true"
          @dragleave.prevent="isDragging = false"
          @drop.prevent="onDrop"
          @click="fileInputRef?.click()"
        >
          <input
            ref="fileInputRef"
            type="file"
            accept=".xlsx,.csv"
            style="display: none;"
            @change="onFileInputChange"
          />
          <Upload :size="22" class="leim-upload-icon" />
          <p v-if="parsing">正在解析表格数据...</p>
          <p v-else-if="fileName">
            已选择文件：<strong>{{ fileName }}</strong>（点击或拖拽其他文件可重新解析）
          </p>
          <p v-else>
            <strong>点击选择 Excel 文件</strong> 或将 <code>.xlsx</code> / <code>.csv</code> 拖拽到此处
          </p>
          <span class="leim-drop-hint">第 1 行为表头，第 2 行起为线索数据；支持展会名片汇总表与历史合规采购表格</span>
        </div>

        <div v-if="parseError" class="leim-error">
          <AlertTriangle :size="15" />
          <span>{{ parseError }}</span>
        </div>

        <!-- 第 2 步：导入前查重与校验报告 -->
        <template v-if="evaluatedRows.length > 0">
          <div class="leim-stats">
            <div class="leim-stat">
              <span>总解析行数</span>
              <strong>{{ summary.total }} 行</strong>
            </div>
            <div class="leim-stat teal">
              <span>校验通过可新增</span>
              <strong>{{ summary.newCount }} 条</strong>
            </div>
            <div class="leim-stat warn">
              <span>疑似重复</span>
              <strong>{{ summary.dupCount }} 条</strong>
            </div>
            <div class="leim-stat danger">
              <span>禁联拦截 / 无效行</span>
              <strong>{{ summary.blackCount + summary.invalidCount }} 条</strong>
            </div>
          </div>

          <div class="leim-options">
            <label class="leim-check">
              <input v-model="assignToMe" type="checkbox" />
              <span>导入后直接归入「我的线索」并自动生成首联待办（取消勾选则放入「线索公海」）</span>
            </label>
            <label class="leim-check">
              <input v-model="skipDuplicates" type="checkbox" />
              <span>自动跳过疑似重复行（推荐）</span>
            </label>
          </div>

          <div class="leim-table-wrap">
            <table class="crm-table">
              <thead>
                <tr>
                  <th>行号</th>
                  <th>姓名 / 性别</th>
                  <th>所属公司 / 行业</th>
                  <th>国家 & 品类</th>
                  <th>邮箱 / 电话</th>
                  <th>首次来源</th>
                  <th>校验状态与原因</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="item in evaluatedRows" :key="item.row.rowNumber">
                  <td>#{{ item.row.rowNumber }}</td>
                  <td>
                    <strong>{{ item.row.name || '-' }}</strong>
                    <span v-if="item.row.gender !== '未知'" class="leim-sub"> · {{ item.row.gender }}</span>
                    <div class="leim-sub">{{ item.row.title }}</div>
                  </td>
                  <td>
                    <strong>{{ item.row.companyName || '-' }}</strong>
                    <div class="leim-sub">{{ item.row.industry }}</div>
                  </td>
                  <td>
                    <div>{{ item.row.country }}</div>
                    <div class="leim-sub">{{ item.row.interestedMaterial }}</div>
                  </td>
                  <td>
                    <div>{{ item.row.email || '-' }}</div>
                    <div class="leim-sub">{{ item.row.phone || '-' }}</div>
                  </td>
                  <td>
                    <span class="crm-badge crm-badge-neutral">{{ item.row.source }}</span>
                  </td>
                  <td>
                    <span
                      class="crm-badge"
                      :class="
                        item.status === 'new'
                          ? 'crm-badge-teal'
                          : item.status === 'duplicate'
                            ? 'crm-badge-warning'
                            : 'crm-badge-danger'
                      "
                    >
                      <CheckCircle2 v-if="item.status === 'new'" :size="11" />
                      <ShieldAlert v-else-if="item.status === 'blacklisted'" :size="11" />
                      <AlertTriangle v-else :size="11" />
                      {{
                        item.status === 'new'
                          ? '可新增'
                          : item.status === 'duplicate'
                            ? '疑似重复'
                            : item.status === 'blacklisted'
                              ? '禁联拦截'
                              : '无效行'
                      }}
                    </span>
                    <div class="leim-sub">{{ item.reason }}</div>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </template>
      </div>

      <footer class="leim-foot">
        <button class="crm-btn crm-btn-outline" @click="emit('close')">取消</button>
        <button
          class="crm-btn crm-btn-primary"
          :disabled="summary.importable === 0"
          @click="handleConfirmImport"
        >
          <Upload :size="14" />
          确认批量导入 ({{ summary.importable }} 条)
        </button>
      </footer>
    </div>
  </div>
</template>

<style scoped>
.leim-backdrop {
  position: fixed;
  inset: 0;
  z-index: 95;
  background: rgba(15, 23, 42, 0.48);
  display: grid;
  place-items: center;
  padding: 20px;
}

.leim-modal {
  width: min(880px, 100%);
  max-height: 90vh;
  display: flex;
  flex-direction: column;
  overflow: hidden;
}

.leim-head {
  padding: 16px 22px;
  border-bottom: 1px solid var(--crm-border);
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  gap: 12px;
}

.leim-head h3 {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  font-size: 16px;
  font-weight: 650;
  color: var(--crm-ink);
}

.leim-head p {
  margin-top: 4px;
  font-size: 12.5px;
  color: var(--crm-text-muted);
}

.leim-body {
  padding: 18px 22px;
  overflow-y: auto;
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.leim-step-bar {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 12px;
  flex-wrap: wrap;
  padding: 12px 14px;
  background: var(--crm-bg-subtle);
  border: 1px solid var(--crm-border);
  border-radius: var(--crm-radius-md);
}

.leim-step-bar strong {
  display: block;
  font-size: 13.5px;
  color: var(--crm-ink);
}

.leim-step-bar span {
  font-size: 12px;
  color: var(--crm-text-muted);
}

.leim-dropzone {
  border: 1.5px dashed var(--crm-border-strong);
  border-radius: var(--crm-radius-lg);
  padding: 24px 18px;
  text-align: center;
  background: #fff;
  cursor: pointer;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 6px;
  transition: border-color 0.15s, background 0.15s;
}

.leim-dropzone:hover,
.leim-dropzone.dragging {
  border-color: var(--crm-brand);
  background: var(--crm-brand-soft);
}

.leim-upload-icon {
  color: var(--crm-brand);
}

.leim-dropzone p {
  font-size: 13.5px;
  color: var(--crm-text);
}

.leim-drop-hint {
  font-size: 12px;
  color: var(--crm-text-muted);
}

.leim-error {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 10px 14px;
  border-radius: var(--crm-radius-md);
  background: var(--crm-danger-soft);
  color: var(--crm-danger);
  font-size: 12.5px;
}

.leim-stats {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: 10px;
}

.leim-stat {
  padding: 10px 12px;
  border-radius: var(--crm-radius-md);
  border: 1px solid var(--crm-border);
  background: var(--crm-bg-subtle);
}

.leim-stat span {
  display: block;
  font-size: 12px;
  color: var(--crm-text-muted);
}

.leim-stat strong {
  font-size: 16px;
  color: var(--crm-ink);
}

.leim-stat.teal strong {
  color: var(--crm-teal);
}

.leim-stat.warn strong {
  color: var(--crm-warning);
}

.leim-stat.danger strong {
  color: var(--crm-danger);
}

.leim-options {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.leim-check {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 12.5px;
  color: var(--crm-text-secondary);
}

.leim-table-wrap {
  max-height: 280px;
  overflow: auto;
  border: 1px solid var(--crm-border);
  border-radius: var(--crm-radius-md);
}

.leim-sub {
  font-size: 11.5px;
  color: var(--crm-text-muted);
}

.leim-foot {
  padding: 14px 22px;
  border-top: 1px solid var(--crm-border);
  background: var(--crm-bg-subtle);
  display: flex;
  justify-content: flex-end;
  gap: 10px;
}
</style>
