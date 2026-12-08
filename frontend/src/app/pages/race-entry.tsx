import { Navigate, useLocation } from 'react-router-dom'

import { useRace } from '../race-context'

export function RaceEntryPage() {
  const { season, round } = useRace()
  const location = useLocation()

  if (season === null || round === null) {
    return <Navigate to="/calendar" replace />
  }

  return (
    <Navigate to={{ pathname: '/race', search: location.search, hash: location.hash }} replace />
  )
}
