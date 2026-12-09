import { render, screen, within } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'

import { createTestWrapper } from '@/test/utils'
import { TimingBoard } from './TimingBoard'
import type { LiveSession, LiveTimingRow } from './useLiveStream'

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

const rows: LiveTimingRow[] = [
  {
    position: 3,
    driver: 'sainz',
    driverNumber: 55,
    team: 'ferrari',
    laps: 4,
    lastLap: 4,
    lastLapTime: 91.4,
    bestLapTime: 90.8,
    compound: 'hard',
    tyreAge: 12,
  },
  {
    position: 1,
    driver: 'norris',
    driverNumber: 4,
    team: 'mclaren',
    laps: 5,
    lastLap: 5,
    lastLapTime: 90.5,
    bestLapTime: 90.1,
    compound: 'soft',
    tyreAge: 5,
  },
  {
    position: 2,
    driver: 'leclerc',
    driverNumber: 16,
    team: 'ferrari',
    laps: 5,
    lastLap: 5,
    lastLapTime: 91,
    bestLapTime: 90.5,
    compound: 'medium',
    tyreAge: 8,
    gap: 2.1,
  },
]

describe('TimingBoard', () => {
  it('renders rows sorted by position with gap, lap, compound, and stint age', () => {
    render(
      <TimingBoard
        session={session}
        rows={rows}
        connection="live"
        error={null}
        onReconnect={vi.fn()}
      />,
      { wrapper: createTestWrapper(['/?season=2024']) },
    )

    const table = screen.getByRole('table', { name: 'Timing board' })
    const tableRows = within(table).getAllByRole('row')

    expect(tableRows).toHaveLength(4)
    expect(within(tableRows[1]!).getByText('Norris')).toBeInTheDocument()
    expect(within(tableRows[2]!).getByText('Leclerc')).toBeInTheDocument()
    expect(within(tableRows[3]!).getByText('Sainz')).toBeInTheDocument()

    expect(within(tableRows[1]!).getByText('Leader')).toBeInTheDocument()
    expect(within(tableRows[2]!).getByText('+2.100s')).toBeInTheDocument()
    expect(within(tableRows[3]!).getByText('—')).toBeInTheDocument()

    expect(within(tableRows[1]!).getByText('1:30.500')).toBeInTheDocument()
    expect(within(tableRows[1]!).getByText('Soft')).toBeInTheDocument()
    expect(within(tableRows[1]!).getByText('5 laps')).toBeInTheDocument()
    expect(within(tableRows[2]!).getByText('Medium')).toBeInTheDocument()
    expect(within(tableRows[2]!).getByText('8 laps')).toBeInTheDocument()
  })

  it('shows an offline empty state when there is no session', () => {
    render(
      <TimingBoard
        session={null}
        rows={[]}
        connection="offline"
        error="No live session is available."
        onReconnect={vi.fn()}
      />,
    )

    expect(screen.getByText('Live timing is offline')).toBeInTheDocument()
    expect(screen.getByText('No live session is available.')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Try again' })).toBeInTheDocument()
  })

  it('shows a waiting state when the session has no timing rows yet', () => {
    render(
      <TimingBoard
        session={session}
        rows={[]}
        connection="live"
        error={null}
        onReconnect={vi.fn()}
      />,
    )

    expect(screen.getByText('Waiting for timing data')).toBeInTheDocument()
  })

  it('overlays the board while the replay is paused', () => {
    render(
      <TimingBoard
        session={session}
        rows={rows}
        connection="live"
        error={null}
        onReconnect={vi.fn()}
        paused
      />,
      { wrapper: createTestWrapper(['/?season=2024']) },
    )

    expect(screen.getByTestId('timing-board-paused-overlay')).toBeInTheDocument()
  })
})
