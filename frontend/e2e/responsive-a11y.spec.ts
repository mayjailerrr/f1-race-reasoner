import { expect, test, type Page } from '@playwright/test'

import { seasonCalendarResponse, seasonsResponse } from './catalogue-fixtures'
import { constructorStandingsResponse, driverStandingsResponse } from './championship-fixtures'

const pages = [
  {
    name: 'race',
    path: '/?season=2024&round=16',
    ready: async (page: Page) => {
      await expect(page.getByRole('link', { name: /Leclerc/ })).toBeVisible()
    },
  },
  {
    name: 'calendar',
    path: '/calendar',
    ready: async (page: Page) => {
      await expect(
        page.getByRole('list', { name: 'Race calendar' }).getByRole('listitem'),
      ).toHaveCount(24)
    },
  },
  {
    name: 'standings',
    path: '/standings?season=2024&round=16',
    ready: async (page: Page) => {
      await expect(
        page.getByRole('table', { name: 'Driver standings' }).getByRole('row'),
      ).toHaveCount(21)
      await expect(page.getByRole('figure', { name: /top five drivers/ })).toBeVisible()
    },
  },
  {
    name: 'legality',
    path: '/legality?season=2024&round=16',
    ready: async (page: Page) => {
      await expect(page.getByLabel('Driver', { exact: true }).locator('option')).not.toHaveCount(0)
    },
  },
  {
    name: 'live',
    path: '/live?season=2024&round=16',
    ready: async (page: Page) => {
      await expect(page.getByRole('heading', { name: 'Live timing', level: 1 })).toBeVisible()
    },
  },
  {
    name: 'strategy',
    path: '/strategy?season=2024&round=16',
    ready: async (page: Page) => {
      await expect(page.getByRole('heading', { name: 'Legal strategies', level: 2 })).toBeVisible()
      await expect(page.getByRole('table').getByRole('row').nth(1)).toBeVisible()
      await expect(page.getByRole('region', { name: 'Best legal strategy' })).toContainText(
        /\d+:\d{2}\.\d/,
      )
    },
  },
  {
    name: 'explain',
    path: '/explain?season=2024&round=16',
    ready: async (page: Page) => {
      await expect(page.getByLabel('Driver', { exact: true }).locator('option')).not.toHaveCount(0)
    },
  },
]

const viewports = [
  { width: 375, height: 812 },
  { width: 768, height: 1024 },
  { width: 1280, height: 800 },
]

async function prepare(page: Page, path: string) {
  if (path.includes('season=2024')) {
    await page.route('**/api/v1/calendar/2024', (route) =>
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(seasonCalendarResponse),
      }),
    )
  }
  if (path === '/calendar') {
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
  }
  if (path.includes('/standings')) {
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

  await page.goto(path)
  await page.evaluate(() => document.fonts.ready)
}

async function assertNoHorizontalOverflow(page: Page) {
  const viewport = await page.evaluate(() => {
    const root = document.documentElement
    return {
      clientWidth: root.clientWidth,
      documentWidth: root.scrollWidth,
      bodyWidth: document.body.scrollWidth,
    }
  })

  expect(viewport.documentWidth).toBeLessThanOrEqual(viewport.clientWidth)
  expect(viewport.bodyWidth).toBeLessThanOrEqual(viewport.clientWidth)
}

async function auditKeyboardFocus(page: Page) {
  const controls = await page.evaluate(() => {
    const selector = 'a[href], button, input, select, textarea'
    const elements = Array.from(document.querySelectorAll<HTMLElement>(selector)).filter(
      (element) => {
        if (element.matches(':disabled') || element.getAttribute('tabindex') === '-1') {
          return false
        }
        if (element instanceof HTMLInputElement && element.type === 'hidden') {
          return false
        }
        const rect = element.getBoundingClientRect()
        const style = window.getComputedStyle(element)
        return (
          rect.width > 0 &&
          rect.height > 0 &&
          style.display !== 'none' &&
          style.visibility !== 'hidden'
        )
      },
    )

    elements.forEach((element, index) => {
      element.setAttribute('data-a11y-tab-index', String(index))
    })

    return elements.map((element, index) => ({
      index,
      name:
        element.getAttribute('aria-label') ??
        element.textContent?.trim().replace(/\s+/g, ' ').slice(0, 80) ??
        element.tagName,
    }))
  })

  const seen = new Set<number>()

  for (let press = 0; press < controls.length + 4; press += 1) {
    await page.keyboard.press('Tab')

    const focused = await page.evaluate(() => {
      const element = document.activeElement as HTMLElement | null
      if (!element || element === document.body) {
        return null
      }

      const style = window.getComputedStyle(element)
      const outlineWidth = Number.parseFloat(style.outlineWidth)
      return {
        index: element.getAttribute('data-a11y-tab-index'),
        name:
          element.getAttribute('aria-label') ??
          element.textContent?.trim().replace(/\s+/g, ' ').slice(0, 80) ??
          element.tagName,
        hasVisibleFocus:
          (style.outlineStyle !== 'none' && Number.isFinite(outlineWidth) && outlineWidth > 0) ||
          style.boxShadow !== 'none',
      }
    })

    if (!focused) {
      break
    }

    expect(focused.hasVisibleFocus, `Missing focus indicator on ${focused.name}`).toBe(true)

    if (focused.index === null) {
      continue
    }

    seen.add(Number(focused.index))

    if (seen.size === controls.length) {
      break
    }
  }

  const missing = controls.filter((control) => !seen.has(control.index))
  expect(
    missing,
    `Controls not reachable by Tab: ${missing.map((control) => control.name).join(', ')}`,
  ).toEqual([])
}

test.describe('responsive layout', () => {
  for (const viewport of viewports) {
    for (const appPage of pages) {
      test(`${appPage.name} has no horizontal overflow at ${viewport.width}px`, async ({
        page,
      }) => {
        await page.setViewportSize(viewport)
        await prepare(page, appPage.path)
        await appPage.ready(page)
        await assertNoHorizontalOverflow(page)
      })
    }
  }
})

test.describe('keyboard accessibility', () => {
  for (const appPage of pages) {
    test(`${appPage.name} is fully reachable with a visible focus indicator`, async ({ page }) => {
      await page.setViewportSize({ width: 375, height: 812 })
      await prepare(page, appPage.path)
      await appPage.ready(page)
      await auditKeyboardFocus(page)
    })
  }

  test('respects reduced-motion preferences', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await prepare(page, '/legality?season=2024&round=16')

    const durations = await page.evaluate(() => {
      const element = document.createElement('div')
      element.className = 'animate-pulse transition-colors'
      document.body.append(element)

      const style = window.getComputedStyle(element)
      const toMilliseconds = (value: string) =>
        value.split(',').map((part) => {
          const trimmed = part.trim()
          const number = Number.parseFloat(trimmed)
          return trimmed.endsWith('ms') ? number : number * 1000
        })

      const result = {
        animation: toMilliseconds(style.animationDuration),
        transition: toMilliseconds(style.transitionDuration),
      }

      element.remove()
      return result
    })

    expect(Math.max(...durations.animation)).toBeLessThanOrEqual(1)
    expect(Math.max(...durations.transition)).toBeLessThanOrEqual(1)
  })
})
