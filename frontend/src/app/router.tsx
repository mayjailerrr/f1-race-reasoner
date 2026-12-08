import { Route, createRoutesFromElements, useRoutes } from 'react-router-dom'

import { AppLayout } from './layout'
import { NotFoundPage } from './pages/not-found'
import { RaceEntryPage } from './pages/race-entry'
import { RequireRace } from './require-race'
import { CalendarPage } from '@/features/calendar'
import { ExplainPage } from '@/features/explain'
import { LegalityPage } from '@/features/legality'
import { LivePage } from '@/features/live'
import { RacePage } from '@/features/race'
import { StandingsPage } from '@/features/standings'
import { StrategyPage } from '@/features/strategy'

const routes = createRoutesFromElements(
  <Route path="/" element={<AppLayout />}>
    <Route index element={<RaceEntryPage />} />
    <Route element={<RequireRace />}>
      <Route path="race" element={<RacePage />} />
      <Route path="legality" element={<LegalityPage />} />
      <Route path="live" element={<LivePage />} />
      <Route path="strategy" element={<StrategyPage />} />
      <Route path="explain" element={<ExplainPage />} />
    </Route>
    <Route path="calendar" element={<CalendarPage />} />
    <Route path="standings" element={<StandingsPage />} />
    <Route path="*" element={<NotFoundPage />} />
  </Route>,
)

export function AppRoutes() {
  return useRoutes(routes)
}
