%% =====================================================================
%% F1 Race Reasoner - CLP(FD) Stint Duration Tests
%% =====================================================================

:- use_module('../src/strategy_clpfd').
:- use_module(library(lists)).

:- begin_tests(strategy_clpfd).

% Test 70: Two stints have 14 positive integer compositions of 15 laps.
test(two_stints_have_fourteen_compositions) :-
    findall(D, valid_durations(2, D), All),
    length(All, 14),
    forall(member(Durations, All), length(Durations, 2)).

% Test 71: Three stints have 91 positive integer compositions of 15 laps.
test(three_stints_have_ninety_one_compositions) :-
    findall(D, valid_durations(3, D), All),
    length(All, 91),
    forall(member(Durations, All), length(Durations, 3)).

% Test 72: Every generated duration list sums to the race length.
test(durations_sum_to_race_laps) :-
    forall(
        ( member(NumStints, [1, 2, 3]), valid_durations(NumStints, Durations) ),
        ( sum_list(Durations, Total), Total =:= 15 )
    ).

% Test 73: Every duration is an integer between 1 and the race length.
test(durations_are_bounded_integers) :-
    forall(
        ( member(NumStints, [1, 2, 3]), valid_durations(NumStints, Durations) ),
        forall(
            member(Duration, Durations),
            ( integer(Duration), Duration >= 1, Duration =< 15 )
        )
    ).

% Test 74: A single stint covers the whole race.
test(single_stint_covers_race) :-
    once(valid_durations(1, [15])).

% Test 75: More stints than max_stints/1 is rejected.
test(rejects_more_than_max_stints) :-
    \+ valid_durations(4, _).

:- end_tests(strategy_clpfd).
