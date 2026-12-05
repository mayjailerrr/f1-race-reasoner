# Benchmarks

This document records reproducible measurements for the two performance-sensitive
parts of the project:

1. the CLP(FD) strategy model compared with the generate-and-test baseline;
2. the v2 explanation meta-interpreter compared with the v1 proof builder.

The numbers are wall-clock measurements, not CI thresholds. They are useful for
showing relative cost and scaling, not for comparing absolute performance across
machines.

## Machine and toolchain

Measured on **2026-12-05 (UTC)**.

- **OS:** Ubuntu 24.04.5 LTS, kernel `6.8.0-83-generic`, `x86_64`.
- **CPU:** 12th Gen Intel Core i5-1235U, 12 logical CPUs, 1 socket.
- **Memory:** 15 GiB.
- **Prolog:** SWI-Prolog 9.0.4 for `x86_64-linux`.
- **Runtime:** single-threaded, default SWI-Prolog flags, no CPU pinning.

The machine was a general-purpose workstation, so absolute timings move with
background load and thermal state. The ratios and the growth trend were stable
across repeated runs.

## CLP(FD) versus generate-and-test

### Command

The benchmark script is unchanged. It was run four times: the first invocation
was discarded as a warm-up, and the next three were measured.

```bash
# From the repository root.
for run in warm-up 1 2 3; do
  swipl -g run_benchmarks -t halt demos/benchmark_clpfd.pl
done
```

Each cell below is the **median of the three measured runs**. The script calls
`garbage_collect/0` before each timed goal and reports milliseconds.

### Results

| RaceLength | Driver | GenerateAndTest_ms | CLPFD_ms |
|---:|---|---:|---:|
| 15 | hamilton | 0.14 | 748.24 |
| 15 | leclerc | 0.15 | 727.33 |
| 15 | piastri | 0.12 | 741.38 |
| 15 | verstappen | 0.15 | 691.67 |
| 30 | hamilton | 0.11 | 5582.37 |
| 30 | leclerc | 0.15 | 5239.62 |
| 30 | piastri | 0.11 | 5154.78 |
| 30 | verstappen | 0.19 | 5144.79 |
| 50 | hamilton | 0.14 | 23122.87 |
| 50 | leclerc | 0.15 | 23074.18 |
| 50 | piastri | 0.13 | 23194.37 |
| 50 | verstappen | 0.14 | 24713.99 |

<details>
<summary>Raw CLP(FD) capture, run 1 of 3 (before median aggregation)</summary>

```text
| RaceLength | Driver | GenerateAndTest_ms | CLPFD_ms |
|---:|---|---:|---:|
| 15 | hamilton | 0.16 | 848.23 |
| 15 | leclerc | 0.20 | 711.42 |
| 15 | piastri | 0.12 | 741.38 |
| 15 | verstappen | 0.14 | 662.66 |
| 30 | hamilton | 0.11 | 5330.23 |
| 30 | leclerc | 0.15 | 5031.38 |
| 30 | piastri | 0.11 | 5154.78 |
| 30 | verstappen | 0.19 | 5061.17 |
| 50 | hamilton | 0.14 | 23067.69 |
| 50 | leclerc | 0.13 | 23024.42 |
| 50 | piastri | 0.17 | 23131.76 |
| 50 | verstappen | 0.14 | 24713.99 |
```

</details>

### Interpretation

Generate-and-test is the clear winner in this scenario. Its runtime stays near
0.1 ms because the legal strategy space is tiny: the baseline enumerates a small
set of stint sequences and evaluates each one directly. The CLP(FD) model is
declarative and pedagogically useful, but it must build integer duration
variables, post domain and sum constraints plus `element/3` lookup tables, and
then search for a labelling. That model-building and constraint-search cost
grows sharply with race length, from roughly 0.7 s at 15 laps to roughly 23-25 s
at 50 laps, while the baseline remains effectively flat. The trade-off is
therefore the expected one: CLP(FD) buys a clearer declarative model and
potentially better pruning on larger, more constrained problems, but for this
small fixed race the generate-and-test pipeline is several orders of magnitude
faster and is the right production choice. The CLP(FD) path remains an isolated
alternative solver, not the API/frontend path.

## v1 versus v2 explanation meta-interpreter

### Command

The benchmark times `solve/2` (v1 tree) and `solve_with_subs/2` (v2 tree) on the
same five successful goals. A temporary harness was used; it is not part of the
repository or CI. Save it as `bench_explain.pl` in the repository root, run it
from the root, then remove it.

```bash
swipl -q -g run -t halt bench_explain.pl
```

```prolog
:- use_module('src/explanation.pl').

goals([
    exceeded_track_limits(leclerc, 3),
    penalty(leclerc, 3, five_second_penalty),
    is_legal_lap(hamilton, 3),
    fully_legal_lap(hamilton, 3),
    legal_strategy(leclerc, [soft, hard])
]).

run :-
    goals(Goals),
    format('| Goal | solve/2 us/call | solve_with_subs/2 us/call | Overhead x |~n'),
    format('|---|---:|---:|---:|~n'),
    forall(member(Goal, Goals), bench_goal(Goal)).

bench_goal(Goal) :-
    warmup(Goal),
    findall(Us, (between(1, 3, _), time_solve(Goal, Us)), V1),
    findall(Us, (between(1, 3, _), time_subs(Goal, Us)), V2),
    median(V1, M1),
    median(V2, M2),
    Overhead is M2 / M1,
    format('| `~q` | ~4f | ~4f | ~2f |~n', [Goal, M1, M2, Overhead]).

warmup(Goal) :-
    forall(between(1, 1000, _), once(solve(Goal, _))),
    forall(between(1, 1000, _), once(solve_with_subs(Goal, _))).

time_solve(Goal, Us) :-
    garbage_collect,
    get_time(Start),
    forall(between(1, 10000, _), once(solve(Goal, _))),
    get_time(End),
    Us is (End - Start) * 1000000 / 10000.

time_subs(Goal, Us) :-
    garbage_collect,
    get_time(Start),
    forall(between(1, 10000, _), once(solve_with_subs(Goal, _))),
    get_time(End),
    Us is (End - Start) * 1000000 / 10000.

median(List, Median) :-
    msort(List, Sorted),
    length(Sorted, Length),
    Middle is (Length + 1) // 2,
    nth1(Middle, Sorted, Median).
```

The harness performs a 1,000-call warm-up for each goal, then times three
independent 10,000-call batches. Each cell below is the median of those three
batches. Single calls are too short for reliable wall-clock timing. The harness
was repeated three times; the table is one complete run and the ratios stayed
within about 0.1x across runs.

### Results

| Goal | solve/2 (µs/call) | solve_with_subs/2 (µs/call) | v2 / v1 |
|---|---:|---:|---:|
| `exceeded_track_limits(leclerc,3)` | 8.79 | 9.08 | 1.03x |
| `penalty(leclerc,3,five_second_penalty)` | 16.36 | 17.34 | 1.06x |
| `is_legal_lap(hamilton,3)` | 15.51 | 22.57 | 1.45x |
| `fully_legal_lap(hamilton,3)` | 40.03 | 51.79 | 1.29x |
| `legal_strategy(leclerc,[soft,hard])` | 46.83 | 118.32 | 2.53x |

### Interpretation

The v2 meta-interpreter is consistently slower, but the overhead is not a fixed
constant. For a shallow fact goal such as `exceeded_track_limits/2`, v2 costs
about 1.03x because it follows the same resolution path and only adds a small
amount of goal copying and binding bookkeeping. Negation-heavy goals pay more:
`is_legal_lap/2` reaches 1.45x and `fully_legal_lap/2` 1.29x because v2 must
preserve the failing goal and classify why the negated subgoal failed. The
largest case, `legal_strategy/2`, reaches 2.53x because the proof tree is larger
and more variables become bound, so v2 does more copying and records more
bindings. In absolute terms the cost is still small: under 0.12 ms per proof on
this machine. That is a reasonable price for on-demand explanations that expose
original goals, substitutions, and negation reasons; v1 remains the cheaper path
when only the compact goal tree is needed. The measurement covers proof
construction only, not JSON serialization or HTTP transport.
