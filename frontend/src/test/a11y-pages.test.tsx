import axe from 'axe-core'
import { http, HttpResponse } from 'msw'
import { beforeEach, describe, expect, it } from 'vitest'
import { configure, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

import { seasonCalendarResponse } from './catalogue-fixtures'
import { driverStandingsResponse } from './championship-fixtures'
import { server } from './msw-server'
import { renderApp } from './render-app'

const drivers = [
  { driver: 'leclerc', team: 'ferrari', totalTime: 1479.7 },
  { driver: 'verstappen', team: 'red_bull', totalTime: 1473.5 },
]

const strategies = [
  { strategy: ['soft', 'medium'], pitStops: 1, totalTime: 1471.2 },
  { strategy: ['medium', 'hard'], pitStops: 1, totalTime: 1473.5 },
]

const mixedWeather = [
  ...Array.from({ length: 7 }, (_, index) => ({ lap: index + 1, condition: 'dry' })),
  ...Array.from({ length: 5 }, (_, index) => ({ lap: index + 8, condition: 'wet' })),
  ...Array.from({ length: 3 }, (_, index) => ({ lap: index + 13, condition: 'dry' })),
]

const legalityProof = {
  goal: 'fully_legal_lap(leclerc,1)',
  kind: 'rule',
  cutApplied: true,
  children: [
    {
      goal: '\\+illegal_action(leclerc,1,_)',
      kind: 'negation',
      reason: 'all_failed',
      children: [],
    },
  ],
}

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

const legalityProofV2 = {
  originalGoal: 'fully_legal_lap(leclerc,A)',
  boundGoal: 'fully_legal_lap(leclerc,1)',
  bindings: { A: 1 },
  kind: 'rule',
  children: [
    {
      originalGoal: '\\+illegal_action(leclerc,A,B)',
      boundGoal: '\\+illegal_action(leclerc,1,sc)',
      bindings: { A: 1, B: 'sc' },
      kind: 'neg',
      reason: 'all_failed',
      children: [],
    },
  ],
}

configure({ asyncUtilTimeout: 5_000 })

const axeOptions = {
  rules: {
    'color-contrast': { enabled: false },
    'label-content-name-mismatch': { enabled: false },
  },
}

const pages = [
  {
    name: 'race',
    path: '/race?season=2024&round=16',
    ready: () => screen.findByRole('link', { name: /Leclerc/ }),
  },
  {
    name: 'calendar',
    path: '/calendar',
    ready: () => screen.findByRole('list', { name: 'Race calendar' }),
  },
  {
    name: 'standings',
    path: '/standings?season=2024&round=16',
    ready: async () => {
      await screen.findByRole('table', { name: 'Driver standings' })
      await screen.findByRole('figure', { name: /top five drivers/ })
    },
  },
  {
    name: 'legality',
    path: '/legality?season=2024&round=16',
    ready: () => screen.findByRole('option', { name: 'Leclerc' }),
  },
  {
    name: 'strategy',
    path: '/strategy?season=2024&round=16',
    ready: () => screen.findByRole('button', { name: 'Select Soft → Medium' }),
  },
  {
    name: 'race mixed weather',
    path: '/race?season=2024&round=16&scenario=mixed',
    ready: () => screen.findByText('Laps 8–12'),
  },
  {
    name: 'strategy mixed weather',
    path: '/strategy?season=2024&round=16&scenario=mixed',
    ready: () => screen.findByRole('button', { name: /Laps 8–12/ }),
  },
  {
    name: 'explain',
    path: '/explain?season=2024&round=16',
    ready: () => screen.findByRole('option', { name: 'Leclerc' }),
  },
  {
    name: 'live',
    path: '/live?season=2024&round=16',
    ready: () => screen.findByText('Live timing is offline'),
  },
]

function formatViolations(violations: axe.Result[]) {
  return violations.map((violation) => ({
    id: violation.id,
    impact: violation.impact,
    help: violation.help,
    targets: violation.nodes.map((node) => node.target.join(' ')),
  }))
}

describe('page accessibility', { timeout: 15_000 }, () => {
  beforeEach(() => {
    server.use(
      http.get('*/api/v1/drivers', () => HttpResponse.json({ drivers })),
      http.post('*/api/v1/strategy/legal', () =>
        HttpResponse.json({
          strategies,
          page: 1,
          pageSize: 20,
          total: strategies.length,
          totalPages: 1,
        }),
      ),
      http.post('*/api/v1/strategy/best', () =>
        HttpResponse.json({
          strategy: strategies[0]!.strategy,
          time: strategies[0]!.totalTime,
        }),
      ),
      http.get('*/api/v1/calendar/2024', () => HttpResponse.json(seasonCalendarResponse)),
      http.get('*/api/v1/standings/drivers', () => HttpResponse.json(driverStandingsResponse)),
      http.get('*/api/v1/weather', ({ request }) => {
        const scenario = new URL(request.url).searchParams.get('scenario') ?? 'dry'
        const condition = scenario === 'wet' ? 'wet' : 'dry'
        const weather =
          scenario === 'mixed'
            ? mixedWeather
            : Array.from({ length: 15 }, (_, index) => ({
                lap: index + 1,
                condition,
              }))

        return HttpResponse.json({ scenario, weather })
      }),
    )
  })

  it.each(pages)('$name has no axe violations', async ({ path, ready }) => {
    renderApp(path)

    await ready()

    const results = await axe.run(document, axeOptions)

    expect(formatViolations(results.violations)).toEqual([])
  })

  it('explain v1 has no axe violations with negation reasons', async () => {
    server.use(
      http.post('*/api/v1/explain/legality', () => HttpResponse.json({ proofTree: legalityProof })),
    )
    const user = userEvent.setup()
    renderApp('/explain?season=2024&round=16')

    const panel = screen.getByRole('tabpanel')
    await screen.findByRole('option', { name: 'Leclerc' })
    await user.selectOptions(within(panel).getByLabelText('Driver'), 'leclerc')
    await user.type(within(panel).getByLabelText('Lap'), '1')
    await user.click(within(panel).getByRole('button', { name: 'Explain legality' }))
    await within(panel).findByRole('tree', { name: 'Legality proof tree' })
    expect(within(panel).getByText('all clauses failed')).toBeInTheDocument()
    expect(within(panel).getByText('cut')).toBeInTheDocument()

    const results = await axe.run(document, axeOptions)

    expect(formatViolations(results.violations)).toEqual([])
  })

  it('explain v2 has no axe violations with substitutions and negation reasons', async () => {
    server.use(http.post('*/api/v1/explain/v2/legality', () => HttpResponse.json(legalityProofV2)))
    const user = userEvent.setup()
    renderApp('/explain?version=v2&season=2024&round=16')

    const panel = screen.getByRole('tabpanel')
    await screen.findByRole('option', { name: 'Leclerc' })
    await user.selectOptions(within(panel).getByLabelText('Driver'), 'leclerc')
    await user.type(within(panel).getByLabelText('Lap'), '1')
    await user.click(within(panel).getByRole('button', { name: 'Explain legality' }))
    await within(panel).findByRole('tree', { name: 'Legality proof tree' })
    expect(within(panel).getByText('all clauses failed')).toBeInTheDocument()

    const results = await axe.run(document, axeOptions)

    expect(formatViolations(results.violations)).toEqual([])
  })

  it('race replay lap chart has no axe violations', async () => {
    server.use(
      http.get('*/api/v1/live/sessions/current', () => HttpResponse.json(replaySession)),
      http.get('*/api/v1/drivers', () => HttpResponse.json({ drivers: replayDrivers })),
      http.get('*/api/v1/drivers/:driver', ({ params }) => {
        const summary = replayDrivers.find((driver) => driver.driver === String(params.driver))

        if (!summary) {
          return HttpResponse.json(
            { error: { code: 'NOT_FOUND', message: 'Driver not found.' } },
            { status: 404 },
          )
        }

        return HttpResponse.json({
          ...summary,
          laps: [
            { lap: 1, time: 90 },
            { lap: 2, time: 91 },
            { lap: 3, time: 92 },
          ],
          stints: [{ compound: 'medium', startLap: 1, endLap: 3 }],
          pitStops: [{ lap: 2, duration: 24 }],
        })
      }),
    )

    renderApp('/?season=2024&round=16')

    await screen.findByRole('figure', {
      name: /Position by lap chart for the top five drivers/,
    })

    const results = await axe.run(document, axeOptions)

    expect(formatViolations(results.violations)).toEqual([])
  })

  it('explain has no axe violations while showing a proof tree', async () => {
    server.use(
      http.post('*/api/v1/explain/legality', () => HttpResponse.json({ proofTree: legalityProof })),
    )
    const user = userEvent.setup()
    renderApp('/explain?season=2024&round=16')

    const panel = screen.getByRole('tabpanel')
    await screen.findByRole('option', { name: 'Leclerc' })
    await user.selectOptions(within(panel).getByLabelText('Driver'), 'leclerc')
    await user.type(within(panel).getByLabelText('Lap'), '1')
    await user.click(within(panel).getByRole('button', { name: 'Explain legality' }))
    await within(panel).findByRole('tree', { name: 'Legality proof tree' })

    const results = await axe.run(document, axeOptions)

    expect(formatViolations(results.violations)).toEqual([])
  })
})
