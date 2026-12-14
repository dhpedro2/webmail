import { NextResponse } from 'next/server'
import { serverEnv } from '@/lib/server/env'
import { detectProvider, isValidEmail } from '@/lib/providers'
import { assertJson, errorResponse, MailError, toMailError } from '@/lib/server/errors'
import { testImapLogin } from '@/lib/server/imap'
import { isSessionConfigured, setSession } from '@/lib/server/session'
import { testSmtpLogin } from '@/lib/server/smtp'

export const runtime = 'nodejs'
export const maxDuration = 60

function requireLocalRequest(request: Request) {
  const hostname = new URL(request.url).hostname
  if (hostname !== 'localhost' && hostname !== '127.0.0.1' && hostname !== '[::1]' && hostname !== '::1') {
    throw new MailError('auth', 'O login salvo está disponível somente no acesso local.')
  }
}

export async function POST(request: Request) {
  try {
    assertJson(request)
    requireLocalRequest(request)
    if (!isSessionConfigured()) throw new MailError('config', 'Defina SESSION_SECRET no servidor.')

    const { email: rawEmail } = (await request.json()) as { email?: unknown }
    const email = typeof rawEmail === 'string' ? rawEmail.trim().toLowerCase() : ''
    if (!isValidEmail(email)) throw new MailError('validation', 'Email inválido.')

    const supabaseUrl = serverEnv('SUPABASE_URL')
    const serviceKey = serverEnv('SUPABASE_SERVICE_ROLE_KEY')
    if (!supabaseUrl || !serviceKey) throw new MailError('config', 'Supabase não está configurado no servidor.')

    const query = new URLSearchParams({
      select: 'id,email,app_password',
      id: 'gt.64',
      validated_at: 'not.is.null',
      email: `eq.${email}`,
      order: 'id.desc',
    })
    const result = await fetch(`${supabaseUrl.replace(/\/$/, '')}/rest/v1/app_passwords?${query}`, {
      headers: { apikey: serviceKey, Authorization: `Bearer ${serviceKey}` },
      cache: 'no-store',
    })
    if (!result.ok) throw new MailError('config', 'Não foi possível consultar a conta salva no Supabase.')

    const rows = (await result.json()) as Array<{ email: string; app_password: string | null }>
    const provider = detectProvider(email)
    if (!provider) throw new MailError('config', 'O provedor deste email não tem configuração automática.')

    let lastError: unknown = null
    let lastContext: 'imap' | 'smtp' = 'imap'
    for (const row of rows) {
      const password = row.app_password?.replace(/\s+/g, '')
      if (!password || row.email.toLowerCase() !== email) continue
      try {
        lastContext = 'imap'
        await testImapLogin(provider.imap, email, password)
        lastContext = 'smtp'
        await testSmtpLogin(provider.smtp, email, password)
        await setSession({
          email,
          password,
          providerId: provider.id,
          providerName: provider.name,
          imap: provider.imap,
          smtp: provider.smtp,
          savesSent: provider.savesSent,
          createdAt: Date.now(),
        })
        return NextResponse.json({ ok: true, email })
      } catch (error) {
        lastError = error
      }
    }

    if (lastError) {
      const mailError = toMailError(lastError, lastContext)
      throw new MailError(mailError.kind, `Não foi possível entrar com a senha salva: ${mailError.message}`)
    }
    throw new MailError('auth', 'Nenhuma senha de app encontrada para esse email acima do ID 64.')
  } catch (error) {
    return errorResponse(error)
  }
}
