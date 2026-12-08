import { expect, test } from '@playwright/test'

const session = {
  sessionKey: 9001,
  meetingKey: 1,
  year: 2024,
  sessionName: 'Italian Grand Prix',
  sessionType: 'Race',
  countryName: 'Italy',
  location: 'Monza',
  circuitShortName: 'Monza',
  dateStart: '2024-09-01T13:00:00+00:00',
  dateEnd: '2024-09-01T15:00:00+00:00',
  isCancelled: false,
  source: 'fixture',
  updatedAt: '2024-09-01T13:05:00+00:00',
}

const norris = {
  position: 1,
  driver: 'norris',
  driverNumber: 4,
  team: 'mclaren',
  laps: 5,
  lastLap: 5,
  lastLapTime: 90.5,
  bestLapTime: 90.1,
  compound: 'soft',
  tyreAge: 5,
}

const leclerc = {
  position: 2,
  driver: 'leclerc',
  driverNumber: 16,
  team: 'ferrari',
  laps: 5,
  lastLap: 5,
  lastLapTime: 91,
  bestLapTime: 90.5,
  compound: 'medium',
  tyreAge: 8,
  gap: 2.1,
}

const sainz = {
  position: 3,
  driver: 'sainz',
  driverNumber: 55,
  team: 'ferrari',
  laps: 5,
  lastLap: 5,
  lastLapTime: 91.4,
  bestLapTime: 90.8,
  compound: 'hard',
  tyreAge: 12,
}

const raceControlEvent = {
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
}

const penalty = {
  penalty: 'five_second_penalty',
  driver: 'leclerc',
  lap: 3,
  event: raceControlEvent,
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

function sseBody(events: Array<{ event: string; data: unknown }>) {
  return events
    .map(({ event, data }) => `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`)
    .join('')
}

test('live timing board updates from the SSE fixture stream', async ({ page }) => {
  await page.route('**/api/v1/live/stream**', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'text/event-stream',
      headers: {
        'Cache-Control': 'no-cache',
        Connection: 'keep-alive',
      },
      body: sseBody([
        { event: 'session', data: session },
        { event: 'timing', data: { timing: [norris, leclerc, sainz], initial: true } },
        {
          event: 'timing',
          data: {
            timing: [
              { ...leclerc, position: 1, lastLap: 6, lastLapTime: 90.9 },
              { ...norris, position: 2 },
            ],
            removed: [],
          },
        },
        { event: 'event', data: { event: raceControlEvent } },
        { event: 'penalty', data: penalty },
      ]),
    }),
  )

  await page.route('**/api/v1/explain/v2/penalty**', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify(proofTree),
    }),
  )

  await page.goto('/live?season=2024&round=16')

  await expect(page.getByRole('heading', { name: 'Live timing', level: 1 })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Italian Grand Prix', level: 2 })).toBeVisible()

  const table = page.getByRole('table', { name: 'Timing board' })
  await expect(table).toBeVisible()

  const firstRow = table.getByRole('row').nth(1)
  await expect(firstRow).toContainText('Leclerc')
  await expect(firstRow).toContainText('1:30.900')
  await expect(firstRow).toContainText('Leader')

  const circuitMap = page.getByRole('region', { name: 'Circuit map' })
  await expect(circuitMap).toBeVisible()
  await expect(circuitMap.getByTestId('circuit-driver-dot')).toHaveCount(3)
  const circuitLegend = circuitMap.getByRole('list', {
    name: 'Driver positions on circuit',
  })
  await expect(circuitLegend.getByRole('listitem').first()).toContainText('Leclerc')
  await expect(circuitLegend.getByRole('listitem').first()).toContainText('P1')

  await expect(page.getByRole('heading', { name: 'Five-second penalty' })).toBeVisible()
  await expect(page.getByText('TRACK LIMITS AT TURN 5')).toBeVisible()
  await expect(page.getByRole('tree', { name: 'Penalty proof tree' })).toBeVisible()
})
