import { QueryClientProvider } from '@tanstack/react-query'
import { render } from '@testing-library/react'
import { RouterProvider, createMemoryRouter } from 'react-router-dom'

import { AppLayout } from '@/app/layout'
import { NotFoundPage } from '@/app/pages/not-found'
import { ScenarioProvider } from '@/app/scenario-provider'
import { ThemeProvider } from '@/app/theme-provider'
import { CalendarPage } from '@/features/calendar'
import { ExplainPage } from '@/features/explain'
import { LegalityPage } from '@/features/legality'
import { LivePage } from '@/features/live'
import { RacePage } from '@/features/race'
import { StandingsPage } from '@/features/standings'
import { StrategyPage } from '@/features/strategy'
import { createTestQueryClient } from './utils'

const routes = [
  {
    path: '/',
    element: <AppLayout />,
    children: [
      { index: true, element: <RacePage /> },
      { path: 'calendar', element: <CalendarPage /> },
      { path: 'standings', element: <StandingsPage /> },
      { path: 'legality', element: <LegalityPage /> },
      { path: 'live', element: <LivePage /> },
      { path: 'strategy', element: <StrategyPage /> },
      { path: 'explain', element: <ExplainPage /> },
      { path: '*', element: <NotFoundPage /> },
    ],
  },
]

export function renderApp(initialPath: string) {
  const queryClient = createTestQueryClient()
  const router = createMemoryRouter(routes, {
    initialEntries: [initialPath],
    future: { v7_relativeSplatPath: true },
  })

  return render(
    <ThemeProvider>
      <ScenarioProvider>
        <QueryClientProvider client={queryClient}>
          <RouterProvider router={router} future={{ v7_startTransition: true }} />
        </QueryClientProvider>
      </ScenarioProvider>
    </ThemeProvider>,
  )
}
