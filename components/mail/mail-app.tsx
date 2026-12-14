'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import useSWR from 'swr'
import { toast } from 'sonner'
import { Sheet, SheetContent, SheetTitle } from '@/components/ui/sheet'
import { apiRequest, fetcher } from '@/lib/api-client'
import { draftToCompose, EMPTY_COMPOSE, type ComposeInitial } from '@/lib/compose'
import { FOLDER_LABELS } from '@/lib/format'
import type { FolderKey, MailboxInfo, MessageDetail, MessageFilter, MessageListResponse } from '@/lib/mail-types'
import { cn } from '@/lib/utils'
import { ComposeDialog } from './compose-dialog'
import { MailSidebar } from './mail-sidebar'
import { MailTopbar } from './mail-topbar'
import { MessageList } from './message-list'
import { MessageView } from './message-view'

const REFRESH_MS = 30_000

function useDebounced<T>(value: T, delay: number) {
  const [debounced, setDebounced] = useState(value)
  useEffect(() => {
    const id = setTimeout(() => setDebounced(value), delay)
    return () => clearTimeout(id)
  }, [value, delay])
  return debounced
}

export function MailApp({ email, providerName }: { email: string; providerName: string }) {
  const [folder, setFolder] = useState<FolderKey>('inbox')
  const [filter, setFilter] = useState<MessageFilter>('all')
  const [searchInput, setSearchInput] = useState('')
  const query = useDebounced(searchInput.trim(), 400)
  const [page, setPage] = useState(1)
  const [selected, setSelected] = useState<number | null>(null)
  const [compose, setCompose] = useState<ComposeInitial | null>(null)
  const [navOpen, setNavOpen] = useState(false)

  const listKey = `/api/messages?${new URLSearchParams({ folder, filter, q: query, page: String(page) })}`
  const list = useSWR<MessageListResponse>(listKey, fetcher, {
    refreshInterval: REFRESH_MS,
    keepPreviousData: true,
  })
  const boxes = useSWR<{ mailboxes: MailboxInfo[] }>('/api/mailboxes', fetcher, { refreshInterval: REFRESH_MS })

  const inboxUnread = boxes.data?.mailboxes.find((m) => m.key === 'inbox')?.unread
  const lastUnread = useRef<number | undefined>(undefined)
  useEffect(() => {
    if (inboxUnread === undefined) return
    if (lastUnread.current !== undefined && inboxUnread > lastUnread.current) {
      const diff = inboxUnread - lastUnread.current
      toast.info(diff === 1 ? 'Nova mensagem na caixa de entrada' : `${diff} novas mensagens na caixa de entrada`)
      if (folder === 'inbox') list.mutate()
    }
    lastUnread.current = inboxUnread
    document.title = inboxUnread > 0 ? `(${inboxUnread}) MailVision` : 'MailVision'
  }, [inboxUnread, folder, list])

  useEffect(() => setPage(1), [query, filter, folder])

  const refreshAll = useCallback(async () => {
    await Promise.all([list.mutate(), boxes.mutate()])
  }, [list, boxes])

  const updateLocal = useCallback(
    (uid: number, patch: Partial<MessageListResponse['messages'][number]> | null) => {
      list.mutate(
        (data) =>
          data && {
            ...data,
            total: patch ? data.total : Math.max(0, data.total - 1),
            messages: patch
              ? data.messages.map((m) => (m.uid === uid ? { ...m, ...patch } : m))
              : data.messages.filter((m) => m.uid !== uid),
          },
        { revalidate: false },
      )
    },
    [list],
  )

  const setSeen = useCallback(
    async (uid: number, seen: boolean) => {
      updateLocal(uid, { seen })
      try {
        await apiRequest(`/api/messages/${uid}?folder=${folder}`, 'PATCH', { action: seen ? 'seen' : 'unseen' })
        toast.success(seen ? 'Marcada como lida' : 'Marcada como não lida')
        if (!seen && selected === uid) setSelected(null)
      } catch (error) {
        updateLocal(uid, { seen: !seen })
        toast.error((error as Error).message)
      } finally {
        boxes.mutate()
      }
    },
    [folder, updateLocal, boxes, selected],
  )

  const setFlag = useCallback(
    async (uid: number, flagged: boolean) => {
      updateLocal(uid, { flagged })
      try {
        await apiRequest(`/api/messages/${uid}?folder=${folder}`, 'PATCH', { action: flagged ? 'flag' : 'unflag' })
        toast.success(flagged ? 'Mensagem marcada com estrela' : 'Estrela removida')
      } catch (error) {
        updateLocal(uid, { flagged: !flagged })
        toast.error((error as Error).message)
      }
    },
    [folder, updateLocal],
  )

  const moveTo = useCallback(
    async (uid: number, to: FolderKey) => {
      updateLocal(uid, null)
      if (selected === uid) setSelected(null)
      const pending = toast.loading(`Movendo para ${FOLDER_LABELS[to]}…`)
      try {
        await apiRequest(`/api/messages/${uid}?folder=${folder}`, 'PATCH', { action: 'move', to })
        toast.success(`Movida para ${FOLDER_LABELS[to]}`, { id: pending })
      } catch (error) {
        toast.error((error as Error).message, { id: pending })
      } finally {
        refreshAll()
      }
    },
    [folder, selected, updateLocal, refreshAll],
  )

  const remove = useCallback(
    async (uid: number) => {
      updateLocal(uid, null)
      if (selected === uid) setSelected(null)
      const pending = toast.loading('Excluindo…')
      try {
        const result = await apiRequest<{ permanent: boolean }>(`/api/messages/${uid}?folder=${folder}`, 'DELETE')
        toast.success(result.permanent ? 'Mensagem excluída permanentemente' : 'Mensagem movida para a Lixeira', {
          id: pending,
        })
      } catch (error) {
        toast.error((error as Error).message, { id: pending })
      } finally {
        refreshAll()
      }
    },
    [folder, selected, updateLocal, refreshAll],
  )

  const openMessage = useCallback(
    async (uid: number) => {
      if (folder !== 'drafts') {
        setSelected(uid)
        return
      }
      const pending = toast.loading('Abrindo rascunho…')
      try {
        const detail = await fetcher<MessageDetail>(`/api/messages/${uid}?folder=drafts`)
        toast.dismiss(pending)
        setCompose(draftToCompose(detail))
      } catch (error) {
        toast.error((error as Error).message, { id: pending })
      }
    },
    [folder],
  )

  const handleDetailLoaded = useCallback(
    (uid: number) => {
      const current = list.data?.messages.find((m) => m.uid === uid)
      if (current && !current.seen) {
        updateLocal(uid, { seen: true })
        boxes.mutate()
      }
    },
    [list.data, updateLocal, boxes],
  )

  function changeFolder(next: FolderKey) {
    setFolder(next)
    setSelected(null)
    setNavOpen(false)
  }

  const sidebar = (
    <MailSidebar
      folder={folder}
      mailboxes={boxes.data?.mailboxes}
      loading={boxes.isLoading}
      email={email}
      providerName={providerName}
      onSelect={changeFolder}
      onCompose={() => {
        setCompose(EMPTY_COMPOSE)
        setNavOpen(false)
      }}
    />
  )

  return (
    <div className="flex h-dvh overflow-hidden bg-background">
      <aside className="hidden w-64 shrink-0 border-r bg-sidebar lg:flex">{sidebar}</aside>
      <Sheet open={navOpen} onOpenChange={setNavOpen}>
        <SheetContent side="left" className="w-72 bg-sidebar p-0" showCloseButton={false}>
          <SheetTitle className="sr-only">Menu de pastas</SheetTitle>
          {sidebar}
        </SheetContent>
      </Sheet>

      <div className="flex min-w-0 flex-1 flex-col">
        <MailTopbar
          email={email}
          providerName={providerName}
          search={searchInput}
          onSearchChange={setSearchInput}
          onOpenNav={() => setNavOpen(true)}
          onRefresh={async () => {
            await refreshAll()
            toast.success('Caixa atualizada')
          }}
          refreshing={list.isValidating || boxes.isValidating}
        />
        <div className="flex min-h-0 flex-1">
          <section
            aria-label="Lista de mensagens"
            className={cn(
              'flex min-w-0 flex-col border-r md:w-96 md:shrink-0 xl:w-[26rem]',
              selected ? 'hidden md:flex' : 'flex w-full',
            )}
          >
            <MessageList
              folder={folder}
              filter={filter}
              onFilterChange={setFilter}
              query={query}
              data={list.data}
              error={list.error}
              loading={list.isLoading}
              validating={list.isValidating}
              selected={selected}
              page={page}
              onPageChange={setPage}
              onOpen={openMessage}
              onRetry={() => list.mutate()}
              onToggleSeen={setSeen}
              onToggleFlag={setFlag}
              onArchive={(uid) => moveTo(uid, 'archive')}
              onDelete={remove}
            />
          </section>
          <section aria-label="Leitura da mensagem" className={cn('min-w-0 flex-1', selected ? 'flex' : 'hidden md:flex')}>
            <MessageView
              key={selected ? `${folder}-${selected}` : 'empty'}
              uid={selected}
              folder={folder}
              email={email}
              onBack={() => setSelected(null)}
              onLoaded={handleDetailLoaded}
              onCompose={setCompose}
              onSetSeen={setSeen}
              onSetFlag={setFlag}
              onMove={moveTo}
              onDelete={remove}
            />
          </section>
        </div>
      </div>

      {compose && (
        <ComposeDialog
          initial={compose}
          email={email}
          onClose={() => setCompose(null)}
          onSent={() => refreshAll()}
          onDraftSaved={() => {
            boxes.mutate()
            if (folder === 'drafts') list.mutate()
          }}
        />
      )}
    </div>
  )
}
