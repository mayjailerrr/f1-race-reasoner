import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { server } from '@/test/msw-server'
import { createTestWrapper } from '@/test/utils'
import { ExplainPage } from './ExplainPage'

const drivers = [
  { driver: 'verstappen', team: 'red_bull', totalTime: 1470.7 },
  { driver: 'hamilton', team: 'mercedes', totalTime: 1477.2 },
  { driver: 'leclerc', team: 'ferrari', totalTime: 1479.7 },
]

let driversRequestUrl = ''

const legalityProof = {
  goal: 'fully_legal_lap(verstappen,1)',
  kind: 'rule',
  children: [
    {
      goal: 'current_tyre(verstappen,1,medium)',
      kind: 'fact',
      children: [],
    },
  ],
}

const legalityProofV2 = {
  originalGoal: 'fully_legal_lap(verstappen,A)',
  boundGoal: 'fully_legal_lap(verstappen,1)',
  bindings: { A: 1 },
  kind: 'rule',
  children: [
    {
      originalGoal: '\\+illegal_action(verstappen,A,B)',
      boundGoal: '\\+illegal_action(verstappen,1,sc)',
      bindings: { A: 1, B: 'sc' },
      kind: 'neg',
      reason: 'all_failed',
      children: [],
    },
  ],
}

const penaltyProof = {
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

const strategyProof = {
  goal: 'legal_strategy(leclerc,[soft,hard])',
  kind: 'rule',
  children: [
    {
      goal: 'stint_length(soft,1)',
      kind: 'fact',
      children: [],
    },
  ],
}

function renderPage(initialPath = '/explain') {
  const path = `${initialPath}${initialPath.includes('?') ? '&' : '?'}season=2024&round=16`
  return render(<ExplainPage />, { wrapper: createTestWrapper([path]) })
}

async function selectDriver(
  panel: HTMLElement,
  user: ReturnType<typeof userEvent.setup>,
  driver: string,
) {
  await within(panel).findByRole('option', {
    name: driver === 'verstappen' ? 'Verstappen' : driver === 'hamilton' ? 'Hamilton' : 'Leclerc',
  })
  await user.selectOptions(within(panel).getByLabelText('Driver'), driver)
}

describe('ExplainPage', () => {
  beforeEach(() => {
    driversRequestUrl = ''
    server.use(
      http.get('*/api/v1/drivers', ({ request }) => {
        driversRequestUrl = request.url
        return HttpResponse.json({ drivers })
      }),
    )
  })

  it('renders the empty state without a selected race', () => {
    render(<ExplainPage />, { wrapper: createTestWrapper(['/explain']) })

    expect(screen.getByRole('heading', { name: 'Pick a race in the calendar' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Browse calendar' })).toHaveAttribute(
      'href',
      '/calendar',
    )
  })

  it('switches between legality, penalty, and strategy tabs', async () => {
    const user = userEvent.setup()
    renderPage()

    expect(await screen.findByRole('button', { name: 'Explain legality' })).toBeInTheDocument()
    expect(driversRequestUrl).toContain('season=2024')
    expect(driversRequestUrl).toContain('round=16')

    await user.click(screen.getByRole('tab', { name: 'Penalty' }))
    expect(await screen.findByRole('button', { name: 'Explain penalty' })).toBeInTheDocument()

    await user.click(screen.getByRole('tab', { name: 'Strategy' }))
    expect(await screen.findByRole('button', { name: 'Explain strategy' })).toBeInTheDocument()

    await user.click(screen.getByRole('tab', { name: 'Legality' }))
    expect(await screen.findByRole('button', { name: 'Explain legality' })).toBeInTheDocument()
  })

  it('renders a legality proof tree on success', async () => {
    const user = userEvent.setup()
    server.use(
      http.post('*/api/v1/explain/legality', () => HttpResponse.json({ proofTree: legalityProof })),
    )
    renderPage()

    const panel = screen.getByRole('tabpanel')
    await selectDriver(panel, user, 'verstappen')
    await user.type(within(panel).getByLabelText('Lap'), '1')
    await user.click(within(panel).getByRole('button', { name: 'Explain legality' }))

    const tree = await within(panel).findByRole('tree', { name: 'Legality proof tree' })
    expect(within(tree).getAllByText(/fully_legal_lap/).length).toBeGreaterThan(0)
  })

  it('switches to the v2 proof tree and renders substitutions', async () => {
    const user = userEvent.setup()
    server.use(http.post('*/api/v1/explain/v2/legality', () => HttpResponse.json(legalityProofV2)))
    renderPage('/explain?version=v2')

    const panel = screen.getByRole('tabpanel')
    await selectDriver(panel, user, 'verstappen')
    await user.type(within(panel).getByLabelText('Lap'), '1')
    await user.click(within(panel).getByRole('button', { name: 'Explain legality' }))

    const tree = await within(panel).findByRole('tree', { name: 'Legality proof tree' })
    expect(within(tree).getByText('fully_legal_lap(verstappen,A)')).toBeInTheDocument()
    expect(within(tree).getByText('fully_legal_lap(verstappen,1)')).toBeInTheDocument()
    expect(within(tree).getAllByText('A').length).toBeGreaterThan(0)
    expect(within(tree).getByText('all clauses failed')).toBeInTheDocument()
  })

  it('updates the visible version switch and query parameter', async () => {
    const user = userEvent.setup()
    renderPage('/explain')

    const v2Button = screen.getByRole('button', { name: 'v2' })
    expect(v2Button).toHaveAttribute('aria-pressed', 'false')

    await user.click(v2Button)

    expect(v2Button).toHaveAttribute('aria-pressed', 'true')
    expect(
      screen.getByText('Original goals, substitutions, and negation reasons.'),
    ).toBeInTheDocument()
  })

  it('refetches the active version when switching after a result', async () => {
    const user = userEvent.setup()
    server.use(
      http.post('*/api/v1/explain/legality', () => HttpResponse.json({ proofTree: legalityProof })),
      http.post('*/api/v1/explain/v2/legality', () => HttpResponse.json(legalityProofV2)),
    )
    renderPage('/explain')

    const panel = screen.getByRole('tabpanel')
    await selectDriver(panel, user, 'verstappen')
    await user.type(within(panel).getByLabelText('Lap'), '1')
    await user.click(within(panel).getByRole('button', { name: 'Explain legality' }))
    await within(panel).findByRole('tree', { name: 'Legality proof tree' })

    await user.click(screen.getByRole('button', { name: 'v2' }))

    const tree = await within(panel).findByRole('tree', { name: 'Legality proof tree' })
    expect(within(tree).getByText('all clauses failed')).toBeInTheDocument()
  })

  it('renders a penalty proof tree on success', async () => {
    const user = userEvent.setup()
    server.use(
      http.post('*/api/v1/explain/penalty', () => HttpResponse.json({ proofTree: penaltyProof })),
    )
    renderPage()

    await user.click(screen.getByRole('tab', { name: 'Penalty' }))
    const panel = await screen.findByRole('tabpanel')
    await selectDriver(panel, user, 'hamilton')
    await user.type(within(panel).getByLabelText('Lap'), '7')
    await user.click(within(panel).getByRole('button', { name: 'Explain penalty' }))

    expect(await within(panel).findByText('Drive-through penalty')).toBeInTheDocument()
    const tree = await within(panel).findByRole('tree', { name: 'Penalty proof tree' })
    expect(within(tree).getAllByText(/penalty\(hamilton,7,drive_through\)/).length).toBeGreaterThan(
      0,
    )
  })

  it('shows the no-proof message when a penalty is not provable', async () => {
    const user = userEvent.setup()
    server.use(
      http.post('*/api/v1/explain/penalty', () =>
        HttpResponse.json({ proofTree: null, reason: 'no_proof' }),
      ),
    )
    renderPage()

    await user.click(screen.getByRole('tab', { name: 'Penalty' }))
    const panel = await screen.findByRole('tabpanel')
    await selectDriver(panel, user, 'leclerc')
    await user.type(within(panel).getByLabelText('Lap'), '32')
    await user.click(within(panel).getByRole('button', { name: 'Explain penalty' }))

    expect(
      await within(panel).findByText('No proof found: the goal is not provable'),
    ).toBeInTheDocument()
    expect(within(panel).getByText('reason: no_proof')).toBeInTheDocument()
    expect(within(panel).queryByRole('tree')).not.toBeInTheDocument()
  })

  it('renders a strategy proof tree on success', async () => {
    const user = userEvent.setup()
    server.use(
      http.post('*/api/v1/explain/strategy', () => HttpResponse.json({ proofTree: strategyProof })),
    )
    renderPage()

    await user.click(screen.getByRole('tab', { name: 'Strategy' }))
    const panel = await screen.findByRole('tabpanel')
    await selectDriver(panel, user, 'leclerc')
    await user.click(within(panel).getByRole('button', { name: 'Explain strategy' }))

    const tree = await within(panel).findByRole('tree', { name: 'Strategy proof tree' })
    expect(within(tree).getAllByText(/legal_strategy\(leclerc/).length).toBeGreaterThan(0)
    expect(within(panel).getByText(/strategy_time\/3/)).toBeInTheDocument()
  })

  it('shows the not-explainable reason for opaque strategy helpers', async () => {
    const user = userEvent.setup()
    server.use(
      http.post('*/api/v1/explain/strategy', () =>
        HttpResponse.json({ proofTree: null, reason: 'not_explainable' }),
      ),
    )
    renderPage()

    await user.click(screen.getByRole('tab', { name: 'Strategy' }))
    const panel = await screen.findByRole('tabpanel')
    await selectDriver(panel, user, 'leclerc')
    await user.click(within(panel).getByRole('button', { name: 'Explain strategy' }))

    expect(await within(panel).findByText('Proof not explainable')).toBeInTheDocument()
    expect(within(panel).getByText('reason: not_explainable')).toBeInTheDocument()
    expect(within(panel).queryByRole('tree')).not.toBeInTheDocument()
  })

  it('exports the proof tree as a non-empty Markdown Blob', async () => {
    const user = userEvent.setup()
    const createObjectURL = vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:mock')
    const revokeObjectURL = vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {})
    const anchorClick = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})

    server.use(
      http.post('*/api/v1/explain/legality', () => HttpResponse.json({ proofTree: legalityProof })),
    )
    renderPage()

    const panel = screen.getByRole('tabpanel')
    await selectDriver(panel, user, 'verstappen')
    await user.type(within(panel).getByLabelText('Lap'), '1')
    await user.click(within(panel).getByRole('button', { name: 'Explain legality' }))
    await within(panel).findByRole('tree', { name: 'Legality proof tree' })

    await user.click(within(panel).getByRole('button', { name: 'Export as Markdown' }))

    expect(createObjectURL).toHaveBeenCalledTimes(1)
    const blob = createObjectURL.mock.calls[0]?.[0] as Blob
    expect(blob).toBeInstanceOf(Blob)
    expect(blob.size).toBeGreaterThan(0)
    expect(blob.type).toContain('text/markdown')
    expect(revokeObjectURL).toHaveBeenCalledWith('blob:mock')
    expect(anchorClick).toHaveBeenCalled()

    anchorClick.mockRestore()
    createObjectURL.mockRestore()
    revokeObjectURL.mockRestore()
  })
})
