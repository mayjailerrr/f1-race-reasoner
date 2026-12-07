%% =====================================================================
%% F1 Race Reasoner - JSON Codec Tests
%% =====================================================================
%% Round-trip and malformed-input tests for api/json_codec.pl. These
%% tests use atom_json_term/3 directly and never start an HTTP server.
%% =====================================================================

:- use_module(library(http/json)).
:- use_module(library(lists), [member/2]).
:- use_module('../../api/json_codec').
:- use_module('../../src/explanation').

:- begin_tests(json_codec).

roundtrip(Json, Decoded) :-
    atom_json_term(Atom, Json, []),
    atom_json_term(Atom, Decoded, []).

%% ---------------------------------------------------------------------
%% Drivers
%% ---------------------------------------------------------------------

test(driver_roundtrip) :-
    driver_to_json(driver(leclerc, ferrari), Json),
    roundtrip(Json, Decoded),
    driver_from_json(Decoded, Driver),
    Driver == driver(leclerc, ferrari).

test(driver_accepts_name_alias_and_strings) :-
    driver_from_json(_{name: "leclerc", team: "ferrari"},
                     driver(leclerc, ferrari)).

test(driver_malformed_fails) :-
    \+ driver_from_json(_{team: ferrari}, _),
    \+ driver_from_json(_{driver: 42, team: ferrari}, _),
    \+ driver_from_json(not_a_dict, _).

%% ---------------------------------------------------------------------
%% Events
%% ---------------------------------------------------------------------

test(event_roundtrip_atom_details) :-
    event_to_json(event(3, track_limits, leclerc, turn_4), Json),
    roundtrip(Json, Decoded),
    event_from_json(Decoded, Event),
    Event == event(3, track_limits, leclerc, turn_4).

test(event_roundtrip_compound_details) :-
    event_to_json(event(6, unsafe_release, sainz, released_into(hamilton)),
                  Json),
    roundtrip(Json, Decoded),
    event_from_json(Decoded, Event),
    Event == event(6, unsafe_release, sainz, released_into(hamilton)).

test(event_malformed_fails) :-
    \+ event_from_json(_{lap: 3, type: track_limits, driver: leclerc}, _),
    \+ event_from_json(_{lap: "3", type: track_limits,
                         driver: leclerc, details: turn_4}, _),
    \+ event_from_json(_{lap: 3, type: track_limits,
                         driver: leclerc, details: 42}, _),
    \+ event_from_json(_{lap: 3, type: track_limits,
                         driver: leclerc, details: "bad("}, _).

%% ---------------------------------------------------------------------
%% Penalties
%% ---------------------------------------------------------------------

test(penalty_roundtrip) :-
    penalty_to_json(penalty(leclerc, 3, five_second_penalty), Json),
    roundtrip(Json, Decoded),
    penalty_from_json(Decoded, Penalty),
    Penalty == penalty(leclerc, 3, five_second_penalty).

test(penalty_accepts_type_alias) :-
    penalty_from_json(_{driver: leclerc, lap: 3, type: drive_through},
                      penalty(leclerc, 3, drive_through)).

test(penalty_malformed_fails) :-
    \+ penalty_from_json(_{driver: leclerc, lap: 3}, _),
    \+ penalty_from_json(_{driver: leclerc, lap: "3",
                           penalty: drive_through}, _),
    \+ penalty_from_json(_{driver: leclerc, lap: 3, penalty: 42}, _).

%% ---------------------------------------------------------------------
%% Strategies
%% ---------------------------------------------------------------------

test(strategy_roundtrip) :-
    strategy_to_json([soft, hard], Json),
    roundtrip(Json, Decoded),
    strategy_from_json(Decoded, Strategy),
    Strategy == [soft, hard].

test(strategy_from_json_accepts_strings) :-
    strategy_from_json(["soft", "hard"], [soft, hard]).

test(strategy_malformed_fails) :-
    \+ strategy_from_json([soft, banana], _),
    \+ strategy_from_json([soft, 42], _),
    \+ strategy_from_json([], _),
    \+ strategy_from_json(not_a_list, _).

%% ---------------------------------------------------------------------
%% Proof trees
%% ---------------------------------------------------------------------

test(proof_tree_fact_roundtrip) :-
    Tree = proof(foo, fact),
    proof_tree_to_json(Tree, Json),
    get_dict(goal, Json, "foo"),
    get_dict(kind, Json, fact),
    get_dict(children, Json, []),
    roundtrip(Json, Decoded),
    proof_tree_from_json(Decoded, DecodedTree),
    DecodedTree == Tree.

test(proof_tree_rule_roundtrip) :-
    Tree = proof(head, rule(proof(body, fact), true)),
    proof_tree_to_json(Tree, Json),
    get_dict(kind, Json, rule),
    get_dict(cutApplied, Json, true),
    get_dict(children, Json, [Child]),
    get_dict(kind, Child, fact),
    roundtrip(Json, Decoded),
    proof_tree_from_json(Decoded, DecodedTree),
    DecodedTree == Tree.

test(proof_tree_rule_without_cut_roundtrip) :-
    Tree = proof(head, rule(proof(body, fact), false)),
    proof_tree_to_json(Tree, Json),
    get_dict(cutApplied, Json, false),
    roundtrip(Json, Decoded),
    proof_tree_from_json(Decoded, DecodedTree),
    DecodedTree == Tree.

test(proof_tree_conjunction_roundtrip) :-
    Tree = proof((left, right),
                 conj(proof(left, fact), proof(right, fact))),
    proof_tree_to_json(Tree, Json),
    get_dict(kind, Json, conjunction),
    get_dict(children, Json, [Left, Right]),
    get_dict(kind, Left, fact),
    get_dict(kind, Right, fact),
    roundtrip(Json, Decoded),
    proof_tree_from_json(Decoded, DecodedTree),
    DecodedTree == Tree.

test(proof_tree_findall_roundtrip) :-
    Tree = proof(findall(leclerc, driver(leclerc, ferrari), [leclerc]),
                 findall_node([leclerc])),
    proof_tree_to_json(Tree, Json),
    get_dict(kind, Json, findall),
    get_dict(count, Json, 1),
    get_dict(list, Json, ["leclerc"]),
    roundtrip(Json, Decoded),
    proof_tree_from_json(Decoded, DecodedTree),
    DecodedTree == Tree.

test(proof_tree_findall_truncates_long_list) :-
    length(List, 30),
    Tree = proof(findall(X, member(X, List), List), findall_node(List)),
    proof_tree_to_json(Tree, Json),
    get_dict(kind, Json, findall),
    get_dict(count, Json, 30),
    get_dict(list, Json, Items),
    length(Items, 10).

test(proof_tree_negation_roundtrip) :-
    Tree = proof(\+ foo, not_provable(foo, all_failed)),
    proof_tree_to_json(Tree, Json),
    get_dict(kind, Json, negation),
    get_dict(children, Json, []),
    get_dict(reason, Json, all_failed),
    roundtrip(Json, Decoded),
    proof_tree_from_json(Decoded, DecodedTree),
    DecodedTree == Tree.

test(proof_tree_negation_reason_roundtrip) :-
    forall(
        member(Reason, [no_clause, all_failed, depth_exceeded]),
        (   Tree = proof(\+ foo, not_provable(foo, Reason)),
            proof_tree_to_json(Tree, Json),
            get_dict(kind, Json, negation),
            get_dict(reason, Json, Reason),
            roundtrip(Json, Decoded),
            proof_tree_from_json(Decoded, DecodedTree),
            DecodedTree == Tree
        )
    ).

test(proof_tree_from_solve_roundtrip) :-
    once(solve(penalty(leclerc, 3, _), Tree)),
    proof_tree_to_json(Tree, Json),
    roundtrip(Json, Decoded),
    proof_tree_from_json(Decoded, DecodedTree),
    DecodedTree == Tree.

test(proof_tree_deep_conjunction_roundtrip) :-
    once(solve(strategy_time([soft, hard], 1, _), Tree)),
    proof_tree_to_json(Tree, Json),
    roundtrip(Json, Decoded),
    proof_tree_from_json(Decoded, DecodedTree),
    DecodedTree == Tree.

test(proof_tree_malformed_fails) :-
    \+ proof_tree_from_json(_{goal: "foo", kind: unknown, children: []}, _),
    \+ proof_tree_from_json(_{goal: "foo", kind: fact}, _),
    \+ proof_tree_from_json(_{goal: "foo(", kind: fact, children: []}, _),
    \+ proof_tree_from_json(_{goal: "foo", kind: rule, children: []}, _),
    \+ proof_tree_from_json(_{goal: "foo", kind: rule,
                              children: [_{goal: "bar", kind: fact,
                                           children: []}]}, _),
    \+ proof_tree_from_json(_{goal: "foo", kind: rule,
                              children: [_{goal: "bar", kind: fact,
                                           children: []}],
                              cutApplied: "yes"}, _),
    \+ proof_tree_from_json(_{goal: "foo", kind: fact,
                              children: not_a_list}, _),
    \+ proof_tree_from_json(_{goal: "\\+foo", kind: negation,
                              children: []}, _),
    \+ proof_tree_from_json(_{goal: "\\+foo", kind: negation,
                              children: [], reason: bogus}, _).

:- end_tests(json_codec).
