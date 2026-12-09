import { execFileSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'

import { expect, test } from '@playwright/test'

const repoRoot = fileURLToPath(new URL('../..', import.meta.url))
const replayURL = 'http://localhost:13001/live'

const replayEnv = {
  ...process.env,
  REPLAY_RACE: 'replay_2024_monza',
  REPLAY_SPEED: '100',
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

test.describe('replay controls', () => {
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

  test('pauses and resumes the replay stream', async ({ page }) => {
    await page.goto(replayURL)

    const status = page.getByRole('status', { name: 'Replay status' })
    const table = page.getByRole('table', { name: 'Timing board' })
    const overlay = page.getByTestId('timing-board-paused-overlay')

    await expect(status).toHaveText('LIVE')
    await expect(table).toBeVisible({ timeout: 30_000 })
    await expect(table.getByText(/^L\d+$/).first()).toBeVisible({ timeout: 30_000 })

    await page.getByRole('button', { name: 'Pause' }).click()

    await expect(status).toHaveText('PAUSED')
    await expect(overlay).toBeVisible()

    await page.waitForTimeout(800)
    const pausedBoard = await table.innerText()

    await page.waitForTimeout(2_500)
    expect(await table.innerText()).toBe(pausedBoard)

    await page.getByRole('button', { name: 'Play' }).click()

    await expect(status).toHaveText('LIVE')
    await expect(overlay).toHaveCount(0)
    await expect.poll(async () => table.innerText(), { timeout: 15_000 }).not.toBe(pausedBoard)
  })
})
