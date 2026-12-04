%% =====================================================================
%% F1 Race Reasoner - Enriched Explanation Tests (v2)
%% =====================================================================

:- use_module('../data/base_scenario').
:- use_module('../src/explanation').

:- begin_tests(explanation_v2).

% Test 1: a penalty rule returns the original and bound goals.
test(penalty_rule_substitution) :-
    solve_with_subs(penalty(leclerc, 3, P), Tree),
    P == five_second_penalty,
    Tree = proof_subs(
        penalty(_, _, _),
        penalty(leclerc, 3, five_second_penalty),
        rule,
        _
    ).

% Test 2: a legality rule contains a negated child node.
test(legal_lap_neg_child) :-
    solve_with_subs(is_legal_lap(leclerc, 32), Tree),
    Tree = proof_subs(
        is_legal_lap(leclerc, 32),
        is_legal_lap(leclerc, 32),
        rule,
        [proof_subs(
            \+ exceeded_track_limits(leclerc, 32),
            \+ exceeded_track_limits(leclerc, 32),
            neg,
            []
        )]
    ).

% Test 3: the first solution binds the driver and the root keeps the
% original variable.
test(driver_fact_substitution) :-
    solve_with_subs(driver(X, ferrari), Tree),
    X == leclerc,
    Tree = proof_subs(
        driver(OriginalDriver, ferrari),
        driver(leclerc, ferrari),
        fact,
        []
    ),
    var(OriginalDriver).

:- end_tests(explanation_v2).
