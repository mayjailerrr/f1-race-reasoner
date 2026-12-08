import type { Scenario } from '@/shared/scenario'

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

export type ApiScenario = Scenario | 'live'

export interface ApiRequestInit extends RequestInit {
  scenario?: ApiScenario
  season?: number
  round?: number
}

export interface ApiQuery {
  scenario?: ApiScenario
  season?: number
  round?: number
}

export function apiUrl(path: string, query: ApiQuery = {}): string {
  return requestUrl(
    withQuery(path, [
      ['scenario', query.scenario],
      ['season', query.season],
      ['round', query.round],
    ]),
  )
}

function withQuery(path: string, entries: Array<[string, string | number | undefined]>): string {
  const [base, existingSearch = ''] = path.split('?')
  const search = new URLSearchParams(existingSearch)

  for (const [key, value] of entries) {
    if (value !== undefined) {
      search.set(key, String(value))
    }
  }

  const query = search.toString()
  return query ? `${base}?${query}` : base!
}

export async function fetchJson<T>(path: string, init: ApiRequestInit = {}): Promise<T> {
  const { scenario, season, round, ...requestInit } = init
  const headers = new Headers(requestInit.headers)
  headers.set('Accept', 'application/json')
  if (requestInit.body !== undefined && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json')
  }

  const requestPath = withQuery(path, [
    ['scenario', scenario],
    ['season', season],
    ['round', round],
  ])

  let response: Response
  try {
    response = await fetch(requestUrl(requestPath), {
      ...requestInit,
      headers,
    })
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
