# Ingester schema

The cache is a single SQLite database (default `cache.db`). It is opened with
`PRAGMA foreign_keys = ON` and `PRAGMA journal_mode = WAL`, so the ingester can
write while another local process reads a consistent snapshot.

All timestamps are stored as ISO 8601 strings. Adapter-specific arrays, such as
OpenF1 lap mini-sectors, are stored as compact JSON text; every other field is a
scalar column.

## Entity relationship

```text
session 1───* driver
session 1───* lap
session 1───* position
session 1───* stint
session 1───* event
session 1───* car_data
session 1───* track_sample
session 1───* interval
session 1───* weather
session 1───1 track
compound 1──* stint
```

`session_key` is the adapter session identifier. `driver_number` is the adapter
driver identifier inside that session. Jolpica uses `year * 1000 + round` for
`session_key` and the Ergast permanent driver number for `driver_number`.

## Tables

### `session`

One row per ingested session.

| Column | Type | Notes |
| --- | --- | --- |
| `session_key` | INTEGER PK | Adapter session key; Jolpica uses `year * 1000 + round`. |
| `meeting_key` | INTEGER | Source meeting key; Jolpica uses the race round. |
| `year` | INTEGER | Season. |
| `round` | INTEGER | Calendar round within the season; nullable for sessions without a known round. |
| `track_source` | TEXT | `real`, `derived`, or `synthetic`; labels how track geometry and progress were produced. Nullable. |
| `session_name` | TEXT | e.g. `Race`, `Practice 2`. |
| `session_type` | TEXT | e.g. `Race`, `Practice`. |
| `country_name` | TEXT | Host country. |
| `location` | TEXT | City or venue location. |
| `circuit_short_name` | TEXT | Circuit label. |
| `date_start` | TEXT | UTC start. |
| `date_end` | TEXT | UTC end. |
| `is_cancelled` | INTEGER | Boolean stored as `0`/`1`. |
| `source` | TEXT | `jolpica`, `live`, `fixture`, or `replay`. |
| `updated_at` | TEXT | Ingester write time. |

### `driver`

One row per driver in a session.

| Column | Type | Notes |
| --- | --- | --- |
| `session_key` | INTEGER PK, FK | References `session`. |
| `driver_number` | INTEGER PK | Source driver number; Jolpica uses the Ergast `permanentNumber`. |
| `meeting_key` | INTEGER | Source meeting key; Jolpica uses the race round. |
| `broadcast_name` | TEXT | TV name. |
| `full_name` | TEXT | Full name. |
| `name_acronym` | TEXT | Three-letter acronym. |
| `team_name` | TEXT | Team. |
| `team_colour` | TEXT | Hex colour without `#`. |
| `first_name` | TEXT | First name. |
| `last_name` | TEXT | Last name. |
| `headshot_url` | TEXT | Portrait URL. |
| `country_code` | TEXT | Source country code; may be unset. |
| `updated_at` | TEXT | Ingester write time. |

Primary key: `(session_key, driver_number)`.

### `compound`

Reference table for tyre compounds. Known compounds are seeded at schema
creation: `soft`, `medium`, `hard`, `intermediate`, `wet`, `unknown`. Unknown
compounds discovered in stints are added automatically with a title-cased
display name and sort order `50`.

| Column | Type | Notes |
| --- | --- | --- |
| `code` | TEXT PK | Lower-case compound code, e.g. `soft`. |
| `display_name` | TEXT | Human-readable name. |
| `is_wet` | INTEGER | `1` for intermediate/wet, otherwise `0`. |
| `sort_order` | INTEGER | Soft=1, medium=2, hard=3, inter=4, wet=5. |
| `updated_at` | TEXT | Ingester write time. |

### `lap`

One row per driver lap.

| Column | Type | Notes |
| --- | --- | --- |
| `session_key` | INTEGER PK, FK | References `session`. |
| `driver_number` | INTEGER PK | Driver. |
| `lap_number` | INTEGER PK | Sequential lap. |
| `meeting_key` | INTEGER | Source meeting key; Jolpica uses the race round. |
| `date_start` | TEXT | Approximate lap start. |
| `lap_duration` | REAL | Seconds; may be null while the lap is in progress. |
| `duration_sector_1` | REAL | Sector 1 seconds. |
| `duration_sector_2` | REAL | Sector 2 seconds. |
| `duration_sector_3` | REAL | Sector 3 seconds. |
| `i1_speed` | REAL | Intermediate 1 speed. |
| `i2_speed` | REAL | Intermediate 2 speed. |
| `st_speed` | REAL | Speed trap. |
| `is_pit_out_lap` | INTEGER | Boolean stored as `0`/`1`. |
| `segments_sector_1` | TEXT | JSON array of mini-sector status codes. |
| `segments_sector_2` | TEXT | JSON array. |
| `segments_sector_3` | TEXT | JSON array. |
| `updated_at` | TEXT | Ingester write time. |

Primary key: `(session_key, driver_number, lap_number)`. Laps are fetched in
full on every poll so an in-progress lap can be updated with its final duration.

### `position`

One row per position update.

| Column | Type | Notes |
| --- | --- | --- |
| `session_key` | INTEGER PK, FK | References `session`. |
| `driver_number` | INTEGER PK | Driver. |
| `date` | TEXT PK | UTC update time. |
| `meeting_key` | INTEGER | Source meeting key; Jolpica uses the race round. |
| `position` | INTEGER | Race position, starting at `1`. |
| `updated_at` | TEXT | Ingester write time. |

Primary key: `(session_key, driver_number, date)`. The table name is quoted in
SQL because `position` is also a common SQL function name.

### `stint`

One row per driver stint.

| Column | Type | Notes |
| --- | --- | --- |
| `session_key` | INTEGER PK, FK | References `session`. |
| `driver_number` | INTEGER PK | Driver. |
| `stint_number` | INTEGER PK | Sequential stint. |
| `meeting_key` | INTEGER | Source meeting key; Jolpica uses the race round. |
| `lap_start` | INTEGER | First lap of the stint. |
| `lap_end` | INTEGER | Last lap of the stint. |
| `compound` | TEXT FK | References `compound.code`. |
| `tyre_age_at_start` | INTEGER | Tyre age in laps at stint start. |
| `updated_at` | TEXT | Ingester write time. |

Primary key: `(session_key, driver_number, stint_number)`. Stint compounds are
normalized to lower case and inserted into `compound` before the stint row.

### `event`

Race-control, session-status, and pit-stop events from the active adapter.

| Column | Type | Notes |
| --- | --- | --- |
| `event_key` | TEXT PK | SHA-1 of the normalized event fields. |
| `session_key` | INTEGER FK | References `session`. |
| `meeting_key` | INTEGER | Source meeting key; Jolpica uses the race round. |
| `date` | TEXT | UTC event time. |
| `driver_number` | INTEGER | Nullable for session-wide events. |
| `lap_number` | INTEGER | Nullable. |
| `category` | TEXT | e.g. `SessionStatus`, `Flag`, `SafetyCar`. |
| `flag` | TEXT | e.g. `YELLOW`, `GREEN`. |
| `scope` | TEXT | e.g. `Track`, `Driver`, `Sector`. |
| `sector` | INTEGER | Nullable sector. |
| `qualifying_phase` | INTEGER | Nullable qualifying phase. |
| `message` | TEXT | Human-readable message. |
| `updated_at` | TEXT | Ingester write time. |

`event_key` is deterministic: re-ingesting the same event updates the existing
row instead of creating a duplicate. Sources without a stable event id are
hashed from their normalized fields. Jolpica pit stops are stored with
`category = PitStop` and a message containing the stop duration.

### `car_data`

Per-driver telemetry samples from OpenF1 `/v1/car_data`; empty for Jolpica.

| Column | Type | Notes |
| --- | --- | --- |
| `session_key` | INTEGER PK, FK | References `session`. |
| `driver_number` | INTEGER PK | Driver. |
| `date` | TEXT PK | UTC sample time. |
| `meeting_key` | INTEGER | Source meeting key; Jolpica uses the race round. |
| `rpm` | INTEGER | Engine RPM. |
| `speed` | INTEGER | km/h. |
| `n_gear` | INTEGER | Gear, `0` for neutral. |
| `throttle` | INTEGER | Percentage. |
| `brake` | INTEGER | `100` pressed, `0` released. |
| `drs` | INTEGER | DRS status code; nullable. |
| `updated_at` | TEXT | Ingester write time. |

Primary key: `(session_key, driver_number, date)`. This table is an addition to
the minimum schema so the implemented car-data client has a durable target.
OpenF1 fetches it per driver with a `date>` cursor, which keeps live polling
incremental.

### `replay_control`

Key/value replay controls shared by the HTTP adapter and the replay runner.

| Column | Type | Notes |
| --- | --- | --- |
| `key` | TEXT PK | `state` or `speed`. |
| `value` | TEXT | `playing`, `paused`, or a decimal speed multiplier. |
| `updated_at` | TEXT | Last control write time. |

The runner initializes `state = playing` and `speed = REPLAY_SPEED` when
`REPLAY_RESET=true`, then polls the table before each frame. The API validates
writes: `setSpeed` accepts `0.1` through `1000`.

## Race-pack tables ([#96](https://github.com/mayjailerrr/f1-race-reasoner/issues/96))

The v2 race-pack data defined in
[`docs/race-packs.md`](../docs/race-packs.md) is stored in four tables plus the
two nullable `session` columns listed above. `initDb` migrates existing cache
files: it checks `PRAGMA table_info(session)` and adds missing `round` and
`track_source` columns with `ALTER TABLE session ADD COLUMN`.

### `track_sample`

Progress along the captured circuit centreline, replayed in per-simulated-second
batches.

| Column | Type | Notes |
| --- | --- | --- |
| `session_key` | INTEGER PK, FK | References `session`. |
| `driver_number` | INTEGER PK | Driver. |
| `date` | TEXT PK | UTC sample time; pack field `date`. |
| `lap_number` | INTEGER | Lap the sample belongs to. |
| `progress` | REAL | Fraction `p` in `[0, 1]` along the lap; pack field `p` is mapped to `progress`. |

Primary key: `(session_key, driver_number, date)`.

### `interval`

Exact broadcast intervals when a pack provides them. When no row exists the
timing board derives gaps from cumulative lap times.

| Column | Type | Notes |
| --- | --- | --- |
| `session_key` | INTEGER PK, FK | References `session`. |
| `driver_number` | INTEGER PK | Driver. |
| `date` | TEXT PK | UTC sample time. |
| `gap_to_leader` | REAL | Seconds; nullable. |
| `interval` | REAL | Seconds to the car ahead; nullable. |

Primary key: `(session_key, driver_number, date)`.

### `weather`

Chronological weather samples from the pack `weather` array.

| Column | Type | Notes |
| --- | --- | --- |
| `session_key` | INTEGER PK, FK | References `session`. |
| `date` | TEXT PK | UTC sample time. |
| `air_temp` | REAL | Air temperature; nullable. |
| `track_temp` | REAL | Track temperature; nullable. |
| `rainfall` | INTEGER | `0` or `1`; nullable. |
| `humidity` | REAL | Relative humidity; nullable. |
| `wind_speed` | REAL | Wind speed; nullable. |
| `wind_direction` | REAL | Wind direction in degrees; nullable. |

Primary key: `(session_key, date)`.

### `track`

Circuit geometry, one row per session.

| Column | Type | Notes |
| --- | --- | --- |
| `session_key` | INTEGER PK, FK | References `session`. |
| `path_json` | TEXT | JSON array of `{x, y}` points forming a closed loop; source pack field `path` is serialized here. |
| `view_box` | TEXT | SVG-style viewBox, e.g. `0 0 1000 700`; pack field `viewBox` maps to `view_box`. |
| `source` | TEXT | `real`, `derived`, or `synthetic`. |

Replay writes these tables through the v2 `track`, `track_sample`, `interval`,
and `weather` actions in `ingester/src/replay_session.ts`; v1 fixtures continue
to replay with the v1 actions and leave the new tables empty. Validation rules
and pack field definitions are in [race-packs.md](../docs/race-packs.md) §2 and
§4.

## Indexes

```text
lap(session_key)
position(session_key, date)
stint(session_key)
event(session_key, date)
car_data(session_key, date)
track_sample(session_key, date)
interval(session_key, date)
weather(session_key, date)
```

## Source endpoints

Jolpica-F1 (default):

| Table | Jolpica endpoint | Mapping |
| --- | --- | --- |
| `session` | `/ergast/f1/{year}.json` | One per completed race; `session_key = year * 1000 + round`. |
| `driver` | `/ergast/f1/{year}/{round}/results.json` | One per finishing entry; team and permanent number come from the result. |
| `lap` | `/ergast/f1/{year}/{round}/laps.json` | One per driver/lap timing row; lap start is synthesized from the race start. |
| `position` | `/ergast/f1/{year}/{round}/laps.json` | Per-lap positions; timestamps are synthesized deterministically. |
| `stint` | `/ergast/f1/{year}/{round}/pitstops.json` | Derived from pit-stop boundaries; `compound = unknown`. |
| `event` | `/ergast/f1/{year}/{round}/pitstops.json` | One `PitStop` event per stop, preserving duration. |
| `car_data` | not available | Left empty. |
| `compound` | not available | Seeded rows only; stints use `unknown`. |

OpenF1 (optional):

| Table | OpenF1 endpoint |
| --- | --- |
| `session` | `/v1/sessions` |
| `driver` | `/v1/drivers` |
| `lap` | `/v1/laps` |
| `position` | `/v1/position` |
| `stint` | `/v1/stints` |
| `event` | `/v1/race_control` |
| `car_data` | `/v1/car_data` |
| `compound` | derived from `stint.compound` |
