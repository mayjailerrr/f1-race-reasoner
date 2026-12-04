import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'

import { ProofTree } from './ProofTree'
import type { ProofNode } from './hooks'

const proofTree: ProofNode = {
  goal: 'penalty(hamilton,7,drive_through)',
  kind: 'rule',
  children: [
    {
      goal: 'illegal_overtake(hamilton,piastri,7),\\+track_limits(hamilton,7)',
      kind: 'conjunction',
      children: [
        {
          goal: 'illegal_overtake(hamilton,piastri,7),!',
          kind: 'conjunction',
          children: [
            {
              goal: 'illegal_overtake(hamilton,piastri,7)',
              kind: 'rule',
              children: [
                {
                  goal: 'event(7,overtake,hamilton,overtook(piastri))',
                  kind: 'fact',
                  children: [],
                },
              ],
            },
            { goal: '!', kind: 'builtin', children: [] },
          ],
        },
        { goal: '\\+track_limits(hamilton,7)', kind: 'negation', children: [] },
      ],
    },
  ],
}

describe('ProofTree', () => {
  it('renders every documented kind with tree semantics', () => {
    render(<ProofTree tree={proofTree} label="Penalty proof tree" />)

    expect(screen.getByRole('tree', { name: 'Penalty proof tree' })).toBeInTheDocument()
    expect(screen.getAllByRole('treeitem').length).toBeGreaterThan(5)

    for (const kind of ['fact', 'builtin', 'rule', 'conjunction', 'negation']) {
      expect(screen.getAllByText(kind).length).toBeGreaterThan(0)
    }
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
