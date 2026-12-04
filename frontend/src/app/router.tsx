import { createBrowserRouter } from 'react-router-dom'

import { AppLayout } from './layout'
import { NotFoundPage } from './pages/not-found'
import { StrategyPage } from './pages/strategy'
import { ExplainPage } from '@/features/explain'
import { LegalityPage } from '@/features/legality'
import { RacePage } from '@/features/race'

export const router = createBrowserRouter([
  {
    path: '/',
    element: <AppLayout />,
    children: [
      { index: true, element: <RacePage /> },
      { path: 'legality', element: <LegalityPage /> },
      { path: 'strategy', element: <StrategyPage /> },
      { path: 'explain', element: <ExplainPage /> },
      { path: '*', element: <NotFoundPage /> },
    ],
  },
])
