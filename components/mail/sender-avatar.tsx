import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar'
import { initials } from '@/lib/format'
import type { Address } from '@/lib/mail-types'
import { cn } from '@/lib/utils'

const TONES = [
  'bg-primary/15 text-primary',
  'bg-stamp/15 text-stamp',
  'bg-secondary text-secondary-foreground',
  'bg-muted-foreground/15 text-foreground',
]

function toneFor(value: string) {
  let hash = 0
  for (const char of value) hash = (hash * 31 + char.charCodeAt(0)) | 0
  return TONES[Math.abs(hash) % TONES.length]
}

export function SenderAvatar({
  address,
  hash,
  className,
}: {
  address: Address
  hash: string | null
  className?: string
}) {
  return (
    <Avatar className={cn('size-9', className)}>
      {hash && <AvatarImage src={`https://www.gravatar.com/avatar/${hash}?s=96&d=404`} alt="" />}
      <AvatarFallback className={cn('text-xs font-semibold', toneFor(address.address || address.name))}>
        {initials(address)}
      </AvatarFallback>
    </Avatar>
  )
}
