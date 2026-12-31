<script setup lang="ts">
import { computed, reactive, ref } from 'vue'
import {
  Inbox,
  MessageCircle,
  PenSquare,
  RefreshCw,
  Send,
  Server,
} from 'lucide-vue-next'
import type {
  BilingualTemplate,
  CrossBoxFolder,
  EmailCampaignBatch,
  InstantChatSession,
  MailAttachment,
  MailboxAccount,
  MailThread,
} from './emailTypes'
import {
  BILINGUAL_TEMPLATES,
  INITIAL_CAMPAIGN_BATCHES,
  INITIAL_CHAT_SESSIONS,
  INITIAL_MAIL_THREADS,
  INITIAL_MAILBOXES,
} from './localMock'
import MailInboxTab from './components/MailInboxTab.vue'
import InstantChatTab from './components/InstantChatTab.vue'
import CampaignMarketingTab from './components/CampaignMarketingTab.vue'
import MailboxSettingsTab from './components/MailboxSettingsTab.vue'
import ComposeMailModal from './components/ComposeMailModal.vue'
import {
  canEditCompanyForUser,
  formatNowTimestamp,
  notifyToast,
  useCrmStore,
} from '../../shared/crmSharedStore'
import { CrmPageHeader, CrmStatCard } from '../../shared/ui'

const store = useCrmStore()

type EmailTab = 'inbox' | 'chat' | 'campaign' | 'settings'
const activeTab = ref<EmailTab>('inbox')

const mailboxes = reactive<MailboxAccount[]>(JSON.parse(JSON.stringify(INITIAL_MAILBOXES)))
const threads = reactive<MailThread[]>(JSON.parse(JSON.stringify(INITIAL_MAIL_THREADS)))
const chatSessions = reactive<InstantChatSession[]>(JSON.parse(JSON.stringify(INITIAL_CHAT_SESSIONS)))
const campaignBatches = reactive<EmailCampaignBatch[]>(
  JSON.parse(JSON.stringify(INITIAL_CAMPAIGN_BATCHES))
)
const templates = reactive<BilingualTemplate[]>(JSON.parse(JSON.stringify(BILINGUAL_TEMPLATES)))

const activeScopeMode = ref<'cross' | 'single'>('cross')
const activeCrossFolder = ref<CrossBoxFolder>('inbox')
const activeMailboxId = ref<string>(mailboxes[0]?.id || '')
const activeSingleFolder = ref<string>('INBOX')
const selectedThreadId = ref<string | null>(threads[0]?.id || null)

const composeState = reactive<{
  open: boolean
  mode: 'new' | 'reply' | 'forward' | 'draft'
  toEmail: string
  toName: string
  companyId: string | null
  subject: string
  body: string
  threadId: string | null
}>({
  open: false,
  mode: 'new',
  toEmail: '',
  toName: '',
  companyId: null,
  subject: '',
  body: '',
  threadId: null,
})

const unreadEmailCount = computed(
  () => threads.filter((t) => t.isUnread && !t.isBounce && !t.isAutoReply).length
)
const pendingFollowupCount = computed(
  () => threads.filter((t) => t.followupStatus === 'pending').length
)
const conflictOrPoolCount = computed(
  () =>
    threads.filter(
      (t) => t.isPublicPoolReply || t.attributionStatus === 'pending_confirm'
    ).length
)
const todayCampaignSentCount = computed(() =>
  mailboxes.reduce((sum, m) => sum + (m.status === 'connected' ? m.sentToday : 0), 0)
)

const defaultComposeMailboxId = computed(() => {
  if (activeScopeMode.value === 'single') {
    const mb = mailboxes.find((m) => m.id === activeMailboxId.value && m.status === 'connected')
    if (mb) return mb.id
  }
  return (
    mailboxes.find((m) => m.isDefaultSend && m.status === 'connected')?.id ||
    mailboxes.find((m) => m.status === 'connected')?.id ||
    ''
  )
})

function onSelectCrossFolder(folder: CrossBoxFolder) {
  activeScopeMode.value = 'cross'
  activeCrossFolder.value = folder
  selectedThreadId.value = null
}

function onSelectSingleFolder(mailboxId: string, folder: string) {
  activeScopeMode.value = 'single'
  activeMailboxId.value = mailboxId
  activeSingleFolder.value = folder
  selectedThreadId.value = null
}

function onSelectThread(id: string | null) {
  selectedThreadId.value = id
  if (!id) return
  const th = threads.find((t) => t.id === id)
  if (th && th.isUnread) {
    th.isUnread = false
    th.messages.forEach((m) => (m.isUnread = false))
  }
}

function openNewCompose() {
  if (store.currentUser.value.role === 'auditor') {
    notifyToast('权限拦截：审核岗仅查阅审批资料，不可写信外联', 'warning')
    return
  }
  composeState.open = true
  composeState.mode = 'new'
  composeState.toEmail = ''
  composeState.toName = ''
  composeState.companyId = null
  composeState.subject = ''
  composeState.body = ''
  composeState.threadId = null
}

function openComposeFromThread(payload: {
  mode: 'reply' | 'forward' | 'draft'
  thread: MailThread
}) {
  if (store.currentUser.value.role === 'auditor') {
    notifyToast('权限拦截：审核岗不可对外发信', 'warning')
    return
  }
  const lastMsg = payload.thread.messages[payload.thread.messages.length - 1]
  composeState.open = true
  composeState.mode = payload.mode
  composeState.companyId = payload.thread.matchedCompanyId
  composeState.threadId = payload.thread.id
  if (payload.mode === 'reply') {
    composeState.toEmail = lastMsg?.direction === 'inbound' ? lastMsg.fromEmail : lastMsg?.toEmail || ''
    composeState.toName = lastMsg?.direction === 'inbound' ? lastMsg.fromName : lastMsg?.toName || ''
    composeState.subject = payload.thread.subject.startsWith('Re:')
      ? payload.thread.subject
      : `Re: ${payload.thread.subject}`
    composeState.body = `\n\n--- 原始邮件 (${lastMsg?.sentAt}) ---\n${lastMsg?.bodyText || ''}`
  } else if (payload.mode === 'forward') {
    composeState.toEmail = ''
    composeState.toName = ''
    composeState.subject = `Fwd: ${payload.thread.subject}`
    composeState.body = `\n\n--- 转发邮件 ---\n${lastMsg?.bodyText || ''}`
  } else {
    composeState.toEmail = lastMsg?.toEmail || ''
    composeState.toName = lastMsg?.toName || ''
    composeState.subject = lastMsg?.subject || payload.thread.subject
    composeState.body = lastMsg?.bodyText || ''
  }
}

function handleComposeSubmit(payload: {
  action: 'send' | 'draft'
  mailboxId: string
  toEmail: string
  toName: string
  ccEmail: string
  subject: string
  bodyText: string
  companyId: string | null
  threadId: string | null
  attachments: MailAttachment[]
}) {
  const mb = mailboxes.find((m) => m.id === payload.mailboxId)
  const nowStr = formatNowTimestamp()
  const newMsgId = `msg-${Date.now()}`

  if (payload.action === 'draft') {
    const newThread: MailThread = {
      id: `th-draft-${Date.now()}`,
      subject: payload.subject,
      mailboxId: payload.mailboxId,
      folder: 'Drafts',
      isUnread: false,
      isStarred: false,
      followupStatus: 'none',
      lastMessageAt: nowStr,
      dateGroupLabel: '今天 (草稿)',
      attributionStatus: payload.companyId ? 'auto_matched' : 'unmatched',
      matchedCompanyId: payload.companyId,
      matchedContactName: payload.toName || payload.toEmail,
      messages: [
        {
          id: newMsgId,
          threadId: '',
          mailboxId: payload.mailboxId,
          folder: 'Drafts',
          direction: 'outbound',
          fromEmail: mb?.email || '',
          fromName: store.currentUser.value.name,
          toEmail: payload.toEmail,
          toName: payload.toName,
          ccEmail: payload.ccEmail,
          subject: payload.subject,
          snippet: payload.bodyText.slice(0, 80),
          bodyText: payload.bodyText,
          sentAt: nowStr,
          isUnread: false,
          isStarred: false,
          followupStatus: 'none',
          attachments: payload.attachments,
        },
      ],
    }
    newThread.messages[0].threadId = newThread.id
    threads.unshift(newThread)
    selectedThreadId.value = newThread.id
    composeState.open = false
    notifyToast('已保存至草稿箱')
    return
  }

  // 发送动作
  if (mb) mb.sentToday += 1
  if (payload.threadId) {
    const existing = threads.find((t) => t.id === payload.threadId)
    if (existing) {
      existing.folder = existing.folder === 'Drafts' ? 'Sent' : existing.folder
      existing.lastMessageAt = nowStr
      existing.messages.push({
        id: newMsgId,
        threadId: existing.id,
        mailboxId: payload.mailboxId,
        folder: 'Sent',
        direction: 'outbound',
        fromEmail: mb?.email || '',
        fromName: store.currentUser.value.name,
        toEmail: payload.toEmail,
        toName: payload.toName,
        ccEmail: payload.ccEmail,
        subject: payload.subject,
        snippet: payload.bodyText.slice(0, 80),
        bodyText: payload.bodyText,
        sentAt: nowStr,
        isUnread: false,
        isStarred: false,
        followupStatus: 'none',
        attachments: payload.attachments,
      })
    }
  } else {
    const newThread: MailThread = {
      id: `th-sent-${Date.now()}`,
      subject: payload.subject,
      mailboxId: payload.mailboxId,
      folder: 'Sent',
      isUnread: false,
      isStarred: false,
      followupStatus: 'none',
      lastMessageAt: nowStr,
      dateGroupLabel: '今天 (2026-12-25)',
      attributionStatus: payload.companyId ? 'auto_matched' : 'unmatched',
      matchedCompanyId: payload.companyId,
      matchedContactName: payload.toName || payload.toEmail,
      messages: [
        {
          id: newMsgId,
          threadId: '',
          mailboxId: payload.mailboxId,
          folder: 'Sent',
          direction: 'outbound',
          fromEmail: mb?.email || '',
          fromName: store.currentUser.value.name,
          toEmail: payload.toEmail,
          toName: payload.toName,
          ccEmail: payload.ccEmail,
          subject: payload.subject,
          snippet: payload.bodyText.slice(0, 80),
          bodyText: payload.bodyText,
          sentAt: nowStr,
          isUnread: false,
          isStarred: false,
          followupStatus: 'none',
          attachments: payload.attachments,
        },
      ],
    }
    newThread.messages[0].threadId = newThread.id
    threads.unshift(newThread)
    selectedThreadId.value = newThread.id
  }

  // 规划稿 P7：销售发出邮件只更新最近联系时间，不更新最近有效沟通时间
  if (payload.companyId) {
    const comp = store.state.companies.find((c) => c.id === payload.companyId)
    if (comp && canEditCompanyForUser(comp, store.currentUser.value)) {
      store.recordCompanyFollowUp({
        companyId: payload.companyId,
        contactName: payload.toName,
        communicationMode: 'outbound_only',
        channel: 'email',
        title: `发出邮件：${payload.subject}`,
        summary: `通过 ${mb?.email || '工作邮箱'} 发送（单向发信仅更新最近联系时间）`,
      })
    }
  }

  store.pushBusEvent(
    '03 邮件',
    '06 公司客户',
    store.currentUser.value.name,
    `发送邮件「${payload.subject}」至 ${payload.toName}`
  )
  composeState.open = false
  notifyToast(`邮件已通过 ${mb?.email} 成功发出！`)
}

function handleConfirmAttribution(
  threadId: string,
  companyId: string,
  contactName: string,
  dealTitle: string
) {
  const th = threads.find((t) => t.id === threadId)
  if (!th) return
  th.attributionStatus = 'confirmed'
  th.matchedCompanyId = companyId
  th.matchedContactName = contactName
  th.matchedDealTitle = dealTitle || null
  th.conflictReason = undefined

  const comp = store.state.companies.find((c) => c.id === companyId)
  if (comp && canEditCompanyForUser(comp, store.currentUser.value)) {
    store.recordCompanyFollowUp({
      companyId,
      contactName,
      communicationMode: 'inbound_effective',
      channel: 'email',
      title: `人工确认公用邮箱归档：${th.subject}`,
      summary: `已确认本次沟通归属「${comp.name}」${dealTitle ? `（关联商机：${dealTitle}）` : ''}，历史原信已同步按日写入跟进动态。`,
    })
  }
  store.pushBusEvent(
    '03 邮件',
    '06 公司客户',
    store.currentUser.value.name,
    `人工确认公用邮箱邮件归属「${comp?.name || companyId}」并授权团队可见`
  )
  notifyToast(`已完成归属确认，邮件已归档至「${comp?.name}」并同步跟进动态！`)
}

function handleToggleStar(threadId: string) {
  const th = threads.find((t) => t.id === threadId)
  if (th) th.isStarred = !th.isStarred
}

function handleMarkFollowupDone(threadId: string) {
  const th = threads.find((t) => t.id === threadId)
  if (!th) return
  th.followupStatus = 'done'
  notifyToast('已将该往来邮件标记为跟进完成')
}

function handleMarkEffectiveInbound(threadId: string) {
  const th = threads.find((t) => t.id === threadId)
  if (!th) return
  if (!th.matchedCompanyId) {
    notifyToast('请先确认该邮件的归属公司后再记为有效回信', 'warning')
    return
  }
  const comp = store.state.companies.find((c) => c.id === th.matchedCompanyId)
  if (comp && !canEditCompanyForUser(comp, store.currentUser.value)) {
    notifyToast('权限拦截：请先认领该公海客户或切换至负责人视角后再记录有效沟通', 'warning')
    return
  }
  store.recordCompanyFollowUp({
    companyId: th.matchedCompanyId,
    contactName: th.matchedContactName || '联系人',
    communicationMode: 'inbound_effective',
    channel: 'email',
    title: `客户实质回信：${th.subject}`,
    summary: th.messages[th.messages.length - 1]?.snippet || '客户已作出有效回复',
  })
}

function handleCreateFollowupTask(thread: MailThread) {
  if (store.currentUser.value.role === 'auditor') {
    notifyToast('权限拦截：审核岗不可创建销售跟进日程', 'warning')
    return
  }
  if (!thread.matchedCompanyId) {
    notifyToast('公用邮箱或未匹配邮件请先在上方确认归属公司，再生成跟进任务', 'warning')
    return
  }
  const comp = store.state.companies.find((c) => c.id === thread.matchedCompanyId)
  const res = store.upsertSharedTask({
    targetType: 'company',
    targetId: thread.matchedCompanyId,
    targetName: comp?.name || '关联公司',
    contactName: thread.matchedContactName || '联系人',
    taskCategory: '客户回信',
    title: `处理客户回信：${thread.subject.slice(0, 36)}`,
    dueDate: '2026-12-26',
    dueTime: '14:00',
    ownerName: comp?.ownerName || store.currentUser.value.name,
    note: `来自 03 邮件一键转待办（所属邮箱：${
      mailboxes.find((m) => m.id === thread.mailboxId)?.email || ''
    }）`,
  })
  store.pushBusEvent(
    '03 邮件',
    '01 My工作台',
    store.currentUser.value.name,
    `${res.created ? '新建' : '沿用'}邮件跟进任务「${comp?.name}」`
  )
  notifyToast(
    res.created
      ? `已为「${comp?.name}」生成跟进任务并同步至 My工作台！`
      : `「${comp?.name}」已有未结「客户回信」任务，已按全局唯一规则自动沿用原任务！`
  )
}

function handleDeleteThread(threadId: string, mode: 'trash' | 'permanent') {
  if (store.currentUser.value.role === 'auditor') {
    notifyToast('权限拦截：审核岗不可删除邮件', 'warning')
    return
  }
  const idx = threads.findIndex((t) => t.id === threadId)
  if (idx === -1) return
  if (mode === 'trash') {
    threads[idx].folder = 'Trash'
    threads[idx].isUnread = false
    selectedThreadId.value = null
    notifyToast('已移入「已删除」，可在已删除文件夹中恢复或彻底删除', 'info')
  } else {
    const removed = threads.splice(idx, 1)[0]
    if (selectedThreadId.value === threadId) {
      selectedThreadId.value = threads[0]?.id || null
    }
    notifyToast(`已彻底删除邮件「${removed.subject}」`)
  }
}

function handleRestoreThread(threadId: string) {
  const th = threads.find((t) => t.id === threadId)
  if (!th) return
  th.folder = 'INBOX'
  notifyToast('已恢复至收件箱')
}

function handleSendChat(sessionId: string, text: string) {
  const session = chatSessions.find((s: any) => s.id === sessionId)
  if (!session) return
  const today = '2026-12-25'
  let dg = session.dayGroups.find((g: any) => g.date === today)
  if (!dg) {
    dg = { date: today, messages: [] }
    session.dayGroups.push(dg)
  }
  const now = formatNowTimestamp()
  dg.messages.push({
    id: `cm-${Date.now()}`,
    externalMsgId: `out-${Date.now()}`,
    direction: 'outbound',
    senderName: store.currentUser.value.name,
    text,
    timeLabel: now.slice(11),
  })
  session.lastActiveAt = now
  store.recordCompanyFollowUp({
    companyId: session.companyId,
    contactName: session.contactName,
    communicationMode: 'outbound_only',
    channel: 'chat',
    title: `${session.channel} 即时沟通发送`,
    summary: text,
  })
}

function handleUpdateSession(updated: InstantChatSession) {
  if (store.currentUser.value.role === 'auditor') {
    notifyToast('权限拦截：审核岗不可编辑会话绑定', 'warning')
    return
  }
  const idx = chatSessions.findIndex((s) => s.id === updated.id)
  if (idx === -1) return
  chatSessions[idx] = updated
  notifyToast(`已更新「${updated.companyName} · ${updated.contactName}」的会话绑定信息`)
}

function handleDeleteSession(sessionId: string) {
  if (store.currentUser.value.role === 'auditor') {
    notifyToast('权限拦截：审核岗不可删除会话记录', 'warning')
    return
  }
  const idx = chatSessions.findIndex((s) => s.id === sessionId)
  if (idx === -1) return
  const removed = chatSessions.splice(idx, 1)[0]
  notifyToast(`已删除「${removed.companyName}」的 ${removed.channel} 会话窗口（客户档案历史时间线保留）`, 'info')
}

function handleCreateCampaignBatch(batch: EmailCampaignBatch) {
  campaignBatches.unshift(batch)
}

function handleSaveTemplate(tpl: BilingualTemplate, isNew: boolean) {
  if (store.currentUser.value.role === 'auditor') {
    notifyToast('权限拦截：审核岗不可编辑营销模板', 'warning')
    return
  }
  if (isNew) {
    templates.unshift(tpl)
    notifyToast(`已新建营销模板「${tpl.name}」`)
  } else {
    const idx = templates.findIndex((t) => t.id === tpl.id)
    if (idx !== -1) templates[idx] = tpl
    notifyToast(`已保存营销模板「${tpl.name}」`)
  }
}

function handleDeleteTemplate(templateId: string) {
  if (store.currentUser.value.role === 'auditor') {
    notifyToast('权限拦截：审核岗不可删除营销模板', 'warning')
    return
  }
  if (templates.length <= 1) {
    notifyToast('至少需要保留 1 个营销模板', 'warning')
    return
  }
  const idx = templates.findIndex((t) => t.id === templateId)
  if (idx === -1) return
  const removed = templates.splice(idx, 1)[0]
  notifyToast(`已删除营销模板「${removed.name}」`, 'info')
}

function handleUpdateBatch(batchId: string, patch: { segmentName: string; timezoneStrategy: string }) {
  if (store.currentUser.value.role === 'auditor') {
    notifyToast('权限拦截：审核岗不可编辑营销批次', 'warning')
    return
  }
  const batch = campaignBatches.find((b) => b.id === batchId)
  if (!batch) return
  batch.segmentName = patch.segmentName
  batch.timezoneStrategy = patch.timezoneStrategy
  notifyToast(`已更新批次 ${batch.id} 信息`)
}

function handleDeleteBatch(batchId: string) {
  if (store.currentUser.value.role === 'auditor') {
    notifyToast('权限拦截：审核岗不可删除营销批次', 'warning')
    return
  }
  const idx = campaignBatches.findIndex((b) => b.id === batchId)
  if (idx === -1) return
  const removed = campaignBatches.splice(idx, 1)[0]
  notifyToast(`已删除营销批次 ${removed.id}`, 'info')
}

function handleSimulateReplyToTask(batchId: string, recipientEmail: string) {
  const batch = campaignBatches.find((b) => b.id === batchId)
  const rec = batch?.recipients.find((r) => r.email === recipientEmail)
  if (!batch || !rec) return
  rec.status = 'replied'
  batch.effectiveRepliesCount += 1
  batch.convertedTasksCount += 1

  if (rec.companyId) {
    const comp = store.state.companies.find((c) => c.id === rec.companyId)
    store.upsertSharedTask({
      targetType: 'company',
      targetId: rec.companyId,
      targetName: rec.targetName,
      contactName: rec.contactName,
      taskCategory: '客户回信',
      title: `分群营销有效回信跟进：${batch.segmentName}`,
      dueDate: '2026-12-26',
      dueTime: '10:30',
      ownerName: comp?.ownerName || store.currentUser.value.name,
      note: `来自邮件批次 ${batch.id} 有效回信自动转待办`,
    })
    if (comp && canEditCompanyForUser(comp, store.currentUser.value)) {
      store.recordCompanyFollowUp({
        companyId: rec.companyId,
        contactName: rec.contactName,
        communicationMode: 'inbound_effective',
        channel: 'email',
        title: `分群营销收到有效回信（批次 ${batch.id}）`,
        summary: `${rec.contactName} 已实质回复营销邮件，自动转入销售待办并更新有效沟通时间。`,
      })
    }
  }
  store.pushBusEvent(
    '03 邮件',
    '01 My工作台 / 06 公司客户',
    store.currentUser.value.name,
    `分群批次 ${batch.id} 收到「${rec.targetName}」有效回信并转入销售待办`
  )
  notifyToast(`已将「${rec.targetName}」有效回信转入 01 My工作台销售待办！`)
}

function handleAddMailbox(account: MailboxAccount) {
  mailboxes.unshift(account)
  notifyToast(`已绑定工作邮箱 ${account.email} 并完成收发连通测试！`)
}

function handleUpdateMailbox(account: MailboxAccount) {
  if (store.currentUser.value.role === 'auditor') {
    notifyToast('权限拦截：审核岗仅查阅审批资料，不可编辑邮箱配置', 'warning')
    return
  }
  const idx = mailboxes.findIndex((m) => m.id === account.id)
  if (idx === -1) return
  mailboxes[idx] = account
  if (!mailboxes.some((m) => m.id === activeMailboxId.value)) {
    activeMailboxId.value = mailboxes[0]?.id || ''
  }
  notifyToast(`已更新邮箱「${account.label}（${account.email}）」配置！`)
}

function handleDeleteMailbox(id: string) {
  if (store.currentUser.value.role === 'auditor') {
    notifyToast('权限拦截：审核岗仅查阅审批资料，不可删除邮箱配置', 'warning')
    return
  }
  const idx = mailboxes.findIndex((m) => m.id === id)
  if (idx === -1) return
  const removed = mailboxes.splice(idx, 1)[0]

  // 若删除默认发件箱且仍有已连接邮箱，自动顺位指定默认发件账号
  if (removed.isDefaultSend) {
    const nextConnected = mailboxes.find((m) => m.status === 'connected')
    if (nextConnected) {
      nextConnected.isDefaultSend = true
    }
  }

  // 若当前处于被删邮箱的单箱视图，安全回退到跨箱收件汇总
  if (activeScopeMode.value === 'single' && activeMailboxId.value === id) {
    activeScopeMode.value = 'cross'
    activeCrossFolder.value = 'inbox'
    activeMailboxId.value = mailboxes[0]?.id || ''
    selectedThreadId.value = null
  } else if (activeMailboxId.value === id) {
    activeMailboxId.value = mailboxes[0]?.id || ''
  }

  // 符合 PDF P10：历史原信与附件保留，仅标记来源邮箱已移除/归档
  threads.forEach((t) => {
    if (t.mailboxId === id) {
      t.archivedAfterUnbind = true
    }
  })

  notifyToast(`已删除邮箱配置「${removed.label}」（关联历史邮件已归档保留）`, 'info')
}

function handleSetDefaultMailbox(id: string) {
  mailboxes.forEach((m) => {
    m.isDefaultSend = m.id === id
  })
  const hit = mailboxes.find((m) => m.id === id)
  notifyToast(`已将 ${hit?.email} 设为默认发件账号`)
}

function handleToggleBindMailbox(id: string) {
  const mb = mailboxes.find((m) => m.id === id)
  if (!mb) return
  if (mb.status === 'connected') {
    mb.status = 'unbound'
    mb.isDefaultSend = false
    mb.testStatus = {
      receiveOk: false,
      sendOk: false,
      testedAt: formatNowTimestamp(),
      message: '已解绑停止同步新邮件，历史原信、正文与附件永久保留在 CRM',
    }
    threads.forEach((t) => {
      if (t.mailboxId === id) t.archivedAfterUnbind = true
    })
    notifyToast(`已解绑 ${mb.email}，同步已停止，历史原信与附件已永久保留！`, 'info')
  } else {
    mb.status = 'connected'
    mb.lastSyncedAt = formatNowTimestamp()
    mb.testStatus = {
      receiveOk: true,
      sendOk: true,
      testedAt: formatNowTimestamp(),
      message: `${mb.protocol} / SMTP 重新绑定并测试通过`,
    }
    notifyToast(`已重新绑定并恢复同步：${mb.email}`)
  }
}

function handleTestMailboxConnection(id: string) {
  const mb = mailboxes.find((m) => m.id === id)
  if (!mb) return
  const now = formatNowTimestamp()
  mb.lastSyncedAt = now
  mb.testStatus = {
    receiveOk: true,
    sendOk: true,
    testedAt: now,
    message: `${mb.protocol} 收件 (${mb.imapHost}:${mb.imapPort}) 与 SMTP 发件 (${mb.smtpHost}:${mb.smtpPort}) 测试均通过`,
  }
  notifyToast(`${mb.email} 收发测试通过！`)
}

function syncAllMailboxes() {
  const now = formatNowTimestamp()
  mailboxes.forEach((m) => {
    if (m.status === 'connected') m.lastSyncedAt = now
  })
  notifyToast('已完成多邮箱 IMAP 增量收件同步与客户归档校验')
}
</script>

<template>
  <div class="email-module">
    <CrmPageHeader
      code="03"
      title="邮件"
      subtitle="多工作邮箱 IMAP/SMTP 统一收发、公用邮箱归属确认、WhatsApp/微信即时会话归档与两类客群合规分群营销（负责人：单林涛）"
    >
      <template #badges>
        <span class="crm-badge crm-badge-teal">
          当前视角：{{ store.currentUser.value.name }}（{{ store.currentUser.value.roleLabel }}）
        </span>
      </template>
      <template #actions>
        <button class="crm-btn crm-btn-outline" @click="syncAllMailboxes">
          <RefreshCw :size="14" /> 同步全部邮箱
        </button>
        <button class="crm-btn crm-btn-primary" @click="openNewCompose">
          <PenSquare :size="14" /> 撰写新邮件
        </button>
      </template>
    </CrmPageHeader>

    <!-- 顶部 4 项核心 KPI -->
    <section class="kpi-row">
      <CrmStatCard
        label="跨箱未读邮件"
        :value="unreadEmailCount"
        unit="封"
        hint="已过滤退信与自动回复"
        tone="brand"
        clickable
        :active="activeTab === 'inbox' && activeCrossFolder === 'unread'"
        @click="activeTab = 'inbox'; onSelectCrossFolder('unread')"
      />
      <CrmStatCard
        label="待跟进回信"
        :value="pendingFollowupCount"
        unit="串"
        hint="可一键转为 01 My工作台日程"
        tone="teal"
        clickable
        :active="activeTab === 'inbox' && activeCrossFolder === 'pending_followup'"
        @click="activeTab = 'inbox'; onSelectCrossFolder('pending_followup')"
      />
      <CrmStatCard
        label="公海回信 / 归属待确认"
        :value="conflictOrPoolCount"
        unit="项"
        hint="公海回信优先提醒 · 公用邮箱人工定归属"
        tone="danger"
        clickable
        @click="activeTab = 'inbox'; onSelectCrossFolder('inbox')"
      />
      <CrmStatCard
        label="今日多箱累计发信"
        :value="todayCampaignSentCount"
        unit="封"
        hint="含单发与分群营销（受单箱日限额保护）"
        clickable
        @click="activeTab = 'campaign'"
      />
    </section>

    <!-- 模块内 4 大工作台 Tab -->
    <nav class="module-tabs">
      <button class="m-tab" :class="{ active: activeTab === 'inbox' }" @click="activeTab = 'inbox'">
        <Inbox :size="15" /> 邮箱收发与归档
      </button>
      <button class="m-tab" :class="{ active: activeTab === 'chat' }" @click="activeTab = 'chat'">
        <MessageCircle :size="15" /> 即时会话（WhatsApp / 微信 / 官网）
      </button>
      <button class="m-tab" :class="{ active: activeTab === 'campaign' }" @click="activeTab = 'campaign'">
        <Send :size="15" /> 分群营销（调用线索 &amp; 公司客群）
      </button>
      <button class="m-tab" :class="{ active: activeTab === 'settings' }" @click="activeTab = 'settings'">
        <Server :size="15" /> 多邮箱绑定与测试
      </button>
    </nav>

    <MailInboxTab
      v-if="activeTab === 'inbox'"
      :mailboxes="mailboxes"
      :threads="threads"
      :selected-thread-id="selectedThreadId"
      :active-scope-mode="activeScopeMode"
      :active-cross-folder="activeCrossFolder"
      :active-mailbox-id="activeMailboxId"
      :active-single-folder="activeSingleFolder"
      @update:selected-thread-id="onSelectThread"
      @select-cross-folder="onSelectCrossFolder"
      @select-single-folder="onSelectSingleFolder"
      @compose="openComposeFromThread"
      @confirm-attribution="handleConfirmAttribution"
      @toggle-star="handleToggleStar"
      @mark-followup-done="handleMarkFollowupDone"
      @mark-effective-inbound="handleMarkEffectiveInbound"
      @create-followup-task="handleCreateFollowupTask"
      @delete-thread="handleDeleteThread"
      @restore-thread="handleRestoreThread"
    />

    <InstantChatTab
      v-else-if="activeTab === 'chat'"
      :sessions="chatSessions"
      @send-chat="handleSendChat"
      @update-session="handleUpdateSession"
      @delete-session="handleDeleteSession"
    />

    <CampaignMarketingTab
      v-else-if="activeTab === 'campaign'"
      :mailboxes="mailboxes"
      :batches="campaignBatches"
      :templates="templates"
      @create-batch="handleCreateCampaignBatch"
      @simulate-reply-to-task="handleSimulateReplyToTask"
      @save-template="handleSaveTemplate"
      @delete-template="handleDeleteTemplate"
      @update-batch="handleUpdateBatch"
      @delete-batch="handleDeleteBatch"
    />

    <MailboxSettingsTab
      v-else
      :mailboxes="mailboxes"
      @add-mailbox="handleAddMailbox"
      @update-mailbox="handleUpdateMailbox"
      @delete-mailbox="handleDeleteMailbox"
      @set-default="handleSetDefaultMailbox"
      @toggle-bind="handleToggleBindMailbox"
      @test-connection="handleTestMailboxConnection"
    />

    <ComposeMailModal
      :open="composeState.open"
      :mailboxes="mailboxes"
      :default-mailbox-id="defaultComposeMailboxId"
      :initial-mode="composeState.mode"
      :initial-to-email="composeState.toEmail"
      :initial-to-name="composeState.toName"
      :initial-company-id="composeState.companyId"
      :initial-subject="composeState.subject"
      :initial-body="composeState.body"
      :initial-thread-id="composeState.threadId"
      @close="composeState.open = false"
      @submit="handleComposeSubmit"
    />
  </div>
</template>

<style scoped>
.email-module {
  display: flex;
  flex-direction: column;
  gap: 16px;
  min-width: 0;
}

.kpi-row {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 14px;
}

.module-tabs {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
  border-bottom: 1px solid var(--crm-border);
  padding-bottom: 10px;
}

.m-tab {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  height: 36px;
  padding: 0 14px;
  border-radius: var(--crm-radius-sm);
  border: 1px solid var(--crm-border-strong);
  background: #fff;
  color: var(--crm-text-secondary);
  font-size: 13px;
  font-weight: 500;
  transition: all 0.15s ease;
}

.m-tab:hover {
  border-color: var(--crm-brand-border);
  color: var(--crm-brand-active);
}

.m-tab.active {
  background: var(--crm-brand-soft);
  border-color: var(--crm-brand-border);
  color: var(--crm-brand-active);
  font-weight: 600;
}

@media (max-width: 1100px) {
  .kpi-row {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}
</style>
