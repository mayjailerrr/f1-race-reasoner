%% =====================================================================
%% F1 Race Reasoner - Cut Reflection Tests
%% =====================================================================

:- use_module('../data/base_scenario').
:- use_module('../src/explanation').
:- use_module('../src/pretty_print').
:- use_module('../src/rules_penalties').

explanation_cut_choice(1, first) :-
    !.
explanation_cut_choice(1, second) :-
    atom(second).

:- begin_tests(explanation_cut).

test(penalty_rule_marks_cut_applied) :-
    solve(penalty(leclerc, 3, P), Tree),
    P == five_second_penalty,
    Tree = proof(_, rule(_, true)).

test(penalty_without_matching_lap_fails) :-
    \+ solve(penalty(verstappen, 1, _), _).

test(penalty_with_unmatchable_lap_has_no_proof) :-
    \+ solve(penalty(leclerc, 32, _), _),
    with_output_to(string(_), explain(penalty(leclerc, 32, _), Explanation)),
    Explanation = no_proof(_).

test(fact_has_no_cut_rule_node) :-
    solve(driver(leclerc, ferrari), Tree),
    Tree = proof(driver(leclerc, ferrari), fact),
    \+ Tree = proof(_, rule(_, _)).

test(illegal_action_rule_without_cut_has_false) :-
    solve(illegal_action(leclerc, 3, track_limits), Tree),
    Tree = proof(_, rule(_, false)).

test(cut_prunes_sibling_clauses) :-
    findall(Result, explanation:solve_goal(user, explanation_cut_choice(1, Result), _, 100), Results),
    Results == [first].

test(penalty_is_still_deterministic) :-
    findall(P, penalty(leclerc, 3, P), Penalties),
    Penalties == [five_second_penalty],
    findall(P, solve(penalty(leclerc, 3, P), _), Solved),
    Solved == [five_second_penalty].

test(pretty_print_marks_cut) :-
    solve(penalty(leclerc, 3, _), Tree),
    with_output_to(string(Text), pretty_print(Tree)),
    once(sub_string(Text, _, _, _, "[cut]")).

:- end_tests(explanation_cut).
