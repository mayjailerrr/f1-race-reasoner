%% =====================================================================
%% F1 Race Reasoner - Season Catalogue Endpoint Tests
%% =====================================================================
%% Exercises the Jolpica-backed catalogue through the real HTTP adapter
%% while reading local fixtures. No request leaves the process.
%% =====================================================================

:- module(season_endpoints_tests, []).

:- use_module(library(plunit)).
:- use_module(library(lists), [member/2, memberchk/2]).
:- use_module(library(http/http_open)).
:- use_module(library(http/json)).
:- use_module(library(socket)).
:- use_module('../server').
:- use_module('../jolpica_client').
:- use_module('../season_catalogue').

:- dynamic test_port/1.

:- begin_tests(season_endpoints,
               [ setup(setup_catalogue),
                 cleanup(cleanup_catalogue)
               ]).

test(seasons_include_the_modern_era) :-
    get_json('/api/v1/seasons', 200, Dict),
    get_dict(seasons, Dict, Seasons),
    memberchk(2020, Seasons),
    memberchk(2024, Seasons),
    memberchk(2026, Seasons).

test(calendar_2024_has_24_races) :-
    get_json('/api/v1/calendar/2024', 200, Dict),
    get_dict(season, Dict, 2024),
    get_dict(races, Dict, Races),
    length(Races, 24),
    Races = [First|_],
    get_dict(round, First, 1),
    get_dict(raceName, First, "Bahrain Grand Prix"),
    get_dict(circuit, First, "Bahrain International Circuit"),
    get_dict(country, First, "Bahrain"),
    get_dict(date, First, "2024-03-02"),
    get_dict(isSprint, First, false).

test(calendar_is_cached_between_requests) :-
    get_json('/api/v1/calendar/2024', 200, _),
    jolpica_client:set_fixture_dir('api/tests/fixtures/does-not-exist'),
    get_json('/api/v1/calendar/2024', 200, Dict),
    get_dict(races, Dict, Races),
    length(Races, 24).

test(calendar_marks_sprint_rounds) :-
    get_json('/api/v1/calendar/2024', 200, Dict),
    get_dict(races, Dict, Races),
    race_by_round(Races, 5, China),
    get_dict(raceName, China, "Chinese Grand Prix"),
    get_dict(isSprint, China, true),
    race_by_round(Races, 16, Monza),
    get_dict(isSprint, Monza, false).

test(race_detail_returns_the_italian_grand_prix) :-
    get_json('/api/v1/races/2024/16', 200, Race),
    get_dict(round, Race, 16),
    get_dict(raceName, Race, "Italian Grand Prix"),
    get_dict(circuit, Race, "Autodromo Nazionale di Monza"),
    get_dict(country, Race, "Italy"),
    get_dict(date, Race, "2024-09-01"),
    get_dict(isSprint, Race, false),
    get_dict(sessions, Race, Sessions),
    length(Sessions, 5),
    Sessions = [Practice1, Practice2, Practice3, Qualifying, RaceSession],
    get_dict(name, Practice1, "Practice 1"),
    get_dict(name, Practice2, "Practice 2"),
    get_dict(name, Practice3, "Practice 3"),
    get_dict(name, Qualifying, "Qualifying"),
    get_dict(name, RaceSession, "Race"),
    get_dict(date, RaceSession, "2024-09-01"),
    get_dict(time, RaceSession, "13:00:00Z").

test(invalid_year_is_validation_error) :-
    assert_error('/api/v1/calendar/not-a-year', 422, "VALIDATION_ERROR"),
    assert_error('/api/v1/calendar/1949', 422, "VALIDATION_ERROR"),
    assert_error('/api/v1/calendar/2099', 422, "VALIDATION_ERROR").

test(invalid_round_is_validation_error) :-
    assert_error('/api/v1/races/2024/not-a-round', 422, "VALIDATION_ERROR"),
    assert_error('/api/v1/races/2024/0', 422, "VALIDATION_ERROR").

test(missing_season_is_not_found) :-
    assert_error('/api/v1/calendar/2025', 404, "NOT_FOUND").

test(missing_round_is_not_found) :-
    assert_error('/api/v1/races/2024/99', 404, "NOT_FOUND").

:- end_tests(season_endpoints).

setup_catalogue :-
    season_catalogue:reset_cache,
    jolpica_client:set_fixture_dir('api/tests/fixtures/jolpica'),
    start_test_server(3).

cleanup_catalogue :-
    stop_test_server,
    jolpica_client:clear_fixture_dir,
    season_catalogue:reset_cache.

race_by_round(Races, Round, Race) :-
    member(Race, Races),
    get_dict(round, Race, Round),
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
