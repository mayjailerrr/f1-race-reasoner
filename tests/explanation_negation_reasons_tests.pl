:- use_module('../data/base_scenario').
:- use_module('../src/explanation').
:- use_module('../src/pretty_print').

:- begin_tests(explanation_negation_reasons).

test(solve_no_clause_reason) :-
    solve(\+ nonexistent_predicate, Tree),
    Tree == proof(\+ nonexistent_predicate,
                  not_provable(nonexistent_predicate, no_clause)).

test(solve_all_failed_reason) :-
    solve(\+ driver(nobody, ferrari), Tree),
    Tree == proof(\+ driver(nobody, ferrari),
                  not_provable(driver(nobody, ferrari), all_failed)).

test(solve_depth_exceeded_reason) :-
    solve(\+ legal_strategy(leclerc, [soft]), Tree, 1),
    Tree == proof(\+ legal_strategy(leclerc, [soft]),
                  not_provable(legal_strategy(leclerc, [soft]),
                               depth_exceeded)).

test(pretty_print_no_clause_reason) :-
    solve(\+ nonexistent_predicate, Tree),
    print_tree(Tree, Text),
    once(sub_string(Text, _, _, _, "[not provable: no clause]")).

test(pretty_print_all_failed_reason) :-
    solve(\+ driver(nobody, ferrari), Tree),
    print_tree(Tree, Text),
    once(sub_string(Text, _, _, _, "[not provable: all clauses failed]")).

test(pretty_print_depth_exceeded_reason) :-
    solve(\+ legal_strategy(leclerc, [soft]), Tree, 1),
    print_tree(Tree, Text),
    once(sub_string(Text, _, _, _, "[not provable: depth exceeded]")).

print_tree(Tree, Text) :-
    with_output_to(string(Text), pretty_print(Tree)).

:- end_tests(explanation_negation_reasons).
