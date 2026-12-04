%% =====================================================================
%% F1 Race Reasoner - Enriched Pretty Print Tests
%% =====================================================================

:- use_module('../src/explanation').
:- use_module('../src/pretty_print').
:- use_module(library(lists), [member/2]).

:- begin_tests(pretty_print_subs).

% Test 1: enriched output shows the original goal and all bindings.
test(pretty_print_subs_penalty_bindings) :-
    Tree = proof_subs(
        penalty(D, L, P),
        penalty(leclerc, 3, five_second_penalty),
        rule,
        []
    ),
    var(D),
    var(L),
    var(P),
    with_output_to(string(Output), pretty_print_subs(Tree)),
    once(sub_string(Output, _, _, _, "+-- penalty(A,B,C)")),
    once(sub_string(Output, _, _, _,
                    "=> A = leclerc, B = 3, C = five_second_penalty")).

% Test 2: pretty_print_subs/2 supports a custom starting indent.
test(pretty_print_subs_with_indent) :-
    Tree = proof_subs(
        driver(X, ferrari),
        driver(leclerc, ferrari),
        fact,
        []
    ),
    var(X),
    with_output_to(string(Output), pretty_print_subs(Tree, 1)),
    once(sub_string(Output, _, _, _, "   +-- driver(A,ferrari)  [fact]")).

% Test 3: all three v2 trees from #47 are renderable.
test(pretty_print_subs_handles_v2_cases) :-
    forall(
        member(Goal, [penalty(leclerc, 3, _),
                      is_legal_lap(leclerc, 32),
                      driver(_, ferrari)]),
        ( solve_with_subs(Goal, Tree),
          with_output_to(string(Output), pretty_print_subs(Tree)),
          Output \== ""
        )
    ).

:- end_tests(pretty_print_subs).
