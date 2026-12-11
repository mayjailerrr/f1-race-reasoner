import { render, screen, waitFor } from '@testing-library/react'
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

const replaySession = {
  sessionKey: 20240901,
  meetingKey: 20240901,
  year: 2024,
  sessionName: 'Race',
  sessionType: 'Race',
  countryName: 'Italy',
  location: 'Monza',
  circuitShortName: 'Monza',
  dateStart: '2024-09-01T13:00:00+00:00',
  dateEnd: '2024-09-01T15:00:00+00:00',
  isCancelled: false,
  source: 'replay',
  updatedAt: '2024-09-01T13:05:00+00:00',
}

const replayDrivers = [
  { driver: 'norris', team: 'mclaren', totalTime: 540 },
  { driver: 'leclerc', team: 'ferrari', totalTime: 541 },
  { driver: 'verstappen', team: 'red_bull', totalTime: 542 },
  { driver: 'hamilton', team: 'mercedes', totalTime: 543 },
  { driver: 'piastri', team: 'mclaren', totalTime: 544 },
]

const mixedWeather = [
  ...Array.from({ length: 7 }, (_, index) => ({ lap: index + 1, condition: 'dry' })),
  ...Array.from({ length: 5 }, (_, index) => ({ lap: index + 8, condition: 'wet' })),
  ...Array.from({ length: 3 }, (_, index) => ({ lap: index + 13, condition: 'dry' })),
]

function replayDriverDetail(driver: string, team: string, totalTime: number) {
  return {
    driver,
    team,
    totalTime,
    laps: [
      { lap: 1, time: 90 },
      { lap: 2, time: 91 },
      { lap: 3, time: 92 },
    ],
    stints: [{ compound: 'medium', startLap: 1, endLap: 3 }],
    pitStops: [{ lap: 2, duration: 24 }],
  }
}

const racePath = '/?season=2024&round=16'

describe('RacePage', () => {
  it('renders the driver list', async () => {
    let driversRequestUrl = ''
    server.use(
      http.get('*/api/v1/drivers', ({ request }) => {
        driversRequestUrl = request.url
        return HttpResponse.json({ drivers })
      }),
    )

    render(<RacePage />, { wrapper: createTestWrapper([racePath]) })

    expect(await screen.findByRole('link', { name: /Leclerc/ })).toBeInTheDocument()
    expect(await screen.findByRole('img', { name: 'Charles Leclerc' })).toHaveTextContent('CL')
    expect(screen.getByRole('link', { name: /Verstappen/ })).toBeInTheDocument()
    expect(screen.getByText('Ferrari')).toBeInTheDocument()
    expect(screen.getByText('Red Bull')).toBeInTheDocument()
    expect(driversRequestUrl).toContain('season=2024')
    expect(driversRequestUrl).toContain('round=16')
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

    render(<RacePage />, { wrapper: createTestWrapper([racePath]) })

    expect(await screen.findByText('Sprint scenario')).toBeInTheDocument()
    expect(await screen.findByRole('link', { name: /Sprint Driver/ })).toBeInTheDocument()
    expect(requestedScenarios).toContain('sprint')
  })

  it('shows the mixed weather timeline with the change at lap 8', async () => {
    server.use(
      http.get('*/api/v1/drivers', () => HttpResponse.json({ drivers })),
      http.get('*/api/v1/weather', () =>
        HttpResponse.json({ scenario: 'mixed', weather: mixedWeather }),
      ),
    )

    render(<RacePage />, {
      wrapper: createTestWrapper(['/?season=2024&round=16&scenario=mixed']),
    })

    expect(await screen.findByText('Mixed scenario')).toBeInTheDocument()
    expect(await screen.findByText('Laps 8–12')).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Weather timeline' })).toBeInTheDocument()
    expect(screen.getAllByText('Wet').length).toBeGreaterThan(0)
  })

  it('shows a skeleton while loading', async () => {
    server.use(
      http.get('*/api/v1/drivers', async () => {
        await delay(100)
        return HttpResponse.json({ drivers })
      }),
    )

    const { container } = render(<RacePage />, { wrapper: createTestWrapper([racePath]) })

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

    render(<RacePage />, { wrapper: createTestWrapper([racePath]) })

    expect(await screen.findByText('Drivers could not be loaded')).toBeInTheDocument()
    expect(screen.getByText('The race feed is unavailable.')).toBeInTheDocument()
  })

  it('loads replay data and renders the lap chart when a replay session is active', async () => {
    const requestedScenarios: Array<string | null> = []
    server.use(
      http.get('*/api/v1/live/sessions/current', () => HttpResponse.json(replaySession)),
      http.get('*/api/v1/drivers', ({ request }) => {
        const scenario = new URL(request.url).searchParams.get('scenario')
        requestedScenarios.push(scenario)
        return HttpResponse.json({ drivers: scenario === 'live' ? replayDrivers : drivers })
      }),
      http.get('*/api/v1/drivers/:driver', ({ params, request }) => {
        const scenario = new URL(request.url).searchParams.get('scenario')
        const driverId = String(params.driver)
        const summary = replayDrivers.find((entry) => entry.driver === driverId)

        if (scenario !== 'live' || !summary) {
          return HttpResponse.json(
            { error: { code: 'NOT_FOUND', message: 'Driver not found.' } },
            { status: 404 },
          )
        }

        return HttpResponse.json(
          replayDriverDetail(summary.driver, summary.team, summary.totalTime),
        )
      }),
    )

    const { container } = render(<RacePage />, { wrapper: createTestWrapper([racePath]) })

    expect(await screen.findByText('Replay · Monza')).toBeInTheDocument()
    expect(await screen.findByText('Race · Monza · 2024')).toBeInTheDocument()
    expect(await screen.findByRole('heading', { name: 'Replay lap chart' })).toBeInTheDocument()
    expect(
      await screen.findByRole('figure', {
        name: /Position by lap chart for the top five drivers/,
      }),
    ).toBeInTheDocument()
    await waitFor(() => expect(container.querySelectorAll('.recharts-line')).toHaveLength(5))
    expect(requestedScenarios).toContain('live')
  })

  it('ignores a replay session from a different season', async () => {
    server.use(
      http.get('*/api/v1/live/sessions/current', () =>
        HttpResponse.json({ ...replaySession, year: 2025 }),
      ),
      http.get('*/api/v1/drivers', () => HttpResponse.json({ drivers })),
      http.get('*/api/v1/drivers/:driver', ({ params }) => {
        const driverId = String(params.driver)
        const summary = drivers.find((entry) => entry.driver === driverId)

        return summary
          ? HttpResponse.json(replayDriverDetail(summary.driver, summary.team, summary.totalTime))
          : HttpResponse.json({ error: { code: 'NOT_FOUND' } }, { status: 404 })
      }),
    )

    render(<RacePage />, { wrapper: createTestWrapper([racePath]) })

    expect(await screen.findByRole('link', { name: /Leclerc/ })).toBeInTheDocument()
    await waitFor(() =>
      expect(screen.queryByRole('heading', { name: 'Replay lap chart' })).not.toBeInTheDocument(),
    )
    expect(screen.queryByText('Replay · Monza')).not.toBeInTheDocument()
  })
})
