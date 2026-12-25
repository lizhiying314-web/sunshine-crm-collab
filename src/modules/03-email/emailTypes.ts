/* ==========================================================================
   03 邮件模块 — 局部类型定义（严格隔离于 src/modules/03-email/）
   ========================================================================== */

export type MailProtocol = 'IMAP' | 'POP3'
export type EncryptionType = 'SSL/TLS' | 'STARTTLS' | 'None'
export type MailboxStatus = 'connected' | 'unbound' | 'error'

export interface MailboxAccount {
  id: string
  label: string
  email: string
  ownerName: string
  protocol: MailProtocol
  imapHost: string
  imapPort: number
  smtpHost: string
  smtpPort: number
  encryption: EncryptionType
  authMode: 'OAuth2 授权' | '应用专用密码' | '账号密码'
  syncRangeDays: 30 | 90 | 365
  dailySendLimit: number
  sentToday: number
  isDefaultSend: boolean
  status: MailboxStatus
  customFolders: string[]
  lastSyncedAt: string
  testStatus?: {
    receiveOk: boolean
    sendOk: boolean
    testedAt: string
    message: string
  }
}

export type CrossBoxFolder =
  | 'inbox'
  | 'unread'
  | 'starred'
  | 'pending_followup'
  | 'done'
  | 'drafts'
  | 'sent'
  | 'trash'
  | 'spam'

export type SingleBoxFolder = 'INBOX' | 'Drafts' | 'Sent' | 'Trash' | 'Junk' | string

export interface MailAttachment {
  id: string
  name: string
  sizeLabel: string
  mimeType: string
  previewSummary: string
}

export interface MailMessage {
  id: string
  threadId: string
  mailboxId: string
  folder: SingleBoxFolder
  direction: 'inbound' | 'outbound'
  fromEmail: string
  fromName: string
  toEmail: string
  toName: string
  ccEmail?: string
  subject: string
  snippet: string
  bodyText: string
  sentAt: string
  isUnread: boolean
  isStarred: boolean
  followupStatus: 'none' | 'pending' | 'done'
  isAutoReply?: boolean
  isBounce?: boolean
  attachments: MailAttachment[]
}

export type AttributionStatus = 'auto_matched' | 'pending_confirm' | 'confirmed' | 'unmatched'

export interface ConflictCandidate {
  companyId: string
  companyName: string
  contactName: string
  reason: string
}

export interface MailThread {
  id: string
  subject: string
  mailboxId: string
  folder: SingleBoxFolder
  isUnread: boolean
  isStarred: boolean
  followupStatus: 'none' | 'pending' | 'done'
  lastMessageAt: string
  dateGroupLabel: string
  attributionStatus: AttributionStatus
  matchedCompanyId: string | null
  matchedContactName: string | null
  matchedDealTitle?: string | null
  conflictReason?: string
  conflictCandidates?: ConflictCandidate[]
  isPublicPoolReply?: boolean
  isAutoReply?: boolean
  isBounce?: boolean
  archivedAfterUnbind?: boolean
  messages: MailMessage[]
}

export type InstantChannel = 'WhatsApp' | '微信' | '官网咨询'

export interface InstantChatMessage {
  id: string
  externalMsgId: string
  direction: 'inbound' | 'outbound'
  senderName: string
  text: string
  timeLabel: string
  mergedDuplicateCount?: number
}

export interface InstantChatDayGroup {
  date: string
  messages: InstantChatMessage[]
}

export interface InstantChatSession {
  id: string
  channel: InstantChannel
  channelAccount: string
  companyId: string
  companyName: string
  contactName: string
  authScopeNote: string
  unreadCount: number
  lastActiveAt: string
  dayGroups: InstantChatDayGroup[]
}

export interface BilingualTemplate {
  id: string
  name: string
  category: '注册邀约' | '续费提醒' | '认证补件' | '展会回访'
  subjectEn: string
  subjectZh: string
  bodyEn: string
  bodyZh: string
}

export interface CampaignRecipientSnapshot {
  targetName: string
  contactName: string
  email: string
  status: 'sent' | 'delivered' | 'replied' | 'bounced' | 'excluded_unsub' | 'excluded_blacklist' | 'excluded_missing'
  reason?: string
  companyId?: string
  convertedRegistered?: boolean
  convertedPaid?: boolean
}

export interface EmailCampaignBatch {
  id: string
  createdAt: string
  segmentSource: 'lead_segment' | 'company_segment'
  segmentId: string
  segmentName: string
  mailboxId: string
  mailboxEmail: string
  templateName: string
  languageMode: 'bilingual' | 'en' | 'zh'
  timezoneStrategy: string
  totalMatched: number
  dedupedDeliverable: number
  excludedUnsubscribed: number
  excludedBlacklisted: number
  excludedMissing: number
  sentCount: number
  deliveredCount: number
  bouncedCount: number
  effectiveRepliesCount: number
  convertedTasksCount: number
  registeredCount: number
  paidCount: number
  recipients: CampaignRecipientSnapshot[]
}
