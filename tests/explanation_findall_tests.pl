%% =====================================================================
%% F1 Race Reasoner - findall/3 Explanation Tests
%% =====================================================================

:- use_module('../data/base_scenario').
:- use_module('../src/explanation').
:- use_module('../src/pretty_print').

:- begin_tests(explanation_findall).

test(findall_list_is_visible) :-
    solve(findall(X, driver(X, ferrari), L), Tree),
    L == [leclerc, sainz],
    Tree = proof(_, findall_node([leclerc, sainz])).

test(best_strategy_contains_30_item_findall) :-
    solve(best_strategy(verstappen, _, _), Tree),
    once(tree_findall_list(Tree, List)),
    length(List, 30).

test(findall_single_solution) :-
    solve(findall(X, illegal_action(leclerc, 3, X), L), _),
    L == [track_limits].

test(findall_empty_result_is_valid) :-
    solve(findall(X, exceeded_track_limits(X, 99), L), _),
    L == [].

test(other_meta_predicates_stay_builtin) :-
    solve(setof(X, driver(X, ferrari), L), proof(_, builtin)),
    L == [leclerc, sainz].

test(pretty_print_truncates_findall_list) :-
    solve(best_strategy(verstappen, _, _), Tree),
    with_output_to(string(Text), pretty_print(Tree)),
    once(sub_string(Text, _, _, _, "(30 items)")),
    once(sub_string(Text, _, _, _, "...")).

tree_findall_list(proof(_, findall_node(List)), List) :-
    !.
tree_findall_list(proof(_, rule(Body, _)), List) :-
    !,
    tree_findall_list(Body, List).
tree_findall_list(proof(_, conj(Left, Right)), List) :-
    !,
    (   tree_findall_list(Left, List)
    ;   tree_findall_list(Right, List)
    ).

:- end_tests(explanation_findall).
