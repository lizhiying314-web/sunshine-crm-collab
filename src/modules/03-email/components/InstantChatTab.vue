<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue'
import {
  Building2,
  CalendarPlus,
  CheckCheck,
  Info,
  MessageCircle,
  Pencil,
  Send,
  Trash2,
  X,
} from 'lucide-vue-next'
import type { InstantChannel, InstantChatSession } from '../emailTypes'
import {
  canEditCompanyForUser,
  notifyToast,
  useCrmStore,
} from '../../../shared/crmSharedStore'
import { CrmEmptyState } from '../../../shared/ui'
import ConfirmDialog from './ConfirmDialog.vue'

const props = defineProps<{
  sessions: InstantChatSession[]
}>()

const emit = defineEmits<{
  (e: 'sendChat', sessionId: string, text: string): void
  (e: 'updateSession', session: InstantChatSession): void
  (e: 'deleteSession', sessionId: string): void
}>()

const store = useCrmStore()

const channelFilter = ref<'all' | InstantChannel>('all')
const selectedSessionId = ref<string>(props.sessions[0]?.id || '')
const replyDraft = ref('')

const showEditModal = ref(false)
const pendingDeleteSession = ref<InstantChatSession | null>(null)
const editForm = reactive({
  id: '',
  channel: 'WhatsApp' as InstantChannel,
  channelAccount: '',
  companyId: '',
  contactName: '',
  authScopeNote: '',
})

const filteredSessions = computed(() => {
  if (channelFilter.value === 'all') return props.sessions
  return props.sessions.filter((s) => s.channel === channelFilter.value)
})

const activeSession = computed(
  () => props.sessions.find((s) => s.id === selectedSessionId.value) || filteredSessions.value[0] || null
)

watch(
  () => props.sessions.length,
  () => {
    if (!props.sessions.some((s) => s.id === selectedSessionId.value)) {
      selectedSessionId.value = props.sessions[0]?.id || ''
    }
  }
)

function openEditBinding(session: InstantChatSession) {
  if (store.currentUser.value.role === 'auditor') {
    notifyToast('权限拦截：审核岗仅查阅审批资料，不可编辑会话绑定', 'warning')
    return
  }
  editForm.id = session.id
  editForm.channel = session.channel
  editForm.channelAccount = session.channelAccount
  editForm.companyId = session.companyId
  editForm.contactName = session.contactName
  editForm.authScopeNote = session.authScopeNote
  showEditModal.value = true
}

function submitEditBinding() {
  if (!editForm.companyId || !editForm.contactName.trim() || !editForm.channelAccount.trim()) {
    notifyToast('请完整填写绑定公司、联系人与渠道账号', 'warning')
    return
  }
  const target = props.sessions.find((s) => s.id === editForm.id)
  if (!target) return
  const comp = store.state.companies.find((c) => c.id === editForm.companyId)
  emit('updateSession', {
    ...target,
    channel: editForm.channel,
    channelAccount: editForm.channelAccount.trim(),
    companyId: editForm.companyId,
    companyName: comp?.name || target.companyName,
    contactName: editForm.contactName.trim(),
    authScopeNote: editForm.authScopeNote.trim() || target.authScopeNote,
  })
  showEditModal.value = false
}

function requestDeleteSession(session: InstantChatSession) {
  if (store.currentUser.value.role === 'auditor') {
    notifyToast('权限拦截：审核岗不可删除会话记录', 'warning')
    return
  }
  pendingDeleteSession.value = session
}

function confirmDeleteSession() {
  if (!pendingDeleteSession.value) return
  emit('deleteSession', pendingDeleteSession.value.id)
  pendingDeleteSession.value = null
}

function handleSend() {
  if (!activeSession.value || !replyDraft.value.trim()) return
  if (store.currentUser.value.role === 'auditor') {
    notifyToast('权限拦截：审核岗不可通过即时会话对外联系客户', 'warning')
    return
  }
  const comp = store.state.companies.find((c) => c.id === activeSession.value!.companyId)
  if (comp && !canEditCompanyForUser(comp, store.currentUser.value)) {
    notifyToast('权限拦截：仅可向本人负责或授权范围内的客户发送即时消息', 'warning')
    return
  }
  emit('sendChat', activeSession.value.id, replyDraft.value.trim())
  replyDraft.value = ''
}

function createTaskFromChat(session: InstantChatSession) {
  if (store.currentUser.value.role === 'auditor') {
    notifyToast('权限拦截：审核岗不可创建跟进日程', 'warning')
    return
  }
  const res = store.upsertSharedTask({
    targetType: 'company',
    targetId: session.companyId,
    targetName: session.companyName,
    contactName: session.contactName,
    taskCategory: '客户回信',
    title: `${session.channel} 会话跟进：${session.companyName}`,
    dueDate: '2026-12-26',
    dueTime: '11:00',
    ownerName: store.currentUser.value.name,
    note: `来自 03 邮件即时会话（${session.channel} · ${session.contactName}）`,
  })
  store.pushBusEvent(
    '03 邮件',
    '01 My工作台',
    store.currentUser.value.name,
    `${res.created ? '新建' : '沿用'} ${session.channel} 会话跟进任务「${session.companyName}」`
  )
  notifyToast(
    res.created
      ? `已将「${session.companyName}」${session.channel}会话转为跟进任务并同步工作台！`
      : `「${session.companyName}」已有同类未结任务，已自动沿用原任务！`
  )
}
</script>

<template>
  <div class="chat-layout">
    <!-- 左侧：渠道与会话列表 -->
    <aside class="chat-sidebar crm-card">
      <div class="cs-filters">
        <button
          v-for="ch in (['all', 'WhatsApp', '微信', '官网咨询'] as const)"
          :key="ch"
          class="ch-pill"
          :class="{ active: channelFilter === ch }"
          @click="channelFilter = ch"
        >
          {{ ch === 'all' ? '全部渠道' : ch }}
        </button>
      </div>

      <div class="cs-list">
        <button
          v-for="s in filteredSessions"
          :key="s.id"
          class="cs-item"
          :class="{ active: activeSession?.id === s.id }"
          @click="selectedSessionId = s.id; s.unreadCount = 0"
        >
          <div class="cs-top">
            <span class="crm-badge" :class="s.channel === 'WhatsApp' ? 'crm-badge-teal' : s.channel === '微信' ? 'crm-badge-success' : 'crm-badge-brand'">
              {{ s.channel }}
            </span>
            <span class="cs-time tabular-nums">{{ s.lastActiveAt.slice(5) }}</span>
          </div>
          <div class="cs-company">{{ s.companyName }}</div>
          <div class="cs-contact">
            <span>联系人：{{ s.contactName }}</span>
            <span v-if="s.unreadCount" class="unread-badge tabular-nums">{{ s.unreadCount }}</span>
          </div>
          <div class="cs-acct">{{ s.channelAccount }}</div>
        </button>
      </div>
    </aside>

    <!-- 右侧：按日归档聊天窗口 -->
    <section class="chat-main crm-card">
      <div v-if="!activeSession" class="chat-empty">
        <CrmEmptyState title="暂无即时会话" />
      </div>

      <template v-else>
        <header class="chat-head">
          <div>
            <div class="ch-title-row">
              <MessageCircle :size="16" />
              <h3>{{ activeSession.contactName }}</h3>
              <button
                class="company-btn"
                @click="store.openCompanyDrawer(activeSession.companyId)"
              >
                <Building2 :size="13" />
                {{ activeSession.companyName }}
              </button>
              <span class="crm-badge crm-badge-info">{{ activeSession.channel }} · {{ activeSession.channelAccount }}</span>
            </div>
            <div class="ch-auth-note">
              <Info :size="13" />
              <span>接入授权范围说明：{{ activeSession.authScopeNote }}（按天展开聊天，自动合并重复同步消息）</span>
            </div>
          </div>
          <div class="ch-actions">
            <button
              class="crm-btn crm-btn-outline crm-btn-sm"
              @click="openEditBinding(activeSession)"
            >
              <Pencil :size="14" /> 编辑绑定
            </button>
            <button
              class="crm-btn crm-btn-outline crm-btn-sm"
              @click="createTaskFromChat(activeSession)"
            >
              <CalendarPlus :size="14" /> 转为跟进任务
            </button>
            <button
              class="crm-btn crm-btn-danger crm-btn-sm"
              @click="requestDeleteSession(activeSession)"
            >
              <Trash2 :size="14" /> 删除会话
            </button>
          </div>
        </header>

        <div class="chat-body">
          <div v-for="dg in activeSession.dayGroups" :key="dg.date" class="day-group">
            <div class="day-divider">
              <span>{{ dg.date }} 按日归档</span>
            </div>
            <div
              v-for="msg in dg.messages"
              :key="msg.id"
              class="bubble-row"
              :class="msg.direction"
            >
              <div class="bubble">
                <div class="b-meta">
                  <strong>{{ msg.senderName }}</strong>
                  <span class="tabular-nums">{{ msg.timeLabel }}</span>
                </div>
                <p>{{ msg.text }}</p>
                <div v-if="msg.mergedDuplicateCount" class="b-dedup">
                  <CheckCheck :size="12" />
                  已合并 {{ msg.mergedDuplicateCount }} 条重复同步消息 ({{ msg.externalMsgId }})
                </div>
              </div>
            </div>
          </div>
        </div>

        <footer class="chat-compose">
          <input
            v-model="replyDraft"
            class="crm-input chat-input"
            placeholder="输入即时消息内容，发送后同步写入公司「最近联系时间」..."
            @keydown.enter="handleSend"
          />
          <button class="crm-btn crm-btn-primary" @click="handleSend">
            <Send :size="14" /> 发送消息
          </button>
        </footer>
      </template>
    </section>

    <!-- 编辑会话绑定弹窗 -->
    <div v-if="showEditModal" class="chat-modal-backdrop" @click.self="showEditModal = false">
      <div class="chat-modal crm-card">
        <header class="cm-head">
          <h3>编辑即时会话绑定</h3>
          <button type="button" class="crm-btn crm-btn-outline crm-btn-sm" @click="showEditModal = false">
            <X :size="13" /> 关闭
          </button>
        </header>
        <div class="cm-form">
          <div class="cm-row-2">
            <label class="cm-field">
              <span>渠道类型</span>
              <select v-model="editForm.channel" class="crm-select">
                <option value="WhatsApp">WhatsApp</option>
                <option value="微信">微信</option>
                <option value="官网咨询">官网咨询</option>
              </select>
            </label>
            <label class="cm-field">
              <span>渠道账号</span>
              <input v-model="editForm.channelAccount" class="crm-input" />
            </label>
          </div>
          <div class="cm-row-2">
            <label class="cm-field">
              <span>绑定公司客户</span>
              <select v-model="editForm.companyId" class="crm-select">
                <option
                  v-for="comp in store.state.companies.filter((c) => !c.isBlacklisted)"
                  :key="comp.id"
                  :value="comp.id"
                >
                  {{ comp.name }}
                </option>
              </select>
            </label>
            <label class="cm-field">
              <span>联系人姓名</span>
              <input v-model="editForm.contactName" class="crm-input" />
            </label>
          </div>
          <label class="cm-field">
            <span>渠道授权范围说明</span>
            <input v-model="editForm.authScopeNote" class="crm-input" />
          </label>
        </div>
        <footer class="cm-foot">
          <button type="button" class="crm-btn crm-btn-outline crm-btn-sm" @click="showEditModal = false">
            取消
          </button>
          <button type="button" class="crm-btn crm-btn-primary crm-btn-sm" @click="submitEditBinding">
            保存修改
          </button>
        </footer>
      </div>
    </div>

    <ConfirmDialog
      :open="Boolean(pendingDeleteSession)"
      title="确认删除即时会话"
      :description="`确定删除「${pendingDeleteSession?.companyName || ''} · ${pendingDeleteSession?.contactName || ''}」的 ${pendingDeleteSession?.channel || ''} 会话窗口？已同步写入公司档案时间线的历史记录会保留。`"
      confirm-text="确认删除"
      tone="danger"
      @confirm="confirmDeleteSession"
      @cancel="pendingDeleteSession = null"
    />
  </div>
</template>

<style scoped>
.chat-layout {
  display: grid;
  grid-template-columns: 310px minmax(0, 1fr);
  gap: 14px;
  min-height: 580px;
}

.chat-sidebar,
.chat-main {
  display: flex;
  flex-direction: column;
  overflow: hidden;
}

.cs-filters {
  padding: 12px;
  border-bottom: 1px solid var(--crm-border);
  display: flex;
  gap: 6px;
  flex-wrap: wrap;
}

.ch-pill {
  border: 1px solid var(--crm-border-strong);
  background: #fff;
  border-radius: var(--crm-radius-pill);
  padding: 4px 10px;
  font-size: 12px;
  color: var(--crm-text-secondary);
}

.ch-pill.active {
  background: var(--crm-brand-soft);
  border-color: var(--crm-brand-border);
  color: var(--crm-brand-active);
  font-weight: 600;
}

.cs-list {
  overflow-y: auto;
  flex: 1;
}

.cs-item {
  width: 100%;
  text-align: left;
  padding: 12px 14px;
  border: none;
  border-bottom: 1px solid var(--crm-divider);
  background: #fff;
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.cs-item:hover {
  background: var(--crm-bg-hover);
}

.cs-item.active {
  background: var(--crm-brand-soft);
}

.cs-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.cs-time,
.cs-acct {
  font-size: 11px;
  color: var(--crm-text-muted);
}

.cs-company {
  font-size: 13px;
  font-weight: 600;
  color: var(--crm-ink);
}

.cs-contact {
  display: flex;
  align-items: center;
  justify-content: space-between;
  font-size: 12px;
  color: var(--crm-text-secondary);
}

.unread-badge {
  background: var(--crm-brand);
  color: #fff;
  font-size: 11px;
  font-weight: 600;
  padding: 1px 6px;
  border-radius: 999px;
}

.chat-head {
  padding: 14px 18px;
  border-bottom: 1px solid var(--crm-border);
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
  flex-wrap: wrap;
}

.ch-actions {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}

.chat-modal-backdrop {
  position: fixed;
  inset: 0;
  z-index: 65;
  background: var(--crm-overlay);
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 20px;
}

.chat-modal {
  width: min(560px, 100%);
  padding: 18px 20px;
  display: flex;
  flex-direction: column;
  gap: 14px;
  box-shadow: var(--crm-shadow-md);
}

.cm-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.cm-head h3 {
  font-size: 16px;
  color: var(--crm-ink);
}

.cm-form {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.cm-row-2 {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 10px;
}

.cm-field {
  display: flex;
  flex-direction: column;
  gap: 5px;
}

.cm-field span {
  font-size: 12px;
  font-weight: 500;
  color: var(--crm-text-secondary);
}

.cm-foot {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
}

.ch-title-row {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}

.ch-title-row h3 {
  font-size: 15px;
  color: var(--crm-ink);
}

.company-btn {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 3px 9px;
  border-radius: 6px;
  border: 1px solid var(--crm-teal-border);
  background: var(--crm-teal-soft);
  color: var(--crm-teal);
  font-size: 12px;
  font-weight: 600;
}

.ch-auth-note {
  margin-top: 6px;
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 12px;
  color: var(--crm-text-muted);
}

.chat-body {
  flex: 1;
  padding: 16px 20px;
  overflow-y: auto;
  display: flex;
  flex-direction: column;
  gap: 16px;
  background: var(--crm-bg-subtle);
}

.day-divider {
  display: flex;
  justify-content: center;
  margin-bottom: 10px;
}

.day-divider span {
  font-size: 11px;
  padding: 3px 10px;
  border-radius: 999px;
  background: #e9edf3;
  color: var(--crm-text-secondary);
}

.bubble-row {
  display: flex;
  margin-bottom: 10px;
}

.bubble-row.outbound {
  justify-content: flex-end;
}

.bubble {
  max-width: 72%;
  padding: 10px 14px;
  border-radius: 12px;
  background: #fff;
  border: 1px solid var(--crm-border);
}

.bubble-row.outbound .bubble {
  background: var(--crm-brand-soft);
  border-color: var(--crm-brand-border);
}

.b-meta {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  font-size: 11px;
  color: var(--crm-text-muted);
  margin-bottom: 4px;
}

.bubble p {
  font-size: 13px;
  line-height: 1.55;
  color: var(--crm-ink);
}

.b-dedup {
  margin-top: 6px;
  display: inline-flex;
  align-items: center;
  gap: 4px;
  font-size: 11px;
  color: var(--crm-teal);
}

.chat-compose {
  padding: 12px 16px;
  border-top: 1px solid var(--crm-border);
  display: flex;
  gap: 10px;
}

.chat-input {
  flex: 1;
}

.chat-empty {
  padding: 48px 20px;
}
</style>
