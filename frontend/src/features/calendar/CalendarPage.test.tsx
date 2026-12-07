import { render, screen } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { describe, expect, it } from 'vitest'

import { calendarResponse } from '@/test/championship-fixtures'
import { server } from '@/test/msw-server'
import { createTestWrapper } from '@/test/utils'
import { CalendarPage } from './CalendarPage'

describe('CalendarPage', () => {
  it('renders every cached race in round order', async () => {
    server.use(http.get('*/api/v1/live/calendar', () => HttpResponse.json(calendarResponse)))

    render(<CalendarPage />, { wrapper: createTestWrapper() })

    expect(await screen.findByRole('heading', { name: 'Calendar' })).toBeInTheDocument()
    expect(await screen.findByText('2024 season')).toBeInTheDocument()
    expect(screen.getByRole('list', { name: 'Race calendar' })).toBeInTheDocument()
    expect(screen.getAllByRole('listitem')).toHaveLength(24)
    expect(screen.getByRole('heading', { name: 'Bahrain Grand Prix' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Abu Dhabi Grand Prix' })).toBeInTheDocument()
    expect(screen.getByText('Round 1')).toBeInTheDocument()
    expect(screen.getByText('Round 24')).toBeInTheDocument()
    expect(screen.getByText('Cancelled')).toBeInTheDocument()
  })

  it('shows an error state when the calendar is unavailable', async () => {
    server.use(
      http.get('*/api/v1/live/calendar', () =>
        HttpResponse.json(
          {
            error: {
              code: 'NOT_FOUND',
              message: 'No cached race calendar is available.',
            },
          },
          { status: 404 },
        ),
      ),
    )

    render(<CalendarPage />, { wrapper: createTestWrapper() })

    expect(await screen.findByRole('alert')).toHaveTextContent('Calendar could not be loaded')
    expect(screen.getByText('No cached race calendar is available.')).toBeInTheDocument()
  })
})
