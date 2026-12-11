%% =====================================================================
%% F1 Race Reasoner - API JSON Views
%% =====================================================================
%% Pure JSON builders for race facts and query results. Handlers pass
%% validated domain values in; these predicates know how the response
%% bodies look.
%% =====================================================================

:- module(views, [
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
    strategy_evaluate_json/3,
    strategy_best_json/2,
    strategy_best_json/3,
    best_live_strategy_json/3,
    explain_proof_json/2,
    explain_proof_v2_json/2
]).

:- use_module(library(lists)).
:- use_module('../data/base_scenario').
:- use_module('../data/scenario_registry').
:- use_module('../src/facts').
:- use_module('../src/rules_legality').
:- use_module('../src/rules_penalties').
:- use_module('../src/strategy').
:- use_module('../src/strategy_weather').
:- use_module('../src/strategy_live').
:- use_module('../src/explanation').
:- use_module(json_codec).
:- use_module(errors).
:- use_module(validation).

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
    findall(LapJson,
            ( member(Lap-Time, SortedLaps),
              lap_time_json(Lap, Time, LapJson)
            ),
            Laps),
    Json = _{driver: Driver, laps: Laps}.

%% lap_time_json(+Lap, +Time, -Json) is det.
%
%  The weather field is added only when the installed scenario declares a
%  condition for that lap. Scenarios without a weather timeline keep the
%  original lap payload.
%
lap_time_json(Lap, Time, Json) :-
    (   lap_weather(Lap, Condition)
    ->  Json = _{lap: Lap, time: Time, weather: Condition}
    ;   Json = _{lap: Lap, time: Time}
    ).

lap_weather(Lap, Condition) :-
    current_predicate(base_scenario:weather/2),
    call(base_scenario:weather(Lap, Condition)).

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

%% weather_json(+Scenario, -Json) is det.
%
%  Full lap-by-lap weather timeline for Scenario. Scenarios without an
%  explicit weather/2 timeline resolve to dry on every lap.
%
weather_json(Scenario, Json) :-
    race_laps(TotalLaps),
    findall(_{lap: Lap, condition: Condition},
            (   between(1, TotalLaps, Lap),
                scenario_weather_or_dry(Scenario, Lap, Condition)
            ),
            Timeline),
    Json = _{scenario: Scenario, weather: Timeline}.

scenario_weather_or_dry(Scenario, Lap, Condition) :-
    (   scenario_weather(Scenario, Lap, Known)
    ->  Condition = Known
    ;   Condition = dry
    ).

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
    strategies_json(dry, Driver, Json).

%% strategies_json(+Scenario, +Driver, -Json) is semidet.
%
%  Legal strategies for the selected scenario. A scenario with a changing
%  weather timeline (mixed) lists every tyre family and prices each lap at
%  its own conditions, so the table cannot propose a dry tyre that looks
%  fast while the best strategy charges the wet-lap penalty. Single-weather
%  scenarios keep the legacy dry-compound list and its exact time model.
%
strategies_json(Scenario, Driver, Json) :-
    findall(TotalTime-Strategy-PitStops,
            ( legal_strategy_for(Scenario, Driver, Strategy),
              length(Strategy, NumStints),
              PitStops is NumStints - 1,
              strategy_time_weather(Scenario, Strategy, PitStops, TotalTime)
            ),
            Pairs),
    keysort(Pairs, Sorted),
    findall(StrategyJson,
            ( member(TotalTime-Strategy-PitStops, Sorted),
              strategy_to_json(Strategy, PitStops, TotalTime, StrategyJson)
            ),
            Strategies),
    Json = _{driver: Driver, strategies: Strategies}.

legal_strategy_for(Scenario, Driver, Strategy) :-
    (   weather_timeline_changes(Scenario)
    ->  legal_strategy_weather(Scenario, Driver, 1, Strategy)
    ;   legal_strategy(Driver, Strategy)
    ).

%% weather_timeline_changes(+Scenario) is semidet.
%
%  True when the scenario's weather is not constant across the race.
%  Laps without an explicit weather fact are dry, matching
%  tyre_pace:weather_aware_pace/5.
%
weather_timeline_changes(Scenario) :-
    race_laps(TotalLaps),
    findall(Condition,
            ( between(1, TotalLaps, Lap),
              (   scenario_weather(Scenario, Lap, Condition)
              ->  true
              ;   Condition = dry
              )
            ),
            Conditions),
    sort(Conditions, Unique),
    Unique = [_, _|_].

live_strategies_json(Driver, Lap, Json) :-
    findall(TotalTime-Strategy-PitStops,
            ( legal_strategy_live(Driver, Lap, Strategy),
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
    Json = _{driver: Driver, lap: Lap, strategies: Strategies}.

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
%% Typed query builders
%% ---------------------------------------------------------------------

legality_check_json(Driver, Lap, Json) :-
    findall(ActionJson,
            ( illegal_action(Driver, Lap, Reason),
              action_to_json(Reason, ActionJson) ),
            Violations),
    (   Violations == []
    ->  Legal = true
    ;   Legal = false
    ),
    Json = _{legal: Legal, violations: Violations}.

penalty_query_json(Driver, Lap, Json) :-
    (   penalty(Driver, Lap, Penalty)
    ->  once(illegal_action(Driver, Lap, Reason)),
        goal_text(Reason, ReasonText),
        Json = _{penalty: Penalty, reason: ReasonText}
    ;   Json = null
    ).

legal_strategies_page_json(Driver, Page, PageSize, Json) :-
    legal_strategies_page_json(dry, Driver, Page, PageSize, Json).

legal_strategies_page_json(Scenario, Driver, Page, PageSize, Json) :-
    strategies_json(Scenario, Driver, StrategiesJson),
    get_dict(strategies, StrategiesJson, AllStrategies),
    length(AllStrategies, Total),
    total_pages(Total, PageSize, TotalPages),
    paginate(AllStrategies, Page, PageSize, Strategies),
    Json = _{strategies: Strategies,
             page: Page,
             pageSize: PageSize,
             total: Total,
             totalPages: TotalPages}.

legal_live_strategies_page_json(Driver, Lap, Page, PageSize, Json) :-
    live_strategies_json(Driver, Lap, StrategiesJson),
    get_dict(strategies, StrategiesJson, AllStrategies),
    length(AllStrategies, Total),
    total_pages(Total, PageSize, TotalPages),
    paginate(AllStrategies, Page, PageSize, Strategies),
    Json = _{driver: Driver,
             lap: Lap,
             strategies: Strategies,
             page: Page,
             pageSize: PageSize,
             total: Total,
             totalPages: TotalPages}.

total_pages(0, _, 0) :-
    !.
total_pages(Total, PageSize, Pages) :-
    Pages is (Total + PageSize - 1) // PageSize.

paginate(Items, Page, PageSize, PageItems) :-
    Start is (Page - 1) * PageSize,
    skip(Start, Items, Rest),
    take(PageSize, Rest, PageItems).

skip(0, Items, Items) :-
    !.
skip(N, [_|Items], Rest) :-
    N > 0,
    Next is N - 1,
    skip(Next, Items, Rest).
skip(_, [], []).

take(0, _, []) :-
    !.
take(_, [], []) :-
    !.
take(N, [Item|Items], [Item|Taken]) :-
    N > 0,
    Next is N - 1,
    take(Next, Items, Taken).

strategy_evaluate_json(Strategy, Json) :-
    strategy_evaluate_json(dry, Strategy, Json).

%% strategy_evaluate_json(+Scenario, +Strategy, -Json) is semidet.
%
%  Weather-aware evaluation. The dry scenario reproduces the legacy
%  strategy_time/3 result, while mixed and wet scenarios charge the
%  per-lap weather pace for every compound.
%
strategy_evaluate_json(Scenario, Strategy, Json) :-
    length(Strategy, NumStints),
    PitStops is NumStints - 1,
    (   strategy_time_weather(Scenario, Strategy, PitStops, TotalTime)
    ->  Json = _{totalTime: TotalTime, pitStops: PitStops}
    ;   api_error(not_found,
                    "No evaluation could be computed for this strategy.")
    ).

strategy_best_json(Driver, Json) :-
    strategy_best_json(dry, Driver, Json).

%% strategy_best_json(+Scenario, +Driver, -Json) is semidet.
%
%  Weather-aware best strategy. Static scenarios keep the legacy best
%  strategy and time; changing-weather scenarios choose the compound
%  family that minimises the per-lap time loss.
%
strategy_best_json(Scenario, Driver, Json) :-
    (   best_strategy_weather(Scenario, Driver, 1, Strategy, Time)
    ->  strategy_to_json(Strategy, StrategyJson),
        Json = _{strategy: StrategyJson, time: Time}
    ;   api_error(not_found,
                    "No legal strategy was found for this driver.")
    ).

best_live_strategy_json(Driver, Lap, Json) :-
    findall(Time-Strategy,
            ( legal_strategy_live(Driver, Lap, Strategy),
              length(Strategy, NumStints),
              PitStops is NumStints - 1,
              strategy_time(Strategy, PitStops, Time)
            ),
            Pairs),
    (   Pairs \== []
    ->  sort(Pairs, [Time-Strategy|_]),
        length(Strategy, NumStints),
        PitStops is NumStints - 1,
        strategy_to_json(Strategy, StrategyJson),
        Json = _{driver: Driver,
                 lap: Lap,
                 strategy: StrategyJson,
                 pitStops: PitStops,
                 totalTime: Time,
                 time: Time}
    ;   api_error(not_found,
                    "No legal strategy was found for this driver.")
    ).

%% ---------------------------------------------------------------------
%% Proof-tree explanations
%% ---------------------------------------------------------------------

%% explain_proof_json(+Goal, -Json) is det.
%
%  Solve Goal and return a proof-tree response. An unprovable goal yields
%  a no_proof reason; a provable goal whose tree cannot be explained (or
%  whose resolution raises an existence error) yields not_explainable.
%
explain_proof_json(Goal, Json) :-
    catch(explain_proof_result(Goal, Json),
          Error,
          explain_proof_exception(Error, Json)).

explain_proof_result(Goal, Json) :-
    (   solve(Goal, Tree)
    ->  (   proof_tree_to_json(Tree, ProofTree)
        ->  Json = _{proofTree: ProofTree}
        ;   not_explainable_json(Json)
        )
    ;   no_proof_json(Json)
    ).

explain_proof_exception(error(existence_error(_, _), _), Json) :-
    !,
    not_explainable_json(Json).
explain_proof_exception(Error, _) :-
    throw(Error).

no_proof_json(_{proofTree: null, reason: no_proof}).

not_explainable_json(_{proofTree: null, reason: not_explainable}).

%% explain_proof_v2_json(+Goal, -Json) is det.
%
%  Solve Goal with the enriched meta-interpreter and return the v2 JSON
%  node produced by json_codec:proof_subs_to_json/2. Unprovable goals
%  keep the same no_proof envelope as the v1 explain endpoints.
%
explain_proof_v2_json(Goal, Json) :-
    catch(explain_proof_v2_result(Goal, Json),
          Error,
          explain_proof_exception(Error, Json)).

explain_proof_v2_result(Goal, Json) :-
    (   solve_with_subs(Goal, Tree)
    ->  (   proof_subs_to_json(Tree, Json)
        ->  true
        ;   not_explainable_json(Json)
        )
    ;   no_proof_json(Json)
    ).
