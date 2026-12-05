import { expect, test } from '@playwright/test'

test('scenario selection persists across navigation and reload', async ({ page }) => {
  await page.goto('/')

  const scenarioSelect = page.getByRole('combobox', { name: /Race scenario/ })
  await expect(scenarioSelect).toContainText('Dry')

  const wetDriversRequest = page.waitForRequest((request) => {
    if (!request.url().includes('/api/v1/drivers')) {
      return false
    }

    return new URL(request.url()).searchParams.get('scenario') === 'wet'
  })

  await scenarioSelect.click()
  await page.getByRole('option', { name: 'Wet' }).click()
  await expect(scenarioSelect).toContainText('Wet')
  await wetDriversRequest
  await expect(page.getByText('Wet scenario')).toBeVisible()

  await page.getByRole('link', { name: 'Legality' }).click()
  await expect(page).toHaveURL(/\/legality$/)
  await expect(page.getByText('Wet scenario')).toBeVisible()

  await page.getByLabel('Driver', { exact: true }).selectOption('leclerc')
  await page.getByLabel('Lap', { exact: true }).fill('3')

  const checkRequest = page.waitForRequest((request) => {
    if (!request.url().includes('/api/v1/legality/check')) {
      return false
    }

    return new URL(request.url()).searchParams.get('scenario') === 'wet'
  })

  await page.getByRole('button', { name: 'Check legality' }).click()
  await checkRequest
  await expect(page.getByRole('heading', { name: /^(Legal|Not legal)$/, level: 2 })).toBeVisible()

  await page.reload()
  await expect(page.getByRole('combobox', { name: /Race scenario/ })).toContainText('Wet')
  await expect(page.getByText('Wet scenario')).toBeVisible()
})
