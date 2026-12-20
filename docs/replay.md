# Replay Mode

Replay mode turns a recorded race into a deterministic, clocked feed for the
`/live` page and the API. It is the mandatory demo and CI path: a fixture is
replayed at 1x, 10x, or 100x, and every observer sees the same frames in the
same order without network access.

The replay runner writes into the same SQLite cache used by the source-agnostic
ingester (Jolpica-F1 historical, replay/fixture, or optional OpenF1). The API
reads that cache through `scenario(live)` and the registered replay names
`replay_2024_monza` and `replay_2024_spa`. The source policy and OpenF1
authentication requirement are recorded in
[data-sources.md](data-sources.md).

The replay runner accepts legacy schema v1 fixtures and schema v2 race packs.
The v2 pack contract (provenance, track/progress/weather/intervals) is documented
in [race-packs.md](race-packs.md) and implemented in
[#96](https://github.com/mayjailerrr/f1-race-reasoner/issues/96). The bundled
Jolpica-derived fixtures stay at v1; the three core packs in
`ingester/replay/packs/` use v2 and replay into the `track`, `track_sample`,
`interval`, and `weather` tables.

## Quick start

```bash
docker compose -f docker-compose.replay.yml up replay
```

Open <http://localhost:13000/live>. The replay service waits for the backend and
frontend health checks, resets the replay cache, then streams a race at
`REPLAY_SPEED=10`. The `/live` page shows the circuit map and timing board; the
`/` race page detects the replay session and shows the replay lap chart. The
Monza fixture takes about 2.5 minutes at 10x. Use `Ctrl+C` to stop;
`docker compose -f docker-compose.replay.yml down -v` removes the replay
volume.

Run the pieces manually:

```bash
docker compose -f docker-compose.replay.yml up --build -d --wait backend frontend
docker compose -f docker-compose.replay.yml up replay
```

Run the replay runner locally:

```bash
cd ingester
npm ci
npm run build
REPLAY_RACE=replay_2024_monza \
REPLAY_SPEED=10 \
INGESTER_DB_PATH=replay.db \
node dist/cli.js replay-session
```

During development use `npm run replay:dev` from `ingester/`.

## Configuration

| Variable | Default | Purpose |
| --- | --- | --- |
| `REPLAY_RACE` | `replay_2024_monza` | Fixture name; loads `<fixture-dir>/<name>.json`. |
| `REPLAY_SPEED` | `10` | Playback multiplier. Must be greater than zero. |
| `REPLAY_FIXTURE_DIR` | `replay/fixtures` | Directory containing replay fixtures. |
| `REPLAY_FIXTURE` | unset | Explicit fixture path; overrides the race name path. |
| `REPLAY_RESET` | `true` | Delete previous cache rows before replaying. |
| `INGESTER_DB_PATH` | `cache.db` | SQLite cache path shared with the API. |
| `REPLAY_BACKEND_PORT` | `18080` | Host port for the replay backend. |
| `REPLAY_FRONTEND_PORT` | `13000` | Host port for the replay frontend. |

## Replay controls

The runner stores `state` (`playing` or `paused`) and `speed` in the
`replay_control` SQLite table before the first frame. It re-reads that table
while waiting between frames, so pause takes effect without applying another
frame and a speed change applies to the remaining interval. `REPLAY_RESET=true`
resets both keys to `playing` at `REPLAY_SPEED` when a run starts.

The HTTP adapter exposes the same state:

```bash
curl http://localhost:8080/api/v1/live/control
curl -X POST http://localhost:8080/api/v1/live/control \
  -H 'Content-Type: application/json' \
  -d '{"action":"pause"}'
curl -X POST http://localhost:8080/api/v1/live/control \
  -H 'Content-Type: application/json' \
  -d '{"action":"setSpeed","speed":100}'
curl -X POST http://localhost:8080/api/v1/live/control \
  -H 'Content-Type: application/json' \
  -d '{"action":"play"}'
```

`setSpeed` accepts `0.1` through `1000`. Pausing freezes the replay clock; the
API continues to serve the last committed cache snapshot. The API and runner
share the WAL-mode cache, and both set a SQLite busy timeout so short control
writes do not block replay frames.

Speed examples for the bundled Monza fixture (about 24.8 simulated minutes):

| Speed | Wall-clock duration |
| --- | --- |
| 1x | ~24.8 min |
| 10x | ~2.5 min |
| 100x | ~15 s |

The bundled Spa fixture is about 26 simulated minutes.

### Jolpica-derived fixtures

The repository also contains full-race replay fixtures generated from committed
Jolpica-F1 snapshots:

| `REPLAY_RACE` | Session | Simulated replay duration | Drivers |
| --- | --- | --- | --- |
| `replay_2024_bahrain` | 2024 Bahrain Grand Prix | ~93.3 min | 20 |
| `replay_2024_monza_jolpica` | 2024 Italian Grand Prix | ~76.0 min | 20 |
| `replay_2024_abu_dhabi` | 2024 Abu Dhabi Grand Prix | ~88.0 min | 20 |

The replay duration includes trailing cars completing their own laps. The
chequered flag (`SESSION FINISHED`) and the final classification positions are
timestamped when the leader completes the final lap, about 1.3 minutes earlier
in each fixture.

The synthetic `replay_2024_monza` name stays the default for the short demo and
Playwright test. The Jolpica-derived Monza fixture uses the
`replay_2024_monza_jolpica` name to avoid changing that timing-sensitive path.

Run one of the full fixtures locally:

```bash
cd ingester
npm run build
REPLAY_RACE=replay_2024_bahrain \
REPLAY_SPEED=1000 \
INGESTER_DB_PATH=replay-bahrain.db \
node dist/cli.js replay-session
```

The raw `results.json`, `laps.json`, and `pitstops.json` snapshots are under
`ingester/replay/fixtures/2024_bahrain/`, `2024_monza/`, and
`2024_abu_dhabi/`. Source URLs, fetch/rebuild commands, and the Jolpica
CC BY-NC-SA 4.0 attribution are documented in
[`ingester/replay/fixtures/README.md`](../ingester/replay/fixtures/README.md).
The replay runner does not read the raw directories directly; it reads the
generated `replay_2024_*.json` files.

## Replay semantics

The runner builds a sorted timeline from the fixture:

1. The session row is inserted with `date_end = null`.
2. Drivers are inserted at `session.date_start`.
3. A stint is scheduled at the `date_start` of its `lap_start`.
4. A lap is scheduled at `date_start + lap_duration`.
5. Positions and race-control events are scheduled at their `date`.
6. If the fixture has no `FINISHED` or `CHEQUERED` message, the runner appends a
   `SESSION FINISHED` event on the last lap.
7. The session `date_end` is set to the last timeline timestamp, which includes
   trailing cars finishing after the leader.
8. Actions at the same timestamp are ordered: session, drivers, stints,
   positions, laps, events, then session end. The runner waits
   `(frame_time - previous_time) / speed` between frames and writes each frame
   in its own SQLite transaction. The `source` column is set to `replay`.

`REPLAY_RESET=true` removes previous cache rows before the first frame, so a
replay is reproducible and does not mix with an earlier session. The `compound`
reference table is preserved.

### Generated fixture timing

The Jolpica-derived fixtures (`replay_2024_bahrain`,
`replay_2024_monza_jolpica`, `replay_2024_abu_dhabi`) are built by
`ingester/scripts/build-replay-fixture.ts` with driver-specific timing:

* lap 1 starts at `session.date_start` for every driver;
* each later lap starts at that driver's previous start plus that driver's
  previous `lap_duration`;
* the order for lap `N` is timestamped when the leader completes lap `N` (the
  earliest completion of that lap number);
* the final classification and `SESSION FINISHED` are timestamped when the
  leader completes the final lap;
* trailing cars keep their own completion timestamps, so they cross the line
  after the leader and the replay ends at the last timeline action.

The builder reads an optional `compounds.json` in the raw snapshot directory to
restore curated tyre compounds, keyed by `"<driver_number>:<lap_start>"`.
Jolpica does not publish compounds; without the overlay stints use `unknown`.
An overlay entry that matches no stint fails the build instead of silently
losing data.

## Fixture format

A replay fixture is one JSON object with `schemaVersion: 1` or `2`. The v1
format below is a strict subset of the v2 race-pack contract in
[race-packs.md](race-packs.md); v2 packs may add `provenance`, `weather`,
`intervals`, `track`, and `progress`, and missing v2 fields default to empty.
Track samples (`progress` rows) are replayed in batches of one action per
simulated second so large packs stay deterministic without flooding the cache.

```json
{
  "schemaVersion": 1,
  "race": "replay_2024_monza",
  "session": {
    "session_key": 20240901,
    "meeting_key": 20240901,
    "year": 2024,
    "session_name": "Italian Grand Prix",
    "session_type": "Race",
    "country_name": "Italy",
    "location": "Monza",
    "circuit_short_name": "Monza",
    "date_start": "2024-09-01T13:00:00+00:00",
    "date_end": null,
    "is_cancelled": false
  },
  "drivers": [],
  "stints": [],
  "laps": [],
  "positions": [],
  "race_control": []
}
```

### Top-level fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `schemaVersion` | integer | yes | `1` for legacy fixtures or `2` for race packs; see [race-packs.md](race-packs.md). |
| `race` | string | yes | Must match `REPLAY_RACE` and the file name. |
| `session` | object | yes | Must contain integer `session_key` and ISO `date_start`. |
| `drivers` | array | yes | May be empty; drives the timing board. |
| `stints` | array | yes | Each stint needs `driver_number`, `lap_start`, `lap_end`, `compound`. |
| `laps` | array | yes | Each lap needs `driver_number`, `lap_number`, `date_start`, `lap_duration`. |
| `positions` | array | yes | Each sample needs `date`, `driver_number`, `position`. |
| `race_control` | array | yes | Each event needs `date` and `message`; `category`, `lap_number`, `driver_number`, `sector` are optional. |

The runner injects `session_key` and `meeting_key` into every child record when
they are missing. Extra OpenF1 fields are ignored by the runner and preserved in
SQLite only when the store has a matching column.

### Drivers

The timing board uses `driver_number`, `full_name`, `last_name`,
`name_acronym`, `team_name`, and `team_colour`. OpenF1's raw driver records work
unchanged.

### Laps and timing

`date_start` is when the lap began. The replay runner schedules the lap row at
`date_start + lap_duration`, so the timing board sees a completed lap at the end
of the lap rather than at the start. Sector fields are optional.

Generated fixtures give every driver their own lap starts: lap 1 at
`session.date_start`, then each lap at the previous lap's start plus its
duration. This is what makes per-driver race time, gaps, and overtakes real;
the API derives `lapStartedAt`, `lapDuration`, `gap`, and `interval` from the
cached laps and the session start. The timing row exposes the start of the
in-progress lap (the end of the last completed lap), so the UI can place a car
mid-lap once the animation in
[#93](https://github.com/mayjailerrr/f1-race-reasoner/issues/93) lands.

### Positions

Positions are point-in-time samples. A fixture can contain one sample per lap or
many samples per lap. The timing board reads the latest sample and computes gaps
from the cached lap times.

Generated fixtures timestamp the order for each lap at the leader's completion
of that lap, and the final classification at the leader's final-lap completion.
The position sample therefore reflects road order at a meaningful instant
rather than at a synthetic session-wide lap boundary.

### Race control

`race_control` is the source of penalties and track status. Mapping lives in
`live/live_events.pl` and covers the honest subset below:

* `TRACK LIMITS ... TURN N` maps to `track_limits` and `turn_N`; the sector
  column is preferred and the turn number in the message is the fallback.
* `UNSAFE RELEASE` maps to `unsafe_release`.
* `OVERTAKE ... UNDER SAFETY CAR/VSC` maps to `overtake`; the safety-car period
  supplies `track_status(Lap, sc)` or `track_status(Lap, vsc)`.
* `SAFETY CAR` maps to `track_status(Lap, sc)`.
* `VIRTUAL SAFETY CAR` (or `UNDER VSC`) maps to `track_status(Lap, vsc)`.
* `BLUE FLAG ... IGNORED` maps to `blue_flag`.
* `VSC DELTA` maps to `vsc_delta`.

Flags (`YELLOW`, `DOUBLE YELLOW`, `RED FLAG`), `COLLISION`, `SPIN`, `STOPPED`,
`TIME PENALTY`, `UNDER INVESTIGATION`, and `NOTED` are display-only race-control
messages. They remain visible in the event feed but never create a domain event
or a penalty. Any other unmapped message is likewise shown without a penalty.

Use `category: "RaceControl"` for driver incidents, `category: "SafetyCar"` with
`scope: "Track"` for safety-car periods, and `category: "SessionStatus"` for
`SESSION STARTED` and `SESSION FINISHED`. Generated fixtures can include a
hand-curated `race_control.json` next to the raw Jolpica snapshots; when it is
absent the builder emits only `SESSION STARTED` and `SESSION FINISHED`.

## Recording a new race from OpenF1 (optional)

OpenF1 is not required for replay or demos. Outside live F1 session windows its
historical endpoints (2023 onward) are free and unauthenticated; during a live
session a paid API key is required and even historical endpoints are blocked for
unauthenticated clients. Capture is build-time only, never in CI or at runtime;
see [data-sources.md](data-sources.md) §3 and §11. When authorized, pick a
session key from the OpenF1 sessions endpoint, then download the arrays that a
replay fixture needs:

```bash
SESSION_KEY=20240901
RACE=replay_2024_monza
OUT=/tmp/$RACE
mkdir -p "$OUT"

curl -fsS "https://api.openf1.org/v1/sessions?session_key=$SESSION_KEY" > "$OUT/sessions.json"
curl -fsS "https://api.openf1.org/v1/drivers?session_key=$SESSION_KEY" > "$OUT/drivers.json"
curl -fsS "https://api.openf1.org/v1/stints?session_key=$SESSION_KEY" > "$OUT/stints.json"
curl -fsS "https://api.openf1.org/v1/laps?session_key=$SESSION_KEY" > "$OUT/laps.json"
curl -fsS "https://api.openf1.org/v1/position?session_key=$SESSION_KEY" > "$OUT/positions.json"
curl -fsS "https://api.openf1.org/v1/race_control?session_key=$SESSION_KEY" > "$OUT/race_control.json"

jq -n \
  --arg race "$RACE" \
  --slurpfile sessions "$OUT/sessions.json" \
  --slurpfile drivers "$OUT/drivers.json" \
  --slurpfile stints "$OUT/stints.json" \
  --slurpfile laps "$OUT/laps.json" \
  --slurpfile positions "$OUT/positions.json" \
  --slurpfile raceControl "$OUT/race_control.json" \
  '{
    schemaVersion: 1,
    race: $race,
    session: ($sessions[0][0] | .date_end = null),
    drivers: $drivers[0],
    stints: $stints[0],
    laps: $laps[0],
    positions: $positions[0],
    race_control: $raceControl[0]
  }' > "ingester/replay/fixtures/$RACE.json"
```

Then register the name in `data/scenario_registry.pl`:

```prolog
scenario(replay_2024_monza).
scenario_name(live_scenario, replay_2024_monza).
```

Validate the fixture before using it in a demo:

```bash
cd ingester
REPLAY_RACE=replay_2024_monza \
REPLAY_SPEED=1000 \
INGESTER_DB_PATH=/tmp/replay-check.db \
node dist/cli.js replay-session
```

A full OpenF1 race produces a large fixture because `position` contains many
samples. Trim drivers, laps, or position samples for a short demo, but keep the
lap `date_start` values consistent with the positions you keep.

## Tests

```bash
cd ingester
npm run typecheck
npx vitest run tests/replay.test.ts tests/replay-fixtures.test.ts tests/cli.test.ts
```

The Playwright flow starts the replay stack on ports `18081`/`13001`, replays
Monza at 20x, and waits for `L15` and `SESSION FINISHED` on `/live`:

```bash
cd frontend
npm run test:e2e -- e2e/replay.spec.ts
```
