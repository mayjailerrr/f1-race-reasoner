%% =====================================================================
%% F1 Race Reasoner - CLP(FD) Stint Duration Tests
%% =====================================================================

:- use_module('../src/strategy_clpfd').
:- use_module('../data/base_scenario').
:- use_module(library(apply)).
:- use_module(library(lists)).

random_stint_pair(Compound-Duration) :-
    random_between(1, 3, Index),
    index_compound(Compound, Index),
    random_between(1, 15, Duration).

pairs_compounds([], []).
pairs_compounds([Compound-_|Pairs], [Compound|Compounds]) :-
    pairs_compounds(Pairs, Compounds).

pairs_durations([], []).
pairs_durations([_-Duration|Pairs], [Duration|Durations]) :-
    pairs_durations(Pairs, Durations).

scaled_time_matches(Compound-Duration, ScaledTime) :-
    strategy:stint_time(Compound, Duration, Time),
    abs(ScaledTime / 10 - Time) =< 0.1.

:- begin_tests(strategy_clpfd).

% Test 1: Two stints have 14 positive integer compositions of 15 laps.
test(two_stints_have_fourteen_compositions) :-
    findall(D, valid_durations(2, D), All),
    length(All, 14),
    forall(member(Durations, All), length(Durations, 2)).

% Test 2: Three stints have 91 positive integer compositions of 15 laps.
test(three_stints_have_ninety_one_compositions) :-
    findall(D, valid_durations(3, D), All),
    length(All, 91),
    forall(member(Durations, All), length(Durations, 3)).

% Test 3: Every generated duration list sums to the race length.
test(durations_sum_to_race_laps) :-
    forall(
        ( member(NumStints, [1, 2, 3]), valid_durations(NumStints, Durations) ),
        ( sum_list(Durations, Total), Total =:= 15 )
    ).

% Test 4: Every duration is an integer between 1 and the race length.
test(durations_are_bounded_integers) :-
    forall(
        ( member(NumStints, [1, 2, 3]), valid_durations(NumStints, Durations) ),
        forall(
            member(Duration, Durations),
            ( integer(Duration), Duration >= 1, Duration =< 15 )
        )
    ).

% Test 5: A single stint covers the whole race.
test(single_stint_covers_race) :-
    once(valid_durations(1, [15])).

% Test 6: More stints than max_stints/1 is rejected.
test(rejects_more_than_max_stints) :-
    \+ valid_durations(4, _).

% Test 7: One soft lap is 900 deciseconds.
test(stint_time_table_soft_one_lap) :-
    stint_time_table(soft, 1, ScaledTime),
    ScaledTime =:= round(10 * 90.0).

% Test 8: Eight soft laps match the closed-form degradation formula.
test(stint_time_table_soft_eight_laps) :-
    stint_time_table(soft, 8, ScaledTime),
    ScaledTime =:= round(10 * (8 * 90.0 + 0.8 * 28)).

% Test 9: Compound indices and their inverse agree.
test(compound_index_roundtrip) :-
    forall(compound_index(Compound, Index), index_compound(Compound, Index)).

% Test 10: The element chain unifies when indices are ground.
test(duration_indexed_unifies_without_label) :-
    duration_indexed_stint_time(2, [soft, hard], Indices, Times),
    Indices = [1, 14],
    Times = [900, 13132].

% Test 11: 100 random element lookups agree with strategy:stint_time/3.
test(element_lookup_matches_strategy_time) :-
    set_random(seed(20261204)),
    length(Pairs, 100),
    maplist(random_stint_pair, Pairs),
    pairs_compounds(Pairs, Compounds),
    pairs_durations(Pairs, Durations),
    duration_indexed_stint_time(100, Compounds, Indices, Times),
    Indices = Durations,
    maplist(scaled_time_matches, Pairs, Times).

% Test 12: The CLP(FD) optimum matches the existing optimum for every driver.
test(best_strategy_clpfd_matches_existing_for_every_driver) :-
    forall(
        driver(Driver, _),
        ( best_strategy_clpfd(Driver, Strategy, Time),
          strategy:best_strategy(Driver, ExistingStrategy, ExistingTime),
          Strategy == ExistingStrategy,
          abs(Time - ExistingTime) =< 0.1
        )
    ).

% Test 13: The returned strategy is legal according to the domain rules.
test(best_strategy_clpfd_returns_legal_strategy) :-
    once(best_strategy_clpfd(verstappen, Strategy, _)),
    once(strategy:legal_strategy(verstappen, Strategy)).

% Test 14: An unknown driver fails cleanly.
test(best_strategy_clpfd_unknown_driver_fails) :-
    \+ best_strategy_clpfd(unknown, _, _).

% Test 15: The helper minimizes [medium, soft] to 9/6 and 1414.9 s.
test(minimize_strategy_time_medium_soft) :-
    minimize_strategy_time([medium, soft], Durations, Time),
    Durations == [9, 6],
    abs(Time - 1414.9) =< 0.1.

:- end_tests(strategy_clpfd).
