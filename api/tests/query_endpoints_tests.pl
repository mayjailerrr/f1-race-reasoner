%% =====================================================================
%% F1 Race Reasoner - Query Endpoint Tests
%% =====================================================================
%% Starts the adapter in-process on a free port and exercises the typed
%% POST query endpoints over real HTTP.
%% =====================================================================

:- module(query_endpoints_tests, []).

:- use_module(library(plunit)).
:- use_module(library(lists)).
:- use_module(library(http/http_open)).
:- use_module(library(http/json)).
:- use_module(library(socket)).
:- use_module('../server').
:- use_module('../errors').

:- dynamic test_port/1.

:- begin_tests(query_endpoints,
               [ setup(setup_test_server),
                 cleanup(cleanup_test_server)
               ]).

%% ---------------------------------------------------------------------
%% Legality
%% ---------------------------------------------------------------------

test(legality_success) :-
    post_json('/api/v1/legality/check',
              _{driver: "leclerc", lap: 3},
              200,
              Dict),
    get_dict(legal, Dict, false),
    get_dict(violations, Dict, Violations),
    memberchk(Violation, Violations),
    get_dict(type, Violation, "track_limits").

test(legality_drs_violation) :-
    post_json('/api/v1/legality/check',
              _{driver: "leclerc", lap: 8},
              200,
              Dict),
    get_dict(legal, Dict, false),
    get_dict(violations, Dict, Violations),
    memberchk(Violation, Violations),
    get_dict(type, Violation, "drs_violation"),
    get_dict(status, Violation, "sc").

test(legality_validation) :-
    post_json('/api/v1/legality/check',
              _{driver: "leclerc", lap: "three"},
              422,
              Dict),
    assert_error(Dict, "VALIDATION_ERROR", "lap").

test(legality_not_found) :-
    post_json('/api/v1/legality/check',
              _{driver: "unknown", lap: 3},
              404,
              Dict),
    assert_error_code(Dict, "NOT_FOUND").

%% ---------------------------------------------------------------------
%% Penalty
%% ---------------------------------------------------------------------

test(penalty_success) :-
    post_json('/api/v1/penalty',
              _{driver: "leclerc", lap: 3},
              200,
              Dict),
    get_dict(penalty, Dict, "five_second_penalty"),
    get_dict(reason, Dict, "track_limits").

test(penalty_vsc_delta_violation) :-
    post_json('/api/v1/penalty',
              _{driver: "verstappen", lap: 10},
              200,
              Dict),
    get_dict(penalty, Dict, "ten_second_penalty"),
    get_dict(reason, Dict, "vsc_delta_violation(0.8)").

test(penalty_blue_flag_violation) :-
    post_json('/api/v1/penalty',
              _{driver: "piastri", lap: 9},
              200,
              Dict),
    get_dict(penalty, Dict, "five_second_penalty"),
    get_dict(reason, Dict, "blue_flag_violation(hamilton)").

test(penalty_none_returns_null) :-
    post_json('/api/v1/penalty',
              _{driver: "verstappen", lap: 1},
              200,
              Dict),
    Dict == null.

test(penalty_validation) :-
    post_json('/api/v1/penalty',
              _{driver: "leclerc", lap: 99},
              422,
              Dict),
    assert_error(Dict, "VALIDATION_ERROR", "lap").

test(penalty_not_found) :-
    post_json('/api/v1/penalty',
              _{driver: "unknown", lap: 3},
              404,
              Dict),
    assert_error_code(Dict, "NOT_FOUND").

%% ---------------------------------------------------------------------
%% Legal strategies
%% ---------------------------------------------------------------------

test(legal_strategies_success) :-
    post_json('/api/v1/strategy/legal',
              _{driver: "leclerc", page: 1, pageSize: 10},
              200,
              Dict),
    get_dict(strategies, Dict, Strategies),
    length(Strategies, 10),
    get_dict(page, Dict, 1),
    get_dict(pageSize, Dict, 10),
    get_dict(total, Dict, 30),
    get_dict(totalPages, Dict, 3).

test(legal_strategies_validation) :-
    post_json('/api/v1/strategy/legal',
              _{driver: "leclerc", page: 0, pageSize: 10},
              422,
              Dict),
    assert_error(Dict, "VALIDATION_ERROR", "page").

test(legal_strategies_not_found) :-
    post_json('/api/v1/strategy/legal',
              _{driver: "unknown", page: 1, pageSize: 10},
              404,
              Dict),
    assert_error_code(Dict, "NOT_FOUND").

%% ---------------------------------------------------------------------
%% Strategy evaluation
%% ---------------------------------------------------------------------

test(strategy_evaluate_success) :-
    post_json('/api/v1/strategy/evaluate',
              _{strategy: ["soft", "hard"]},
              200,
              Dict),
    get_dict(totalTime, Dict, TotalTime),
    TotalTime > 1400.0,
    get_dict(pitStops, Dict, 1).

test(strategy_evaluate_accepts_wet_weather_compounds) :-
    post_json('/api/v1/strategy/evaluate',
              _{strategy: ["intermediate", "wet"]},
              200,
              Dict),
    get_dict(totalTime, Dict, TotalTime),
    TotalTime > 1400.0,
    get_dict(pitStops, Dict, 1).

test(strategy_evaluate_validation) :-
    post_json('/api/v1/strategy/evaluate',
              _{strategy: ["soft", "banana"]},
              422,
              Dict),
    assert_error(Dict, "VALIDATION_ERROR", "strategy").

%% ---------------------------------------------------------------------
%% Best strategy
%% ---------------------------------------------------------------------

test(strategy_best_success) :-
    post_json('/api/v1/strategy/best',
              _{driver: "verstappen"},
              200,
              Dict),
    get_dict(strategy, Dict, ["medium", "soft"]),
    get_dict(time, Dict, Time),
    Time > 0.0.

test(strategy_best_validation) :-
    post_json('/api/v1/strategy/best',
              _{},
              422,
              Dict),
    assert_error(Dict, "VALIDATION_ERROR", "driver").

test(strategy_best_not_found) :-
    post_json('/api/v1/strategy/best',
              _{driver: "unknown"},
              404,
              Dict),
    assert_error_code(Dict, "NOT_FOUND").

%% ---------------------------------------------------------------------
%% CORS preflight
%% ---------------------------------------------------------------------

test(cors_preflight_options) :-
    test_url('/api/v1/strategy/legal', URL),
    http_open(URL, Stream,
              [ method(options),
                request_header('Origin' = 'http://localhost:5173'),
                request_header('Access-Control-Request-Method' = 'POST'),
                request_header('Access-Control-Request-Headers' = 'content-type'),
                status_code(Status),
                header(access_control_allow_origin, Origin),
                header(access_control_allow_methods, Methods),
                header(access_control_allow_headers, AllowHeaders)
              ]),
    close(Stream),
    Status == 200,
    Origin == 'http://localhost:5173',
    sub_atom(Methods, _, _, _, 'POST'),
    sub_atom(AllowHeaders, _, _, _, 'content-type').

%% ---------------------------------------------------------------------
%% Error status mapping
%% ---------------------------------------------------------------------

test(timeout_returns_408) :-
    with_output_to(
        string(Output),
        reply_exception(error(api_error(timeout, "slow"), _))),
    once(sub_string(Output, _, _, _, "Status: 408")),
    once(sub_string(Output, _, _, _, "\"TIMEOUT\"")).

test(rate_limited_returns_503) :-
    with_output_to(
        string(Output),
        reply_exception(error(api_error(rate_limited, "busy"), _))),
    once(sub_string(Output, _, _, _, "Status: 503")),
    once(sub_string(Output, _, _, _, "\"RATE_LIMITED\"")).

:- end_tests(query_endpoints).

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
