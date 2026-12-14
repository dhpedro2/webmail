'use client'

import { useState } from 'react'
import useSWR from 'swr'
import {
  AlertTriangle,
  Archive,
  ArrowLeft,
  Forward,
  Inbox,
  Mail,
  MailOpen,
  Reply,
  ReplyAll,
  ShieldAlert,
  Star,
  Trash2,
} from 'lucide-react'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { fetcher } from '@/lib/api-client'
import { buildReply, type ComposeInitial, type ComposeMode } from '@/lib/compose'
import { displayName, formatAddress, formatFullDate } from '@/lib/format'
import type { Address, FolderKey, MessageDetail } from '@/lib/mail-types'
import { cn } from '@/lib/utils'
import { AttachmentList } from './attachment-list'
import { EmailBody } from './email-body'
import { SenderAvatar } from './sender-avatar'

interface Props {
  uid: number | null
  folder: FolderKey
  email: string
  onBack: () => void
  onLoaded: (uid: number) => void
  onCompose: (initial: ComposeInitial) => void
  onSetSeen: (uid: number, seen: boolean) => void
  onSetFlag: (uid: number, flagged: boolean) => void
  onMove: (uid: number, to: FolderKey) => void
  onDelete: (uid: number) => void
}

export function MessageView(props: Props) {
  if (!props.uid) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center gap-3 p-8 text-center">
        <span className="flex size-14 items-center justify-center rounded-full bg-muted">
          <Mail className="size-6 text-muted-foreground" aria-hidden="true" />
        </span>
        <p className="text-sm font-semibold">Nenhuma mensagem selecionada</p>
        <p className="max-w-xs text-pretty text-sm leading-relaxed text-muted-foreground">
          Escolha uma mensagem na lista para lê-la aqui.
        </p>
      </div>
    )
  }
  return <MessageDetailView {...props} uid={props.uid} />
}

function MessageDetailView({
  uid,
  folder,
  email,
  onBack,
  onLoaded,
  onCompose,
  onSetSeen,
  onSetFlag,
  onMove,
  onDelete,
}: Props & { uid: number }) {
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [flagged, setFlagged] = useState<boolean | null>(null)
  const { data, error, isLoading, mutate } = useSWR<MessageDetail>(`/api/messages/${uid}?folder=${folder}`, fetcher, {
    revalidateOnFocus: false,
    onSuccess: (detail) => onLoaded(detail.uid),
  })

  const permanentDelete = folder === 'trash' || folder === 'spam'
  const isFlagged = flagged ?? data?.flagged ?? false

  function reply(mode: ComposeMode) {
    if (data) onCompose(buildReply(data, mode, email, folder))
  }

  return (
    <article className="flex min-w-0 flex-1 flex-col" aria-busy={isLoading}>
      <div className="flex h-14 shrink-0 items-center gap-1 border-b px-2 sm:px-4">
        <ToolbarButton label="Voltar" onClick={onBack} className="md:hidden">
          <ArrowLeft />
        </ToolbarButton>
        {folder !== 'archive' && (
          <ToolbarButton label="Arquivar" onClick={() => onMove(uid, 'archive')}>
            <Archive />
          </ToolbarButton>
        )}
        {folder === 'spam' ? (
          <ToolbarButton label="Não é spam" onClick={() => onMove(uid, 'inbox')}>
            <Inbox />
          </ToolbarButton>
        ) : (
          <ToolbarButton label="Marcar como spam" onClick={() => onMove(uid, 'spam')}>
            <ShieldAlert />
          </ToolbarButton>
        )}
        <ToolbarButton
          label={permanentDelete ? 'Excluir permanentemente' : 'Mover para a Lixeira'}
          onClick={() => (permanentDelete ? setConfirmDelete(true) : onDelete(uid))}
        >
          <Trash2 />
        </ToolbarButton>
        <span className="mx-1 h-5 w-px bg-border" aria-hidden="true" />
        <ToolbarButton label="Marcar como não lida" onClick={() => onSetSeen(uid, false)}>
          <MailOpen />
        </ToolbarButton>
        <ToolbarButton
          label={isFlagged ? 'Remover estrela' : 'Marcar com estrela'}
          onClick={() => {
            setFlagged(!isFlagged)
            onSetFlag(uid, !isFlagged)
          }}
        >
          <Star className={cn(isFlagged && 'fill-current text-stamp')} />
        </ToolbarButton>
        {(folder === 'trash' || folder === 'archive') && (
          <ToolbarButton label="Mover para Caixa de entrada" onClick={() => onMove(uid, 'inbox')}>
            <Inbox />
          </ToolbarButton>
        )}
        <div className="ml-auto flex items-center gap-1">
          <ToolbarButton label="Responder" onClick={() => reply('reply')} disabled={!data}>
            <Reply />
          </ToolbarButton>
          <ToolbarButton label="Responder a todos" onClick={() => reply('replyAll')} disabled={!data}>
            <ReplyAll />
          </ToolbarButton>
          <ToolbarButton label="Encaminhar" onClick={() => reply('forward')} disabled={!data}>
            <Forward />
          </ToolbarButton>
        </div>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto">
        {isLoading && !data ? (
          <DetailSkeleton />
        ) : error && !data ? (
          <div className="flex flex-col items-center gap-3 p-12 text-center" role="alert">
            <AlertTriangle className="size-6 text-destructive" aria-hidden="true" />
            <p className="text-sm font-semibold">Não foi possível abrir esta mensagem</p>
            <p className="max-w-sm text-sm text-muted-foreground">{(error as Error).message}</p>
            <Button variant="outline" size="sm" onClick={() => mutate()}>
              Tentar novamente
            </Button>
          </div>
        ) : data ? (
          <div className="mx-auto flex max-w-4xl flex-col gap-6 px-4 py-6 animate-rise sm:px-8">
            <h1 className="text-balance text-xl font-semibold leading-snug tracking-tight sm:text-2xl">{data.subject}</h1>

            <div className="flex items-start gap-3">
              <SenderAvatar address={data.from} hash={data.avatarHash} className="size-10" />
              <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                <div className="flex flex-wrap items-baseline gap-x-2">
                  <span className="text-sm font-semibold">{displayName(data.from)}</span>
                  {data.from.name && <span className="truncate text-sm text-muted-foreground">{`<${data.from.address}>`}</span>}
                </div>
                <Recipients label="Para" list={data.to} />
                {data.cc.length > 0 && <Recipients label="Cc" list={data.cc} />}
              </div>
              <time dateTime={data.date} className="hidden shrink-0 text-xs text-muted-foreground sm:block">
                {formatFullDate(data.date)}
              </time>
            </div>
            <time dateTime={data.date} className="-mt-4 text-xs text-muted-foreground sm:hidden">
              {formatFullDate(data.date)}
            </time>

            <EmailBody html={data.html} text={data.text} />

            {data.attachments.length > 0 && <AttachmentList uid={data.uid} folder={folder} attachments={data.attachments} />}

            <div className="flex flex-wrap gap-2 border-t pt-6">
              <Button variant="outline" onClick={() => reply('reply')}>
                <Reply /> Responder
              </Button>
              <Button variant="outline" onClick={() => reply('replyAll')}>
                <ReplyAll /> Responder a todos
              </Button>
              <Button variant="outline" onClick={() => reply('forward')}>
                <Forward /> Encaminhar
              </Button>
            </div>
          </div>
        ) : null}
      </div>

      <AlertDialog open={confirmDelete} onOpenChange={setConfirmDelete}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Excluir permanentemente?</AlertDialogTitle>
            <AlertDialogDescription>
              Esta mensagem será apagada do servidor e não poderá ser recuperada.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              onClick={() => {
                setConfirmDelete(false)
                onDelete(uid)
              }}
            >
              Excluir
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </article>
  )
}

function Recipients({ label, list }: { label: string; list: Address[] }) {
  if (list.length === 0) return null
  const text = list.map(formatAddress).join(', ')
  return (
    <p className="line-clamp-2 text-xs leading-relaxed text-muted-foreground" title={text}>
      <span className="font-medium text-foreground/70">{label}: </span>
      {list.map((a) => a.name || a.address).join(', ')}
    </p>
  )
}

function ToolbarButton({
  label,
  onClick,
  children,
  className,
  disabled,
}: {
  label: string
  onClick: () => void
  children: React.ReactNode
  className?: string
  disabled?: boolean
}) {
  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <Button variant="ghost" size="icon" onClick={onClick} aria-label={label} className={className} disabled={disabled} />
        }
      >
        {children}
      </TooltipTrigger>
      <TooltipContent>{label}</TooltipContent>
    </Tooltip>
  )
}

function DetailSkeleton() {
  return (
    <div className="mx-auto flex max-w-4xl flex-col gap-6 px-4 py-6 sm:px-8" role="status" aria-label="Carregando mensagem">
      <Skeleton className="h-7 w-2/3" />
      <div className="flex gap-3">
        <Skeleton className="size-10 rounded-full" />
        <div className="flex flex-1 flex-col gap-2">
          <Skeleton className="h-4 w-1/3" />
          <Skeleton className="h-3 w-1/2" />
        </div>
      </div>
      <Skeleton className="h-72 w-full rounded-xl" />
    </div>
  )
}
