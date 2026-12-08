import { render, screen } from '@testing-library/react'
import axe from 'axe-core'
import { http, HttpResponse } from 'msw'
import { describe, expect, it } from 'vitest'
import { useLocation } from 'react-router-dom'

import { AppRoutes } from '@/app/router'
import { ThemeProvider } from '@/app/theme-provider'
import { server } from './msw-server'
import { renderApp } from './render-app'
import { createTestWrapper } from './utils'

const raceDependentPaths = [
  { name: 'race', path: '/race' },
  { name: 'legality', path: '/legality' },
  { name: 'live', path: '/live' },
  { name: 'strategy', path: '/strategy' },
  { name: 'explain', path: '/explain' },
]

const axeOptions = {
  rules: {
    'color-contrast': { enabled: false },
    'label-content-name-mismatch': { enabled: false },
  },
}

function LocationProbe() {
  const location = useLocation()

  return <output data-testid="location">{`${location.pathname}${location.search}`}</output>
}

function formatViolations(violations: axe.Result[]) {
  return violations.map((violation) => ({
    id: violation.id,
    impact: violation.impact,
    help: violation.help,
    targets: violation.nodes.map((node) => node.target.join(' ')),
  }))
}

describe('race context empty states', () => {
  it.each(raceDependentPaths)(
    '$name shows an accessible empty state without context',
    async ({ path }) => {
      renderApp(path)

      expect(
        await screen.findByRole('heading', { name: 'Pick a race in the calendar' }),
      ).toBeInTheDocument()
      expect(screen.getByRole('link', { name: 'Go to calendar' })).toHaveAttribute(
        'href',
        '/calendar',
      )

      const results = await axe.run(document, axeOptions)
      expect(formatViolations(results.violations)).toEqual([])
    },
  )

  it('redirects / to the calendar when no race is selected', async () => {
    renderApp('/')

    expect(await screen.findByRole('heading', { name: 'Calendar', level: 1 })).toBeInTheDocument()
  })

  it('redirects / to /race while preserving race context', async () => {
    server.use(http.get('*/api/v1/drivers', () => HttpResponse.json({ drivers: [] })))

    render(
      <ThemeProvider>
        <AppRoutes />
        <LocationProbe />
      </ThemeProvider>,
      { wrapper: createTestWrapper(['/?season=2024&round=16']) },
    )

    expect(await screen.findByRole('heading', { name: 'Race', level: 1 })).toBeInTheDocument()
    expect(screen.getByTestId('location')).toHaveTextContent('/race?season=2024&round=16')
  })
})
