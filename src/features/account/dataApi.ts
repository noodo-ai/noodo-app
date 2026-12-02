import { storeAccountData, type AccountData, type ReadableAccountData } from './data'

const path = '/v1/account/data'
const maxBytes = 32 * 1024 * 1024

export class AccountDataError extends Error {
  constructor(readonly status: number, message: string) {
    super(message)
  }
}

async function request(username: string, options: RequestInit): Promise<Response> {
  const response = await fetch(path, {
    ...options,
    headers: { ...options.headers, 'X-Noodo-Account': username },
    credentials: 'same-origin',
  })
  if (!response.ok) {
    const body = await response.json().catch(() => null) as { error?: { message?: unknown } } | null
    throw new AccountDataError(response.status, typeof body?.error?.message === 'string'
      ? body.error.message : 'Account data could not be synced.')
  }
  return response
}

export async function loadAccountData(username: string, signal: AbortSignal): Promise<{ revision: number; data: ReadableAccountData | null }> {
  return (await request(username, { signal, cache: 'no-store' })).json()
}

export async function saveAccountData(username: string, revision: number, data: AccountData, background: boolean): Promise<number> {
  const body = JSON.stringify({ revision, data: storeAccountData(data) })
  const bytes = new Blob([body]).size
  if (bytes > maxBytes) throw new AccountDataError(413, 'Account data exceeds the 32 MB storage limit.')
  const response = await request(username, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body,
    keepalive: background && bytes <= 60 * 1024,
    signal: AbortSignal.timeout(15000),
  })
  const result: { revision: number } = await response.json()
  if (result.revision !== revision + 1) throw new Error('Invalid account save response.')
  return result.revision
}
