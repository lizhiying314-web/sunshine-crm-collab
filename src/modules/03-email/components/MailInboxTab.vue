<script setup lang="ts">
import { computed, ref } from 'vue'
import {
  AlertTriangle,
  Archive,
  Building2,
  CalendarPlus,
  CheckCircle2,
  Download,
  Eye,
  FileText,
  Folder,
  Forward,
  Inbox,
  MailCheck,
  MailWarning,
  Paperclip,
  Pencil,
  Reply,
  RotateCcw,
  Search,
  Send,
  ShieldAlert,
  Star,
  Trash2,
} from 'lucide-vue-next'
import type {
  CrossBoxFolder,
  MailAttachment,
  MailboxAccount,
  MailThread,
} from '../emailTypes'
import {
  maskSensitiveText,
  notifyToast,
  shouldMaskCompanyForUser,
  useCrmStore,
} from '../../../shared/crmSharedStore'
import { CrmEmptyState } from '../../../shared/ui'
import ConfirmDialog from './ConfirmDialog.vue'

const props = defineProps<{
  mailboxes: MailboxAccount[]
  threads: MailThread[]
  selectedThreadId: string | null
  activeScopeMode: 'cross' | 'single'
  activeCrossFolder: CrossBoxFolder
  activeMailboxId: string
  activeSingleFolder: string
}>()

const emit = defineEmits<{
  (e: 'update:selectedThreadId', id: string | null): void
  (e: 'selectCrossFolder', folder: CrossBoxFolder): void
  (e: 'selectSingleFolder', mailboxId: string, folder: string): void
  (e: 'compose', payload: { mode: 'reply' | 'forward' | 'draft'; thread: MailThread }): void
  (e: 'confirmAttribution', threadId: string, companyId: string, contactName: string, dealTitle: string): void
  (e: 'toggleStar', threadId: string): void
  (e: 'markFollowupDone', threadId: string): void
  (e: 'markEffectiveInbound', threadId: string): void
  (e: 'createFollowupTask', thread: MailThread): void
  (e: 'deleteThread', threadId: string, mode: 'trash' | 'permanent'): void
  (e: 'restoreThread', threadId: string): void
}>()

const store = useCrmStore()

const searchKeyword = ref('')
const filterOutNoise = ref(true) // 过滤退信、退订与自动回复（PDF P7）
const previewAttachment = ref<MailAttachment | null>(null)

// 人工归属确认 / 编辑归属 state
const conflictCompanyPick = ref('')
const conflictDealPick = ref('')
const editingAttributionThreadId = ref<string | null>(null)
const editCompanyPick = ref('')
const editContactPick = ref('')
const editDealPick = ref('')
const pendingPermanentDeleteThread = ref<MailThread | null>(null)

const crossFolders: { key: CrossBoxFolder; label: string; icon: any }[] = [
  { key: 'inbox', label: '全部收件', icon: Inbox },
  { key: 'unread', label: '未读邮件', icon: MailWarning },
  { key: 'starred', label: '重要标星', icon: Star },
  { key: 'pending_followup', label: '待跟进回信', icon: CalendarPlus },
  { key: 'done', label: '已完成跟进', icon: MailCheck },
  { key: 'drafts', label: '草稿箱', icon: FileText },
  { key: 'sent', label: '已发送', icon: Send },
  { key: 'trash', label: '已删除', icon: Trash2 },
  { key: 'spam', label: '垃圾邮件', icon: ShieldAlert },
]

function countCrossFolder(key: CrossBoxFolder): number {
  return props.threads.filter((t) => matchesCrossFolder(t, key)).length
}

function matchesCrossFolder(t: MailThread, key: CrossBoxFolder): boolean {
  switch (key) {
    case 'inbox':
      return t.folder !== 'Drafts' && t.folder !== 'Trash' && t.folder !== 'Junk'
    case 'unread':
      return t.isUnread && t.folder !== 'Trash' && t.folder !== 'Junk'
    case 'starred':
      return t.isStarred
    case 'pending_followup':
      return t.followupStatus === 'pending'
    case 'done':
      return t.followupStatus === 'done'
    case 'drafts':
      return t.folder === 'Drafts'
    case 'sent':
      return t.folder === 'Sent' || t.messages.some((m) => m.direction === 'outbound' && t.folder !== 'Drafts')
    case 'trash':
      return t.folder === 'Trash'
    case 'spam':
      return t.folder === 'Junk'
  }
}

const filteredThreads = computed(() => {
  const kw = searchKeyword.value.trim().toLowerCase()
  const list = props.threads.filter((t) => {
    if (filterOutNoise.value && (t.isBounce || t.isAutoReply)) {
      return false
    }
    if (props.activeScopeMode === 'cross') {
      if (!matchesCrossFolder(t, props.activeCrossFolder)) return false
    } else {
      if (t.mailboxId !== props.activeMailboxId || t.folder !== props.activeSingleFolder) return false
    }
    if (!kw) return true
    const inSubject = t.subject.toLowerCase().includes(kw)
    const inContact = (t.matchedContactName || '').toLowerCase().includes(kw)
    const inBody = t.messages.some(
      (m) =>
        m.bodyText.toLowerCase().includes(kw) ||
        m.fromEmail.toLowerCase().includes(kw) ||
        m.attachments.some((a) => a.name.toLowerCase().includes(kw))
    )
    return inSubject || inContact || inBody
  })

  // PDF P7: 公海客户主动回信优先置顶提醒
  return [...list].sort((a, b) => {
    if (Boolean(a.isPublicPoolReply) !== Boolean(b.isPublicPoolReply)) {
      return a.isPublicPoolReply ? -1 : 1
    }
    return b.lastMessageAt.localeCompare(a.lastMessageAt)
  })
})

const groupedThreads = computed(() => {
  const map = new Map<string, MailThread[]>()
  filteredThreads.value.forEach((t) => {
    const arr = map.get(t.dateGroupLabel) || []
    arr.push(t)
    map.set(t.dateGroupLabel, arr)
  })
  return Array.from(map.entries()).map(([label, items]) => ({ label, items }))
})

const activeThread = computed(
  () => props.threads.find((t) => t.id === props.selectedThreadId) || filteredThreads.value[0] || null
)

function getCompanyById(id: string | null) {
  if (!id) return null
  return store.state.companies.find((c) => c.id === id) || null
}

function isThreadMasked(t: MailThread): boolean {
  const comp = getCompanyById(t.matchedCompanyId)
  if (!comp) return false
  return shouldMaskCompanyForUser(comp, store.currentUser.value)
}

function displayEmail(email: string, masked: boolean): string {
  return maskSensitiveText(email, masked)
}

function submitConflictConfirm(thread: MailThread) {
  const compId = conflictCompanyPick.value || thread.conflictCandidates?.[0]?.companyId
  if (!compId) {
    notifyToast('请选择归属公司后再确认', 'warning')
    return
  }
  const comp = store.state.companies.find((c) => c.id === compId)
  const cand = thread.conflictCandidates?.find((c) => c.companyId === compId)
  emit(
    'confirmAttribution',
    thread.id,
    compId,
    cand?.contactName || comp?.contacts[0]?.name || '主联系人',
    conflictDealPick.value.trim()
  )
  conflictCompanyPick.value = ''
  conflictDealPick.value = ''
}

function toggleEditAttribution(thread: MailThread) {
  if (store.currentUser.value.role === 'auditor') {
    notifyToast('权限拦截：审核岗仅查阅审批资料，不可编辑邮件归属', 'warning')
    return
  }
  if (editingAttributionThreadId.value === thread.id) {
    editingAttributionThreadId.value = null
    return
  }
  editingAttributionThreadId.value = thread.id
  editCompanyPick.value = thread.matchedCompanyId || ''
  editContactPick.value = thread.matchedContactName || ''
  editDealPick.value = thread.matchedDealTitle || ''
}

function onEditCompanyChange() {
  const comp = store.state.companies.find((c) => c.id === editCompanyPick.value)
  if (comp && !editContactPick.value.trim()) {
    editContactPick.value = comp.contacts[0]?.name || ''
  }
}

function submitEditAttribution(thread: MailThread) {
  if (!editCompanyPick.value) {
    notifyToast('请选择要归属的公司客户', 'warning')
    return
  }
  const comp = store.state.companies.find((c) => c.id === editCompanyPick.value)
  emit(
    'confirmAttribution',
    thread.id,
    editCompanyPick.value,
    editContactPick.value.trim() || comp?.contacts[0]?.name || '主联系人',
    editDealPick.value.trim()
  )
  editingAttributionThreadId.value = null
}

function handleTrashOrPermanentDelete(thread: MailThread) {
  if (store.currentUser.value.role === 'auditor') {
    notifyToast('权限拦截：审核岗不可删除邮件', 'warning')
    return
  }
  if (thread.folder === 'Trash' || thread.folder === 'Drafts') {
    pendingPermanentDeleteThread.value = thread
    return
  }
  emit('deleteThread', thread.id, 'trash')
}

function confirmPermanentDeleteThread() {
  if (!pendingPermanentDeleteThread.value) return
  emit('deleteThread', pendingPermanentDeleteThread.value.id, 'permanent')
  pendingPermanentDeleteThread.value = null
}

function simulateDownload(att: MailAttachment) {
  notifyToast(`已下载附件：${att.name} (${att.sizeLabel})`, 'info')
}
</script>

<template>
  <div class="mail-workspace">
    <!-- 左栏：上方跨邮箱汇总 + 下方单个邮箱目录 -->
    <aside class="mail-nav crm-card">
      <div class="nav-section">
        <div class="nav-title">跨邮箱汇总视图</div>
        <button
          v-for="f in crossFolders"
          :key="f.key"
          class="nav-item"
          :class="{ active: activeScopeMode === 'cross' && activeCrossFolder === f.key }"
          @click="emit('selectCrossFolder', f.key)"
        >
          <span class="nav-item-left">
            <component :is="f.icon" :size="14" />
            <span>{{ f.label }}</span>
          </span>
          <span class="nav-count tabular-nums">{{ countCrossFolder(f.key) }}</span>
        </button>
      </div>

      <div class="nav-divider" />

      <div class="nav-section">
        <div class="nav-title">单个邮箱与同步目录</div>
        <div v-for="mb in mailboxes" :key="mb.id" class="mailbox-group">
          <div class="mb-header">
            <span class="mb-name">{{ mb.label }}</span>
            <span
              class="crm-badge"
              :class="mb.status === 'connected' ? 'crm-badge-teal' : 'crm-badge-warning'"
            >
              {{ mb.status === 'connected' ? mb.protocol : '已解绑保留历史' }}
            </span>
          </div>
          <div class="mb-email">{{ mb.email }}</div>

          <div class="mb-folders">
            <button
              v-for="sf in ['INBOX', 'Drafts', 'Sent', 'Trash', 'Junk', ...mb.customFolders]"
              :key="sf"
              class="nav-item sub"
              :class="{
                active:
                  activeScopeMode === 'single' &&
                  activeMailboxId === mb.id &&
                  activeSingleFolder === sf,
              }"
              @click="emit('selectSingleFolder', mb.id, sf)"
            >
              <span class="nav-item-left">
                <Folder :size="13" />
                <span>{{
                  sf === 'INBOX'
                    ? '收件箱'
                    : sf === 'Drafts'
                      ? '草稿箱'
                      : sf === 'Sent'
                        ? '已发送'
                        : sf === 'Trash'
                          ? '已删除'
                          : sf === 'Junk'
                            ? '垃圾邮件'
                            : sf
                }}</span>
              </span>
            </button>
          </div>
        </div>
      </div>
    </aside>

    <!-- 中栏：按时间分组会话列表 & 检索 -->
    <section class="mail-list crm-card">
      <div class="list-toolbar">
        <div class="search-box">
          <Search :size="14" />
          <input
            v-model="searchKeyword"
            class="search-input"
            placeholder="搜索主题、正文、发件人或附件文件名..."
          />
        </div>
        <label class="noise-toggle">
          <input v-model="filterOutNoise" type="checkbox" />
          <span>过滤退信/自动回复</span>
        </label>
      </div>

      <div v-if="groupedThreads.length === 0" class="list-empty">
        <CrmEmptyState
          title="当前目录下暂无符合条件的邮件"
          description="可尝试关闭“过滤退信/自动回复”或切换上方跨箱汇总视图。"
        />
      </div>

      <div v-else class="thread-scroll">
        <div v-for="group in groupedThreads" :key="group.label" class="date-group">
          <div class="date-group-label">{{ group.label }}</div>
          <button
            v-for="th in group.items"
            :key="th.id"
            class="thread-row"
            :class="{
              active: activeThread?.id === th.id,
              unread: th.isUnread,
            }"
            @click="emit('update:selectedThreadId', th.id)"
          >
            <div class="tr-top">
              <span class="tr-sender">
                <span v-if="th.isUnread" class="unread-dot" />
                {{ th.matchedContactName || th.messages[0]?.fromName }}
              </span>
              <span class="tr-time tabular-nums">{{ th.lastMessageAt.slice(5) }}</span>
            </div>

            <div class="tr-subject">{{ th.subject }}</div>
            <div class="tr-snippet">{{ th.messages[th.messages.length - 1]?.snippet }}</div>

            <div class="tr-tags">
              <span v-if="th.isPublicPoolReply" class="crm-badge crm-badge-brand">公海回信优先</span>
              <span v-if="th.attributionStatus === 'pending_confirm'" class="crm-badge crm-badge-danger">
                归属冲突待确认
              </span>
              <span v-else-if="th.matchedCompanyId" class="crm-badge crm-badge-teal">
                {{ getCompanyById(th.matchedCompanyId)?.name }}
              </span>
              <span v-if="th.followupStatus === 'pending'" class="crm-badge crm-badge-warning">待跟进</span>
              <span v-if="th.archivedAfterUnbind" class="crm-badge crm-badge-info">解绑保留原信</span>
              <span
                v-if="th.messages.some((m) => m.attachments.length > 0)"
                class="att-indicator"
              >
                <Paperclip :size="12" />
              </span>
            </div>
          </button>
        </div>
      </div>
    </section>

    <!-- 右栏：会话串阅读、归属确认与联动操作 -->
    <section class="mail-reader crm-card">
      <div v-if="!activeThread" class="reader-empty">
        <CrmEmptyState title="请选择一封邮件查看往来会话" />
      </div>

      <template v-else>
        <header class="reader-head">
          <div class="rh-main">
            <h2>{{ activeThread.subject }}</h2>
            <div class="rh-meta">
              <span class="crm-badge crm-badge-info">
                所属邮箱：{{ mailboxes.find((m) => m.id === activeThread?.mailboxId)?.email }}
              </span>
              <span v-if="activeThread.archivedAfterUnbind" class="crm-badge crm-badge-warning">
                <Archive :size="12" /> 该邮箱已解绑，历史原信与附件永久保留
              </span>
              <button
                v-if="activeThread.matchedCompanyId"
                class="company-link-btn"
                @click="store.openCompanyDrawer(activeThread.matchedCompanyId!)"
              >
                <Building2 :size="13" />
                {{ getCompanyById(activeThread.matchedCompanyId)?.name }}
                <span v-if="activeThread.matchedDealTitle">· {{ activeThread.matchedDealTitle }}</span>
              </button>
            </div>
          </div>

          <div class="rh-actions">
            <button
              class="crm-btn crm-btn-outline crm-btn-sm"
              @click="emit('toggleStar', activeThread.id)"
            >
              <Star :size="14" :fill="activeThread.isStarred ? '#F6AC1D' : 'none'" />
              {{ activeThread.isStarred ? '已标星' : '标星' }}
            </button>
            <button
              class="crm-btn crm-btn-outline crm-btn-sm"
              @click="emit('compose', { mode: activeThread.folder === 'Drafts' ? 'draft' : 'reply', thread: activeThread })"
            >
              <Reply :size="14" /> {{ activeThread.folder === 'Drafts' ? '继续编辑草稿' : '回复' }}
            </button>
            <button
              class="crm-btn crm-btn-outline crm-btn-sm"
              @click="emit('compose', { mode: 'forward', thread: activeThread })"
            >
              <Forward :size="14" /> 转发
            </button>
            <button
              class="crm-btn crm-btn-teal crm-btn-sm"
              @click="emit('markEffectiveInbound', activeThread.id)"
            >
              <MailCheck :size="14" /> 记为有效回信
            </button>
            <button
              class="crm-btn crm-btn-primary crm-btn-sm"
              @click="emit('createFollowupTask', activeThread)"
            >
              <CalendarPlus :size="14" /> 转为跟进任务
            </button>
            <button
              class="crm-btn crm-btn-outline crm-btn-sm"
              @click="toggleEditAttribution(activeThread)"
            >
              <Pencil :size="14" /> 编辑归属
            </button>
            <button
              v-if="activeThread.folder === 'Trash'"
              class="crm-btn crm-btn-outline crm-btn-sm"
              @click="emit('restoreThread', activeThread.id)"
            >
              <RotateCcw :size="14" /> 恢复至收件箱
            </button>
            <button
              class="crm-btn crm-btn-danger crm-btn-sm"
              @click="handleTrashOrPermanentDelete(activeThread)"
            >
              <Trash2 :size="14" />
              {{ activeThread.folder === 'Trash' || activeThread.folder === 'Drafts' ? '彻底删除' : '删除' }}
            </button>
          </div>
        </header>

        <!-- 编辑邮件归属条（支持调整公司、联系人和关联商机） -->
        <div
          v-if="editingAttributionThreadId === activeThread.id"
          class="edit-attr-banner"
        >
          <div class="ea-title">
            <Pencil :size="14" />
            <strong>编辑邮件归属</strong>
            <span class="ea-hint">调整后将同步归档至目标公司跟进动态</span>
          </div>
          <div class="ea-controls">
            <select v-model="editCompanyPick" class="crm-select" @change="onEditCompanyChange">
              <option value="">-- 请选择归属公司 --</option>
              <option
                v-for="comp in store.state.companies.filter((c) => !c.isBlacklisted)"
                :key="comp.id"
                :value="comp.id"
              >
                {{ comp.name }}
              </option>
            </select>
            <input
              v-model="editContactPick"
              class="crm-input"
              placeholder="联系人姓名"
            />
            <input
              v-model="editDealPick"
              class="crm-input"
              placeholder="可选：关联商机名称"
            />
            <div class="ea-btns">
              <button
                class="crm-btn crm-btn-primary crm-btn-sm"
                @click="submitEditAttribution(activeThread)"
              >
                保存归属
              </button>
              <button
                class="crm-btn crm-btn-outline crm-btn-sm"
                @click="editingAttributionThreadId = null"
              >
                取消
              </button>
            </div>
          </div>
        </div>

        <!-- 手写批注红线：公用邮箱或同一人代表多家公司，须先人工确认本次归属 -->
        <div v-if="activeThread.attributionStatus === 'pending_confirm'" class="conflict-banner">
          <div class="cb-title">
            <AlertTriangle :size="16" />
            <strong>公用邮箱 / 一人代表多家公司归属确认（会议手写修订）</strong>
          </div>
          <p class="cb-desc">
            {{ activeThread.conflictReason }}。确认归属前，本邮件仅限当前操作人核验，确认后将按权限同步至对应公司跟进时间线并向授权团队成员展示。
          </p>
          <div class="cb-controls">
            <select v-model="conflictCompanyPick" class="crm-select">
              <option value="">-- 请选择本次沟通归属公司 --</option>
              <option
                v-for="cand in activeThread.conflictCandidates"
                :key="cand.companyId"
                :value="cand.companyId"
              >
                {{ cand.companyName }}（联系人：{{ cand.contactName }} · {{ cand.reason }}）
              </option>
              <option
                v-for="comp in store.state.companies.filter((c) => !c.isBlacklisted)"
                :key="comp.id"
                :value="comp.id"
              >
                其他公司：{{ comp.name }}
              </option>
            </select>
            <input
              v-model="conflictDealPick"
              class="crm-input"
              placeholder="可选：关联商机名称（如 2027 店铺认证跟进）"
            />
            <button
              class="crm-btn crm-btn-primary crm-btn-sm"
              @click="submitConflictConfirm(activeThread)"
            >
              <CheckCircle2 :size="14" /> 确认归属并归档
            </button>
          </div>
        </div>

        <!-- 同主题往来会话串 -->
        <div class="messages-stack">
          <article
            v-for="msg in activeThread.messages"
            :key="msg.id"
            class="msg-card"
            :class="msg.direction"
          >
            <div class="msg-head">
              <div class="mh-left">
                <strong>{{ msg.fromName }}</strong>
                <span class="mh-addr">
                  &lt;{{ displayEmail(msg.fromEmail, msg.direction === 'inbound' && isThreadMasked(activeThread)) }}&gt;
                </span>
                <span class="mh-dir crm-badge" :class="msg.direction === 'inbound' ? 'crm-badge-brand' : 'crm-badge-info'">
                  {{ msg.direction === 'inbound' ? '客户来信' : '我方发出' }}
                </span>
              </div>
              <span class="mh-time tabular-nums">{{ msg.sentAt }}</span>
            </div>
            <div class="mh-to">
              收件人：{{ msg.toName }} &lt;{{ displayEmail(msg.toEmail, msg.direction === 'outbound' && isThreadMasked(activeThread)) }}&gt;
            </div>

            <pre class="msg-body">{{ msg.bodyText }}</pre>

            <div v-if="msg.attachments.length" class="msg-atts">
              <div v-for="att in msg.attachments" :key="att.id" class="att-card">
                <div class="att-info">
                  <Paperclip :size="14" />
                  <span>{{ att.name }}</span>
                  <small>{{ att.sizeLabel }}</small>
                </div>
                <div class="att-ops">
                  <button class="crm-btn crm-btn-outline crm-btn-sm" @click="previewAttachment = att">
                    <Eye :size="13" /> 预览
                  </button>
                  <button class="crm-btn crm-btn-outline crm-btn-sm" @click="simulateDownload(att)">
                    <Download :size="13" /> 下载
                  </button>
                </div>
              </div>
            </div>
          </article>
        </div>

        <div v-if="activeThread.followupStatus === 'pending'" class="reader-footer-bar">
          <span>该会话当前标记为「待跟进」</span>
          <button
            class="crm-btn crm-btn-outline crm-btn-sm"
            @click="emit('markFollowupDone', activeThread.id)"
          >
            <CheckCircle2 :size="14" /> 标记跟进已完成
          </button>
        </div>
      </template>
    </section>

    <!-- 附件预览弹窗 -->
    <div v-if="previewAttachment" class="att-modal-backdrop" @click.self="previewAttachment = null">
      <div class="att-modal crm-card">
        <header class="am-head">
          <strong>附件预览：{{ previewAttachment.name }}</strong>
          <button class="crm-btn crm-btn-outline crm-btn-sm" @click="previewAttachment = null">关闭</button>
        </header>
        <div class="am-body">
          <p class="am-meta">类型：{{ previewAttachment.mimeType }} · 大小：{{ previewAttachment.sizeLabel }}</p>
          <div class="am-preview-box">
            {{ previewAttachment.previewSummary }}
          </div>
        </div>
      </div>
    </div>

    <ConfirmDialog
      :open="Boolean(pendingPermanentDeleteThread)"
      title="确认彻底删除邮件"
      :description="`确定彻底删除「${pendingPermanentDeleteThread?.subject || ''}」？彻底删除后无法从已删除/草稿箱恢复。`"
      confirm-text="彻底删除"
      tone="danger"
      @confirm="confirmPermanentDeleteThread"
      @cancel="pendingPermanentDeleteThread = null"
    />
  </div>
</template>

<style scoped>
.mail-workspace {
  display: grid;
  grid-template-columns: 236px 340px minmax(0, 1fr);
  gap: 14px;
  align-items: stretch;
  min-height: 620px;
}

.mail-nav,
.mail-list,
.mail-reader {
  display: flex;
  flex-direction: column;
  overflow: hidden;
}

.mail-nav {
  padding: 14px 10px;
  gap: 12px;
}

.nav-section {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.nav-title {
  padding: 0 8px 4px;
  font-size: 11px;
  font-weight: 600;
  color: var(--crm-text-subtle);
  text-transform: uppercase;
  letter-spacing: 0.04em;
}

.nav-item {
  width: 100%;
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 7px 10px;
  border-radius: 7px;
  border: none;
  background: transparent;
  color: var(--crm-text);
  font-size: 13px;
  text-align: left;
  transition: background 0.14s, color 0.14s;
}

.nav-item:hover {
  background: var(--crm-bg-hover);
}

.nav-item.active {
  background: var(--crm-brand-soft);
  color: var(--crm-brand-active);
  font-weight: 600;
}

.nav-item.sub {
  padding: 5px 10px 5px 16px;
  font-size: 12px;
}

.nav-item-left {
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
}

.nav-count {
  font-size: 11px;
  color: var(--crm-text-muted);
}

.nav-divider {
  height: 1px;
  background: var(--crm-divider);
}

.mailbox-group {
  margin-top: 6px;
  padding: 8px;
  border-radius: var(--crm-radius-sm);
  background: var(--crm-bg-subtle);
}

.mb-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
}

.mb-name {
  font-size: 12px;
  font-weight: 600;
  color: var(--crm-ink);
}

.mb-email {
  font-size: 11px;
  color: var(--crm-text-muted);
  margin: 2px 0 6px;
  word-break: break-all;
}

.mb-folders {
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.list-toolbar {
  padding: 12px;
  border-bottom: 1px solid var(--crm-border);
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.search-box {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 0 10px;
  height: 36px;
  border: 1px solid var(--crm-border-strong);
  border-radius: var(--crm-radius-sm);
  background: #fff;
  color: var(--crm-text-muted);
}

.search-input {
  border: none;
  outline: none;
  width: 100%;
  font-size: 13px;
  color: var(--crm-text);
}

.noise-toggle {
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 12px;
  color: var(--crm-text-secondary);
  cursor: pointer;
}

.thread-scroll {
  overflow-y: auto;
  flex: 1;
}

.date-group-label {
  padding: 7px 14px;
  font-size: 11px;
  font-weight: 600;
  color: var(--crm-text-muted);
  background: var(--crm-bg-subtle);
  border-bottom: 1px solid var(--crm-divider);
}

.thread-row {
  width: 100%;
  text-align: left;
  padding: 12px 14px;
  border: none;
  border-bottom: 1px solid var(--crm-divider);
  background: #fff;
  display: flex;
  flex-direction: column;
  gap: 5px;
  transition: background 0.14s;
}

.thread-row:hover {
  background: var(--crm-bg-hover);
}

.thread-row.active {
  background: var(--crm-brand-soft);
}

.thread-row.unread .tr-sender,
.thread-row.unread .tr-subject {
  font-weight: 650;
  color: var(--crm-ink);
}

.tr-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.tr-sender {
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 13px;
  color: var(--crm-text);
}

.unread-dot {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: var(--crm-brand);
  flex-shrink: 0;
}

.tr-time {
  font-size: 11px;
  color: var(--crm-text-muted);
}

.tr-subject {
  font-size: 13px;
  color: var(--crm-ink);
  display: -webkit-box;
  -webkit-line-clamp: 1;
  -webkit-box-orient: vertical;
  overflow: hidden;
}

.tr-snippet {
  font-size: 12px;
  color: var(--crm-text-muted);
  display: -webkit-box;
  -webkit-line-clamp: 1;
  -webkit-box-orient: vertical;
  overflow: hidden;
}

.tr-tags {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
}

.att-indicator {
  color: var(--crm-text-muted);
  display: inline-flex;
}

.reader-head {
  padding: 16px 20px;
  border-bottom: 1px solid var(--crm-border);
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.rh-main h2 {
  font-size: 17px;
  color: var(--crm-ink);
  line-height: 1.4;
}

.rh-meta {
  margin-top: 8px;
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}

.company-link-btn {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 3px 9px;
  border-radius: 6px;
  border: 1px solid var(--crm-teal-border);
  background: var(--crm-teal-soft);
  color: var(--crm-teal);
  font-size: 12px;
  font-weight: 600;
}

.company-link-btn:hover {
  background: #ddeee8;
}

.rh-actions {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}

.edit-attr-banner {
  margin: 14px 20px 0;
  padding: 12px 16px;
  border-radius: var(--crm-radius-md);
  background: var(--crm-bg-subtle);
  border: 1px solid var(--crm-border-strong);
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.ea-title {
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 13px;
  color: var(--crm-ink);
  flex-wrap: wrap;
}

.ea-hint {
  font-size: 12px;
  font-weight: 400;
  color: var(--crm-text-muted);
}

.ea-controls {
  display: grid;
  grid-template-columns: 1.2fr 0.8fr 1fr auto;
  gap: 8px;
  align-items: center;
}

.ea-btns {
  display: flex;
  gap: 6px;
}

.conflict-banner {
  margin: 14px 20px 0;
  padding: 14px 16px;
  border-radius: var(--crm-radius-md);
  background: var(--crm-warning-soft);
  border: 1px solid #f2d59b;
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.cb-title {
  display: flex;
  align-items: center;
  gap: 6px;
  color: var(--crm-warning);
  font-size: 13px;
}

.cb-desc {
  font-size: 12px;
  color: var(--crm-text);
  line-height: 1.6;
}

.cb-controls {
  display: grid;
  grid-template-columns: 1.4fr 1fr auto;
  gap: 8px;
}

.messages-stack {
  padding: 16px 20px;
  display: flex;
  flex-direction: column;
  gap: 14px;
  overflow-y: auto;
  flex: 1;
}

.msg-card {
  border: 1px solid var(--crm-border);
  border-radius: var(--crm-radius-md);
  padding: 14px 16px;
  background: #fff;
}

.msg-card.outbound {
  background: var(--crm-bg-subtle);
}

.msg-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  flex-wrap: wrap;
}

.mh-left {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}

.mh-addr,
.mh-time,
.mh-to {
  font-size: 12px;
  color: var(--crm-text-muted);
}

.mh-to {
  margin-top: 4px;
}

.msg-body {
  margin: 12px 0 0;
  font-family: var(--crm-font-sans);
  font-size: 13px;
  line-height: 1.7;
  color: var(--crm-text);
  white-space: pre-wrap;
  word-break: break-word;
}

.msg-atts {
  margin-top: 12px;
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.att-card {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 8px 12px;
  border-radius: var(--crm-radius-sm);
  background: var(--crm-bg-subtle);
  border: 1px solid var(--crm-border);
}

.att-info {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 12px;
  color: var(--crm-ink);
}

.att-info small {
  color: var(--crm-text-muted);
}

.att-ops {
  display: flex;
  gap: 6px;
}

.reader-footer-bar {
  padding: 10px 20px;
  border-top: 1px solid var(--crm-border);
  background: var(--crm-bg-subtle);
  display: flex;
  align-items: center;
  justify-content: space-between;
  font-size: 12px;
  color: var(--crm-text-secondary);
}

.list-empty,
.reader-empty {
  padding: 36px 20px;
}

.att-modal-backdrop {
  position: fixed;
  inset: 0;
  z-index: 65;
  background: var(--crm-overlay);
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 20px;
}

.att-modal {
  width: min(520px, 100%);
  padding: 18px 20px;
}

.am-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 12px;
}

.am-meta {
  font-size: 12px;
  color: var(--crm-text-muted);
  margin-bottom: 10px;
}

.am-preview-box {
  padding: 14px;
  border-radius: var(--crm-radius-sm);
  background: var(--crm-bg-subtle);
  border: 1px solid var(--crm-border);
  font-size: 13px;
  line-height: 1.65;
}

@media (max-width: 1200px) {
  .mail-workspace {
    grid-template-columns: 210px 290px minmax(0, 1fr);
  }
  .cb-controls,
  .ea-controls {
    grid-template-columns: 1fr;
  }
}
</style>
