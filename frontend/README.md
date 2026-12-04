# F1 RaceReasoner Frontend

React + TypeScript frontend for the F1 RaceReasoner HTTP API.

## Stack

- Vite 5 + React 18 + TypeScript 5 (strict)
- TailwindCSS 4 + shadcn/ui
- React Router v6
- TanStack Query v5
- Recharts + lucide-react + sonner
- Vitest + Testing Library + MSW
- ESLint + Prettier

## Scripts

```bash
npm run dev          # Vite dev server on http://localhost:5173
npm run lint         # ESLint
npm run check        # TypeScript check (tsc --noEmit)
npm run test         # Vitest run with V8 coverage
npm run test:watch   # Vitest in watch mode
npm run build        # Type-check and production build
npm run format       # Prettier write
npm run format:check # Prettier check
```

## Testing

Tests use Vitest, Testing Library, and MSW. Unhandled API requests fail
the test, so unit and integration tests do not touch the network. Coverage
is written to `coverage/`.

## API proxy

Vite proxies `/api` to `http://localhost:8080`. Copy `.env.example` to
`.env` if you need to override the API URL for client-side code.

## Layout

```text
src/
├── app/                  # Shell, router, pages, providers, theme
├── features/explain/     # Legality, penalty, and strategy proof viewers
├── features/legality/    # Lap legality form and violation results
├── features/race/        # Driver list and lap/stint detail
├── features/strategy/    # Strategy explorer and comparison chart
└── shared/
    ├── api/              # Typed fetch client and TanStack Query hooks
    ├── components/       # App-level and shadcn/ui components
    ├── config/           # Shared external links
    └── lib/              # Shared utilities
```
