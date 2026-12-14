export const FOLDER_KEYS = ['inbox', 'sent', 'drafts', 'archive', 'spam', 'trash'] as const
export type FolderKey = (typeof FOLDER_KEYS)[number]

export function isFolderKey(value: unknown): value is FolderKey {
  return typeof value === 'string' && (FOLDER_KEYS as readonly string[]).includes(value)
}

export type MessageFilter = 'all' | 'unread' | 'read' | 'attachments'

export interface Address {
  name: string
  address: string
}

export interface MailboxInfo {
  key: FolderKey
  path: string | null
  unread: number
  total: number
}

export interface MessageSummary {
  uid: number
  subject: string
  from: Address
  to: Address[]
  date: string
  seen: boolean
  flagged: boolean
  hasAttachments: boolean
  preview: string
  avatarHash: string | null
}

export interface MessageListResponse {
  messages: MessageSummary[]
  total: number
  page: number
  pageSize: number
  missingFolder?: boolean
}

export interface AttachmentInfo {
  index: number
  filename: string
  contentType: string
  size: number
}

export interface MessageDetail {
  uid: number
  subject: string
  from: Address
  to: Address[]
  cc: Address[]
  replyTo: Address[]
  date: string
  html: string | null
  text: string
  messageId: string | null
  references: string[]
  attachments: AttachmentInfo[]
  seen: boolean
  flagged: boolean
  avatarHash: string | null
}

export interface OutgoingAttachment {
  filename: string
  contentType: string
  /** base64 encoded content */
  data: string
}

export interface OutgoingMessage {
  to: string
  cc?: string
  bcc?: string
  subject: string
  text: string
  inReplyTo?: string
  references?: string[]
  attachments?: OutgoingAttachment[]
  draftUid?: number
}
