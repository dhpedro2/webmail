'use client'

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { Loader2, Mail, UserRound } from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog'

export function SavedEmailPicker() {
  const router = useRouter()
  const [open, setOpen] = useState(false)
  const [emails, setEmails] = useState<string[] | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [loggingIn, setLoggingIn] = useState<string | null>(null)

  useEffect(() => {
    void loadEmails()
  }, [])

  async function loadEmails() {
    if (emails || loading) return
    setLoading(true)
    setError(null)
    try {
      const response = await fetch('/api/saved-emails', { cache: 'no-store' })
      const data = await response.json()
      if (!response.ok) throw new Error(data.error || 'Falha ao carregar os emails.')
      setEmails(data.emails)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Falha ao carregar os emails.')
    } finally {
      setLoading(false)
    }
  }

  function chooseEmail(email: string) {
    setError(null)
    setLoggingIn(email)
    void fetch('/api/auth/saved-login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email }),
    })
      .then(async (response) => {
        const data = await response.json()
        if (!response.ok) throw new Error(data.error || 'Não foi possível entrar nessa conta.')
        setOpen(false)
        router.refresh()
      })
      .catch((err) => setError(err instanceof Error ? err.message : 'Não foi possível entrar nessa conta.'))
      .finally(() => setLoggingIn(null))
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger render={<Button type="button" variant="outline" className="w-full" />}
      >
        <UserRound aria-hidden="true" /> Escolher email salvo
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Emails disponíveis</DialogTitle>
          <DialogDescription>Escolha uma conta para entrar usando a senha de app salva com segurança no servidor.</DialogDescription>
        </DialogHeader>
        <div className="flex max-h-72 flex-col gap-2 overflow-y-auto py-1">
          {loading && (
            <div className="flex items-center gap-2 py-4 text-sm text-muted-foreground">
              <Loader2 className="size-4 animate-spin" />Carregando emails...
            </div>
          )}
          {error && <p role="alert" className="py-3 text-sm text-destructive">{error}</p>}
          {emails?.length === 0 && <p className="py-3 text-sm text-muted-foreground">Nenhum email válido encontrado.</p>}
          {emails?.map((email) => (
            <div key={email} className="flex items-center justify-between gap-3 rounded-lg border p-3">
              <span className="min-w-0 truncate text-sm">{email}</span>
              <Button type="button" size="sm" disabled={loggingIn !== null} onClick={() => chooseEmail(email)}>
                {loggingIn === email ? (
                  <Loader2 className="animate-spin" aria-hidden="true" />
                ) : (
                  <Mail aria-hidden="true" />
                )}
                {loggingIn === email ? 'Conectando…' : 'Login'}
              </Button>
            </div>
          ))}
        </div>
      </DialogContent>
    </Dialog>
  )
}
