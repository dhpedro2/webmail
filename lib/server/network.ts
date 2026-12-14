import 'server-only'
import dns from 'node:dns/promises'
import net from 'node:net'
import { ALLOWED_PORTS, type ServerConfig } from '@/lib/providers'
import { MailError } from './errors'

const HOSTNAME_RE = /^(?=.{1,253}$)([a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/i

function isPrivateIPv4(ip: string) {
  const [a, b] = ip.split('.').map(Number)
  return (
    a === 0 ||
    a === 10 ||
    a === 127 ||
    (a === 100 && b >= 64 && b <= 127) ||
    (a === 169 && b === 254) ||
    (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && b === 168) ||
    (a === 198 && (b === 18 || b === 19)) ||
    a >= 224
  )
}

function isPrivateIP(ip: string) {
  if (net.isIPv4(ip)) return isPrivateIPv4(ip)
  const lower = ip.toLowerCase()
  if (lower.startsWith('::ffff:')) return isPrivateIPv4(lower.slice(7))
  return (
    lower === '::' ||
    lower === '::1' ||
    lower.startsWith('fc') ||
    lower.startsWith('fd') ||
    lower.startsWith('fe80') ||
    lower.startsWith('ff')
  )
}

/**
 * Users may enter arbitrary servers, so we refuse internal addresses and unusual
 * ports to avoid turning the backend into a proxy for the private network.
 */
export async function assertPublicServer(config: ServerConfig, label: string) {
  const host = config.host.trim().toLowerCase()
  if (!HOSTNAME_RE.test(host)) {
    throw new MailError('validation', `Servidor ${label} inválido. Use um nome como imap.seudominio.com.`)
  }
  if (!ALLOWED_PORTS.includes(config.port)) {
    throw new MailError('validation', `Porta ${label} não permitida. Use ${ALLOWED_PORTS.join(', ')}.`)
  }
  let addresses: { address: string }[]
  try {
    addresses = await dns.lookup(host, { all: true })
  } catch {
    throw new MailError('network', `Não foi possível encontrar o servidor ${label} "${host}".`)
  }
  if (addresses.length === 0 || addresses.some((a) => isPrivateIP(a.address))) {
    throw new MailError('validation', `O servidor ${label} aponta para um endereço não permitido.`)
  }
}
