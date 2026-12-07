%% =====================================================================
%% F1 Race Reasoner - Explanation Tests
%% =====================================================================

:- use_module('../data/base_scenario').
:- use_module('../src/explanation').

:- begin_tests(explanation).

% Test 1: solve/2 produces a fact proof.
test(solve_fact) :-
    solve(driver(leclerc, ferrari),
          proof(driver(leclerc, ferrari), fact)).

% Test 2: solve/2 produces a rule proof with a nested body.
test(solve_rule) :-
    solve(exceeded_track_limits(leclerc, 3),
          proof(exceeded_track_limits(leclerc, 3), rule(_, false))).

% Test 3: solve/2 handles negation as failure.
test(solve_negation) :-
    solve(is_legal_lap(leclerc, 32),
          proof(is_legal_lap(leclerc, 32),
                rule(proof(\+ exceeded_track_limits(leclerc, 32),
                            not_provable(exceeded_track_limits(leclerc, 32),
                                         all_failed)),
                     false))).

% Test 4: solve/2 fails for an unprovable goal.
test(solve_unprovable) :-
    \+ solve(exceeded_track_limits(leclerc, 32), _).

% Test 5: solve/3 respects the depth budget.
test(solve_depth_exhausted) :-
    \+ solve(is_legal_lap(leclerc, 32), _, 1).

:- end_tests(explanation).

:- begin_tests(explain).

% Test 6: explain/2 succeeds on a penalty rule and returns a tree.
test(explain_penalty_success) :-
    with_output_to(string(_), explain(penalty(leclerc, 3, P), E)),
    P == five_second_penalty,
    E = proof(_, _).

% Test 7: explain/2 on an unprovable goal returns no_proof/1.
test(explain_no_proof, [nondet]) :-
    with_output_to(string(Out), explain(penalty(leclerc, 32, _), E)),
    E = no_proof(_),
    sub_string(Out, _, _, _, "No proof found").

% Test 8: explain/2 works for legality rules.
test(explain_illegal_overtake) :-
    with_output_to(string(_),
                   explain(illegal_overtake(hamilton, piastri, 7), E)),
    E = proof(_, _).

% Test 9: explain/2 works for strategy rules.
test(explain_legal_strategy) :-
    with_output_to(string(_),
                   explain(legal_strategy(leclerc, [soft, hard]), E)),
    E = proof(_, _).

% Test 9b: the meta-interpreter follows private helpers, so
% strategy_time/3 can be explained end to end.
test(explain_strategy_time) :-
    with_output_to(string(_),
                   explain(strategy_time([soft, hard], 1, T), E)),
    abs(T - 1419.1) < 0.01,
    E = proof(_, _).

% Test 9c: best_strategy/3 can be explained even though it uses
% findall/3 and the private strategy_candidate/3 helper.
test(explain_best_strategy) :-
    with_output_to(string(_),
                   explain(best_strategy(verstappen, S, _), E)),
    S == [medium, soft],
    E = proof(_, _).

% Test 9d: solve/2 backtracks through alternative facts until it finds
% a complete proof for a goal with an unbound output.
test(solve_unbound_output) :-
    solve(current_tyre(leclerc, 7, Compound), _),
    Compound == hard.

:- end_tests(explain).