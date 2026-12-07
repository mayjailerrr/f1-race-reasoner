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

:- use_module(library(lists), [nth1/3]).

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
    format("+-- ~w  [fact]~n", [Goal]).
pretty_print(proof(Goal, builtin), Indent) :- !,
    indent(Indent),
    format("+-- ~w  [builtin]~n", [Goal]).
pretty_print(proof(Goal, rule(Body, true)), Indent) :- !,
    indent(Indent),
    format("+-- ~w  [cut]~n", [Goal]),
    Indent1 is Indent + 1,
    pretty_print(Body, Indent1).
pretty_print(proof(Goal, rule(Body, false)), Indent) :- !,
    indent(Indent),
    format("+-- ~w~n", [Goal]),
    Indent1 is Indent + 1,
    pretty_print(Body, Indent1).
pretty_print(proof((A, B), conj(PA, PB)), Indent) :- !,
    indent(Indent),
    format("+-- conjunction~n"),
    Indent1 is Indent + 1,
    indent(Indent1), format("~w~n", [A]),
    pretty_print(PA, Indent1),
    indent(Indent1), format("~w~n", [B]),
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