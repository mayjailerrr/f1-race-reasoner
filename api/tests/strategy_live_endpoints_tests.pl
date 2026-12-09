:- module(strategy_live_endpoints_tests, []).

:- use_module(library(plunit)).
:- use_module(library(http/http_open)).
:- use_module(library(http/json)).
:- use_module(library(socket)).
:- use_module('../server').
:- use_module('../../live/tests/live_fixture').
:- use_module('../../live/live_db').

:- dynamic test_port/1.

:- begin_tests(strategy_live_endpoints,
               [ setup(setup_strategy_live),
                 cleanup(cleanup_strategy_live)
               ]).

test(legal_live_lap_one_returns_all_strategies) :-
    post_json('/api/v1/strategy/legal-live?scenario=live',
              _{driver: "verstappen", lap: 1, page: 1, pageSize: 100},
              200,
              Dict),
    get_dict(driver, Dict, "verstappen"),
    get_dict(lap, Dict, 1),
    get_dict(total, Dict, 30),
    get_dict(strategies, Dict, Strategies),
    length(Strategies, 30).

test(legal_live_lap_twenty_uses_completed_stint_prefix) :-
    post_json('/api/v1/strategy/legal-live?scenario=live',
              _{driver: "verstappen", lap: 20, page: 1, pageSize: 100},
              200,
              Dict),
    get_dict(total, Dict, 10),
    get_dict(strategies, Dict, Strategies),
    forall(member(Strategy, Strategies),
           get_dict(strategy, Strategy, ["medium"|_])).

test(legal_live_lap_thirty_uses_all_completed_stints) :-
    post_json('/api/v1/strategy/legal-live?scenario=live',
              _{driver: "verstappen", lap: 30, page: 1, pageSize: 100},
              200,
              Dict),
    get_dict(total, Dict, 4),
    get_dict(strategies, Dict, Strategies),
    forall(member(Strategy, Strategies),
           get_dict(strategy, Strategy, ["medium", "hard"|_])).

test(legal_live_paginates_filtered_strategies) :-
    post_json('/api/v1/strategy/legal-live?scenario=live',
              _{driver: "verstappen", lap: 20, page: 2, pageSize: 4},
              200,
              Dict),
    get_dict(page, Dict, 2),
    get_dict(pageSize, Dict, 4),
    get_dict(total, Dict, 10),
    get_dict(totalPages, Dict, 3),
    get_dict(strategies, Dict, Strategies),
    length(Strategies, 4).

test(best_live_uses_completed_stint_prefix) :-
    post_json('/api/v1/strategy/best-live?scenario=live',
              _{driver: "verstappen", lap: 30},
              200,
              Dict),
    get_dict(strategy, Dict, ["medium", "hard"]),
    get_dict(pitStops, Dict, 1),
    get_dict(time, Dict, Time),
    get_dict(totalTime, Dict, Time),
    Time > 0.0.

test(legal_live_validates_lap) :-
    post_json('/api/v1/strategy/legal-live?scenario=live',
              _{driver: "verstappen", lap: 31, page: 1, pageSize: 10},
              422,
              Dict),
    get_dict(error, Dict, Error),
    get_dict(code, Error, "VALIDATION_ERROR").

test(legal_live_validates_driver) :-
    post_json('/api/v1/strategy/legal-live?scenario=live',
              _{driver: "unknown", lap: 1, page: 1, pageSize: 10},
              404,
              Dict),
    get_dict(error, Dict, Error),
    get_dict(code, Error, "NOT_FOUND").

:- end_tests(strategy_live_endpoints).

setup_strategy_live :-
    live_fixture:setup_live_db,
    seed_strategy_session,
    start_test_server(3).

cleanup_strategy_live :-
    (   retract(test_port(_))
    ->  stop_server
    ;   true
    ),
    live_fixture:teardown_live_db.

seed_strategy_session :-
    live_db:query(
        "INSERT INTO session (session_key, meeting_key, year, session_name, session_type, country_name, location, circuit_short_name, date_start, date_end, is_cancelled, source, updated_at) VALUES (9100, 102, 2024, 'Race', 'Race', 'Testland', 'Test City', 'Test Circuit', '2024-01-03T13:00:00+00:00', '2024-01-03T15:00:00+00:00', 0, 'fixture', '2024-01-03T13:00:00+00:00')",
        _),
    live_db:query(
        "INSERT INTO driver (session_key, driver_number, meeting_key, full_name, name_acronym, team_name, last_name) VALUES (9100, 1, 102, 'Max Verstappen', 'VER', 'Red Bull Racing', 'Verstappen')",
        _),
    forall(between(1, 30, Lap),
           insert_lap(Lap)),
    live_db:query(
        "INSERT INTO stint (session_key, driver_number, stint_number, lap_start, lap_end, compound) VALUES (9100, 1, 1, 1, 12, 'medium')",
        _),
    live_db:query(
        "INSERT INTO stint (session_key, driver_number, stint_number, lap_start, lap_end, compound) VALUES (9100, 1, 2, 13, 30, 'hard')",
        _).

insert_lap(Lap) :-
    format(atom(Sql),
           "INSERT INTO lap (session_key, driver_number, lap_number, lap_duration) VALUES (9100, 1, ~w, 90.0)",
           [Lap]),
    live_db:query(Sql, _).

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
