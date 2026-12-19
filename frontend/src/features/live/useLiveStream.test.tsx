import { act, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import {
  useLiveStream,
  useReplayClock,
  type LiveEvent,
  type LivePenalty,
  type LiveSession,
} from './useLiveStream'

class MockEventSource {
  static readonly CONNECTING = 0
  static readonly OPEN = 1
  static readonly CLOSED = 2
  static instances: MockEventSource[] = []

  readonly url: string
  readyState = MockEventSource.CONNECTING
  closed = false
  onerror: ((this: EventSource, event: Event) => unknown) | null = null
  onmessage: ((this: EventSource, event: MessageEvent) => unknown) | null = null
  onopen: ((this: EventSource, event: Event) => unknown) | null = null

  private readonly listeners = new Map<string, Set<EventListenerOrEventListenerObject>>()

  constructor(url: string) {
    this.url = url
    MockEventSource.instances.push(this)
  }

  addEventListener(type: string, listener: EventListenerOrEventListenerObject | null) {
    if (!listener) {
      return
    }

    const listeners = this.listeners.get(type) ?? new Set()
    listeners.add(listener)
    this.listeners.set(type, listeners)
  }

  removeEventListener(type: string, listener: EventListenerOrEventListenerObject | null) {
    if (!listener) {
      return
    }

    this.listeners.get(type)?.delete(listener)
  }

  close() {
    this.readyState = MockEventSource.CLOSED
    this.closed = true
  }

  emit(type: string, data?: unknown) {
    const event =
      data === undefined ? new Event(type) : new MessageEvent(type, { data: JSON.stringify(data) })

    this.listeners.get(type)?.forEach((listener) => {
      if (typeof listener === 'function') {
        listener(event)
      } else {
        listener.handleEvent(event)
      }
    })
  }
}

const session: LiveSession = {
  sessionKey: 9001,
  meetingKey: 1,
  year: 2024,
  sessionName: 'Race',
  sessionType: 'Race',
  countryName: 'Italy',
  location: 'Monza',
  circuitShortName: 'Monza',
  dateStart: '2024-09-01T13:00:00+00:00',
  dateEnd: '2024-09-01T15:00:00+00:00',
  isCancelled: false,
  source: 'fixture',
  updatedAt: '2024-09-01T13:05:00+00:00',
}

const liveEvent: LiveEvent = {
  cursor: 6,
  eventKey: 'e6',
  date: '2024-09-01T13:06:00+00:00',
  driver: 'leclerc',
  driverNumber: 16,
  lap: 3,
  category: 'RaceControl',
  flag: null,
  scope: 'Driver',
  sector: 5,
  message: 'TRACK LIMITS AT TURN 5',
}

const penalty: LivePenalty = {
  penalty: 'five_second_penalty',
  driver: 'leclerc',
  lap: 3,
  event: liveEvent,
}

const norris = {
  position: 1,
  driver: 'norris',
  driverNumber: 4,
  team: 'mclaren',
  laps: 3,
  lastLap: 3,
  lastLapTime: 90.5,
  bestLapTime: 90.1,
  compound: 'soft',
  tyreAge: 3,
}

const leclerc = {
  position: 2,
  driver: 'leclerc',
  driverNumber: 16,
  team: 'ferrari',
  laps: 3,
  lastLap: 3,
  lastLapTime: 91,
  bestLapTime: 90.5,
  compound: 'medium',
  tyreAge: 8,
}

const sainz = {
  position: 3,
  driver: 'sainz',
  driverNumber: 55,
  team: 'ferrari',
  laps: 3,
  lastLap: 3,
  lastLapTime: 91.4,
  bestLapTime: 90.8,
  compound: 'hard',
  tyreAge: 12,
}

describe('useLiveStream', () => {
  beforeEach(() => {
    MockEventSource.instances = []
    vi.stubGlobal('EventSource', MockEventSource)
  })

  afterEach(() => {
    vi.useRealTimers()
    vi.unstubAllGlobals()
    MockEventSource.instances = []
  })

  it('reconnects with exponential backoff after the stream errors', () => {
    vi.useFakeTimers()
    const { result } = renderHook(() => useLiveStream(2024, 16))

    expect(result.current.connection).toBe('connecting')

    const first = MockEventSource.instances[0]!
    act(() => first.emit('open'))
    expect(result.current.connection).toBe('live')

    act(() => first.emit('error'))
    expect(first.closed).toBe(true)
    expect(result.current.connection).toBe('reconnecting')

    act(() => vi.advanceTimersByTime(999))
    expect(MockEventSource.instances).toHaveLength(1)

    act(() => vi.advanceTimersByTime(1))
    expect(MockEventSource.instances).toHaveLength(2)

    const second = MockEventSource.instances[1]!
    act(() => second.emit('open'))
    expect(result.current.connection).toBe('live')
  })

  it('reports offline after repeated connection failures', () => {
    vi.useFakeTimers()
    const { result } = renderHook(() => useLiveStream(2024, 16))

    act(() => MockEventSource.instances[0]!.emit('error'))
    act(() => vi.advanceTimersByTime(1_000))
    act(() => MockEventSource.instances[1]!.emit('error'))
    act(() => vi.advanceTimersByTime(2_000))
    act(() => MockEventSource.instances[2]!.emit('error'))

    expect(result.current.connection).toBe('offline')
  })

  it('applies session, timing diffs, events, and penalties', () => {
    const { result } = renderHook(() => useLiveStream(2024, 16))
    const source = MockEventSource.instances[0]!

    act(() => source.emit('session', session))
    expect(result.current.session?.sessionKey).toBe(9001)

    act(() => source.emit('clock', { simElapsedMs: 12_345 }))
    expect(result.current.clock).toBe(12_345)

    act(() => source.emit('timing', { timing: [sainz, norris], initial: true }))
    expect(result.current.timing.map((row) => row.driverNumber)).toEqual([4, 55])

    act(() => source.emit('timing', { timing: [leclerc], removed: [4] }))
    expect(result.current.timing.map((row) => row.driverNumber)).toEqual([16, 55])

    act(() => source.emit('event', { event: liveEvent }))
    act(() => source.emit('event', { event: liveEvent }))
    expect(result.current.events).toHaveLength(1)
    expect(result.current.events[0]?.message).toBe('TRACK LIMITS AT TURN 5')

    act(() => source.emit('penalty', penalty))
    expect(result.current.penalties).toHaveLength(1)
    expect(result.current.penalties[0]?.penalty).toBe('five_second_penalty')
  })

  it('surfaces an application stream error and closes the source', () => {
    vi.useFakeTimers()
    const { result } = renderHook(() => useLiveStream(2024, 16))
    const source = MockEventSource.instances[0]!

    act(() => source.emit('error', { error: 'No live session is available.' }))

    expect(result.current.error).toBe('No live session is available.')
    expect(source.closed).toBe(true)
  })

  it('closes the EventSource when the hook unmounts', () => {
    const { unmount } = renderHook(() => useLiveStream(2024, 16))
    const source = MockEventSource.instances[0]!

    unmount()

    expect(source.closed).toBe(true)
  })
})

describe('useReplayClock', () => {
  afterEach(() => {
    vi.useRealTimers()
  })

  it('interpolates with replay speed, freezes on pause, and resyncs on speed changes', () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-12-19T12:00:00Z'))

    const { result, rerender } = renderHook(
      ({ clock, speed, paused }: { clock: number | null; speed: number; paused: boolean }) =>
        useReplayClock(clock, speed, paused),
      { initialProps: { clock: 500, speed: 10, paused: false } },
    )

    expect(result.current()).toBe(500)

    act(() => vi.advanceTimersByTime(1_000))
    expect(result.current()).toBe(10_500)

    rerender({ clock: 500, speed: 20, paused: false })
    expect(result.current()).toBe(10_500)

    act(() => vi.advanceTimersByTime(500))
    expect(result.current()).toBe(20_500)

    rerender({ clock: 500, speed: 20, paused: true })
    expect(result.current()).toBe(20_500)

    act(() => vi.advanceTimersByTime(2_000))
    expect(result.current()).toBe(20_500)

    rerender({ clock: 500, speed: 20, paused: false })
    expect(result.current()).toBe(20_500)

    act(() => vi.advanceTimersByTime(500))
    expect(result.current()).toBe(30_500)

    rerender({ clock: 40_000, speed: 20, paused: false })
    expect(result.current()).toBe(40_000)
  })

  it('returns null until the server clock arrives', () => {
    const { result, rerender } = renderHook(
      ({ clock }: { clock: number | null }) => useReplayClock(clock, 10, false),
      { initialProps: { clock: null as number | null } },
    )

    expect(result.current()).toBeNull()

    rerender({ clock: 1_000 })
    expect(result.current()).toBe(1_000)
  })
})
