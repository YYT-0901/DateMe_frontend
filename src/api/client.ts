import type { Snapshot } from './types'

export class ApiError extends Error {
  constructor(
    readonly code: string,
    readonly status: number,
  ) {
    super(code)
  }
}

export async function request<T>(path: `/api/${string}`, body?: object, csrf?: string, timeout = 20_000): Promise<T> {
  const headers = new Headers({ Accept: 'application/json' })
  if (body !== undefined) {
    headers.set('Content-Type', 'application/json')
    if (csrf) headers.set('X-CSRF-Token', csrf)
  }
  let response: Response
  try {
    response = await fetch(path, {
      method: body === undefined ? 'GET' : 'POST',
      headers,
      cache: 'no-store',
      credentials: 'same-origin',
      signal: AbortSignal.timeout(timeout),
      body: body === undefined ? undefined : JSON.stringify(body),
    })
  } catch {
    throw new ApiError('network_error', 0)
  }
  const result = await response.json().catch(() => {
    throw new ApiError('invalid_response', response.status)
  })
  if (!response.ok) throw new ApiError(result?.error?.code || 'request_failed', response.status)
  return result as T
}

export const readState = (week?: string) =>
  request<Snapshot>(week ? `/api/state?week=${encodeURIComponent(week)}` : '/api/state')
