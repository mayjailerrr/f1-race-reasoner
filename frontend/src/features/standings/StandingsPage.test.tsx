import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { describe, expect, it } from 'vitest'

import { seasonCalendarResponse } from '@/test/catalogue-fixtures'
import { constructorStandingsResponse, driverStandingsResponse } from '@/test/championship-fixtures'
import { server } from '@/test/msw-server'
import { createTestWrapper } from '@/test/utils'
import { StandingsPage } from './StandingsPage'

function standingsHandlers() {
  return [
    http.get('*/api/v1/calendar/2024', () => HttpResponse.json(seasonCalendarResponse)),
    http.get('*/api/v1/standings/drivers', ({ request }) => {
      const round = Number(new URL(request.url).searchParams.get('round'))
      return HttpResponse.json({ ...driverStandingsResponse, round })
    }),
    http.get('*/api/v1/standings/constructors', () =>
      HttpResponse.json(constructorStandingsResponse),
    ),
  ]
}

describe('StandingsPage', () => {
  it('renders driver standings, switches to constructors, and exposes podiums', async () => {
    server.use(...standingsHandlers())
    const user = userEvent.setup()

    render(<StandingsPage />, {
      wrapper: createTestWrapper(['/standings?season=2024&round=16']),
    })

    const driverTable = await screen.findByRole('table', { name: 'Driver standings' })
    expect(within(driverTable).getAllByRole('row')).toHaveLength(21)
    expect(within(driverTable).getByRole('columnheader', { name: 'Podiums' })).toBeInTheDocument()
    expect(within(driverTable).getByText('Verstappen')).toBeInTheDocument()
    expect(within(driverTable).getByText('Bottas')).toBeInTheDocument()
    expect(
      within(within(driverTable).getAllByRole('row')[1]!).getAllByRole('cell').at(-1),
    ).toHaveTextContent('10')
    expect(screen.getByRole('slider', { name: 'Round' })).toHaveValue('16')
    expect(screen.getByRole('tab', { name: 'Drivers' })).toHaveAttribute('aria-selected', 'true')

    await user.click(screen.getByRole('tab', { name: 'Constructors' }))

    const constructorTable = await screen.findByRole('table', {
      name: 'Constructor standings',
    })
    expect(within(constructorTable).getAllByRole('row')).toHaveLength(11)
    expect(within(constructorTable).getByText('Red Bull Racing')).toBeInTheDocument()
    expect(
      within(constructorTable).getByRole('columnheader', { name: 'Podiums' }),
    ).toBeInTheDocument()
    expect(screen.getByRole('tab', { name: 'Constructors' })).toHaveAttribute(
      'aria-selected',
      'true',
    )
  })

  it('reloads standings when the round slider changes', async () => {
    const requestedRounds: number[] = []
    server.use(
      http.get('*/api/v1/calendar/2024', () => HttpResponse.json(seasonCalendarResponse)),
      http.get('*/api/v1/standings/drivers', ({ request }) => {
        const round = Number(new URL(request.url).searchParams.get('round'))
        requestedRounds.push(round)
        return HttpResponse.json({ ...driverStandingsResponse, round })
      }),
    )

    render(<StandingsPage />, {
      wrapper: createTestWrapper(['/standings?season=2024&round=16']),
    })

    await screen.findByRole('table', { name: 'Driver standings' })
    fireEvent.change(screen.getByRole('slider', { name: 'Round' }), {
      target: { value: '1' },
    })

    await waitFor(() => expect(requestedRounds).toContain(1))
    expect(await screen.findByText('After round 1')).toBeInTheDocument()
  })

  it('shows an empty state when no race is selected', () => {
    render(<StandingsPage />, { wrapper: createTestWrapper(['/standings']) })

    expect(
      screen.getByRole('heading', { name: 'Pick a race in the calendar', level: 1 }),
    ).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Go to calendar' })).toHaveAttribute(
      'href',
      '/calendar',
    )
  })

  it('shows an error state when standings are unavailable', async () => {
    server.use(
      http.get('*/api/v1/calendar/2024', () => HttpResponse.json(seasonCalendarResponse)),
      http.get('*/api/v1/standings/drivers', () =>
        HttpResponse.json(
          {
            error: {
              code: 'NOT_FOUND',
              message: 'No driver standings are available after that round.',
            },
          },
          { status: 404 },
        ),
      ),
    )

    render(<StandingsPage />, {
      wrapper: createTestWrapper(['/standings?season=2024&round=16']),
    })

    const alerts = await screen.findAllByRole('alert')
    expect(
      alerts.some((alert) => alert.textContent?.includes('Standings could not be loaded')),
    ).toBe(true)
    expect(
      (await screen.findAllByText('No driver standings are available after that round.')).length,
    ).toBeGreaterThan(0)
  })
})
