'use client'

import {
  AlertTriangle,
  Archive,
  ChevronLeft,
  ChevronRight,
  Inbox,
  Mail,
  MailOpen,
  Paperclip,
  SearchX,
  Star,
  Trash2,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { displayName, FOLDER_LABELS, formatListDate } from '@/lib/format'
import type { FolderKey, MessageFilter, MessageListResponse, MessageSummary } from '@/lib/mail-types'
import { cn } from '@/lib/utils'
import { SenderAvatar } from './sender-avatar'

const FILTERS: { value: MessageFilter; label: string }[] = [
  { value: 'all', label: 'Todas' },
  { value: 'unread', label: 'Não lidas' },
  { value: 'read', label: 'Lidas' },
  { value: 'attachments', label: 'Com anexos' },
]

interface Props {
  folder: FolderKey
  filter: MessageFilter
  onFilterChange: (filter: MessageFilter) => void
  query: string
  data?: MessageListResponse
  error?: Error
  loading: boolean
  validating: boolean
  selected: number | null
  page: number
  onPageChange: (page: number) => void
  onOpen: (uid: number) => void
  onRetry: () => void
  onToggleSeen: (uid: number, seen: boolean) => void
  onToggleFlag: (uid: number, flagged: boolean) => void
  onArchive: (uid: number) => void
  onDelete: (uid: number) => void
}

export function MessageList(props: Props) {
  const { folder, filter, onFilterChange, query, data, error, loading, page, onPageChange } = props
  const total = data?.total ?? 0
  const pageSize = data?.pageSize ?? 30
  const from = total === 0 ? 0 : (page - 1) * pageSize + 1
  const to = Math.min(page * pageSize, total)

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="flex flex-col gap-3 border-b px-4 pt-4 pb-3">
        <div className="flex items-center justify-between gap-2">
          <h2 className="truncate text-lg font-semibold tracking-tight">
            {query ? `Resultados para “${query}”` : FOLDER_LABELS[folder]}
          </h2>
          <div className="flex shrink-0 items-center gap-1">
            <span className="font-mono text-xs text-muted-foreground tabular-nums">
              {total > 0 ? `${from}–${to} de ${total}` : ''}
            </span>
            <Button
              variant="ghost"
              size="icon-sm"
              disabled={page <= 1}
              onClick={() => onPageChange(page - 1)}
              aria-label="Página anterior"
            >
              <ChevronLeft />
            </Button>
            <Button
              variant="ghost"
              size="icon-sm"
              disabled={to >= total}
              onClick={() => onPageChange(page + 1)}
              aria-label="Próxima página"
            >
              <ChevronRight />
            </Button>
          </div>
        </div>
        <div role="tablist" aria-label="Filtrar mensagens" className="flex gap-1.5 overflow-x-auto">
          {FILTERS.map((f) => (
            <button
              key={f.value}
              role="tab"
              type="button"
              aria-selected={filter === f.value}
              onClick={() => onFilterChange(f.value)}
              className={cn(
                'shrink-0 rounded-full border px-3 py-1 text-xs font-medium transition-colors',
                filter === f.value
                  ? 'border-primary bg-primary text-primary-foreground'
                  : 'bg-card text-muted-foreground hover:border-primary/40 hover:text-foreground',
              )}
            >
              {f.label}
            </button>
          ))}
        </div>
      </div>

      <div className="relative min-h-0 flex-1 overflow-y-auto">
        {props.validating && !loading && (
          <div className="absolute inset-x-0 top-0 z-10 h-0.5 overflow-hidden" aria-hidden="true">
            <div className="h-full w-1/3 animate-[slide_1s_ease-in-out_infinite] bg-primary" />
          </div>
        )}
        <ListBody {...props} />
      </div>
    </div>
  )
}

function ListBody({
  folder,
  filter,
  query,
  data,
  error,
  loading,
  selected,
  onOpen,
  onRetry,
  onToggleSeen,
  onToggleFlag,
  onArchive,
  onDelete,
}: Props) {
  if (loading && !data) return <ListSkeleton />

  if (error && !data) {
    return (
      <EmptyState icon={AlertTriangle} title="Não foi possível carregar as mensagens" description={error.message}>
        <Button variant="outline" size="sm" onClick={onRetry}>
          Tentar novamente
        </Button>
      </EmptyState>
    )
  }

  if (data?.missingFolder) {
    return (
      <EmptyState
        icon={Inbox}
        title={`Sem pasta “${FOLDER_LABELS[folder]}”`}
        description="Sua conta não possui esta pasta no servidor IMAP."
      />
    )
  }

  if (!data || data.messages.length === 0) {
    return query ? (
      <EmptyState icon={SearchX} title="Nenhum resultado" description="Tente outros termos ou remova os filtros." />
    ) : (
      <EmptyState
        icon={Inbox}
        title={filter === 'all' ? 'Nada por aqui' : 'Nenhuma mensagem neste filtro'}
        description={filter === 'all' ? `A pasta ${FOLDER_LABELS[folder]} está vazia.` : 'Experimente outro filtro.'}
      />
    )
  }

  return (
    <ul className="flex flex-col">
      {data.messages.map((message, index) => (
        <MessageRow
          key={message.uid}
          message={message}
          folder={folder}
          index={index}
          active={selected === message.uid}
          onOpen={onOpen}
          onToggleSeen={onToggleSeen}
          onToggleFlag={onToggleFlag}
          onArchive={onArchive}
          onDelete={onDelete}
        />
      ))}
    </ul>
  )
}

function MessageRow({
  message,
  folder,
  index,
  active,
  onOpen,
  onToggleSeen,
  onToggleFlag,
  onArchive,
  onDelete,
}: {
  message: MessageSummary
  folder: FolderKey
  index: number
  active: boolean
  onOpen: (uid: number) => void
  onToggleSeen: (uid: number, seen: boolean) => void
  onToggleFlag: (uid: number, flagged: boolean) => void
  onArchive: (uid: number) => void
  onDelete: (uid: number) => void
}) {
  const showRecipient = folder === 'sent' || folder === 'drafts'
  const person = showRecipient ? (message.to[0] ?? { name: '', address: '' }) : message.from
  const unread = !message.seen

  return (
    <li
      className="group relative animate-rise border-b border-border/70"
      style={{ animationDelay: `${Math.min(index, 12) * 25}ms` }}
    >
      <button
        type="button"
        onClick={() => onOpen(message.uid)}
        aria-current={active ? 'true' : undefined}
        className={cn(
          'flex w-full gap-3 px-4 py-3.5 text-left transition-colors focus-visible:bg-accent focus-visible:outline-none',
          active ? 'bg-accent' : 'hover:bg-muted/70',
        )}
      >
        <span
          className={cn('absolute top-0 bottom-0 left-0 w-0.5', unread ? 'bg-stamp' : 'bg-transparent', active && 'bg-primary')}
          aria-hidden="true"
        />
        <SenderAvatar address={person} hash={showRecipient ? null : message.avatarHash} />
        <span className="flex min-w-0 flex-1 flex-col gap-0.5">
          <span className="flex items-baseline gap-2">
            <span className={cn('truncate text-sm', unread ? 'font-semibold text-foreground' : 'text-foreground/80')}>
              {showRecipient && <span className="text-muted-foreground">Para: </span>}
              {displayName(person)}
            </span>
            <span className="ml-auto flex shrink-0 items-center gap-1.5">
              {message.hasAttachments && <Paperclip className="size-3.5 text-muted-foreground" aria-label="Com anexo" />}
              {message.flagged && <Star className="size-3.5 fill-current text-stamp" aria-label="Com estrela" />}
              <time
                dateTime={message.date}
                className={cn('font-mono text-[11px] tabular-nums', unread ? 'font-semibold text-primary' : 'text-muted-foreground')}
              >
                {formatListDate(message.date)}
              </time>
            </span>
          </span>
          <span className={cn('truncate text-sm', unread ? 'font-medium text-foreground' : 'text-foreground/75')}>
            {message.subject}
          </span>
          <span className="line-clamp-1 text-xs leading-relaxed text-muted-foreground">{message.preview || '\u00a0'}</span>
          {unread && <span className="sr-only">Não lida</span>}
        </span>
      </button>

      <div className="pointer-events-none absolute top-2 right-3 hidden gap-0.5 rounded-md border bg-popover p-0.5 opacity-0 shadow-sm transition-opacity group-focus-within:pointer-events-auto group-focus-within:opacity-100 group-hover:pointer-events-auto group-hover:opacity-100 md:flex">
        <RowAction label={unread ? 'Marcar como lida' : 'Marcar como não lida'} onClick={() => onToggleSeen(message.uid, unread)}>
          {unread ? <MailOpen /> : <Mail />}
        </RowAction>
        <RowAction label={message.flagged ? 'Remover estrela' : 'Marcar com estrela'} onClick={() => onToggleFlag(message.uid, !message.flagged)}>
          <Star className={cn(message.flagged && 'fill-current text-stamp')} />
        </RowAction>
        {folder !== 'archive' && folder !== 'drafts' && (
          <RowAction label="Arquivar" onClick={() => onArchive(message.uid)}>
            <Archive />
          </RowAction>
        )}
        <RowAction label="Excluir" onClick={() => onDelete(message.uid)}>
          <Trash2 />
        </RowAction>
      </div>
    </li>
  )
}

function RowAction({ label, onClick, children }: { label: string; onClick: () => void; children: React.ReactNode }) {
  return (
    <Button variant="ghost" size="icon-xs" onClick={onClick} aria-label={label} title={label}>
      {children}
    </Button>
  )
}

function ListSkeleton() {
  return (
    <div className="flex flex-col" aria-label="Carregando mensagens" role="status">
      {Array.from({ length: 8 }).map((_, i) => (
        <div key={i} className="flex gap-3 border-b px-4 py-3.5">
          <Skeleton className="size-9 rounded-full" />
          <div className="flex flex-1 flex-col gap-2">
            <div className="flex justify-between gap-4">
              <Skeleton className="h-3.5 w-1/3" />
              <Skeleton className="h-3 w-10" />
            </div>
            <Skeleton className="h-3.5 w-3/4" />
            <Skeleton className="h-3 w-full" />
          </div>
        </div>
      ))}
    </div>
  )
}

function EmptyState({
  icon: Icon,
  title,
  description,
  children,
}: {
  icon: React.ComponentType<{ className?: string }>
  title: string
  description: string
  children?: React.ReactNode
}) {
  return (
    <div className="flex h-full flex-col items-center justify-center gap-3 px-8 py-16 text-center animate-rise">
      <span className="flex size-12 items-center justify-center rounded-full bg-muted">
        <Icon className="size-5 text-muted-foreground" />
      </span>
      <div className="flex flex-col gap-1">
        <p className="text-sm font-semibold">{title}</p>
        <p className="text-pretty text-sm leading-relaxed text-muted-foreground">{description}</p>
      </div>
      {children}
    </div>
  )
}
