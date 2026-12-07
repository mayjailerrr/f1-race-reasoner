%% =====================================================================
%% F1 Race Reasoner - Pretty Printer for Proof Trees
%% =====================================================================
%% Formats the structured proof trees produced by src/explanation.pl
%% into a readable, indented textual representation.
%%
%% Output format:
%%   Each node starts with "+--" and is indented three spaces per level.
%%   Leaves (facts, built-ins, not-provable goals) carry a tag in
%%   parentheses to make their nature explicit.
%%
%% Example:
%%   +-- is_legal_lap(leclerc, 32)
%%       +-- \+ exceeded_track_limits(leclerc, 32)  [not provable: all clauses failed]
%% =====================================================================

:- module(pretty_print, [
    pretty_print/1,
    pretty_print/2,
    pretty_print_subs/1,
    pretty_print_subs/2
]).

:- use_module(library(lists), [append/3, nth1/3]).

%% pretty_print(+Tree) is det.
%
%  Prints a readable, indented representation of Tree to standard output.
%
pretty_print(Tree) :-
    pretty_print(Tree, 0).

%% pretty_print(+Tree, +Indent) is det.
%
%  Same as pretty_print/1 but starting at the given indent level.
%  Indent is the number of three-space blocks to prefix the output.
%
pretty_print(proof(Goal, fact), Indent) :- !,
    indent(Indent),
    short_goal_text(Goal, Text),
    format("+-- ~s  [fact]~n", [Text]).
pretty_print(proof(Goal, builtin), Indent) :- !,
    indent(Indent),
    short_goal_text(Goal, Text),
    format("+-- ~s  [builtin]~n", [Text]).
pretty_print(proof(Goal, findall_node(List)), Indent) :- !,
    indent(Indent),
    findall_goal_text(Goal, GoalText, VarText),
    format("+-- ~w~n", [GoalText]),
    length(List, Count),
    findall_display_list(List, DisplayList),
    Indent1 is Indent + 1,
    indent(Indent1),
    format("=> ~w = ~w  (~w items)~n", [VarText, DisplayList, Count]).
pretty_print(proof(Goal, rule(Body, true)), Indent) :- !,
    indent(Indent),
    short_goal_text(Goal, Text),
    format("+-- ~s  [cut]~n", [Text]),
    Indent1 is Indent + 1,
    pretty_print(Body, Indent1).
pretty_print(proof(Goal, rule(Body, false)), Indent) :- !,
    indent(Indent),
    short_goal_text(Goal, Text),
    format("+-- ~s~n", [Text]),
    Indent1 is Indent + 1,
    pretty_print(Body, Indent1).
pretty_print(proof((A, B), conj(PA, PB)), Indent) :- !,
    indent(Indent),
    format("+-- conjunction~n"),
    Indent1 is Indent + 1,
    short_goal_text(A, AText),
    indent(Indent1), format("~s~n", [AText]),
    pretty_print(PA, Indent1),
    short_goal_text(B, BText),
    indent(Indent1), format("~s~n", [BText]),
    pretty_print(PB, Indent1).
pretty_print(proof(\+ G, not_provable(G, Reason)), Indent) :- !,
    indent(Indent),
    reason_text(Reason, Text),
    format("+-- \\+ ~w  [not provable: ~w]~n", [G, Text]).

%% pretty_print_subs(+Tree) is det.
%
%  Prints an enriched proof_subs/4 tree to standard output.
%
pretty_print_subs(Tree) :-
    pretty_print_subs(Tree, 0).

%% pretty_print_subs(+Tree, +Indent) is det.
%
%  Same as pretty_print_subs/1 but starting at the given indent level.
%  Each node shows its original goal, the best-effort variable bindings,
%  and then its children. Source variable names are not retained by
%  Prolog terms, so binding names are synthesized as A, B, C, ...
%
pretty_print_subs(
    proof_subs(OriginalGoal, BoundGoal, Kind, Children),
    Indent
) :-
    indent(Indent),
    subs_goal_text(Kind, OriginalGoal, GoalText),
    format("+-- ~s", [GoalText]),
    kind_tag(Kind, Children),
    format("~n", []),
    print_subs_bindings(OriginalGoal, BoundGoal, Indent),
    Indent1 is Indent + 1,
    print_subs_children(Children, Indent1).

subs_goal_text(conj, Goal, Text) :-
    !,
    term_text(Goal, Inner),
    format(string(Text), "(~s)", [Inner]).
subs_goal_text(_, Goal, Text) :-
    term_text(Goal, Text).

kind_tag(fact, _) :- !, format("  [fact]").
kind_tag(builtin, _) :- !, format("  [builtin]").
kind_tag(neg, Children) :- !,
    negation_reason_text(Children, Text),
    format("  [not provable: ~w]", [Text]).
kind_tag(_, _).

negation_reason_text([not_provable_subs(_, Reason)], Text) :-
    !,
    reason_text(Reason, Text).
negation_reason_text(_, "all clauses failed").

reason_text(no_clause, "no clause") :- !.
reason_text(all_failed, "all clauses failed") :- !.
reason_text(depth_exceeded, "depth exceeded") :- !.
reason_text(Reason, Reason).

print_subs_bindings(OriginalGoal, BoundGoal, Indent) :-
    subs_bindings(OriginalGoal, BoundGoal, Pairs),
    (   Pairs == []
    ->  true
    ;   Indent1 is Indent + 1,
        indent(Indent1),
        format("=> "),
        print_binding_pairs(Pairs),
        format("~n", [])
    ).

print_binding_pairs([Name-Value]) :-
    !,
    format("~w = ~p", [Name, Value]).
print_binding_pairs([Name-Value|Pairs]) :-
    format("~w = ~p, ", [Name, Value]),
    print_binding_pairs(Pairs).

print_subs_children([], _).
print_subs_children([not_provable_subs(_, _)|Children], Indent) :-
    !,
    print_subs_children(Children, Indent).
print_subs_children([Child|Children], Indent) :-
    pretty_print_subs(Child, Indent),
    print_subs_children(Children, Indent).

subs_bindings(OriginalGoal, BoundGoal, Pairs) :-
    copy_term(OriginalGoal, Pattern),
    term_variables(Pattern, Vars),
    copy_term(Vars, NameVars),
    Pattern = BoundGoal,
    numbervars(NameVars, 0, _),
    findall(
        Name-Value,
        ( nth1(Index, Vars, Value),
          ground(Value),
          nth1(Index, NameVars, NameVar),
          binding_name(NameVar, Name)
        ),
        Pairs
    ).

binding_name(NameVar, Name) :-
    format(atom(Name), "~p", [NameVar]).

term_text(Term, Text) :-
    copy_term(Term, Copy),
    numbervars(Copy, 0, _),
    with_output_to(
        string(Text),
        write_term(Copy, [quoted(true), numbervars(true)])
    ).

short_goal_text(Term, Text) :-
    copy_term(Term, Copy),
    truncate_lists(Copy, Truncated),
    numbervars(Truncated, 0, _),
    with_output_to(
        string(Text),
        write_term(Truncated, [quoted(true), numbervars(true)])
    ).

truncate_lists(Term, Truncated) :-
    is_list(Term),
    !,
    length(Term, Count),
    (   Count > 10
    ->  take(5, Term, First),
        append(First, [...], Truncated)
    ;   truncate_list_items(Term, Truncated)
    ).
truncate_lists(Term, Truncated) :-
    compound(Term),
    !,
    Term =.. [Functor|Args],
    maplist(truncate_lists, Args, TruncatedArgs),
    Truncated =.. [Functor|TruncatedArgs].
truncate_lists(Term, Term).

truncate_list_items([], []).
truncate_list_items([Item|Items], [TruncatedItem|TruncatedItems]) :-
    truncate_lists(Item, TruncatedItem),
    truncate_list_items(Items, TruncatedItems).

findall_goal_text(Goal, GoalText, VarText) :-
    copy_term(Goal, Copy),
    Copy = findall(_, _, ListVar),
    numbervars(Copy, 0, _),
    with_output_to(
        string(GoalText),
        write_term(Copy, [quoted(true), numbervars(true)])
    ),
    with_output_to(
        string(VarText),
        write_term(ListVar, [quoted(true), numbervars(true)])
    ).

findall_display_list(List, DisplayList) :-
    length(List, Count),
    (   Count > 10
    ->  take(5, List, First),
        append(First, [...], DisplayList)
    ;   DisplayList = List
    ).

take(0, _, []) :- !.
take(_, [], []) :- !.
take(N, [Item|Items], [Item|Taken]) :-
    N > 0,
    Next is N - 1,
    take(Next, Items, Taken).

%% indent(+N) is det.

%
%  Prints N blocks of three spaces.
%
indent(0) :- !.
indent(N) :-
    N > 0,
    format("   "),
    N1 is N - 1,
    indent(N1).