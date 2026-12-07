import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { describe, expect, it } from 'vitest'

import { constructorStandingsResponse, driverStandingsResponse } from '@/test/championship-fixtures'
import { server } from '@/test/msw-server'
import { createTestWrapper } from '@/test/utils'
import { StandingsPage } from './StandingsPage'

function standingsHandler() {
  return http.get('*/api/v1/live/standings', ({ request }) => {
    const type = new URL(request.url).searchParams.get('type')

    return HttpResponse.json(
      type === 'constructor' ? constructorStandingsResponse : driverStandingsResponse,
    )
  })
}

describe('StandingsPage', () => {
  it('renders all driver standings and switches to constructors', async () => {
    server.use(standingsHandler())
    const user = userEvent.setup()

    render(<StandingsPage />, { wrapper: createTestWrapper() })

    const driverTable = await screen.findByRole('table', { name: 'Driver standings' })
    expect(within(driverTable).getAllByRole('row')).toHaveLength(21)
    expect(within(driverTable).getByText('Verstappen')).toBeInTheDocument()
    expect(within(driverTable).getByText('Bottas')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Drivers' })).toHaveAttribute('aria-pressed', 'true')

    await user.click(screen.getByRole('button', { name: 'Constructors' }))

    const constructorTable = await screen.findByRole('table', {
      name: 'Constructor standings',
    })
    expect(within(constructorTable).getAllByRole('row')).toHaveLength(11)
    expect(within(constructorTable).getByText('Red Bull Racing')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Constructors' })).toHaveAttribute(
      'aria-pressed',
      'true',
    )
  })

  it('shows an error state when standings are unavailable', async () => {
    server.use(
      http.get('*/api/v1/live/standings', () =>
        HttpResponse.json(
          {
            error: {
              code: 'NOT_FOUND',
              message: 'No cached championship standings are available.',
            },
          },
          { status: 404 },
        ),
      ),
    )

    render(<StandingsPage />, { wrapper: createTestWrapper() })

    expect(await screen.findByRole('alert')).toHaveTextContent('Standings could not be loaded')
    expect(screen.getByText('No cached championship standings are available.')).toBeInTheDocument()
  })
})
