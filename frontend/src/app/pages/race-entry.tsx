import { Navigate } from 'react-router-dom'

import { RacePage } from '@/features/race'
import { useRace } from '../race-context'

export function RaceEntryPage() {
  const { season, round } = useRace()

  if (season === null || round === null) {
    return <Navigate to="/calendar" replace />
  }

  return <RacePage />
}
