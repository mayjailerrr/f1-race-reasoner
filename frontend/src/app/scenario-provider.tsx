import { useCallback, useMemo, useState } from 'react'
import type { PropsWithChildren } from 'react'

import {
  DEFAULT_SCENARIO,
  SCENARIO_STORAGE_KEY,
  isScenario,
  type Scenario,
} from '@/shared/scenario'
import { ScenarioContext } from './scenario-context'

function getInitialScenario(): Scenario {
  try {
    const storedScenario = window.localStorage.getItem(SCENARIO_STORAGE_KEY)
    return isScenario(storedScenario) ? storedScenario : DEFAULT_SCENARIO
  } catch {
    return DEFAULT_SCENARIO
  }
}

function persistScenario(scenario: Scenario) {
  try {
    window.localStorage.setItem(SCENARIO_STORAGE_KEY, scenario)
  } catch {
    return
  }
}

export function ScenarioProvider({ children }: PropsWithChildren) {
  const [scenario, setScenarioState] = useState<Scenario>(getInitialScenario)

  const setScenario = useCallback((nextScenario: Scenario) => {
    setScenarioState(nextScenario)
    persistScenario(nextScenario)
  }, [])

  const value = useMemo(() => ({ scenario, setScenario }), [scenario, setScenario])

  return <ScenarioContext.Provider value={value}>{children}</ScenarioContext.Provider>
}
