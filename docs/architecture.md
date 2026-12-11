# Architecture

This document explains how F1 RaceReasoner is organized, which layers may depend
on which, and where the current boundaries are. It is the map to read before
changing the API or frontend.

## 1. Design model

F1 RaceReasoner uses a hexagonal (ports-and-adapters) layout around a Prolog
domain core:

- **Domain core:** `src/` plus `data/`. This is the stable part: race facts,
  legality rules, penalties, strategy evaluation, and the proof-tree
  meta-interpreter.
- **Ports:** the exported predicates of the domain modules. Each module's export
  list is the contract used by the CLI, the API, and the tests.
- **Adapters:** `api/` translates HTTP/JSON to domain calls; `frontend/` is a
  browser client that talks to the API. Neither adapter owns race logic.
- **Ingestion adapter:** `ingester/` is source-agnostic: it normalizes a selected
  source (Jolpica-F1 for historical data, replay fixtures, or optional OpenF1)
  into a SQLite cache.
- **Live scenario adapter:** `live/` reads the latest cached session and exposes
  it through the scenario contract. It is selected per request by the API; it
  does not poll a network source and is not a live timing feed. Replay supplies
  the deterministic "real-time" clock for demos.
- **Static data:** `data/base_scenario.pl` is the default synthetic race. The
  domain still consumes plain Prolog facts; `dry` remains the default scenario.

The important rule is dependency direction: adapters depend on the core, never
the reverse. The core does not know that HTTP, React, Jolpica, OpenF1, replay,
or SQLite exist.

## 2. Dependency diagram

```mermaid
flowchart LR
  subgraph Clients
    UI[React frontend]
    CLI[Prolog CLI and demo]
  end

  subgraph Adapters
    API[api/: HTTP/JSON adapter]
  end

  subgraph Ingestion
    ING[ingester/: source adapters]
    REPLAY[ingester/replay: fixture runner]
    LIVE[live/: SQLite scenario adapter]
  end

  subgraph Core
    DOMAIN[src/: domain rules]
    XAI[src/explanation.pl: meta-interpreter]
  end

  DATA[(data/: static scenarios)]
  JOLPICA[(Jolpica-F1 API: historical)]
  OPENF1[(OpenF1 API: optional)]
  CACHE[(ingester/cache.db)]
  TESTS[Domain, API, live, ingester, and browser tests]

  UI -->|HTTP /api/v1| API
  API --> DOMAIN
  API --> XAI
  CLI --> DOMAIN
  CLI --> XAI
  XAI --> DOMAIN
  DOMAIN --> DATA
  XAI --> DATA
  ING -->|primary historical| JOLPICA
  ING -.->|opt-in, authenticated| OPENF1
  ING --> CACHE
  REPLAY --> CACHE
  API --> LIVE
  LIVE --> CACHE
  TESTS -.->|verify| DOMAIN
  TESTS -.->|verify| API
  TESTS -.->|verify| UI
  TESTS -.->|verify| ING
  TESTS -.->|verify| LIVE
```

Dependencies point from clients and adapters toward the core and data. There is
no arrow from `src/` or `data/` back to `api/` or `frontend`.

The scenario registry is the deliberate catalog seam: `data/scenario_registry.pl`
imports each scenario data module, including `live/live_scenario.pl`, so callers
can enumerate names. The `live` and `replay_*` names all resolve to
`live_scenario`; replay names are dynamic and read the cache per request. The
registry does not import the API or frontend, and the domain rules in `src/`
never import `live/`.

### 2.1 CLP(FD) alternative solver

`src/strategy_clpfd.pl` is an optional, pedagogical solver. It imports
`legal_strategy/2`, `race_laps/1`, `max_stints/1`, and `stint_time/3`
from `src/strategy.pl`; `strategy.pl` never imports or calls the CLP(FD)
module. The dependency is one-way:

```text
strategy_clpfd -> strategy -> data
```

The CLI, API, and frontend keep using `strategy:best_strategy/3`. The
CLP(FD) path is exercised by its own tests and by the one-shot benchmark
in `demos/benchmark_clpfd.pl`, which is not part of CI. This keeps the
alternative solver isolated from the graded MVP and from the HTTP
adapter.

## 3. Layer responsibilities

| Layer             | Location                                                              | Responsibility                                                                                 | May depend on                                                   |
| ----------------- | --------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------- | --------------------------------------------------------------- |
| Static data       | `data/`                                                               | Teams, drivers, compounds, laps, stints, pit stops, events, track status                       | Nothing                                                         |
| Facts and queries | `src/facts.pl`                                                        | Basic access rules: on-track checks, total time, current tyre, driver team, stint/event lookup | Data                                                            |
| Legality          | `src/rules_legality.pl`                                               | Aggregates incident detectors into illegal actions and legal-lap checks                       | Data, facts, rule modules                                       |
| Rule modules      | `src/rules_drs.pl`, `src/rules_vsc.pl`, `src/rules_flags.pl`          | DRS deployment, VSC delta compliance, blue-flag compliance                                    | Data, facts                                                     |
| Regulations       | `src/regulations.pl`                                                  | Compound catalog, weather classes, and compound/weather suitability advice                    | Data                                                            |
| Penalties         | `src/rules_penalties.pl`                                              | Deterministic mapping from every illegal action to penalty                                     | Legality, rule modules                                          |
| Strategy          | `src/strategy.pl`                                                     | Tyre age, legal strategy generation, race-time evaluation, best strategy                       | Data, facts                                                     |
| Weather strategy  | `src/strategy_weather.pl`                                             | Weather-aware pace, mismatch advice, race time, and best strategy                              | Data, regulations, strategy                                     |
| Constraint model  | `src/strategy_clpfd.pl`                                               | Positive integer durations, decisecond `element/3` tables, and CLP(FD) best strategy           | Strategy exports, `library(clpfd)`                              |
| Explanation       | `src/explanation.pl`, `src/pretty_print.pl`                           | SLD meta-interpreter, proof-tree construction, human-readable rendering                        | Data, domain modules                                            |
| HTTP adapter      | `api/server.pl`                                                       | Server lifecycle, routes, CORS                                                                 | Handlers                                                        |
| HTTP adapter      | `api/handlers.pl`                                                     | Request orchestration, domain calls, error translation                                         | Domain, explanation, views, validation, codec, errors, timeouts |
| HTTP adapter      | `api/validation.pl`                                                   | Parse and validate typed inputs; reject unknown drivers, laps, strategies                      | Data, facts, strategy, errors                                   |
| HTTP adapter      | `api/views.pl`                                                        | Compose domain queries into response payloads                                                  | Domain, explanation, codec, validation, errors                  |
| HTTP adapter      | `api/live_stream.pl`                                                  | SSE polling, diffing, heartbeats, and disconnect handling                                       | Live timing, scenario context, penalties                        |
| HTTP adapter      | `api/json_codec.pl`                                                   | Convert terms to/from the documented JSON wire format                                          | Data                                                            |
| HTTP adapter      | `api/errors.pl`                                                       | Uniform error taxonomy and JSON error envelope                                                 | HTTP JSON library                                               |
| HTTP adapter      | `api/timeouts.pl`                                                     | Request time budget and timeout-to-error translation                                           | Errors, `library(time)`                                         |
| Frontend app      | `frontend/src/app`                                                    | Shell, routing, providers, theme, error/loading boundaries                                     | Features, shared                                                |
| Frontend features | `frontend/src/features/{race,legality,strategy,explain}`              | Page-level UI and TanStack Query hooks                                                         | Shared API, shared UI                                           |
| Frontend shared   | `frontend/src/shared`                                                 | Typed fetch client, API types, reusable components, config, utilities                          | Browser APIs only                                               |
| Ingestion         | `ingester/`                                                           | Normalize the selected source into SQLite: Jolpica-F1 historical, replay/fixture, or optional OpenF1 | Jolpica-F1 HTTP API, OpenF1 HTTP API (optional), SQLite |
| Replay            | `ingester/replay/`, `ingester/src/replay_session.ts`                  | Rebuild a deterministic timed session from a JSON fixture                                      | SQLite, replay fixtures                                         |
| Live scenario     | `live/`                                                               | Read the latest cached session and expose the scenario contract                                | `ingester/cache.db`, `prosqlite`                                |
| Live read models  | `live/live_timing.pl`                                                 | Session metadata, timing board, and cursor-based event queries                                  | `live/live_db.pl`, `live/live_names.pl`                          |
| Tests             | `tests/`, `api/tests/`, `live/tests/`, `ingester/tests/`, `frontend/src/**/*.test.tsx`, `frontend/e2e/` | Domain, adapter, live, ingester, component, and browser verification | Layer under test                                                |

Frontend team and driver presentation is API-driven. The browser no longer
contains hardcoded team or driver maps. `frontend/src/shared/api/roster.ts`
loads the season roster from `/api/v1/seasons/{year}/teams` and
`/api/v1/seasons/{year}/drivers`, while
`frontend/src/shared/f1/use-season-roster.ts` maps the API records to display
themes and driver profiles. `frontend/src/shared/f1/team-color.ts` exposes
`useTeamColor()`, which reads the selected season from `RaceProvider` and
returns the primary team color from the API. Unknown IDs fall back to
humanized labels and a neutral color; they never fall back to a local team or
driver table.

## 4. Request flow

Read-only example, `GET /api/v1/drivers/leclerc/laps`:

1. nginx (Docker) or Vite (development) forwards `/api/...` to the Prolog server.
2. `api/server.pl` dispatches the route to `handle_driver_laps/2`.
3. `api/handlers.pl` validates the driver and scenario through
   `api/validation.pl`.
4. `api/scenario_context.pl` installs the selected scenario for the request.
   `dry`, `wet`, `sprint`, and `mixed` use static facts; `live` and the replay
   scenarios read the ingester cache.
5. `api/views.pl` calls `src/facts.pl` / the installed scenario facts.
6. `api/json_codec.pl` converts the result to the documented JSON shape.
7. `api/handlers.pl` replies with JSON; failures use the envelope from
   `api/errors.pl`.

Typed query example, `POST /api/v1/explain/penalty`:

1. The browser sends an `application/json` body with a driver and lap.
2. `api/validation.pl` checks the body shape and domain values.
3. `api/views.pl` calls `src/explanation.pl` for one proof tree.
4. `api/json_codec.pl` serializes the proof tree.
5. `api/timeouts.pl` guarantees the handler stays within its time budget.

The frontend never sends a Prolog goal. It sends typed values such as a driver
atom, a lap integer, or a strategy list. The API rejects anything outside the
documented schema.

## 5. Extension invariants

These rules keep the architecture honest:

- `api/`, `frontend/`, `ingester/`, and `live/` must not modify `src/` or
  `data/`. If the API needs a capability, it adapts to the existing exports.
- `data/scenario_registry.pl` is the only data module that may import `live/`;
  it is a catalog seam, not a rule dependency.
- No endpoint accepts arbitrary Prolog text or executes a caller-supplied goal.
- `dry` remains the default. `live` and `replay_2024_monza`/`replay_2024_spa`
  are explicitly selected scenarios backed by the ingester cache. Replay is a
  deterministic clock over a fixture, not a live network feed.
- The domain core remains usable from the CLI without the API, frontend,
  ingester, or live adapter.
- The API is the only HTTP boundary. The frontend has no direct Prolog access.
- Domain tests remain independent of Docker, Node.js, and the browser. Ingester
  tests use fixtures and never call an external source. Live tests use an
  in-memory SQLite fixture and never call an external source.

## 6. Known limitations

The meta-interpreter is deliberately small. The full list lives in
[`docs/rules.md` §4](rules.md#4-meta-interpreter-limitations); the architectural
consequences are:

- **Cut reflection is rule-local.** A rule node records whether a cut fired
  (`rule(BodyProof, CutApplied)`) and the UI shows a neutral `cut` badge. Cuts
  inside `findall/3`, `->/2`, `*->/2`, and `catch/3` are not reified.
- **Negation is classified, not fully explained.** `\+ G` becomes
  `not_provable(G, Reason)` with `no_clause`, `all_failed`, or
  `depth_exceeded`. The `all_failed` case does not identify the failing
  subgoal; full why-not proofs remain out of scope.
- **Built-ins are opaque.** Built-ins, including `findall/3`, are tagged and
  executed but not expanded. Consequently the API can explain
  `legal_strategy/2`, but not the internal enumeration behind
  `strategy_time/3` or `best_strategy/3`.
- **One proof, not all proofs.** Public explanation predicates return the first
  complete derivation, not a proof enumerator.
- **Depth budget.** `solve/2` defaults to a maximum depth of 100. Generative
  goals can be bounded explicitly with `solve/3`.
- **Module-aware resolution.** The meta-interpreter follows rule bodies in the
  module that defines them, so private helpers remain explainable without being
  exported for the API.

Additional application-level limitations:

- The scenario is synthetic and static; it is not a full FIA simulator.
- The system is deterministic and has no probabilistic reasoning.
- There is no authentication or multi-race state. The ingester persists a
  source-agnostic SQLite cache (Jolpica historical, replay/fixture, or optional
  OpenF1), and the live adapter exposes its latest session; the domain still
  consumes plain Prolog facts.
- **The shipped database is not a complete historical archive.** The catalogue
  snapshot covers 2025 and the live cache is populated by bounded ingests or
  replay fixtures. Jolpica's shared quota limits bulk fetching; a paced,
  resumable SQLite backfill is planned follow-up work. The offline demo does not
  depend on it. See [`data-sources.md` §10](data-sources.md#10-data-coverage-today-and-the-path-to-a-full-database).
- The web UI, ingester, and live adapter are post-MVP extensions, not part of
  the graded MVP.

## 7. Data sources and deployment

### 7.1 Source-agnostic ingester

The ingester is deliberately source-agnostic. Its canonical historical path is:

```text
Jolpica-F1 -> ingester -> SQLite cache -> live/ -> SSE -> UI
```

Alternative inputs write the same cache and therefore reach the same API and
UI without changing the domain:

```text
Replay fixtures -> ingester/replay -> SQLite cache -> live/ -> SSE -> UI
OpenF1 (optional, authenticated) -> ingester -> SQLite cache -> live/ -> SSE -> UI
```

The policy is recorded in [`data-sources.md`](data-sources.md):

- **Jolpica-F1** is the primary historical source.
- **Replay** is the mandatory demo and CI path.
- **OpenF1** is optional, opt-in only via `INGESTER_SOURCE`, and is not the
  primary live source. During a live F1 session, OpenF1 requires a paid API key
  and blocks even historical access for unauthenticated clients; the captured
  401 response is quoted in `docs/data-sources.md` §3.

Current implementation status: the Jolpica, OpenF1, and fixture/replay
adapters all exist. `INGESTER_SOURCE=jolpica` is the default and ingests a
bounded snapshot of the latest three completed races; `poll --year YEAR` pins
the season. OpenF1 remains available through `INGESTER_SOURCE=live` but is
deferred until authenticated-client support lands. Demos must use the replay
commands, and no test or CI path may depend on OpenF1 or Jolpica.

### 7.2 Deployment and verification

`docker-compose.yml` builds two services:

- `backend`: SWI-Prolog API on `${PORT:-8080}`, with `/api/v1/health` as its
  healthcheck. The image includes `live/` and `prosqlite`; Compose mounts
  `./ingester` at `/data` and sets `INGESTER_DB_PATH=/data/cache.db`.
- `frontend`: multi-stage Vite build served by nginx on
  `${FRONTEND_PORT:-3000}`. nginx proxies `/api/` to `backend:8080`.

The default frontend build uses relative API URLs, so the browser talks to the
same origin and nginx handles the proxy. Setting `VITE_API_URL` makes the
browser call the backend directly; in that case CORS must allow the frontend
origin. The nginx proxy targets the backend's internal port `8080`, so keep
`PORT=8080` for the proxied setup or set `VITE_API_URL` when overriding `PORT`.

`docker-compose.dev.yml` adds the standalone `ingester` service. It bind-mounts
`./ingester` to `/data`, so the cache appears at `ingester/cache.db` on the host.
It defaults `INGESTER_SOURCE` to `jolpica` and accepts `JOLPICA_YEAR`; set
`INGESTER_SOURCE=fixture` for an offline fixture run, or use
`docker-compose.replay.yml` for the deterministic demo path. Run the dev
ingester alone with `docker compose -f docker-compose.dev.yml up ingester`, or
merge it with the full stack with
`docker compose -f docker-compose.yml -f docker-compose.dev.yml up`.
`docker-compose.replay.yml` is a self-contained replay stack with a named SQLite
volume, `REPLAY_RACE`, and `REPLAY_SPEED`; start it with
`docker compose -f docker-compose.replay.yml up replay`.

CI is split by layer: `.github/workflows/domain.yml` runs `plunit`,
`api.yml` runs the API suite, `live.yml` installs `prosqlite` and runs the live
adapter suite, `ingester.yml` runs the offline Vitest suite and fixture replay,
`frontend.yml` runs lint/typecheck/Vitest/build, and `docker.yml` builds the
backend, frontend, and ingester images.

Benchmark methodology, machine details, and the measured CLP(FD) and
meta-interpreter trade-offs are documented in
[docs/benchmarks.md](benchmarks.md). The benchmarks are not part of CI.

## 8. Where to start

- Runtime and development commands: [`README.md`](../README.md)
- API contract: [`docs/openapi.yaml`](openapi.yaml)
- API-specific behavior: [`api/README.md`](../api/README.md)
- Frontend layout and commands: [`frontend/README.md`](../frontend/README.md)
- Ingester commands and configuration: [`ingester/README.md`](../ingester/README.md)
- Live scenario adapter: [`live/README.md`](../live/README.md)
- Ingester SQLite schema: [`ingester/SCHEMA.md`](../ingester/SCHEMA.md)
- Scope boundaries: [`docs/scope.md`](scope.md)
- Rule assumptions: [`docs/rules.md`](rules.md)
