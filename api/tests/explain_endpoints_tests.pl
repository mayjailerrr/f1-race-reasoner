%% =====================================================================
%% F1 Race Reasoner - Explain Endpoint Tests
%% =====================================================================
%% Starts the adapter in-process on a free port and exercises the typed
%% proof-tree explanation endpoints over real HTTP.
%% =====================================================================

:- module(explain_endpoints_tests, []).

:- use_module(library(plunit)).
:- use_module(library(lists)).
:- use_module(library(http/http_open)).
:- use_module(library(http/json)).
:- use_module(library(socket)).
:- use_module('../server').
:- use_module('../views').

:- dynamic test_port/1.

:- begin_tests(explain_endpoints,
               [ setup(setup_test_server),
                 cleanup(cleanup_test_server)
               ]).

%% ---------------------------------------------------------------------
%% Penalty explanations
%% ---------------------------------------------------------------------

test(penalty_explain_success) :-
    post_json('/api/v1/explain/penalty',
              _{driver: "hamilton", lap: 7},
              200,
              Dict),
    get_dict(proofTree, Dict, ProofTree),
    ProofTree \== null,
    get_dict(goal, ProofTree, Goal),
    sub_string(Goal, _, _, _, "penalty(hamilton,7,drive_through)"),
    get_dict(cutApplied, ProofTree, true),
    proof_tree_kinds(ProofTree, Kinds),
    forall(member(Kind, Kinds), documented_kind(Kind)).

test(penalty_explain_no_proof) :-
    post_json('/api/v1/explain/penalty',
              _{driver: "leclerc", lap: 32},
              200,
              Dict),
    get_dict(proofTree, Dict, null),
    get_dict(reason, Dict, "no_proof").

test(penalty_explain_validation) :-
    post_json('/api/v1/explain/penalty',
              _{driver: "leclerc", lap: "thirty-two"},
              422,
              Dict),
    assert_error(Dict, "VALIDATION_ERROR", "lap").

test(penalty_explain_not_found) :-
    post_json('/api/v1/explain/penalty',
              _{driver: "unknown", lap: 3},
              404,
              Dict),
    assert_error_code(Dict, "NOT_FOUND").

%% ---------------------------------------------------------------------
%% Legality explanations
%% ---------------------------------------------------------------------

test(legality_explain_success) :-
    post_json('/api/v1/explain/legality',
              _{driver: "verstappen", lap: 1},
              200,
              Dict),
    get_dict(proofTree, Dict, ProofTree),
    ProofTree \== null,
    get_dict(goal, ProofTree, Goal),
    sub_string(Goal, _, _, _, "fully_legal_lap(verstappen,1)"),
    get_dict(children, ProofTree, [Child]),
    get_dict(kind, Child, "negation"),
    get_dict(reason, Child, "all_failed").

%% ---------------------------------------------------------------------
%% Strategy explanations
%% ---------------------------------------------------------------------

test(strategy_explain_success) :-
    post_json('/api/v1/explain/strategy',
              _{driver: "leclerc", strategy: ["soft", "hard"]},
              200,
              Dict),
    get_dict(proofTree, Dict, ProofTree),
    ProofTree \== null,
    get_dict(goal, ProofTree, Goal),
    sub_string(Goal, _, _, _, "legal_strategy(leclerc,[soft,hard])").

test(best_strategy_explain_success) :-
    post_json('/api/v1/explain/best-strategy',
              _{driver: "verstappen"},
              200,
              Dict),
    get_dict(proofTree, Dict, ProofTree),
    ProofTree \== null,
    once(proof_tree_findall_payload(ProofTree, Count, Items)),
    Count == 30,
    length(Items, 10),
    proof_tree_kinds(ProofTree, Kinds),
    forall(member(Kind, Kinds), documented_kind(Kind)).

test(best_strategy_explain_validation) :-
    post_json('/api/v1/explain/best-strategy',
              _{driver: 42},
              422,
              Dict),
    assert_error(Dict, "VALIDATION_ERROR", "driver").

test(strategy_explain_no_proof) :-
    post_json('/api/v1/explain/strategy',
              _{driver: "leclerc", strategy: ["soft", "soft"]},
              200,
              Dict),
    get_dict(proofTree, Dict, null),
    get_dict(reason, Dict, "no_proof").

test(strategy_explain_not_explainable) :-
    explain_proof_json(nonexistent_goal, Json),
    get_dict(proofTree, Json, null),
    get_dict(reason, Json, not_explainable).

%% ---------------------------------------------------------------------
%% Enriched (v2) explanations
%% ---------------------------------------------------------------------

test(penalty_explain_v2_success) :-
    post_json('/api/v1/explain/v2/penalty',
              _{driver: "hamilton", lap: 7},
              200,
              Dict),
    get_dict(originalGoal, Dict, "penalty(hamilton,7,A)"),
    get_dict(boundGoal, Dict, "penalty(hamilton,7,drive_through)"),
    get_dict(kind, Dict, "rule"),
    get_dict(bindings, Dict, Bindings),
    get_dict('A', Bindings, "drive_through").

test(legality_explain_v2_negation_reason) :-
    post_json('/api/v1/explain/v2/legality',
              _{driver: "verstappen", lap: 1},
              200,
              Dict),
    get_dict(originalGoal, Dict, "fully_legal_lap(verstappen,1)"),
    get_dict(kind, Dict, "rule"),
    get_dict(children, Dict, [Child]),
    get_dict(kind, Child, "neg"),
    get_dict(reason, Child, "all_failed").

test(strategy_explain_v2_success) :-
    post_json('/api/v1/explain/v2/strategy',
              _{driver: "leclerc", strategy: ["soft", "hard"]},
              200,
              Dict),
    get_dict(originalGoal, Dict, "legal_strategy(leclerc,[soft,hard])"),
    get_dict(boundGoal, Dict, "legal_strategy(leclerc,[soft,hard])"),
    get_dict(kind, Dict, "rule"),
    get_dict(children, Dict, [_|_]).

test(penalty_explain_v2_no_proof) :-
    post_json('/api/v1/explain/v2/penalty',
              _{driver: "leclerc", lap: 32},
              200,
              Dict),
    get_dict(proofTree, Dict, null),
    get_dict(reason, Dict, "no_proof").

:- end_tests(explain_endpoints).

proof_tree_kinds(ProofTree, [Kind|Rest]) :-
    get_dict(kind, ProofTree, Kind),
    get_dict(children, ProofTree, Children),
    proof_tree_children_kinds(Children, Rest).

proof_tree_children_kinds([], []).
proof_tree_children_kinds([Child|Children], Kinds) :-
    proof_tree_kinds(Child, ChildKinds),
    proof_tree_children_kinds(Children, Rest),
    append(ChildKinds, Rest, Kinds).

proof_tree_findall_payload(ProofTree, Count, Items) :-
    (   get_dict(kind, ProofTree, "findall")
    ->  get_dict(count, ProofTree, Count),
        get_dict(list, ProofTree, Items)
    ;   get_dict(children, ProofTree, Children),
        member(Child, Children),
        proof_tree_findall_payload(Child, Count, Items)
    ).

documented_kind(Kind) :-
    memberchk(Kind, ["fact", "builtin", "rule", "conjunction", "negation",
                     "findall"]).

assert_error(Dict, Code, Field) :-
    assert_error_code(Dict, Code),
    get_dict(error, Dict, Error),
    get_dict(message, Error, Message),
    once(sub_string(Message, _, _, _, Field)).

assert_error_code(Dict, Code) :-
    get_dict(error, Dict, Error),
    get_dict(code, Error, Code).

setup_test_server :-
    start_test_server(3).

start_test_server(0) :-
    !,
    fail.
start_test_server(Attempts) :-
    free_port(Port),
    (   catch(start_server(Port), _, fail)
    ->  assertz(test_port(Port))
    ;   stop_server,
        Next is Attempts - 1,
        start_test_server(Next)
    ).

cleanup_test_server :-
    (   retract(test_port(_))
    ->  stop_server
    ;   true
    ).

free_port(Port) :-
    tcp_socket(Socket),
    setup_call_cleanup(true,
                       tcp_bind(Socket, Port),
                       tcp_close_socket(Socket)).

test_url(Path, URL) :-
    test_port(Port),
    format(atom(URL), 'http://127.0.0.1:~w~w', [Port, Path]).

post_json(Path, Body, ExpectedStatus, Dict) :-
    test_url(Path, URL),
    with_output_to(atom(JSON), json_write_dict(current_output, Body)),
    http_open(URL, Stream,
              [ method(post),
                post(atom(application/json, JSON)),
                status_code(Status)
              ]),
    call_cleanup(once(json_read_dict(Stream, Dict)),
                 close(Stream)),
    Status == ExpectedStatus.
