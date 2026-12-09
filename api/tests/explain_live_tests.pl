:- module(explain_live_tests, []).

:- use_module(library(plunit)).
:- use_module(library(lists)).
:- use_module(library(http/http_open)).
:- use_module(library(http/json)).
:- use_module(library(socket)).
:- use_module('../server').
:- use_module('../../live/tests/live_fixture').
:- use_module('../../live/live_db').

:- dynamic test_port/1.

:- begin_tests(explain_live,
               [ setup(setup_explain_live),
                 cleanup(cleanup_explain_live)
               ]).

test(live_penalty_explain_success) :-
    post_json('/api/v1/explain/penalty-live',
              _{driver: "leclerc", lap: 10},
              200,
              Dict),
    get_dict(proofTree, Dict, ProofTree),
    ProofTree \== null,
    get_dict(goal, ProofTree, Goal),
    sub_string(Goal, _, _, _, "penalty(leclerc,10,five_second_penalty)"),
    get_dict(cutApplied, ProofTree, true).

test(live_penalty_response_shape_matches_static) :-
    post_json('/api/v1/explain/penalty-live',
              _{driver: "leclerc", lap: 10},
              200,
              LiveDict),
    post_json('/api/v1/explain/penalty',
              _{driver: "hamilton", lap: 7},
              200,
              StaticDict),
    response_keys(LiveDict, LiveKeys),
    response_keys(StaticDict, StaticKeys),
    LiveKeys == StaticKeys.

test(live_penalty_clean_lap_has_no_proof) :-
    post_json('/api/v1/explain/penalty-live',
              _{driver: "leclerc", lap: 11},
              200,
              Dict),
    get_dict(proofTree, Dict, null),
    get_dict(reason, Dict, "no_proof").

test(live_penalty_rejects_future_lap) :-
    post_json('/api/v1/explain/penalty-live',
              _{driver: "leclerc", lap: 50},
              422,
              Dict),
    get_dict(error, Dict, Error),
    get_dict(code, Error, "VALIDATION_ERROR"),
    get_dict(message, Error, Message),
    once(sub_string(Message, _, _, _, "lap")).

test(live_penalty_validates_lap_type) :-
    post_json('/api/v1/explain/penalty-live',
              _{driver: "leclerc", lap: "ten"},
              422,
              Dict),
    get_dict(error, Dict, Error),
    get_dict(code, Error, "VALIDATION_ERROR").

test(live_penalty_rejects_unknown_driver) :-
    post_json('/api/v1/explain/penalty-live',
              _{driver: "unknown", lap: 10},
              404,
              Dict),
    get_dict(error, Dict, Error),
    get_dict(code, Error, "NOT_FOUND").

:- end_tests(explain_live).

setup_explain_live :-
    live_fixture:setup_live_db,
    seed_explain_live_session,
    start_test_server(3).

cleanup_explain_live :-
    (   retract(test_port(_))
    ->  stop_server
    ;   true
    ),
    live_fixture:teardown_live_db.

seed_explain_live_session :-
    live_db:query(
        "INSERT INTO session (session_key, meeting_key, year, session_name, session_type, country_name, location, circuit_short_name, date_start, date_end, is_cancelled, source, updated_at) VALUES (9200, 103, 2024, 'Race', 'Race', 'Testland', 'Test City', 'Test Circuit', '2024-01-04T13:00:00+00:00', '2024-01-04T15:00:00+00:00', 0, 'fixture', '2024-01-04T13:00:00+00:00')",
        _),
    live_db:query(
        "INSERT INTO driver (session_key, driver_number, meeting_key, full_name, name_acronym, team_name, last_name) VALUES (9200, 16, 103, 'Charles Leclerc', 'LEC', 'Ferrari', 'Leclerc')",
        _),
    forall(between(1, 12, Lap),
           insert_lap(Lap)),
    live_db:query(
        "INSERT INTO event (event_key, session_key, driver_number, lap_number, category, scope, sector, message) VALUES ('live-e1', 9200, 16, 10, 'RaceControl', 'Driver', 4, 'TRACK LIMITS AT TURN 4')",
        _).

insert_lap(Lap) :-
    format(atom(Sql),
           "INSERT INTO lap (session_key, driver_number, lap_number, lap_duration) VALUES (9200, 16, ~w, 90.0)",
           [Lap]),
    live_db:query(Sql, _).

response_keys(Dict, Keys) :-
    dict_pairs(Dict, _, Pairs),
    findall(Key, member(Key-_, Pairs), Keys0),
    sort(Keys0, Keys).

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
