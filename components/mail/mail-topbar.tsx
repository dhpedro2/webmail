'use client'

import { useState } from 'react'
import { LogOut, Menu, RefreshCw, Search, X } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { Input } from '@/components/ui/input'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { ThemeToggle } from '@/components/theme-toggle'
import { apiRequest } from '@/lib/api-client'
import { initials } from '@/lib/format'
import { cn } from '@/lib/utils'

interface Props {
  email: string
  providerName: string
  search: string
  onSearchChange: (value: string) => void
  onOpenNav: () => void
  onRefresh: () => void
  refreshing: boolean
}

export function MailTopbar({ email, providerName, search, onSearchChange, onOpenNav, onRefresh, refreshing }: Props) {
  const [leaving, setLeaving] = useState(false)

  async function disconnect() {
    setLeaving(true)
    try {
      await apiRequest('/api/auth/disconnect', 'POST')
      toast.success('Conta desconectada')
      window.location.reload()
    } catch {
      setLeaving(false)
      toast.error('Não foi possível desconectar. Tente novamente.')
    }
  }

  return (
    <header className="flex h-16 shrink-0 items-center gap-2 border-b bg-background/80 px-3 backdrop-blur sm:gap-3 sm:px-4">
      <Button variant="ghost" size="icon" className="lg:hidden" onClick={onOpenNav} aria-label="Abrir menu de pastas">
        <Menu />
      </Button>

      <div className="relative max-w-2xl flex-1">
        <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
        <label htmlFor="mail-search" className="sr-only">
          Pesquisar e-mails
        </label>
        <Input
          id="mail-search"
          type="search"
          value={search}
          onChange={(e) => onSearchChange(e.target.value)}
          placeholder="Pesquisar por remetente, assunto ou conteúdo"
          className="h-10 rounded-full bg-muted/70 pr-9 pl-9 [&::-webkit-search-cancel-button]:hidden"
        />
        {search && (
          <button
            type="button"
            onClick={() => onSearchChange('')}
            className="absolute top-1/2 right-3 -translate-y-1/2 rounded-full p-0.5 text-muted-foreground hover:text-foreground"
            aria-label="Limpar pesquisa"
          >
            <X className="size-4" />
          </button>
        )}
      </div>

      <div className="ml-auto flex items-center gap-1">
        <Tooltip>
          <TooltipTrigger render={<Button variant="ghost" size="icon" onClick={onRefresh} aria-label="Atualizar caixa" />}>
            <RefreshCw className={cn(refreshing && 'animate-spin')} />
          </TooltipTrigger>
          <TooltipContent>Atualizar (automático a cada 30s)</TooltipContent>
        </Tooltip>
        <ThemeToggle />
        <DropdownMenu>
          <DropdownMenuTrigger
            render={
              <Button variant="ghost" size="icon" className="rounded-full" aria-label="Menu da conta" />
            }
          >
            <span className="flex size-8 items-center justify-center rounded-full bg-primary text-xs font-semibold text-primary-foreground">
              {initials({ name: '', address: email })}
            </span>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-64">
            <DropdownMenuGroup>
              <DropdownMenuLabel className="flex flex-col gap-0.5">
                <span className="truncate text-sm font-medium text-foreground">{email}</span>
                <span className="text-xs font-normal text-muted-foreground">{providerName} · IMAP/SMTP</span>
              </DropdownMenuLabel>
            </DropdownMenuGroup>
            <DropdownMenuSeparator />
            <DropdownMenuItem variant="destructive" onClick={disconnect} disabled={leaving}>
              <LogOut />
              {leaving ? 'Desconectando…' : 'Desconectar conta'}
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </header>
  )
}
