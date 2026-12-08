import { render, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { createTestWrapper } from '@/test/utils'
import { LivePage } from './LivePage'

class MockEventSource {
  static readonly CONNECTING = 0
  static readonly OPEN = 1
  static readonly CLOSED = 2
  static instances: MockEventSource[] = []

  readonly url: string
  readyState = MockEventSource.CONNECTING
  onerror: ((this: EventSource, event: Event) => unknown) | null = null
  onmessage: ((this: EventSource, event: MessageEvent) => unknown) | null = null
  onopen: ((this: EventSource, event: Event) => unknown) | null = null

  constructor(url: string) {
    this.url = url
    MockEventSource.instances.push(this)
  }

  addEventListener() {}

  removeEventListener() {}

  close() {
    this.readyState = MockEventSource.CLOSED
  }
}

describe('LivePage', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
    MockEventSource.instances = []
  })

  it('renders the empty state without a selected race', () => {
    render(<LivePage />, { wrapper: createTestWrapper(['/live']) })

    expect(screen.getByRole('heading', { name: 'Pick a race in the calendar' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Browse calendar' })).toHaveAttribute(
      'href',
      '/calendar',
    )
  })

  it('opens the live stream with the selected season and round', async () => {
    vi.stubGlobal('EventSource', MockEventSource)

    render(<LivePage />, { wrapper: createTestWrapper(['/live?season=2024&round=16']) })

    await waitFor(() => expect(MockEventSource.instances).toHaveLength(1))
    expect(MockEventSource.instances[0]?.url).toContain('season=2024')
    expect(MockEventSource.instances[0]?.url).toContain('round=16')
  })
})
