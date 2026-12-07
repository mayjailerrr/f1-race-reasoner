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
  currently exposes `dry`, `wet`, `sprint`, `live`, `replay_2024_monza`, and
  `replay_2024_spa`.
* `scenario_name(+Module, ?Name)` — maps the module that owns the facts to the
  API scenario name. For example, `scenario_name(base_scenario, dry)`.
* `scenario_data(+Name, -Module)` — returns the module that owns the facts. For
  example, `scenario_data(dry, base_scenario)`.

Every scenario module must supply the following predicates with exactly these
arities and the semantics described in §3:

* `team/1`
* `driver/2`
* `compound_pace/3`
* `track_status/2`
* `lap_time/3`
* `stint/4`
* `pit_stop/3`
* `event/4`

The registry does not copy, rewrite, or validate the facts; it only names the
module that owns them. `data/base_scenario.pl` remains the `dry` scenario and is
loaded by the registry. The wet and sprint modules are loaded independently and
must satisfy the same contract. The live module reads the ingester SQLite cache
instead of static facts. The replay scenarios also map to `live_scenario`; they
differ only by API name and share the current replay cache.

### 2.1 Dry (baseline)

`data/base_scenario.pl` is the baseline 15-lap race. It uses soft/medium/hard
degradation of 0.8/0.4/0.2 s per lap, declares Safety Car periods on laps 6-8
and a Virtual Safety Car period on lap 10. It records eight events: a
track-limits violation on lap 3, an unsafe release on lap 6, an illegal overtake
under Safety Car on lap 7, a DRS use under Safety Car on lap 8, an ignored blue
flag on lap 9, a positive VSC delta on lap 10, a compliant VSC delta on lap 10,
and a legal overtake on lap 12. Its legality, penalty, and strategy behaviour is
the reference against which the other scenarios are compared.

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

### 2.4 Live

`live/live_scenario.pl` is a read-only adapter over the SQLite cache written by
`ingester/`. It selects the latest session by `date_start` and exposes the same
eight contract predicates as the static scenarios. The cache does not store
domain event keys or pit-stop durations, so `live_events.pl` maps race-control
messages to the event vocabulary, `pit_stop/3` is inferred from consecutive
stints with duration `0.0`, and `compound_pace/3` uses the baseline dry pace
table. The adapter is not a live OpenF1 feed and does not modify `src/` or
`data/`. See [../live/README.md](../live/README.md) for the schema mapping.

### 2.5 Replay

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
*   `lap_time(Driver, Lap, TimeSeconds)`
    *   `Driver`: Atom.
    *   `Lap`: Integer.
    *   `TimeSeconds`: Number (e.g., `92.5`).

### 3.3 Tires and Stints
*   `compound_pace(Compound, BaseTime, DegradationPerLap)`
    *   `Compound`: Atom (`soft`, `medium`, `hard`).
    *   `BaseTime`: Number (base lap time in seconds).
    *   `DegradationPerLap`: Number (time lost per lap due to tire wear).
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

