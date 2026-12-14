import 'server-only'
import crypto from 'node:crypto'
import { ImapFlow, type FetchMessageObject, type ListResponse, type MessageStructureObject } from 'imapflow'
import iconv from 'iconv-lite'
import { decode as decodeQuotedPrintable } from 'libqp'
import type { ServerConfig } from '@/lib/providers'
import type { Address, FolderKey, MessageSummary } from '@/lib/mail-types'
import type { MailSession } from './session'

export function createImapClient(config: ServerConfig, email: string, password: string) {
  return new ImapFlow({
    host: config.host,
    port: config.port,
    secure: config.security === 'ssl',
    doSTARTTLS: config.security === 'starttls' ? true : config.security === 'none' ? false : undefined,
    auth: { user: email, pass: password },
    logger: false,
    connectionTimeout: 15_000,
    greetingTimeout: 10_000,
    socketTimeout: 60_000,
    disableAutoIdle: true,
  })
}

export async function testImapLogin(config: ServerConfig, email: string, password: string) {
  const client = createImapClient(config, email, password)
  client.on('error', () => {})
  await client.connect()
  await client.logout().catch(() => client.close())
}

/** Opens a short-lived IMAP connection per request, which fits serverless functions. */
export async function withImap<T>(session: MailSession, fn: (client: ImapFlow) => Promise<T>): Promise<T> {
  const client = createImapClient(session.imap, session.email, session.password)
  client.on('error', (err) => console.error('[mailvision] imap socket error', err?.message))
  await client.connect()
  try {
    return await fn(client)
  } finally {
    await client.logout().catch(() => client.close())
  }
}

const SPECIAL_USE: Record<FolderKey, string[]> = {
  inbox: ['\\Inbox'],
  sent: ['\\Sent'],
  drafts: ['\\Drafts'],
  archive: ['\\Archive', '\\All'],
  spam: ['\\Junk'],
  trash: ['\\Trash'],
}

const NAME_FALLBACK: Record<FolderKey, string[]> = {
  inbox: ['inbox'],
  sent: ['sent', 'sent items', 'sent mail', 'sent messages', 'enviados', 'itens enviados', 'enviadas'],
  drafts: ['drafts', 'draft', 'rascunhos'],
  archive: ['archive', 'archives', 'arquivo', 'arquivados', 'all mail', 'todos os e-mails'],
  spam: ['spam', 'junk', 'junk email', 'junk e-mail', 'bulk mail', 'lixo eletrônico'],
  trash: ['trash', 'deleted items', 'deleted messages', 'bin', 'lixeira', 'itens excluídos'],
}

export type FolderMap = Partial<Record<FolderKey, ListResponse>>

export function mapFolders(list: ListResponse[]): FolderMap {
  const result: FolderMap = {}
  const used = new Set<string>()
  for (const key of Object.keys(SPECIAL_USE) as FolderKey[]) {
    for (const flag of SPECIAL_USE[key]) {
      const match = list.find((box) => box.specialUse === flag && !used.has(box.path))
      if (match) {
        result[key] = match
        used.add(match.path)
        break
      }
    }
    if (!result[key]) {
      const match = list.find(
        (box) => !used.has(box.path) && NAME_FALLBACK[key].includes(box.name.toLowerCase()),
      )
      if (match) {
        result[key] = match
        used.add(match.path)
      }
    }
  }
  return result
}

export async function resolveFolders(client: ImapFlow) {
  return mapFolders(await client.list())
}

export async function requireFolder(client: ImapFlow, key: FolderKey, createIfMissing = false) {
  const folders = await resolveFolders(client)
  const existing = folders[key]
  if (existing) return existing.path
  if (!createIfMissing) return null
  const names: Record<FolderKey, string> = {
    inbox: 'INBOX',
    sent: 'Sent',
    drafts: 'Drafts',
    archive: 'Archive',
    spam: 'Junk',
    trash: 'Trash',
  }
  const created = await client.mailboxCreate(names[key])
  return created.path
}

function toAddress(value?: { name?: string; address?: string }): Address {
  return { name: value?.name?.trim() ?? '', address: value?.address?.trim() ?? '' }
}

function walk(node: MessageStructureObject | undefined, visit: (n: MessageStructureObject) => void) {
  if (!node) return
  visit(node)
  node.childNodes?.forEach((child) => walk(child, visit))
}

export function hasAttachments(structure?: MessageStructureObject) {
  let found = false
  walk(structure, (node) => {
    if (node.childNodes?.length) return
    const filename = node.dispositionParameters?.filename || node.parameters?.name
    if (node.disposition === 'attachment' || (filename && node.disposition !== 'inline')) found = true
  })
  return found
}

function findTextPart(structure?: MessageStructureObject) {
  let plain: MessageStructureObject | null = null
  let html: MessageStructureObject | null = null
  walk(structure, (node) => {
    if (node.childNodes?.length || node.disposition === 'attachment') return
    if (!plain && node.type === 'text/plain') plain = node
    if (!html && node.type === 'text/html') html = node
  })
  const node = (plain ?? html) as MessageStructureObject | null
  if (!node) return null
  return { node, key: node.part ?? '1', isHtml: node === html && !plain }
}

const ENTITIES: Record<string, string> = { nbsp: ' ', amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" }

export function htmlToText(html: string) {
  return html
    .replace(/<(style|script|head|title)[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<br\s*\/?>|<\/(p|div|tr|li|h\d)>/gi, '\n')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&(#x?[0-9a-f]+|[a-z]+);/gi, (match, entity: string) => {
      if (entity[0] === '#') {
        const code = entity[1]?.toLowerCase() === 'x' ? parseInt(entity.slice(2), 16) : parseInt(entity.slice(1), 10)
        return Number.isFinite(code) ? String.fromCodePoint(code) : ' '
      }
      return ENTITIES[entity.toLowerCase()] ?? match
    })
}

function decodePreview(buffer: Buffer, node: MessageStructureObject, alreadyDecoded: boolean, isHtml: boolean) {
  let bytes = buffer
  if (!alreadyDecoded) {
    const encoding = node.encoding?.toLowerCase()
    if (encoding === 'base64') {
      const clean = buffer.toString('ascii').replace(/[^A-Za-z0-9+/]/g, '')
      bytes = Buffer.from(clean.slice(0, clean.length - (clean.length % 4)), 'base64')
    } else if (encoding === 'quoted-printable') {
      bytes = decodeQuotedPrintable(buffer.toString('binary'))
    }
  }
  const charset = node.parameters?.charset?.toLowerCase() || 'utf-8'
  let text = iconv.encodingExists(charset) ? iconv.decode(bytes, charset) : bytes.toString('utf8')
  if (isHtml) text = htmlToText(text)
  return text
    .replace(/^>.*$/gm, '')
    .replace(/[\u200B-\u200D\uFEFF\u034F]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 220)
}

export function avatarHash(address: string) {
  if (!address) return null
  return crypto.createHash('sha256').update(address.trim().toLowerCase()).digest('hex')
}

/** Fetches envelope data plus a short text preview for a page of UIDs. */
export async function fetchSummaries(client: ImapFlow, uids: number[]): Promise<MessageSummary[]> {
  if (uids.length === 0) return []
  const messages: FetchMessageObject[] = []
  for await (const message of client.fetch(
    uids.join(','),
    { uid: true, flags: true, envelope: true, bodyStructure: true, internalDate: true },
    { uid: true },
  )) {
    messages.push(message)
  }

  const groups = new Map<string, number[]>()
  const textParts = new Map<number, ReturnType<typeof findTextPart>>()
  for (const message of messages) {
    const part = findTextPart(message.bodyStructure)
    textParts.set(message.uid, part)
    if (!part) continue
    const list = groups.get(part.key) ?? []
    list.push(message.uid)
    groups.set(part.key, list)
  }

  const previews = new Map<number, string>()
  for (const [key, groupUids] of groups) {
    for await (const message of client.fetch(
      groupUids.join(','),
      { uid: true, bodyParts: [{ key, maxLength: 3072 }] },
      { uid: true },
    )) {
      const part = textParts.get(message.uid)
      const buffer = message.bodyParts?.get(key)
      if (!part || !buffer) continue
      try {
        previews.set(
          message.uid,
          decodePreview(buffer, part.node, message.binaryParts?.has(key) ?? false, part.isHtml),
        )
      } catch {
        previews.set(message.uid, '')
      }
    }
  }

  const byUid = new Map(messages.map((m) => [m.uid, m]))
  return uids
    .map((uid) => byUid.get(uid))
    .filter((m): m is FetchMessageObject => Boolean(m))
    .map((message) => {
      const from = toAddress(message.envelope?.from?.[0] ?? message.envelope?.sender?.[0])
      const date = message.envelope?.date ?? message.internalDate ?? new Date()
      return {
        uid: message.uid,
        subject: message.envelope?.subject?.trim() || '(sem assunto)',
        from,
        to: (message.envelope?.to ?? []).map(toAddress),
        date: new Date(date).toISOString(),
        seen: message.flags?.has('\\Seen') ?? false,
        flagged: message.flags?.has('\\Flagged') ?? false,
        hasAttachments: hasAttachments(message.bodyStructure),
        preview: previews.get(message.uid) ?? '',
        avatarHash: avatarHash(from.address),
      }
    })
}

export function parseUid(value: string) {
  const uid = Number(value)
  return Number.isInteger(uid) && uid > 0 ? uid : null
}
