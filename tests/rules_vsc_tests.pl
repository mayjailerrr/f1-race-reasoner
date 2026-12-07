:- use_module('../src/rules_vsc').

:- begin_tests(rules_vsc).

test(vsc_delta_violation_when_positive) :-
    once(vsc_delta_violation(verstappen, 10, 0.8)).

test(vsc_delta_compliant_when_zero) :-
    vsc_delta_compliant(leclerc, 10, 0.0).

test(vsc_delta_zero_is_not_a_violation) :-
    \+ vsc_delta_violation(leclerc, 10, _).

test(vsc_delta_violation_requires_vsc_status) :-
    \+ vsc_delta_violation(verstappen, 9, _).

test(vsc_delta_compliant_requires_vsc_status) :-
    \+ vsc_delta_compliant(verstappen, 9, _).

:- end_tests(rules_vsc).
