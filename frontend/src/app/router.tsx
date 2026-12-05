import { createBrowserRouter } from 'react-router-dom'

import { AppLayout } from './layout'
import { NotFoundPage } from './pages/not-found'
import { ExplainPage } from '@/features/explain'
import { LegalityPage } from '@/features/legality'
import { LivePage } from '@/features/live'
import { RacePage } from '@/features/race'
import { StrategyPage } from '@/features/strategy'

export const router = createBrowserRouter([
  {
    path: '/',
    element: <AppLayout />,
    children: [
      { index: true, element: <RacePage /> },
      { path: 'legality', element: <LegalityPage /> },
      { path: 'live', element: <LivePage /> },
      { path: 'strategy', element: <StrategyPage /> },
      { path: 'explain', element: <ExplainPage /> },
      { path: '*', element: <NotFoundPage /> },
    ],
  },
])
