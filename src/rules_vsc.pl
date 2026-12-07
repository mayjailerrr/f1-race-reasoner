:- module(rules_vsc, [
    vsc_delta_violation/3,
    vsc_delta_compliant/3
]).

:- use_module('../data/base_scenario').
:- use_module('../src/facts').

vsc_delta_violation(Driver, Lap, Delta) :-
    event(Lap, vsc_delta, Driver, delta(Delta)),
    number(Delta),
    Delta > 0,
    lap_status(Lap, Status),
    Status == vsc.

vsc_delta_compliant(Driver, Lap, Delta) :-
    event(Lap, vsc_delta, Driver, delta(Delta)),
    number(Delta),
    Delta =< 0,
    lap_status(Lap, Status),
    Status == vsc.
