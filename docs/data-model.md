# Data Model: F1 RaceReasoner

## 1. Introduction
This document defines the core entities (predicates) and their arguments (arity) that will be used to model the Formula 1 race scenario. The model is designed to be declarative, simple, and optimized for rule evaluation and recursion. 

The dry scenario's entities are represented as Prolog facts in
`data/base_scenario.pl`. The registry in `data/scenario_registry.pl` lets the
API and tests select a scenario by name instead of importing a scenario module
directly.

## 2. Scenarios

A scenario is a named set of race facts. The registry exports:

* `scenario(?Name)` — enumerates registered scenario names. The registry
  currently exposes `dry`, `wet`, `sprint`, `mixed`, `live`,
  `replay_2024_monza`, and `replay_2024_spa`.
* `scenario_name(+Module, ?Name)` — maps the module that owns the facts to the
  API scenario name. For example, `scenario_name(base_scenario, dry)`.
* `scenario_data(+Name, -Module)` — returns the module that owns the facts. For
  example, `scenario_data(dry, base_scenario)`.

Every scenario module must supply the following predicates with exactly these
arities and the semantics described in §3:

* `team/1`
* `driver/2`
* `compound_pace/3`
* `compound_pace/4`
* `track_status/2`
* `lap_time/3`
* `stint/4`
* `pit_stop/3`
* `event/4`

`compound_pace/3` is the legacy dry-baseline view kept for the MVP strategy
module. `compound_pace/4` is the weather-aware view:
`compound_pace(Compound, Lap, BaseTime, Degradation)`, where `Lap` selects the
weather at that lap through `weather/2` (or `dry` when no timeline exists).

A scenario module may also supply the optional predicate `weather/2`, with the
signature `weather(Lap, Condition)`. `Condition` must be one of `dry`, `wet`,
`intermediate`, or `mixed`. The predicate is optional: when a module does not
define it, the scenario is dry on every lap, matching the behaviour before the
weather timeline existed. `scenario_weather(+Name, +Lap, -Condition)` in the
registry applies that default for callers, and `weather_condition(?Condition)`
enumerates the allowed conditions.

The registry does not copy, rewrite, or validate the facts; it only names the
module that owns them. `data/base_scenario.pl` remains the `dry` scenario and is
loaded by the registry. The wet, sprint, and mixed modules are loaded
independently and must satisfy the same contract. The live module reads the
ingester SQLite cache instead of static facts. The replay scenarios also map to
`live_scenario`; they differ only by API name and share the current replay
cache.

### 2.1 Dry (baseline)

`data/base_scenario.pl` is the baseline 15-lap race. It uses soft/medium/hard
degradation of 0.8/0.4/0.2 s per lap, declares Safety Car periods on laps 6-8
and a Virtual Safety Car period on lap 10. It records eight events: a
track-limits violation on lap 3, an unsafe release on lap 6, an illegal overtake
under Safety Car on lap 7, a DRS use under Safety Car on lap 8, an ignored blue
flag on lap 9, a positive VSC delta on lap 10, a compliant VSC delta on lap 10,
and a legal overtake on lap 12. Its legality, penalty, and strategy behaviour is
the reference against which the other scenarios are compared.

The compound catalog also includes `intermediate` and `wet`, curated at about
103% and 110% of the dry medium pace. Because the dry scenario has no
`weather/2` timeline, `compound_pace/4` resolves every lap as dry and the
legacy `compound_pace/3` values remain the dry baseline.

### 2.2 Wet

`data/wet_scenario.pl` keeps the same teams, drivers, and 15-lap horizon, but
makes the race wetter and more incident-heavy. Degradation rises to 1.2/0.8/0.5
s per lap for soft/medium/hard, so softer compounds lose their advantage faster.
Track status is more volatile: VSC on lap 3, Safety Car on laps 4-6, VSC on lap
7, Safety Car on lap 8, and VSC on lap 9. The wet-only events include an illegal
overtake under VSC on lap 3 and track-limits violations on laps 5 and 9. Legality
checks therefore find more illegal actions; penalties map the VSC overtakes to
`drive_through`, the track-limits laps to `five_second_penalty`, and the lap-6
unsafe release to `ten_second_penalty`. The higher degradation also changes
strategy times and makes longer stints on harder compounds comparatively more
attractive than in the dry race.

### 2.3 Sprint

`data/sprint_scenario.pl` is a 10-lap sprint with the same teams and drivers.
It keeps the dry compound pace, declares a single VSC period on lap 5, and has
one event: an illegal overtake under VSC on lap 5. Stints are simpler than dry:
Leclerc runs soft on laps 1-5 and medium on laps 6-10, Verstappen and Hamilton
run medium for all 10 laps, and only Leclerc makes a pit stop. Legality checks
see one illegal action instead of the dry race's six. The shorter horizon
reduces the number of laps to distribute across stints and the number of viable
strategy combinations, and the single VSC event limits the penalty surface to
one `drive_through`. The scenario data stops at lap 10. The API's
`scenario_context` installs the selected scenario's maximum lap as
`strategy:race_laps/1`; direct CLI use still sees the dry 15-lap default unless
it goes through the scenario context.

### 2.4 Mixed

`data/mixed_scenario.pl` uses the same teams, drivers, compounds, track status,
lap times, stints, pit stops, and events as the dry race, and adds the optional
`weather/2` timeline. Laps 1-7 are `dry`, laps 8-12 are `wet`, and laps 13-15
are `dry` again, so the race starts dry, becomes wet on lap 8, and dries out on
lap 13. Its `compound_pace/4` therefore returns dry-compound pace on laps 1-7
and 13-15 and wet-weather pace on laps 8-12. It is the reference scenario for the
weather contract. Scenarios that do not declare `weather/2` remain dry on every
lap through the registry default.

### 2.5 Live

`live/live_scenario.pl` is a read-only adapter over the SQLite cache written by
`ingester/`. It selects the latest session by `date_start` and exposes the same
contract predicates as the static scenarios. The cache does not store
domain event keys or pit-stop durations, so `live_events.pl` maps the honest
subset of race-control messages (track limits, unsafe releases, overtakes under
safety car, blue flags, VSC deltas, and safety-car state) to the event
vocabulary, `pit_stop/3` is inferred from consecutive stints with duration
`0.0`, and `compound_pace/3` uses the baseline dry pace table. `compound_pace/4` ignores the lap because the cache has no weather
timeline. The adapter is not a live OpenF1 feed and does not modify `src/` or
`data/`. See [../live/README.md](../live/README.md) for the schema mapping.

The cache stores progress, interval, weather, and track data in the race-pack
tables specified in §5 and [race-packs.md](race-packs.md), added in
[#96](https://github.com/mayjailerrr/f1-race-reasoner/issues/96). The timing
work in
[#92](https://github.com/mayjailerrr/f1-race-reasoner/issues/92) exposes timing
correctness (`lapStartedAt`, `lapDuration`, derived `gap`/`interval`, and the
session `clock`); the live session also exposes `trackSource` once v2 packs
populate the new tables.

### 2.6 Replay

`replay_2024_monza` and `replay_2024_spa` are registered names that map to
`live_scenario`. A replay runner writes the cache from a JSON fixture on a timed
timeline, so the `/live` page and the fact-reading endpoints see a session
advance deterministically at 1x, 10x, or 100x. Unlike static scenarios, replay
scenarios are not snapshotted at startup: each request reads the current cache.
The fixture format and recording recipe are documented in
[replay.md](replay.md).

## 3. Core Entities

### 3.1 Teams and Drivers
*   `team(TeamName)` 
    *   `TeamName`: Atom (e.g., `ferrari`, `red_bull`).
*   `driver(DriverName, TeamName)`
    *   `DriverName`: Atom (e.g., `leclerc`, `verstappen`).
    *   `TeamName`: Atom (must match a `team/1` fact).

### 3.2 Race State & Lap Times
*   `track_status(Lap, Status)`
    *   `Lap`: Integer (1..15).
    *   `Status`: Atom (`green`, `sc`, `vsc`). 
    *   *Note:* If a lap is not explicitly defined, it is assumed to be `green`. Only SC/VSC laps need to be declared.
*   `weather(Lap, Condition)` — optional
    *   `Lap`: Integer (1..15).
    *   `Condition`: Atom (`dry`, `wet`, `intermediate`, `mixed`).
    *   *Note:* Scenarios that omit `weather/2` are dry on every lap. The
        registry exposes `scenario_weather(+Name, +Lap, -Condition)` to apply
        that default.
*   `lap_time(Driver, Lap, TimeSeconds)`
    *   `Driver`: Atom.
    *   `Lap`: Integer.
    *   `TimeSeconds`: Number (e.g., `92.5`).

### 3.3 Tires and Stints
*   `compound_pace(Compound, BaseTime, DegradationPerLap)` — legacy dry baseline
    *   `Compound`: Atom (`soft`, `medium`, `hard`).
    *   `BaseTime`: Number (base lap time in seconds).
    *   `DegradationPerLap`: Number (time lost per lap due to tire wear).
*   `compound_pace(Compound, Lap, BaseTime, DegradationPerLap)` — weather-aware
    *   `Compound`: Atom (`soft`, `medium`, `hard`, `intermediate`, `wet`).
    *   `Lap`: Integer; selects the weather through `weather/2`, default `dry`.
    *   `BaseTime`: Number (base lap time in seconds).
    *   `DegradationPerLap`: Number (time lost per lap due to tire wear).
    *   *Note:* Intermediate is curated at about 103% of the dry medium pace and
        wet at about 110% when they suit the track. Off-family compounds are
        legal but carry a large lap-time penalty: slicks lose roughly 6-8
        seconds per lap on a damp track and 10+ seconds per lap in standing
        water, while wet-weather tyres overheat on a dry track. Wet-weather
        compounds use `data/tyre_pace.pl`; dry compounds keep the scenario's
        legacy pace on dry laps.
*   `stint(Driver, Compound, StartLap, EndLap)`
    *   `Driver`: Atom.
    *   `Compound`: Atom.
    *   `StartLap`: Integer.
    *   `EndLap`: Integer.
    *   *Note:* Represents the exact tire history of a driver.

### 3.4 Events & Incidents
Used to evaluate legality and penalties.

*   `event(Lap, EventType, Driver, Details)`
    *   `Lap`: Integer.
    *   `EventType`: Atom (`track_limits`, `overtake`, `unsafe_release`, `drs_use`, `vsc_delta`, `blue_flag`, `collision`).
    *   `Driver`: Atom (the driver who caused or is involved in the event).
    *   `Details`: Atom or Compound term (e.g., `turn_4`, `overtook(piastri)`, `released_into(hamilton)`, `delta(0.8)`, `ignored(hamilton)`).
*   `pit_stop(Driver, Lap, DurationSeconds)`
    *   `Driver`: Atom.
    *   `Lap`: Integer.
    *   `DurationSeconds`: Number (time spent in the pit lane, e.g., `24.5`).

### 3.5 Strategy Constants (in `src/strategy.pl`)
These are not facts about the race but declarative constants used by the strategy module. See `rules.md` §3 for rationale.

*   `race_laps(TotalLaps)` — total number of laps in the selected scenario (dry default 15).
*   `max_stints(Max)` — maximum stints per legal strategy (3).
*   `pit_stop_loss(Seconds)` — fixed time penalty per pit stop (25 s).

### 3.6 Season roster (read-only API)

The season catalogue exposes two read-only API entities alongside the scenario
facts. They are not added to `data/` and they do not participate in legality or
strategy reasoning.

* **Season team** — one constructor in a Jolpica-F1 season.
  * `team`: Constructor identifier (`ferrari`, `red_bull`, ...).
  * `name`: Constructor display name reported by Jolpica-F1.
  * `nationality`: Constructor nationality reported by Jolpica-F1.
  * `colors`: `{ primary, secondary }` curated RGB hex colours.
* **Season driver** — one opening-round entry in a Jolpica-F1 season.
  * `driver`: Project-normalized driver identifier (`max_verstappen` becomes
    `verstappen`, `kevin_magnussen` becomes `magnussen`).
  * `name`: Full driver name.
  * `number`: Permanent number, or `null` when unavailable.
  * `code`: Three-letter code, or `null` when unavailable.
  * `nationality`: Driver nationality reported by Jolpica-F1.
  * `team`: Constructor identifier from the opening round.

The driver roster is deliberately the **opening-round entry list**, not every
driver who appeared during the season. This gives the canonical
two-drivers-per-team grid (20 drivers in 2024) and avoids treating mid-season
substitutes as full-season entries. Teams come from
`GET /api/v1/seasons/{year}/teams`; drivers come from
`GET /api/v1/seasons/{year}/drivers`. Both payloads are cached in the shared
catalogue LRU for one hour.

#### Curated team colours

Jolpica-F1 does not publish team colours. The mapping lives in
`ingester/src/data/team-colors.json` and is loaded by the Prolog API at runtime.
`TEAM_COLORS_PATH` can override the file path; otherwise the API resolves it
relative to `api/season_roster.pl`. Teams without a mapping return `null` for
both colours.

Primary values come from the Formula 1 2024 broadcast/graphics colour palette
published on Formula1.com. Secondary values are the teams' main livery and logo
accents as shown on their official Formula1.com team pages. The precise source
note for each team is recorded in the table below.

| Team ID | Primary | Secondary | Source |
| --- | --- | --- | --- |
| `alpine` | `#FF87BC` | `#0090FF` | Formula 1 2024 broadcast team-colour palette; BWT Alpine livery pink/blue. |
| `aston_martin` | `#229971` | `#CEDC00` | Formula 1 2024 broadcast team-colour palette; Aston Martin Aramco livery green/lime. |
| `ferrari` | `#E8002D` | `#FFEB00` | Formula 1 2024 broadcast team-colour palette; Scuderia Ferrari red and shield yellow. |
| `haas` | `#B6BABD` | `#E6002B` | Formula 1 2024 broadcast team-colour palette; MoneyGram Haas grey/red. |
| `mclaren` | `#FF8000` | `#47C7FC` | Formula 1 2024 broadcast team-colour palette; McLaren papaya/blue. |
| `mercedes` | `#27F4D2` | `#C0C0C0` | Formula 1 2024 broadcast team-colour palette; Mercedes-AMG Petronas teal/silver. |
| `rb` | `#6692FF` | `#E8002D` | Formula 1 2024 broadcast team-colour palette; Visa Cash App RB blue/red. |
| `red_bull` | `#3671C6` | `#E8002D` | Formula 1 2024 broadcast team-colour palette; Oracle Red Bull Racing blue/red. |
| `sauber` | `#52E252` | `#000000` | Formula 1 2024 broadcast team-colour palette; Stake F1 Team Kick Sauber green/black. |
| `williams` | `#64C4FF` | `#041E42` | Formula 1 2024 broadcast team-colour palette; Williams Racing blue/navy. |

The palette is curated for the 2024 season. Later seasons should add or update
entries rather than deriving colours algorithmically.

## 4. Example Data (excerpt from the dry scenario)

```prolog
% Teams and Drivers
team(ferrari).
team(red_bull).
driver(leclerc, ferrari).
driver(verstappen, red_bull).

% Track Status (Laps 6-8 are Safety Car, lap 10 is VSC)
track_status(6, sc).
track_status(7, sc).
track_status(8, sc).
track_status(10, vsc).

% Tires (base time, degradation per lap)
compound_pace(soft,   90.0, 0.8).
compound_pace(medium, 91.5, 0.4).
compound_pace(hard,   92.5, 0.2).

% Weather-aware pace (dry base scenario: every lap resolves to dry)
compound_pace(intermediate, 1, 94.5, 0.9).
compound_pace(wet,          1, 100.5, 1.1).

% Stints (Leclerc starts on soft, switches to hard on lap 6)
stint(leclerc, soft, 1, 5).
stint(leclerc, hard, 6, 15).

% Events
event(3,  track_limits,  leclerc, turn_4).
event(6,  unsafe_release, sainz,   released_into(hamilton)).
event(7,  overtake,       hamilton, overtook(piastri)).
event(8,  drs_use,        leclerc, active).
event(9,  blue_flag,      piastri, ignored(hamilton)).
event(10, vsc_delta,      verstappen, delta(0.8)).
event(10, vsc_delta,      leclerc, delta(0.0)).
event(12, overtake,       verstappen, overtook(leclerc)).

## 5. Race-pack cache extensions ([#96](https://github.com/mayjailerrr/f1-race-reasoner/issues/96))

These entities are part of the race-pack contract frozen in
[race-packs.md](race-packs.md) §2 and §5.2. They are implemented in
`ingester/src/db.ts`, `ingester/src/store.ts`, and the v2 replay actions in
`ingester/src/replay_session.ts`. They extend the live cache only; no scenario
predicate in `src/` or `data/` changes.

### 5.1 Session columns

`session` gains two nullable columns:

| Column | Type | Meaning |
| --- | --- | --- |
| `round` | INTEGER | Calendar round for the session; enables scoping `/live` endpoints by season/round. |
| `track_source` | TEXT | `real`, `derived`, or `synthetic`; labels how circuit geometry/progress were produced. |

### 5.2 New tables

```sql
track_sample(
  session_key INTEGER,
  driver_number INTEGER,
  date TEXT,
  lap_number INTEGER,
  progress REAL,
  PRIMARY KEY (session_key, driver_number, date)
);

interval(
  session_key INTEGER,
  driver_number INTEGER,
  date TEXT,
  gap_to_leader REAL,
  interval REAL,
  PRIMARY KEY (session_key, driver_number, date)
);

weather(
  session_key INTEGER,
  date TEXT,
  air_temp REAL,
  track_temp REAL,
  rainfall INTEGER,
  humidity REAL,
  wind_speed REAL,
  wind_direction REAL,
  PRIMARY KEY (session_key, date)
);

track(
  session_key INTEGER PRIMARY KEY,
  path_json TEXT,
  view_box TEXT,
  source TEXT
);
```

Indexes: `track_sample(session_key, date)`, `interval(session_key, date)`,
`weather(session_key, date)`.

Semantics:

* `track_sample.progress` is the fraction `p` in `[0, 1]` completed on
  `lap_number` at `date`. It is measured along the captured centreline.
* `interval` holds exact broadcast intervals when a pack provides them. When
  no row exists, the timing board derives gaps from cumulative lap times, as
  the timing work in
  [#92](https://github.com/mayjailerrr/f1-race-reasoner/issues/92) does today.
* `weather` is the timeline of track/air conditions that feeds
  `compound_pace/4` and strategy when
  [#98](https://github.com/mayjailerrr/f1-race-reasoner/issues/98) wires the
  adapter.
* `track.path_json` is the ordered `{x, y}` path (closed loop) in
  `track.view_box`; `track.source` matches `session.track_source`.

Packs are loaded into these tables by the replay actions in
[#96](https://github.com/mayjailerrr/f1-race-reasoner/issues/96). Existing
caches are migrated by adding `session.round` and `session.track_source` when
`initDb` runs. The runtime remains offline: the ingester reads validated local
packs, never a remote API.

