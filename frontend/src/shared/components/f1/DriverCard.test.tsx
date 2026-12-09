import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { describe, expect, it } from 'vitest'

import { useRace } from '@/app/race-context'
import { server } from '@/test/msw-server'
import { seasonTeams, seasonTeamsResponse } from '@/test/roster-fixtures'
import { createTestWrapper } from '@/test/utils'
import { DriverCard } from './DriverCard'

function SeasonSwitchHarness() {
  const { setSeason } = useRace()

  return (
    <div>
      <DriverCard driver="leclerc" />
      <button type="button" onClick={() => setSeason(2023)}>
        Switch to 2023
      </button>
    </div>
  )
}

describe('DriverCard', () => {
  it('renders the API team color, number, flag, and driver identity', async () => {
    const { container } = render(<DriverCard driver="leclerc" />, {
      wrapper: createTestWrapper(['/?season=2024']),
    })

    const stripe = screen.getByTestId('driver-team-stripe')
    expect(await screen.findByText('Charles Leclerc')).toBeInTheDocument()
    expect(await screen.findByRole('img', { name: 'Charles Leclerc' })).toHaveTextContent('CL')
    expect(container.querySelector('[data-team="ferrari"]')).toBeInTheDocument()
    await waitFor(() => expect(stripe).toHaveAttribute('data-team-color', '#E8002D'))
    expect(stripe).toHaveStyle({ backgroundColor: 'rgb(232, 0, 45)' })
    expect(screen.getByText('16')).toBeInTheDocument()
    expect(screen.getByRole('img', { name: 'Monegasque' })).toHaveTextContent('🇲🇨')
    expect(screen.getByText('LEC')).toBeInTheDocument()
  })

  it('uses the team provided by the live API when the driver is unknown', async () => {
    const { container } = render(
      <DriverCard driver="mystery_driver" team="red_bull" number={99} variant="inline" />,
      { wrapper: createTestWrapper(['/?season=2024']) },
    )

    const stripe = screen.getByTestId('driver-team-stripe')
    expect(container.querySelector('[data-team="red_bull"]')).toBeInTheDocument()
    expect(screen.getByText('Mystery Driver')).toBeInTheDocument()
    expect(screen.getByText('99')).toBeInTheDocument()
    expect(screen.getByText('Red Bull')).toBeInTheDocument()
    await waitFor(() => expect(stripe).toHaveStyle({ backgroundColor: 'rgb(54, 113, 198)' }))
  })

  it('renders trailing content for race standings', () => {
    render(<DriverCard driver="piastri" trailing={<span>1:23:45.6</span>} />, {
      wrapper: createTestWrapper(['/?season=2024']),
    })

    expect(screen.getByText('1:23:45.6')).toBeInTheDocument()
  })

  it('loads the team color for the season selected in the race context', async () => {
    server.use(
      http.get('*/api/v1/seasons/:year/teams', ({ params }) =>
        HttpResponse.json({
          ...seasonTeamsResponse,
          season: Number(params.year),
          teams: seasonTeams.map((team) =>
            team.team === 'ferrari' && Number(params.year) === 2023
              ? { ...team, colors: { ...team.colors, primary: '#FF0000' } }
              : team,
          ),
        }),
      ),
    )
    const user = userEvent.setup()

    render(<SeasonSwitchHarness />, {
      wrapper: createTestWrapper(['/?season=2024']),
    })

    const stripe = screen.getByTestId('driver-team-stripe')
    await waitFor(() => expect(stripe).toHaveAttribute('data-team-color', '#E8002D'))

    await user.click(screen.getByRole('button', { name: 'Switch to 2023' }))

    await waitFor(() => expect(stripe).toHaveAttribute('data-team-color', '#FF0000'))
    expect(stripe).toHaveStyle({ backgroundColor: 'rgb(255, 0, 0)' })
  })
})
