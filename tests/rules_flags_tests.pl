:- use_module('../src/rules_flags').

:- begin_tests(rules_flags).

test(blue_flag_ignored) :-
    blue_flag_violation(piastri, 9, hamilton).

test(blue_flag_not_ignored) :-
    \+ blue_flag_respected(piastri, 9, _).

test(blue_flag_absent_for_other_driver) :-
    \+ blue_flag_violation(hamilton, 9, _).

test(blue_flag_respected_requires_event) :-
    \+ blue_flag_respected(hamilton, 9, _).

:- end_tests(rules_flags).
