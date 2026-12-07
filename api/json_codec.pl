%% =====================================================================
%% F1 Race Reasoner - JSON Codec
%% =====================================================================
%% Converts domain terms into JSON-friendly dicts and back. This module
%% is the only place that knows the wire format of drivers, events,
%% penalties, strategies and proof trees.
%% =====================================================================

:- module(json_codec, [
    driver_to_json/2,
    driver_from_json/2,
    event_to_json/2,
    event_from_json/2,
    penalty_to_json/2,
    penalty_from_json/2,
    strategy_to_json/2,
    strategy_from_json/2,
    proof_tree_to_json/2,
    proof_tree_from_json/2,
    proof_subs_to_json/2,
    proof_to_json/2,
    action_to_json/2,
    strategy_to_json/4,
    goal_text/2
]).

:- use_module('../data/base_scenario').
:- use_module(library(lists), [nth1/3]).

%% ---------------------------------------------------------------------
%% Drivers
%% ---------------------------------------------------------------------

%% driver_to_json(+Driver, -Json) is semidet.
%
%  Driver is a base_scenario:driver/2 term.
%
driver_to_json(driver(Driver, Team), Json) :-
    atom(Driver),
    atom(Team),
    Json = _{driver: Driver, team: Team}.

%% driver_from_json(+Json, -Driver) is semidet.
%
%  Accepts both the canonical "driver" key and the "name" alias. The
%  predicate fails, rather than throwing, on malformed input.
%
driver_from_json(Json0, driver(Driver, Team)) :-
    json_normalize(Json0, Json),
    is_dict(Json),
    driver_name(Json, RawDriver),
    get_dict(team, Json, RawTeam),
    text_atom(RawDriver, Driver),
    text_atom(RawTeam, Team).

driver_name(Json, RawDriver) :-
    (   get_dict(driver, Json, RawDriver)
    ->  true
    ;   get_dict(name, Json, RawDriver)
    ).

%% ---------------------------------------------------------------------
%% Events
%% ---------------------------------------------------------------------

%% event_to_json(+Event, -Json) is semidet.
%
%  Event is a base_scenario:event/4 term. Details are rendered as text.
%
event_to_json(event(Lap, Type, Driver, Details), Json) :-
    integer(Lap),
    atom(Type),
    atom(Driver),
    goal_text(Details, DetailsText),
    Json = _{lap: Lap, type: Type, driver: Driver, details: DetailsText}.

%% event_from_json(+Json, -Event) is semidet.
%
%  Parses the textual Details field back into its Prolog term.
%
event_from_json(Json0, event(Lap, Type, Driver, Details)) :-
    json_normalize(Json0, Json),
    is_dict(Json),
    get_dict(lap, Json, Lap),
    integer(Lap),
    get_dict(type, Json, RawType),
    get_dict(driver, Json, RawDriver),
    get_dict(details, Json, RawDetails),
    text_atom(RawType, Type),
    text_atom(RawDriver, Driver),
    text_to_term(RawDetails, Details).

%% ---------------------------------------------------------------------
%% Penalties
%% ---------------------------------------------------------------------

%% penalty_to_json(+Penalty, -Json) is semidet.
%
%  Penalty is a rules_penalties:penalty/3 term.
%
penalty_to_json(penalty(Driver, Lap, Penalty), Json) :-
    atom(Driver),
    integer(Lap),
    atom(Penalty),
    Json = _{driver: Driver, lap: Lap, penalty: Penalty}.

%% penalty_from_json(+Json, -Penalty) is semidet.
%
%  Accepts both the canonical "penalty" key and the "type" alias.
%
penalty_from_json(Json0, penalty(Driver, Lap, Penalty)) :-
    json_normalize(Json0, Json),
    is_dict(Json),
    get_dict(driver, Json, RawDriver),
    get_dict(lap, Json, Lap),
    integer(Lap),
    penalty_type(Json, RawPenalty),
    text_atom(RawDriver, Driver),
    text_atom(RawPenalty, Penalty).

penalty_type(Json, RawPenalty) :-
    (   get_dict(penalty, Json, RawPenalty)
    ->  true
    ;   get_dict(type, Json, RawPenalty)
    ).

%% ---------------------------------------------------------------------
%% Strategies
%% ---------------------------------------------------------------------

%% strategy_to_json(+Strategy, -Json) is semidet.
%
%  Strategy is a non-empty list of tyre compound atoms.
%
strategy_to_json(Strategy, Json) :-
    is_list(Strategy),
    Strategy \== [],
    maplist(atom, Strategy),
    Json = Strategy.

%% strategy_from_json(+Json, -Strategy) is semidet.
%
%  Validates every compound against base_scenario:compound_pace/3.
%  Strings are accepted for convenience and converted to atoms.
%
strategy_from_json(Json0, Strategy) :-
    json_normalize(Json0, Json),
    is_list(Json),
    Json \== [],
    maplist(strategy_compound, Json, Strategy).

strategy_compound(Raw, Compound) :-
    text_atom(Raw, Compound),
    compound_pace(Compound, _, _).

%% ---------------------------------------------------------------------
%% Proof trees
%% ---------------------------------------------------------------------

%% proof_tree_to_json(+Tree, -Json) is semidet.
%
%  Converts a proof/2 tree into a flat node of the form
%  {goal: Text, kind: Kind, children: Children}. Kind is one of fact,
%  builtin, rule, conjunction, negation or findall. Rule nodes also carry
%  a cutApplied boolean; negation nodes carry a reason field: no_clause,
%  all_failed, or depth_exceeded. findall nodes carry count and a
%  truncated list of terms, encoded as text.
%
proof_tree_to_json(true, Json) :-
    !,
    Json = _{goal: "true", kind: fact, children: []}.
proof_tree_to_json(proof(Goal, fact), Json) :-
    !,
    goal_text(Goal, Text),
    Json = _{goal: Text, kind: fact, children: []}.
proof_tree_to_json(proof(Goal, builtin), Json) :-
    !,
    goal_text(Goal, Text),
    Json = _{goal: Text, kind: builtin, children: []}.
proof_tree_to_json(proof(Goal, findall_node(List)), Json) :-
    !,
    goal_text(Goal, Text),
    findall_payload_json(List, Count, Items),
    Json = _{goal: Text, kind: findall, children: [],
             count: Count, list: Items}.
proof_tree_to_json(proof(Goal, rule(Body, CutApplied)), Json) :-
    !,
    (   CutApplied == true
    ->  true
    ;   CutApplied == false
    ),
    goal_text(Goal, Text),
    proof_tree_to_json(Body, BodyJson),
    Json = _{goal: Text, kind: rule, children: [BodyJson],
             cutApplied: CutApplied}.
proof_tree_to_json(proof((A, B), conj(ProofA, ProofB)), Json) :-
    !,
    goal_text((A, B), Text),
    proof_tree_to_json(ProofA, JsonA),
    proof_tree_to_json(ProofB, JsonB),
    Json = _{goal: Text, kind: conjunction, children: [JsonA, JsonB]}.
proof_tree_to_json(proof(\+ Goal, not_provable(Goal, Reason)), Json) :-
    !,
    goal_text(\+ Goal, Text),
    Json = _{goal: Text, kind: negation, children: [], reason: Reason}.

%% proof_tree_from_json(+Json, -Tree) is semidet.
%
%  Reconstructs a proof/2 tree from the flat representation. Goal text
%  is parsed back with atom_to_term/3; malformed text fails instead of
%  raising a syntax error.
%
proof_tree_from_json(Json0, Tree) :-
    json_normalize(Json0, Json),
    is_dict(Json),
    get_dict(goal, Json, RawGoal),
    get_dict(kind, Json, RawKind),
    text_atom(RawKind, findall),
    !,
    text_to_term(RawGoal, Goal),
    get_dict(count, Json, Count),
    integer(Count),
    Count >= 0,
    get_dict(list, Json, RawList),
    is_list(RawList),
    maplist(findall_item_from_json, RawList, List),
    length(List, ListCount),
    ListCount =< Count,
    (   get_dict(children, Json, Children)
    ->  Children == []
    ;   true
    ),
    Tree = proof(Goal, findall_node(List)).
proof_tree_from_json(Json0, Tree) :-
    json_normalize(Json0, Json),
    is_dict(Json),
    get_dict(goal, Json, RawGoal),
    get_dict(kind, Json, RawKind),
    get_dict(children, Json, Children),
    is_list(Children),
    text_atom(RawKind, Kind),
    text_to_term(RawGoal, Goal),
    proof_tree_reason(Json, Kind, Reason),
    proof_tree_cut_applied(Json, Kind, CutApplied),
    proof_tree_from_json(Kind, Goal, Reason, CutApplied, Children, Tree).

proof_tree_reason(Json, negation, Reason) :-
    !,
    get_dict(reason, Json, RawReason),
    text_atom(RawReason, Reason),
    negation_reason_atom(Reason).
proof_tree_reason(_, _, none).

proof_tree_cut_applied(Json, rule, CutApplied) :-
    !,
    get_dict(cutApplied, Json, CutApplied),
    (   CutApplied == true
    ->  true
    ;   CutApplied == false
    ).
proof_tree_cut_applied(_, _, none).

negation_reason_atom(no_clause).
negation_reason_atom(all_failed).
negation_reason_atom(depth_exceeded).

proof_tree_from_json(fact, true, none, none, [], true) :-
    !.
proof_tree_from_json(fact, Goal, none, none, [], proof(Goal, fact)) :-
    !.
proof_tree_from_json(builtin, Goal, none, none, [], proof(Goal, builtin)) :-
    !.
proof_tree_from_json(rule, Goal, none, CutApplied, [Child],
                     proof(Goal, rule(Body, CutApplied))) :-
    !,
    proof_tree_from_json(Child, Body).
proof_tree_from_json(conjunction, Goal, none, none, [Left, Right],
                     proof(Goal, conj(ProofLeft, ProofRight))) :-
    !,
    proof_tree_from_json(Left, ProofLeft),
    proof_tree_from_json(Right, ProofRight).
proof_tree_from_json(negation, Ground, Reason, none, [],
                     proof(\+ Goal, not_provable(Goal, Reason))) :-
    !,
    Ground = (\+ Goal).

%% ---------------------------------------------------------------------
%% Enriched proof trees (v2)
%% ---------------------------------------------------------------------

%% proof_subs_to_json(+Tree, -Json) is semidet.
%
%  Converts a proof_subs/4 tree into a node with originalGoal,
%  boundGoal, bindings, kind, and children. Bindings are best-effort:
%  source variable names are not retained by Prolog terms, so names are
%  synthesized as A, B, C, ... in first-occurrence order.
%
proof_subs_to_json(
    proof_subs(OriginalGoal, BoundGoal, Kind, Children),
    Json
) :-
    goal_text(OriginalGoal, OriginalText),
    goal_text(BoundGoal, BoundText),
    subs_bindings_json(OriginalGoal, BoundGoal, Bindings),
    proof_subs_children_json(Kind, Children, ChildJson, Reason),
    Base = _{originalGoal: OriginalText,
             boundGoal: BoundText,
             bindings: Bindings,
             kind: Kind,
             children: ChildJson},
    (   Reason == none
    ->  Json = Base
    ;   put_dict(reason, Base, Reason, Json)
    ).

proof_subs_children_json(neg, [not_provable_subs(_, Reason)], [], Reason) :-
    !.
proof_subs_children_json(_, Children, ChildJson, none) :-
    maplist(proof_subs_to_json, Children, ChildJson).

subs_bindings_json(OriginalGoal, BoundGoal, Json) :-
    copy_term(OriginalGoal, Pattern),
    term_variables(Pattern, Vars),
    copy_term(Vars, NameVars),
    Pattern = BoundGoal,
    numbervars(NameVars, 0, _),
    findall(
        Name-JsonValue,
        ( nth1(Index, Vars, Value),
          ground(Value),
          nth1(Index, NameVars, NameVar),
          binding_name(NameVar, Name),
          binding_json_value(Value, JsonValue)
        ),
        Pairs
    ),
    dict_pairs(Json, json, Pairs).

binding_name(NameVar, Name) :-
    format(atom(Name), "~p", [NameVar]).

binding_json_value(Value, Value) :-
    (   integer(Value)
    ;   float(Value)
    ;   atom(Value)
    ;   string(Value)
    ),
    !.
binding_json_value(Value, Text) :-
    goal_text(Value, Text).

%% ---------------------------------------------------------------------
%% Legacy proof representation
%% ---------------------------------------------------------------------

%% proof_to_json(+Tree, -Json) is det.
%
%  Legacy nested proof representation kept for existing API consumers.
%  New code should use proof_tree_to_json/2.
%
proof_to_json(true, _{type: true}) :- !.
proof_to_json(proof(Goal, fact), Json) :-
    !,
    goal_text(Goal, Text),
    Json = _{type: fact, goal: Text}.
proof_to_json(proof(Goal, builtin), Json) :-
    !,
    goal_text(Goal, Text),
    Json = _{type: builtin, goal: Text}.
proof_to_json(proof(Goal, findall_node(List)), Json) :-
    !,
    goal_text(Goal, Text),
    findall_payload_json(List, Count, Items),
    Json = _{type: findall, goal: Text, count: Count, list: Items}.
proof_to_json(proof(Goal, rule(Body, CutApplied)), Json) :-
    !,
    goal_text(Goal, Text),
    proof_to_json(Body, BodyJson),
    Json = _{type: rule, goal: Text, body: BodyJson,
             cutApplied: CutApplied}.
proof_to_json(proof((A, B), conj(PA, PB)), Json) :-
    !,
    goal_text(A, TextA),
    goal_text(B, TextB),
    proof_to_json(PA, JsonA),
    proof_to_json(PB, JsonB),
    Json = _{type: conjunction,
             left: TextA,
             right: TextB,
             leftProof: JsonA,
             rightProof: JsonB}.
proof_to_json(proof(\+ G, not_provable(G, Reason)), Json) :-
    !,
    goal_text(G, Text),
    Json = _{type: negation,
             goal: Text,
             status: not_provable,
             reason: Reason}.
proof_to_json(Tree, Json) :-
    goal_text(Tree, Text),
    Json = _{type: unknown, term: Text}.

%% ---------------------------------------------------------------------
%% Other API terms
%% ---------------------------------------------------------------------

%% action_to_json(+Reason, -Json) is det.
%
%  Reason is an illegal_action/3 reason.
%
action_to_json(track_limits, _{type: track_limits}) :- !.
action_to_json(unsafe_release, _{type: unsafe_release}) :- !.
action_to_json(illegal_overtake(Victim),
               _{type: illegal_overtake, victim: Victim}) :- !.
action_to_json(drs_violation(Status),
               _{type: drs_violation, status: Status}) :- !.
action_to_json(vsc_delta_violation(Delta),
               _{type: vsc_delta_violation, delta: Delta}) :- !.
action_to_json(blue_flag_violation(Leader),
               _{type: blue_flag_violation, victim: Leader}) :- !.

%% strategy_to_json(+Strategy, +PitStops, +TotalTime, -Json) is det.
%
%  Legacy strategy summary with timing information.
%
strategy_to_json(Strategy, PitStops, TotalTime, Json) :-
    Json = _{strategy: Strategy, pitStops: PitStops, totalTime: TotalTime}.

%% ---------------------------------------------------------------------
%% Shared helpers
%% ---------------------------------------------------------------------

%% findall_payload_json(+List, -Count, -Items) is det.
%
%  Count is the full list length. Items is the first ten elements encoded
%  as text, matching the stable term representation used by goal_text/2.
%
findall_payload_json(List, Count, Items) :-
    length(List, Count),
    (   Count > 10
    ->  take(10, List, Shown)
    ;   Shown = List
    ),
    maplist(goal_text, Shown, Items).

findall_item_from_json(Value, Term) :-
    (   string(Value)
    ;   atom(Value)
    ),
    !,
    text_to_term(Value, Term).
findall_item_from_json(Value, Value).

take(0, _, []) :- !.
take(_, [], []) :- !.
take(N, [Item|Items], [Item|Taken]) :-
    N > 0,
    Next is N - 1,
    take(Next, Items, Taken).

%% goal_text(+Term, -Text) is det.
%
%  Render a term as a stable string. Variables are numbered before
%  printing so the output does not depend on internal variable ids.
%
goal_text(Term, Text) :-
    copy_term(Term, Copy),
    numbervars(Copy, 0, _),
    with_output_to(string(Text),
                   write_term(Copy, [quoted(true), numbervars(true)])).

%% json_normalize(+Term, -Normalized) is semidet.
%
%  atom_json_term/3 uses the classic json(NameValueList) representation
%  when reading, while handlers work with dicts. This normalizes either
%  representation, recursively, into dicts.
%
json_normalize(Term, Normalized) :-
    (   is_dict(Term)
    ->  dict_pairs(Term, Tag, Pairs),
        normalize_pairs(Pairs, NormalizedPairs),
        dict_pairs(Normalized, Tag, NormalizedPairs)
    ;   nonvar(Term),
        Term = json(Pairs),
        is_list(Pairs)
    ->  normalize_pairs(Pairs, NormalizedPairs),
        dict_pairs(Normalized, json, NormalizedPairs)
    ;   is_list(Term)
    ->  maplist(json_normalize, Term, Normalized)
    ;   Normalized = Term
    ).

normalize_pairs([], []).
normalize_pairs([Pair|Pairs], [NormalizedPair|NormalizedPairs]) :-
    normalize_pair(Pair, NormalizedPair),
    normalize_pairs(Pairs, NormalizedPairs).

normalize_pair(Key-Value, Key-Normalized) :-
    json_normalize(Value, Normalized).
normalize_pair(Key=Value, Key-Normalized) :-
    json_normalize(Value, Normalized).

%% text_atom(+Text, -Atom) is semidet.
text_atom(Value, Atom) :-
    (   atom(Value)
    ->  Atom = Value
    ;   string(Value)
    ->  atom_string(Atom, Value)
    ).

%% text_to_term(+Text, -Term) is semidet.
text_to_term(Text, Term) :-
    text_atom(Text, Atom),
    catch(atom_to_term(Atom, Term, _), _, fail).
