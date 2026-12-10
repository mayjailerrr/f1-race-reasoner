%% =====================================================================
%% F1 Race Reasoner - HTTP Server
%% =====================================================================
%% Entry point for the HTTP/JSON adapter. The domain modules are loaded
%% unchanged; this file only starts the SWI-Prolog HTTP server, configures
%% CORS and registers every HTTP route.
%%
%% Usage:
%%   swipl -g http_server -t halt api/server.pl
%%   PORT=9000 swipl -g http_server -t halt api/server.pl
%% =====================================================================

:- module(server, [
    http_server/0,
    serve/0,
    start_server/0,
    start_server/1,
    stop_server/0,
    server_port/1
]).

:- use_module(library(http/thread_httpd)).
:- use_module(library(http/http_dispatch)).
:- use_module(library(http/http_cors)).
:- use_module(library(http/http_error)).
:- use_module(library(http/http_json)).
:- use_module(library(http/http_dyn_workers)).
:- use_module(library(settings)).
:- use_module(handlers).

%% ---------------------------------------------------------------------
%% Legacy and health routes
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

%% ---------------------------------------------------------------------
%% Read-only v1 routes
%% ---------------------------------------------------------------------

:- http_handler(root(api/v1/seasons/Year/teams), handle_season_teams(Year),
                [method(*)]).
:- http_handler(root(api/v1/seasons/Year/drivers), handle_season_drivers(Year),
                [method(*)]).
:- http_handler(root(api/v1/seasons), handle_seasons, [method(*)]).
:- http_handler(root(api/v1/calendar/Year), handle_calendar(Year),
                [method(*)]).
:- http_handler(root(api/v1/races/Year/Round), handle_race(Year, Round),
                [method(*)]).
:- http_handler(root(api/v1/standings/drivers), handle_driver_standings,
                [method(*)]).
:- http_handler(root(api/v1/standings/constructors),
                handle_constructor_standings, [method(*)]).
:- http_handler(root(api/v1/teams), handle_teams, [method(*)]).
:- http_handler(root(api/v1/drivers), handle_drivers, [method(*)]).
:- http_handler(root(api/v1/drivers/Driver/laps), handle_driver_laps(Driver),
                [method(*)]).
:- http_handler(root(api/v1/drivers/Driver), handle_driver(Driver),
                [method(*)]).
:- http_handler(root(api/v1/events), handle_events, [method(*)]).
:- http_handler(root(api/v1/'track-status'), handle_track_status, [method(*)]).
:- http_handler(root(api/v1/weather), handle_weather, [method(*)]).
:- http_handler(root(api/v1/compounds), handle_compounds, [method(*)]).

%% ---------------------------------------------------------------------
%% Live cache routes
%% ---------------------------------------------------------------------

:- http_handler(root(api/v1/live/sessions/current), handle_live_session,
                [method(*)]).
:- http_handler(root(api/v1/live/calendar), handle_live_calendar,
                [method(*)]).
:- http_handler(root(api/v1/live/standings), handle_live_standings,
                [method(*)]).
:- http_handler(root(api/v1/live/timing), handle_live_timing,
                [method(*)]).
:- http_handler(root(api/v1/live/events), handle_live_events,
                [method(*)]).
:- http_handler(root(api/v1/live/control), handle_live_control,
                [method(*)]).
:- http_handler(root(api/v1/live/stream), handle_live_stream,
                [method(*), chunked, time_limit(0)]).

%% ---------------------------------------------------------------------
%% Typed query routes
%% ---------------------------------------------------------------------

:- http_handler(root(api/v1/legality/check), handle_legality_check,
                [method(post), method(options)]).
:- http_handler(root(api/v1/penalty), handle_penalty_query,
                [method(post), method(options)]).
:- http_handler(root(api/v1/strategy/legal), handle_legal_strategies,
                [method(post), method(options)]).
:- http_handler(root(api/v1/strategy/'legal-live'), handle_legal_strategies_live,
                [method(post), method(options)]).
:- http_handler(root(api/v1/strategy/evaluate), handle_strategy_evaluate,
                [method(post), method(options)]).
:- http_handler(root(api/v1/strategy/best), handle_strategy_best,
                [method(post), method(options)]).
:- http_handler(root(api/v1/strategy/'best-live'), handle_strategy_best_live,
                [method(post), method(options)]).

%% ---------------------------------------------------------------------
%% Proof-tree explanation routes
%% ---------------------------------------------------------------------

:- http_handler(root(api/v1/explain/legality), handle_explain_legality,
                [method(post), method(options)]).
:- http_handler(root(api/v1/explain/penalty), handle_explain_penalty,
                [method(post), method(options)]).
:- http_handler(root(api/v1/explain/'penalty-live'), handle_explain_penalty_live,
                [method(post), method(options)]).
:- http_handler(root(api/v1/explain/strategy), handle_explain_strategy,
                [method(post), method(options)]).
:- http_handler(root(api/v1/explain/'best-strategy'), handle_explain_best_strategy,
                [method(post), method(options)]).

%% ---------------------------------------------------------------------
%% Enriched proof-tree explanation routes (v2)
%% ---------------------------------------------------------------------

:- http_handler(root(api/v1/explain/v2/legality), handle_explain_legality_v2,
                [method(post), method(options)]).
:- http_handler(root(api/v1/explain/v2/penalty), handle_explain_penalty_v2,
                [method(post), method(options)]).
:- http_handler(root(api/v1/explain/v2/strategy), handle_explain_strategy_v2,
                [method(post), method(options)]).

%% Catch-all must stay last.
:- http_handler(root(.), handle_not_found, [method(*), prefix]).


%% http_server/0 is det.
%
%  Start the server on $PORT (default 8080) and block until stopped.
%  FRONTEND_ORIGIN is added to the CORS allow-list alongside
%  http://localhost:5173.
%
http_server :-
    resolve_port(Port),
    start_server(Port),
    wait_forever.

%% serve/0 is det.
%
%  Backwards-compatible alias for http_server/0.
%
serve :-
    http_server.

%% start_server/0 is det.
%
start_server :-
    resolve_port(Port),
    start_server(Port).

%% start_server(+Port) is det.
%
start_server(Port) :-
    configure_cors,
    http_server(http_dispatch, [port(Port)]),
    (   http_current_server(http_dispatch, ActualPort)
    ->  format(user_error,
               "F1 RaceReasoner API listening on http://localhost:~w~n",
               [ActualPort])
    ;   true
    ).

%% stop_server/0 is det.
%
stop_server :-
    (   http_current_server(http_dispatch, Port)
    ->  http_stop_server(Port, [])
    ;   true
    ).

%% server_port(-Port) is semidet.
%
server_port(Port) :-
    http_current_server(http_dispatch, Port).

resolve_port(Port) :-
    (   env_port('PORT', Port)
    ->  true
    ;   env_port('F1_API_PORT', Port)
    ->  true
    ;   argv_port(Port)
    ->  true
    ;   Port = 8080
    ).

env_port(Name, Port) :-
    catch(getenv(Name, Value), _, fail),
    Value \== '',
    atom_number(Value, Port),
    integer(Port).

argv_port(Port) :-
    current_prolog_flag(argv, Argv),
    append(_, ['--port', PortAtom|_], Argv),
    atom_number(PortAtom, Port),
    integer(Port).

configure_cors :-
    cors_origins(Origins),
    set_setting(http:cors, Origins).

cors_origins(Origins) :-
    findall(Origin, cors_origin(Origin), Candidates),
    sort(Candidates, Origins).

cors_origin('http://localhost:5173').
cors_origin(Origin) :-
    catch(getenv('FRONTEND_ORIGIN', Value), _, fail),
    Value \== '',
    atom_string(Origin, Value).

wait_forever :-
    thread_get_message(_).
