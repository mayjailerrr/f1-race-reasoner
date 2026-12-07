import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { useLocation } from 'react-router-dom'
import { describe, expect, it } from 'vitest'

import { useRace } from '@/app/race-context'
import { seasonCalendarResponse } from '@/test/catalogue-fixtures'
import { server } from '@/test/msw-server'
import { renderApp } from '@/test/render-app'
import { createTestWrapper } from '@/test/utils'
import { CalendarPage } from './CalendarPage'

function LocationProbe() {
  const location = useLocation()
  const { season, round } = useRace()

  return (
    <output data-testid="location">
      {`${location.pathname}${location.search}|${season ?? 'none'}|${round ?? 'none'}`}
    </output>
  )
}

describe('CalendarPage', () => {
  it('renders the latest season with one card per round', async () => {
    renderApp('/calendar')

    const list = await screen.findByRole('list', { name: 'Race calendar' })
    expect(screen.getByText('2024 season')).toBeInTheDocument()
    expect(screen.getByRole('combobox', { name: 'Season' })).toHaveValue('2024')
    expect(list).toBeInTheDocument()
    expect(screen.getAllByRole('listitem')).toHaveLength(24)
    expect(screen.getByRole('heading', { name: 'Bahrain Grand Prix' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Abu Dhabi Grand Prix' })).toBeInTheDocument()
    expect(screen.getByText('Round 1')).toBeInTheDocument()
    expect(screen.getByText('Round 24')).toBeInTheDocument()
    expect(screen.getAllByText('Sprint')).toHaveLength(6)
  })

  it('refetches the calendar when the season changes', async () => {
    const user = userEvent.setup()
    const requestedYears: string[] = []
    server.use(
      http.get('*/api/v1/calendar/:year', ({ params }) => {
        const year = Number(params.year)
        requestedYears.push(String(year))
        return HttpResponse.json({ ...seasonCalendarResponse, season: year })
      }),
    )

    renderApp('/calendar')

    expect(await screen.findByText('2024 season')).toBeInTheDocument()

    await user.selectOptions(screen.getByRole('combobox', { name: 'Season' }), '2023')

    expect(await screen.findByText('2023 season')).toBeInTheDocument()
    expect(requestedYears).toContain('2023')
  })

  it('sets the race context and navigates to /race when a card is clicked', async () => {
    const user = userEvent.setup()

    render(
      <>
        <CalendarPage />
        <LocationProbe />
      </>,
      { wrapper: createTestWrapper(['/calendar']) },
    )

    await screen.findByRole('heading', { name: 'Italian Grand Prix' })
    await user.click(screen.getByRole('link', { name: /Italian Grand Prix/ }))

    await waitFor(() => expect(screen.getByTestId('location')).toHaveTextContent('/race'))
    expect(screen.getByTestId('location')).toHaveTextContent('season=2024')
    expect(screen.getByTestId('location')).toHaveTextContent('round=16')
    expect(screen.getByTestId('location')).toHaveTextContent('|2024|16')
  })

  it('shows Monza data on the race page after selecting the race', async () => {
    const user = userEvent.setup()
    server.use(http.get('*/api/v1/drivers', () => HttpResponse.json({ drivers: [] })))

    renderApp('/calendar')

    await user.click(await screen.findByRole('link', { name: /Italian Grand Prix/ }))

    expect(await screen.findByRole('heading', { name: 'Race' })).toBeInTheDocument()
    expect(screen.getByText('Italian Grand Prix · Round 16 · Monza')).toBeInTheDocument()
  })

  it('redirects / to the calendar when no race is selected', async () => {
    renderApp('/')

    expect(await screen.findByRole('heading', { name: 'Calendar' })).toBeInTheDocument()
  })

  it('shows an error state when the season catalogue is unavailable', async () => {
    server.use(
      http.get('*/api/v1/seasons', () =>
        HttpResponse.json(
          {
            error: {
              code: 'INTERNAL_ERROR',
              message: 'The season catalogue is unavailable.',
            },
          },
          { status: 500 },
        ),
      ),
    )

    render(<CalendarPage />, { wrapper: createTestWrapper(['/calendar']) })

    expect(await screen.findByRole('alert')).toHaveTextContent('Calendar could not be loaded')
    expect(screen.getByText('The season catalogue is unavailable.')).toBeInTheDocument()
  })
})
