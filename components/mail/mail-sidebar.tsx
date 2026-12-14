'use client'

import { Archive, FileText, Inbox, Mail, PenSquare, Send, ShieldAlert, Trash2, type LucideIcon } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { FOLDER_LABELS } from '@/lib/format'
import { FOLDER_KEYS, type FolderKey, type MailboxInfo } from '@/lib/mail-types'
import { cn } from '@/lib/utils'

const ICONS: Record<FolderKey, LucideIcon> = {
  inbox: Inbox,
  sent: Send,
  drafts: FileText,
  archive: Archive,
  spam: ShieldAlert,
  trash: Trash2,
}

interface Props {
  folder: FolderKey
  mailboxes?: MailboxInfo[]
  loading: boolean
  email: string
  providerName: string
  onSelect: (folder: FolderKey) => void
  onCompose: () => void
}

export function MailSidebar({ folder, mailboxes, loading, email, providerName, onSelect, onCompose }: Props) {
  return (
    <div className="flex h-full w-full flex-col gap-6 p-4">
      <div className="flex items-center gap-2.5 px-2 pt-1">
        <span className="flex size-8 items-center justify-center rounded-md bg-primary text-primary-foreground">
          <Mail className="size-4" aria-hidden="true" />
        </span>
        <span className="text-lg font-semibold tracking-tight text-sidebar-foreground">MailVision</span>
      </div>

      <Button onClick={onCompose} size="lg" className="h-11 w-full justify-start gap-2.5 px-4 shadow-sm">
        <PenSquare aria-hidden="true" />
        Escrever
      </Button>

      <nav aria-label="Pastas" className="flex flex-col gap-0.5">
        {FOLDER_KEYS.map((key) => {
          const Icon = ICONS[key]
          const info = mailboxes?.find((m) => m.key === key)
          const count = key === 'drafts' ? info?.total : key === 'sent' || key === 'trash' ? 0 : info?.unread
          const active = folder === key
          return (
            <button
              key={key}
              type="button"
              onClick={() => onSelect(key)}
              aria-current={active ? 'page' : undefined}
              className={cn(
                'group flex h-10 items-center gap-3 rounded-lg px-3 text-sm transition-colors',
                active
                  ? 'bg-sidebar-accent font-semibold text-sidebar-accent-foreground'
                  : 'text-sidebar-foreground/80 hover:bg-sidebar-accent/60 hover:text-sidebar-foreground',
                info && !info.path && 'opacity-50',
              )}
            >
              <Icon className={cn('size-4 shrink-0', active && 'text-primary')} aria-hidden="true" />
              <span className="flex-1 text-left">{FOLDER_LABELS[key]}</span>
              {loading && !mailboxes ? (
                <Skeleton className="h-4 w-6" />
              ) : count ? (
                <span
                  className={cn(
                    'min-w-6 rounded-full px-1.5 py-0.5 text-center font-mono text-[11px] font-semibold',
                    key === 'inbox' ? 'bg-stamp text-stamp-foreground' : 'bg-sidebar-border text-sidebar-foreground',
                  )}
                >
                  {count > 999 ? '999+' : count}
                  <span className="sr-only">{key === 'drafts' ? ' rascunhos' : ' não lidas'}</span>
                </span>
              ) : null}
            </button>
          )
        })}
      </nav>

      <div className="mt-auto flex flex-col gap-1 rounded-lg border bg-card/60 p-3">
        <span className="truncate text-sm font-medium text-card-foreground" title={email}>
          {email}
        </span>
        <span className="flex items-center gap-1.5 text-xs text-muted-foreground">
          <span className="size-1.5 rounded-full bg-primary" aria-hidden="true" />
          Conectado via {providerName} · IMAP/SMTP
        </span>
      </div>
    </div>
  )
}
