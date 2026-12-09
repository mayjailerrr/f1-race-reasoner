import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { describe, expect, it } from 'vitest'

import { createTestWrapper } from '@/test/utils'
import { server } from '@/test/msw-server'
import { ReplayControls } from './ReplayControls'

type ControlBody = {
  action?: string
  speed?: number
}

function useControlHandlers(initial: { state: 'playing' | 'paused'; speed: number }) {
  const bodies: ControlBody[] = []

  server.use(
    http.get('*/api/v1/live/control', () => HttpResponse.json(initial)),
    http.post('*/api/v1/live/control', async ({ request }) => {
      const body = (await request.json()) as ControlBody
      bodies.push(body)

      if (body.action === 'pause') {
        return HttpResponse.json({ state: 'paused', speed: initial.speed })
      }

      if (body.action === 'play') {
        return HttpResponse.json({ state: 'playing', speed: initial.speed })
      }

      if (body.action === 'setSpeed' && typeof body.speed === 'number') {
        return HttpResponse.json({ state: initial.state, speed: body.speed })
      }

      return HttpResponse.json(
        {
          error: {
            code: 'VALIDATION_ERROR',
            message: 'Unsupported replay control action.',
          },
        },
        { status: 422 },
      )
    }),
  )

  return bodies
}

function renderControls() {
  return render(<ReplayControls />, {
    wrapper: createTestWrapper(['/live?season=2024&round=16']),
  })
}

describe('ReplayControls', () => {
  it('pauses and resumes the replay', async () => {
    const user = userEvent.setup()
    const bodies = useControlHandlers({ state: 'playing', speed: 10 })
    renderControls()

    expect(await screen.findByRole('status', { name: 'Replay status' })).toHaveTextContent('LIVE')
    expect(screen.getByRole('button', { name: 'Pause' })).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Pause' }))

    await waitFor(() => expect(bodies).toContainEqual({ action: 'pause' }))
    await waitFor(() =>
      expect(screen.getByRole('status', { name: 'Replay status' })).toHaveTextContent('PAUSED'),
    )
    expect(screen.getByRole('button', { name: 'Play' })).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Play' }))

    await waitFor(() => expect(bodies).toContainEqual({ action: 'play' }))
    await waitFor(() =>
      expect(screen.getByRole('status', { name: 'Replay status' })).toHaveTextContent('LIVE'),
    )
  })

  it('changes the replay speed', async () => {
    const user = userEvent.setup()
    const bodies = useControlHandlers({ state: 'playing', speed: 10 })
    renderControls()

    const speed = await screen.findByLabelText('Replay speed')
    await user.selectOptions(speed, '100')

    await waitFor(() => expect(bodies).toContainEqual({ action: 'setSpeed', speed: 100 }))
    expect(speed).toHaveValue('100')
  })

  it('shows the paused state when the replay starts paused', async () => {
    useControlHandlers({ state: 'paused', speed: 1 })
    renderControls()

    await waitFor(() =>
      expect(screen.getByRole('status', { name: 'Replay status' })).toHaveTextContent('PAUSED'),
    )
    expect(screen.getByRole('button', { name: 'Play' })).toBeInTheDocument()
    expect(screen.getByLabelText('Replay speed')).toHaveValue('1')
  })
})
