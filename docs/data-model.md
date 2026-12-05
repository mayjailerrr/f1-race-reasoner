# Data Model: F1 RaceReasoner

## 1. Introduction
This document defines the core entities (predicates) and their arguments (arity) that will be used to model the Formula 1 race scenario. The model is designed to be declarative, simple, and optimized for rule evaluation and recursion. 

The dry scenario's entities are represented as Prolog facts in
`data/base_scenario.pl`. The registry in `data/scenario_registry.pl` lets the
API and tests select a scenario by name instead of importing a scenario module
directly.

## 2. Scenarios

A scenario is a named set of race facts. The registry exports:

* `scenario(?Name)` — enumerates registered scenario names. Initially only
  `dry` is registered.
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
imported by the registry. Additional scenarios, such as `wet`, are added in
later issues and must satisfy the same contract.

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
    *   `EventType`: Atom (`track_limits`, `overtake`, `unsafe_release`, `collision`).
    *   `Driver`: Atom (the driver who caused or is involved in the event).
    *   `Details`: Atom or Compound term (e.g., `turn_4`, `overtook(piastri)`, `released_into(hamilton)`).
*   `pit_stop(Driver, Lap, DurationSeconds)`
    *   `Driver`: Atom.
    *   `Lap`: Integer.
    *   `DurationSeconds`: Number (time spent in the pit lane, e.g., `24.5`).

### 3.5 Strategy Constants (in `src/strategy.pl`)
These are not facts about the race but declarative constants used by the strategy module. See `rules.md` §3 for rationale.

*   `race_laps(TotalLaps)` — total number of laps in the scenario (15).
*   `max_stints(Max)` — maximum stints per legal strategy (3).
*   `pit_stop_loss(Seconds)` — fixed time penalty per pit stop (25 s).

## 4. Example Data (excerpt from the dry scenario)

```prolog
% Teams and Drivers
team(ferrari).
team(red_bull).
driver(leclerc, ferrari).
driver(verstappen, red_bull).

% Track Status (Laps 6-8 are Safety Car)
track_status(6, sc).
track_status(7, sc).
track_status(8, sc).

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
event(12, overtake,       verstappen, overtook(leclerc)).

