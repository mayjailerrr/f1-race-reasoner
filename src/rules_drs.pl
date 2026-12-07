:- module(rules_drs, [
    drs_allowed/2,
    drs_violation/3
]).

:- use_module('../data/base_scenario').
:- use_module('../src/facts').

drs_allowed(Driver, Lap) :-
    is_on_track(Driver, Lap),
    Lap > 1,
    lap_status(Lap, Status),
    Status == green.

drs_violation(Driver, Lap, Status) :-
    event(Lap, drs_use, Driver, _),
    lap_status(Lap, Status),
    Status \== green.
