import { NextResponse } from 'next/server'
import { FOLDER_KEYS, type MailboxInfo } from '@/lib/mail-types'
import { errorResponse, requireSession } from '@/lib/server/errors'
import { mapFolders, withImap } from '@/lib/server/imap'

export const runtime = 'nodejs'
export const maxDuration = 30

export async function GET() {
  try {
    const session = await requireSession()
    const mailboxes = await withImap(session, async (client) => {
      const list = await client.list({ statusQuery: { unseen: true, messages: true } })
      const folders = mapFolders(list)
      return FOLDER_KEYS.map<MailboxInfo>((key) => {
        const box = folders[key]
        return {
          key,
          path: box?.path ?? null,
          unread: box?.status?.unseen ?? 0,
          total: box?.status?.messages ?? 0,
        }
      })
    })
    return NextResponse.json({ mailboxes }, { headers: { 'Cache-Control': 'no-store' } })
  } catch (error) {
    return errorResponse(error)
  }
}
