import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'

import { ProofTree } from './ProofTree'
import type { ProofNode, ProofNodeV2 } from './hooks'

const proofTree: ProofNode = {
  goal: 'penalty(hamilton,7,drive_through)',
  kind: 'rule',
  cutApplied: true,
  children: [
    {
      goal: 'illegal_overtake(hamilton,piastri,7),\\+track_limits(hamilton,7)',
      kind: 'conjunction',
      children: [
        {
          goal: 'illegal_overtake(hamilton,piastri,7)',
          kind: 'rule',
          cutApplied: false,
          children: [
            {
              goal: 'event(7,overtake,hamilton,overtook(piastri))',
              kind: 'fact',
              children: [],
            },
          ],
        },
        { goal: '\\+track_limits(hamilton,7)', kind: 'negation', children: [] },
      ],
    },
  ],
}

const builtinProofTree: ProofNode = {
  goal: 'atom(leclerc)',
  kind: 'builtin',
  children: [],
}

const findallProofTree: ProofNode = {
  goal: 'findall(A-B,strategy_candidate(verstappen,A,B),_)',
  kind: 'findall',
  count: 30,
  list: Array.from({ length: 10 }, (_, index) => `${1415 + index}-[soft,medium]`),
  children: [],
}

const v2ProofTree: ProofNodeV2 = {
  originalGoal: 'penalty(A,B,C)',
  boundGoal: 'penalty(hamilton,7,drive_through)',
  bindings: { A: 'hamilton', B: 7, C: 'drive_through' },
  kind: 'rule',
  children: [
    {
      originalGoal: '\\+track_limits(A,B)',
      boundGoal: '\\+track_limits(hamilton,7)',
      bindings: { A: 'hamilton', B: 7 },
      kind: 'neg',
      reason: 'all_failed',
      children: [],
    },
    {
      originalGoal: 'illegal_overtake(A,C,B)',
      boundGoal: 'illegal_overtake(hamilton,piastri,7)',
      bindings: { A: 'hamilton', C: 'piastri', B: 7 },
      kind: 'fact',
      children: [],
    },
  ],
}

const v1ReasonTree: ProofNode = {
  goal: 'negation_reasons',
  kind: 'rule',
  children: [
    { goal: '\\+missing_predicate', kind: 'negation', reason: 'no_clause', children: [] },
    { goal: '\\+driver(nobody,A)', kind: 'negation', reason: 'all_failed', children: [] },
    {
      goal: '\\+legal_strategy(leclerc,[soft])',
      kind: 'negation',
      reason: 'depth_exceeded',
      children: [],
    },
  ],
}

const v2ReasonTree: ProofNodeV2 = {
  originalGoal: 'negation_reasons',
  boundGoal: 'negation_reasons',
  bindings: {},
  kind: 'rule',
  children: [
    {
      originalGoal: '\\+missing_predicate',
      boundGoal: '\\+missing_predicate',
      bindings: {},
      kind: 'neg',
      reason: 'no_clause',
      children: [],
    },
    {
      originalGoal: '\\+driver(nobody,A)',
      boundGoal: '\\+driver(nobody,A)',
      bindings: {},
      kind: 'neg',
      reason: 'all_failed',
      children: [],
    },
    {
      originalGoal: '\\+legal_strategy(leclerc,[soft])',
      boundGoal: '\\+legal_strategy(leclerc,[soft])',
      bindings: {},
      kind: 'neg',
      reason: 'depth_exceeded',
      children: [],
    },
  ],
}

describe('ProofTree', () => {
  it('renders every documented kind with tree semantics', () => {
    render(<ProofTree tree={proofTree} label="Penalty proof tree" />)

    expect(screen.getByRole('tree', { name: 'Penalty proof tree' })).toBeInTheDocument()
    expect(screen.getAllByRole('treeitem').length).toBeGreaterThanOrEqual(5)

    for (const kind of ['fact', 'rule', 'conjunction', 'negation']) {
      expect(screen.getAllByText(kind).length).toBeGreaterThan(0)
    }

    render(<ProofTree tree={builtinProofTree} label="Builtin proof tree" />)
    expect(screen.getByRole('tree', { name: 'Builtin proof tree' })).toHaveTextContent('builtin')
  })

  it('renders findall solutions collapsed by default with a count badge', async () => {
    const user = userEvent.setup()
    render(<ProofTree tree={findallProofTree} label="Best strategy proof tree" />)

    expect(screen.getByRole('tree', { name: 'Best strategy proof tree' })).toBeInTheDocument()
    expect(screen.getByText('findall')).toBeInTheDocument()

    const badge = screen.getByText('30 items')
    expect(badge).toHaveAttribute('data-findall-count', '30')

    const toggle = screen.getByRole('button', { name: 'Show solutions' })
    const list = screen.getByLabelText('Enumerated solutions')
    expect(toggle).toHaveAttribute('aria-expanded', 'false')
    expect(list).not.toBeVisible()

    await user.click(toggle)
    expect(toggle).toHaveAttribute('aria-expanded', 'true')
    expect(list).toBeVisible()
    expect(within(list).getAllByRole('listitem')).toHaveLength(11)
    expect(list).toHaveTextContent('1415-[soft,medium]')
    expect(within(list).getByText(/20 more not shown/)).toBeInTheDocument()

    await user.click(toggle)
    expect(toggle).toHaveAttribute('aria-expanded', 'false')
    expect(list).not.toBeVisible()

    toggle.focus()
    await user.keyboard('{Enter}')
    expect(toggle).toHaveAttribute('aria-expanded', 'true')
    await user.keyboard(' ')
    expect(toggle).toHaveAttribute('aria-expanded', 'false')
  })

  it('renders a neutral cut badge on rule nodes that applied a cut', () => {
    const { container } = render(<ProofTree tree={proofTree} label="Penalty proof tree" />)

    const root = container.querySelector<HTMLElement>('[data-tree-path="0"]')
    expect(root).toHaveAttribute('role', 'treeitem')
    expect(root).toHaveAttribute('aria-expanded', 'true')

    const badge = screen.getByText('cut')
    expect(badge).toHaveAttribute('data-cut-applied', 'true')
    expect(badge).toHaveAttribute('title', 'Cut applied: sibling clauses were pruned')
    expect(badge.className).not.toMatch(/red|rose/)
  })

  it('renders v2 bindings as chips and toggles substitutions', async () => {
    const user = userEvent.setup()
    render(<ProofTree tree={v2ProofTree} />)

    const bindingLists = screen.getAllByLabelText('Substitution bindings')
    const rootBindings = bindingLists[0]!
    expect(within(rootBindings).getByText('A')).toBeInTheDocument()
    expect(within(rootBindings).getByText('hamilton')).toBeInTheDocument()
    expect(within(rootBindings).getByText('7')).toBeInTheDocument()

    const toggle = screen.getAllByRole('button', { name: 'Show substitution' })[0]!
    expect(toggle).toHaveAttribute('aria-expanded', 'true')
    expect(rootBindings).toBeVisible()

    await user.click(toggle)
    expect(toggle).toHaveAttribute('aria-expanded', 'false')
    expect(rootBindings).not.toBeVisible()

    await user.click(toggle)
    expect(toggle).toHaveAttribute('aria-expanded', 'true')
    expect(rootBindings).toBeVisible()
  })

  it('renders a distinct label for every v2 negation reason', () => {
    render(<ProofTree tree={v2ReasonTree} />)

    expect(screen.getByText('no clause')).toHaveAttribute('data-reason', 'no_clause')
    expect(screen.getByText('all clauses failed')).toHaveAttribute('data-reason', 'all_failed')
    expect(screen.getByText('depth exceeded')).toHaveAttribute('data-reason', 'depth_exceeded')
  })

  it('renders a distinct label for every v1 negation reason', () => {
    render(<ProofTree tree={v1ReasonTree} />)

    expect(screen.getByText('no clause')).toHaveAttribute('data-reason', 'no_clause')
    expect(screen.getByText('all clauses failed')).toHaveAttribute('data-reason', 'all_failed')
    expect(screen.getByText('depth exceeded')).toHaveAttribute('data-reason', 'depth_exceeded')
  })

  it('keeps keyboard navigation working on v2 trees', async () => {
    const user = userEvent.setup()
    const { container } = render(<ProofTree tree={v2ProofTree} />)

    const root = container.querySelector<HTMLElement>('[data-tree-path="0"]')
    const firstChild = container.querySelector<HTMLElement>('[data-tree-path="0.0"]')
    expect(root).not.toBeNull()
    expect(firstChild).not.toBeNull()

    root!.focus()
    await user.keyboard('{ArrowDown}')
    expect(firstChild).toHaveFocus()

    await user.keyboard('{ArrowUp}')
    expect(root).toHaveFocus()

    await user.keyboard('{ArrowRight}')
    expect(firstChild).toHaveFocus()

    await user.keyboard('{ArrowLeft}')
    expect(root).toHaveFocus()

    await user.keyboard('{Enter}')
    expect(root).toHaveAttribute('aria-expanded', 'false')

    await user.keyboard('*')
    expect(screen.getByRole('status')).toHaveTextContent('All proof tree nodes expanded')
  })

  it('supports keyboard navigation and collapsible nodes', async () => {
    const user = userEvent.setup()
    const { container } = render(<ProofTree tree={proofTree} />)

    const root = container.querySelector<HTMLElement>('[data-tree-path="0"]')
    expect(root).not.toBeNull()

    root!.focus()
    expect(root).toHaveFocus()

    await user.keyboard('{ArrowLeft}')
    expect(root).toHaveAttribute('aria-expanded', 'false')
    expect(container.querySelector('[data-tree-path="0.0"]')).toBeNull()

    await user.keyboard('{ArrowRight}')
    expect(root).toHaveAttribute('aria-expanded', 'true')
    expect(container.querySelector('[data-tree-path="0.0"]')).not.toBeNull()

    await user.keyboard('{ArrowDown}')
    expect(container.querySelector('[data-tree-path="0.0"]')).toHaveFocus()

    await user.keyboard('{ArrowDown}')
    const nestedNode = container.querySelector<HTMLElement>('[data-tree-path="0.0.0"]')
    expect(nestedNode).toHaveFocus()

    await user.keyboard('{ArrowLeft}')
    expect(nestedNode).toHaveFocus()
    expect(nestedNode).toHaveAttribute('aria-expanded', 'false')

    await user.keyboard('{ArrowLeft}')
    expect(container.querySelector('[data-tree-path="0.0"]')).toHaveFocus()

    await user.keyboard('{End}')
    expect(container.querySelector('[data-tree-path="0.0.1"]')).toHaveFocus()

    await user.keyboard('{Home}')
    expect(root).toHaveFocus()

    await user.keyboard(' ')
    expect(root).toHaveAttribute('aria-expanded', 'false')
  })

  it('announces expansion state changes', async () => {
    const user = userEvent.setup()
    const { container } = render(<ProofTree tree={proofTree} label="Penalty proof tree" />)

    const root = container.querySelector<HTMLElement>('[data-tree-path="0"]')
    expect(root).not.toBeNull()

    root!.focus()
    await user.keyboard('{ArrowLeft}')
    expect(screen.getByRole('status')).toHaveTextContent(
      'penalty(hamilton,7,drive_through) collapsed, 1 child',
    )

    await user.keyboard('{Enter}')
    expect(screen.getByRole('status')).toHaveTextContent(
      'penalty(hamilton,7,drive_through) expanded, 1 child',
    )

    await user.keyboard('*')
    expect(screen.getByRole('status')).toHaveTextContent('All proof tree nodes expanded')
  })
})
