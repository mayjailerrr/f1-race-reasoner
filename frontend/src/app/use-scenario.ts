import { useContext } from 'react'

import { ScenarioContext } from './scenario-context'

export function useScenario() {
  const context = useContext(ScenarioContext)

  if (!context) {
    throw new Error('useScenario must be used within ScenarioProvider')
  }

  return context
}
