import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'

import '../index.css'
import { ErrorBoundary } from './error-boundary'
import { AppProviders } from './providers'
import { RaceProvider } from './race-context'
import { AppRoutes } from './router'
import { ThemeProvider } from './theme-provider'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ErrorBoundary>
      <ThemeProvider>
        <AppProviders>
          <BrowserRouter future={{ v7_startTransition: true }}>
            <RaceProvider>
              <AppRoutes />
            </RaceProvider>
          </BrowserRouter>
        </AppProviders>
      </ThemeProvider>
    </ErrorBoundary>
  </StrictMode>,
)
