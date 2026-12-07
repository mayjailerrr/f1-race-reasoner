:- use_module('../src/rules_drs').

:- begin_tests(rules_drs).

test(drs_allowed_on_green_lap) :-
    drs_allowed(verstappen, 9).

test(drs_not_allowed_on_first_lap) :-
    \+ drs_allowed(verstappen, 1).

test(drs_not_allowed_under_safety_car) :-
    \+ drs_allowed(leclerc, 8).

test(drs_violation_under_safety_car) :-
    drs_violation(leclerc, 8, sc).

test(drs_use_under_green_is_legal) :-
    \+ drs_violation(verstappen, 9, _).

test(drs_requires_an_on_track_driver) :-
    \+ drs_allowed(sainz, 9).

:- end_tests(rules_drs).
