%% =====================================================================
%% F1 Race Reasoner - Read Endpoint Tests
%% =====================================================================
%% Starts the adapter in-process on a free port and exercises the v1
%% read-only endpoints over real HTTP.
%% =====================================================================

:- module(read_endpoints_tests, []).

:- use_module(library(plunit)).
:- use_module(library(lists)).
:- use_module(library(http/http_open)).
:- use_module(library(http/json)).
:- use_module(library(socket)).
:- use_module('../server').

:- dynamic test_port/1.

:- begin_tests(read_endpoints,
               [ setup(setup_test_server),
                 cleanup(cleanup_test_server)
               ]).

test(teams_ok) :-
    get_json_path('/api/v1/teams', 200, Dict),
    get_dict(teams, Dict, Teams),
    msort(Teams, Sorted),
    Sorted == ["ferrari", "mclaren", "mercedes", "red_bull"].

test(drivers_ok) :-
    get_json_path('/api/v1/drivers', 200, Dict),
    get_dict(drivers, Dict, Drivers),
    length(Drivers, 5),
    memberchk(DriverJson, Drivers),
    get_dict(driver, DriverJson, "leclerc"),
    get_dict(team, DriverJson, "ferrari").

test(driver_detail_ok) :-
    get_json_path('/api/v1/drivers/leclerc', 200, Dict),
    get_dict(driver, Dict, "leclerc"),
    get_dict(team, Dict, "ferrari"),
    get_dict(laps, Dict, Laps),
    length(Laps, 15),
    Laps = [FirstLap|_],
    get_dict(lap, FirstLap, 1),
    get_dict(time, FirstLap, 90.5),
    get_dict(stints, Dict, Stints),
    length(Stints, 2).

test(driver_laps_ok) :-
    get_json_path('/api/v1/drivers/leclerc/laps', 200, Dict),
    get_dict(driver, Dict, "leclerc"),
    get_dict(laps, Dict, Laps),
    length(Laps, 15),
    Laps = [FirstLap|_],
    get_dict(lap, FirstLap, 1),
    get_dict(time, FirstLap, 90.5),
    last(Laps, LastLap),
    get_dict(lap, LastLap, 15),
    get_dict(time, LastLap, 93.5).

test(events_ok) :-
    get_json_path('/api/v1/events', 200, Dict),
    get_dict(events, Dict, Events),
    length(Events, 8),
    memberchk(Event, Events),
    get_dict(lap, Event, 3),
    get_dict(type, Event, "track_limits"),
    get_dict(driver, Event, "leclerc"),
    get_dict(details, Event, "turn_4").

test(extended_events_ok) :-
    get_json_path('/api/v1/events', 200, Dict),
    get_dict(events, Dict, Events),
    once(( member(DrsEvent, Events),
           get_dict(type, DrsEvent, "drs_use"),
           get_dict(lap, DrsEvent, 8),
           get_dict(driver, DrsEvent, "leclerc") )),
    once(( member(VscEvent, Events),
           get_dict(type, VscEvent, "vsc_delta"),
           get_dict(lap, VscEvent, 10),
           get_dict(driver, VscEvent, "verstappen") )),
    once(( member(BlueFlagEvent, Events),
           get_dict(type, BlueFlagEvent, "blue_flag"),
           get_dict(lap, BlueFlagEvent, 9),
           get_dict(driver, BlueFlagEvent, "piastri") )).

test(track_status_ok) :-
    get_json_path('/api/v1/track-status', 200, Dict),
    get_dict(trackStatus, Dict, Statuses),
    length(Statuses, 4),
    Statuses = [Lap6, Lap7, Lap8, Lap10],
    get_dict(lap, Lap6, 6),
    get_dict(status, Lap6, "sc"),
    get_dict(lap, Lap7, 7),
    get_dict(status, Lap7, "sc"),
    get_dict(lap, Lap8, 8),
    get_dict(status, Lap8, "sc"),
    get_dict(lap, Lap10, 10),
    get_dict(status, Lap10, "vsc").

test(compounds_ok) :-
    get_json_path('/api/v1/compounds', 200, Dict),
    get_dict(compounds, Dict, Compounds),
    length(Compounds, 3),
    memberchk(Compound, Compounds),
    get_dict(compound, Compound, "soft"),
    get_dict(baseTime, Compound, 90.0),
    get_dict(degradationPerLap, Compound, 0.8).

test(unknown_driver_404) :-
    get_json_path('/api/v1/drivers/unknown', 404, Dict),
    Dict = _{error: Error},
    get_dict(code, Error, "NOT_FOUND"),
    get_dict(message, Error, Message),
    string(Message),
    Message \== "".

:- end_tests(read_endpoints).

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

get_json_path(Path, ExpectedStatus, Dict) :-
    test_url(Path, URL),
    http_open(URL, Stream, [status_code(Status)]),
    call_cleanup(once(json_read_dict(Stream, Dict)),
                 close(Stream)),
    Status == ExpectedStatus.
