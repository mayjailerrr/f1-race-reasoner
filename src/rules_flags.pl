:- module(rules_flags, [
    blue_flag_violation/3,
    blue_flag_respected/3
]).

:- use_module('../data/base_scenario').

blue_flag_violation(Driver, Lap, Leader) :-
    event(Lap, blue_flag, Driver, ignored(Leader)).

blue_flag_respected(Driver, Lap, Leader) :-
    event(Lap, blue_flag, Driver, respected(Leader)).
