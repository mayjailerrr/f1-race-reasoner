import { QueryClientProvider } from '@tanstack/react-query'
import { render } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'

import { RaceProvider } from '@/app/race-context'
import { AppRoutes } from '@/app/router'
import { ThemeProvider } from '@/app/theme-provider'
import { createTestQueryClient } from './utils'

export function renderApp(initialPath: string) {
  const queryClient = createTestQueryClient()

  return render(
    <ThemeProvider>
      <QueryClientProvider client={queryClient}>
        <MemoryRouter
          initialEntries={[initialPath]}
          future={{ v7_startTransition: true, v7_relativeSplatPath: true }}
        >
          <RaceProvider>
            <AppRoutes />
          </RaceProvider>
        </MemoryRouter>
      </QueryClientProvider>
    </ThemeProvider>,
  )
}
