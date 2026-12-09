:- use_module('../data/base_scenario').
:- use_module('../src/strategy_live').
:- use_module(library(lists)).

:- begin_tests(strategy_live).

test(lap_one_without_completed_stints_keeps_every_strategy) :-
    findall(Strategy, legal_strategy_live(verstappen, 1, Strategy), Strategies),
    length(Strategies, 30).

test(no_completed_stints_keeps_soft_first_strategies) :-
    once(legal_strategy_live(verstappen, 1, [soft, hard])).

test(completed_medium_stint_filters_prefix) :-
    findall(Strategy, legal_strategy_live(verstappen, 10, Strategy), Strategies),
    length(Strategies, 10),
    forall(member(Strategy, Strategies),
           Strategy = [medium|_]).

test(completed_medium_stint_rejects_soft_prefix) :-
    \+ legal_strategy_live(verstappen, 10, [soft, hard]).

test(completed_stints_form_full_prefix) :-
    findall(Strategy, legal_strategy_live(verstappen, 15, Strategy), Strategies),
    length(Strategies, 4),
    forall(member(Strategy, Strategies),
           append([medium, soft], _, Strategy)).

test(completed_stints_reject_incomplete_prefix) :-
    \+ legal_strategy_live(verstappen, 15, [medium, hard]).

test(no_stints_at_or_before_lap_falls_back_to_all_strategies) :-
    findall(Strategy, legal_strategy_live(leclerc, 1, Strategy), Strategies),
    length(Strategies, 30).

test(current_lap_must_be_positive) :-
    \+ legal_strategy_live(verstappen, 0, _).

test(unknown_driver_has_no_strategy) :-
    \+ legal_strategy_live(unknown, 1, _).

:- end_tests(strategy_live).
