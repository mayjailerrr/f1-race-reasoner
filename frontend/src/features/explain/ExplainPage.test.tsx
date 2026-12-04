import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { beforeEach, describe, expect, it } from 'vitest'

import { server } from '@/test/msw-server'
import { createTestWrapper } from '@/test/utils'
import { ExplainPage } from './ExplainPage'

const drivers = [
  { driver: 'hamilton', team: 'mercedes', totalTime: 1477.2 },
  { driver: 'leclerc', team: 'ferrari', totalTime: 1479.7 },
]

const proofTree = {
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

async function selectDriverAndLap(driver: string, lap: string) {
  const user = userEvent.setup()
  render(<ExplainPage />, { wrapper: createTestWrapper() })

  await screen.findByRole('option', { name: driver === 'hamilton' ? 'Hamilton' : 'Leclerc' })
  await user.selectOptions(screen.getByLabelText('Driver'), driver)
  await user.type(screen.getByLabelText('Lap'), lap)
  await user.click(screen.getByRole('button', { name: 'Explain penalty' }))

  return user
}

describe('ExplainPage penalty tab', () => {
  beforeEach(() => {
    server.use(http.get('*/api/v1/drivers', () => HttpResponse.json({ drivers })))
  })

  it('renders the penalty and proof tree nodes', async () => {
    server.use(
      http.post('*/api/v1/explain/penalty', async ({ request }) => {
        const body = (await request.json()) as { driver: string; lap: number }
        if (body.driver === 'hamilton' && body.lap === 7) {
          return HttpResponse.json({ proofTree })
        }
        return HttpResponse.json({ proofTree: null, reason: 'no_proof' })
      }),
    )

    await selectDriverAndLap('hamilton', '7')

    expect(await screen.findByText('Drive-through penalty')).toBeInTheDocument()
    expect(screen.getByText('drive_through')).toBeInTheDocument()
    expect(await screen.findByText('penalty(hamilton,7,drive_through)')).toBeInTheDocument()
    expect(screen.getByRole('tree', { name: 'Penalty proof tree' })).toBeInTheDocument()
    const treeItems = screen.getAllByRole('treeitem')
    expect(treeItems.length).toBeGreaterThan(1)
    expect(treeItems[0]).toHaveTextContent('penalty(hamilton,7,drive_through)')
    expect(treeItems[1]).toHaveTextContent('fact')
  })

  it('shows the no-proof message without a tree', async () => {
    server.use(
      http.post('*/api/v1/explain/penalty', () =>
        HttpResponse.json({ proofTree: null, reason: 'no_proof' }),
      ),
    )

    await selectDriverAndLap('leclerc', '32')

    expect(await screen.findByText('No proof found: the goal is not provable')).toBeInTheDocument()
    expect(screen.queryByRole('tree')).not.toBeInTheDocument()
  })
})
