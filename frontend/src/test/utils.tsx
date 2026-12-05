import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type { PropsWithChildren } from 'react'
import { MemoryRouter } from 'react-router-dom'

import { ScenarioProvider } from '@/app/scenario-provider'

export function createTestQueryClient() {
  return new QueryClient({
    defaultOptions: {
      queries: {
        retry: false,
        staleTime: 0,
      },
      mutations: {
        retry: false,
      },
    },
  })
}

export function createTestWrapper(initialEntries: string[] = ['/']) {
  const queryClient = createTestQueryClient()

  return function TestWrapper({ children }: PropsWithChildren) {
    return (
      <ScenarioProvider>
        <QueryClientProvider client={queryClient}>
          <MemoryRouter
            initialEntries={initialEntries}
            future={{ v7_startTransition: true, v7_relativeSplatPath: true }}
          >
            {children}
          </MemoryRouter>
        </QueryClientProvider>
      </ScenarioProvider>
    )
  }
}
