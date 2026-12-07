%% =====================================================================
%% F1 Race Reasoner - Explanation Module (Meta-Interpreter)
%% =====================================================================
%% A meta-interpreter that treats clauses as data and produces a
%% structured SLD proof tree for a goal.
%%
%% Proof tree grammar:
%%
%%   Tree ::= true                         % goal trivially true
%%          | fact                         % user-defined fact
%%          | builtin                      % built-in predicate
%%          | rule(Tree, CutApplied)       % user rule body and cut status
%%          | conj(Tree, Tree)             % conjunction (A, B)
%%          | not_provable(Goal, Reason)   % classified negation as failure
%%          | findall_node(List)           % specialized findall/3 result
%%
%%   proof(Goal, Tree) pairs Goal with the tree that proves it.
%% =====================================================================

:- module(explanation, [
    solve/2,
    solve/3,
    solve_with_subs/2,
    solve_with_subs/3,
    negation_reason/3,
    explain/2
]).

:- use_module('../data/base_scenario').
:- use_module('../src/facts').
:- use_module('../src/rules_legality').
:- use_module('../src/rules_penalties').
:- use_module('../src/strategy').
:- use_module('../src/pretty_print').
:- use_module(library(lists), [append/3, member/2, reverse/2]).

%% solve(+Goal, -Tree) is semidet.
%
%  Tree is a structured proof of the first derivation of Goal obtained
%  by SLD resolution. Uses the default depth budget of 100 and the
%  explanation module as the initial resolution context.
%
solve(Goal, Tree) :-
    solve(Goal, Tree, 100).

%% solve(+Goal, -Tree, +MaxDepth) is semidet.
%
%  Same as solve/2, bounded by MaxDepth recursive steps. Resolution may
%  backtrack internally until it finds a complete proof, but the public
%  predicate returns exactly one derivation. This is what the
%  explanation layer needs: one readable proof, not a proof enumerator.
%
solve(Goal, Tree, MaxDepth) :-
    solve(explanation, Goal, Tree, MaxDepth).

%% solve(+Context, +Goal, -Tree, +MaxDepth) is semidet.
%
%  Internal deterministic entry point. solve_goal/4 performs the
%  module-aware search and may backtrack through alternative facts and
%  rules until a complete proof is found; once/1 commits to the first
%  one.
%
solve(Context, Goal, Tree, MaxDepth) :-
    once(solve_goal(Context, Goal, Tree, MaxDepth)).

%% solve_with_subs(+Goal, -EnrichedTree) is semidet.
%
%  EnrichedTree is the first proof of Goal in the v2 format:
%
%    proof_subs(OriginalGoal, BoundGoal, Kind, Children)
%
%  OriginalGoal is a copy of the goal before resolution, BoundGoal is the
%  same term after success, Kind is one of fact, builtin, rule, conj, or
%  neg, and Children is the list of child proofs. This predicate is
%  additive: solve/2, solve/3, and explain/2 keep the original tree
%  format.
%
solve_with_subs(Goal, EnrichedTree) :-
    solve_with_subs(Goal, EnrichedTree, 100).

%% solve_with_subs(+Goal, -EnrichedTree, +MaxDepth) is semidet.
%
%  Same as solve_with_subs/2 with an explicit depth budget. Exposed for
%  diagnostics and tests that need to exercise depth exhaustion.
%
solve_with_subs(Goal, EnrichedTree, MaxDepth) :-
    copy_term(Goal, OriginalGoal),
    once(solve_subs(explanation, Goal, OriginalGoal, EnrichedTree, MaxDepth)).

%% solve_subs(+Context, +Goal, +OriginalGoal, -EnrichedTree, +MaxDepth) is nondet.
%
%  Parallel meta-interpreter that preserves the original goal at every
%  node. It follows the same control flow as solve_goal/4 but does not
%  replace it.
%
solve_subs(_, _, _, _, 0) :-
    !,
    mark_depth_exceeded,
    fail.
solve_subs(_, true, OriginalGoal, proof_subs(OriginalGoal, true, builtin, []), _) :-
    !.
solve_subs(M, (A, B), OriginalGoal,
           proof_subs(OriginalGoal, (A, B), conj, [PA, PB]), D) :-
    !,
    OriginalGoal = (OriginalA, OriginalB),
    D1 is D - 1,
    solve_subs(M, A, OriginalA, PA, D1),
    solve_subs(M, B, OriginalB, PB, D1).
solve_subs(M, \+ G, OriginalGoal,
           proof_subs(OriginalGoal, \+ G, neg,
                      [not_provable_subs(OriginalG, Reason)]), D) :-
    !,
    OriginalGoal = (\+ OriginalG),
    negation_reason(M, G, D, Reason),
    Reason \== proved.
solve_subs(M, Goal, OriginalGoal,
           proof_subs(OriginalGoal, Goal, builtin, []), _) :-
    resolve_goal(M, Goal, Module, PlainGoal),
    is_builtin_goal(Module, PlainGoal),
    call(Module:PlainGoal).
solve_subs(M, Goal, OriginalGoal,
           proof_subs(OriginalGoal, Goal, fact, []), _) :-
    resolve_goal(M, Goal, Module, PlainGoal),
    \+ is_builtin_goal(Module, PlainGoal),
    clause(Module:PlainGoal, true).
solve_subs(M, Goal, OriginalGoal,
           proof_subs(OriginalGoal, Goal, rule, [BodyProof]), D) :-
    resolve_goal(M, Goal, Module, PlainGoal),
    \+ is_builtin_goal(Module, PlainGoal),
    clause(Module:PlainGoal, Body),
    Body \== true,
    D1 is D - 1,
    copy_term(Body, OriginalBody),
    solve_subs(Module, Body, OriginalBody, BodyProof, D1).

%% negation_reason(+Goal, +MaxDepth, -Reason) is det.
%
%  Classifies why Goal cannot be proved at MaxDepth in the default
%  explanation context. Reason is one of proved, no_clause, all_failed,
%  or depth_exceeded.
%
negation_reason(Goal, MaxDepth, Reason) :-
    negation_reason(explanation, Goal, MaxDepth, Reason).

%% negation_reason(+Context, +Goal, +MaxDepth, -Reason) is det.
%
%  Classifies why Goal cannot be proved at MaxDepth. The classification
%  is evidence-based: no_clause means the predicate has no definition,
%  depth_exceeded means the search hit the depth limit, and all_failed
%  means a defined predicate was searched but no clause proved Goal.
%
negation_reason(Context, Goal, MaxDepth, Reason) :-
    scoped_goal(Context, Goal, ScopedGoal),
    (   has_any_clause(ScopedGoal)
    ->  negation_search_reason(Context, Goal, MaxDepth, Reason)
    ;   Reason = no_clause
    ).

scoped_goal(Context, Goal, ScopedGoal) :-
    (   nonvar(Goal),
        Goal = _:_
    ->  ScopedGoal = Goal
    ;   ScopedGoal = Context:Goal
    ).

negation_search_reason(Context, Goal, MaxDepth, Reason) :-
    gensym(explanation_depth_flag_, Flag),
    nb_setval(Flag, false),
    (   nb_current(explanation_depth_flags, OldFlags)
    ->  true
    ;   OldFlags = []
    ),
    nb_setval(explanation_depth_flags, [Flag|OldFlags]),
    setup_call_cleanup(
        true,
        classify_negation(Context, Goal, MaxDepth, Flag, Reason),
        (   nb_delete(Flag),
            (   OldFlags == []
            ->  nb_delete(explanation_depth_flags)
            ;   nb_setval(explanation_depth_flags, OldFlags)
            )
        )
    ).

classify_negation(Context, Goal, MaxDepth, Flag, Reason) :-
    catch(
        (   once(solve_subs(Context, Goal, _, _, MaxDepth))
        ->  Status = proved
        ;   Status = failed
        ),
        Error,
        Status = error(Error)
    ),
    (   Status == proved
    ->  Reason = proved
    ;   Status = error(ErrorTerm),
        ErrorTerm = error(existence_error(procedure, _), _)
    ->  Reason = no_clause
    ;   nb_getval(Flag, true)
    ->  Reason = depth_exceeded
    ;   Reason = all_failed
    ).

mark_depth_exceeded :-
    (   nb_current(explanation_depth_flags, Flags)
    ->  forall(member(Flag, Flags), nb_setval(Flag, true))
    ;   true
    ).

%% solve_goal(+Context, +Goal, -Tree, +MaxDepth) is nondet.
%
%  Module-aware meta-interpreter. Context is the module in which the
%  current goal must be resolved. When a rule body is entered,
%  resolution continues in the module that defines the rule, so private
%  helpers (e.g. strategy:stints_time/4) remain visible without
%  exporting them just for the explanation layer.
%
solve_goal(_, _, _, 0) :- !, fail.
solve_goal(_, true, true, _) :- !.
solve_goal(M, (A, B), proof((A, B), conj(PA, PB)), D) :-
    !,
    D1 is D - 1,
    solve_goal(M, A, PA, D1),
    solve_goal(M, B, PB, D1).
solve_goal(M, \+ G, proof(\+ G, not_provable(G, Reason)), D) :-
    !,
    scoped_goal(M, G, ScopedGoal),
    negation_reason(ScopedGoal, D, Reason),
    Reason \== proved.
%% findall/3 is specialized so the enumerated list is visible. The
%  elements are deliberately not expanded: doing so would require solving
%  each solution with a fresh depth budget and reifying its substitution.
%  That is out of scope; the list itself is the answer.
solve_goal(M, findall(Template, Goal, List),
           proof(DisplayGoal, findall_node(List)), _) :-
    !,
    copy_term(findall(Template, Goal, List), DisplayGoal),
    scoped_goal(M, Goal, ScopedGoal),
    findall(Template, ScopedGoal, List).
solve_goal(M, Goal, proof(Goal, builtin), _) :-
    resolve_goal(M, Goal, Module, PlainGoal),
    is_builtin_goal(Module, PlainGoal),
    call(Module:PlainGoal).
solve_goal(M, Goal, proof(Goal, fact), _) :-
    resolve_goal(M, Goal, Module, PlainGoal),
    \+ is_builtin_goal(Module, PlainGoal),
    clause(Module:PlainGoal, true).
solve_goal(M, Goal, proof(Goal, rule(BodyProof, CutApplied)), D) :-
    gensym(explanation_cut_key_, Key),
    with_cut_context(
        Key,
        solve_rule_clause(M, Goal, BodyProof, CutApplied, D)
    ).

solve_rule_clause(M, Goal, BodyProof, CutApplied, D) :-
    resolve_goal(M, Goal, Module, PlainGoal),
    \+ is_builtin_goal(Module, PlainGoal),
    D1 is D - 1,
    nb_current(explanation_cut_key, Key),
    nb_linkval(Key, rule_context(Goal)),
    catch(
        (   clause(Module:PlainGoal, Body),
            Body \== true,
            solve_body(Module, Body, Proof0, D1),
            CutApplied = false,
            BodyProof = Proof0
        ),
        cut_signal,
        (   nb_current(Key, cut_state(BeforeProofs, RestGoals, HeadGoal))
        ->  nb_delete(Key),
            !,
            Goal = HeadGoal,
            CutApplied = true,
            nb_linkval(Key, rule_context(HeadGoal)),
            solve_body_segment(Module, RestGoals, AfterProof, D1),
            combine_before_after(BeforeProofs, AfterProof, BodyProof)
        ;   throw(cut_signal)
        )
    ).

%% with_cut_context(+Key, :Goal) is semidet.
%
%  Makes Key the active cut context while Goal runs. Nested rule
%  expansions install their own context and restore the outer one.
%
with_cut_context(Key, Goal) :-
    (   nb_current(explanation_cut_key, OldKey)
    ->  true
    ;   OldKey = none
    ),
    nb_setval(explanation_cut_key, Key),
    setup_call_cleanup(
        true,
        Goal,
        restore_cut_context(Key, OldKey)
    ).

restore_cut_context(Key, OldKey) :-
    nb_delete(Key),
    (   OldKey == none
    ->  nb_delete(explanation_cut_key)
    ;   nb_setval(explanation_cut_key, OldKey)
    ).

solve_body_segment(Module, Goals, Proof, MaxDepth) :-
    nb_current(explanation_cut_key, Key),
    catch(
        (   solve_body_goals(Module, Goals, [], Proof0, MaxDepth, Key),
            Proof = Proof0
        ),
        cut_signal,
        (   nb_current(Key, cut_state(BeforeProofs, RestGoals, HeadGoal))
        ->  nb_delete(Key),
            !,
            nb_linkval(Key, rule_context(HeadGoal)),
            solve_body_segment(Module, RestGoals, AfterProof, MaxDepth),
            combine_before_after(BeforeProofs, AfterProof, Proof)
        ;   throw(cut_signal)
        )
    ).

%% solve_body(+Module, +Body, -Proof, +MaxDepth) is semidet.
%
%  Solves Body in the current cut context. A cut in the body is not
%  treated as a builtin: it stores the proof built so far and the
%  remaining goals, then throws cut_signal/0 to the enclosing rule.
%
solve_body(Module, Body, Proof, MaxDepth) :-
    nb_current(explanation_cut_key, Key),
    body_goals(Body, Goals),
    solve_body_goals(Module, Goals, [], Proof, MaxDepth, Key).

solve_body_goals(_, _, _, _, MaxDepth, _) :-
    MaxDepth =< 0,
    !,
    fail.
solve_body_goals(_, [], Proofs, Proof, _, _) :-
    !,
    reverse(Proofs, OrderedProofs),
    combine_body_proofs(OrderedProofs, Proof).
solve_body_goals(Module, [Goal|Rest], Proofs, Proof, MaxDepth, Key) :-
    (   Goal == !
    ->  nb_current(Key, rule_context(HeadGoal)),
        nb_setval(Key, cut_state(Proofs, Rest, HeadGoal)),
        throw(cut_signal)
    ;   MaxDepth1 is MaxDepth - 1,
        solve_goal(Module, Goal, GoalProof, MaxDepth1),
        solve_body_goals(Module, Rest, [GoalProof|Proofs], Proof, MaxDepth1, Key)
    ).

body_goals((A, B), Goals) :-
    !,
    body_goals(A, GoalsA),
    body_goals(B, GoalsB),
    append(GoalsA, GoalsB, Goals).
body_goals(Goal, [Goal]).

combine_before_after(BeforeProofs, AfterProof, Proof) :-
    reverse(BeforeProofs, OrderedProofs),
    append(OrderedProofs, [AfterProof], AllProofs),
    combine_body_proofs(AllProofs, Proof).

combine_body_proofs(Proofs0, Proof) :-
    exclude_true_proofs(Proofs0, Proofs),
    (   Proofs == []
    ->  Proof = true
    ;   combine_proof_list(Proofs, Proof)
    ).

exclude_true_proofs([], []).
exclude_true_proofs([true|Proofs], Rest) :-
    !,
    exclude_true_proofs(Proofs, Rest).
exclude_true_proofs([Proof|Proofs], [Proof|Rest]) :-
    exclude_true_proofs(Proofs, Rest).

combine_proof_list([Proof], Proof) :-
    !.
combine_proof_list([Proof|Proofs], proof((Goal, RestGoal), conj(Proof, RestProof))) :-
    combine_proof_list(Proofs, RestProof),
    proof_goal(RestProof, RestGoal),
    proof_goal(Proof, Goal).

proof_goal(proof(Goal, _), Goal).

%% resolve_goal(+Context, +Goal, -Module, -PlainGoal) is det.
%
%  Find the module that defines Goal as seen from Context. Explicitly
%  qualified goals keep their module. Imported predicates resolve to
%  their source module; local and built-in predicates resolve to
%  Context. This is what lets the meta-interpreter follow a rule body
%  into the private helpers of the module that owns the rule.
%
resolve_goal(Context, Goal, Module, PlainGoal) :-
    (   nonvar(Goal),
        Goal = M0:Plain0
    ->  (   predicate_property(M0:Plain0, imported_from(Def)),
            module_property(Def, class(user))
        ->  Module = Def
        ;   Module = M0
        ),
        PlainGoal = Plain0
    ;   (   predicate_property(Context:Goal, imported_from(Def)),
            module_property(Def, class(user))
        ->  Module = Def
        ;   Module = Context
        ),
        PlainGoal = Goal
    ).

%% is_builtin_goal(+Context, +Goal) is semidet.
%
%  True if Goal must be executed opaquely rather than expanded through
%  clause/2. This covers true built-ins, meta-predicates imported from
%  system modules (findall/3, sort/2, ...) and undefined predicates.
%  User predicates imported from project modules are not built-ins:
%  the meta-interpreter follows their bodies.
%
is_builtin_goal(Context, Goal) :-
    (   catch(predicate_property(Context:Goal, imported_from(Def)), _, fail)
    ->  \+ module_property(Def, class(user))
    ;   \+ has_clause(Context:Goal)
    ).

%% has_clause(+Goal) is semidet.
%
%  True if Goal has at least one user-defined clause. Fails for
%  built-in predicates and for undefined predicates.
%
has_clause(Goal) :-
    catch(clause(Goal, _), _, fail).

%% has_any_clause(+Goal) is semidet.
%
%  True if the predicate named by Goal has at least one clause in its
%  defining module. The head is generalized so a defined predicate is
%  detected even when no clause matches the concrete arguments. Undefined
%  predicates fail without throwing an existence error.
%
has_any_clause(Goal) :-
    catch(
        (   resolve_goal(explanation, Goal, Module, PlainGoal),
            functor(PlainGoal, Name, Arity),
            functor(Head, Name, Arity),
            clause(Module:Head, _)
        ),
        _,
        fail
    ).

%% explain(+Goal, -Explanation) is det.
%
%  Solves Goal with once(solve/2) and prints a readable proof tree to
%  standard output. Explanation unifies with the proof tree on success
%  and with no_proof(Goal) when the goal is not provable. The once/1
%  keeps explain/2 deterministic: the caller gets exactly one outcome.
%
explain(Goal, Explanation) :-
    (   once(solve(Goal, Tree))
    ->  Explanation = Tree,
        format("~n=== Explanation for: ~w ===~n", [Goal]),
        pretty_print(Tree),
        format("=== End of explanation ===~n", [])
    ;   Explanation = no_proof(Goal),
        format("~n=== Explanation for: ~w ===~n", [Goal]),
        format("No proof found: the goal is not provable.~n", []),
        format("=== End of explanation ===~n", [])
    ).