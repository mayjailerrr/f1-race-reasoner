%% =====================================================================
%% F1 Race Reasoner - Scenario Registry
%% =====================================================================
%% Maps API/test scenario names to the module that owns the scenario facts.
%% The registry does not copy or alter facts; it only names the modules.
%% Replay scenarios are read from the live SQLite cache, so they share the
%% live_scenario module while keeping distinct API names.
%%
%% Every scenario module must supply:
%%   team/1, driver/2, compound_pace/3, track_status/2,
%%   lap_time/3, stint/4, pit_stop/3, event/4
%% =====================================================================

:- module(scenario_registry, [
    scenario/1,
    scenario_name/2,
    scenario_data/2
]).

:- use_module(base_scenario, []).
:- use_module(wet_scenario, []).
:- use_module(sprint_scenario, []).
:- use_module('../live/live_scenario', []).

%% scenario(?Name) is nondet.
%
%  Enumerates the scenario names accepted by the API and tests.
%
scenario(dry).
scenario(wet).
scenario(sprint).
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
scenario_name(live_scenario, live).
scenario_name(live_scenario, replay_2024_monza).
scenario_name(live_scenario, replay_2024_spa).

%% scenario_data(+Name, -Module) is semidet.
%
%  Module owns the facts for the named scenario: base_scenario for dry,
%  wet_scenario for wet, sprint_scenario for sprint, and live_scenario
%  for live and the replay scenarios.
%
scenario_data(Name, Module) :-
    scenario_name(Module, Name).
