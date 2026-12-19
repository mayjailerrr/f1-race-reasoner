import { render, screen } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { describe, expect, it } from 'vitest'

import { server } from '@/test/msw-server'
import { createTestWrapper } from '@/test/utils'
import { RaceControlPanel } from './RaceControlPanel'
import type { LiveEvent, LivePenalty } from './useLiveStream'

const penalty: LivePenalty = {
  penalty: 'five_second_penalty',
  driver: 'leclerc',
  lap: 3,
  event: {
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
  },
}

const raceControlEvent: LiveEvent = {
  cursor: 7,
  eventKey: 'e7',
  date: '2024-09-01T13:20:00+00:00',
  driver: null,
  driverNumber: null,
  lap: 15,
  category: 'SessionStatus',
  flag: null,
  scope: 'Track',
  sector: null,
  message: 'SESSION FINISHED',
}

const proofTree = {
  originalGoal: 'penalty(A,B,C)',
  boundGoal: 'penalty(leclerc,3,five_second_penalty)',
  bindings: { A: 'leclerc', B: 3, C: 'five_second_penalty' },
  kind: 'rule',
  children: [
    {
      originalGoal: 'illegal_action(A,B,C)',
      boundGoal: 'illegal_action(leclerc,3,track_limits)',
      bindings: { A: 'leclerc', B: 3, C: 'track_limits' },
      kind: 'fact',
      children: [],
    },
  ],
}

describe('RaceControlPanel', () => {
  it('shows the latest penalty and its proof tree', async () => {
    server.use(http.post('*/api/v1/explain/v2/penalty', () => HttpResponse.json(proofTree)))

    render(<RaceControlPanel penalties={[penalty]} season={2024} round={16} />, {
      wrapper: createTestWrapper(),
    })

    expect(screen.getByText('Five-second penalty')).toBeInTheDocument()
    expect(screen.getByText('TRACK LIMITS AT TURN 5')).toBeInTheDocument()
    expect(await screen.findByRole('tree', { name: 'Penalty proof tree' })).toBeInTheDocument()
    expect(await screen.findByTestId('penalty-proof-badge')).toHaveTextContent('Proof tree')
  })

  it('does not repeat the penalty event as the latest race control message', async () => {
    server.use(http.post('*/api/v1/explain/v2/penalty', () => HttpResponse.json(proofTree)))

    render(
      <RaceControlPanel penalties={[penalty]} events={[penalty.event]} season={2024} round={16} />,
      {
        wrapper: createTestWrapper(),
      },
    )

    expect(screen.getAllByText('TRACK LIMITS AT TURN 5')).toHaveLength(1)
    expect(screen.queryByText('Latest race control')).not.toBeInTheDocument()
    expect(await screen.findByRole('tree', { name: 'Penalty proof tree' })).toBeInTheDocument()
  })

  it('shows the latest race control event', () => {
    render(
      <RaceControlPanel penalties={[]} events={[raceControlEvent]} season={2024} round={16} />,
      {
        wrapper: createTestWrapper(),
      },
    )

    expect(screen.getByText('Latest race control')).toBeInTheDocument()
    expect(screen.getByText('SESSION FINISHED')).toBeInTheDocument()
    expect(screen.getByText('Lap 15')).toBeInTheDocument()
    expect(screen.getByText('No penalties on the board')).toBeInTheDocument()
  })

  it('groups race control events and renders unmapped events without a penalty', () => {
    const events: LiveEvent[] = [
      {
        ...raceControlEvent,
        cursor: 10,
        eventKey: 'e10',
        driver: null,
        driverNumber: null,
        lap: 20,
        category: 'RaceControl',
        message: 'COLLISION AT TURN 1',
      },
      {
        ...raceControlEvent,
        cursor: 9,
        eventKey: 'e9',
        driver: 'sainz',
        driverNumber: 55,
        lap: 18,
        category: 'RaceControl',
        message: 'UNDER INVESTIGATION',
      },
      {
        ...raceControlEvent,
        cursor: 8,
        eventKey: 'e8',
        driver: null,
        driverNumber: null,
        lap: 16,
        category: 'SafetyCar',
        message: 'SAFETY CAR DEPLOYED',
      },
      {
        ...raceControlEvent,
        cursor: 7,
        eventKey: 'e7',
        driver: null,
        driverNumber: null,
        lap: 15,
        category: 'Flag',
        flag: 'YELLOW',
        message: 'YELLOW FLAG IN SECTOR 2',
      },
    ]

    render(<RaceControlPanel penalties={[]} events={events} season={2024} round={16} />, {
      wrapper: createTestWrapper(),
    })

    expect(screen.getByRole('heading', { name: 'Flags' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Safety car / VSC' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Investigations' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Other race control' })).toBeInTheDocument()
    expect(screen.getByText('YELLOW FLAG IN SECTOR 2')).toBeInTheDocument()
    expect(screen.getByText('SAFETY CAR DEPLOYED')).toBeInTheDocument()
    expect(screen.getByText('UNDER INVESTIGATION')).toBeInTheDocument()
    expect(screen.getByText('COLLISION AT TURN 1')).toBeInTheDocument()
    expect(screen.queryByText('Penalty event')).not.toBeInTheDocument()
    expect(screen.queryByTestId('penalty-proof-badge')).not.toBeInTheDocument()
    expect(screen.getByText('No penalties on the board')).toBeInTheDocument()
  })

  it('shows an empty state when no penalty has arrived', () => {
    render(<RaceControlPanel penalties={[]} season={2024} round={16} />, {
      wrapper: createTestWrapper(),
    })

    expect(screen.getByText('No penalties on the board')).toBeInTheDocument()
  })
})
