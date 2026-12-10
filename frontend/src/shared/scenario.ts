export const SCENARIOS = ['dry', 'wet', 'sprint', 'mixed'] as const

export type Scenario = (typeof SCENARIOS)[number]

export const DEFAULT_SCENARIO: Scenario = 'dry'

export const SCENARIO_STORAGE_KEY = 'f1-race-reasoner-scenario'

export const SCENARIO_LABELS: Record<Scenario, string> = {
  dry: 'Dry',
  wet: 'Wet',
  sprint: 'Sprint',
  mixed: 'Mixed',
}

export const SCENARIO_OPTIONS: ReadonlyArray<{ value: Scenario; label: string }> = SCENARIOS.map(
  (value) => ({ value, label: SCENARIO_LABELS[value] }),
)

export function isScenario(value: unknown): value is Scenario {
  return typeof value === 'string' && SCENARIOS.some((scenario) => scenario === value)
}
