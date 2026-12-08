%% =====================================================================
%% F1 Race Reasoner - Standings Endpoint Tests
%% =====================================================================
%% Exercises the Jolpica-backed standings endpoints through the real
%% HTTP adapter while reading local fixtures. No request leaves the
%% process.
%% =====================================================================

:- module(standings_endpoints_tests, []).

:- use_module(library(plunit)).
:- use_module(library(lists), [member/2]).
:- use_module(library(http/http_open)).
:- use_module(library(http/json)).
:- use_module(library(socket)).
:- use_module('../server').
:- use_module('../jolpica_client').
:- use_module('../api_cache').

:- dynamic test_port/1.

:- begin_tests(standings_endpoints,
               [ setup(setup_standings),
                 cleanup(cleanup_standings)
               ]).

test(driver_standings_after_monza) :-
    get_json('/api/v1/standings/drivers?year=2024&round=16', 200, Dict),
    get_dict(season, Dict, 2024),
    get_dict(round, Dict, 16),
    get_dict(type, Dict, "driver"),
    get_dict(standings, Dict, [Leader|_]),
    get_dict(position, Leader, 1),
    get_dict(driver, Leader, "verstappen"),
    get_dict(team, Leader, "red_bull"),
    get_dict(points, Leader, 303),
    get_dict(wins, Leader, 7),
    get_dict(podiums, Leader, 10).

test(driver_standings_include_the_full_field) :-
    get_json('/api/v1/standings/drivers?year=2024&round=16', 200, Dict),
    get_dict(standings, Dict, Standings),
    length(Standings, 22),
    standing_by_position(Standings, 2, Second),
    get_dict(driver, Second, "norris"),
    get_dict(points, Second, 241).

test(constructor_standings_after_bahrain) :-
    get_json('/api/v1/standings/constructors?year=2024&round=1', 200, Dict),
    get_dict(season, Dict, 2024),
    get_dict(round, Dict, 1),
    get_dict(type, Dict, "constructor"),
    get_dict(standings, Dict, Standings),
    length(Standings, 10),
    Standings = [Leader|_],
    get_dict(position, Leader, 1),
    get_dict(team, Leader, "red_bull"),
    get_dict(points, Leader, 44),
    get_dict(wins, Leader, 1),
    get_dict(podiums, Leader, 2),
    standing_by_position(Standings, 2, Second),
    get_dict(team, Second, "ferrari"),
    get_dict(points, Second, 27),
    get_dict(podiums, Second, 1).

test(standings_are_cached) :-
    get_json('/api/v1/standings/drivers?year=2024&round=16', 200, _),
    get_json('/api/v1/standings/constructors?year=2024&round=1', 200, _),
    setup_call_cleanup(
        jolpica_client:set_fixture_dir('api/tests/fixtures/does-not-exist'),
        (   get_json('/api/v1/standings/drivers?year=2024&round=16', 200, Drivers),
            get_json('/api/v1/standings/constructors?year=2024&round=1', 200, Constructors)
        ),
        jolpica_client:set_fixture_dir('api/tests/fixtures/jolpica')
    ),
    get_dict(standings, Drivers, [DriverLeader|_]),
    get_dict(driver, DriverLeader, "verstappen"),
    get_dict(standings, Constructors, [ConstructorLeader|_]),
    get_dict(team, ConstructorLeader, "red_bull").

test(missing_year_is_validation_error) :-
    assert_error('/api/v1/standings/drivers?round=16',
                 422, "VALIDATION_ERROR").

test(invalid_year_is_validation_error) :-
    assert_error('/api/v1/standings/drivers?year=not-a-year&round=16',
                 422, "VALIDATION_ERROR"),
    assert_error('/api/v1/standings/drivers?year=1949&round=16',
                 422, "VALIDATION_ERROR"),
    assert_error('/api/v1/standings/constructors?year=2099&round=1',
                 422, "VALIDATION_ERROR").

test(missing_round_is_validation_error) :-
    assert_error('/api/v1/standings/constructors?year=2024',
                 422, "VALIDATION_ERROR").

test(invalid_round_is_validation_error) :-
    assert_error('/api/v1/standings/drivers?year=2024&round=not-a-round',
                 422, "VALIDATION_ERROR"),
    assert_error('/api/v1/standings/constructors?year=2024&round=0',
                 422, "VALIDATION_ERROR").

test(missing_season_is_not_found) :-
    assert_error('/api/v1/standings/drivers?year=2025&round=1',
                 404, "NOT_FOUND").

test(missing_round_is_not_found) :-
    assert_error('/api/v1/standings/drivers?year=2024&round=99',
                 404, "NOT_FOUND"),
    assert_error('/api/v1/standings/constructors?year=2024&round=99',
                 404, "NOT_FOUND").

:- end_tests(standings_endpoints).

setup_standings :-
    api_cache:reset,
    jolpica_client:set_fixture_dir('api/tests/fixtures/jolpica'),
    start_test_server(3).

cleanup_standings :-
    stop_test_server,
    jolpica_client:clear_fixture_dir,
    api_cache:reset.

standing_by_position(Standings, Position, Standing) :-
    member(Standing, Standings),
    get_dict(position, Standing, Position),
    !.

assert_error(Path, Status, Code) :-
    get_json(Path, Status, Dict),
    get_dict(error, Dict, Error),
    get_dict(code, Error, Code),
    get_dict(message, Error, Message),
    string(Message),
    Message \== "".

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

stop_test_server :-
    (   retract(test_port(_))
    ->  stop_server
    ;   true
    ).

free_port(Port) :-
    tcp_socket(Socket),
    setup_call_cleanup(true,
                       tcp_bind(Socket, Port),
                       tcp_close_socket(Socket)).

get_json(Path, Status, Dict) :-
    test_url(Path, URL),
    http_open(URL, Stream, [status_code(Status)]),
    call_cleanup(once(json_read_dict(Stream, Dict)),
                 close(Stream)).

test_url(Path, URL) :-
    test_port(Port),
    format(atom(URL), 'http://127.0.0.1:~w~w', [Port, Path]).
