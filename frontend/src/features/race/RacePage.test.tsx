import { render, screen } from '@testing-library/react'
import { delay, http, HttpResponse } from 'msw'
import { describe, expect, it } from 'vitest'

import { SCENARIO_STORAGE_KEY } from '@/shared/scenario'
import { server } from '@/test/msw-server'
import { createTestWrapper } from '@/test/utils'
import { RacePage } from './RacePage'

const drivers = [
  { driver: 'leclerc', team: 'ferrari', totalTime: 1479.7 },
  { driver: 'verstappen', team: 'red_bull', totalTime: 1473.5 },
]

describe('RacePage', () => {
  it('renders the driver list', async () => {
    server.use(http.get('*/api/v1/drivers', () => HttpResponse.json({ drivers })))

    render(<RacePage />, { wrapper: createTestWrapper() })

    expect(await screen.findByRole('link', { name: /Leclerc/ })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /Verstappen/ })).toBeInTheDocument()
    expect(screen.getByText('Ferrari')).toBeInTheDocument()
    expect(screen.getByText('Red Bull')).toBeInTheDocument()
  })

  it('shows the sprint badge and loads sprint-specific drivers', async () => {
    const requestedScenarios: Array<string | null> = []
    server.use(
      http.get('*/api/v1/drivers', ({ request }) => {
        const scenario = new URL(request.url).searchParams.get('scenario')
        requestedScenarios.push(scenario)

        return HttpResponse.json({
          drivers:
            scenario === 'sprint'
              ? [{ driver: 'sprint_driver', team: 'ferrari', totalTime: 999 }]
              : drivers,
        })
      }),
    )
    window.localStorage.setItem(SCENARIO_STORAGE_KEY, 'sprint')

    render(<RacePage />, { wrapper: createTestWrapper() })

    expect(await screen.findByText('Sprint scenario')).toBeInTheDocument()
    expect(await screen.findByRole('link', { name: /Sprint Driver/ })).toBeInTheDocument()
    expect(requestedScenarios).toContain('sprint')
  })

  it('shows a skeleton while loading', async () => {
    server.use(
      http.get('*/api/v1/drivers', async () => {
        await delay(100)
        return HttpResponse.json({ drivers })
      }),
    )

    const { container } = render(<RacePage />, { wrapper: createTestWrapper() })

    expect(container.querySelectorAll('[data-slot="skeleton"]').length).toBeGreaterThan(0)
    expect(await screen.findByRole('link', { name: /Leclerc/ })).toBeInTheDocument()
  })

  it('shows an error state when the API fails', async () => {
    server.use(
      http.get('*/api/v1/drivers', () =>
        HttpResponse.json(
          {
            error: {
              code: 'INTERNAL_ERROR',
              message: 'The race feed is unavailable.',
            },
          },
          { status: 500 },
        ),
      ),
    )

    render(<RacePage />, { wrapper: createTestWrapper() })

    expect(await screen.findByText('Drivers could not be loaded')).toBeInTheDocument()
    expect(screen.getByText('The race feed is unavailable.')).toBeInTheDocument()
  })
})
