# F1 RaceReasoner Frontend

React + TypeScript frontend for the F1 RaceReasoner HTTP API.

## Stack

- Vite 5 + React 18 + TypeScript 5 (strict)
- TailwindCSS 4 + shadcn/ui
- React Router v6
- TanStack Query v5
- Recharts + lucide-react + sonner
- Vitest + Testing Library + MSW
- Playwright + Chromium
- ESLint + Prettier

## Scripts

```bash
npm run dev          # Vite dev server on http://localhost:5173
npm run lint         # ESLint
npm run check        # TypeScript check (tsc --noEmit)
npm run test         # Vitest run with V8 coverage
npm run test:e2e     # Playwright flows against docker compose
npm run test:watch   # Vitest in watch mode
npm run build        # Type-check and production build
npm run format       # Prettier write
npm run format:check # Prettier check
```

## End-to-end tests

Playwright starts the full stack from the repository root with
`docker compose up --build -d --wait`, runs the browser flows, and tears it down
with `docker compose down -v`. The replay flow additionally starts
`docker-compose.replay.yml` on ports `18081`/`13001`, replays Monza at 20x, and
asserts that `/live` reaches `L15` and `SESSION FINISHED`. A separate replay
flow pauses and resumes the stream through the `/live` controls. Install
Chromium once:

```bash
npx playwright install chromium
npm run test:e2e
```

The default target is `http://localhost:3000`. Host port overrides are
available through `FRONTEND_PORT`, `PORT`, `VITE_API_URL`, and
`FRONTEND_ORIGIN`; `E2E_BASE_URL` overrides the Playwright base URL. Replay
ports are controlled by `REPLAY_BACKEND_PORT` and `REPLAY_FRONTEND_PORT` in
`docker-compose.replay.yml`.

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
├── app/                  # Shell, router, pages, providers, theme, scenario
├── features/explain/     # Legality, penalty, and strategy proof viewers
├── features/legality/    # Lap legality form and violation results
├── features/live/        # SSE timing board, replay controls, and penalty proofs
├── features/race/        # Driver list and lap/stint detail
├── features/strategy/    # Strategy explorer and comparison chart
└── shared/
    ├── api/              # Typed fetch client and TanStack Query hooks
    ├── components/       # App-level and shadcn/ui components
    ├── config/           # Shared external links
    ├── lib/              # Shared utilities
    └── ui/               # Shared page-level states and feedback
```
