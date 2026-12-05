import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it } from 'vitest'

import { SCENARIO_STORAGE_KEY } from '@/shared/scenario'
import { ScenarioProvider } from './scenario-provider'
import { useScenario } from './use-scenario'

function ScenarioProbe() {
  const { scenario, setScenario } = useScenario()

  return (
    <div>
      <span data-testid="scenario-value">{scenario}</span>
      <button type="button" onClick={() => setScenario('sprint')}>
        Set sprint
      </button>
    </div>
  )
}

describe('ScenarioProvider', () => {
  beforeEach(() => {
    window.localStorage.clear()
  })

  it('restores the stored scenario on mount', () => {
    window.localStorage.setItem(SCENARIO_STORAGE_KEY, 'wet')

    render(
      <ScenarioProvider>
        <ScenarioProbe />
      </ScenarioProvider>,
    )

    expect(screen.getByTestId('scenario-value')).toHaveTextContent('wet')
  })

  it('persists scenario changes to localStorage', async () => {
    const user = userEvent.setup()

    render(
      <ScenarioProvider>
        <ScenarioProbe />
      </ScenarioProvider>,
    )

    await user.click(screen.getByRole('button', { name: 'Set sprint' }))

    expect(screen.getByTestId('scenario-value')).toHaveTextContent('sprint')
    expect(window.localStorage.getItem(SCENARIO_STORAGE_KEY)).toBe('sprint')
  })

  it('falls back to dry when the stored value is invalid', () => {
    window.localStorage.setItem(SCENARIO_STORAGE_KEY, 'monsoon')

    render(
      <ScenarioProvider>
        <ScenarioProbe />
      </ScenarioProvider>,
    )

    expect(screen.getByTestId('scenario-value')).toHaveTextContent('dry')
  })
})
