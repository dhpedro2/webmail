import { formatAddress, formatFullDate } from './format'
import type { Address, AttachmentInfo, FolderKey, MessageDetail } from './mail-types'

export interface ForwardedAttachment extends AttachmentInfo {
  url: string
}

export interface ComposeInitial {
  title: string
  to: string
  cc: string
  bcc: string
  subject: string
  text: string
  inReplyTo?: string
  references?: string[]
  draftUid?: number
  forwarded?: ForwardedAttachment[]
}

export type ComposeMode = 'reply' | 'replyAll' | 'forward'

export const EMPTY_COMPOSE: ComposeInitial = { title: 'Nova mensagem', to: '', cc: '', bcc: '', subject: '', text: '' }

function prefixed(subject: string, prefix: 'Re' | 'Enc') {
  const pattern = prefix === 'Re' ? /^(re|res|resp)\s*:/i : /^(fwd?|enc|encaminhada)\s*:/i
  return pattern.test(subject.trim()) ? subject : `${prefix}: ${subject}`
}

function join(addresses: Address[]) {
  return addresses.map(formatAddress).join(', ')
}

function quote(text: string) {
  return text
    .split('\n')
    .map((line) => `> ${line}`)
    .join('\n')
}

export function buildReply(message: MessageDetail, mode: ComposeMode, selfEmail: string, folder: FolderKey): ComposeInitial {
  const self = selfEmail.toLowerCase()
  const notSelf = (a: Address) => a.address.toLowerCase() !== self
  const references = [...message.references, ...(message.messageId ? [message.messageId] : [])]

  if (mode === 'forward') {
    const header = [
      '---------- Mensagem encaminhada ----------',
      `De: ${formatAddress(message.from)}`,
      `Data: ${formatFullDate(message.date)}`,
      `Assunto: ${message.subject}`,
      `Para: ${join(message.to)}`,
      message.cc.length ? `Cc: ${join(message.cc)}` : null,
    ]
      .filter(Boolean)
      .join('\n')
    return {
      title: 'Encaminhar',
      to: '',
      cc: '',
      bcc: '',
      subject: prefixed(message.subject, 'Enc'),
      text: `\n\n${header}\n\n${message.text}`,
      forwarded: message.attachments.map((a) => ({
        ...a,
        url: `/api/messages/${message.uid}/attachments/${a.index}?folder=${folder}`,
      })),
    }
  }

  const sentByMe = !notSelf(message.from)
  const primary = sentByMe ? message.to : message.replyTo.length ? message.replyTo : [message.from]
  const cc = mode === 'replyAll' ? [...(sentByMe ? [] : message.to), ...message.cc].filter(notSelf) : []
  const primaryAddresses = new Set(primary.map((a) => a.address.toLowerCase()))

  return {
    title: mode === 'replyAll' ? 'Responder a todos' : 'Responder',
    to: join(primary),
    cc: join(cc.filter((a) => !primaryAddresses.has(a.address.toLowerCase()))),
    bcc: '',
    subject: prefixed(message.subject, 'Re'),
    text: `\n\nEm ${formatFullDate(message.date)}, ${formatAddress(message.from)} escreveu:\n${quote(message.text)}`,
    inReplyTo: message.messageId ?? undefined,
    references,
  }
}

export function draftToCompose(message: MessageDetail): ComposeInitial {
  return {
    title: 'Rascunho',
    to: join(message.to),
    cc: join(message.cc),
    bcc: '',
    subject: message.subject === '(sem assunto)' ? '' : message.subject,
    text: message.text,
    draftUid: message.uid,
    forwarded: message.attachments.map((a) => ({
      ...a,
      url: `/api/messages/${message.uid}/attachments/${a.index}?folder=drafts`,
    })),
  }
}
