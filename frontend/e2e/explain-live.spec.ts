import { expect, test, type Page } from '@playwright/test'

const liveSession = {
  sessionKey: 20240901,
  meetingKey: 20240901,
  year: 2024,
  sessionName: 'Italian Grand Prix',
  sessionType: 'Race',
  countryName: 'Italy',
  location: 'Monza',
  circuitShortName: 'Monza',
  dateStart: '2024-09-01T13:00:00+00:00',
  dateEnd: null,
  isCancelled: false,
  source: 'replay',
  updatedAt: '2024-09-01T13:05:00+00:00',
}

const drivers = [
  { driver: 'hamilton', team: 'mercedes', totalTime: 1477.2 },
  { driver: 'leclerc', team: 'ferrari', totalTime: 1479.7 },
]

const timing = [
  {
    position: 1,
    driver: 'hamilton',
    driverNumber: 44,
    team: 'mercedes',
    laps: 12,
    lastLap: 12,
    lastLapTime: 90.2,
    bestLapTime: 89.8,
    compound: 'hard',
    tyreAge: 5,
  },
]

const livePenaltyProof = {
  goal: 'penalty(hamilton,12,five_second_penalty)',
  kind: 'rule',
  children: [
    {
      goal: 'illegal_action(hamilton,12,track_limits)',
      kind: 'fact',
      children: [],
    },
  ],
}

const staticPenaltyProof = {
  goal: 'penalty(hamilton,7,drive_through)',
  kind: 'rule',
  children: [
    {
      goal: 'illegal_overtake(hamilton,piastri,7)',
      kind: 'fact',
      children: [],
    },
  ],
}

const notFound = {
  error: {
    code: 'NOT_FOUND',
    message: 'No live session is available.',
  },
}

type PenaltyLiveBody = {
  driver: string
  lap: number
}

async function mockExplainLive(page: Page) {
  let live = true
  let lastPenaltyBody: PenaltyLiveBody | null = null
  let lastPenaltyLiveBody: PenaltyLiveBody | null = null

  await page.route('**/api/v1/drivers**', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ drivers }),
    }),
  )

  await page.route('**/api/v1/live/sessions/current**', (route) =>
    route.fulfill(
      live
        ? {
            status: 200,
            contentType: 'application/json',
            body: JSON.stringify(liveSession),
          }
        : {
            status: 404,
            contentType: 'application/json',
            body: JSON.stringify(notFound),
          },
    ),
  )

  await page.route('**/api/v1/live/timing**', (route) =>
    route.fulfill(
      live
        ? {
            status: 200,
            contentType: 'application/json',
            body: JSON.stringify({ session: liveSession, timing }),
          }
        : {
            status: 404,
            contentType: 'application/json',
            body: JSON.stringify(notFound),
          },
    ),
  )

  await page.route('**/api/v1/explain/penalty**', (route) => {
    lastPenaltyBody = route.request().postDataJSON() as PenaltyLiveBody
    return route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ proofTree: staticPenaltyProof }),
    })
  })

  await page.route('**/api/v1/explain/penalty-live**', (route) => {
    lastPenaltyLiveBody = route.request().postDataJSON() as PenaltyLiveBody
    return route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ proofTree: livePenaltyProof }),
    })
  })

  return {
    endReplay() {
      live = false
    },
    lastPenaltyBody: () => lastPenaltyBody,
    lastPenaltyLiveBody: () => lastPenaltyLiveBody,
  }
}

test('explains penalties at the live lap and falls back after the replay ends', async ({
  page,
}) => {
  const live = await mockExplainLive(page)

  await page.goto('/explain?season=2024&round=16')

  await expect(page.getByText('LIVE · Lap 12')).toBeVisible()
  await page.getByRole('tab', { name: 'Penalty' }).click()

  const panel = page.getByRole('tabpanel')
  const lapInput = panel.getByLabel('Lap', { exact: true })

  await expect(lapInput).toBeDisabled()
  await expect(lapInput).toHaveValue('12')

  await panel.getByLabel('Driver', { exact: true }).selectOption('hamilton')
  await panel.getByRole('button', { name: 'Explain penalty' }).click()

  const tree = panel.getByRole('tree', { name: 'Penalty proof tree' })
  await expect(tree).toBeVisible()
  await expect(panel.getByRole('heading', { name: 'Five-second penalty' })).toBeVisible()
  await expect(page.getByText('LIVE · Lap 12')).toBeVisible()
  expect(live.lastPenaltyLiveBody()).toMatchObject({ driver: 'hamilton', lap: 12 })

  live.endReplay()

  await expect(page.getByText(/LIVE · Lap/)).toHaveCount(0, { timeout: 15_000 })
  await expect(page.getByText('Dry scenario')).toBeVisible()
  await expect(lapInput).toBeEnabled()

  await lapInput.fill('7')
  await panel.getByRole('button', { name: 'Explain penalty' }).click()

  await expect(tree).toBeVisible()
  expect(live.lastPenaltyBody()).toMatchObject({ driver: 'hamilton', lap: 7 })
})
