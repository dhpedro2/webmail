import 'server-only'
import crypto from 'node:crypto'
import nodemailer from 'nodemailer'
import MailComposer from 'nodemailer/lib/mail-composer'
import addressparser from 'nodemailer/lib/addressparser'
import { isValidEmail, type ServerConfig } from '@/lib/providers'
import type { OutgoingMessage } from '@/lib/mail-types'
import { MailError } from './errors'
import type { MailSession } from './session'

export function createSmtpTransport(config: ServerConfig, email: string, password: string) {
  return nodemailer.createTransport({
    host: config.host,
    port: config.port,
    secure: config.security === 'ssl',
    requireTLS: config.security === 'starttls',
    ignoreTLS: config.security === 'none',
    auth: { user: email, pass: password },
    connectionTimeout: 15_000,
    greetingTimeout: 10_000,
    socketTimeout: 60_000,
  })
}

export async function testSmtpLogin(config: ServerConfig, email: string, password: string) {
  const transport = createSmtpTransport(config, email, password)
  try {
    await transport.verify()
  } finally {
    transport.close()
  }
}

const MAX_RECIPIENTS = 50
const MAX_TEXT = 500_000
const MAX_ATTACHMENT_BYTES = 3 * 1024 * 1024

function parseRecipients(value: string | undefined, label: string) {
  if (!value?.trim()) return []
  const parsed = addressparser(value, { flatten: true }) as { name: string; address: string }[]
  for (const entry of parsed) {
    if (!isValidEmail(entry.address)) {
      throw new MailError('validation', `Endereço inválido em "${label}": ${entry.address || entry.name}`)
    }
  }
  return parsed.map((entry) => (entry.name ? { name: entry.name, address: entry.address } : entry.address))
}

function escapeHtml(value: string) {
  return value.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!)
}

function textToHtml(text: string) {
  const lines = escapeHtml(text).split('\n')
  return `<div style="font-family:Arial,Helvetica,sans-serif;font-size:14px;line-height:1.5">${lines
    .map((line) =>
      line.startsWith('&gt;')
        ? `<div style="color:#555;border-left:2px solid #ccc;padding-left:8px">${line.replace(/^(&gt;\s?)+/, '')}</div>`
        : `<div>${line || '<br>'}</div>`,
    )
    .join('')}</div>`
}

/** Validates the untrusted payload and builds a raw RFC 5322 message. */
export async function buildMessage(session: MailSession, input: unknown, { requireRecipient }: { requireRecipient: boolean }) {
  const body = (input ?? {}) as Partial<OutgoingMessage>
  const str = (v: unknown, max: number) => (typeof v === 'string' ? v.slice(0, max) : '')

  const to = parseRecipients(str(body.to, 5000), 'Para')
  const cc = parseRecipients(str(body.cc, 5000), 'Cc')
  const bcc = parseRecipients(str(body.bcc, 5000), 'Cco')
  const total = to.length + cc.length + bcc.length
  if (requireRecipient && total === 0) throw new MailError('validation', 'Informe pelo menos um destinatário.')
  if (total > MAX_RECIPIENTS) throw new MailError('validation', `Máximo de ${MAX_RECIPIENTS} destinatários por mensagem.`)

  const subject = str(body.subject, 900).replace(/[\r\n]+/g, ' ')
  const text = str(body.text, MAX_TEXT)

  const rawAttachments = Array.isArray(body.attachments) ? body.attachments.slice(0, 20) : []
  let attachmentBytes = 0
  const attachments = rawAttachments.map((a) => {
    const content = Buffer.from(str(a?.data, 5_000_000), 'base64')
    attachmentBytes += content.length
    return {
      filename: str(a?.filename, 200).replace(/[\r\n/\\]/g, '_') || 'anexo',
      contentType: /^[\w.+-]+\/[\w.+-]+$/.test(str(a?.contentType, 100)) ? a.contentType : 'application/octet-stream',
      content,
    }
  })
  if (attachmentBytes > MAX_ATTACHMENT_BYTES) {
    throw new MailError('validation', 'Os anexos ultrapassam o limite de 3 MB por mensagem.')
  }

  const inReplyTo = /^<[^<>\s]{1,900}>$/.test(str(body.inReplyTo, 1000)) ? body.inReplyTo : undefined
  const references = Array.isArray(body.references)
    ? body.references.filter((r) => typeof r === 'string' && /^<[^<>\s]{1,900}>$/.test(r)).slice(-30)
    : undefined

  const options = {
    from: session.email,
    to,
    cc,
    bcc,
    subject,
    text,
    html: textToHtml(text),
    inReplyTo,
    references,
    attachments,
    messageId: `<${crypto.randomUUID()}@${session.email.split('@')[1] ?? 'mailvision.local'}>`,
    date: new Date(),
  }
  // The transmitted copy must not reveal Bcc recipients; the stored copy keeps them for the sender.
  const raw = await new MailComposer(options).compile().build()
  const storedNode = new MailComposer(options).compile()
  storedNode.keepBcc = true
  const storedRaw = await storedNode.build()
  const recipients = [...to, ...cc, ...bcc].map((r) => (typeof r === 'string' ? r : r.address))
  const draftUid = Number.isInteger(body.draftUid) && body.draftUid! > 0 ? body.draftUid : undefined
  return { raw, storedRaw, recipients, draftUid }
}

export async function sendRaw(session: MailSession, raw: Buffer, recipients: string[]) {
  const transport = createSmtpTransport(session.smtp, session.email, session.password)
  try {
    await transport.sendMail({ envelope: { from: session.email, to: recipients }, raw })
  } finally {
    transport.close()
  }
}
