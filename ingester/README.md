# Ingester

Standalone, source-agnostic ingestion service for F1 RaceReasoner. It
normalizes a selected source into a local SQLite cache (`cache.db`). It is an
independent adapter: it does **not** modify the Prolog domain, the HTTP API, or
the React frontend. The API reads this cache through `scenario(live)` and the
registered replay scenarios.

The source policy is recorded in
[`../docs/data-sources.md`](../docs/data-sources.md):

- **Jolpica-F1** is the primary historical source.
- **Replay/fixtures** are mandatory for demos and CI and never use the network.
- **OpenF1** is optional and opt-in only. During a live F1 session it requires a
  paid API key and blocks even historical access for unauthenticated clients.

The current code implements the OpenF1 and fixture/replay adapters. The Jolpica
adapter is the intended primary historical source, but adding it is a follow-up
code issue.

## Why TypeScript

The repository already uses TypeScript, ESLint, and npm for the frontend. The
ingester uses Node.js 24 and the built-in `node:sqlite` module, so it has
**no runtime dependencies** and no native SQLite build step. TypeScript,
`tsx`, and Vitest are development-only.

## Quick start

```bash
cd ingester
npm ci
npm run build
REPLAY_RACE=replay_2024_monza REPLAY_SPEED=10 node dist/cli.js replay-session
```

OpenF1 polling is the optional path, not the demo path:

```bash
INGESTER_SOURCE=live node dist/cli.js poll
```

For development, run the TypeScript entry point directly:

```bash
npm run dev -- poll
```

With no `OPENF1_SESSION_KEY` or `OPENF1_YEAR`, the client follows OpenF1's
`session_key=latest` session. The default poll interval is 5 seconds. Press
`Ctrl+C` to stop cleanly.

The cache is written to `ingester/cache.db` by default when commands are run
from this directory. Override it with `--db` or `INGESTER_DB_PATH`.

## Commands

```bash
node dist/cli.js poll
node dist/cli.js poll --once
node dist/cli.js poll --session-key 9662 --max-polls 2
node dist/cli.js replay --fixtures fixtures
node dist/cli.js replay-session
node dist/cli.js init-db
```

- `poll` follows the configured source until stopped.
- `poll --once` performs one successful pass, then exits.
- `replay` forces fixture mode, ingests one snapshot, and exits.
- `replay-session` builds a timed timeline from one replay fixture and writes it
  to the cache at `REPLAY_SPEED`.
- `init-db` creates the schema and seeds the compound reference rows.

`npm start -- <command>` runs the compiled CLI as well.

## Configuration

| Variable | Default | Purpose |
| --- | --- | --- |
| `INGESTER_SOURCE` | `live` | `live` for OpenF1 HTTP, `fixture` for local JSON files. The legacy default is `live`; demos must use replay/fixture. |
| `OPENF1_BASE_URL` | `https://api.openf1.org/v1` | OpenF1 API base URL. |
| `OPENF1_SESSION_KEY` | unset | Pin a specific OpenF1 session. |
| `OPENF1_YEAR` | unset | Select the latest session from a season and cache every session in that season. |
| `POLL_INTERVAL_SECONDS` | `5` | Delay between successful polls. |
| `INGESTER_BACKOFF_INITIAL_SECONDS` | `2` | First retry delay after an error. |
| `INGESTER_BACKOFF_MAX_SECONDS` | `60` | Maximum exponential backoff delay. |
| `INGESTER_DB_PATH` | `cache.db` | SQLite file path. |
| `INGESTER_FIXTURE_DIR` | `fixtures` | Directory used by fixture mode. |
| `INGESTER_CAR_DATA_ENABLED` | `true` | Fetch per-driver car telemetry. |
| `INGESTER_ONCE` | `false` | Exit after one successful poll. |
| `INGESTER_MAX_POLLS` | unset | Stop after this many attempts. |
| `INGESTER_LOG_LEVEL` | `INFO` | `DEBUG`, `INFO`, `WARNING`, `ERROR`, or `CRITICAL`. |
| `REPLAY_RACE` | `replay_2024_monza` | Fixture name used by `replay-session`. |
| `REPLAY_SPEED` | `10` | Playback multiplier for `replay-session`. |
| `REPLAY_FIXTURE_DIR` | `replay/fixtures` | Directory containing replay fixtures. |
| `REPLAY_FIXTURE` | unset | Explicit replay fixture path; overrides the race path. |
| `REPLAY_RESET` | `true` | Clear the cache before a replay starts. |

The poller retries failed passes with exponential backoff. A successful pass
resets the delay. `poll --once` and `replay` fail fast instead of retrying.

For a historical session, set `INGESTER_CAR_DATA_ENABLED=false` to avoid a large
first telemetry fetch. Live polling fetches car data incrementally per driver.

When `OPENF1_YEAR` or `--year` is set, the ingester caches every session returned
by `/v1/sessions` for that year before selecting the latest one for timing. This
keeps the calendar and championship standings endpoints populated from the same
SQLite cache.

## Switching source

Replay/fixture is the primary demo path:

```bash
INGESTER_SOURCE=fixture node dist/cli.js poll --once --fixtures fixtures
# or
node dist/cli.js replay --fixtures fixtures
```

Optional OpenF1, explicitly selected:

```bash
INGESTER_SOURCE=live node dist/cli.js poll
```

During a live F1 session, unauthenticated OpenF1 requests return HTTP 401 for
all endpoints, including historical sessions. The exact captured response and
the 2026-12-06 policy decision are in
[`../docs/data-sources.md`](../docs/data-sources.md). Do not use OpenF1 in
demos, tests, or CI.

Fixture mode reads these files from `INGESTER_FIXTURE_DIR`:

```text
sessions.json
drivers.json
laps.json
positions.json
car_data.json
stints.json
race_control.json
```

Missing files are treated as empty lists. Fixture timestamps are compared
lexicographically, so keep them in ISO 8601 UTC form. The checked-in fixtures
cover two sessions, two drivers, lap telemetry, positions, stints, race control,
and car data; tests use them without network access.

## Docker

Build and run just the ingester:

```bash
docker compose -f docker-compose.dev.yml up --build ingester
```

The SQLite cache appears at `ingester/cache.db` on the host because the compose
file bind-mounts `./ingester` to `/data`. Run the ingester next to the existing
backend/frontend stack with:

```bash
docker compose -f docker-compose.yml -f docker-compose.dev.yml up --build
```

Replay fixtures in Docker:

```bash
docker compose -f docker-compose.dev.yml run --rm ingester \
  replay --fixtures /fixtures --db /data/cache.db
```

Run the full deterministic replay stack (backend, frontend, and replay runner)
from the repository root:

```bash
docker compose -f docker-compose.replay.yml up replay
```

See [../docs/replay.md](../docs/replay.md) for the replay fixture format, speed
table, and optional OpenF1 recording recipe.

## Tests

```bash
cd ingester
npm run typecheck
npm test
```

Expected count: 46 Vitest tests. The suite uses local fixtures only. It never
calls an external API, so it is safe for CI and offline development.

## Schema and data flow

```text
Jolpica-F1 (planned), OpenF1 (optional),   replay fixture JSON
or fixture JSON                                     |
        |                                           v
        v                                 replay_session timeline
 Source client / FixtureClient                      |
        |                                           |
        +---------------------+---------------------+
                              v
             Ingester.runOnce() / Store upserts
                              |
                              v
                           cache.db
```

See [SCHEMA.md](SCHEMA.md) for every table, key, and normalization rule.
