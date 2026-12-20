# F1 Race Reasoner HTTP API

HTTP/JSON adapter over the unchanged Prolog domain. It does not accept
free-form Prolog goals; every endpoint validates typed inputs.

## Start the server

From the repository root:

```bash
swipl -g http_server -t halt api/server.pl
```

The server listens on `http://localhost:8080` by default.

```bash
curl http://localhost:8080/api/v1/health
# {"status":"ok"}
```

## Read endpoints

| Method | Path                            | Returns                                                |
| ------ | ------------------------------- | ------------------------------------------------------ |
| GET    | `/api/v1/teams`                 | Team names.                                            |
| GET    | `/api/v1/drivers`               | Drivers with team and total time.                      |
| GET    | `/api/v1/drivers/{driver}`      | Driver detail with laps, stints, pit stops and events. |
| GET    | `/api/v1/drivers/{driver}/laps` | Ordered lap times for one driver.                      |
| GET    | `/api/v1/events`                | All race events.                                       |
| GET    | `/api/v1/track-status`          | Explicitly declared SC/VSC laps only.                  |
| GET    | `/api/v1/weather`               | Lap-by-lap weather timeline for the scenario.          |
| GET    | `/api/v1/compounds`             | Compounds with base time and degradation.              |

Unknown driver ids return `404` with `error.code == "NOT_FOUND"`.

Lap payloads include a `weather` field when the selected scenario declares a
condition for that lap. Scenarios without a weather timeline keep the original
`{lap, time}` shape. `/api/v1/weather` returns the full timeline, defaulting every
lap to `dry` when the scenario has no `weather/2` facts.

## Season catalogue

The catalogue endpoints read Jolpica-F1 and do not accept a `scenario`
selector. Responses are cached in memory with an LRU and a one-hour TTL.
Concurrent misses for the same key share a single upstream request, and a
failed refresh falls back to the last known value, so a rate-limited Jolpica
does not empty the catalogue. Tests point the client at checked-in fixtures,
so the API test suite never calls the network.

Set `JOLPICA_FIXTURE_DIR` to serve the catalogue from a checked-in snapshot
instead of Jolpica. In that mode `/api/v1/seasons` only lists years with a
calendar file in the directory, and paginated results resolve through
offset-specific fixture files. The Compose stack enables the bundled 2025
snapshot by default; an empty `JOLPICA_FIXTURE_DIR=` keeps the live transport.

| Method | Path                           | Returns                                                  |
| ------ | ------------------------------ | -------------------------------------------------------- |
| GET    | `/api/v1/seasons`              | Available seasons, oldest first.                         |
| GET    | `/api/v1/seasons/{year}/teams` | Season constructors with curated primary/secondary colours. |
| GET    | `/api/v1/seasons/{year}/drivers` | Season opening-round drivers with number, code, nationality and team. |
| GET    | `/api/v1/calendar/{year}`      | Races in the season with round, circuit, date and sprint flag. |
| GET    | `/api/v1/races/{year}/{round}` | One race plus its session list.                          |

```bash
curl http://localhost:8080/api/v1/seasons
curl http://localhost:8080/api/v1/seasons/2024/teams
curl http://localhost:8080/api/v1/seasons/2024/drivers
curl http://localhost:8080/api/v1/calendar/2024
curl http://localhost:8080/api/v1/races/2024/16
```

`{year}` must be an integer from 1950 through the current year, and `{round}`
must be a positive integer. Invalid values return `422 VALIDATION_ERROR`.
A valid year with no Jolpica calendar returns `404 NOT_FOUND`; a round missing
from that calendar also returns `404 NOT_FOUND`.

The calendar response is `{"season": 2024, "races": [...]}`, while the race
detail endpoint returns the race object directly. Session names are
`Practice 1`, `Practice 2`, `Practice 3`, `Sprint Qualifying`, `Sprint`,
`Qualifying`, and `Race`.

The roster endpoints are season-scoped and do not accept a `scenario` selector:

* `/api/v1/seasons/{year}/teams` returns constructors from Jolpica-F1 plus
  curated colours from `ingester/src/data/team-colors.json`.
* `/api/v1/seasons/{year}/drivers` returns the opening-round entry list. For
  2024 this is the canonical 20-driver grid; later substitutes are excluded.
  Driver identifiers use the project normalization (`max_verstappen` becomes
  `verstappen`, `kevin_magnussen` becomes `magnussen`).

Both endpoints return `404 NOT_FOUND` for a valid season with no upstream roster
and share the catalogue LRU cache. Teams without a colour entry return `null`
for `colors.primary` and `colors.secondary`.

## Championship standings

Standings are read from Jolpica-F1 for a specific season and round. The round
must exist in the cached season calendar. Responses share the catalogue LRU
cache and one-hour TTL.

| Method | Path                                      | Returns                                      |
| ------ | ----------------------------------------- | -------------------------------------------- |
| GET    | `/api/v1/standings/drivers?year=2024&round=16` | Driver standings after that round.       |
| GET    | `/api/v1/standings/constructors?year=2024&round=1` | Constructor standings after that round. |

```bash
curl 'http://localhost:8080/api/v1/standings/drivers?year=2024&round=16'
curl 'http://localhost:8080/api/v1/standings/constructors?year=2024&round=1'
```

Both endpoints require positive `year` and `round` query parameters. Missing or
invalid values return `422 VALIDATION_ERROR`; a year or round not present in the
calendar returns `404 NOT_FOUND`. Driver identifiers are normalized to the
project's short IDs (for example `max_verstappen` becomes `verstappen`).
Driver and constructor rows include cumulative `podiums` count through the
selected round, derived from the season's race results. If results cannot be
read within the podium budget, standings still return and `podiums` is `null`.

## Live endpoints

The live endpoints read the ingester SQLite cache and do not use the
`scenario` selector. `/api/v1/live/control` is the only live endpoint that
writes, and it only updates the replay control table.

| Method | Path                                      | Returns                                      |
| ------ | ----------------------------------------- | -------------------------------------------- |
| GET    | `/api/v1/live/sessions/current`           | Metadata for the latest cached session, or `?season=&round=` scoped. |
| GET    | `/api/v1/live/calendar`                   | Race calendar for the latest cached season.  |
| GET    | `/api/v1/live/standings?type=<type>`      | Driver or constructor championship standings. |
| GET    | `/api/v1/live/timing`                     | Current timing board ordered by position, or scoped. |
| GET    | `/api/v1/live/events?since=<id>`          | Race-control events after an opaque cursor, or scoped. |
| GET    | `/api/v1/live/control`                    | Replay play/pause state and speed.           |
| POST   | `/api/v1/live/control`                    | Play, pause, or change replay speed.         |
| GET    | `/api/v1/live/stream`                     | SSE stream of session, clock, track, timing, interval, event, and penalty diffs; accepts `?season=&round=`. |

```bash
curl http://localhost:8080/api/v1/live/sessions/current
curl http://localhost:8080/api/v1/live/calendar
curl 'http://localhost:8080/api/v1/live/standings?type=driver'
curl 'http://localhost:8080/api/v1/live/standings?type=constructor'
curl http://localhost:8080/api/v1/live/timing
curl 'http://localhost:8080/api/v1/live/events?since=0'
curl http://localhost:8080/api/v1/live/control
curl -X POST http://localhost:8080/api/v1/live/control \
  -H 'Content-Type: application/json' \
  -d '{"action":"pause"}'
curl -X POST http://localhost:8080/api/v1/live/control \
  -H 'Content-Type: application/json' \
  -d '{"action":"setSpeed","speed":100}'
curl -N http://localhost:8080/api/v1/live/stream
```

`/api/v1/live/control` reads and writes the `replay_control` table in the
shared cache. The response is `{"state":"playing|paused","speed":10}`. POST
accepts `{"action":"play"}`, `{"action":"pause"}`, or
`{"action":"setSpeed","speed":100}`; speed must be between `0.1` and `1000`.
The replay runner checks the state before every frame, so a paused replay stops
writing new timing and event rows. Missing control rows default to `playing` at
`10x`.

`/api/v1/live/sessions/current` returns the session object directly.
`/api/v1/live/calendar` selects the latest cached race season and returns its
race sessions in round order. `/api/v1/live/standings` defaults to `type=driver`
and accepts `driver` or `constructor`; any other value returns
`422 VALIDATION_ERROR`. Standings are computed from the final classified
position of each driver in every cached race, using the standard 25-18-15-12-10-8-6-4-2-1 points scale.
`/api/v1/live/timing` returns the session, the current weather, and the ordered
timing board. The weather comes from the latest weather-related race-control
message and defaults to `{"lap":0,"condition":"dry"}` when none has been seen.
`/api/v1/live/sessions/current`, `/api/v1/live/timing`,
`/api/v1/live/events`, and `/api/v1/live/stream` accept optional `season` and
`round` query parameters together to select the race shown in the calendar. When
both are omitted, the endpoints keep the historical behavior of using the latest
cached session. Supplying only one, or a non-positive/non-integer value, returns
`422 VALIDATION_ERROR`; an unknown race returns `404 NOT_FOUND`. If a cached
session has no stored `round`, the value is resolved from the cached race
calendar order. The session object includes nullable `round` and `trackSource`.
The `since` cursor is the `cursor` value returned by the previous events
response. It is an opaque non-negative integer; clients should not derive it
from timestamps. An empty page returns the same cursor.

### SSE diff strategy

`/api/v1/live/stream` sends one initial `session` event, one full `timing`
snapshot, and one `clock` event when the client connects. If the session has
captured circuit geometry it then sends an initial `track` event; if it has
exact interval rows it sends an initial `interval` snapshot. After that it polls
SQLite every three seconds and emits only changes:

- `session` when session metadata changes; the data is the session object.
- `clock` when the simulated session clock changes:
  `{"simElapsedMs": N}`.
- `track` when circuit geometry changes:
  `{"track": {"source": ..., "viewBox": ..., "path": [{"x": ..., "y": ...}]}}`.
  Initial snapshots include `initial: true`.
- `timing` with only the rows whose driver state changed, plus `removed`
  driver numbers. The initial snapshot includes `initial: true`.
- `interval` with only added or changed latest interval rows, plus `removed`
  driver numbers: `{"interval": [...], "removed": [...]}`. Initial snapshots
  include `initial: true`. Each row has `driverNumber`, `date`, `gapToLeader`,
  and `interval`.
- `event` for each new race-control row after the stream cursor.
- `penalty` when a new event yields a penalty through the live scenario.
- `: keep-alive` comment frames between polls so disconnected clients are
  detected even when the race is quiet.

The stream starts its event cursor at the latest cached event, so use
`/api/v1/live/events` to load backlog before connecting. SSE responses are
chunked and are not subject to the ten-second JSON request timeout.

## Scenario selection

Every fact-reading endpoint accepts an optional scenario. GET endpoints use
`?scenario=dry|wet|sprint|live|replay_2024_monza|replay_2024_spa`; POST query and
explain endpoints use a `"scenario"` field in the JSON body. The default is
`dry`, and omitting the selector keeps the existing dry response. Unknown names
return `422 VALIDATION_ERROR`.

`scenario=live` and the replay scenarios read the latest session from the
ingester SQLite cache. They require the `prosqlite` pack and a populated cache;
see [../live/README.md](../live/README.md) and [../docs/replay.md](../docs/replay.md).

```bash
curl 'http://localhost:8080/api/v1/track-status?scenario=wet'
curl 'http://localhost:8080/api/v1/weather?scenario=mixed'
curl -X POST http://localhost:8080/api/v1/penalty \
  -H 'Content-Type: application/json' \
  -d '{"driver":"hamilton","lap":3,"scenario":"wet"}'
```

## Query endpoints

| Method | Path                        | Body                                             |
| ------ | --------------------------- | ------------------------------------------------ |
| POST   | `/api/v1/legality/check`    | `{ "driver": "...", "lap": 3 }`                  |
| POST   | `/api/v1/penalty`           | `{ "driver": "...", "lap": 3 }`                  |
| POST   | `/api/v1/strategy/legal`    | `{ "driver": "...", "page": 1, "pageSize": 10 }` |
| POST   | `/api/v1/strategy/legal-live` | `{ "driver": "...", "lap": 20, "page": 1, "pageSize": 10 }` |
| POST   | `/api/v1/strategy/evaluate` | `{ "strategy": ["soft", "hard"] }`               |
| POST   | `/api/v1/strategy/best`     | `{ "driver": "..." }`                            |
| POST   | `/api/v1/strategy/best-live` | `{ "driver": "...", "lap": 20 }`                 |

Domain work runs inside the ten-second request budget. Invalid fields
return `422 VALIDATION_ERROR`; unknown drivers return `404 NOT_FOUND`;
timeouts return `408 TIMEOUT`. Strategy bodies accept every catalog compound
(`soft`, `medium`, `hard`, `intermediate`, `wet`); using the wrong tyre family
for the weather changes the lap-time result, never the legality or the
validation outcome. When the scenario has a changing weather timeline
(`mixed`), `/api/v1/strategy/legal` lists every tyre family and prices each
lap at its own condition, so its projected times match `/strategy/best`.
Catalogue endpoints return `503 RATE_LIMITED` only when Jolpica keeps
rate-limiting after the retry budget is exhausted.

## Explain endpoints

| Method | Path                            | Body                                                | Success payload          |
| ------ | ------------------------------- | --------------------------------------------------- | ------------------------ |
| POST   | `/api/v1/explain/legality`      | `{ "driver": "...", "lap": 3 }`                     | `{ "proofTree": {...} }` |
| POST   | `/api/v1/explain/penalty`       | `{ "driver": "...", "lap": 7 }`                     | `{ "proofTree": {...} }` |
| POST   | `/api/v1/explain/penalty-live`  | `{ "driver": "...", "lap": 10 }`                    | `{ "proofTree": {...} }` |
| POST   | `/api/v1/explain/strategy`      | `{ "driver": "...", "strategy": ["soft", "hard"] }` | `{ "proofTree": {...} }` |
| POST   | `/api/v1/explain/best-strategy` | `{ "driver": "..." }`                               | `{ "proofTree": {...} }` |

`/api/v1/explain/penalty-live` always uses the latest live replay session
and rejects laps beyond the current live lap with `422 VALIDATION_ERROR`.

Proof trees are built with `json_codec:proof_tree_to_json/2`. Nodes have
`goal`, `kind`, and `children`; `kind` is one of `fact`, `builtin`,
`rule`, `conjunction`, `negation` or `findall`. A `findall` node also has
`count` (full solution count) and `list` (the first ten solutions,
encoded as text). `best_strategy/3` is explained through the dedicated
`/api/v1/explain/best-strategy` endpoint.

### Enriched (v2) explanations

| Method | Path                          | Body                                                | Success payload |
| ------ | ----------------------------- | --------------------------------------------------- | --------------- |
| POST   | `/api/v1/explain/v2/legality` | `{ "driver": "...", "lap": 3 }`                     | v2 proof node   |
| POST   | `/api/v1/explain/v2/penalty`  | `{ "driver": "...", "lap": 7 }`                     | v2 proof node   |
| POST   | `/api/v1/explain/v2/strategy` | `{ "driver": "...", "strategy": ["soft", "hard"] }` | v2 proof node   |

The v2 endpoints return the dict from `json_codec:proof_subs_to_json/2`
directly. Nodes have `originalGoal`, `boundGoal`, `bindings`, `kind`, and
`children`; `kind` is one of `fact`, `builtin`, `rule`, `conj`, or `neg`.
Negation nodes may include a `reason` of `no_clause`, `all_failed`, or
`depth_exceeded`. The v1 endpoints and payloads are unchanged.

When a goal is not provable, both versions return:

```json
{ "proofTree": null, "reason": "no_proof" }
```

When a proof is found but cannot be serialised, or resolution throws an
existence error, both versions return:

```json
{ "proofTree": null, "reason": "not_explainable" }
```

Explanation requests accept any positive lap number, including laps
outside the scenario, so `penalty(leclerc, 32, _)` is reported as
`no_proof` instead of a validation error.

## Environment variables

| Variable           | Default             | Purpose                                 |
| ------------------ | ------------------- | --------------------------------------- |
| `PORT`             | `8080`              | HTTP port to bind.                      |
| `FRONTEND_ORIGIN`  | (unset)             | Extra allowed CORS origin.              |
| `INGESTER_DB_PATH` | `ingester/cache.db` | SQLite cache used by `scenario=live`.   |
| `LIVE_DB_PATH`     | (unset)             | Live-specific cache override.           |
| `JOLPICA_BASE_URL` | `https://api.jolpi.ca` | Jolpica-F1 base URL for catalogue reads. |
| `TEAM_COLORS_PATH` | resolved from `api/season_roster.pl` | Curated `{constructorId: {primary, secondary}}` colour file. |
| `JOLPICA_FIXTURE_DIR` | `/app/api/fixtures/jolpica` in Compose; unset on the CLI | Serve the catalogue from a checked-in snapshot. Empty keeps the live transport. |
| `F1_SEASONS_START` | `1950`              | First season returned by `/api/v1/seasons`. |
| `CATALOGUE_CACHE_TTL_SECONDS` | `3600`   | Catalogue/standings cache TTL in seconds. |
| `CATALOGUE_CACHE_MAX_ENTRIES` | `64`     | Maximum cached catalogue/standings responses. |
| `CATALOGUE_STALE_RETRY_SECONDS` | `60`   | How long a stale value stays fresh after a failed refresh. |
| `JOLPICA_MAX_ATTEMPTS` | `3`          | Attempts per Jolpica request, including the first. |
| `JOLPICA_RETRY_BASE_MS` | `400`       | Exponential backoff base for `429`/`5xx` retries. |
| `JOLPICA_MAX_RETRY_MS` | `2000`       | Cap for exponential backoff delays. |
| `JOLPICA_MAX_RETRY_AFTER_MS` | `4500` | Cap for server-supplied `Retry-After` delays. |
| `JOLPICA_RETRY_JITTER_MS` | `150`      | Random jitter added to each retry delay. |
| `JOLPICA_MIN_REQUEST_INTERVAL_MS` | `350` | Minimum gap between outbound Jolpica requests. |

CORS always allows `http://localhost:5173`; setting `FRONTEND_ORIGIN`
adds a second origin without removing the Vite development origin.

```bash
PORT=9000 FRONTEND_ORIGIN=https://f1.example.com \
  swipl -g http_server -t halt api/server.pl
```

The legacy `F1_API_PORT` variable and `--port` argument are still
accepted as fallbacks.

## Errors

All API errors use the same JSON shape:

```json
{ "error": { "code": "NOT_FOUND", "message": "No such endpoint." } }
```

Codes: `BAD_REQUEST`, `NOT_FOUND`, `VALIDATION_ERROR`, `TIMEOUT`,
`INTERNAL_ERROR`.

Requests are bounded by a 5-second processing timeout through
`timeouts:with_api_timeout/1`.

## Run the API tests

From the repository root:

```bash
swipl -g run_tests -t halt api/tests/run_api_tests.pl
```

The loader consults every `api/tests/*_tests.pl` file. The health,
season-catalogue, and standings suites start an in-process server on a free
port and make real HTTP requests with `http_open/3`. The catalogue and
standings suites inject `api/tests/fixtures/jolpica` through
`jolpica_client:set_fixture_dir/1`, so they never call Jolpica over the
network.

## Layout

- `server.pl` — server lifecycle, port resolution, CORS configuration and all routes.
- `handlers.pl` — HTTP handlers and exception-to-error translation.
- `validation.pl` — typed request/path validation helpers.
- `jolpica_client.pl` — Jolpica-F1 JSON transport with fixture injection for tests.
- `season_catalogue.pl` — season/calendar/race views.
- `season_roster.pl` — season teams/drivers and curated colour lookup.
- `standings_catalogue.pl` — driver/constructor standings by season and round.
- `podiums_catalogue.pl` — cumulative podium counts derived from season results.
- `api_cache.pl` — shared in-memory LRU cache with TTL.
- `scenario_context.pl` — per-request scenario fact swap with cleanup; `live`
  facts are gathered from the cache before installation.
- `views.pl` — pure JSON response builders.
- `live_stream.pl` — SSE loop, diffing, heartbeats and disconnect handling.
- `../live/live_timing.pl` — live session, timing and event queries.
- `../live/live_championship.pl` — cached season calendar and championship standings.
- `errors.pl` — `api_error/2`, `reply_error/2`, exception translation.
- `timeouts.pl` — ten-second request budget.
- `json_codec.pl` — proof-tree and domain-term JSON encoding.
- `tests/` — API plunit suites and the test loader.
