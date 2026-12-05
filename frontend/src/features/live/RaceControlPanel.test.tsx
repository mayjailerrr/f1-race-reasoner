import { render, screen } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { describe, expect, it } from 'vitest'

import { server } from '@/test/msw-server'
import { createTestWrapper } from '@/test/utils'
import { RaceControlPanel } from './RaceControlPanel'
import type { LivePenalty } from './useLiveStream'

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

    render(<RaceControlPanel penalties={[penalty]} />, { wrapper: createTestWrapper() })

    expect(screen.getByText('Five-second penalty')).toBeInTheDocument()
    expect(screen.getByText('TRACK LIMITS AT TURN 5')).toBeInTheDocument()
    expect(await screen.findByRole('tree', { name: 'Penalty proof tree' })).toBeInTheDocument()
  })

  it('shows an empty state when no penalty has arrived', () => {
    render(<RaceControlPanel penalties={[]} />, { wrapper: createTestWrapper() })

    expect(screen.getByText('No penalties on the board')).toBeInTheDocument()
  })
})
