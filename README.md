# F1 Race Reasoner

A declarative reasoning engine for Formula 1 race strategy and regulations,
built with SWI-Prolog and shipped with an HTTP/JSON API and a React web UI.

## Overview

**F1 Race Reasoner** models a synthetic Formula 1 race as a deductive database.
It evaluates the legality of on-track actions, assigns penalties, generates and
ranks pit-stop strategies, and explains every conclusion with an SLD proof tree
produced by a custom meta-interpreter.

Unlike imperative systems, the project focuses on the **"what"** rather than the
**"how"**. It uses facts, rules, lists, recursion, negation as failure, cut,
arithmetic, and metaprogramming to derive answers. The web application and API
are adapters over the same unchanged domain modules: they do not contain race
logic and cannot execute arbitrary Prolog goals.

The graded MVP is the Prolog CLI engine plus its tests and documentation. The
HTTP API and React frontend are a post-MVP engineering extension.

![F1 Race Reasoner — Calendar 2025](docs/images/1.png)

## Features

- **Race state modeling:** drivers, teams, laps, tyre compounds, stints, pit
  stops, race events, and Safety Car/VSC status.
- **Normative reasoning:** legal/illegal lap checks, track limits, unsafe
  releases, and overtaking under Safety Car or VSC.
- **Penalty assignment:** deterministic penalty mapping using cut.
- **Strategy evaluation:** legal pit-stop strategy generation, race-time
  calculation, comparison, and optimal strategy search.
- **Explainable AI (XAI):** structured SLD proof trees instead of only
  `true`/`false` answers.
- **HTTP/JSON API:** typed read, query, and explanation endpoints with
  validation, timeouts, CORS, and a uniform error envelope.
- **Web UI:** race overview, legality console, strategy explorer, and proof-tree
  viewer with responsive and accessible layouts.

## Stack

| Layer                    | Technology                                                                |
| ------------------------ | ------------------------------------------------------------------------- |
| Domain                   | SWI-Prolog 9.0, `plunit`                                                  |
| API                      | SWI-Prolog `http/http_server`, `http/json`, `http/http_cors`; OpenAPI 3.1 |
| Frontend                 | React 18, TypeScript 5, Vite 5, React Router 6                            |
| Frontend state and forms | TanStack Query 5, React Hook Form, Zod                                    |
| Frontend UI              | TailwindCSS 4, shadcn/ui, lucide-react, Recharts                          |
| Frontend tests           | Vitest, Testing Library, MSW, axe-core, Playwright                        |
| Source-agnostic ingester | Node.js 24, TypeScript 5, `node:sqlite`, Jolpica-F1, replay, optional OpenF1 |
| Replay runner            | Node.js 24, TypeScript 5, `node:sqlite`, deterministic fixture timeline     |
| Live scenario adapter    | SWI-Prolog, ProsQlite                                                      |
| Tooling                  | ESLint, Prettier, Docker, Docker Compose, GitHub Actions                  |

## Architecture

```mermaid
flowchart LR
  UI[React frontend] -->|HTTP /api/v1| API[HTTP/JSON API]
  CLI[Prolog CLI and demo] --> CORE[Domain core]
  API --> CORE
  API --> XAI[Meta-interpreter]
  API --> LIVE[live/: SQLite scenario adapter]
  CLI --> XAI
  CORE --> DATA[(data/*.pl)]
  XAI --> CORE
  XAI --> DATA
  LIVE --> CACHE[(ingester/cache.db)]
  REPLAY[ingester/replay: fixture runner] --> CACHE
```

The domain core is inside the hexagon. The API and frontend are adapters around
it. Dependencies point from adapters toward the core and static data; the core
never imports the API or frontend. See [docs/architecture.md](docs/architecture.md)
for the full layer map, dependency rules, and request flow.

## Project Structure

```text
F1-RaceReasoner/
├── api/                        # HTTP/JSON adapter (extension)
│   ├── server.pl               # Server lifecycle, CORS, and routes
│   ├── handlers.pl             # HTTP handlers and error translation
│   ├── validation.pl           # Typed request/path validation
│   ├── views.pl                # Domain-query response builders
│   ├── live_control.pl         # Replay play/pause and speed persistence
│   ├── live_stream.pl          # SSE live diff stream
│   ├── json_codec.pl           # Proof/event/strategy JSON encoding
│   ├── errors.pl               # Uniform JSON error envelope
│   ├── timeouts.pl             # Request time budget
│   └── tests/                  # API adapter tests
├── data/
│   ├── base_scenario.pl        # Dry scenario facts
│   ├── wet_scenario.pl         # Wet scenario facts
│   ├── sprint_scenario.pl      # Sprint scenario facts
│   ├── mixed_scenario.pl       # Dry race with a weather timeline
│   ├── tyre_pace.pl            # Compound catalog and wet/intermediate pace
│   └── scenario_registry.pl    # Scenario contract and name registry
├── demos/
│   ├── demo.pl                 # Guided 5-section CLI demo
│   └── benchmark_clpfd.pl      # One-shot CLP(FD) benchmark
├── docs/
│   ├── architecture.md         # Hexagonal architecture and limitations
│   ├── scope.md                # MVP scope and out-of-scope items
│   ├── data-model.md           # Entities, predicates, and arities
│   ├── data-sources.md         # Jolpica, replay, and optional OpenF1 policy
│   ├── rules.md                # Rules, assumptions, and limitations
│   ├── a11y.md                 # Responsive and accessibility baseline
│   ├── benchmarks.md           # CLP(FD) and meta-interpreter timings
│   ├── replay.md               # Replay fixture format and recording guide
│   └── openapi.yaml            # HTTP API contract
├── frontend/                   # React + TypeScript web client (extension)
│   ├── src/                    # App shell, features, shared UI, and tests
│   ├── e2e/                    # Playwright browser flows
│   └── README.md               # Frontend-specific commands
├── ingester/                   # Source-agnostic → SQLite ingestion service (extension)
│   ├── src/                    # Jolpica/OpenF1/replay adapters, store, and CLI
│   ├── fixtures/               # Offline OpenF1-compatible JSON fixtures
│   ├── replay/                 # Replay runner wrapper, bundled fixtures, and core v2 packs
│   ├── tests/                  # Fixture-based Vitest suite
│   ├── SCHEMA.md               # Cache tables and normalization rules
│   └── README.md               # Ingester-specific commands
├── live/                       # SQLite-backed scenario adapter (extension)
│   ├── live_db.pl              # ProsQlite connection and query helpers
│   ├── live_names.pl           # Driver/team normalization
│   ├── live_events.pl          # Race-control event/status translation
│   ├── live_timing.pl          # Session, timing and event cache queries
│   ├── live_facts.pl           # Scenario contract predicates
│   ├── live_scenario.pl        # Registry-facing module
│   ├── tests/                  # In-memory SQLite fixture and plunit suites
│   └── README.md               # Live adapter usage and schema dependency
├── src/                        # Declarative domain core
│   ├── facts.pl                # Basic access predicates
│   ├── rules_legality.pl       # Legality aggregation with NAF
│   ├── rules_drs.pl            # DRS deployment legality
│   ├── rules_vsc.pl            # VSC delta compliance
│   ├── rules_flags.pl          # Blue-flag compliance
│   ├── rules_penalties.pl      # Penalty assignment with cut
│   ├── regulations.pl          # Compound catalog and weather suitability advice
│   ├── strategy.pl             # Strategy generation and evaluation
│   ├── strategy_weather.pl     # Weather-aware strategy evaluation
│   ├── strategy_clpfd.pl       # CLP(FD) durations, time table, and optimizer
│   ├── explanation.pl          # Meta-interpreter and SLD proof trees
│   └── pretty_print.pl         # Readable proof-tree formatting
├── tests/                      # Domain plunit suites
├── tools/
│   └── capture/                # Build-time OpenF1/FastF1 capture, pack builder, and validator
├── docker-compose.yml          # Full-stack local deployment
├── docker-compose.dev.yml      # Ingester dev service
├── docker-compose.replay.yml   # Replay stack with bundled fixtures
├── Dockerfile.backend
└── Dockerfile.frontend
```

## Quick Start

The fastest way to run the complete application is Docker Compose. It builds the
backend and frontend, starts the API healthcheck, and serves the UI through nginx.

Requirements: Docker with the Compose plugin.

```bash
git clone https://github.com/mayjailerrr/f1-race-reasoner.git
cd f1-race-reasoner
docker compose up --build
```

Open:

- UI: <http://localhost:3000>
- API health: <http://localhost:8080/api/v1/health>
- API contract: [docs/openapi.yaml](docs/openapi.yaml)

The default configuration needs no `.env` file. Copy `.env.example` to `.env`
to override the UI port, CORS origin, or browser-facing API URL. If you change
`PORT`, update `VITE_API_URL` as well; the bundled nginx proxy expects the
backend on internal port `8080`.

The Compose stack serves the season catalogue from the checked-in 2025 snapshot
(`api/fixtures/jolpica`), so a demo never depends on Jolpica's shared quota. To
read the live catalogue instead, run `JOLPICA_FIXTURE_DIR= docker compose up`.
The snapshot is a bounded catalogue, not a complete historical database.
See [docs/data-sources.md](docs/data-sources.md#9-offline-catalogue-snapshot) and
[§10](docs/data-sources.md#10-data-coverage-today-and-the-path-to-a-full-database)
for current coverage and the planned backfill.

The `/live` page reads a SQLite cache (`ingester/cache.db` in the default
stack, which is generated locally and ignored by git). The bundled replay stack
builds its own cache from a checked-in fixture and serves its own UI on port
`13000`:

```bash
docker compose -f docker-compose.replay.yml up --build
```

Stop the stack with:

```bash
docker compose down
```

See [docker-compose.yml](docker-compose.yml) for the service definitions.

### If the UI hangs on localhost

If both containers report healthy but <http://localhost:3000> spins forever,
check inside the container:

```bash
docker exec f1-race-reasoner-frontend-1 wget -qO- http://127.0.0.1/ | head -3
```

When that returns HTML, the app is fine and a **VPN firewall** is dropping
Docker's bridge traffic. Windscribe's kill switch, for example, drops every
`172.16.0.0/12` destination while still letting the host accept published
ports, so the browser connects and then waits forever. Allow LAN traffic in the
VPN app, or turn its firewall off for the demo:

```bash
windscribe-cli firewall off
curl -fsS http://localhost:3000/api/v1/health
```

Reconnecting the VPN normally turns its firewall back on. Docker's own host
port publishing is not involved in this failure; restarting the stack does not
help.

## Development Mode

For day-to-day development, run the backend and frontend separately.

Requirements: SWI-Prolog 9.0 and Node.js 20+.

```bash
# Terminal 1: HTTP API on http://localhost:8080
swipl -g http_server -t halt api/server.pl
```

```bash
# Terminal 2: Vite dev server on http://localhost:5173
cd frontend
npm ci
npm run dev
```

Vite proxies `/api` to `http://localhost:8080`, so the browser can use relative
API URLs. CORS also allows the Vite origin directly. If the backend runs on a
different port, set `PORT` and update `frontend/vite.config.ts` or use
`VITE_API_URL` in `frontend/.env`.

Frontend-specific commands are documented in [frontend/README.md](frontend/README.md).
API-specific details are documented in [api/README.md](api/README.md).

## Data Sources and Ingester (Extension)

The `ingester/` service is a source-agnostic TypeScript adapter. It normalizes a
selected source into a local SQLite cache (`cache.db`), and `live/` exposes that
cache as `scenario(live)`; `dry` remains the default. The domain still consumes
plain Prolog facts.

The source policy is recorded in [docs/data-sources.md](docs/data-sources.md):

- **Jolpica-F1** is the primary historical source.
- **Replay** is mandatory for demos and CI; it is deterministic and offline.
- **OpenF1** is optional and opt-in only via `INGESTER_SOURCE`. During a live F1
  session OpenF1 requires a paid API key and blocks even historical access for
  unauthenticated clients. It is not the primary live source.

Jolpica is the default source. The current code also ships the optional OpenF1
adapter and the fixture/replay adapters.

**Data coverage.** The shipped catalogue snapshot covers the 2025 season, and
`/live` is driven by the bundled replay fixtures. The local SQLite cache is a
cache, not a full historical archive. Jolpica is functional but shared and
rate-limited, so a complete database is planned as a paced, resumable backfill
into SQLite, with the snapshot and replay remaining the offline fallback. The
delivered application does not depend on a live service; the full backfill is an
extension, not a prerequisite. See
[data-sources.md §10](docs/data-sources.md#10-data-coverage-today-and-the-path-to-a-full-database)
for the exact status and tracked issues.

```bash
cd ingester
npm ci
npm run build
node dist/cli.js poll --year 2024
```

That ingests the latest three completed races of the selected season and exits.
Run the deterministic demo path:

```bash
REPLAY_RACE=replay_2024_monza REPLAY_SPEED=10 node dist/cli.js replay-session
```

Ingest the checked-in fixture snapshot once:

```bash
node dist/cli.js replay --fixtures fixtures
```

Optional OpenF1 polling requires explicit opt-in and authentication during live
sessions:

```bash
INGESTER_SOURCE=live node dist/cli.js poll
```

Run the ingester in Docker, alone or next to the backend/frontend stack:

```bash
JOLPICA_YEAR=2024 docker compose -f docker-compose.dev.yml up --build ingester
JOLPICA_YEAR=2024 docker compose -f docker-compose.yml -f docker-compose.dev.yml up --build
```

`docker-compose.dev.yml` defaults to `INGESTER_SOURCE=jolpica` and accepts
`JOLPICA_YEAR` (for example, `JOLPICA_YEAR=2024 docker compose ...`). For an
offline run set `INGESTER_SOURCE=fixture`, or use the replay stack below. The
cache is written to `ingester/cache.db`. The Compose
stack mounts `ingester/` into the backend at `/data`, so the API can select
`scenario=live` once the cache exists. See
[ingester/README.md](ingester/README.md) for configuration and source switching,
[ingester/SCHEMA.md](ingester/SCHEMA.md) for the SQLite schema, and
[live/README.md](live/README.md) for the scenario adapter. The ingester tests
use fixtures only and never call an external API.

### Deterministic replay

`replay` mode builds a timed timeline from a JSON fixture and writes it into the
same SQLite cache at 1x, 10x, or 100x. It is the mandatory demo path: the
`/live` page updates from the replay clock, and every run produces the same
session without network access.

```bash
docker compose -f docker-compose.replay.yml up replay
```

Open <http://localhost:13000/live>. The bundled fixtures are registered as
`scenario(replay_2024_monza)` and `scenario(replay_2024_spa)`; both read the
replay cache through the live scenario adapter. Full-race Jolpica-derived
fixtures (`replay_2024_bahrain`, `replay_2024_monza_jolpica`, and
`replay_2024_abu_dhabi`) are selected with `REPLAY_RACE` and are not Prolog
scenario names. See [docs/replay.md](docs/replay.md) and
[ingester/replay/fixtures/README.md](ingester/replay/fixtures/README.md).

Three schema v2 core race packs (Bahrain dry, Canada wet, and Qatar
safety-car-heavy) live in `ingester/replay/packs/`. They were captured at build
time from OpenF1 and contain derived track geometry and progress samples only.
The replay runner reads both schema v1 fixtures and these v2 packs
([#96](https://github.com/mayjailerrr/f1-race-reasoner/issues/96)). Build and
validation commands live under `tools/capture/`; see
[ingester/replay/packs/README.md](ingester/replay/packs/README.md) and
[docs/race-packs.md](docs/race-packs.md).

## CLI Usage

Load any domain module from the repository root. Examples:

```prolog
?- [src/rules_penalties].
?- penalty(leclerc, 3, P).
P = five_second_penalty.
```

```prolog
?- [src/explanation].
?- explain(penalty(hamilton, 7, P), Tree).
```

```prolog
?- [src/strategy].
?- findall(S, legal_strategy(leclerc, S), All), length(All, N).
N = 30.
?- best_strategy(verstappen, S, T).
S = [medium, soft],
T = 1415.0.
```

Run the self-contained 5-section tour:

```bash
swipl -g demo -t halt demos/demo.pl
```

Run the one-shot CLP(FD) benchmark (not part of CI):

```bash
swipl -g run_benchmarks -t halt demos/benchmark_clpfd.pl
```

## HTTP API

The `api/` directory is an HTTP/JSON adapter over the unchanged domain modules.
It exposes typed endpoints for drivers, laps, events, strategies, legality,
penalties, and proof-tree explanations. It never accepts arbitrary Prolog goals.
The complete contract lives in [docs/openapi.yaml](docs/openapi.yaml).

```bash
# Start the API directly (development)
swipl -g http_server -t halt api/server.pl

curl http://localhost:8080/api/v1/health
curl http://localhost:8080/api/v1/drivers
curl http://localhost:8080/api/v1/drivers/leclerc/laps
curl 'http://localhost:8080/api/v1/track-status?scenario=wet'
curl http://localhost:8080/api/v1/live/timing
curl http://localhost:8080/api/v1/live/control
curl -X POST http://localhost:8080/api/v1/live/control \
  -H 'Content-Type: application/json' \
  -d '{"action":"setSpeed","speed":100}'
curl -N http://localhost:8080/api/v1/live/stream
```

```bash
curl -X POST http://localhost:8080/api/v1/legality/check \
  -H 'Content-Type: application/json' \
  -d '{"driver":"leclerc","lap":3}'

curl -X POST http://localhost:8080/api/v1/explain/penalty \
  -H 'Content-Type: application/json' \
  -d '{"driver":"hamilton","lap":7,"scenario":"wet"}'
```

CORS always allows `http://localhost:5173`; set `FRONTEND_ORIGIN` to add another
origin. The legacy `/api/...` routes remain available for compatibility.

## Testing

Domain and API suites use SWI-Prolog's native `plunit` framework:

```bash
swipl -g run_tests -t halt tests/run_tests.pl
swipl -g run_tests -t halt api/tests/run_api_tests.pl
swipl -g run_tests -t halt live/tests/run_tests.pl
```

Expected counts: 199 domain tests, 206 API tests, and 27 live adapter tests.
The live suite needs the `prosqlite` pack and uses an in-memory fixture; see
[live/README.md](live/README.md).

Frontend checks and browser tests:

```bash
cd frontend
npm ci
npm run lint
npm run check
npm run test
npx playwright install chromium
npm run test:e2e
```

Expected counts: 40 Vitest tests and 23 Playwright tests. The Playwright suite
starts and stops the Docker Compose stack automatically.

Ingester tests are fixture-based and run without network access:

```bash
cd ingester
npm run typecheck
npm test
```

Expected count: 72 Vitest tests.

## Project History

- `v0.1-fase1` — Foundations: repository scaffold, synthetic race facts, basic
  access predicates, scope/data-model docs, and the first `plunit` suite.
- `v0.2-fase2` — Legality and penalties: track limits, unsafe releases, SC/VSC
  overtaking, NAF-based legality rules, and deterministic penalties with cut.
- `v0.3-fase3` — Strategy engine: tyre degradation, legal strategy generation,
  race-time evaluation, and optimal strategy search.
- `v0.4-fase4` — Explainability: meta-interpreter, SLD proof trees, readable
  proof formatting, guided demo, rules documentation, and robustness fixes.
- `v0.5-api` — HTTP/JSON adapter: typed read/query/explain endpoints, validation,
  error envelope, request timeouts, CORS, and the OpenAPI contract.
- `v0.6-frontend` — Web UI: app shell, race overview, legality console, strategy
  explorer, proof-tree viewer, theme support, and frontend tests.
- `v0.6.5-extension` — Delivery hardening: Docker images and Compose, GitHub
  Actions, Playwright E2E flows, responsive/accessibility pass, and docs.
- `v0.7-live` — SQLite live scenario: read-only Prolog adapter over the
  ingester cache, registry/API selection, and in-memory tests.

## Documentation

- [docs/scope.md](docs/scope.md) — MVP scope and out-of-scope items
- [docs/architecture.md](docs/architecture.md) — hexagonal layout, dependencies, request flow, and limitations
- [docs/data-sources.md](docs/data-sources.md) — Jolpica, replay, and optional OpenF1 source policy
- [docs/race-packs.md](docs/race-packs.md) — race-pack v2 contract, provenance, validation, and storage policy
- [ingester/replay/packs/README.md](ingester/replay/packs/README.md) — provenance and rebuild notes for the core race packs
- [docs/data-model.md](docs/data-model.md) — entities, predicates, and arities
- [docs/rules.md](docs/rules.md) — rules, numeric assumptions, and meta-interpreter limitations
- [docs/openapi.yaml](docs/openapi.yaml) — HTTP API contract
- [docs/a11y.md](docs/a11y.md) — responsive and accessibility baseline
- [docs/benchmarks.md](docs/benchmarks.md) — reproducible CLP(FD) and meta-interpreter timings with interpretation
- [api/README.md](api/README.md) — API-specific usage and endpoints
- [frontend/README.md](frontend/README.md) — frontend commands and layout
- [ingester/README.md](ingester/README.md) — source-agnostic ingester commands and configuration
- [ingester/SCHEMA.md](ingester/SCHEMA.md) — SQLite cache schema and normalization rules
- [live/README.md](live/README.md) — SQLite-backed live scenario adapter

## License

This project is for academic purposes.
