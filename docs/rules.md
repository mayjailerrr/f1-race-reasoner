# Rules, Assumptions and Limitations: F1 RaceReasoner

This document records the simplified FIA rule set implemented in the
project, the numeric assumptions used by the strategy module, and the
known limitations of the meta-interpreter. It complements `scope.md`
(what is in/out of scope) and `data-model.md` (entities and arities).

For brevity, only the rules currently implemented are listed. Each
entry points to the module and predicate that enforces it.

## 1. Legality rules

The domain reads a single event source, `event/4`. Each incident family
has its own module and exposes a detector; `src/rules_legality.pl`
aggregates those detectors through `illegal_action/3`. An action is
illegal only when its detector succeeds, and `fully_legal_lap/2` is the
negation of any applicable illegal action.

### 1.1 Base legality (`src/rules_legality.pl`)

| Illegal action | Detecting predicate | Trigger | Penalty |
| :--- | :--- | :--- | :--- |
| Track limits exceeded | `exceeded_track_limits/2` | `event(Lap, track_limits, Driver, _)` | `five_second_penalty` |
| Unsafe release | `unsafe_release/2` | `event(Lap, unsafe_release, Driver, _)` | `ten_second_penalty` |
| Overtake under SC/VSC | `illegal_overtake/3` | `event(Lap, overtake, Driver, overtook(Victim))` and `lap_status(Lap, S)` with `S ∈ {sc, vsc}` | `drive_through` |

Derived rules:

- `is_legal_lap(Driver, Lap)` uses Negation as Failure: it succeeds iff
  `exceeded_track_limits/2` fails. This is the canonical NAF example
  in the code.
- `allowed_overtake(Driver, Victim, Lap)` is the NAF counterpart of
  `illegal_overtake/3`.
- `fully_legal_lap(Driver, Lap)` succeeds iff no `illegal_action/3`
  applies. It is the umbrella legality check.

Tyres are a performance choice, not a legality rule. Any allocated compound
may run in any weather; using the wrong family costs a large amount of lap
time (see `data/tyre_pace.pl`) but never a penalty. `rules_legality` exposes
`tyre_compound_mismatch/4` and `tyre_compound_mismatch/5` as advisory checks,
and `regulations:compound_weather_mismatch/3` reports the stable reasons
`dry_compound_on_wet_track` and `wet_compound_on_dry_track`. A mismatch is
deliberately **not** part of `illegal_action/3`.

### 1.2 DRS (`src/rules_drs.pl`)

- `drs_allowed(Driver, Lap)` succeeds when the driver is on track, the
  lap is greater than 1, and the lap status is `green`.
- `drs_violation(Driver, Lap, Status)` succeeds when
  `event(Lap, drs_use, Driver, _)` exists and `lap_status(Lap, Status)`
  is anything other than `green`.
- Trigger: `event(Lap, drs_use, Driver, active)` under `sc`, `vsc`, or
  any other non-green status.
- Penalty: `drive_through`.
- DRS is therefore disallowed on the first lap and under Safety Car or
  Virtual Safety Car. A `drs_use` event on a green lap is legal.

### 1.3 VSC delta (`src/rules_vsc.pl`)

- `vsc_delta_violation(Driver, Lap, Delta)` succeeds when
  `event(Lap, vsc_delta, Driver, delta(Delta))` exists, `Delta > 0`, and
  the lap status is `vsc`.
- `vsc_delta_compliant(Driver, Lap, Delta)` is the complementary case:
  the same event exists, `Delta =< 0`, and the lap status is `vsc`.
- Trigger: a positive measured delta over the VSC minimum on a VSC lap.
- Penalty: `ten_second_penalty`.
- A positive delta outside a VSC period is not a VSC-delta violation.

### 1.4 Blue flags (`src/rules_flags.pl`)

- `blue_flag_violation(Driver, Lap, Leader)` succeeds when
  `event(Lap, blue_flag, Driver, ignored(Leader))` exists.
- `blue_flag_respected(Driver, Lap, Leader)` succeeds for the
  `respected(Leader)` event variant.
- Trigger: a lapped driver ignores a blue flag shown for the named
  `Leader`.
- Penalty: `five_second_penalty`.
- The rule is event-driven, so the same driver and lap without an
  ignored blue-flag event is legal.

The single source of truth remains `event/4`. Adding a new incident
family is an additive change: add a rule module, add its detector to
`illegal_action/3`, and add the penalty clause. Existing rules are not
rewritten.

## 2. Penalty mapping (`src/rules_penalties.pl`)

| Illegal action | Penalty |
| :--- | :--- |
| `exceeded_track_limits/2` | `five_second_penalty` |
| `illegal_overtake/3` | `drive_through` |
| `unsafe_release/2` | `ten_second_penalty` |
| `drs_violation/3` | `drive_through` |
| `vsc_delta_violation/3` | `ten_second_penalty` |
| `blue_flag_violation/3` | `five_second_penalty` |

`penalty/3` is deterministic: each clause ends with a cut (`!`) so the
first applicable penalty wins and Prolog does not backtrack into
alternative penalty clauses. This models the FIA "one penalty per
incident" convention and demonstrates cut for determinism. The clause
order is the priority order above: track limits, illegal overtaking,
unsafe release, DRS, VSC delta, then blue flags. A lap with multiple
incidents receives the first penalty in that order.

## 3. Strategy assumptions (`src/strategy.pl`, `src/strategy_clpfd.pl`)

The strategy modules work on the **synthetic** scenario, not on real
FIA data. The following constants and modelling decisions apply:

| Assumption | Value | Where |
| :--- | :--- | :--- |
| Race length | 15 laps | `race_laps/1` |
| Max stints per strategy | 3 | `max_stints/1` |
| Pit stop loss (fixed) | 25 s | `pit_stop_loss/1` |
| Two-compound rule | Required | `legal_strategy/2` (NAF on `all_same_compound/1`) |
| Lap split across stints | Even, extra lap(s) go to earlier stints | `stints_time/4` |
| Degradation | Linear per lap, closed form `Laps*Base + Deg*Laps*(Laps-1)/2` | `stint_time/3` |
| CLP(FD) time scale | Deciseconds: `round(10 * Time)` | `strategy_clpfd:stint_time_table/3` |

Rationale:

- **Race length 15** keeps enumeration cheap (30 legal strategies,
  confirmed by test 38) while still exercising 2- and 3-stint strategies.
- **Max 3 stints** bounds the search to 1–2 pit stops. Larger values
  explode the strategy space and are not needed to demonstrate the
  declarative pattern.
- **25 s pit loss** is a realistic modern F1 figure. It is a single
  fact so it can be tuned without touching any logic.
- **Even split** means the first stint gets the extra lap when 15 is
  not divisible by the number of stints. This is a modelling choice,
  not an FIA rule.
- **Linear degradation** avoids probabilistic/curved models (out of
  scope) while still penalising long stints on softs. The closed form
  is used instead of a loop to stay declarative and O(1).
- **Integer time table** converts `stint_time/3` to deciseconds for
  `element/3` lookups. The floating-point formula remains the single
  source of truth; rounding error is at most 0.05 s. Compound rows are
  indexed `soft=1`, `medium=2`, `hard=3`.
- **CLP(FD) alternative** `strategy_clpfd:best_strategy_clpfd/3` is a
  pedagogical pipeline that minimizes over duration splits as well as
  compound sequences. It is not a replacement for `best_strategy/3`,
  which keeps the even-split model. For the base scenario it returns the
  same optimal compound sequence; its time can differ by up to 0.1 s
  because durations are optimized in deciseconds.

`best_strategy/3` uses `findall/3` to collect every `Time-Strategy`
pair and `sort/2` to order them. Because `Time` is the first argument
of the pair, standard order of terms sorts by ascending time, and the
head of the sorted list is the optimum. `sort/2` also removes
duplicates, which is harmless here (different strategies can have the
same time, e.g. `[soft]` and `[hard,soft,medium]` both give 1434.0 s).

### 3.1 CLP(FD) trade-off

`demos/benchmark_clpfd.pl` compares `best_strategy/3` (generate-and-test
over compound sequences with an even lap split) with
`best_strategy_clpfd/3` (the same compound sequences plus enumeration of
all valid duration splits). Run it from the repository root:

```bash
swipl -g run_benchmarks -t halt demos/benchmark_clpfd.pl
```

The benchmark is a one-shot report tool and is deliberately excluded
from CI.

The benchmark was written to test the hypothesis that CLP(FD) would be
comparable at 15 laps and clearly faster at 50 laps because the search
space grows with `laps^stints`. The measured numbers do not support that
hypothesis for this implementation. `best_strategy/3` keeps the even
split and is effectively constant-time, while `best_strategy_clpfd/3`
enumerates `valid_durations/2` for every legal compound sequence. Its
runtime therefore grows with the number of duration compositions:
roughly 0.6 s per driver at 15 laps, 4.7 s at 30, and 22 s at 50 on the
development machine, versus about 0.1 ms for the original pipeline. The
CLP(FD) value here is declarative modelling and an explicit duration
search, not a speedup. The trade-off is expressiveness and constraint
reuse against runtime and a one-way dependency on `strategy.pl`.

### 3.2 Weather-aware compounds (`data/tyre_pace.pl`, `src/regulations.pl`, `src/strategy_weather.pl`)

The MVP strategy path still uses `compound_pace/3` and keeps the dry-baseline
results. The weather extension adds `compound_pace/4`, where the second
argument is a lap number and `weather/2` selects the condition for that lap
(`dry` when a scenario has no timeline). The shared catalog in
`data/tyre_pace.pl` adds `intermediate` and `wet` at about 103% and 110% of the
dry medium pace.

`src/regulations.pl` classifies the compounds and owns the advisory
compatibility rule. Tyre choice is never illegal: any allocated compound may
run in any weather. The rule only identifies the mismatch that costs time:

- Dry-weather compounds lose about 6-8 s/lap on `intermediate` laps and
  10+ s/lap on `wet` laps.
- Wet-weather compounds (`intermediate`, `wet`) overheat and lose time on
  `dry` laps.
- `mixed` laps suit both families.

`src/strategy_weather.pl` exposes `legal_strategy_weather/4`,
`strategy_time_weather/4`, `best_strategy_weather/5`, and
`compound_mismatch_at/3`. Weather no longer filters legal strategies; instead
the pace model charges the off-family time loss, so the best strategy avoids
the mismatch naturally. On the mixed scenario, `[soft, hard]` is legal at both
lap 1 and lap 8, but it is much slower at lap 8 and the best lap-8 strategy
puts a wet-weather compound on lap 8. Dry, wet, and sprint scenarios have no
weather timeline, so their weather-aware times reduce to the legacy formula
and their best strategies match the legacy result.

### 3.3 Live-aware strategy filtering (`src/strategy_live.pl`)

`legal_strategy_live/3` applies the same two-compound and stint-count
rules as `legal_strategy/2`, then filters candidates using the driver's
completed stints:

- A stint is completed when `EndLap =< CurrentLap`.
- Completed stints are ordered by `StartLap` and their compounds must be
  a prefix of the candidate strategy.
- If no stint has completed by `CurrentLap`, the prefix is empty and
  every ordinary legal strategy remains valid.
- The candidate remains a full-race plan, so its length is not reduced
  to the number of completed stints.

For the 30-lap fixture (`medium 1-12`, `hard 13-30`), lap 20 has the
prefix `[medium]` and lap 30 has the prefix `[medium, hard]`. The HTTP
adapter exposes this filter as `POST /api/v1/strategy/legal-live` and
`POST /api/v1/strategy/best-live`; both require `driver` and `lap` and
honour the optional `scenario` parameter.

## 4. Meta-interpreter limitations (`src/explanation.pl`)

`solve/2` and `solve/3` build an SLD proof tree by treating clauses
as data via `clause/2`. The implementation is deliberately minimal:

- **Cut reflection is rule-local.** A rule whose body contains a
  top-level cut is recorded as `rule(BodyProof, true)` and pretty-printed
  with `[cut]`; the interpreter commits to that clause and does not try
  sibling clauses after the cut fires. The tree does not add a separate
  cut leaf. Cuts inside `findall/3`, `->/2`, `*->/2`, or `catch/3` remain
  opaque because those control constructs are executed via `call/1`;
  their internal cuts are not reified.
- **Negation is classified, not fully explained.** `\+ G` is recorded as
  `not_provable(G, Reason)`. `Reason` distinguishes `no_clause` (the
  predicate has no definition), `all_failed` (clauses exist but none
  proved `G`), and `depth_exceeded` (the depth budget ran out). The
  `all_failed` case does not identify which subgoal failed; full why-not
  proofs remain out of scope.
- **`findall/3` is specialised.** A direct `findall/3` goal becomes a
  `findall_node(List)` whose pretty-printed line shows the enumerated
  list, truncated to the first five items with an item count when the
  list is longer than ten. JSON uses the same node kind but includes the
  first ten items plus the full count. The individual solutions are not
  expanded into sub-proofs: doing so would need a fresh depth budget and
  reified substitutions for every element. `best_strategy/3` is therefore
  explainable down to its `findall/3` enumeration.
- **Other built-ins are opaque.** A goal is treated as a built-in when
  it is imported from a system/library module or has no accessible user
  clause. Built-ins are executed via `call/1` and tagged `[builtin]`
  without further structure. Meta-predicates other than a direct
  `findall/3` remain opaque, including `bagof/3`, `setof/3`,
  `aggregate_all/3`, `forall/2`, `maplist/*` and `foldl/*`.
- **One proof, not all proofs.** `solve_goal/4` may backtrack through
  alternative facts and rules until it finds a complete derivation,
  and `solve/4` wraps that search in `once/1`. The public predicates
  therefore return exactly one proof and are not proof enumerators.
  This also means goals with unbound outputs (e.g.
  `current_tyre(leclerc, 7, C)`) find the first complete derivation
  instead of committing to a wrong earlier fact.
- **Depth budget.** `solve/2` defaults to `MaxDepth = 100`.
  Generative goals (e.g. `legal_strategy/2` enumeration) can be cut
  short with `solve/3` and an explicit budget; `solve/3` with
  `MaxDepth = 0` fails cleanly, which is covered by test R3.
- **Module-aware resolution.** `solve/4` carries the resolution
  context and follows each rule body in the module that defines the
  rule. Private helpers such as `strategy:stints_time/4` therefore
  remain visible without being exported just for the explanation
  layer. `strategy.pl` still exports `generate_stints/1`,
  `all_same_compound/1` and `all_same/2` for backwards compatibility,
  but the meta-interpreter no longer depends on those exports.

### 4.1 Live penalty explanations

`POST /api/v1/explain/penalty-live` reuses `explain_proof_json/2` with
the same `penalty(Driver, Lap, _)` goal and response envelope as
`/api/v1/explain/penalty`. The adapter forces `scenario(live)`, so the
proof is built from the replay cache rather than `data/base_scenario.pl`.

The current live lap is the maximum lap observed in the current
session's lap records, race-control events, or stint starts. A request
whose `lap` exceeds that value is rejected with `422 VALIDATION_ERROR`;
the future cannot be explained.

The limitations above are conscious design choices, not bugs. They
keep the meta-interpreter small enough to fit in the report and are
sufficient to satisfy the course's metaprogramming requirement.

## 5. Out of scope (reminder)

See `scope.md` §3. In particular: full FIA regulations, live network timing
feeds, GUI and probabilistic reasoning are not implemented and not planned for
the MVP. Deterministic replay streaming is a post-MVP extension (`scope.md` §6).
