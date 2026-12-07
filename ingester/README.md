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

The current code implements all three adapters. Jolpica is the default source;
fixtures/replay are the offline path; OpenF1 remains available behind
`INGESTER_SOURCE=live` but is deferred (authenticated OpenF1 support is a
separate issue).

## Module layout

- `src/openf1/` — optional OpenF1 adapter: HTTP client, polling ingester,
  OpenF1-shaped fixture client, and adapter types.
- `src/jolpica/` — default historical adapter: paginated client, mapping layer,
  season-snapshot ingester, and Ergast response types.
- `src/replay_session.ts` — deterministic timed replay over a fixture.
- `src/db.ts`, `src/store.ts` — shared SQLite schema and upserts.
- `src/config.ts`, `src/types.ts` — runtime configuration and shared types.
- `src/cli.ts` — composition root that dispatches to the selected source.

The source-specific modules do not import each other. Shared code lives at the
`src/` root and only speaks in SQLite records, not in source API shapes.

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
node dist/cli.js poll --year 2024
```

`poll` with the default `jolpica` source ingests the latest **three completed
races** of the selected season and exits. Without `--year`, it tries the current
season, then the previous season. The output cache is `ingester/cache.db`.

For the deterministic offline demo path:

```bash
REPLAY_RACE=replay_2024_monza REPLAY_SPEED=10 node dist/cli.js replay-session
```

OpenF1 polling is optional and legacy:

```bash
INGESTER_SOURCE=live node dist/cli.js poll
```

For development, run the TypeScript entry point directly:

```bash
npm run dev -- poll
```

For OpenF1, with no `OPENF1_SESSION_KEY` or `OPENF1_YEAR`, the client follows
OpenF1's `session_key=latest` session. The default poll interval is 5 seconds.
Press `Ctrl+C` to stop cleanly.

The cache is written to `ingester/cache.db` by default when commands are run
from this directory. Override it with `--db` or `INGESTER_DB_PATH`.

## Commands

```bash
node dist/cli.js poll --year 2024
node dist/cli.js poll --source live --once
node dist/cli.js poll --session-key 9662 --max-polls 2
node dist/cli.js replay --fixtures fixtures
node dist/cli.js replay-session
node dist/cli.js init-db
```

- `poll` ingests the configured source. Jolpica runs one bounded season
  snapshot and exits; OpenF1 follows the live session until stopped.
- `poll --once` performs one OpenF1 pass, then exits.
- `replay` forces fixture mode, ingests one snapshot, and exits.
- `replay-session` builds a timed timeline from one replay fixture and writes it
  to the cache at `REPLAY_SPEED`.
- `init-db` creates the schema and seeds the compound reference rows.

`npm start -- <command>` runs the compiled CLI as well.

## Configuration

| Variable | Default | Purpose |
| --- | --- | --- |
| `INGESTER_SOURCE` | `jolpica` | `jolpica` for the primary historical source, `live` for legacy OpenF1, `fixture` for local JSON files. |
| `JOLPICA_BASE_URL` | `https://api.jolpi.ca` | Jolpica-F1 API base URL. |
| `JOLPICA_YEAR` | unset | Season to ingest. Defaults to the current season, then the previous season if no races are complete. |
| `OPENF1_BASE_URL` | `https://api.openf1.org/v1` | OpenF1 API base URL (optional source). |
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

Jolpica HTTP requests retry transient `429`/`5xx` responses with short
backoff. The OpenF1 poller retries failed passes with exponential backoff; a
successful pass resets the delay. `poll --once` and `replay` fail fast instead
of retrying.

For a historical OpenF1 session, set `INGESTER_CAR_DATA_ENABLED=false` to avoid
a large first telemetry fetch. Live OpenF1 polling fetches car data
incrementally per driver.

When `OPENF1_YEAR` or `--year` is set for OpenF1, the ingester caches every
session returned by `/v1/sessions` for that year before selecting the latest one
for timing.

Jolpica does not expose telemetry, race-control messages, or tyre compounds.
The mapper therefore leaves `car_data` empty, derives stint boundaries from pit
stops with `compound = unknown`, and also records each pit stop as an `event`
row in the `PitStop` category so its duration is preserved.

## Switching source

Jolpica, the primary historical path:

```bash
node dist/cli.js poll --year 2024
# or
INGESTER_SOURCE=jolpica node dist/cli.js poll --year 2024
```

Replay/fixture, the mandatory offline demo path:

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

Build and run just the ingester. The Compose default is
`INGESTER_SOURCE=jolpica`:

```bash
JOLPICA_YEAR=2024 docker compose -f docker-compose.dev.yml up --build ingester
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

The default `replay_2024_monza` and `replay_2024_spa` fixtures are short
synthetic demos. Full-race Jolpica-derived fixtures are also checked in as
`replay_2024_bahrain`, `replay_2024_monza_jolpica`, and
`replay_2024_abu_dhabi`; their raw snapshots and rebuild commands live in
[`replay/fixtures/README.md`](replay/fixtures/README.md).

See [../docs/replay.md](../docs/replay.md) for the replay fixture format, speed
table, and optional OpenF1 recording recipe.

## Tests

```bash
cd ingester
npm run typecheck
npm test
```

Expected count: 65 Vitest tests. The suite uses local fixtures only. It never
calls an external API, so it is safe for CI and offline development.

## Schema and data flow

```text
Jolpica-F1 / OpenF1 / fixtures       replay fixture JSON
              |                              |
              v                              v
 source client / OpenF1FixtureClient   replay_session timeline
              |                              |
              +--------------+---------------+
                             v
             JolpicaIngester / OpenF1Ingester
                   + Store upserts
                             |
                             v
                          cache.db
```

See [SCHEMA.md](SCHEMA.md) for every table, key, and normalization rule.
