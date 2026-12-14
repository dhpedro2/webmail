import 'server-only'
import type { ImapFlow } from 'imapflow'
import { simpleParser, type AddressObject, type ParsedMail } from 'mailparser'
import type { Address, AttachmentInfo, MessageDetail } from '@/lib/mail-types'
import { MailError } from './errors'
import { avatarHash, htmlToText } from './imap'

function flattenAddresses(value?: AddressObject | AddressObject[]): Address[] {
  if (!value) return []
  const list = Array.isArray(value) ? value : [value]
  return list.flatMap((obj) =>
    obj.value.flatMap((entry) =>
      entry.group
        ? entry.group.map((g) => ({ name: g.name ?? '', address: g.address ?? '' }))
        : [{ name: entry.name ?? '', address: entry.address ?? '' }],
    ),
  )
}

export function visibleAttachments(parsed: ParsedMail) {
  return parsed.attachments
    .map((attachment, index) => ({ attachment, index }))
    .filter(({ attachment }) => !attachment.related)
}

export async function loadParsedMessage(client: ImapFlow, uid: number) {
  const message = await client.fetchOne(String(uid), { uid: true, source: true, flags: true }, { uid: true })
  if (!message || !message.source) throw new MailError('not_found', 'Mensagem não encontrada. Ela pode ter sido movida ou excluída.')
  const parsed = await simpleParser(message.source, { skipTextToHtml: true })
  return { parsed, flags: message.flags ?? new Set<string>() }
}

export function toDetail(uid: number, parsed: ParsedMail, flags: Set<string>): MessageDetail {
  const attachments: AttachmentInfo[] = visibleAttachments(parsed).map(({ attachment, index }) => ({
    index,
    filename: attachment.filename || `anexo-${index + 1}`,
    contentType: attachment.contentType || 'application/octet-stream',
    size: attachment.size ?? attachment.content.length,
  }))
  const html = typeof parsed.html === 'string' && parsed.html.trim() ? parsed.html : null
  const references = Array.isArray(parsed.references)
    ? parsed.references
    : parsed.references
      ? [parsed.references]
      : []
  const from = flattenAddresses(parsed.from)[0] ?? { name: '', address: '' }
  return {
    uid,
    subject: parsed.subject?.trim() || '(sem assunto)',
    from,
    avatarHash: avatarHash(from.address),
    to: flattenAddresses(parsed.to),
    cc: flattenAddresses(parsed.cc),
    replyTo: flattenAddresses(parsed.replyTo),
    date: (parsed.date ?? new Date()).toISOString(),
    html,
    text: parsed.text?.trim() || (html ? htmlToText(html).replace(/\n{3,}/g, '\n\n').trim() : ''),
    messageId: parsed.messageId ?? null,
    references,
    attachments,
    seen: true,
    flagged: flags.has('\\Flagged'),
  }
}
