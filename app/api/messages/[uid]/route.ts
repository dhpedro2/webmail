import { NextResponse } from 'next/server'
import { isFolderKey, type FolderKey } from '@/lib/mail-types'
import { assertJson, errorResponse, MailError, requireSession } from '@/lib/server/errors'
import { parseUid, requireFolder, resolveFolders, withImap } from '@/lib/server/imap'
import { loadParsedMessage, toDetail } from '@/lib/server/parse'

export const runtime = 'nodejs'
export const maxDuration = 60

type Context = { params: Promise<{ uid: string }> }

function readTarget(request: Request, uidParam: string) {
  const folder = new URL(request.url).searchParams.get('folder') ?? 'inbox'
  if (!isFolderKey(folder)) throw new MailError('validation', 'Pasta inválida.')
  const uid = parseUid(uidParam)
  if (!uid) throw new MailError('validation', 'Mensagem inválida.')
  return { folder, uid }
}

export async function GET(request: Request, { params }: Context) {
  try {
    const session = await requireSession()
    const { folder, uid } = readTarget(request, (await params).uid)
    const detail = await withImap(session, async (client) => {
      const path = await requireFolder(client, folder)
      if (!path) throw new MailError('not_found', 'Pasta não encontrada nesta conta.')
      const lock = await client.getMailboxLock(path)
      try {
        const { parsed, flags } = await loadParsedMessage(client, uid)
        if (!flags.has('\\Seen')) await client.messageFlagsAdd(String(uid), ['\\Seen'], { uid: true })
        return toDetail(uid, parsed, flags)
      } finally {
        lock.release()
      }
    })
    return NextResponse.json(detail, { headers: { 'Cache-Control': 'private, no-store' } })
  } catch (error) {
    return errorResponse(error)
  }
}

const ACTIONS = ['seen', 'unseen', 'flag', 'unflag', 'move'] as const
type Action = (typeof ACTIONS)[number]

export async function PATCH(request: Request, { params }: Context) {
  try {
    assertJson(request)
    const session = await requireSession()
    const { folder, uid } = readTarget(request, (await params).uid)
    const body = (await request.json()) as { action?: string; to?: string }
    const action = body.action as Action
    if (!ACTIONS.includes(action)) throw new MailError('validation', 'Ação inválida.')
    const destination = body.to as FolderKey
    if (action === 'move' && (!isFolderKey(destination) || destination === folder)) {
      throw new MailError('validation', 'Destino inválido.')
    }

    await withImap(session, async (client) => {
      const path = await requireFolder(client, folder)
      if (!path) throw new MailError('not_found', 'Pasta não encontrada nesta conta.')
      const lock = await client.getMailboxLock(path)
      try {
        const range = String(uid)
        if (action === 'seen') await client.messageFlagsAdd(range, ['\\Seen'], { uid: true })
        if (action === 'unseen') await client.messageFlagsRemove(range, ['\\Seen'], { uid: true })
        if (action === 'flag') await client.messageFlagsAdd(range, ['\\Flagged'], { uid: true })
        if (action === 'unflag') await client.messageFlagsRemove(range, ['\\Flagged'], { uid: true })
        if (action === 'move') {
          const target = await requireFolder(client, destination, destination === 'archive')
          if (!target) throw new MailError('not_found', 'A pasta de destino não existe nesta conta.')
          const moved = await client.messageMove(range, target, { uid: true })
          if (!moved) throw new MailError('not_found', 'Não foi possível mover a mensagem.')
        }
      } finally {
        lock.release()
      }
    })
    return NextResponse.json({ ok: true })
  } catch (error) {
    return errorResponse(error)
  }
}

export async function DELETE(request: Request, { params }: Context) {
  try {
    const session = await requireSession()
    const { folder, uid } = readTarget(request, (await params).uid)
    const permanent = await withImap(session, async (client) => {
      const folders = await resolveFolders(client)
      const source = folders[folder]?.path
      if (!source) throw new MailError('not_found', 'Pasta não encontrada nesta conta.')
      const trash = folders.trash?.path
      const deleteForever = folder === 'trash' || folder === 'spam' || folder === 'drafts' || !trash
      const lock = await client.getMailboxLock(source)
      try {
        if (deleteForever) {
          await client.messageDelete(String(uid), { uid: true })
        } else {
          await client.messageMove(String(uid), trash, { uid: true })
        }
      } finally {
        lock.release()
      }
      return deleteForever
    })
    return NextResponse.json({ ok: true, permanent })
  } catch (error) {
    return errorResponse(error)
  }
}
