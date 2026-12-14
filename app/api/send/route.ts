import { NextResponse } from 'next/server'
import { assertJson, errorResponse, toMailError } from '@/lib/server/errors'
import { requireSession } from '@/lib/server/errors'
import { requireFolder, withImap } from '@/lib/server/imap'
import { buildMessage, sendRaw } from '@/lib/server/smtp'

export const runtime = 'nodejs'
export const maxDuration = 60

export async function POST(request: Request) {
  try {
    assertJson(request)
    const session = await requireSession()
    const { raw, storedRaw, recipients, draftUid } = await buildMessage(session, await request.json(), {
      requireRecipient: true,
    })

    try {
      await sendRaw(session, raw, recipients)
    } catch (error) {
      return errorResponse(toMailError(error, 'smtp'), 'smtp')
    }

    // Delivery already succeeded; failures below only affect the local copy, so report them as warnings.
    let warning: string | null = null
    if (!session.savesSent || draftUid) {
      try {
        await withImap(session, async (client) => {
          if (!session.savesSent) {
            const sent = await requireFolder(client, 'sent', true)
            if (sent) await client.append(sent, storedRaw, ['\\Seen'])
          }
          if (draftUid) {
            const drafts = await requireFolder(client, 'drafts')
            if (drafts) {
              const lock = await client.getMailboxLock(drafts)
              try {
                await client.messageDelete(String(draftUid), { uid: true })
              } finally {
                lock.release()
              }
            }
          }
        })
      } catch (error) {
        console.error('[mailvision] post-send sync failed', (error as Error).message)
        warning = 'Mensagem enviada, mas não foi possível salvar a cópia em Enviados.'
      }
    }

    return NextResponse.json({ ok: true, warning })
  } catch (error) {
    return errorResponse(error)
  }
}
