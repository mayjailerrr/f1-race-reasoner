import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'

import '../index.css'
import App from './App'
import { ErrorBoundary } from './error-boundary'
import { AppProviders } from './providers'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ErrorBoundary>
      <AppProviders>
        <App />
      </AppProviders>
    </ErrorBoundary>
  </StrictMode>,
)
