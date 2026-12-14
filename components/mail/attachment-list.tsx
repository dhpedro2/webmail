import { Download, Eye, FileArchive, FileImage, FileText, File as FileIcon, Paperclip } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { formatBytes } from '@/lib/format'
import type { AttachmentInfo, FolderKey } from '@/lib/mail-types'

const PREVIEWABLE = ['image/png', 'image/jpeg', 'image/gif', 'image/webp', 'application/pdf']

function iconFor(type: string) {
  if (type.startsWith('image/')) return FileImage
  if (type.includes('pdf') || type.startsWith('text/') || type.includes('document')) return FileText
  if (type.includes('zip') || type.includes('compressed') || type.includes('tar')) return FileArchive
  return FileIcon
}

export function AttachmentList({
  uid,
  folder,
  attachments,
}: {
  uid: number
  folder: FolderKey
  attachments: AttachmentInfo[]
}) {
  return (
    <section aria-label="Anexos" className="flex flex-col gap-3">
      <h2 className="flex items-center gap-2 text-sm font-semibold">
        <Paperclip className="size-4 text-muted-foreground" aria-hidden="true" />
        {attachments.length} {attachments.length === 1 ? 'anexo' : 'anexos'}
      </h2>
      <ul className="grid gap-3 sm:grid-cols-2">
        {attachments.map((attachment) => {
          const base = `/api/messages/${uid}/attachments/${attachment.index}?folder=${folder}`
          const type = attachment.contentType.toLowerCase()
          const previewable = PREVIEWABLE.includes(type)
          const isImage = previewable && type.startsWith('image/')
          const Icon = iconFor(type)
          return (
            <li key={attachment.index} className="flex flex-col overflow-hidden rounded-lg border bg-card">
              {isImage && (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={`${base}&inline=1`}
                  alt={`Prévia de ${attachment.filename}`}
                  loading="lazy"
                  className="h-36 w-full border-b bg-muted object-cover"
                />
              )}
              <div className="flex items-center gap-3 p-3">
                <span className="flex size-9 shrink-0 items-center justify-center rounded-md bg-secondary text-secondary-foreground">
                  <Icon className="size-4" aria-hidden="true" />
                </span>
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="truncate text-sm font-medium" title={attachment.filename}>
                    {attachment.filename}
                  </span>
                  <span className="font-mono text-[11px] text-muted-foreground">{formatBytes(attachment.size)}</span>
                </span>
                {previewable && (
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    nativeButton={false}
                    render={<a href={`${base}&inline=1`} target="_blank" rel="noopener noreferrer" />}
                    aria-label={`Visualizar ${attachment.filename}`}
                  >
                    <Eye />
                  </Button>
                )}
                <Button
                  variant="ghost"
                  size="icon-sm"
                  nativeButton={false}
                  render={<a href={base} download={attachment.filename} />}
                  aria-label={`Baixar ${attachment.filename}`}
                >
                  <Download />
                </Button>
              </div>
            </li>
          )
        })}
      </ul>
    </section>
  )
}
