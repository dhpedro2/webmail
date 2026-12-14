import { NextResponse } from 'next/server'
import type { SearchObject } from 'imapflow'
import { isFolderKey, type MessageFilter, type MessageListResponse } from '@/lib/mail-types'
import { errorResponse, MailError, requireSession } from '@/lib/server/errors'
import { fetchSummaries, hasAttachments, resolveFolders, withImap } from '@/lib/server/imap'

export const runtime = 'nodejs'
export const maxDuration = 60

const PAGE_SIZE = 30
const ATTACHMENT_SCAN_LIMIT = 400
const FILTERS: MessageFilter[] = ['all', 'unread', 'read', 'attachments']

export async function GET(request: Request) {
  try {
    const session = await requireSession()
    const params = new URL(request.url).searchParams
    const folder = params.get('folder') ?? 'inbox'
    if (!isFolderKey(folder)) throw new MailError('validation', 'Pasta inválida.')
    const filter = (FILTERS.includes(params.get('filter') as MessageFilter) ? params.get('filter') : 'all') as MessageFilter
    const page = Math.min(Math.max(Number.parseInt(params.get('page') ?? '1', 10) || 1, 1), 1000)
    const q = (params.get('q') ?? '').trim().slice(0, 200)
    const isGmail = session.providerId === 'gmail'

    const result = await withImap<MessageListResponse>(session, async (client) => {
      const folders = await resolveFolders(client)
      const box = folders[folder]
      if (!box) return { messages: [], total: 0, page, pageSize: PAGE_SIZE, missingFolder: true }

      const lock = await client.getMailboxLock(box.path, { readOnly: true })
      try {
        const query: SearchObject = {}
        if (filter === 'unread') query.seen = false
        if (filter === 'read') query.seen = true
        if (filter === 'attachments' && isGmail) query.gmraw = 'has:attachment'
        if (q) query.or = [{ from: q }, { to: q }, { subject: q }, { body: q }]
        if (Object.keys(query).length === 0) query.all = true

        const found = await client.search(query, { uid: true })
        let uids = (found || []).sort((a, b) => b - a)

        if (filter === 'attachments' && !isGmail && uids.length > 0) {
          const candidates = uids.slice(0, ATTACHMENT_SCAN_LIMIT)
          const withFiles = new Set<number>()
          for await (const message of client.fetch(candidates.join(','), { uid: true, bodyStructure: true }, { uid: true })) {
            if (hasAttachments(message.bodyStructure)) withFiles.add(message.uid)
          }
          uids = candidates.filter((uid) => withFiles.has(uid))
        }

        const pageUids = uids.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE)
        const messages = await fetchSummaries(client, pageUids)
        return { messages, total: uids.length, page, pageSize: PAGE_SIZE }
      } finally {
        lock.release()
      }
    })

    return NextResponse.json(result, { headers: { 'Cache-Control': 'no-store' } })
  } catch (error) {
    return errorResponse(error)
  }
}
