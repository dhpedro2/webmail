'use client'

import { useMemo, useState, type FormEvent } from 'react'
import { useRouter } from 'next/navigation'
import { AlertCircle, CheckCircle2, ChevronDown, Eye, EyeOff, ExternalLink, Loader2, ShieldCheck } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { apiRequest, ApiError } from '@/lib/api-client'
import { detectProvider, guessServers, isValidEmail, type ServerConfig } from '@/lib/providers'
import { cn } from '@/lib/utils'
import { ServerFields } from './server-fields'

type Status = 'idle' | 'connecting' | 'connected' | 'error'

export function ConnectForm({ configured }: { configured: boolean }) {
  const router = useRouter()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [manualOpen, setManualOpen] = useState(false)
  const [imap, setImap] = useState<ServerConfig>(guessServers('').imap)
  const [smtp, setSmtp] = useState<ServerConfig>(guessServers('').smtp)
  const [status, setStatus] = useState<Status>('idle')
  const [error, setError] = useState<string | null>(null)

  const emailValid = isValidEmail(email.trim())
  const provider = useMemo(() => (emailValid ? detectProvider(email.trim()) : null), [email, emailValid])
  const unknownProvider = emailValid && !provider

  function openManual() {
    const guess = provider ? { imap: provider.imap, smtp: provider.smtp } : guessServers(email.trim())
    setImap(guess.imap)
    setSmtp(guess.smtp)
    setManualOpen(true)
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!emailValid) {
      setError('Informe um endereço de e-mail válido.')
      setStatus('error')
      return
    }
    if (!password) {
      setError('Informe a senha de aplicativo.')
      setStatus('error')
      return
    }
    if (unknownProvider && !manualOpen) {
      openManual()
      setError('Não reconhecemos seu provedor. Confira os servidores abaixo e conecte novamente.')
      setStatus('error')
      return
    }
    setStatus('connecting')
    setError(null)
    try {
      await apiRequest('/api/auth/connect', 'POST', {
        email: email.trim(),
        password,
        manual: manualOpen ? { imap, smtp } : undefined,
      })
      setStatus('connected')
      setPassword('')
      setTimeout(() => router.refresh(), 700)
    } catch (err) {
      const apiError = err as ApiError
      if (apiError.code === 'needs_manual') openManual()
      setError(apiError.message)
      setStatus('error')
    }
  }

  const busy = status === 'connecting' || status === 'connected'

  return (
    <div className="overflow-hidden rounded-xl border bg-card text-card-foreground shadow-sm">
      <div className="airmail-edge h-1.5" aria-hidden="true" />
      <form onSubmit={handleSubmit} className="flex flex-col gap-6 p-6 sm:p-8" noValidate>
        <div className="flex flex-col gap-2">
          <h1 className="text-balance text-2xl font-semibold tracking-tight">Conecte sua conta de e-mail</h1>
          <p className="text-pretty text-sm leading-relaxed text-muted-foreground">
            Use seu endereço e uma senha de aplicativo. Nada de painéis externos — seus e-mails chegam direto aqui.
          </p>
        </div>

        {!configured && (
          <div role="alert" className="flex gap-3 rounded-lg border border-destructive/30 bg-destructive/10 p-3 text-sm text-destructive">
            <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
            <p className="leading-relaxed">
              O servidor ainda não tem a variável <code className="font-mono">SESSION_SECRET</code> configurada (mínimo de
              32 caracteres). Adicione-a em Configurações → Vars para habilitar conexões seguras.
            </p>
          </div>
        )}

        <div className="flex flex-col gap-2">
          <Label htmlFor="email">Endereço de e-mail</Label>
          <Input
            id="email"
            type="email"
            inputMode="email"
            autoComplete="email"
            placeholder="voce@gmail.com"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            disabled={busy}
            className="h-10"
            aria-describedby="provider-status"
          />
          <div id="provider-status" aria-live="polite" className="min-h-5 text-xs">
            {provider && (
              <div className="flex flex-col gap-1 animate-rise">
                <span className="inline-flex items-center gap-1.5 font-medium text-primary">
                  <CheckCircle2 className="size-3.5" aria-hidden="true" />
                  {provider.name} detectado — servidores configurados automaticamente
                </span>
                {provider.hint && <span className="leading-relaxed text-muted-foreground">{provider.hint}</span>}
              </div>
            )}
            {unknownProvider && (
              <span className="text-muted-foreground">
                Provedor não reconhecido. Vamos pedir os dados do servidor IMAP/SMTP.
              </span>
            )}
          </div>
        </div>

        <div className="flex flex-col gap-2">
          <div className="flex items-center justify-between gap-2">
            <Label htmlFor="password">Senha de aplicativo</Label>
            {provider?.appPasswordUrl && (
              <a
                href={provider.appPasswordUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-xs font-medium text-primary underline-offset-4 hover:underline"
              >
                Gerar senha de app
                <ExternalLink className="size-3" aria-hidden="true" />
              </a>
            )}
          </div>
          <div className="relative">
            <Input
              id="password"
              type={showPassword ? 'text' : 'password'}
              autoComplete="current-password"
              placeholder="xxxx xxxx xxxx xxxx"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              disabled={busy}
              className="h-10 pr-10 font-mono"
            />
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              className="absolute top-1/2 right-1.5 -translate-y-1/2"
              onClick={() => setShowPassword((v) => !v)}
              aria-label={showPassword ? 'Ocultar senha' : 'Mostrar senha'}
              aria-pressed={showPassword}
            >
              {showPassword ? <EyeOff /> : <Eye />}
            </Button>
          </div>
        </div>

        <div className="flex flex-col gap-4">
          <button
            type="button"
            onClick={() => (manualOpen ? setManualOpen(false) : openManual())}
            className="inline-flex w-fit items-center gap-1.5 text-sm font-medium text-muted-foreground hover:text-foreground"
            aria-expanded={manualOpen}
            aria-controls="manual-servers"
          >
            <ChevronDown className={cn('size-4 transition-transform', manualOpen && 'rotate-180')} aria-hidden="true" />
            Configuração manual do servidor
          </button>
          {manualOpen && (
            <div id="manual-servers" className="flex flex-col gap-4 animate-rise">
              <ServerFields label="Recebimento (IMAP)" idPrefix="imap" value={imap} onChange={setImap} disabled={busy} />
              <ServerFields label="Envio (SMTP)" idPrefix="smtp" value={smtp} onChange={setSmtp} disabled={busy} />
            </div>
          )}
        </div>

        {status === 'error' && error && (
          <div role="alert" className="flex gap-3 rounded-lg border border-destructive/30 bg-destructive/10 p-3 text-sm text-destructive animate-rise">
            <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
            <p className="leading-relaxed">{error}</p>
          </div>
        )}

        <div className="flex flex-col gap-3">
          <Button type="submit" size="lg" className="h-11 w-full text-sm" disabled={busy || !configured}>
            {status === 'connecting' && <Loader2 className="animate-spin" aria-hidden="true" />}
            {status === 'connected' && <CheckCircle2 aria-hidden="true" />}
            {status === 'connecting' ? 'Conectando ao servidor…' : status === 'connected' ? 'Conectado! Abrindo caixa…' : 'Conectar minha conta'}
          </Button>
          <ConnectionIndicator status={status} />
        </div>

        <p className="flex items-start gap-2 text-xs leading-relaxed text-muted-foreground">
          <ShieldCheck className="mt-0.5 size-3.5 shrink-0 text-primary" aria-hidden="true" />
          Sua senha é verificada diretamente no servidor do provedor e guardada apenas de forma criptografada em um
          cookie protegido, inacessível ao JavaScript da página.
        </p>
      </form>
    </div>
  )
}

function ConnectionIndicator({ status }: { status: Status }) {
  const steps = ['Servidor', 'Autenticação', 'Caixa de entrada']
  const active = status === 'connecting' ? 1 : status === 'connected' ? 3 : 0
  return (
    <div className="flex items-center gap-2" aria-hidden={status === 'idle'}>
      {steps.map((step, index) => (
        <div key={step} className="flex flex-1 flex-col gap-1.5">
          <div className="h-1 overflow-hidden rounded-full bg-muted">
            <div
              className={cn(
                'h-full rounded-full bg-primary transition-all duration-700',
                status === 'error' && 'bg-destructive',
                index < active || (status === 'connecting' && index === 1) ? 'w-full' : 'w-0',
                status === 'connecting' && index === 1 && 'animate-pulse',
                status === 'error' && 'w-full opacity-40',
              )}
            />
          </div>
          <span className="text-[11px] text-muted-foreground">{step}</span>
        </div>
      ))}
      <span className="sr-only" aria-live="polite">
        {status === 'connecting' ? 'Conectando' : status === 'connected' ? 'Conectado' : ''}
      </span>
    </div>
  )
}
