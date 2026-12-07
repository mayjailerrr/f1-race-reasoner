import { useRace } from './race-context'

export function useScenario() {
  const { scenario, setScenario } = useRace()

  return { scenario, setScenario }
}
