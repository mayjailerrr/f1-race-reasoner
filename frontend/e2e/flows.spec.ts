import { expect, test, type Page } from '@playwright/test'

import { seasonCalendarResponse, seasonsResponse } from './catalogue-fixtures'
import { constructorStandingsResponse, driverStandingsResponse } from './championship-fixtures'

type ProofNodeJson = {
  kind: string
  children?: ProofNodeJson[]
  count?: number
  list?: string[]
}

function findFindallNode(node: ProofNodeJson | null | undefined): ProofNodeJson | undefined {
  if (!node) {
    return undefined
  }
  if (node.kind === 'findall') {
    return node
  }
  for (const child of node.children ?? []) {
    const match = findFindallNode(child)
    if (match) {
      return match
    }
  }
  return undefined
}

async function mockCatalogue(page: Page) {
  await page.route('**/api/v1/calendar/2024', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify(seasonCalendarResponse),
    }),
  )
}

async function mockChampionship(page: Page) {
  await page.route('**/api/v1/seasons', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify(seasonsResponse),
    }),
  )
  await page.route('**/api/v1/calendar/2024', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify(seasonCalendarResponse),
    }),
  )
  await page.route('**/api/v1/standings/drivers**', (route) => {
    const round = Number(new URL(route.request().url()).searchParams.get('round'))
    return route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ ...driverStandingsResponse, round }),
    })
  })
  await page.route('**/api/v1/standings/constructors**', (route) => {
    const round = Number(new URL(route.request().url()).searchParams.get('round'))
    return route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ ...constructorStandingsResponse, round }),
    })
  })
}

test.describe('F1 RaceReasoner flows', () => {
  test('flow 1: loads drivers and shows laps for a selected driver', async ({ page }) => {
    await mockCatalogue(page)
    await page.goto('/?season=2024&round=16')

    await expect(page).toHaveURL(/\/race\?season=2024&round=16/)
    await expect(page.getByRole('heading', { name: 'Race', level: 1 })).toBeVisible()
    await expect(page.getByRole('heading', { name: 'Drivers', level: 2 })).toBeVisible()

    await page.getByRole('link', { name: /Leclerc/ }).click()

    await expect(page).toHaveURL(/driver=leclerc/)
    await expect(page.getByRole('heading', { name: /Leclerc/, level: 2 })).toBeVisible()

    const lapsSection = page.getByRole('region', { name: 'Lap times' })
    await expect(lapsSection).toBeVisible()
    await expect(lapsSection.getByRole('table')).toBeVisible()
    await expect(lapsSection.getByRole('row').nth(1)).toBeVisible()
  })

  test('flow 2: reports an illegal lap and track limits violation', async ({ page }) => {
    await page.goto('/legality?season=2024&round=16')

    await expect(page.getByRole('heading', { name: 'Legality', level: 1 })).toBeVisible()

    await page.getByLabel('Driver', { exact: true }).selectOption('leclerc')
    await page.getByLabel('Lap', { exact: true }).fill('3')
    await page.getByRole('button', { name: 'Check legality' }).click()

    await expect(
      page.getByRole('heading', { name: 'Not legal', level: 2, exact: true }),
    ).toBeVisible()
    await expect(page.getByRole('list', { name: 'Violations' })).toContainText('track_limits')
  })

  test('flow 3: shows legal strategies and the best strategy panel', async ({ page }) => {
    await page.goto('/strategy?season=2024&round=16')

    await expect(page.getByRole('heading', { name: 'Strategy', level: 1 })).toBeVisible()
    await page.getByLabel('Driver', { exact: true }).selectOption('leclerc')

    await expect(page.getByRole('heading', { name: 'Legal strategies', level: 2 })).toBeVisible()
    await expect(page.getByText(/^\d+ strategies$/)).toBeVisible()

    const table = page.getByRole('table')
    await expect(table.getByRole('row').nth(1)).toBeVisible()

    const bestStrategy = page.getByRole('region', { name: 'Best legal strategy' })
    await expect(bestStrategy).toBeVisible()
    await expect(bestStrategy).toContainText(/\d+:\d{2}\.\d/)
  })

  test('flow 4: shows a non-empty penalty proof tree', async ({ page }) => {
    await page.goto('/explain?season=2024&round=16')
    await page.getByRole('tab', { name: 'Penalty' }).click()

    const panel = page.getByRole('tabpanel')
    await expect(panel.getByRole('button', { name: 'Explain penalty' })).toBeVisible()

    await panel.getByLabel('Driver', { exact: true }).selectOption('hamilton')
    await panel.getByLabel('Lap', { exact: true }).fill('7')
    await panel.getByRole('button', { name: 'Explain penalty' }).click()

    const tree = panel.getByRole('tree', { name: 'Penalty proof tree' })
    await expect(tree).toBeVisible()
    await expect(tree.getByRole('treeitem').first()).toBeVisible()
    await expect(tree).toContainText('hamilton')
  })

  test('flow 6: renders the 24-race calendar and championship standings', async ({ page }) => {
    await mockChampionship(page)

    await page.goto('/calendar')
    await expect(page.getByRole('heading', { name: 'Calendar', level: 1 })).toBeVisible()
    await expect(
      page.getByRole('navigation', { name: 'Primary' }).getByRole('link', { name: 'Calendar' }),
    ).toBeVisible()
    await expect(page.getByRole('combobox', { name: 'Season' })).toHaveValue('2024')

    const calendar = page.getByRole('list', { name: 'Race calendar' })
    await expect(calendar.getByRole('listitem')).toHaveCount(24)
    await expect(calendar.getByRole('listitem').first()).toContainText('Round 1')
    await expect(calendar.getByRole('listitem').first()).toContainText('Bahrain Grand Prix')
    await expect(calendar.getByRole('listitem').last()).toContainText('Round 24')
    await expect(calendar.getByRole('listitem').last()).toContainText('Abu Dhabi Grand Prix')
    await expect(calendar.getByText('Sprint').first()).toBeVisible()

    await page.goto('/standings?season=2024&round=16')

    const drivers = page.getByRole('table', { name: 'Driver standings' })
    await expect(drivers.getByRole('row')).toHaveCount(21)
    await expect(drivers.getByRole('columnheader', { name: 'Podiums' })).toBeVisible()
    await expect(drivers.getByRole('row').nth(1)).toContainText('Verstappen')
    await expect(drivers.getByRole('row').nth(1)).toContainText('300')
    await expect(drivers.getByRole('row').last()).toContainText('Bottas')
    await expect(drivers.getByRole('row').last()).toContainText('72')
    await expect(page.getByRole('slider', { name: 'Round' })).toHaveValue('16')

    await expect(page.getByRole('figure', { name: /top five drivers/ })).toBeVisible()

    await page.getByRole('tab', { name: 'Constructors' }).click()

    const constructors = page.getByRole('table', { name: 'Constructor standings' })
    await expect(constructors.getByRole('row')).toHaveCount(11)
    await expect(constructors.getByRole('columnheader', { name: 'Podiums' })).toBeVisible()
    await expect(constructors.getByRole('row').nth(1)).toContainText('Red Bull Racing')
    await expect(constructors.getByRole('row').nth(1)).toContainText('420')

    await page.getByRole('button', { name: 'Constructors' }).click()
    await expect(page.getByRole('figure', { name: /top five constructors/ })).toBeVisible()
  })

  test('flow 7: exposes the best-strategy findall proof through the API', async ({ request }) => {
    const response = await request.post('/api/v1/explain/best-strategy', {
      data: { driver: 'verstappen' },
    })
    expect(response.ok()).toBeTruthy()

    const body = (await response.json()) as { proofTree?: ProofNodeJson | null }
    const findall = findFindallNode(body.proofTree)
    expect(findall).toBeDefined()
    expect(findall?.count).toBe(30)
    expect(findall?.list).toHaveLength(10)
  })

  test('flow 8: shows empty states for race-dependent deep links', async ({ page }) => {
    await page.goto('/strategy')

    await expect(
      page.getByRole('heading', { name: 'Pick a race in the calendar', level: 1 }),
    ).toBeVisible()
    await expect(page.getByRole('link', { name: 'Go to calendar' })).toBeVisible()

    await page.goto('/live')

    await expect(
      page.getByRole('heading', { name: 'Pick a race in the calendar', level: 1 }),
    ).toBeVisible()

    await page.goto('/standings')
    await expect(
      page.getByRole('heading', { name: 'Pick a race in the calendar', level: 1 }),
    ).toBeVisible()
    await page.getByRole('link', { name: 'Go to calendar' }).click()

    await expect(page).toHaveURL(/\/calendar$/)
    await expect(page.getByRole('heading', { name: 'Calendar', level: 1 })).toBeVisible()
  })

  test('flow 5: shows the honest no_proof message', async ({ page }) => {
    await page.goto('/explain?season=2024&round=16')
    await page.getByRole('tab', { name: 'Penalty' }).click()

    const panel = page.getByRole('tabpanel')
    await expect(panel.getByRole('button', { name: 'Explain penalty' })).toBeVisible()

    await panel.getByLabel('Driver', { exact: true }).selectOption('leclerc')
    await panel.getByLabel('Lap', { exact: true }).fill('32')
    await panel.getByRole('button', { name: 'Explain penalty' }).click()

    await expect(
      panel.getByRole('heading', { name: 'No proof found: the goal is not provable' }),
    ).toBeVisible()
    await expect(panel.getByText('reason: no_proof', { exact: true })).toBeVisible()
    await expect(panel.getByRole('tree')).toHaveCount(0)
  })
})
