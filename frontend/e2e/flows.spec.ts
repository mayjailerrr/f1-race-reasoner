import { expect, test } from '@playwright/test'

test.describe('F1 RaceReasoner flows', () => {
  test('flow 1: loads drivers and shows laps for a selected driver', async ({ page }) => {
    await page.goto('/')

    await expect(page.getByRole('heading', { name: 'Race', level: 1 })).toBeVisible()
    await expect(page.getByRole('heading', { name: 'Drivers', level: 2 })).toBeVisible()

    await page.getByRole('link', { name: 'Leclerc', exact: true }).click()

    await expect(page).toHaveURL(/\?driver=leclerc$/)
    await expect(
      page.getByRole('heading', { name: 'Leclerc', level: 2, exact: true }),
    ).toBeVisible()

    const lapsSection = page.getByRole('region', { name: 'Lap times' })
    await expect(lapsSection).toBeVisible()
    await expect(lapsSection.getByRole('table')).toBeVisible()
    await expect(lapsSection.getByRole('row').nth(1)).toBeVisible()
  })

  test('flow 2: reports an illegal lap and track limits violation', async ({ page }) => {
    await page.goto('/legality')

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
    await page.goto('/strategy')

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
    await page.goto('/explain')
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

  test('flow 5: shows the honest no_proof message', async ({ page }) => {
    await page.goto('/explain')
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
