'use client'

import { useRef, useState, type KeyboardEvent } from 'react'
import { Loader2, Paperclip, Save, Send, Trash2, X } from 'lucide-react'
import { toast } from 'sonner'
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
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { apiRequest } from '@/lib/api-client'
import type { ComposeInitial } from '@/lib/compose'
import { formatBytes } from '@/lib/format'
import type { OutgoingAttachment, OutgoingMessage } from '@/lib/mail-types'

const MAX_BYTES = 3 * 1024 * 1024

type DraftAttachment =
  | { id: string; kind: 'file'; filename: string; contentType: string; size: number; file: File }
  | { id: string; kind: 'remote'; filename: string; contentType: string; size: number; url: string }

function blobToBase64(blob: Blob) {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result).split(',')[1] ?? '')
    reader.onerror = () => reject(reader.error)
    reader.readAsDataURL(blob)
  })
}

async function toOutgoing(attachment: DraftAttachment): Promise<OutgoingAttachment> {
  let blob: Blob
  if (attachment.kind === 'file') {
    blob = attachment.file
  } else {
    const response = await fetch(attachment.url)
    if (!response.ok) throw new Error(`Não foi possível incluir o anexo ${attachment.filename}.`)
    blob = await response.blob()
  }
  return { filename: attachment.filename, contentType: attachment.contentType, data: await blobToBase64(blob) }
}

interface Props {
  initial: ComposeInitial
  email: string
  onClose: () => void
  onSent: () => void
  onDraftSaved: () => void
}

export function ComposeDialog({ initial, email, onClose, onSent, onDraftSaved }: Props) {
  const [to, setTo] = useState(initial.to)
  const [cc, setCc] = useState(initial.cc)
  const [bcc, setBcc] = useState(initial.bcc)
  const [showCc, setShowCc] = useState(Boolean(initial.cc || initial.bcc))
  const [subject, setSubject] = useState(initial.subject)
  const [text, setText] = useState(initial.text)
  const [draftUid, setDraftUid] = useState(initial.draftUid)
  const [attachments, setAttachments] = useState<DraftAttachment[]>(
    () =>
      initial.forwarded?.map((a) => ({
        id: `remote-${a.index}`,
        kind: 'remote' as const,
        filename: a.filename,
        contentType: a.contentType,
        size: a.size,
        url: a.url,
      })) ?? [],
  )
  const [busy, setBusy] = useState<'send' | 'draft' | null>(null)
  const [confirmClose, setConfirmClose] = useState(false)
  const fileInput = useRef<HTMLInputElement>(null)
  const bodyRef = useRef<HTMLTextAreaElement>(null)

  const totalBytes = attachments.reduce((sum, a) => sum + a.size, 0)
  const dirty =
    to !== initial.to ||
    cc !== initial.cc ||
    bcc !== initial.bcc ||
    subject !== initial.subject ||
    text !== initial.text ||
    attachments.some((a) => a.kind === 'file')

  function addFiles(files: FileList | null) {
    if (!files) return
    const next = Array.from(files).map<DraftAttachment>((file) => ({
      id: `${file.name}-${file.size}-${crypto.randomUUID()}`,
      kind: 'file',
      filename: file.name,
      contentType: file.type || 'application/octet-stream',
      size: file.size,
      file,
    }))
    const size = next.reduce((sum, a) => sum + a.size, totalBytes)
    if (size > MAX_BYTES) {
      toast.error(`Os anexos ultrapassam o limite de ${formatBytes(MAX_BYTES)} por mensagem.`)
      return
    }
    setAttachments((current) => [...current, ...next])
  }

  async function payload(): Promise<OutgoingMessage> {
    return {
      to,
      cc: showCc ? cc : '',
      bcc: showCc ? bcc : '',
      subject,
      text,
      inReplyTo: initial.inReplyTo,
      references: initial.references,
      draftUid,
      attachments: await Promise.all(attachments.map(toOutgoing)),
    }
  }

  async function send() {
    if (!to.trim() && !cc.trim() && !bcc.trim()) {
      toast.error('Informe pelo menos um destinatário.')
      return
    }
    setBusy('send')
    const pending = toast.loading('Enviando mensagem…')
    try {
      const result = await apiRequest<{ ok: true; warning: string | null }>('/api/send', 'POST', await payload())
      if (result.warning) toast.warning(result.warning, { id: pending })
      else toast.success('Mensagem enviada', { id: pending })
      onSent()
      onClose()
    } catch (error) {
      toast.error((error as Error).message, { id: pending })
      setBusy(null)
    }
  }

  async function saveDraft(closeAfter: boolean) {
    setBusy('draft')
    try {
      const result = await apiRequest<{ ok: true; uid: number | null }>('/api/drafts', 'POST', await payload())
      setDraftUid(result.uid ?? undefined)
      toast.success('Rascunho salvo')
      onDraftSaved()
      if (closeAfter) onClose()
    } catch (error) {
      toast.error((error as Error).message)
    } finally {
      setBusy(null)
    }
  }

  function requestClose() {
    if (busy) return
    if (dirty) setConfirmClose(true)
    else onClose()
  }

  function handleKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (event.key === 'Enter' && (event.metaKey || event.ctrlKey) && !event.nativeEvent.isComposing && event.keyCode !== 229) {
      event.preventDefault()
      send()
    }
  }

  return (
    <>
      <Dialog open onOpenChange={(open) => !open && requestClose()}>
        <DialogContent
          showCloseButton={false}
          className="flex max-h-[92dvh] w-[calc(100%-1.5rem)] flex-col gap-0 overflow-hidden p-0 sm:max-w-2xl"
          onKeyDown={handleKeyDown}
        >
          <div className="airmail-edge h-1.5 shrink-0" aria-hidden="true" />
          <div className="flex items-center justify-between border-b px-5 py-3">
            <DialogTitle className="text-base font-semibold">{initial.title}</DialogTitle>
            <DialogDescription className="sr-only">Escreva e envie uma mensagem a partir de {email}</DialogDescription>
            <Button variant="ghost" size="icon-sm" onClick={requestClose} aria-label="Fechar">
              <X />
            </Button>
          </div>

          <div className="flex min-h-0 flex-1 flex-col overflow-y-auto">
            <Field label="De" htmlFor="compose-from">
              <span id="compose-from" className="truncate py-2 text-sm text-muted-foreground">
                {email}
              </span>
            </Field>
            <Field label="Para" htmlFor="compose-to">
              <Input
                id="compose-to"
                value={to}
                onChange={(e) => setTo(e.target.value)}
                placeholder="nome@exemplo.com, outro@exemplo.com"
                className="border-0 bg-transparent px-0 shadow-none focus-visible:ring-0"
                autoFocus={!initial.to}
              />
              {!showCc && (
                <button type="button" onClick={() => setShowCc(true)} className="shrink-0 text-xs font-medium text-primary hover:underline">
                  Cc/Cco
                </button>
              )}
            </Field>
            {showCc && (
              <>
                <Field label="Cc" htmlFor="compose-cc">
                  <Input id="compose-cc" value={cc} onChange={(e) => setCc(e.target.value)} className="border-0 bg-transparent px-0 shadow-none focus-visible:ring-0" />
                </Field>
                <Field label="Cco" htmlFor="compose-bcc">
                  <Input id="compose-bcc" value={bcc} onChange={(e) => setBcc(e.target.value)} className="border-0 bg-transparent px-0 shadow-none focus-visible:ring-0" />
                </Field>
              </>
            )}
            <Field label="Assunto" htmlFor="compose-subject">
              <Input
                id="compose-subject"
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                className="border-0 bg-transparent px-0 font-medium shadow-none focus-visible:ring-0"
              />
            </Field>
            <label htmlFor="compose-body" className="sr-only">
              Mensagem
            </label>
            <Textarea
              id="compose-body"
              ref={bodyRef}
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder="Escreva sua mensagem…"
              autoFocus={Boolean(initial.to)}
              onFocus={(e) => {
                if (initial.text.startsWith('\n\n') && e.currentTarget.selectionStart === e.currentTarget.value.length) {
                  e.currentTarget.setSelectionRange(0, 0)
                }
              }}
              className="min-h-64 flex-1 resize-none rounded-none border-0 bg-transparent px-5 py-4 leading-relaxed shadow-none focus-visible:ring-0"
            />

            {attachments.length > 0 && (
              <ul className="flex flex-wrap gap-2 px-5 pb-4" aria-label="Anexos">
                {attachments.map((a) => (
                  <li key={a.id} className="flex max-w-full items-center gap-2 rounded-md border bg-muted/60 py-1 pr-1 pl-2.5 text-xs">
                    <Paperclip className="size-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />
                    <span className="truncate">{a.filename}</span>
                    <span className="shrink-0 font-mono text-muted-foreground">{formatBytes(a.size)}</span>
                    <Button
                      variant="ghost"
                      size="icon-xs"
                      onClick={() => setAttachments((current) => current.filter((x) => x.id !== a.id))}
                      aria-label={`Remover ${a.filename}`}
                    >
                      <X />
                    </Button>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="flex items-center gap-2 border-t bg-muted/40 px-4 py-3">
            <Button onClick={send} disabled={busy !== null} className="gap-2 px-5">
              {busy === 'send' ? <Loader2 className="animate-spin" aria-hidden="true" /> : <Send aria-hidden="true" />}
              Enviar
            </Button>
            <input
              ref={fileInput}
              type="file"
              multiple
              className="sr-only"
              tabIndex={-1}
              aria-hidden="true"
              onChange={(e) => {
                addFiles(e.target.files)
                e.target.value = ''
              }}
            />
            <Button variant="ghost" size="icon" onClick={() => fileInput.current?.click()} aria-label="Anexar arquivos" title="Anexar arquivos">
              <Paperclip />
            </Button>
            <Button variant="ghost" size="icon" onClick={() => saveDraft(false)} disabled={busy !== null} aria-label="Salvar rascunho" title="Salvar rascunho">
              {busy === 'draft' ? <Loader2 className="animate-spin" /> : <Save />}
            </Button>
            <span className="ml-auto hidden text-xs text-muted-foreground sm:inline">Ctrl + Enter para enviar</span>
            <Button variant="ghost" size="icon" onClick={requestClose} aria-label="Descartar" title="Descartar" className="ml-auto sm:ml-0">
              <Trash2 />
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      <AlertDialog open={confirmClose} onOpenChange={setConfirmClose}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Salvar como rascunho?</AlertDialogTitle>
            <AlertDialogDescription>Você tem alterações que ainda não foram enviadas.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel
              onClick={() => {
                setConfirmClose(false)
                onClose()
              }}
            >
              Descartar
            </AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                setConfirmClose(false)
                saveDraft(true)
              }}
            >
              Salvar rascunho
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  )
}

function Field({ label, htmlFor, children }: { label: string; htmlFor: string; children: React.ReactNode }) {
  return (
    <div className="flex min-h-11 items-center gap-3 border-b px-5">
      <label htmlFor={htmlFor} className="w-14 shrink-0 text-xs font-medium text-muted-foreground">
        {label}
      </label>
      {children}
    </div>
  )
}
