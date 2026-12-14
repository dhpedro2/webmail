'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { ImageOff } from 'lucide-react'
import { Button } from '@/components/ui/button'

function buildDocument(html: string, allowRemote: boolean) {
  const remote = allowRemote ? ' https: http:' : ''
  // Scripts never run: the iframe sandbox omits allow-scripts and the CSP has no script-src.
  const csp = `default-src 'none'; img-src data: cid:${remote}; style-src 'unsafe-inline'${remote}; font-src data:${remote}; media-src data:${remote}`
  return `<!doctype html><html><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="${csp}"><base target="_blank"><style>html,body{margin:0;padding:0;background:#fff;color:#1a1d24;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Arial,sans-serif;font-size:14px;line-height:1.55;word-wrap:break-word;overflow-wrap:anywhere}body{padding:20px}img{max-width:100%;height:auto}table{max-width:100%}pre{white-space:pre-wrap}a{color:#2a4bc4}blockquote{margin:0 0 0 8px;padding-left:12px;border-left:2px solid #d5d9e2;color:#555}</style></head><body>${html}</body></html>`
}

const REMOTE_RE = /(src|background)\s*=\s*["']?\s*https?:|url\(\s*["']?\s*https?:/i

export function EmailBody({ html, text }: { html: string | null; text: string }) {
  const [allowRemote, setAllowRemote] = useState(false)
  const hasRemote = useMemo(() => Boolean(html && REMOTE_RE.test(html)), [html])

  if (!html) {
    return (
      <div className="whitespace-pre-wrap break-words rounded-xl border bg-card p-5 text-sm leading-relaxed text-card-foreground">
        {text || <span className="text-muted-foreground italic">Esta mensagem não possui conteúdo.</span>}
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-3">
      {hasRemote && !allowRemote && (
        <div className="flex flex-col gap-2 rounded-lg border bg-muted/60 px-4 py-3 text-sm sm:flex-row sm:items-center sm:justify-between">
          <span className="flex items-center gap-2 text-muted-foreground">
            <ImageOff className="size-4 shrink-0" aria-hidden="true" />
            Imagens externas foram bloqueadas para proteger sua privacidade.
          </span>
          <Button size="sm" variant="outline" onClick={() => setAllowRemote(true)}>
            Exibir imagens
          </Button>
        </div>
      )}
      <SandboxedFrame key={allowRemote ? 'remote' : 'local'} srcDoc={buildDocument(html, allowRemote)} />
    </div>
  )
}

function SandboxedFrame({ srcDoc }: { srcDoc: string }) {
  const ref = useRef<HTMLIFrameElement>(null)
  const [height, setHeight] = useState(320)

  const observer = useRef<ResizeObserver | null>(null)

  const measure = useCallback(() => {
    const doc = ref.current?.contentDocument
    if (doc?.documentElement) setHeight(Math.max(120, doc.documentElement.scrollHeight))
  }, [])

  const handleLoad = useCallback(() => {
    measure()
    observer.current?.disconnect()
    const body = ref.current?.contentDocument?.body
    if (body) {
      observer.current = new ResizeObserver(measure)
      observer.current.observe(body)
    }
  }, [measure])

  useEffect(() => () => observer.current?.disconnect(), [])

  return (
    <iframe
      ref={ref}
      title="Conteúdo do e-mail"
      srcDoc={srcDoc}
      onLoad={handleLoad}
      // allow-same-origin without allow-scripts lets us measure height while keeping email scripts disabled.
      sandbox="allow-same-origin allow-popups allow-popups-to-escape-sandbox"
      referrerPolicy="no-referrer"
      className="w-full rounded-xl border bg-card"
      style={{ height }}
    />
  )
}
