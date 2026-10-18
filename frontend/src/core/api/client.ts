import { localizeServerError } from '@/core/i18n/serverErrors'
import { t } from '@/core/i18n/strings'
import { storage } from '@/core/lib/storage'

const TOKEN_KEY = 'bc.token'

export class ApiError extends Error {
  readonly status: number
  /** the server's original (English) message, for telling errors apart; the message itself may be translated */
  readonly serverMessage?: string
  constructor(status: number, message: string, serverMessage?: string) {
    super(message)
    this.status = status
    this.serverMessage = serverMessage
  }
}

export const tokenStore = {
  get: () => storage.get(TOKEN_KEY),
  set: (token: string | null) => storage.set(TOKEN_KEY, token),
}

let onUnauthorized: (() => void) | null = null

/** Called when an authenticated request comes back 401 (expired/invalid JWT). */
export function setUnauthorizedHandler(fn: (() => void) | null) {
  onUnauthorized = fn
}

type Options = {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE'
  body?: unknown
  signal?: AbortSignal
  /** don't end the session on a 401 — the caller handles it (e.g. the lock screen) */
  ignoreUnauthorized?: boolean
}

/**
 * JSON request against the Go API. Throws ApiError with the server's message
 * (in the UI language when known). A Blob/File body is sent as-is, with its own
 * type (image uploads).
 */
export async function api<T>(path: string, { method = 'GET', body, signal, ignoreUnauthorized }: Options = {}): Promise<T> {
  const headers: Record<string, string> = { Accept: 'application/json' }
  const raw = body instanceof Blob
  if (body !== undefined) headers['Content-Type'] = raw ? body.type || 'application/octet-stream' : 'application/json'
  const token = tokenStore.get()
  if (token) headers.Authorization = `Bearer ${token}`

  let res: Response
  try {
    res = await fetch(path, {
      method,
      headers,
      body: body === undefined ? undefined : raw ? body : JSON.stringify(body),
      signal,
    })
  } catch (err) {
    if ((err as Error).name === 'AbortError') throw err
    throw new ApiError(0, t('net.unreachable'))
  }

  // a 401 from the sign-in steps means wrong credentials/code, not an ended session
  if (res.status === 401 && token && !path.startsWith('/api/auth/login')) {
    if (!ignoreUnauthorized) onUnauthorized?.()
    throw new ApiError(401, t('session.expired'))
  }
  if (res.status === 204) return undefined as T

  const data = await res.json().catch(() => ({}))
  if (!res.ok) {
    const msg = data.error ? String(data.error) : undefined
    throw new ApiError(res.status, msg ? localizeServerError(msg) : t('net.failed', { status: res.status }), msg)
  }
  return data as T
}

/** Builds a query string, dropping empty values. */
export function qs(params: Record<string, string | number | undefined | null>) {
  const p = new URLSearchParams()
  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined && v !== null && v !== '') p.set(k, String(v))
  }
  const s = p.toString()
  return s ? `?${s}` : ''
}
