# F1 RaceReasoner Frontend

React + TypeScript frontend for the F1 RaceReasoner HTTP API.

## Stack

- Vite 5 + React 18 + TypeScript 5 (strict)
- TailwindCSS 4 + shadcn/ui
- React Router v6
- lucide-react + sonner
- ESLint + Prettier

## Scripts

```bash
npm run dev          # Vite dev server on http://localhost:5173
npm run lint         # ESLint
npm run check        # TypeScript check (tsc --noEmit)
npm run build        # Type-check and production build
npm run format       # Prettier write
npm run format:check # Prettier check
```

## API proxy

Vite proxies `/api` to `http://localhost:8080`. Copy `.env.example` to
`.env` if you need to override the API URL for client-side code.

## Layout

```text
src/
├── app/                  # Shell, router, pages, providers, theme
├── features/race/        # Driver list and lap/stint detail
└── shared/
    ├── api/              # Typed fetch client and TanStack Query hooks
    ├── components/       # App-level and shadcn/ui components
    └── lib/              # Shared utilities
```
