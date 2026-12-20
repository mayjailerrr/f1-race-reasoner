# Live Scenario Adapter

The `live/` layer is a read-only Prolog adapter over the SQLite cache written
by [`ingester/`](../ingester/). It exposes the same scenario contract as
`data/base_scenario.pl`, so the API can select `scenario=live` without changing
`src/` or the static scenarios.

The adapter reads the **latest cached session** for live timing by default and
the latest cached race season for the calendar and championship standings. The
`/api/v1/live/*` endpoints can instead scope session, timing, events, and the
SSE stream to a calendar race with `?season=&round=`. It does not poll
a network source. It is not a live network feed: the source-agnostic ingester
owns collection and normalization, and the replay runner can write the same
cache from a deterministic fixture. The domain still consumes plain Prolog
facts.

Replay control is the one exception to the read-only rule: the HTTP adapter
writes the `replay_control` table (`state` and `speed`) so the replay runner can
pause or change speed. The `live/` modules themselves still only issue `SELECT`
queries.

## Requirements

- SWI-Prolog 9.0.
- The `prosqlite` pack:

```bash
swipl -g "use_module(library(prolog_pack)), pack_install(prosqlite,[interactive(false)]), halt" -t halt
```

- A populated ingester cache. The ingester creates `ingester/cache.db` by
  default:

```bash
cd ingester
npm ci
npm run build
node dist/cli.js replay --fixtures fixtures
```

## Cache path

`live_db:db_path/1` resolves the database in this order:

1. `INGESTER_DB_PATH`
2. `LIVE_DB_PATH`
3. `ingester/cache.db` (relative to the process working directory)

The adapter only issues `SELECT` queries and never writes to the cache. Missing
files fail instead of creating an empty database.

## Usage

Load the registry and select the live scenario through the normal API context:

```prolog
?- use_module(data/scenario_registry).
?- scenario(live).
true.

?- use_module(api/scenario_context).
?- use_module(src/rules_penalties).
?- init_scenario_context,
   with_scenario(live, penalty(leclerc, 3, Penalty)).
Penalty = five_second_penalty.
```

Replay scenarios use the same cache and the same `live_scenario` module, but keep
distinct API names:

```prolog
?- scenario(replay_2024_monza).
true.

?- scenario_data(replay_2024_monza, live_scenario).
true.

?- init_scenario_context,
   with_scenario(replay_2024_monza, penalty(leclerc, 3, Penalty)).
Penalty = five_second_penalty.
```

Replay scenarios are not snapshotted at startup: every request reads the current
cache, so a running replay is visible through the API. See
[`docs/replay.md`](../docs/replay.md) for the runner and fixture format.

The same contract predicates are available directly from `live_scenario`:

```prolog
?- use_module(live/live_scenario).
?- live_scenario:driver(leclerc, Team).
Team = ferrari.
```

## Schema dependency

The adapter reads these ingester tables and columns:

| Domain predicate | Source |
| ---------------- | ------ |
| `team/1` | `driver.team_name` |
| `driver/2` | `driver.full_name`, `driver.last_name`, `driver.name_acronym`, `driver.team_name` |
| `lap_time/3` | `lap.lap_number`, `lap.lap_duration` joined to `driver` |
| `stint/4` | `stint.compound`, `stint.lap_start`, `stint.lap_end` joined to `driver` |
| `pit_stop/3` | Consecutive stints; lap is `previous.lap_end + 1`, duration is `0.0` |
| `event/4` | `event.lap_number`, `event.category`, `event.flag`, `event.sector`, `event.message` |
| `track_status/2` | `event.message` containing `SAFETY CAR` or `VIRTUAL SAFETY CAR` |
| `compound_pace/3` | Baseline dry pace table; the cache stores compound identity, not pace |
| `compound_pace/4` | Same baseline pace; the cache has a weather timeline, but strategy wiring is tracked in [#98](https://github.com/mayjailerrr/f1-race-reasoner/issues/98) |
| `live_championship:calendar/1` | `session` rows where `session_type = 'Race'`, grouped by the latest `year` |
| `live_championship:standings/2` | Final `position` row per driver in every race of the latest `year` |
| `live_timing:track_board/1` | `track.path_json`, `track.view_box`, `track.source` for SSE circuit geometry |
| `live_timing:intervals/1` | Latest `interval` row per driver for the session |
| `live_timing:weather_timeline/1` | `weather` rows ordered by date |
| `live_timing:current_clock/1` | Latest timestamp across laps, positions, events, track samples, intervals, weather, and session end |

Session selection uses:

```sql
SELECT session_key
FROM session
ORDER BY date_start DESC, session_key DESC
LIMIT 1
```

See [`ingester/SCHEMA.md`](../ingester/SCHEMA.md) for the full cache schema.

## Event mapping

The cache does not contain stable domain event keys. `live_events.pl` maps
race-control messages conservatively:

- `TRACK LIMITS` -> `track_limits` with `turn_N` from `event.sector`, falling
  back to a `TURN N` token in the message
- `UNSAFE RELEASE` -> `unsafe_release` with `released_into(unknown)`
- `OVERTAKE` -> `overtake` with `overtook(unknown)`
- `BLUE FLAG ... IGNORED` -> `blue_flag` with `ignored(unknown)`
- `VSC DELTA` -> `vsc_delta` with `delta(Value)`
- `SAFETY CAR` -> `track_status(Lap, sc)`
- `VIRTUAL SAFETY CAR` / `UNDER VSC` -> `track_status(Lap, vsc)`

Display-only messages such as yellow or red flags, collisions, spins, stopped
cars, time penalties, investigations, and notes stay visible in the raw event
feed but produce no domain fact and therefore never fabricate a penalty.

## Docker

The backend image includes `live/` and installs `prosqlite`. Mount the cache
directory and point the adapter at it:

```bash
docker build -f Dockerfile.backend -t f1-backend .
docker run --rm -p 8080:8080 \
  -v "$(pwd)/ingester:/data" \
  -e INGESTER_DB_PATH=/data/cache.db \
  f1-backend
```

The cache must exist before the container starts. `docker compose up` does not
start the ingester, so `scenario=live` is only usable after a cache has been
created and mounted.

## Tests

The live suite builds an in-memory SQLite fixture and never calls the network:

```bash
swipl -g run_tests -t halt live/tests/run_tests.pl
```

Expected count: 27 tests. The fixture uses a temporary working directory because
`prosqlite` treats `:memory:` as a filename when opening a connection.

## Limitations

- Domain facts and `/live/timing` without `?season=&round=` read only the latest
  session in the cache; the live HTTP endpoints accept optional `season`/`round`
  scoping for session metadata, timing, events, and the SSE stream.
- Calendar and standings expose only the latest cached race season.
- Standings use final classified positions and the standard top-ten points scale;
  sprint points and fastest-lap points are not applied.
- `compound_pace/3` is baseline dry pace, not cache-derived, and
  `compound_pace/4` ignores the lap for the same reason.
- `pit_stop/3` duration is always `0.0`.
- Overtake details are `overtook(unknown)`; no position-delta inference yet.
- The adapter is read-only and has no real-time logic.
