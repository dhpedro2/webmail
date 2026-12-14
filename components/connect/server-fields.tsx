'use client'

import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import type { Security, ServerConfig } from '@/lib/providers'
import { cn } from '@/lib/utils'

const OPTIONS: { value: Security; label: string }[] = [
  { value: 'ssl', label: 'SSL/TLS' },
  { value: 'starttls', label: 'STARTTLS' },
  { value: 'none', label: 'Nenhuma' },
]

interface Props {
  label: string
  idPrefix: string
  value: ServerConfig
  onChange: (value: ServerConfig) => void
  disabled?: boolean
}

export function ServerFields({ label, idPrefix, value, onChange, disabled }: Props) {
  return (
    <fieldset className="flex flex-col gap-3 rounded-lg border bg-muted/40 p-4" disabled={disabled}>
      <legend className="px-1 text-xs font-semibold tracking-wide text-muted-foreground uppercase">{label}</legend>
      <div className="grid grid-cols-[1fr_5.5rem] gap-3">
        <div className="flex flex-col gap-1.5">
          <Label htmlFor={`${idPrefix}-host`} className="text-xs">
            Servidor
          </Label>
          <Input
            id={`${idPrefix}-host`}
            value={value.host}
            onChange={(e) => onChange({ ...value, host: e.target.value })}
            placeholder={`${idPrefix}.seudominio.com`}
            autoCapitalize="none"
            spellCheck={false}
            className="font-mono text-xs"
          />
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor={`${idPrefix}-port`} className="text-xs">
            Porta
          </Label>
          <Input
            id={`${idPrefix}-port`}
            inputMode="numeric"
            value={String(value.port)}
            onChange={(e) => onChange({ ...value, port: Number(e.target.value.replace(/\D/g, '')) || 0 })}
            className="font-mono text-xs"
          />
        </div>
      </div>
      <div className="flex flex-col gap-1.5">
        <span id={`${idPrefix}-security-label`} className="text-xs font-medium">
          Criptografia
        </span>
        <div role="radiogroup" aria-labelledby={`${idPrefix}-security-label`} className="grid grid-cols-3 gap-1 rounded-md bg-background p-1">
          {OPTIONS.map((option) => {
            const selected = value.security === option.value
            return (
              <button
                key={option.value}
                type="button"
                role="radio"
                aria-checked={selected}
                onClick={() => onChange({ ...value, security: option.value })}
                className={cn(
                  'rounded px-2 py-1.5 text-xs font-medium transition-colors',
                  selected ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:bg-accent hover:text-accent-foreground',
                )}
              >
                {option.label}
              </button>
            )
          })}
        </div>
        {value.security === 'none' && (
          <p className="text-xs text-destructive">Sem criptografia, sua senha trafega em texto aberto. Evite.</p>
        )}
      </div>
    </fieldset>
  )
}
