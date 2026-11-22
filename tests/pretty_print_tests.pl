%% =====================================================================
%% F1 Race Reasoner - Pretty Print Tests
%% =====================================================================

:- use_module('../src/explanation').
:- use_module('../src/pretty_print').

:- begin_tests(pretty_print).

% Test 58: pretty_print/1 handles a fact leaf without crashing.
test(pretty_print_fact) :-
    solve(driver(leclerc, ferrari), Tree),
    with_output_to(string(_), pretty_print(Tree)).

% Test 59: pretty_print/1 handles a rule with negation as failure.
test(pretty_print_rule_negation) :-
    solve(is_legal_lap(leclerc, 32), Tree),
    with_output_to(string(_), pretty_print(Tree)).

% Test 60: pretty_print/1 handles a conjunction node.
test(pretty_print_conjunction) :-
    solve((driver(leclerc, ferrari), team(ferrari)), Tree),
    with_output_to(string(_), pretty_print(Tree)).

% Test 61: pretty_print/2 accepts a custom starting indent level.
test(pretty_print_with_indent) :-
    solve(driver(leclerc, ferrari), Tree),
    with_output_to(string(_), pretty_print(Tree, 2)).

:- end_tests(pretty_print).