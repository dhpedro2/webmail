import { NextResponse } from 'next/server'
import { assertJson, errorResponse, MailError, requireSession } from '@/lib/server/errors'
import { requireFolder, withImap } from '@/lib/server/imap'
import { buildMessage } from '@/lib/server/smtp'

export const runtime = 'nodejs'
export const maxDuration = 60

export async function POST(request: Request) {
  try {
    assertJson(request)
    const session = await requireSession()
    const { storedRaw, draftUid } = await buildMessage(session, await request.json(), { requireRecipient: false })

    const uid = await withImap(session, async (client) => {
      const drafts = await requireFolder(client, 'drafts', true)
      if (!drafts) throw new MailError('not_found', 'Pasta de rascunhos não encontrada.')
      const appended = await client.append(drafts, storedRaw, ['\\Draft', '\\Seen'])
      if (draftUid) {
        const lock = await client.getMailboxLock(drafts)
        try {
          await client.messageDelete(String(draftUid), { uid: true })
        } finally {
          lock.release()
        }
      }
      return appended ? (appended.uid ?? null) : null
    })

    return NextResponse.json({ ok: true, uid })
  } catch (error) {
    return errorResponse(error)
  }
}
