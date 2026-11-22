# Rules, Assumptions and Limitations: F1 RaceReasoner

This document records the simplified FIA rule set implemented in the
project, the numeric assumptions used by the strategy module, and the
known limitations of the meta-interpreter. It complements `scope.md`
(what is in/out of scope) and `data-model.md` (entities and arities).

For brevity, only the rules currently implemented are listed. Each
entry points to the module and predicate that enforces it.

## 1. Legality rules (`src/rules_legality.pl`)

The system reasons over a single rule source: `event/4` facts. An
action is illegal if and only if there is an event of the relevant type
for the given driver and lap.

| Illegal action | Detecting predicate | Trigger |
| :--- | :--- | :--- |
| Track limits exceeded | `exceeded_track_limits/2` | `event(Lap, track_limits, Driver, _)` |
| Unsafe release | `unsafe_release/2` | `event(Lap, unsafe_release, Driver, _)` |
| Overtake under SC/VSC | `illegal_overtake/3` | `event(Lap, overtake, Driver, overtook(Victim))` and `lap_status(Lap, S)` with `S ∈ {sc, vsc}` |

Derived rules:

- `is_legal_lap(Driver, Lap)` uses Negation as Failure: it succeeds iff
  `exceeded_track_limits/2` fails. This is the canonical NAF example
  in the code.
- `allowed_overtake(Driver, Victim, Lap)` is the NAF counterpart of
  `illegal_overtake/3`.
- `fully_legal_lap(Driver, Lap)` succeeds iff no `illegal_action/3`
  applies. It is the umbrella legality check.

The single source of truth is `event/4`. Adding a new event type only
requires adding a clause to `illegal_action/3`; the rest of the module
stays untouched (Open/Closed Principle, adapted to Prolog).

## 2. Penalty mapping (`src/rules_penalties.pl`)

| Illegal action | Penalty |
| :--- | :--- |
| `exceeded_track_limits/2` | `five_second_penalty` |
| `illegal_overtake/3` | `drive_through` |
| `unsafe_release/2` | `ten_second_penalty` |

`penalty/3` is deterministic: each clause ends with a cut (`!`) so the
first applicable penalty wins and Prolog does not backtrack into
alternative penalty clauses. This models the FIA "one penalty per
incident" convention and demonstrates cut for determinism.

## 3. Strategy assumptions (`src/strategy.pl`)

The strategy module works on the **synthetic** scenario, not on real
FIA data. The following constants and modelling decisions apply:

| Assumption | Value | Where |
| :--- | :--- | :--- |
| Race length | 15 laps | `race_laps/1` |
| Max stints per strategy | 3 | `max_stints/1` |
| Pit stop loss (fixed) | 25 s | `pit_stop_loss/1` |
| Two-compound rule | Required | `legal_strategy/2` (NAF on `all_same_compound/1`) |
| Lap split across stints | Even, extra lap(s) go to earlier stints | `stints_time/4` |
| Degradation | Linear per lap, closed form `Laps*Base + Deg*Laps*(Laps-1)/2` | `stint_time/3` |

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

`best_strategy/3` uses `findall/3` to collect every `Time-Strategy`
pair and `sort/2` to order them. Because `Time` is the first argument
of the pair, standard order of terms sorts by ascending time, and the
head of the sorted list is the optimum. `sort/2` also removes
duplicates, which is harmless here (different strategies can have the
same time, e.g. `[soft]` and `[hard,soft,medium]` both give 1434.0 s).

## 4. Meta-interpreter limitations (`src/explanation.pl`)

`solve/2` and `solve/3` build an SLD proof tree by treating clauses
as data via `clause/2`. The implementation is deliberately minimal:

- **Cut is not interpreted.** Bodies that contain `!` are executed by
  `call/1` in the fallback clause, so the cut fires normally during
  execution, but the proof tree does not show *where* the cut fired.
  This is documented in the module header and is a known limitation.
- **Negation is shallow.** `\+ G` is recorded as
  `not_provable(G)` after a single depth-bounded search for `G`. The
  tree does not explain *why* `G` failed (there may be many failing
  subgoals).
- **Built-ins are opaque.** Built-in predicates are detected via 
  `\+ has_clause(Goal)` (a goal is "built-in" if it has no user clause visible via `clause/2`) and executed via `call/1`. The tree tags them as `[builtin]` without further structure.
- **One proof, not all proofs.** The rule case ends with a cut, so
  `solve/2` commits to the first derivation it finds. This matches the
  purpose of the module (explain one derivation) but means
  `solve/2` is not a proof enumerator.
- **Depth budget.** `solve/2` defaults to `MaxDepth = 100`.
  Generative goals (e.g. `legal_strategy/2` enumeration) can be cut
  short with `solve/3` and an explicit budget; `solve/3` with
  `MaxDepth = 0` fails cleanly, which is covered by test R3.
- **Module visibility.** `clause/2` only sees predicates that are
  visible from the caller's module. `strategy.pl` therefore exports
  `generate_stints/1`, `all_same_compound/1` and `all_same/2`, which
  are otherwise private helpers, so that `explain(legal_strategy(...))`
  can be resolved. This is the only place where internal helpers are
  exported for the meta-interpreter. It is documented in the module
  header of `strategy.pl`.
- **Goals that hit private helpers cannot be fully explained.**
  For example, `solve(strategy_time([soft,hard], 1, T), _)` fails
  inside the meta-interpreter because the body of `strategy_time/3`
  calls `stints_time/4`, which is private to `strategy`. The demo
  therefore avoids explaining `strategy_time/3` and `best_strategy/3`.

The limitations above are conscious design choices, not bugs. They
keep the meta-interpreter small enough to fit in the report and are
sufficient to satisfy the course's metaprogramming requirement.

## 5. Out of scope (reminder)

See `scope.md` §3. In particular: full FIA regulations, real-time
data, GUI and probabilistic reasoning are not implemented and not
planned.