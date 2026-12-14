import Image from 'next/image'
import { Lock, Mail, ServerCog } from 'lucide-react'
import { ThemeToggle } from '@/components/theme-toggle'
import { ConnectForm } from './connect-form'
import { SavedEmailPicker } from './saved-email-picker'

const POINTS = [
  { icon: ServerCog, text: 'Conexão direta com IMAP e SMTP do seu provedor' },
  { icon: Lock, text: 'Senha criptografada (AES-256-GCM) e nunca exposta ao navegador' },
  { icon: Mail, text: 'Gmail, Outlook, Yahoo, iCloud e qualquer servidor compatível' },
]

export function ConnectScreen({ configured }: { configured: boolean }) {
  return (
    <main className="grid min-h-dvh lg:grid-cols-[1.05fr_1fr]">
      <section className="relative hidden overflow-hidden border-r bg-sidebar lg:flex lg:flex-col">
        <Image
          src="/images/airmail.png"
          alt="Envelopes de correio aéreo empilhados sobre uma mesa"
          fill
          priority
          sizes="50vw"
          className="object-cover"
        />
        <div className="relative mt-auto flex flex-col gap-6 bg-card/90 p-10 backdrop-blur-md">
          <p className="max-w-md text-pretty text-2xl font-semibold leading-snug tracking-tight text-card-foreground">
            Toda a sua correspondência, entregue em uma interface que respeita seu tempo.
          </p>
          <ul className="flex flex-col gap-3">
            {POINTS.map(({ icon: Icon, text }) => (
              <li key={text} className="flex items-center gap-3 text-sm text-muted-foreground">
                <Icon className="size-4 shrink-0 text-primary" aria-hidden="true" />
                {text}
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section className="flex flex-col">
        <header className="flex items-center justify-between px-6 py-5 sm:px-10">
          <div className="flex items-center gap-2.5">
            <span className="flex size-8 items-center justify-center rounded-md bg-primary text-primary-foreground">
              <Mail className="size-4" aria-hidden="true" />
            </span>
            <span className="text-lg font-semibold tracking-tight">MailVision</span>
          </div>
          <ThemeToggle />
        </header>
        <div className="flex flex-1 items-center justify-center px-6 pb-12 sm:px-10">
          <div className="w-full max-w-md animate-rise">
            <ConnectForm configured={configured} />
            <div className="mt-3"><SavedEmailPicker /></div>
          </div>
        </div>
      </section>
    </main>
  )
}
