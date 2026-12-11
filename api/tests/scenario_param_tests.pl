%% =====================================================================
%% F1 Race Reasoner - Scenario Parameter Tests
%% =====================================================================
%% Exercises the optional per-request scenario selector over real HTTP.
%% =====================================================================

:- module(scenario_param_tests, []).

:- use_module(library(plunit)).
:- use_module(library(lists)).
:- use_module(library(http/http_open)).
:- use_module(library(http/json)).
:- use_module(library(socket)).
:- use_module('../server').

:- dynamic test_port/1.

:- begin_tests(scenario_param,
               [ setup(setup_test_server),
                 cleanup(cleanup_test_server)
               ]).

test(default_matches_explicit_dry) :-
    get_json_path('/api/v1/track-status', 200, Default),
    get_json_path('/api/v1/track-status?scenario=dry', 200, Explicit),
    Default = Explicit.

test(wet_track_status_has_more_restrictions) :-
    get_json_path('/api/v1/track-status', 200, Dry),
    get_json_path('/api/v1/track-status?scenario=wet', 200, Wet),
    get_dict(trackStatus, Dry, DryStatuses),
    get_dict(trackStatus, Wet, WetStatuses),
    length(DryStatuses, DryCount),
    length(WetStatuses, WetCount),
    WetCount > DryCount,
    count_status(WetStatuses, "sc", WetSc),
    count_status(DryStatuses, "sc", DrySc),
    WetSc > DrySc,
    count_status(WetStatuses, "vsc", WetVsc),
    count_status(DryStatuses, "vsc", DryVsc),
    WetVsc > DryVsc.

test(wet_compounds_reflect_degradation) :-
    get_json_path('/api/v1/compounds?scenario=wet', 200, Dict),
    get_dict(compounds, Dict, Compounds),
    memberchk(Soft, Compounds),
    get_dict(compound, Soft, "soft"),
    get_dict(degradationPerLap, Soft, 1.2).

test(wet_events_more_than_sprint) :-
    get_json_path('/api/v1/events?scenario=wet', 200, Wet),
    get_json_path('/api/v1/events?scenario=sprint', 200, Sprint),
    get_dict(events, Wet, WetEvents),
    get_dict(events, Sprint, SprintEvents),
    length(WetEvents, WetCount),
    length(SprintEvents, SprintCount),
    WetCount > SprintCount.

test(sprint_drivers_same_as_dry) :-
    get_json_path('/api/v1/drivers', 200, Dry),
    get_json_path('/api/v1/drivers?scenario=sprint', 200, Sprint),
    get_dict(drivers, Dry, DryDrivers),
    get_dict(drivers, Sprint, SprintDrivers),
    findall(Driver,
            ( member(D, DryDrivers), get_dict(driver, D, Driver) ),
            DryNames),
    findall(Driver,
            ( member(D, SprintDrivers), get_dict(driver, D, Driver) ),
            SprintNames),
    msort(DryNames, SortedDry),
    msort(SprintNames, SortedSprint),
    SortedDry == SortedSprint.

test(penalty_wet_differs_from_dry) :-
    post_json('/api/v1/penalty',
              _{driver: "hamilton", lap: 3},
              200,
              Dry),
    post_json('/api/v1/penalty',
              _{driver: "hamilton", lap: 3, scenario: "wet"},
              200,
              Wet),
    Dry == null,
    get_dict(penalty, Wet, "drive_through").

test(post_query_scenario_fallback) :-
    post_json('/api/v1/penalty?scenario=wet',
              _{driver: "hamilton", lap: 3},
              200,
              Dict),
    get_dict(penalty, Dict, "drive_through").

test(legality_wet_differs_from_dry) :-
    post_json('/api/v1/legality/check',
              _{driver: "hamilton", lap: 3},
              200,
              Dry),
    post_json('/api/v1/legality/check',
              _{driver: "hamilton", lap: 3, scenario: "wet"},
              200,
              Wet),
    get_dict(legal, Dry, true),
    get_dict(legal, Wet, false),
    get_dict(violations, Wet, [Violation]),
    get_dict(type, Violation, "illegal_overtake").

test(sprint_driver_laps_ten) :-
    get_json_path('/api/v1/drivers/leclerc/laps?scenario=sprint', 200, Dict),
    get_dict(laps, Dict, Laps),
    length(Laps, 10),
    Laps = [First|_],
    get_dict(lap, First, 1),
    get_dict(time, First, 90.5),
    last(Laps, Last),
    get_dict(lap, Last, 10),
    get_dict(time, Last, 93.0).

test(mixed_driver_laps_include_weather) :-
    get_json_path('/api/v1/drivers/leclerc/laps?scenario=mixed', 200, Dict),
    get_dict(laps, Dict, Laps),
    length(Laps, 15),
    nth0(0, Laps, First),
    get_dict(lap, First, 1),
    get_dict(weather, First, "dry"),
    nth0(7, Laps, Eighth),
    get_dict(lap, Eighth, 8),
    get_dict(weather, Eighth, "wet"),
    nth0(12, Laps, Thirteenth),
    get_dict(lap, Thirteenth, 13),
    get_dict(weather, Thirteenth, "dry").

test(dry_driver_laps_omit_weather) :-
    get_json_path('/api/v1/drivers/leclerc/laps?scenario=dry', 200, Dict),
    get_dict(laps, Dict, [First|_]),
    \+ get_dict(weather, First, _).

test(weather_timeline_mixed) :-
    get_json_path('/api/v1/weather?scenario=mixed', 200, Dict),
    get_dict(scenario, Dict, "mixed"),
    get_dict(weather, Dict, Timeline),
    length(Timeline, 15),
    nth0(0, Timeline, First),
    get_dict(lap, First, 1),
    get_dict(condition, First, "dry"),
    nth0(7, Timeline, Eighth),
    get_dict(lap, Eighth, 8),
    get_dict(condition, Eighth, "wet"),
    nth0(12, Timeline, Thirteenth),
    get_dict(lap, Thirteenth, 13),
    get_dict(condition, Thirteenth, "dry").

test(weather_timeline_defaults_dry) :-
    get_json_path('/api/v1/weather', 200, Dict),
    get_dict(scenario, Dict, "dry"),
    get_dict(weather, Dict, Timeline),
    length(Timeline, 15),
    forall(member(Entry, Timeline),
           get_dict(condition, Entry, "dry")).

test(weather_unknown_scenario_422) :-
    get_json_path('/api/v1/weather?scenario=unknown', 422, Dict),
    get_dict(error, Dict, Error),
    get_dict(code, Error, "VALIDATION_ERROR").

test(sprint_strategy_uses_ten_laps) :-
    post_json('/api/v1/strategy/evaluate',
              _{strategy: ["soft", "hard"]},
              200,
              Dry),
    post_json('/api/v1/strategy/evaluate',
              _{strategy: ["soft", "hard"], scenario: "sprint"},
              200,
              Sprint),
    get_dict(totalTime, Dry, DryTime),
    get_dict(totalTime, Sprint, SprintTime),
    SprintTime < DryTime.

test(legacy_lap_uses_scenario) :-
    get_json_path('/api/laps/7', 200, Dry),
    get_json_path('/api/laps/7?scenario=wet', 200, Wet),
    get_dict(status, Dry, "sc"),
    get_dict(status, Wet, "vsc").

test(wet_explain_penalty_uses_wet_facts) :-
    post_json('/api/v1/explain/penalty',
              _{driver: "hamilton", lap: 3, scenario: "wet"},
              200,
              Dict),
    get_dict(proofTree, Dict, ProofTree),
    ProofTree \== null,
    get_dict(goal, ProofTree, Goal),
    sub_string(Goal, _, _, _, "penalty(hamilton,3,drive_through)").

test(wet_explain_v2_uses_wet_facts) :-
    post_json('/api/v1/explain/v2/penalty',
              _{driver: "hamilton", lap: 3, scenario: "wet"},
              200,
              Dict),
    get_dict(boundGoal, Dict, "penalty(hamilton,3,drive_through)").

test(default_explain_penalty_stays_dry) :-
    post_json('/api/v1/explain/penalty',
              _{driver: "hamilton", lap: 3},
              200,
              Dict),
    get_dict(proofTree, Dict, null),
    get_dict(reason, Dict, "no_proof").

test(mixed_best_strategy_uses_weather_aware_rules) :-
    post_json('/api/v1/strategy/best',
              _{driver: "leclerc", scenario: "mixed"},
              200,
              Dict),
    get_dict(strategy, Dict, Strategy),
    length(Strategy, NumStints),
    NumStints >= 2,
    NumStints =< 3,
    get_dict(time, Dict, Time),
    Time > 0.

test(unknown_scenario_422) :-
    get_json_path('/api/v1/track-status?scenario=unknown', 422, Dict),
    get_dict(error, Dict, Error),
    get_dict(code, Error, "VALIDATION_ERROR").

test(unknown_body_scenario_422) :-
    post_json('/api/v1/penalty',
              _{driver: "leclerc", lap: 3, scenario: "unknown"},
              422,
              Dict),
    get_dict(error, Dict, Error),
    get_dict(code, Error, "VALIDATION_ERROR").

:- end_tests(scenario_param).

count_status(Statuses, Status, Count) :-
    findall(_, ( member(S, Statuses), get_dict(status, S, Status) ), Matches),
    length(Matches, Count).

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
