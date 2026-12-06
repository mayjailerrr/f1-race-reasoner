import axe from 'axe-core'
import { http, HttpResponse } from 'msw'
import { beforeEach, describe, expect, it } from 'vitest'
import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

import { server } from './msw-server'
import { renderApp } from './render-app'

const drivers = [
  { driver: 'leclerc', team: 'ferrari', totalTime: 1479.7 },
  { driver: 'verstappen', team: 'red_bull', totalTime: 1473.5 },
]

const strategies = [
  { strategy: ['soft', 'medium'], pitStops: 1, totalTime: 1471.2 },
  { strategy: ['medium', 'hard'], pitStops: 1, totalTime: 1473.5 },
]

const legalityProof = {
  goal: 'fully_legal_lap(leclerc,1)',
  kind: 'rule',
  children: [
    {
      goal: 'current_tyre(leclerc,1,medium)',
      kind: 'fact',
      children: [],
    },
  ],
}

const legalityProofV2 = {
  originalGoal: 'fully_legal_lap(leclerc,A)',
  boundGoal: 'fully_legal_lap(leclerc,1)',
  bindings: { A: 1 },
  kind: 'rule',
  children: [
    {
      originalGoal: '\\+illegal_action(leclerc,A,B)',
      boundGoal: '\\+illegal_action(leclerc,1,sc)',
      bindings: { A: 1, B: 'sc' },
      kind: 'neg',
      reason: 'all_failed',
      children: [],
    },
  ],
}

const axeOptions = {
  rules: {
    'color-contrast': { enabled: false },
    'label-content-name-mismatch': { enabled: false },
  },
}

const pages = [
  {
    name: 'race',
    path: '/',
    ready: () => screen.findByRole('link', { name: /Leclerc/ }),
  },
  {
    name: 'legality',
    path: '/legality',
    ready: () => screen.findByRole('option', { name: 'Leclerc' }),
  },
  {
    name: 'strategy',
    path: '/strategy',
    ready: () => screen.findByRole('button', { name: 'Select Soft → Medium' }),
  },
  {
    name: 'explain',
    path: '/explain',
    ready: () => screen.findByRole('option', { name: 'Leclerc' }),
  },
  {
    name: 'live',
    path: '/live',
    ready: () => screen.findByText('Live timing is offline'),
  },
]

function formatViolations(violations: axe.Result[]) {
  return violations.map((violation) => ({
    id: violation.id,
    impact: violation.impact,
    help: violation.help,
    targets: violation.nodes.map((node) => node.target.join(' ')),
  }))
}

describe('page accessibility', () => {
  beforeEach(() => {
    server.use(
      http.get('*/api/v1/drivers', () => HttpResponse.json({ drivers })),
      http.post('*/api/v1/strategy/legal', () =>
        HttpResponse.json({
          strategies,
          page: 1,
          pageSize: 20,
          total: strategies.length,
          totalPages: 1,
        }),
      ),
      http.post('*/api/v1/strategy/best', () =>
        HttpResponse.json({
          strategy: strategies[0]!.strategy,
          time: strategies[0]!.totalTime,
        }),
      ),
    )
  })

  it.each(pages)('$name has no axe violations', async ({ path, ready }) => {
    renderApp(path)

    await ready()

    const results = await axe.run(document, axeOptions)

    expect(formatViolations(results.violations)).toEqual([])
  })

  it('explain v2 has no axe violations with substitutions and negation reasons', async () => {
    server.use(http.post('*/api/v1/explain/v2/legality', () => HttpResponse.json(legalityProofV2)))
    const user = userEvent.setup()
    renderApp('/explain?version=v2')

    const panel = screen.getByRole('tabpanel')
    await screen.findByRole('option', { name: 'Leclerc' })
    await user.selectOptions(within(panel).getByLabelText('Driver'), 'leclerc')
    await user.type(within(panel).getByLabelText('Lap'), '1')
    await user.click(within(panel).getByRole('button', { name: 'Explain legality' }))
    await within(panel).findByRole('tree', { name: 'Legality proof tree' })
    expect(within(panel).getByText('all clauses failed')).toBeInTheDocument()

    const results = await axe.run(document, axeOptions)

    expect(formatViolations(results.violations)).toEqual([])
  })

  it('explain has no axe violations while showing a proof tree', async () => {
    server.use(
      http.post('*/api/v1/explain/legality', () => HttpResponse.json({ proofTree: legalityProof })),
    )
    const user = userEvent.setup()
    renderApp('/explain')

    const panel = screen.getByRole('tabpanel')
    await screen.findByRole('option', { name: 'Leclerc' })
    await user.selectOptions(within(panel).getByLabelText('Driver'), 'leclerc')
    await user.type(within(panel).getByLabelText('Lap'), '1')
    await user.click(within(panel).getByRole('button', { name: 'Explain legality' }))
    await within(panel).findByRole('tree', { name: 'Legality proof tree' })

    const results = await axe.run(document, axeOptions)

    expect(formatViolations(results.violations)).toEqual([])
  })
})
