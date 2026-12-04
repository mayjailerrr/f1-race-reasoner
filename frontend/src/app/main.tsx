import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { RouterProvider } from 'react-router-dom'

import '../index.css'
import { ErrorBoundary } from './error-boundary'
import { AppProviders } from './providers'
import { router } from './router'
import { ThemeProvider } from './theme-provider'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ErrorBoundary>
      <ThemeProvider>
        <AppProviders>
          <RouterProvider router={router} />
        </AppProviders>
      </ThemeProvider>
    </ErrorBoundary>
  </StrictMode>,
)
