export interface AccountUser {
  username: string
}

export type AuthMode = 'login' | 'register'

const unavailable = 'The account service is unavailable. Try again.'

export class AuthSessionChangedError extends Error {}

async function authRequest(path: string, options: RequestInit = {}): Promise<Response> {
  const deadline = AbortSignal.timeout(15000)
  const signal = options.signal ? AbortSignal.any([options.signal, deadline]) : deadline
  const response = await fetch(`/v1/auth/${path}`, { ...options, credentials: 'same-origin', signal }).catch(() => {
    throw new Error(unavailable)
  })
  if (!response.ok) {
    const body = await response.json().catch(() => null) as { error?: { code?: unknown; message?: unknown } } | null
    const message = typeof body?.error?.message === 'string' ? body.error.message : unavailable
    if (body?.error?.code === 'accountChanged') throw new AuthSessionChangedError(message)
    throw new Error(message)
  }
  return response
}

async function readUser<T extends AccountUser | null>(response: Response): Promise<T> {
  const { user } = await response.json().catch(() => { throw new Error(unavailable) }) as { user: T }
  return user
}

export async function getSession(signal: AbortSignal): Promise<AccountUser | null> {
  return readUser(await authRequest('session', { signal }))
}

export async function authenticate(mode: AuthMode, username: string, password: string): Promise<AccountUser> {
  const response = await authRequest(mode, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username, password }),
  })
  return readUser(response)
}

export async function signOut(username: string): Promise<void> {
  await authRequest('logout', { method: 'POST', headers: { 'X-Noodo-Account': username } })
}
