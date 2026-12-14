export class ApiError extends Error {
  constructor(
    message: string,
    public status: number,
    public code?: string,
  ) {
    super(message)
  }
}

async function parse<T>(response: Response): Promise<T> {
  const data = await response.json().catch(() => ({}))
  if (!response.ok) {
    if (response.status === 401 && data?.code === 'no_session' && typeof window !== 'undefined') {
      window.location.reload()
    }
    throw new ApiError(data?.error ?? 'Algo deu errado. Tente novamente.', response.status, data?.code)
  }
  return data as T
}

export async function fetcher<T>(url: string): Promise<T> {
  return parse<T>(await fetch(url, { cache: 'no-store' }))
}

export async function apiRequest<T = { ok: true }>(url: string, method: string, body?: unknown): Promise<T> {
  return parse<T>(
    await fetch(url, {
      method,
      headers: body === undefined ? undefined : { 'Content-Type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
    }),
  )
}
