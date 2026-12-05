import { createContext } from 'react'

import type { Scenario } from '@/shared/scenario'

export type ScenarioContextValue = {
  scenario: Scenario
  setScenario: (scenario: Scenario) => void
}

export const ScenarioContext = createContext<ScenarioContextValue | null>(null)
