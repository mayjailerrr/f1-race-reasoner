%% =====================================================================
%% F1 Race Reasoner - Enriched JSON Codec Tests
%% =====================================================================

:- use_module('../../api/json_codec').
:- use_module('../../src/explanation').
:- use_module(library(lists), [member/2]).

:- begin_tests(json_codec_subs).

% Test 1: enriched JSON exposes the original goal, bound goal, and all
% three bindings.
test(proof_subs_to_json_penalty_bindings) :-
    Tree = proof_subs(
        penalty(D, L, P),
        penalty(leclerc, 3, five_second_penalty),
        rule,
        []
    ),
    proof_subs_to_json(Tree, Json),
    get_dict(originalGoal, Json, "penalty(A,B,C)"),
    get_dict(boundGoal, Json, "penalty(leclerc,3,five_second_penalty)"),
    get_dict(kind, Json, rule),
    get_dict(children, Json, []),
    get_dict(bindings, Json, Bindings),
    get_dict('A', Bindings, leclerc),
    get_dict('B', Bindings, 3),
    get_dict('C', Bindings, five_second_penalty).

% Test 2: a fact with a variable keeps the original and bound goals.
test(proof_subs_to_json_driver_binding) :-
    solve_with_subs(driver(X, ferrari), Tree),
    X == leclerc,
    proof_subs_to_json(Tree, Json),
    get_dict(originalGoal, Json, "driver(A,ferrari)"),
    get_dict(boundGoal, Json, "driver(leclerc,ferrari)"),
    get_dict(bindings, Json, Bindings),
    get_dict('A', Bindings, leclerc).

% Test 3: all three v2 trees from #47 are convertible.
test(proof_subs_to_json_handles_v2_cases) :-
    forall(
        member(Goal, [penalty(leclerc, 3, _),
                      is_legal_lap(leclerc, 32),
                      driver(_, ferrari)]),
        ( solve_with_subs(Goal, Tree),
          proof_subs_to_json(Tree, Json),
          get_dict(originalGoal, Json, _),
          get_dict(boundGoal, Json, _),
          get_dict(kind, Json, _),
          get_dict(children, Json, _)
        )
    ).

% Test 4: negated nodes expose their evidence-based reason.
test(proof_subs_to_json_negation_reason) :-
    solve_with_subs(\+ driver(nobody, _), Tree),
    proof_subs_to_json(Tree, Json),
    get_dict(kind, Json, neg),
    get_dict(reason, Json, all_failed),
    get_dict(children, Json, []).

:- end_tests(json_codec_subs).
