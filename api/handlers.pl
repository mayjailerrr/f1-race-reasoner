%% =====================================================================
%% F1 Race Reasoner - HTTP Handlers
%% =====================================================================
%% HTTP adapter for the declarative core. Handlers only validate typed
%% inputs, call the views/domain, and translate exceptions to the
%% documented error envelope. Routes live in server.pl.
%% =====================================================================

:- module(handlers, [
    handle_health/1,
    handle_seasons/1,
    handle_calendar/2,
    handle_race/3,
    handle_season_teams/2,
    handle_season_drivers/2,
    handle_driver_standings/1,
    handle_constructor_standings/1,
    handle_teams/1,
    handle_drivers/1,
    handle_driver/2,
    handle_driver_laps/2,
    handle_driver_lap/3,
    handle_strategies/2,
    handle_best_strategy/2,
    handle_compounds/1,
    handle_events/1,
    handle_track_status/1,
    handle_weather/1,
    handle_lap/2,
    handle_legality_check/1,
    handle_penalty_query/1,
    handle_legal_strategies/1,
    handle_legal_strategies_live/1,
    handle_strategy_evaluate/1,
    handle_strategy_best/1,
    handle_strategy_best_live/1,
    handle_explain/1,
    handle_explain_legality/1,
    handle_explain_penalty/1,
    handle_explain_penalty_live/1,
    handle_explain_strategy/1,
    handle_explain_best_strategy/1,
    handle_explain_legality_v2/1,
    handle_explain_penalty_v2/1,
    handle_explain_strategy_v2/1,
    handle_live_session/1,
    handle_live_calendar/1,
    handle_live_standings/1,
    handle_live_timing/1,
    handle_live_events/1,
    handle_live_control/1,
    handle_live_stream/1,
    handle_not_found/1,
    explain_json/2,
    teams_json/1,
    drivers_json/1,
    driver_json/2,
    driver_laps_json/2,
    compounds_json/1,
    events_json/1,
    track_status_json/1,
    weather_json/2,
    lap_json/2,
    driver_lap_json/3,
    strategies_json/2,
    best_strategy_json/2,
    legality_check_json/3,
    penalty_query_json/3,
    legal_strategies_page_json/4,
    legal_strategies_page_json/5,
    legal_live_strategies_page_json/5,
    strategy_evaluate_json/2,
    strategy_best_json/2,
    best_live_strategy_json/3,
    explain_proof_json/2
]).

:- use_module(library(http/http_json)).
:- use_module(library(http/http_dispatch)).
:- use_module(library(http/http_cors)).
:- use_module(library(lists)).
:- use_module(library(settings)).
:- use_module('../src/explanation').
:- use_module('../src/pretty_print').
:- use_module('../src/strategy_weather', []).
:- use_module(json_codec).
:- use_module(validation).
:- use_module(views).
:- use_module(season_catalogue).
:- use_module(season_roster).
:- use_module(standings_catalogue).
:- use_module(scenario_context).
:- use_module('../live/live_timing').
:- use_module('../live/live_events', []).
:- use_module('../live/live_championship').
:- use_module(live_control).
:- use_module(live_stream).
:- use_module(errors).
:- use_module(timeouts).

%% ---------------------------------------------------------------------
%% HTTP handlers
%% ---------------------------------------------------------------------

handle_health(Request) :-
    api_endpoint(Request, [get],
                 reply_json_dict(_{status: ok})).

handle_seasons(Request) :-
    api_endpoint(Request, [get],
                 ( seasons_json(Json),
                   reply_json_dict(Json) )).

handle_calendar(Year, Request) :-
    api_endpoint(Request, [get],
                 ( parse_year(Year, ValidYear),
                   calendar_json(ValidYear, Json),
                   reply_json_dict(Json) )).

handle_race(Year, Round, Request) :-
    api_endpoint(Request, [get],
                 ( parse_year(Year, ValidYear),
                   parse_round(Round, ValidRound),
                   race_json(ValidYear, ValidRound, Json),
                   reply_json_dict(Json) )).

handle_season_teams(Year, Request) :-
    api_endpoint(Request, [get],
                 ( parse_year(Year, ValidYear),
                   season_teams_json(ValidYear, Json),
                   reply_json_dict(Json) )).

handle_season_drivers(Year, Request) :-
    api_endpoint(Request, [get],
                 ( parse_year(Year, ValidYear),
                   season_drivers_json(ValidYear, Json),
                   reply_json_dict(Json) )).

handle_driver_standings(Request) :-
    api_endpoint(Request, [get],
                 ( query_field(year, Request, RawYear),
                   parse_year(RawYear, Year),
                   query_field(round, Request, RawRound),
                   parse_round(RawRound, Round),
                   driver_standings_json(Year, Round, Json),
                   reply_json_dict(Json) )).

handle_constructor_standings(Request) :-
    api_endpoint(Request, [get],
                 ( query_field(year, Request, RawYear),
                   parse_year(RawYear, Year),
                   query_field(round, Request, RawRound),
                   parse_round(RawRound, Round),
                   constructor_standings_json(Year, Round, Json),
                   reply_json_dict(Json) )).

handle_teams(Request) :-
    api_endpoint(Request, [get],
                 ( request_scenario(Request, Scenario),
                   with_scenario(Scenario,
                       ( teams_json(Json),
                         reply_json_dict(Json) ))
                 )).

handle_drivers(Request) :-
    api_endpoint(Request, [get],
                 ( request_scenario(Request, Scenario),
                   with_scenario(Scenario,
                       ( drivers_json(Json),
                         reply_json_dict(Json) ))
                 )).

handle_driver(Driver, Request) :-
    api_endpoint(Request, [get],
                 ( request_scenario(Request, Scenario),
                   with_scenario(Scenario,
                       ( parse_driver(Driver, ValidDriver),
                         driver_json(ValidDriver, Json),
                         reply_json_dict(Json) ))
                 )).

handle_driver_laps(Driver, Request) :-
    api_endpoint(Request, [get],
                 ( request_scenario(Request, Scenario),
                   with_scenario(Scenario,
                       ( parse_driver(Driver, ValidDriver),
                         driver_laps_json(ValidDriver, Json),
                         reply_json_dict(Json) ))
                 )).

handle_driver_lap(Driver, Lap, Request) :-
    api_endpoint(Request, [get],
                 ( request_scenario(Request, Scenario),
                   with_scenario(Scenario,
                       ( parse_driver(Driver, ValidDriver),
                         parse_lap(Lap, ValidLap),
                         driver_lap_json(ValidDriver, ValidLap, Json),
                         reply_json_dict(Json) ))
                 )).

handle_strategies(Driver, Request) :-
    api_endpoint(Request, [get],
                 ( request_scenario(Request, Scenario),
                   with_scenario(Scenario,
                       ( parse_driver(Driver, ValidDriver),
                         strategies_json(ValidDriver, Json),
                         reply_json_dict(Json) ))
                 )).

handle_best_strategy(Driver, Request) :-
    api_endpoint(Request, [get],
                 ( request_scenario(Request, Scenario),
                   with_scenario(Scenario,
                       ( parse_driver(Driver, ValidDriver),
                         best_strategy_json(ValidDriver, Json),
                         reply_json_dict(Json) ))
                 )).

handle_compounds(Request) :-
    api_endpoint(Request, [get],
                 ( request_scenario(Request, Scenario),
                   with_scenario(Scenario,
                       ( compounds_json(Json),
                         reply_json_dict(Json) ))
                 )).

handle_events(Request) :-
    api_endpoint(Request, [get],
                 ( request_scenario(Request, Scenario),
                   with_scenario(Scenario,
                       ( events_json(Json),
                         reply_json_dict(Json) ))
                 )).

handle_track_status(Request) :-
    api_endpoint(Request, [get],
                 ( request_scenario(Request, Scenario),
                   with_scenario(Scenario,
                       ( track_status_json(Json),
                         reply_json_dict(Json) ))
                 )).

handle_weather(Request) :-
    api_endpoint(Request, [get],
                 ( request_scenario(Request, Scenario),
                   with_scenario(Scenario,
                       ( weather_json(Scenario, Json),
                         reply_json_dict(Json) ))
                 )).

handle_lap(Lap, Request) :-
    api_endpoint(Request, [get],
                 ( request_scenario(Request, Scenario),
                   with_scenario(Scenario,
                       ( parse_lap(Lap, ValidLap),
                         lap_json(ValidLap, Json),
                         reply_json_dict(Json) ))
                 )).

handle_legality_check(Request) :-
    api_endpoint(Request, [post],
                 ( http_read_json_dict(Request, Body),
                   body_scenario(Request, Body, Scenario),
                   with_scenario(Scenario,
                       ( body_driver_field(driver, Body, Driver),
                         body_lap_field(lap, Body, Lap),
                         legality_check_json(Driver, Lap, Json),
                         reply_json_dict(Json) ))
                 )).

handle_penalty_query(Request) :-
    api_endpoint(Request, [post],
                 ( http_read_json_dict(Request, Body),
                   body_scenario(Request, Body, Scenario),
                   with_scenario(Scenario,
                       ( body_driver_field(driver, Body, Driver),
                         body_lap_field(lap, Body, Lap),
                         penalty_query_json(Driver, Lap, Json),
                         reply_json_dict(Json) ))
                 )).

handle_legal_strategies(Request) :-
    api_endpoint(Request, [post],
                 ( http_read_json_dict(Request, Body),
                   body_scenario(Request, Body, Scenario),
                   with_scenario(Scenario,
                       ( body_driver_field(driver, Body, Driver),
                         body_positive_int_field(page, Body, Page),
                         body_positive_int_field(pageSize, Body, PageSize),
                         legal_strategies_page_json(Scenario, Driver, Page,
                                                   PageSize, Json),
                         reply_json_dict(Json) ))
                 )).

handle_legal_strategies_live(Request) :-
    api_endpoint(Request, [post],
                 ( http_read_json_dict(Request, Body),
                   body_scenario(Request, Body, Scenario),
                   with_scenario(Scenario,
                       ( body_driver_field(driver, Body, Driver),
                         body_lap_field(lap, Body, Lap),
                         body_positive_int_field(page, Body, Page),
                         body_positive_int_field(pageSize, Body, PageSize),
                         legal_live_strategies_page_json(Driver, Lap, Page,
                                                         PageSize, Json),
                         reply_json_dict(Json) ))
                 )).

handle_strategy_evaluate(Request) :-
    api_endpoint(Request, [post],
                 ( http_read_json_dict(Request, Body),
                   body_scenario(Request, Body, Scenario),
                   with_scenario(Scenario,
                       ( body_strategy(Body, Strategy),
                         strategy_evaluate_json(Scenario, Strategy, Json),
                         reply_json_dict(Json) ))
                 )).

handle_strategy_best(Request) :-
    api_endpoint(Request, [post],
                 ( http_read_json_dict(Request, Body),
                   body_scenario(Request, Body, Scenario),
                   with_scenario(Scenario,
                       ( body_driver_field(driver, Body, Driver),
                         strategy_best_json(Scenario, Driver, Json),
                         reply_json_dict(Json) ))
                 )).

handle_strategy_best_live(Request) :-
    api_endpoint(Request, [post],
                 ( http_read_json_dict(Request, Body),
                   body_scenario(Request, Body, Scenario),
                   with_scenario(Scenario,
                       ( body_driver_field(driver, Body, Driver),
                         body_lap_field(lap, Body, Lap),
                         best_live_strategy_json(Driver, Lap, Json),
                         reply_json_dict(Json) ))
                 )).

handle_explain(Request) :-
    api_endpoint(Request, [post],
                 ( http_read_json_dict(Request, Body),
                   body_scenario(Request, Body, Scenario),
                   with_scenario(Scenario,
                       ( explain_json(Body, Json),
                         reply_json_dict(Json) ))
                 )).

handle_explain_legality(Request) :-
    api_endpoint(Request, [post],
                 ( http_read_json_dict(Request, Body),
                   body_scenario(Request, Body, Scenario),
                   with_scenario(Scenario,
                       ( body_driver_field(driver, Body, Driver),
                         body_positive_int_field(lap, Body, Lap),
                         explain_proof_json(fully_legal_lap(Driver, Lap), Json),
                         reply_json_dict(Json) ))
                 )).

handle_explain_penalty(Request) :-
    api_endpoint(Request, [post],
                 ( http_read_json_dict(Request, Body),
                   body_scenario(Request, Body, Scenario),
                   with_scenario(Scenario,
                       ( body_driver_field(driver, Body, Driver),
                         body_positive_int_field(lap, Body, Lap),
                         explain_proof_json(penalty(Driver, Lap, _), Json),
                         reply_json_dict(Json) ))
                 )).

handle_explain_penalty_live(Request) :-
    api_endpoint(Request, [post],
                 ( http_read_json_dict(Request, Body),
                   with_scenario(live,
                       ( body_driver_field(driver, Body, Driver),
                         body_positive_int_field(lap, Body, Lap),
                         ensure_live_lap_not_future(Lap),
                         explain_proof_json(penalty(Driver, Lap, _), Json),
                         reply_json_dict(Json) ))
                 )).

ensure_live_lap_not_future(Lap) :-
    (   live_timing:current_lap(CurrentLap)
    ->  (   Lap =< CurrentLap
        ->  true
        ;   format(string(Message),
                   "Invalid field 'lap': requested lap ~w is ahead of the current live lap ~w.",
                   [Lap, CurrentLap]),
            api_error(validation_error, Message)
        )
    ;   api_error(not_found, "No live session is available.")
    ).

handle_explain_strategy(Request) :-
    api_endpoint(Request, [post],
                 ( http_read_json_dict(Request, Body),
                   body_scenario(Request, Body, Scenario),
                   with_scenario(Scenario,
                       ( body_driver_field(driver, Body, Driver),
                         body_strategy(Body, Strategy),
                         strategy_explain_goal(Scenario, Driver, Strategy, Goal),
                         explain_proof_json(Goal, Json),
                         reply_json_dict(Json) ))
                 )).

handle_explain_best_strategy(Request) :-
    api_endpoint(Request, [post],
                 ( http_read_json_dict(Request, Body),
                   body_scenario(Request, Body, Scenario),
                   with_scenario(Scenario,
                       ( body_driver_field(driver, Body, Driver),
                         explain_proof_json(best_strategy(Driver, _, _), Json),
                         reply_json_dict(Json) ))
                 )).

handle_explain_legality_v2(Request) :-
    api_endpoint(Request, [post],
                 ( http_read_json_dict(Request, Body),
                   body_scenario(Request, Body, Scenario),
                   with_scenario(Scenario,
                       ( body_driver_field(driver, Body, Driver),
                         body_positive_int_field(lap, Body, Lap),
                         explain_proof_v2_json(fully_legal_lap(Driver, Lap), Json),
                         reply_json_dict(Json) ))
                 )).

handle_explain_penalty_v2(Request) :-
    api_endpoint(Request, [post],
                 ( http_read_json_dict(Request, Body),
                   body_scenario(Request, Body, Scenario),
                   with_scenario(Scenario,
                       ( body_driver_field(driver, Body, Driver),
                         body_positive_int_field(lap, Body, Lap),
                         explain_proof_v2_json(penalty(Driver, Lap, _), Json),
                         reply_json_dict(Json) ))
                 )).

handle_explain_strategy_v2(Request) :-
    api_endpoint(Request, [post],
                 ( http_read_json_dict(Request, Body),
                   body_scenario(Request, Body, Scenario),
                   with_scenario(Scenario,
                       ( body_driver_field(driver, Body, Driver),
                         body_strategy(Body, Strategy),
                         strategy_explain_goal(Scenario, Driver, Strategy, Goal),
                         explain_proof_v2_json(Goal, Json),
                         reply_json_dict(Json) ))
                 )).

handle_live_session(Request) :-
    api_endpoint(Request, [get],
                 (   live_scope(Request, Scope),
                     (   live_timing:session_for_scope(Scope, Session)
                     ->  reply_json_dict(Session)
                     ;   api_error(not_found,
                                  "No live session is available.")
                     )
                 )).

handle_live_calendar(Request) :-
    api_endpoint(Request, [get],
                 (   (   live_championship:calendar(Calendar)
                     ->  reply_json_dict(Calendar)
                     ;   api_error(not_found,
                                  "No cached race calendar is available.")
                     )
                 )).

handle_live_standings(Request) :-
    api_endpoint(Request, [get],
                 (   standings_type(Request, Type),
                     (   live_championship:standings(Type, Standings)
                     ->  reply_json_dict(Standings)
                     ;   api_error(not_found,
                                  "No cached championship standings are available.")
                     )
                 )).

handle_live_timing(Request) :-
    api_endpoint(Request, [get],
                 (   live_scope(Request, Scope),
                     (   live_timing:session_for_scope(Scope, Session)
                     ->  get_dict(sessionKey, Session, SessionKey),
                         live_timing:timing_board(SessionKey, Timing),
                         live_timing:current_clock(SessionKey, Clock),
                         live_events:current_weather(SessionKey,
                                                     WeatherLap, Weather),
                         reply_json_dict(_{session: Session,
                                           clock: _{simElapsedMs: Clock},
                                           weather: _{lap: WeatherLap,
                                                      condition: Weather},
                                           timing: Timing})
                     ;   api_error(not_found,
                                  "No live session is available.")
                     )
                 )).

handle_live_events(Request) :-
    api_endpoint(Request, [get],
                 (   live_scope(Request, Scope),
                     (   live_timing:session_for_scope(Scope, Session)
                     ->  get_dict(sessionKey, Session, SessionKey),
                         since_cursor(Request, Cursor),
                         live_timing:events_since(SessionKey, Cursor,
                                                  Events, NextCursor),
                         reply_json_dict(_{cursor: NextCursor,
                                           events: Events})
                     ;   api_error(not_found,
                                  "No live session is available.")
                     )
                 )).

handle_live_control(Request) :-
    api_endpoint(Request, [get, post],
                 (   option(method(Method), Request, get),
                     (   Method == get
                     ->  live_control:control_state(Json),
                         reply_json_dict(Json)
                     ;   Method == post
                     ->  http_read_json_dict(Request, Body),
                         apply_control_body(Body),
                         live_control:control_state(Json),
                         reply_json_dict(Json)
                     ;   reply_error(405,
                                    api_error(bad_request,
                                              "HTTP method not allowed for this endpoint."))
                     )
                 )).

apply_control_body(Body) :-
    require_field(action, Body, RawAction),
    to_atom(RawAction, Action),
    downcase_atom(Action, Lower),
    apply_control_action(Lower, Body).

apply_control_action(play, _) :-
    live_control:set_state(playing).
apply_control_action(pause, _) :-
    live_control:set_state(paused).
apply_control_action(setspeed, Body) :-
    require_field(speed, Body, RawSpeed),
    parse_control_speed(RawSpeed, Speed),
    live_control:set_speed(Speed).
apply_control_action(Action, _) :-
    format(string(Message),
           "Unknown control action: ~w. Allowed actions: play, pause, setSpeed.",
           [Action]),
    api_error(validation_error, Message).

parse_control_speed(Raw, Speed) :-
    (   number(Raw)
    ->  true
    ;   api_error(validation_error,
                  "Invalid field 'speed': expected a number.")
    ),
    (   Raw >= 0.1,
        Raw =< 1000
    ->  Speed = Raw
    ;   api_error(validation_error,
                  "Invalid field 'speed': must be between 0.1 and 1000.")
    ).

handle_live_stream(Request) :-
    enable_cors(Request, [get, options]),
    option(method(Method), Request, get),
    (   Method == options
    ->  format("~n", [])
    ;   Method == get
    ->  catch(
            (   live_scope(Request, Scope),
                live_stream:stream(Scope)
            ),
            Error,
            reply_exception(Error))
    ;   reply_error(405,
                  api_error(bad_request,
                            "HTTP method not allowed for this endpoint."))
    ).

standings_type(Request, Type) :-
    (   memberchk(search(Params), Request),
        memberchk(type=Raw, Params)
    ->  to_atom(Raw, Atom)
    ;   Atom = driver
    ),
    (   Atom == driver
    ->  Type = driver
    ;   Atom == constructor
    ->  Type = constructor
    ;   format(string(Message),
               "Invalid field 'type': expected driver or constructor, got ~w.",
               [Atom]),
        api_error(validation_error, Message)
    ).

since_cursor(Request, Cursor) :-
    (   memberchk(search(Params), Request),
        memberchk(since=Raw, Params)
    ->  parse_since(Raw, Cursor)
    ;   Cursor = 0
    ).

parse_since(Raw, Cursor) :-
    (   integer(Raw)
    ->  Value = Raw
    ;   (   atom(Raw)
        ;   string(Raw)
        ),
        catch(atom_number(Raw, Number), _, fail),
        integer(Number)
    ->  Value = Number
    ;   api_error(validation_error,
                  "Invalid field 'since': expected a non-negative integer.")
    ),
    (   Value >= 0
    ->  Cursor = Value
    ;   api_error(validation_error,
                  "Invalid field 'since': expected a non-negative integer.")
    ).

handle_not_found(Request) :-
    enable_cors(Request, [get, post, options]),
    (   option(method(options), Request)
    ->  format("~n")
    ;   reply_error(404, api_error(not_found, "No such endpoint."))
    ).

%% live_scope(+Request, -Scope) is det.
%
%  Read optional ?season= and ?round= query parameters. Supplying
%  neither selects the latest cached session, preserving the historical
%  behavior. Supplying one without the other is a validation error so a
%  request can never silently fall back to the wrong race.
%
live_scope(Request, Scope) :-
    (   memberchk(search(Params), Request)
    ->  true
    ;   Params = []
    ),
    (   memberchk(season=RawSeason, Params)
    ->  HasSeason = true
    ;   HasSeason = false,
        RawSeason = ''
    ),
    (   memberchk(round=RawRound, Params)
    ->  HasRound = true
    ;   HasRound = false,
        RawRound = ''
    ),
    (   HasSeason == true,
        HasRound == true
    ->  parse_year(RawSeason, Season),
        parse_round(RawRound, Round),
        Scope = scope(Season, Round)
    ;   HasSeason == false,
        HasRound == false
    ->  Scope = latest
    ;   api_error(validation_error,
                  "Query parameters 'season' and 'round' must be supplied together.")
    ).

%% query_field(+Name, +Request, -Value) is det.
%
%  Read a required query-string parameter. Missing values are validation
%  errors so callers never fetch an implicit season or round.
%
query_field(Name, Request, Value) :-
    (   memberchk(search(Params), Request),
        memberchk(Name=Value, Params)
    ->  true
    ;   format(string(Message),
               "Missing required query parameter: ~w",
               [Name]),
        api_error(validation_error, Message)
    ).

%% request_scenario(+Request, -Scenario) is det.
%
%  Read ?scenario= from the query string. Missing values select dry.
%
request_scenario(Request, Scenario) :-
    (   memberchk(search(Params), Request),
        memberchk(scenario=Raw, Params)
    ->  resolve_scenario(Raw, Scenario)
    ;   resolve_scenario(default, Scenario)
    ).

%% body_scenario(+Request, +Body, -Scenario) is det.
%
%  Read the optional scenario field from a JSON body, falling back to
%  the query string and then to dry.
%
body_scenario(Request, Body, Scenario) :-
    (   get_dict(scenario, Body, Raw)
    ->  resolve_scenario(Raw, Scenario)
    ;   request_scenario(Request, Scenario)
    ).

%% strategy_explain_goal(+Scenario, +Driver, +Strategy, -Goal) is det.
%
%  The legacy legal_strategy/2 rule only enumerates dry compounds. A
%  strategy that uses a wet-weather compound is still legal, so explain
%  the weather-aware rule instead. Both rules enforce the two-compound
%  requirement; only the compound catalogue differs. Lap 1 is passed
%  because the goal covers the whole race and only the scenario's
%  weather timeline is relevant.
%
strategy_explain_goal(Scenario, Driver, Strategy, Goal) :-
    (   strategy_uses_weather_compound(Strategy)
    ->  Goal = strategy_weather:legal_strategy_weather(
                       Scenario, Driver, 1, Strategy)
    ;   Goal = legal_strategy(Driver, Strategy)
    ).

strategy_uses_weather_compound(Strategy) :-
    member(Compound, Strategy),
    (   Compound == intermediate
    ;   Compound == wet
    ).

%% api_endpoint(+Request, +Methods, :Goal) is det.
%
%  Common HTTP concerns: CORS, preflight, method checking, timeout and
%  exception translation. Goal is expected to write exactly one reply.
%
api_endpoint(Request, Methods, Goal) :-
    enable_cors(Request, Methods),
    option(method(Method), Request, get),
    (   Method == options
    ->  format("~n")
    ;   memberchk(Method, Methods)
    ->  catch(
            (   with_api_timeout(Goal)
            ->  true
            ;   reply_error(500,
                          api_error(internal_error,
                                    "The request could not be completed."))
            ),
            Error,
            reply_exception(Error)
        )
    ;   reply_error(405,
                  api_error(bad_request,
                            "HTTP method not allowed for this endpoint."))
    ).

%% enable_cors(+Request, +Methods) is det.
%
%  Emit CORS headers for allowed origins. The allowed origins come from
%  the http:cors setting configured by server:configure_cors/0. Only the
%  requesting origin is echoed, as required by the CORS specification.
%
enable_cors(Request, Methods) :-
    (   option(origin(Origin), Request),
        allowed_origin(Origin)
    ->  format('Access-Control-Allow-Origin: ~w~n', [Origin]),
        format('Vary: Origin~n')
    ;   true
    ),
    (   option(method(options), Request)
    ->  method_list(Methods, MethodText),
        format('Access-Control-Allow-Methods: ~w~n', [MethodText]),
        (   option(access_control_request_headers(Headers), Request)
        ->  format('Access-Control-Allow-Headers: ~w~n', [Headers])
        ;   true
        )
    ;   true
    ).

allowed_origin(Origin) :-
    catch(setting(http:cors, Origins), _, fail),
    memberchk(Origin, Origins).

method_list(Methods, MethodText) :-
    maplist(upcase_atom, Methods, Upper),
    atomic_list_concat(Upper, ', ', MethodText).

%% ---------------------------------------------------------------------
%% Typed explanation queries
%% ---------------------------------------------------------------------

explain_json(Body, Json) :-
    require_field(kind, Body, RawKind),
    to_atom(RawKind, Kind),
    once(explain_goal(Kind, Body, Goal)),
    (   once(solve(Goal, Tree))
    ->  Provable = true,
        proof_to_json(Tree, Proof),
        with_output_to(string(Text), pretty_print(Tree))
    ;   Provable = false,
        Proof = null,
        Text = "No proof found: the goal is not provable."
    ),
    goal_text(Goal, GoalText),
    Json = _{kind: Kind,
             goal: GoalText,
             provable: Provable,
             proof: Proof,
             text: Text}.

explain_goal(penalty, Body, penalty(Driver, Lap, _)) :-
    body_driver(Body, Driver),
    body_lap(Body, Lap).
explain_goal(legality, Body, fully_legal_lap(Driver, Lap)) :-
    body_driver(Body, Driver),
    body_lap(Body, Lap).
explain_goal(illegal_action, Body, illegal_action(Driver, Lap, _)) :-
    body_driver(Body, Driver),
    body_lap(Body, Lap).
explain_goal(track_limits, Body, exceeded_track_limits(Driver, Lap)) :-
    body_driver(Body, Driver),
    body_lap(Body, Lap).
explain_goal(unsafe_release, Body, unsafe_release(Driver, Lap)) :-
    body_driver(Body, Driver),
    body_lap(Body, Lap).
explain_goal(illegal_overtake, Body,
             illegal_overtake(Driver, Victim, Lap)) :-
    body_driver(Body, Driver),
    body_driver_field(victim, Body, Victim),
    body_lap(Body, Lap).
explain_goal(strategy, Body, legal_strategy(Driver, Strategy)) :-
    body_driver(Body, Driver),
    body_strategy(Body, Strategy).
explain_goal(strategy_time, Body, strategy_time(Strategy, PitStops, _)) :-
    body_strategy(Body, Strategy),
    length(Strategy, NumStints),
    PitStops is NumStints - 1.
explain_goal(best_strategy, Body, best_strategy(Driver, _, _)) :-
    body_driver(Body, Driver).
explain_goal(Kind, _, _) :-
    format(string(Message), "Unknown query kind: ~w", [Kind]),
    api_error(validation_error, Message).
