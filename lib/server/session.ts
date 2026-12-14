import 'server-only'
import './env'
import crypto from 'node:crypto'
import { cookies } from 'next/headers'
import type { ServerConfig } from '@/lib/providers'

export interface MailSession {
  email: string
  password: string
  providerId: string
  providerName: string
  imap: ServerConfig
  smtp: ServerConfig
  savesSent: boolean
  createdAt: number
}

const COOKIE_NAME = 'mv_session'
const MAX_AGE_SECONDS = 60 * 60 * 24 * 7
const AAD = Buffer.from('mailvision:session:v1')

export class SessionConfigError extends Error {
  constructor() {
    super('SESSION_SECRET ausente ou muito curto (mínimo de 32 caracteres).')
  }
}

function getKey() {
  const secret = process.env.SESSION_SECRET
  if (!secret || secret.length < 32) throw new SessionConfigError()
  return crypto.createHash('sha256').update(secret).digest()
}

export function isSessionConfigured() {
  const secret = process.env.SESSION_SECRET
  return Boolean(secret && secret.length >= 32)
}

function encrypt(payload: MailSession) {
  const iv = crypto.randomBytes(12)
  const cipher = crypto.createCipheriv('aes-256-gcm', getKey(), iv)
  cipher.setAAD(AAD)
  const ciphertext = Buffer.concat([cipher.update(JSON.stringify(payload), 'utf8'), cipher.final()])
  return Buffer.concat([iv, cipher.getAuthTag(), ciphertext]).toString('base64url')
}

function decrypt(token: string): MailSession | null {
  try {
    const raw = Buffer.from(token, 'base64url')
    if (raw.length < 29) return null
    const decipher = crypto.createDecipheriv('aes-256-gcm', getKey(), raw.subarray(0, 12))
    decipher.setAAD(AAD)
    decipher.setAuthTag(raw.subarray(12, 28))
    const plain = Buffer.concat([decipher.update(raw.subarray(28)), decipher.final()])
    const session = JSON.parse(plain.toString('utf8')) as MailSession
    if (Date.now() - session.createdAt > MAX_AGE_SECONDS * 1000) return null
    return session
  } catch {
    return null
  }
}

function cookieOptions() {
  return {
    httpOnly: true,
    secure: true,
    // The v0 preview renders inside a cross-site iframe, which needs SameSite=None during development.
    sameSite: (process.env.NODE_ENV === 'production' ? 'lax' : 'none') as 'lax' | 'none',
    path: '/',
    maxAge: MAX_AGE_SECONDS,
  }
}

export async function getSession(): Promise<MailSession | null> {
  if (!isSessionConfigured()) return null
  const store = await cookies()
  const token = store.get(COOKIE_NAME)?.value
  return token ? decrypt(token) : null
}

export async function setSession(session: MailSession) {
  const store = await cookies()
  store.set(COOKIE_NAME, encrypt(session), cookieOptions())
}

export async function clearSession() {
  const store = await cookies()
  store.set(COOKIE_NAME, '', { ...cookieOptions(), maxAge: 0 })
}
