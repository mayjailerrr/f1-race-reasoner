%% =====================================================================
%% F1 Race Reasoner - Scenario Registry
%% =====================================================================
%% Maps API/test scenario names to the module that owns the scenario facts.
%% The registry does not copy or alter facts; it only names the modules.
%% Replay scenarios are read from the live SQLite cache, so they share the
%% live_scenario module while keeping distinct API names.
%%
%% Every scenario module must supply:
%%   team/1, driver/2, compound_pace/3, compound_pace/4,
%%   track_status/2, lap_time/3, stint/4, pit_stop/3, event/4
%%
%% compound_pace/3 is the legacy dry-baseline view. compound_pace/4 is
%% the weather-aware view: compound_pace(Compound, Lap, BaseTime,
%% Degradation), where Lap selects the weather at that lap.
%%
%% A module may additionally supply the optional predicate:
%%   weather/2  (Lap, Condition)
%% where Condition is one of dry, wet, intermediate, or mixed. Modules
%% without weather/2 default to dry on every lap.
%% =====================================================================

:- module(scenario_registry, [
    scenario/1,
    scenario_name/2,
    scenario_data/2,
    scenario_weather/3,
    weather_condition/1
]).

:- use_module(base_scenario, []).
:- use_module(wet_scenario, []).
:- use_module(sprint_scenario, []).
:- use_module(mixed_scenario, []).
:- use_module('../live/live_scenario', []).

%% scenario(?Name) is nondet.
%
%  Enumerates the scenario names accepted by the API and tests.
%
scenario(dry).
scenario(wet).
scenario(sprint).
scenario(mixed).
scenario(live).
scenario(replay_2024_monza).
scenario(replay_2024_spa).

%% scenario_name(+Module, ?Name) is det.
%
%  Relates the module that owns the facts to the API scenario name.
%
scenario_name(base_scenario, dry).
scenario_name(wet_scenario, wet).
scenario_name(sprint_scenario, sprint).
scenario_name(mixed_scenario, mixed).
scenario_name(live_scenario, live).
scenario_name(live_scenario, replay_2024_monza).
scenario_name(live_scenario, replay_2024_spa).

%% scenario_data(+Name, -Module) is semidet.
%
%  Module owns the facts for the named scenario: base_scenario for dry,
%  wet_scenario for wet, sprint_scenario for sprint, mixed_scenario for
%  mixed, and live_scenario for live and the replay scenarios.
%
scenario_data(Name, Module) :-
    scenario_name(Module, Name).

%% scenario_weather(+Name, +Lap, -Condition) is semidet.
%
%  Condition is the weather at Lap for the named scenario. The weather/2
%  predicate is optional: a scenario module that does not define it is dry
%  on every lap, which preserves the behaviour of the existing scenarios.
%
scenario_weather(Name, Lap, Condition) :-
    scenario_data(Name, Module),
    (   current_predicate(Module:weather/2)
    ->  call(Module:weather(Lap, Condition))
    ;   Condition = dry
    ).

%% weather_condition(?Condition) is nondet.
%
%  Enumerates the conditions accepted by the optional weather/2 predicate.
%
weather_condition(dry).
weather_condition(wet).
weather_condition(intermediate).
weather_condition(mixed).
