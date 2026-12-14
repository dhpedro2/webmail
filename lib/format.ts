import type { Address, FolderKey } from './mail-types'

export const FOLDER_LABELS: Record<FolderKey, string> = {
  inbox: 'Caixa de entrada',
  sent: 'Enviados',
  drafts: 'Rascunhos',
  archive: 'Arquivados',
  spam: 'Spam',
  trash: 'Lixeira',
}

const timeFmt = new Intl.DateTimeFormat('pt-BR', { hour: '2-digit', minute: '2-digit' })
const dayFmt = new Intl.DateTimeFormat('pt-BR', { day: '2-digit', month: 'short' })
const yearFmt = new Intl.DateTimeFormat('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric' })
const fullFmt = new Intl.DateTimeFormat('pt-BR', { dateStyle: 'full', timeStyle: 'short' })

export function formatListDate(iso: string) {
  const date = new Date(iso)
  const now = new Date()
  if (date.toDateString() === now.toDateString()) return timeFmt.format(date)
  if (date.getFullYear() === now.getFullYear()) return dayFmt.format(date).replace('.', '')
  return yearFmt.format(date)
}

export function formatFullDate(iso: string) {
  return fullFmt.format(new Date(iso))
}

export function displayName(address: Address) {
  return address.name || address.address || 'Desconhecido'
}

export function formatAddress(address: Address) {
  return address.name ? `${address.name} <${address.address}>` : address.address
}

export function initials(address: Address) {
  const source = address.name || address.address.split('@')[0] || '?'
  const parts = source.replace(/[^\p{L}\p{N}\s]/gu, ' ').trim().split(/\s+/)
  const letters = parts.length > 1 ? parts[0][0] + parts[parts.length - 1][0] : (parts[0] ?? '?').slice(0, 2)
  return letters.toUpperCase() || '?'
}

export function formatBytes(bytes: number) {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`
}
