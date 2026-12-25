<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from 'vue'
import { Calendar, ChevronDown, ChevronLeft, ChevronRight, ChevronsLeft, ChevronsRight, X } from 'lucide-vue-next'

const props = defineProps<{
  start: string
  end: string
  label?: string
}>()

const emit = defineEmits<{
  'update:start': [val: string]
  'update:end': [val: string]
}>()

const open = ref(false)
const triggerRef = ref<HTMLElement | null>(null)
const panelRef = ref<HTMLElement | null>(null)
const popStyle = ref<Record<string, string>>({})

// 参考基准日期（兼容 2026-12-25 演示基线与当前日期）
const refToday = computed(() => {
  const now = new Date()
  const seed = new Date(2026, 11, 25)
  return now.getTime() > seed.getTime() ? now : seed
})

const leftYear = ref(2026)
const leftMonth = ref(11) // 0-indexed: 11 = 12月
const pickingStart = ref<string>('')
const hoverDate = ref<string>('')

function pad(n: number) {
  return String(n).padStart(2, '0')
}
function fmt(d: Date): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

const todayStr = computed(() => fmt(refToday.value))

const rightYear = computed(() => (leftMonth.value === 11 ? leftYear.value + 1 : leftYear.value))
const rightMonth = computed(() => (leftMonth.value === 11 ? 0 : leftMonth.value + 1))

const weekdays = ['一', '二', '三', '四', '五', '六', '日']

interface CalCell {
  iso: string
  day: number
  inMonth: boolean
}

function buildMonthCells(year: number, month: number): CalCell[] {
  const first = new Date(year, month, 1)
  const firstDow = (first.getDay() + 6) % 7 // Monday = 0
  const cells: CalCell[] = []
  const startDay = new Date(year, month, 1 - firstDow)
  for (let i = 0; i < 42; i++) {
    const d = new Date(startDay.getFullYear(), startDay.getMonth(), startDay.getDate() + i)
    cells.push({
      iso: fmt(d),
      day: d.getDate(),
      inMonth: d.getMonth() === month,
    })
  }
  return cells
}

const leftCells = computed(() => buildMonthCells(leftYear.value, leftMonth.value))
const rightCells = computed(() => buildMonthCells(rightYear.value, rightMonth.value))

function shiftMonth(delta: number) {
  const d = new Date(leftYear.value, leftMonth.value + delta, 1)
  leftYear.value = d.getFullYear()
  leftMonth.value = d.getMonth()
}

function shiftYear(delta: number) {
  leftYear.value += delta
}

function onCellClick(cell: CalCell) {
  if (!pickingStart.value) {
    pickingStart.value = cell.iso
    emit('update:start', cell.iso)
    emit('update:end', '')
  } else {
    const a = pickingStart.value
    const b = cell.iso
    if (a <= b) {
      emit('update:start', a)
      emit('update:end', b)
    } else {
      emit('update:start', b)
      emit('update:end', a)
    }
    pickingStart.value = ''
    hoverDate.value = ''
    open.value = false
  }
}

const effectiveRange = computed<[string, string]>(() => {
  if (pickingStart.value && hoverDate.value) {
    return pickingStart.value <= hoverDate.value
      ? [pickingStart.value, hoverDate.value]
      : [hoverDate.value, pickingStart.value]
  }
  return [props.start, props.end]
})

function isEdge(iso: string) {
  const [s, e] = effectiveRange.value
  return Boolean((s && iso === s) || (e && iso === e))
}

function isInRange(iso: string) {
  const [s, e] = effectiveRange.value
  return Boolean(s && e && iso > s && iso < e)
}

type ShortcutKey =
  | 'today'
  | 'yesterday'
  | 'this_week'
  | 'last_week'
  | 'this_month'
  | 'last_month'
  | 'this_quarter'
  | 'last_quarter'
  | 'this_year'
  | 'last_year'

const shortcuts: { key: ShortcutKey; label: string }[] = [
  { key: 'today', label: '今天' },
  { key: 'yesterday', label: '昨天' },
  { key: 'this_week', label: '本周' },
  { key: 'last_week', label: '上周' },
  { key: 'this_month', label: '本月' },
  { key: 'last_month', label: '上月' },
  { key: 'this_quarter', label: '本季度' },
  { key: 'last_quarter', label: '上一季度' },
  { key: 'this_year', label: '本年度' },
  { key: 'last_year', label: '上一年度' },
]

function applyShortcut(key: ShortcutKey) {
  const base = refToday.value
  const y = base.getFullYear()
  const m = base.getMonth()
  const d = base.getDate()
  let s = new Date(y, m, d)
  let e = new Date(y, m, d)

  if (key === 'yesterday') {
    s = new Date(y, m, d - 1)
    e = new Date(y, m, d - 1)
  } else if (key === 'this_week') {
    const dow = (base.getDay() + 6) % 7
    s = new Date(y, m, d - dow)
    e = new Date(y, m, d - dow + 6)
  } else if (key === 'last_week') {
    const dow = (base.getDay() + 6) % 7
    s = new Date(y, m, d - dow - 7)
    e = new Date(y, m, d - dow - 1)
  } else if (key === 'this_month') {
    s = new Date(y, m, 1)
    e = new Date(y, m + 1, 0)
  } else if (key === 'last_month') {
    s = new Date(y, m - 1, 1)
    e = new Date(y, m, 0)
  } else if (key === 'this_quarter') {
    const qStart = Math.floor(m / 3) * 3
    s = new Date(y, qStart, 1)
    e = new Date(y, qStart + 3, 0)
  } else if (key === 'last_quarter') {
    const qStart = Math.floor(m / 3) * 3 - 3
    s = new Date(y, qStart, 1)
    e = new Date(y, qStart + 3, 0)
  } else if (key === 'this_year') {
    s = new Date(y, 0, 1)
    e = new Date(y, 11, 31)
  } else if (key === 'last_year') {
    s = new Date(y - 1, 0, 1)
    e = new Date(y - 1, 11, 31)
  }

  pickingStart.value = ''
  hoverDate.value = ''
  emit('update:start', fmt(s))
  emit('update:end', fmt(e))
  leftYear.value = s.getFullYear()
  leftMonth.value = s.getMonth()
  open.value = false
}

function clearRange(e: MouseEvent) {
  e.stopPropagation()
  pickingStart.value = ''
  hoverDate.value = ''
  emit('update:start', '')
  emit('update:end', '')
}

function togglePopover() {
  if (open.value) {
    open.value = false
    return
  }
  const base = props.start ? new Date(props.start + 'T00:00:00') : refToday.value
  if (!Number.isNaN(base.getTime())) {
    leftYear.value = base.getFullYear()
    leftMonth.value = base.getMonth()
  }
  if (triggerRef.value) {
    const rect = triggerRef.value.getBoundingClientRect()
    const panelW = 580
    const left = Math.max(12, Math.min(rect.left, window.innerWidth - panelW - 12))
    const top = Math.min(rect.bottom + 6, window.innerHeight - 400)
    popStyle.value = { top: `${Math.max(12, top)}px`, left: `${left}px` }
  }
  open.value = true
}

function onDocClick(ev: MouseEvent) {
  if (!open.value) return
  const t = ev.target as Node
  if (triggerRef.value?.contains(t) || panelRef.value?.contains(t)) return
  open.value = false
}

onMounted(() => document.addEventListener('mousedown', onDocClick))
onUnmounted(() => document.removeEventListener('mousedown', onDocClick))

const displayText = computed(() => {
  if (props.start && props.end) return `${props.start} ~ ${props.end}`
  if (props.start) return `${props.start} 起`
  return props.label || '订单日期'
})
</script>

<template>
  <div class="drp-host">
    <button
      ref="triggerRef"
      type="button"
      class="drp-trigger"
      :class="{ active: open || Boolean(start || end) }"
      @click="togglePopover"
    >
      <Calendar :size="13" class="drp-cal-ico" />
      <span class="tabular-nums">{{ displayText }}</span>
      <X v-if="start || end" :size="13" class="drp-clear" @click="clearRange" />
      <ChevronDown v-else :size="13" class="drp-arrow" :class="{ flip: open }" />
    </button>

    <Teleport to="body">
      <div v-if="open" ref="panelRef" class="drp-popover" :style="popStyle" role="dialog" aria-label="订单日期范围选择">
        <!-- 顶部开始/结束时间框 -->
        <div class="drp-top-inputs">
          <input
            type="text"
            class="drp-in tabular-nums"
            :value="start"
            placeholder="开始时间"
            readonly
          />
          <span class="drp-to">→</span>
          <input
            type="text"
            class="drp-in tabular-nums"
            :value="end"
            placeholder="结束时间"
            readonly
          />
          <Calendar :size="15" class="drp-in-ico" />
        </div>

        <!-- 双月日历主区域 -->
        <div class="drp-calendars">
          <!-- 左月 -->
          <div class="drp-month">
            <div class="drp-m-hd">
              <div class="drp-nav-grp">
                <button type="button" title="上一年" @click="shiftYear(-1)"><ChevronsLeft :size="14" /></button>
                <button type="button" title="上一月" @click="shiftMonth(-1)"><ChevronLeft :size="14" /></button>
              </div>
              <strong class="tabular-nums">{{ leftYear }}年 {{ leftMonth + 1 }}月</strong>
              <span class="drp-nav-spacer"></span>
            </div>
            <div class="drp-wk-row">
              <span v-for="w in weekdays" :key="w">{{ w }}</span>
            </div>
            <div class="drp-days-grid">
              <button
                v-for="cell in leftCells"
                :key="'L' + cell.iso"
                type="button"
                class="drp-day tabular-nums"
                :class="{
                  muted: !cell.inMonth,
                  today: cell.inMonth && cell.iso === todayStr,
                  edge: cell.inMonth && isEdge(cell.iso),
                  inrange: cell.inMonth && isInRange(cell.iso),
                }"
                @mouseenter="pickingStart && (hoverDate = cell.iso)"
                @click="onCellClick(cell)"
              >
                {{ cell.day }}
              </button>
            </div>
          </div>

          <!-- 右月 -->
          <div class="drp-month">
            <div class="drp-m-hd">
              <span class="drp-nav-spacer"></span>
              <strong class="tabular-nums">{{ rightYear }}年 {{ rightMonth + 1 }}月</strong>
              <div class="drp-nav-grp">
                <button type="button" title="下一月" @click="shiftMonth(1)"><ChevronRight :size="14" /></button>
                <button type="button" title="下一年" @click="shiftYear(1)"><ChevronsRight :size="14" /></button>
              </div>
            </div>
            <div class="drp-wk-row">
              <span v-for="w in weekdays" :key="w">{{ w }}</span>
            </div>
            <div class="drp-days-grid">
              <button
                v-for="cell in rightCells"
                :key="'R' + cell.iso"
                type="button"
                class="drp-day tabular-nums"
                :class="{
                  muted: !cell.inMonth,
                  today: cell.inMonth && cell.iso === todayStr,
                  edge: cell.inMonth && isEdge(cell.iso),
                  inrange: cell.inMonth && isInRange(cell.iso),
                }"
                @mouseenter="pickingStart && (hoverDate = cell.iso)"
                @click="onCellClick(cell)"
              >
                {{ cell.day }}
              </button>
            </div>
          </div>
        </div>

        <!-- 底部快捷日期选项栏（对齐截图：今天、昨天、本周、上周、本月、上月、本季度、上一季度、本年度、上一年度） -->
        <div class="drp-shortcuts">
          <button
            v-for="sc in shortcuts"
            :key="sc.key"
            type="button"
            class="drp-sc-btn"
            @click="applyShortcut(sc.key)"
          >
            {{ sc.label }}
          </button>
        </div>
      </div>
    </Teleport>
  </div>
</template>

<style scoped>
.drp-host { flex-shrink: 0; }
.drp-trigger {
  height: 34px; padding: 0 10px; border-radius: 8px;
  border: 1px solid #D6D3CD; background: #FFFFFF;
  color: #292524; font-size: 12.5px; cursor: pointer;
  display: inline-flex; align-items: center; gap: 6px; white-space: nowrap;
}
.drp-trigger:hover { border-color: #C25311; }
.drp-trigger.active { border-color: var(--crm-brand); color: #C25311; background: #FFF5EC; }
.drp-cal-ico, .drp-arrow { color: #78716C; }
.drp-trigger.active .drp-cal-ico, .drp-trigger.active .drp-arrow { color: #D95C12; }
.drp-arrow.flip { transform: rotate(180deg); }
.drp-clear { color: #A8A29E; }
.drp-clear:hover { color: #1C1917; }

.drp-popover {
  position: fixed; z-index: 4500; width: min(580px, calc(100vw - 24px));
  background: #FFFFFF; border: 1px solid #EAE6DF; border-radius: 10px;
  box-shadow: 0 10px 34px rgba(41, 37, 36, 0.14); padding: 12px 14px 14px;
  display: flex; flex-direction: column; gap: 10px;
}

.drp-top-inputs {
  display: flex; align-items: center; gap: 8px; padding: 6px 10px;
  border: 1.5px solid var(--crm-brand); border-radius: 7px; background: #FFFFFF;
}
.drp-in {
  flex: 1; min-width: 0; border: 0; outline: 0; background: transparent;
  font-size: 13px; color: #1C1917;
}
.drp-to { color: #A8A29E; font-size: 13px; }
.drp-in-ico { color: #D95C12; flex-shrink: 0; }

.drp-calendars {
  display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 18px;
}
.drp-month { display: flex; flex-direction: column; gap: 6px; }
.drp-m-hd {
  display: flex; align-items: center; justify-content: space-between;
  padding: 4px 2px 6px; border-bottom: 1px solid #EFECE6; font-size: 13.5px; color: #1C1917;
}
.drp-nav-grp { display: inline-flex; gap: 2px; }
.drp-nav-grp button {
  border: 0; background: transparent; color: #78716C; cursor: pointer;
  width: 24px; height: 24px; border-radius: 5px; display: grid; place-items: center;
}
.drp-nav-grp button:hover { background: #F5F2EC; color: #1C1917; }
.drp-nav-spacer { width: 50px; }

.drp-wk-row, .drp-days-grid {
  display: grid; grid-template-columns: repeat(7, minmax(0, 1fr)); text-align: center;
}
.drp-wk-row span { font-size: 12px; color: #A8A29E; padding: 4px 0; }
.drp-day {
  height: 28px; border: 1px solid transparent; border-radius: 6px;
  background: transparent; color: #292524; font-size: 12.5px; cursor: pointer;
}
.drp-day:hover { background: #FFF5EC; color: #D95C12; }
.drp-day.muted { color: #D6D3CD; }
.drp-day.today { border-color: var(--crm-brand); color: #D95C12; font-weight: 600; }
.drp-day.inrange { background: #FFF5EC; border-radius: 0; color: #C25311; }
.drp-day.edge { background: var(--crm-brand); color: #FFFFFF; font-weight: 600; }

.drp-shortcuts {
  display: flex; flex-wrap: wrap; gap: 6px; padding-top: 10px;
  border-top: 1px solid #EFECE6;
}
.drp-sc-btn {
  padding: 4px 9px; border-radius: 5px; font-size: 12px; cursor: pointer;
  background: #FAF9F6; color: #57534E; border: 1px solid #E5E0D8;
  transition: all 0.14s;
}
.drp-sc-btn:hover { background: #FFF5EC; border-color: #F2D6BE; color: #C25311; }
</style>
