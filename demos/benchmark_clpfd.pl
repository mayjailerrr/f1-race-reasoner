%% =====================================================================
%% F1 Race Reasoner - CLP(FD) Benchmark
%% =====================================================================
%% One-shot report tool comparing the original generate-and-test
%% strategy pipeline with the CLP(FD) duration model at 15, 30, and 50
%% laps. This file is not part of CI.
%%
%% Usage (from the repository root):
%%   swipl -g run_benchmarks -t halt demos/benchmark_clpfd.pl
%%
%% The benchmark temporarily overrides strategy:race_laps/1 at runtime
%% and restores it afterwards.
%% =====================================================================

:- use_module('../src/strategy', [best_strategy/3]).
:- use_module('../src/strategy_clpfd', [best_strategy_clpfd/3]).
:- use_module('../data/base_scenario', [lap_time/3]).
:- use_module(library(lists), [member/2]).

%% run_benchmarks/0 is det.
%
%  Prints a stable Markdown table with wall-clock timings for
%  best_strategy/3 and best_strategy_clpfd/3 for every race length and
%  race driver.
%
run_benchmarks :-
    benchmark_drivers(Drivers),
    format('| RaceLength | Driver | GenerateAndTest_ms | CLPFD_ms |~n'),
    format('|---:|---|---:|---:|~n'),
    forall(
        member(RaceLaps, [15, 30, 50]),
        forall(
            member(Driver, Drivers),
            benchmark_row(RaceLaps, Driver)
        )
    ).

benchmark_drivers(Drivers) :-
    setof(Driver, Lap^Time^lap_time(Driver, Lap, Time), Drivers).

benchmark_row(RaceLaps, Driver) :-
    with_race_laps(
        RaceLaps,
        ( time_goal(best_strategy(Driver, _, _), GenerateAndTestMs),
          time_goal(best_strategy_clpfd(Driver, _, _), ClpfdMs)
        )
    ),
    format(
        '| ~w | ~w | ~2f | ~2f |~n',
        [RaceLaps, Driver, GenerateAndTestMs, ClpfdMs]
    ).

time_goal(Goal, Milliseconds) :-
    garbage_collect,
    get_time(Start),
    once(call(Goal)),
    get_time(End),
    Milliseconds is (End - Start) * 1000.

with_race_laps(RaceLaps, Goal) :-
    strategy:race_laps(Original),
    setup_call_cleanup(
        set_race_laps(RaceLaps),
        Goal,
        set_race_laps(Original)
    ).

set_race_laps(RaceLaps) :-
    dynamic(strategy:race_laps/1),
    retractall(strategy:race_laps(_)),
    assertz(strategy:race_laps(RaceLaps)).
