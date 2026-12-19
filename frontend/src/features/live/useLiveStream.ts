import { useCallback, useEffect, useRef, useState } from 'react'
import { z } from 'zod'

import { apiUrl } from '@/shared/api/client'

export const sessionSchema = z.object({
  sessionKey: z.number().int(),
  meetingKey: z.number().int().nullable(),
  year: z.number().int().nullable(),
  sessionName: z.string().nullable(),
  sessionType: z.string().nullable(),
  countryName: z.string().nullable(),
  location: z.string().nullable(),
  circuitShortName: z.string().nullable(),
  dateStart: z.string().nullable(),
  dateEnd: z.string().nullable(),
  isCancelled: z.boolean().nullable(),
  source: z.string().nullable(),
  updatedAt: z.string().nullable(),
})

export const timingRowSchema = z.object({
  position: z.number().int().nullable(),
  driver: z.string().nullable(),
  driverNumber: z.number().int(),
  team: z.string().nullable(),
  laps: z.number().int().nullable(),
  lastLap: z.number().int().nullable(),
  lastLapTime: z.number().nullable(),
  bestLapTime: z.number().nullable(),
  compound: z.string().nullable(),
  tyreAge: z.number().int().nullable(),
  gap: z.number().nullable().optional(),
  interval: z.number().nullable().optional(),
  lapStartedAt: z.string().nullable().optional(),
  lapDuration: z.number().nullable().optional(),
})

export const liveClockSchema = z.object({
  simElapsedMs: z.number().int().nonnegative(),
})

const liveEventSchema = z.object({
  cursor: z.number().int(),
  eventKey: z.string().nullable(),
  date: z.string().nullable(),
  driver: z.string().nullable(),
  driverNumber: z.number().int().nullable(),
  lap: z.number().int().nullable(),
  category: z.string().nullable(),
  flag: z.string().nullable(),
  scope: z.string().nullable(),
  sector: z.number().int().nullable(),
  message: z.string().nullable(),
})

const eventStreamSchema = z.object({
  event: liveEventSchema,
})

const timingUpdateSchema = z.object({
  timing: z.array(timingRowSchema),
  removed: z.array(z.number().int()).optional(),
  initial: z.boolean().optional(),
})

const penaltySchema = z.object({
  penalty: z.string(),
  driver: z.string(),
  lap: z.number().int(),
  event: liveEventSchema,
})

const streamErrorSchema = z.object({
  error: z.string(),
})

export type LiveSession = z.infer<typeof sessionSchema>
export type LiveTimingRow = z.infer<typeof timingRowSchema>
export type LiveClock = z.infer<typeof liveClockSchema>
export type LiveEvent = z.infer<typeof liveEventSchema>
export type LiveTimingUpdate = z.infer<typeof timingUpdateSchema>
export type LivePenalty = z.infer<typeof penaltySchema>

export type LiveConnectionState = 'connecting' | 'live' | 'reconnecting' | 'offline'

export type LiveStreamState = {
  connection: LiveConnectionState
  session: LiveSession | null
  clock: number | null
  timing: LiveTimingRow[]
  events: LiveEvent[]
  penalties: LivePenalty[]
  error: string | null
}

const INITIAL_STATE: LiveStreamState = {
  connection: 'connecting',
  session: null,
  clock: null,
  timing: [],
  events: [],
  penalties: [],
  error: null,
}

const RECONNECT_BASE_MS = 1_000
const RECONNECT_MAX_MS = 30_000
const OFFLINE_AFTER_ATTEMPTS = 3
const MAX_EVENTS = 50
const MAX_PENALTIES = 20

export function sortTimingRows(rows: LiveTimingRow[]): LiveTimingRow[] {
  return [...rows].sort((left, right) => {
    const leftPosition = left.position ?? Number.POSITIVE_INFINITY
    const rightPosition = right.position ?? Number.POSITIVE_INFINITY

    if (leftPosition !== rightPosition) {
      return leftPosition - rightPosition
    }

    return left.driverNumber - right.driverNumber
  })
}

export function applyTimingUpdate(
  current: LiveTimingRow[],
  update: LiveTimingUpdate,
): LiveTimingRow[] {
  if (update.initial) {
    return sortTimingRows(update.timing)
  }

  const removed = new Set(update.removed ?? [])
  const next = new Map<number, LiveTimingRow>()

  for (const row of current) {
    if (!removed.has(row.driverNumber)) {
      next.set(row.driverNumber, row)
    }
  }

  for (const row of update.timing) {
    next.set(row.driverNumber, row)
  }

  return sortTimingRows([...next.values()])
}

function isMessageEvent(event: Event): event is MessageEvent<string> {
  return event instanceof MessageEvent && typeof event.data === 'string'
}

function parseMessage<T>(schema: z.ZodType<T>, event: Event): T | null {
  if (!isMessageEvent(event)) {
    return null
  }

  try {
    const parsed = schema.safeParse(JSON.parse(event.data))
    return parsed.success ? parsed.data : null
  } catch {
    return null
  }
}

function prependUnique<T>(items: T[], item: T, key: (value: T) => string | number, limit: number) {
  const itemKey = key(item)
  return [item, ...items.filter((existing) => key(existing) !== itemKey)].slice(0, limit)
}

export function useLiveStream(season: number, round: number) {
  const url = apiUrl('/api/v1/live/stream', { season, round })
  const [state, setState] = useState<LiveStreamState>(INITIAL_STATE)
  const reconnectRef = useRef<() => void>(() => {})

  useEffect(() => {
    let disposed = false
    let source: EventSource | null = null
    let timer: ReturnType<typeof setTimeout> | null = null
    let attempts = 0

    function update(patch: Partial<LiveStreamState>) {
      if (!disposed) {
        setState((current) => ({ ...current, ...patch }))
      }
    }

    function clearTimer() {
      if (timer !== null) {
        clearTimeout(timer)
        timer = null
      }
    }

    function closeSource() {
      if (source) {
        source.close()
        source = null
      }
    }

    function scheduleReconnect(message = 'The live stream disconnected. Retrying automatically.') {
      if (disposed) {
        return
      }

      attempts += 1
      const delay = Math.min(RECONNECT_BASE_MS * 2 ** (attempts - 1), RECONNECT_MAX_MS)
      const isOffline = attempts >= OFFLINE_AFTER_ATTEMPTS

      update({
        connection: isOffline ? 'offline' : 'reconnecting',
        error: message,
      })

      clearTimer()
      timer = setTimeout(() => {
        if (disposed) {
          return
        }

        update({ connection: 'reconnecting' })
        connect()
      }, delay)
    }

    function handleStreamError(message: string) {
      closeSource()
      scheduleReconnect(message)
    }

    function connect() {
      if (disposed) {
        return
      }

      clearTimer()
      closeSource()

      if (typeof EventSource === 'undefined') {
        update({
          connection: 'offline',
          error: 'Live updates are not supported in this browser.',
        })
        return
      }

      const nextSource = new EventSource(url)
      source = nextSource

      nextSource.addEventListener('open', () => {
        update({ connection: 'live', error: null })
      })

      nextSource.addEventListener('session', (event) => {
        const session = parseMessage(sessionSchema, event)
        if (session) {
          attempts = 0
          update({ session, connection: 'live', error: null })
        }
      })

      nextSource.addEventListener('clock', (event) => {
        const payload = parseMessage(liveClockSchema, event)
        if (payload) {
          attempts = 0
          update({
            clock: payload.simElapsedMs,
            connection: 'live',
            error: null,
          })
        }
      })

      nextSource.addEventListener('timing', (event) => {
        const updatePayload = parseMessage(timingUpdateSchema, event)
        if (updatePayload) {
          attempts = 0
          setState((current) =>
            disposed
              ? current
              : {
                  ...current,
                  timing: applyTimingUpdate(current.timing, updatePayload),
                  connection: 'live',
                  error: null,
                },
          )
        }
      })

      nextSource.addEventListener('event', (event) => {
        const payload = parseMessage(eventStreamSchema, event)
        if (payload) {
          attempts = 0
          setState((current) =>
            disposed
              ? current
              : {
                  ...current,
                  events: prependUnique(
                    current.events,
                    payload.event,
                    (item) => item.cursor,
                    MAX_EVENTS,
                  ),
                  connection: 'live',
                  error: null,
                },
          )
        }
      })

      nextSource.addEventListener('penalty', (event) => {
        const penalty = parseMessage(penaltySchema, event)
        if (penalty) {
          attempts = 0
          setState((current) =>
            disposed
              ? current
              : {
                  ...current,
                  penalties: prependUnique(
                    current.penalties,
                    penalty,
                    (item) => `${item.event.cursor}:${item.penalty}`,
                    MAX_PENALTIES,
                  ),
                  connection: 'live',
                  error: null,
                },
          )
        }
      })

      nextSource.addEventListener('error', (event) => {
        if (source !== nextSource) {
          return
        }

        const streamError = parseMessage(streamErrorSchema, event)
        if (streamError) {
          handleStreamError(streamError.error)
          return
        }

        closeSource()
        scheduleReconnect()
      })
    }

    reconnectRef.current = () => {
      attempts = 0
      update({ connection: 'reconnecting', error: null })
      connect()
    }

    update({ connection: 'connecting', error: null })
    connect()

    return () => {
      disposed = true
      clearTimer()
      closeSource()
      reconnectRef.current = () => {}
    }
  }, [url])

  const reconnect = useCallback(() => {
    reconnectRef.current()
  }, [])

  return { ...state, reconnect }
}

export function useReplayClock(
  clock: number | null,
  speed: number,
  paused: boolean,
): () => number | null {
  const anchorRef = useRef<{ simElapsedMs: number; at: number } | null>(null)
  const rateRef = useRef({ speed, paused })

  const getSimNow = useCallback(() => {
    const anchor = anchorRef.current

    if (!anchor) {
      return null
    }

    if (rateRef.current.paused) {
      return anchor.simElapsedMs
    }

    const elapsed = Math.max(0, Date.now() - anchor.at)
    return anchor.simElapsedMs + elapsed * rateRef.current.speed
  }, [])

  useEffect(() => {
    const previous = rateRef.current

    if (previous.speed === speed && previous.paused === paused) {
      return
    }

    const current = getSimNow()
    anchorRef.current = current === null ? null : { simElapsedMs: current, at: Date.now() }
    rateRef.current = { speed, paused }
  }, [speed, paused, getSimNow])

  useEffect(() => {
    if (clock === null) {
      anchorRef.current = null
      return
    }

    anchorRef.current = { simElapsedMs: clock, at: Date.now() }
  }, [clock])

  return getSimNow
}
