export type Security = 'ssl' | 'starttls' | 'none'

export interface ServerConfig {
  host: string
  port: number
  security: Security
}

export interface ProviderPreset {
  id: string
  name: string
  domains: string[]
  imap: ServerConfig
  smtp: ServerConfig
  /** Whether the provider stores a copy in "Sent" when mail goes out via SMTP */
  savesSent: boolean
  appPasswordUrl?: string
  hint?: string
}

export const PROVIDERS: ProviderPreset[] = [
  {
    id: 'gmail',
    name: 'Gmail',
    domains: ['gmail.com', 'googlemail.com'],
    imap: { host: 'imap.gmail.com', port: 993, security: 'ssl' },
    smtp: { host: 'smtp.gmail.com', port: 465, security: 'ssl' },
    savesSent: true,
    appPasswordUrl: 'https://myaccount.google.com/apppasswords',
    hint: 'Ative a verificação em duas etapas e gere uma senha de app de 16 caracteres.',
  },
  {
    id: 'outlook',
    name: 'Outlook',
    domains: [
      'outlook.com',
      'outlook.com.br',
      'hotmail.com',
      'hotmail.com.br',
      'live.com',
      'live.com.br',
      'msn.com',
    ],
    imap: { host: 'outlook.office365.com', port: 993, security: 'ssl' },
    smtp: { host: 'smtp-mail.outlook.com', port: 587, security: 'starttls' },
    savesSent: true,
    appPasswordUrl: 'https://account.live.com/proofs/AppPassword',
    hint: 'Algumas contas Microsoft bloqueiam IMAP com senha de app. Verifique se o IMAP está ativo nas configurações do Outlook.',
  },
  {
    id: 'yahoo',
    name: 'Yahoo',
    domains: ['yahoo.com', 'yahoo.com.br', 'ymail.com', 'rocketmail.com'],
    imap: { host: 'imap.mail.yahoo.com', port: 993, security: 'ssl' },
    smtp: { host: 'smtp.mail.yahoo.com', port: 465, security: 'ssl' },
    savesSent: false,
    appPasswordUrl: 'https://login.yahoo.com/account/security',
    hint: 'Gere uma senha de app em Segurança da conta.',
  },
  {
    id: 'icloud',
    name: 'iCloud',
    domains: ['icloud.com', 'me.com', 'mac.com'],
    imap: { host: 'imap.mail.me.com', port: 993, security: 'ssl' },
    smtp: { host: 'smtp.mail.me.com', port: 587, security: 'starttls' },
    savesSent: false,
    appPasswordUrl: 'https://account.apple.com/account/manage',
    hint: 'Crie uma senha específica de app no seu Apple ID.',
  },
  {
    id: 'zoho',
    name: 'Zoho Mail',
    domains: ['zoho.com', 'zohomail.com'],
    imap: { host: 'imap.zoho.com', port: 993, security: 'ssl' },
    smtp: { host: 'smtp.zoho.com', port: 465, security: 'ssl' },
    savesSent: false,
  },
  {
    id: 'aol',
    name: 'AOL',
    domains: ['aol.com'],
    imap: { host: 'imap.aol.com', port: 993, security: 'ssl' },
    smtp: { host: 'smtp.aol.com', port: 465, security: 'ssl' },
    savesSent: false,
  },
  {
    id: 'gmx',
    name: 'GMX',
    domains: ['gmx.com', 'gmx.net', 'gmx.de'],
    imap: { host: 'imap.gmx.com', port: 993, security: 'ssl' },
    smtp: { host: 'mail.gmx.com', port: 587, security: 'starttls' },
    savesSent: false,
  },
  {
    id: 'fastmail',
    name: 'Fastmail',
    domains: ['fastmail.com', 'fastmail.fm'],
    imap: { host: 'imap.fastmail.com', port: 993, security: 'ssl' },
    smtp: { host: 'smtp.fastmail.com', port: 465, security: 'ssl' },
    savesSent: false,
  },
  {
    id: 'uol',
    name: 'UOL',
    domains: ['uol.com.br'],
    imap: { host: 'imap.uol.com.br', port: 993, security: 'ssl' },
    smtp: { host: 'smtps.uol.com.br', port: 587, security: 'starttls' },
    savesSent: false,
  },
  {
    id: 'bol',
    name: 'BOL',
    domains: ['bol.com.br'],
    imap: { host: 'imap.bol.com.br', port: 993, security: 'ssl' },
    smtp: { host: 'smtps.bol.com.br', port: 587, security: 'starttls' },
    savesSent: false,
  },
]

export const ALLOWED_PORTS = [143, 993, 25, 465, 587, 2525]

const EMAIL_RE = /^[^\s@<>()[\]\\,;:"]+@[^\s@<>()[\]\\,;:"]+\.[^\s@<>()[\]\\,;:"]{2,}$/

export function isValidEmail(value: string) {
  return value.length <= 254 && EMAIL_RE.test(value)
}

export function emailDomain(email: string) {
  const at = email.lastIndexOf('@')
  return at === -1 ? '' : email.slice(at + 1).trim().toLowerCase()
}

export function detectProvider(email: string): ProviderPreset | null {
  const domain = emailDomain(email)
  if (!domain) return null
  return PROVIDERS.find((p) => p.domains.includes(domain)) ?? null
}

export function guessServers(email: string): { imap: ServerConfig; smtp: ServerConfig } {
  const domain = emailDomain(email) || 'exemplo.com'
  return {
    imap: { host: `imap.${domain}`, port: 993, security: 'ssl' },
    smtp: { host: `smtp.${domain}`, port: 465, security: 'ssl' },
  }
}
