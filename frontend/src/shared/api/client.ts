const API_BASE_URL = (import.meta.env.VITE_API_URL ?? '').replace(/\/+$/, '')

export interface ApiErrorOptions {
  code: string
  message: string
  status: number
}

export class ApiError extends Error {
  readonly code: string
  readonly status: number

  constructor({ code, message, status }: ApiErrorOptions) {
    super(message)
    this.name = 'ApiError'
    this.code = code
    this.status = status
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}

function errorFromPayload(payload: unknown, status: number): ApiError {
  const envelope = isRecord(payload) && isRecord(payload.error) ? payload.error : null
  const code = typeof envelope?.code === 'string' ? envelope.code : `HTTP_${status}`
  const message =
    typeof envelope?.message === 'string'
      ? envelope.message
      : `The API request failed with status ${status}.`

  return new ApiError({ code, message, status })
}

function requestUrl(path: string): string {
  return `${API_BASE_URL}${path.startsWith('/') ? path : `/${path}`}`
}

export async function fetchJson<T>(path: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers)
  headers.set('Accept', 'application/json')
  if (init.body !== undefined && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json')
  }

  let response: Response
  try {
    response = await fetch(requestUrl(path), { ...init, headers })
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError') {
      throw error
    }
    throw new ApiError({
      code: 'NETWORK_ERROR',
      message: 'Unable to reach the API. Check that the backend is running.',
      status: 0,
    })
  }

  if (!response.ok) {
    let payload: unknown = null
    try {
      payload = await response.json()
    } catch {
      payload = null
    }
    throw errorFromPayload(payload, response.status)
  }

  if (response.status === 204) {
    return undefined as T
  }

  return (await response.json()) as T
}
