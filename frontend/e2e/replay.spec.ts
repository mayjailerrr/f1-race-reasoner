import { execFileSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'

import { expect, test } from '@playwright/test'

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
})
