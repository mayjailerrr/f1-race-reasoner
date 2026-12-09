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
    setup_call_cleanup(
        jolpica_client:set_fixture_dir('api/tests/fixtures/does-not-exist'),
        ( get_json('/api/v1/calendar/2024', 200, Dict),
          get_dict(races, Dict, Races),
          length(Races, 24)
        ),
        jolpica_client:set_fixture_dir('api/tests/fixtures/jolpica')).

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

test(season_teams_2024_has_ten_teams_with_colors) :-
    get_json('/api/v1/seasons/2024/teams', 200, Dict),
    get_dict(season, Dict, 2024),
    get_dict(teams, Dict, Teams),
    length(Teams, 10),
    team_by_id(Teams, "ferrari", Ferrari),
    get_dict(name, Ferrari, "Ferrari"),
    get_dict(nationality, Ferrari, "Italian"),
    get_dict(colors, Ferrari, FerrariColors),
    get_dict(primary, FerrariColors, "#E8002D"),
    get_dict(secondary, FerrariColors, "#FFEB00"),
    team_by_id(Teams, "red_bull", RedBull),
    get_dict(colors, RedBull, RedBullColors),
    get_dict(primary, RedBullColors, "#3671C6").

test(season_drivers_2024_has_twenty_drivers_with_teams) :-
    get_json('/api/v1/seasons/2024/drivers', 200, Dict),
    get_dict(season, Dict, 2024),
    get_dict(drivers, Dict, Drivers),
    length(Drivers, 20),
    driver_by_id(Drivers, "leclerc", Leclerc),
    get_dict(name, Leclerc, "Charles Leclerc"),
    get_dict(number, Leclerc, 16),
    get_dict(code, Leclerc, "LEC"),
    get_dict(nationality, Leclerc, "Monegasque"),
    get_dict(team, Leclerc, "ferrari"),
    driver_by_id(Drivers, "verstappen", Verstappen),
    get_dict(number, Verstappen, 3),
    get_dict(team, Verstappen, "red_bull"),
    findall(Team,
            ( member(Driver, Drivers),
              get_dict(team, Driver, Team)
            ),
            Teams0),
    sort(Teams0, Teams),
    length(Teams, 10).

test(season_drivers_use_the_opening_round_entry_list) :-
    get_json('/api/v1/seasons/2024/drivers', 200, Dict),
    get_dict(drivers, Dict, Drivers),
    length(Drivers, 20),
    \+ driver_by_id(Drivers, "bearman", _),
    \+ driver_by_id(Drivers, "colapinto", _),
    \+ driver_by_id(Drivers, "lawson", _),
    \+ driver_by_id(Drivers, "doohan", _).

test(missing_season_teams_is_not_found) :-
    assert_error('/api/v1/seasons/2025/teams', 404, "NOT_FOUND").

test(missing_season_drivers_is_not_found) :-
    assert_error('/api/v1/seasons/2025/drivers', 404, "NOT_FOUND").

test(invalid_season_roster_year_is_validation_error) :-
    assert_error('/api/v1/seasons/not-a-year/teams', 422, "VALIDATION_ERROR"),
    assert_error('/api/v1/seasons/1949/drivers', 422, "VALIDATION_ERROR").

test(season_roster_is_cached_between_requests) :-
    get_json('/api/v1/seasons/2024/teams', 200, _),
    get_json('/api/v1/seasons/2024/drivers', 200, _),
    setup_call_cleanup(
        jolpica_client:set_fixture_dir('api/tests/fixtures/does-not-exist'),
        ( get_json('/api/v1/seasons/2024/teams', 200, TeamsDict),
          get_dict(teams, TeamsDict, Teams),
          length(Teams, 10),
          get_json('/api/v1/seasons/2024/drivers', 200, DriversDict),
          get_dict(drivers, DriversDict, Drivers),
          length(Drivers, 20)
        ),
        jolpica_client:set_fixture_dir('api/tests/fixtures/jolpica')).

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

team_by_id(Teams, Team, Row) :-
    member(Row, Teams),
    get_dict(team, Row, Team),
    !.

driver_by_id(Drivers, Driver, Row) :-
    member(Row, Drivers),
    get_dict(driver, Row, Driver),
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
