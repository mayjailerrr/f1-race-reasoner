%% =====================================================================
%% F1 Race Reasoner - API Health Tests
%% =====================================================================
%% Starts the adapter in-process on a free port and talks to it over
%% real HTTP with http_open/3.
%% =====================================================================

:- module(health_tests, []).

:- use_module(library(plunit)).
:- use_module(library(http/http_open)).
:- use_module(library(http/json)).
:- use_module(library(socket)).
:- use_module('../server').

:- dynamic test_port/1.

:- begin_tests(api_health,
               [ setup(setup_test_server),
                 cleanup(cleanup_test_server)
               ]).

test(health_ok) :-
    test_url('/api/v1/health', URL),
    get_json(URL, Status, Dict),
    Status == 200,
    dict_pairs(Dict, _, [status-"ok"]).

test(unknown_route_404) :-
    test_url('/definitely-not-a-route', URL),
    get_json(URL, Status, Dict),
    Status == 404,
    Dict = _{error: Error},
    get_dict(code, Error, "NOT_FOUND"),
    get_dict(message, Error, Message),
    string(Message),
    Message \== "".

:- end_tests(api_health).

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

get_json(URL, Status, Dict) :-
    http_open(URL, Stream, [status_code(Status)]),
    call_cleanup(once(json_read_dict(Stream, Dict)),
                 close(Stream)).
