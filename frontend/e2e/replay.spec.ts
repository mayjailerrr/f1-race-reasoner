import { execFileSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'

import { expect, test } from '@playwright/test'

import { seasonCalendarResponse } from './catalogue-fixtures'

const repoRoot = fileURLToPath(new URL('../..', import.meta.url))
const replayURL = 'http://localhost:13001/live'

const replayEnv = {
  ...process.env,
  REPLAY_RACE: 'replay_2024_monza',
  REPLAY_SPEED: '20',
  REPLAY_BACKEND_PORT: '18081',
  REPLAY_FRONTEND_PORT: '13001',
  REPLAY_FRONTEND_ORIGIN: 'http://localhost:13001',
}

function compose(args: string[]) {
  execFileSync('docker', ['compose', '-f', 'docker-compose.replay.yml', ...args], {
    cwd: repoRoot,
    env: replayEnv,
    stdio: 'inherit',
    timeout: 300_000,
  })
}

test.describe('replay mode', () => {
  test.describe.configure({ timeout: 300_000 })

  test.beforeAll(() => {
    compose(['up', '--build', '-d', '--wait', 'backend', 'frontend'])
    compose(['up', '-d', 'replay'])
  })

  test.afterAll(() => {
    try {
      compose(['down', '-v', '--remove-orphans'])
    } catch {
      // Teardown must not mask a test failure.
    }
  })

  test('streams the Monza replay to the chequered flag', async ({ page }) => {
    await page.goto(replayURL)

    await expect(page.getByRole('heading', { name: 'Live timing', level: 1 })).toBeVisible()
    await expect(page.getByRole('table', { name: 'Timing board' })).toBeVisible({
      timeout: 30_000,
    })
    await expect(page.getByText('L15').first()).toBeVisible({ timeout: 120_000 })
    await expect(page.getByText('SESSION FINISHED')).toBeVisible({ timeout: 120_000 })
  })

  test('shows the circuit map and the replay lap chart', async ({ page }) => {
    await page.route('**/api/v1/calendar/2024', (route) =>
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(seasonCalendarResponse),
      }),
    )
    await page.goto(replayURL)

    await expect(page.getByRole('region', { name: 'Circuit map' })).toBeVisible()
    await expect(page.getByTestId('circuit-driver-dot').first()).toBeVisible({
      timeout: 30_000,
    })

    await page.goto('http://localhost:13001/?season=2024&round=16')

    await expect(page.getByText(/Replay · Monza/)).toBeVisible({ timeout: 30_000 })
    await expect(page.getByRole('heading', { name: 'Replay lap chart' })).toBeVisible()
    await expect(
      page.getByRole('figure', { name: /Position by lap chart for the top five drivers/ }),
    ).toBeVisible({ timeout: 30_000 })
  })
})
