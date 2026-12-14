import 'server-only'
import { NextResponse } from 'next/server'
import { getSession, SessionConfigError, type MailSession } from './session'

export type MailErrorKind =
  | 'auth'
  | 'network'
  | 'tls'
  | 'validation'
  | 'not_found'
  | 'no_session'
  | 'config'
  | 'smtp'
  | 'unknown'

const STATUS: Record<MailErrorKind, number> = {
  auth: 401,
  no_session: 401,
  network: 502,
  tls: 502,
  smtp: 502,
  validation: 400,
  not_found: 404,
  config: 500,
  unknown: 500,
}

export class MailError extends Error {
  constructor(
    public kind: MailErrorKind,
    message: string,
  ) {
    super(message)
  }
}

interface LowLevelError {
  code?: string
  authenticationFailed?: boolean
  responseCode?: number
  responseText?: string
  message?: string
}

export function toMailError(error: unknown, context: 'imap' | 'smtp' = 'imap'): MailError {
  if (error instanceof MailError) return error
  if (error instanceof SessionConfigError) return new MailError('config', error.message)
  const e = (error ?? {}) as LowLevelError
  const label = context === 'imap' ? 'IMAP' : 'SMTP'
  if (e.authenticationFailed || e.code === 'EAUTH' || e.responseCode === 535) {
    return new MailError(
      'auth',
      'E-mail ou senha de aplicativo incorretos. Confira se você usou uma senha de app (não a senha normal) e se o acesso IMAP está ativado.',
    )
  }
  switch (e.code) {
    case 'ENOTFOUND':
    case 'EAI_AGAIN':
      return new MailError('network', `Servidor ${label} não encontrado. Verifique o endereço.`)
    case 'ECONNREFUSED':
      return new MailError('network', `O servidor ${label} recusou a conexão. Verifique a porta.`)
    case 'ETIMEDOUT':
    case 'ETIMEOUT':
    case 'CONNECT_TIMEOUT':
    case 'GREETING_TIMEOUT':
      return new MailError('network', `Tempo esgotado ao conectar ao servidor ${label}.`)
    case 'ESOCKET':
    case 'ECONNRESET':
    case 'EPROTO':
    case 'ERR_SSL_WRONG_VERSION_NUMBER':
      return new MailError('tls', `Falha na conexão segura com o servidor ${label}. Tente outro tipo de criptografia ou porta.`)
  }
  if (e.message && /certificate|ssl|tls/i.test(e.message)) {
    return new MailError('tls', `Falha na conexão segura com o servidor ${label}: ${e.message}`)
  }
  console.error(`[mailvision] ${label} error`, e.code, e.message)
  return new MailError('unknown', `Erro inesperado no servidor ${label}. Tente novamente.`)
}

export function errorResponse(error: unknown, context: 'imap' | 'smtp' = 'imap') {
  const mailError = toMailError(error, context)
  return NextResponse.json(
    { error: mailError.message, code: mailError.kind },
    { status: STATUS[mailError.kind] },
  )
}

export async function requireSession(): Promise<MailSession> {
  const session = await getSession()
  if (!session) throw new MailError('no_session', 'Sua sessão expirou. Conecte sua conta novamente.')
  return session
}

export function assertJson(request: Request) {
  if (!request.headers.get('content-type')?.includes('application/json')) {
    throw new MailError('validation', 'Requisição inválida.')
  }
}
