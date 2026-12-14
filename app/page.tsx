import { ConnectScreen } from '@/components/connect/connect-screen'
import { MailApp } from '@/components/mail/mail-app'
import { getSession, isSessionConfigured } from '@/lib/server/session'

export const dynamic = 'force-dynamic'

export default async function Page() {
  const session = await getSession()
  if (!session) return <ConnectScreen configured={isSessionConfigured()} />
  return <MailApp email={session.email} providerName={session.providerName} />
}
