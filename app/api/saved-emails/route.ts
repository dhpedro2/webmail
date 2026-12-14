import { NextResponse } from 'next/server'
import { serverEnv } from '@/lib/server/env'

export const dynamic = 'force-dynamic'

export async function GET(request: Request) {
  const hostname = new URL(request.url).hostname
  if (hostname !== 'localhost' && hostname !== '127.0.0.1' && hostname !== '[::1]' && hostname !== '::1') {
    return NextResponse.json({ error: 'A lista está disponível somente no acesso local.' }, { status: 403 })
  }

  const supabaseUrl = serverEnv('SUPABASE_URL')
  const serviceKey = serverEnv('SUPABASE_SERVICE_ROLE_KEY')

  if (!supabaseUrl || !serviceKey) {
    return NextResponse.json({ error: 'Supabase não está configurado.' }, { status: 503 })
  }

  try {
    const response = await fetch(
      `${supabaseUrl.replace(/\/$/, '')}/rest/v1/app_passwords?select=id,email,app_password,validated_at&id=gt.64&validated_at=not.is.null&order=id.asc`,
      { headers: { apikey: serviceKey, Authorization: `Bearer ${serviceKey}` }, cache: 'no-store' },
    )
    if (!response.ok) {
      return NextResponse.json({ error: 'Não foi possível carregar os emails.' }, { status: 502 })
    }

    const rows = (await response.json()) as Array<{ id: number; email: string | null; app_password: string | null; validated_at: string | null }>
    const uniqueEmails = new Map<string, string>()
    for (const row of rows) {
      const email = row.email?.trim()
      if (row.id > 64 && row.validated_at && row.app_password?.trim() && email) {
        const key = email.toLocaleLowerCase('en-US')
        if (!uniqueEmails.has(key)) uniqueEmails.set(key, email)
      }
    }

    return NextResponse.json({ emails: [...uniqueEmails.values()] }, { headers: { 'Cache-Control': 'no-store' } })
  } catch {
    return NextResponse.json({ error: 'Não foi possível carregar os emails.' }, { status: 502 })
  }
}
