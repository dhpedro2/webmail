import { isFolderKey } from '@/lib/mail-types'
import { errorResponse, MailError, requireSession } from '@/lib/server/errors'
import { parseUid, requireFolder, withImap } from '@/lib/server/imap'
import { loadParsedMessage, visibleAttachments } from '@/lib/server/parse'

export const runtime = 'nodejs'
export const maxDuration = 60

const INLINE_SAFE = new Set(['image/png', 'image/jpeg', 'image/gif', 'image/webp', 'application/pdf'])

type Context = { params: Promise<{ uid: string; index: string }> }

export async function GET(request: Request, { params }: Context) {
  try {
    const session = await requireSession()
    const { uid: uidParam, index: indexParam } = await params
    const search = new URL(request.url).searchParams
    const folder = search.get('folder') ?? 'inbox'
    const uid = parseUid(uidParam)
    const index = Number.parseInt(indexParam, 10)
    if (!isFolderKey(folder) || !uid || !Number.isInteger(index) || index < 0) {
      throw new MailError('validation', 'Anexo inválido.')
    }

    const attachment = await withImap(session, async (client) => {
      const path = await requireFolder(client, folder)
      if (!path) throw new MailError('not_found', 'Pasta não encontrada nesta conta.')
      const lock = await client.getMailboxLock(path, { readOnly: true })
      try {
        const { parsed } = await loadParsedMessage(client, uid)
        const match = visibleAttachments(parsed).find((a) => a.index === index)
        if (!match) throw new MailError('not_found', 'Anexo não encontrado.')
        return match.attachment
      } finally {
        lock.release()
      }
    })

    const type = (attachment.contentType || '').toLowerCase()
    const inline = search.get('inline') === '1' && INLINE_SAFE.has(type)
    const filename = (attachment.filename || `anexo-${index + 1}`).replace(/["\r\n]/g, '_')
    const asciiName = filename.replace(/[^\x20-\x7e]/g, '_')

    return new Response(new Uint8Array(attachment.content), {
      headers: {
        'Content-Type': inline ? type : 'application/octet-stream',
        'Content-Disposition': `${inline ? 'inline' : 'attachment'}; filename="${asciiName}"; filename*=UTF-8''${encodeURIComponent(filename)}`,
        'Content-Length': String(attachment.content.length),
        'Content-Security-Policy': "sandbox; default-src 'none'; img-src 'self' data:; style-src 'unsafe-inline'",
        'X-Content-Type-Options': 'nosniff',
        'Cache-Control': 'private, no-store',
      },
    })
  } catch (error) {
    return errorResponse(error)
  }
}
