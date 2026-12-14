import { NextResponse } from 'next/server'
import {
  detectProvider,
  emailDomain,
  isValidEmail,
  type Security,
  type ServerConfig,
} from '@/lib/providers'
import { assertJson, errorResponse, MailError, toMailError } from '@/lib/server/errors'
import { testImapLogin } from '@/lib/server/imap'
import { assertPublicServer } from '@/lib/server/network'
import { isSessionConfigured, setSession } from '@/lib/server/session'
import { testSmtpLogin } from '@/lib/server/smtp'

export const runtime = 'nodejs'
export const maxDuration = 60

const SECURITY: Security[] = ['ssl', 'starttls', 'none']

function parseServer(value: unknown): ServerConfig | null {
  const v = value as Partial<ServerConfig> | undefined
  if (!v || typeof v.host !== 'string') return null
  const port = Number(v.port)
  const security = SECURITY.includes(v.security as Security) ? (v.security as Security) : 'ssl'
  return { host: v.host.trim().toLowerCase().slice(0, 253), port, security }
}

async function verify(imap: ServerConfig, smtp: ServerConfig, email: string, password: string) {
  try {
    await testImapLogin(imap, email, password)
  } catch (error) {
    throw toMailError(error, 'imap')
  }
  try {
    await testSmtpLogin(smtp, email, password)
  } catch (error) {
    const mailError = toMailError(error, 'smtp')
    throw new MailError(
      mailError.kind === 'auth' ? 'auth' : 'smtp',
      `Recebimento (IMAP) funcionou, mas o envio (SMTP) falhou: ${mailError.message}`,
    )
  }
}

export async function POST(request: Request) {
  try {
    assertJson(request)
    if (!isSessionConfigured()) {
      throw new MailError('config', 'O servidor não está configurado: defina a variável SESSION_SECRET.')
    }
    const body = (await request.json()) as Record<string, unknown>
    const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : ''
    let password = typeof body.password === 'string' ? body.password : ''

    if (!isValidEmail(email)) throw new MailError('validation', 'Informe um endereço de e-mail válido.')
    if (!password || password.length > 256) throw new MailError('validation', 'Informe a senha de aplicativo.')

    const preset = detectProvider(email)
    const manual = body.manual as { imap?: unknown; smtp?: unknown } | undefined
    let imap = parseServer(manual?.imap)
    let smtp = parseServer(manual?.smtp)

    if (!imap || !smtp) {
      if (!preset) {
        return NextResponse.json(
          {
            error: `Não reconhecemos o provedor de "${emailDomain(email)}". Informe os servidores IMAP e SMTP.`,
            code: 'needs_manual',
          },
          { status: 422 },
        )
      }
      imap = preset.imap
      smtp = preset.smtp
      // Provider app passwords are shown grouped with spaces but never contain them.
      password = password.replace(/\s+/g, '')
    } else {
      await assertPublicServer(imap, 'IMAP')
      await assertPublicServer(smtp, 'SMTP')
    }

    await verify(imap, smtp, email, password)

    const usingPreset = preset && imap.host === preset.imap.host
    await setSession({
      email,
      password,
      providerId: usingPreset ? preset.id : 'custom',
      providerName: usingPreset ? preset.name : emailDomain(email),
      imap,
      smtp,
      savesSent: usingPreset ? preset.savesSent : false,
      createdAt: Date.now(),
    })

    return NextResponse.json({ ok: true, email })
  } catch (error) {
    return errorResponse(error)
  }
}
