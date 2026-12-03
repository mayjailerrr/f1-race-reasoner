%% =====================================================================
%% F1 Race Reasoner - HTTP Handlers
%% =====================================================================
%% HTTP adapter for the declarative core. Every endpoint validates its
%% typed inputs (driver, lap, compound list, query kind) before calling
%% the domain. No endpoint accepts a free-form Prolog goal.
%% =====================================================================

:- module(handlers, [
    handle_health/1,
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
    handle_lap/2,
    handle_explain/1,
    handle_not_found/1,
    teams_json/1,
    drivers_json/1,
    driver_json/2,
    driver_laps_json/2,
    compounds_json/1,
    events_json/1,
    track_status_json/1,
    lap_json/2,
    driver_lap_json/3,
    strategies_json/2,
    best_strategy_json/2,
    explain_json/2
]).

:- use_module(library(http/http_json)).
:- use_module(library(http/http_dispatch)).
:- use_module(library(http/http_cors)).
:- use_module(library(lists)).
:- use_module(library(settings)).
:- use_module('../data/base_scenario').
:- use_module('../src/facts').
:- use_module('../src/rules_legality').
:- use_module('../src/rules_penalties').
:- use_module('../src/strategy').
:- use_module('../src/explanation').
:- use_module('../src/pretty_print').
:- use_module(json_codec).
:- use_module(errors).
:- use_module(timeouts).

%% ---------------------------------------------------------------------
%% Routes
%% ---------------------------------------------------------------------

:- http_handler(root(api/v1/health), handle_health, [method(*)]).
:- http_handler(root(health), handle_health, [method(*)]).
:- http_handler(root(api/drivers), handle_drivers, [method(*)]).
:- http_handler(root(api/drivers/Driver), handle_driver(Driver),
                [method(*)]).
:- http_handler(root(api/drivers/Driver/laps/Lap), handle_driver_lap(Driver, Lap),
                [method(*)]).
:- http_handler(root(api/drivers/Driver/strategies), handle_strategies(Driver),
                [method(*)]).
:- http_handler(root(api/drivers/Driver/'best-strategy'), handle_best_strategy(Driver),
                [method(*)]).
:- http_handler(root(api/compounds), handle_compounds, [method(*)]).
:- http_handler(root(api/events), handle_events, [method(*)]).
:- http_handler(root(api/laps/Lap), handle_lap(Lap), [method(*)]).
:- http_handler(root(api/explain), handle_explain, [method(*)]).
:- http_handler(root(.), handle_not_found,
                [method(*), prefix]).

%% ---------------------------------------------------------------------
%% HTTP handlers
%% ---------------------------------------------------------------------

handle_health(Request) :-
    api_endpoint(Request, [get],
                 reply_json_dict(_{status: ok})).

handle_teams(Request) :-
    api_endpoint(Request, [get],
                 ( teams_json(Json), reply_json_dict(Json) )).

handle_drivers(Request) :-
    api_endpoint(Request, [get],
                 ( drivers_json(Json), reply_json_dict(Json) )).

handle_driver(Driver, Request) :-
    api_endpoint(Request, [get],
                 ( parse_driver(Driver, ValidDriver),
                   driver_json(ValidDriver, Json),
                   reply_json_dict(Json) )).

handle_driver_laps(Driver, Request) :-
    api_endpoint(Request, [get],
                 ( parse_driver(Driver, ValidDriver),
                   driver_laps_json(ValidDriver, Json),
                   reply_json_dict(Json) )).

handle_driver_lap(Driver, Lap, Request) :-
    api_endpoint(Request, [get],
                 ( parse_driver(Driver, ValidDriver),
                   parse_lap(Lap, ValidLap),
                   driver_lap_json(ValidDriver, ValidLap, Json),
                   reply_json_dict(Json) )).

handle_strategies(Driver, Request) :-
    api_endpoint(Request, [get],
                 ( parse_driver(Driver, ValidDriver),
                   strategies_json(ValidDriver, Json),
                   reply_json_dict(Json) )).

handle_best_strategy(Driver, Request) :-
    api_endpoint(Request, [get],
                 ( parse_driver(Driver, ValidDriver),
                   best_strategy_json(ValidDriver, Json),
                   reply_json_dict(Json) )).

handle_compounds(Request) :-
    api_endpoint(Request, [get],
                 ( compounds_json(Json), reply_json_dict(Json) )).

handle_events(Request) :-
    api_endpoint(Request, [get],
                 ( events_json(Json), reply_json_dict(Json) )).

handle_track_status(Request) :-
    api_endpoint(Request, [get],
                 ( track_status_json(Json), reply_json_dict(Json) )).

handle_lap(Lap, Request) :-
    api_endpoint(Request, [get],
                 ( parse_lap(Lap, ValidLap),
                   lap_json(ValidLap, Json),
                   reply_json_dict(Json) )).

handle_explain(Request) :-
    api_endpoint(Request, [post],
                 ( http_read_json_dict(Request, Body),
                   explain_json(Body, Json),
                   reply_json_dict(Json) )).

handle_not_found(Request) :-
    enable_cors(Request, [get, post, options]),
    (   option(method(options), Request)
    ->  format("~n")
    ;   reply_error(404, api_error(not_found, "No such endpoint."))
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
%% Pure JSON builders
%% ---------------------------------------------------------------------

teams_json(_{teams: Teams}) :-
    findall(Team, team(Team), Teams).

drivers_json(_{drivers: Drivers}) :-
    findall(Json, driver_summary_json(_, Json), Drivers).

driver_summary_json(Driver, Json) :-
    driver_team(Driver, Team),
    total_time(Driver, TotalTime),
    driver_to_json(driver(Driver, Team), BaseJson),
    put_dict(_{totalTime: TotalTime}, BaseJson, Json).

driver_json(Driver, Json) :-
    driver_team(Driver, Team),
    total_time(Driver, TotalTime),
    findall(Lap-Time,
            lap_time(Driver, Lap, Time),
            LapPairs),
    keysort(LapPairs, SortedLaps),
    findall(_{lap: Lap, time: Time},
            member(Lap-Time, SortedLaps),
            Laps),
    findall(_{compound: Compound, startLap: StartLap, endLap: EndLap},
            stint(Driver, Compound, StartLap, EndLap),
            Stints),
    findall(_{lap: Lap, duration: Duration},
            pit_stop(Driver, Lap, Duration),
            PitStops),
    findall(EventJson,
            ( event(Lap, Type, Driver, Details),
              event_to_json(event(Lap, Type, Driver, Details), EventJson) ),
            Events),
    driver_to_json(driver(Driver, Team), BaseJson),
    put_dict(_{totalTime: TotalTime,
               laps: Laps,
               stints: Stints,
               pitStops: PitStops,
               events: Events},
             BaseJson,
             Json).

driver_laps_json(Driver, Json) :-
    findall(Lap-Time,
            lap_time(Driver, Lap, Time),
            LapPairs),
    keysort(LapPairs, SortedLaps),
    findall(_{lap: Lap, time: Time},
            member(Lap-Time, SortedLaps),
            Laps),
    Json = _{driver: Driver, laps: Laps}.

compounds_json(_{compounds: Compounds}) :-
    findall(_{compound: Compound,
              baseTime: BaseTime,
              degradationPerLap: Degradation},
            compound_pace(Compound, BaseTime, Degradation),
            Compounds).

events_json(_{events: Events}) :-
    findall(Json,
            ( event(Lap, Type, Driver, Details),
              event_to_json(event(Lap, Type, Driver, Details), Json) ),
            Events).

track_status_json(_{trackStatus: Statuses}) :-
    findall(Lap-Status,
            track_status(Lap, Status),
            Pairs),
    keysort(Pairs, SortedPairs),
    findall(_{lap: Lap, status: Status},
            member(Lap-Status, SortedPairs),
            Statuses).

lap_json(Lap, Json) :-
    valid_lap(Lap),
    lap_status(Lap, Status),
    findall(EventJson,
            ( event(Lap, Type, Driver, Details),
              event_to_json(event(Lap, Type, Driver, Details), EventJson) ),
            Events),
    Json = _{lap: Lap, status: Status, events: Events}.

driver_lap_json(Driver, Lap, Json) :-
    valid_lap(Lap),
    lap_status(Lap, Status),
    (   current_tyre(Driver, Lap, Compound)
    ->  true
    ;   Compound = null
    ),
    (   tire_age(Driver, Lap, TyreAge)
    ->  true
    ;   TyreAge = null
    ),
    (   is_on_track(Driver, Lap)
    ->  OnTrack = true
    ;   OnTrack = false
    ),
    findall(ActionJson,
            ( illegal_action(Driver, Lap, Reason),
              action_to_json(Reason, ActionJson) ),
            Actions),
    (   fully_legal_lap(Driver, Lap)
    ->  Legal = true
    ;   Legal = false
    ),
    (   penalty(Driver, Lap, Penalty)
    ->  true
    ;   Penalty = null
    ),
    Json = _{driver: Driver,
             lap: Lap,
             onTrack: OnTrack,
             status: Status,
             compound: Compound,
             tyreAge: TyreAge,
             legal: Legal,
             actions: Actions,
             penalty: Penalty}.

strategies_json(Driver, Json) :-
    findall(TotalTime-Strategy-PitStops,
            ( legal_strategy(Driver, Strategy),
              length(Strategy, NumStints),
              PitStops is NumStints - 1,
              strategy_time(Strategy, PitStops, TotalTime)
            ),
            Pairs),
    keysort(Pairs, Sorted),
    findall(StrategyJson,
            ( member(TotalTime-Strategy-PitStops, Sorted),
              strategy_to_json(Strategy, PitStops, TotalTime, StrategyJson)
            ),
            Strategies),
    Json = _{driver: Driver, strategies: Strategies}.

best_strategy_json(Driver, Json) :-
    (   best_strategy(Driver, Strategy, TotalTime)
    ->  true
    ;   api_error(not_found,
                    "No legal strategy was found for this driver.")
    ),
    length(Strategy, NumStints),
    PitStops is NumStints - 1,
    strategy_to_json(Strategy, StrategyJson),
    Json = _{driver: Driver,
             strategy: StrategyJson,
             pitStops: PitStops,
             totalTime: TotalTime}.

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

%% ---------------------------------------------------------------------
%% Input validation
%% ---------------------------------------------------------------------

require_field(Key, Dict, Value) :-
    (   get_dict(Key, Dict, Value)
    ->  true
    ;   format(string(Message), "Missing required field: ~w", [Key]),
        api_error(validation_error, Message)
    ).

to_atom(Value, Atom) :-
    (   atom(Value)
    ->  Atom = Value
    ;   string(Value)
    ->  atom_string(Atom, Value)
    ;   api_error(validation_error, "Expected a string value.")
    ).

parse_driver(Raw, Driver) :-
    to_atom(Raw, Atom),
    (   driver(Atom, _)
    ->  Driver = Atom
    ;   format(string(Message), "Unknown driver: ~w", [Atom]),
        api_error(not_found, Message)
    ).

parse_lap(Raw, Lap) :-
    (   integer(Raw)
    ->  Lap = Raw
    ;   (   atom(Raw)
        ;   string(Raw)
        )
    ->  (   catch(atom_number(Raw, Parsed), _, fail)
        ->  Lap = Parsed
        ;   api_error(validation_error, "Lap must be an integer.")
        )
    ;   api_error(validation_error, "Lap must be an integer.")
    ),
    (   valid_lap(Lap)
    ->  true
    ;   api_error(validation_error,
                     "Lap is outside the race scenario.")
    ).

valid_lap(Lap) :-
    integer(Lap),
    Lap >= 1,
    lap_time(_, Lap, _).

parse_strategy(Raw, Strategy) :-
    (   is_list(Raw)
    ->  true
    ;   api_error(validation_error,
                     "Strategy must be a list of compounds.")
    ),
    Raw \== [],
    maplist(strategy_compound, Raw, Strategy),
    length(Strategy, NumStints),
    max_stints(MaxStints),
    (   NumStints =< MaxStints
    ->  true
    ;   format(string(Message),
               "Strategy must contain at most ~w stints.", [MaxStints]),
        api_error(validation_error, Message)
    ).

strategy_compound(Raw, Compound) :-
    to_atom(Raw, Compound),
    (   compound_pace(Compound, _, _)
    ->  true
    ;   format(string(Message), "Unknown tyre compound: ~w", [Compound]),
        api_error(validation_error, Message)
    ).

body_driver(Body, Driver) :-
    body_driver_field(driver, Body, Driver).

body_driver_field(Key, Body, Driver) :-
    require_field(Key, Body, Raw),
    parse_driver(Raw, Driver).

body_lap(Body, Lap) :-
    require_field(lap, Body, Raw),
    parse_lap(Raw, Lap).

body_strategy(Body, Strategy) :-
    require_field(strategy, Body, Raw),
    parse_strategy(Raw, Strategy).
