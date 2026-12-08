import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { describe, expect, it } from 'vitest'

import { constructorStandings, driverStandings } from '@/test/championship-fixtures'
import { server } from '@/test/msw-server'
import { createTestWrapper } from '@/test/utils'
import { StandingsEvolution } from './StandingsEvolution'

const lastRound = 5

function scaledDriverResponse(round: number) {
  return {
    season: 2024,
    round,
    type: 'driver' as const,
    standings: driverStandings.map((standing) => ({
      ...standing,
      points: Math.round((standing.points * round) / lastRound),
    })),
  }
}

function scaledConstructorResponse(round: number) {
  return {
    season: 2024,
    round,
    type: 'constructor' as const,
    standings: constructorStandings.map((standing) => ({
      ...standing,
      points: Math.round((standing.points * round) / lastRound),
    })),
  }
}

function evolutionHandlers() {
  return [
    http.get('*/api/v1/standings/drivers', ({ request }) => {
      const round = Number(new URL(request.url).searchParams.get('round'))
      return HttpResponse.json(scaledDriverResponse(round))
    }),
    http.get('*/api/v1/standings/constructors', ({ request }) => {
      const round = Number(new URL(request.url).searchParams.get('round'))
      return HttpResponse.json(scaledConstructorResponse(round))
    }),
  ]
}

describe('StandingsEvolution', () => {
  it('renders five driver lines for the season', async () => {
    server.use(...evolutionHandlers())
    const { container } = render(<StandingsEvolution season={2024} lastRound={lastRound} />, {
      wrapper: createTestWrapper(['/']),
    })

    expect(
      await screen.findByRole('figure', {
        name: /Cumulative points by round for the top five drivers/,
      }),
    ).toBeInTheDocument()
    await waitFor(() => expect(container.querySelectorAll('.recharts-line')).toHaveLength(5))
    expect(screen.getByText('Verstappen')).toBeInTheDocument()
    expect(screen.queryByText('Red Bull')).not.toBeInTheDocument()
  })

  it('switches the chart to constructor standings', async () => {
    server.use(...evolutionHandlers())
    const user = userEvent.setup()
    const { container } = render(<StandingsEvolution season={2024} lastRound={lastRound} />, {
      wrapper: createTestWrapper(['/']),
    })

    await screen.findByText('Verstappen')
    await user.click(screen.getByRole('button', { name: 'Constructors' }))

    expect(
      await screen.findByRole('figure', {
        name: /Cumulative points by round for the top five constructors/,
      }),
    ).toBeInTheDocument()
    await waitFor(() => expect(container.querySelectorAll('.recharts-line')).toHaveLength(5))
    expect(screen.getByText('Red Bull')).toBeInTheDocument()
    expect(screen.queryByText('Verstappen')).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Constructors' })).toHaveAttribute(
      'aria-pressed',
      'true',
    )
  })
})
