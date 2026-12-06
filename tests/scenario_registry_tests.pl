%% =====================================================================
%% F1 Race Reasoner - Scenario Registry Tests
%% =====================================================================

:- use_module(library(lists), [max_list/2]).
:- use_module('../data/scenario_registry').

:- begin_tests(scenario_registry).

% Test 1: The dry scenario is registered.
test(dry_registered) :-
    scenario(dry).

% Test 2: The wet scenario is registered.
test(wet_registered) :-
    scenario(wet).

% Test 3: The sprint scenario is registered.
test(sprint_registered) :-
    scenario(sprint).

% Test 4: The registry maps each module to its API name.
test(scenario_name_mappings) :-
    scenario_name(base_scenario, dry),
    scenario_name(wet_scenario, wet),
    scenario_name(sprint_scenario, sprint),
    scenario_name(live_scenario, live),
    scenario_name(live_scenario, replay_2024_monza),
    scenario_name(live_scenario, replay_2024_spa).

% Test 5: Each scenario resolves to a facts module.
test(scenario_data_available) :-
    scenario_data(dry, _),
    scenario_data(wet, _),
    scenario_data(sprint, _),
    scenario_data(live, _),
    scenario_data(replay_2024_monza, _),
    scenario_data(replay_2024_spa, _).

% Test 6: Each scenario resolves to its expected facts module.
test(scenario_data_modules) :-
    scenario_data(dry, base_scenario),
    scenario_data(wet, wet_scenario),
    scenario_data(sprint, sprint_scenario),
    scenario_data(live, live_scenario),
    scenario_data(replay_2024_monza, live_scenario),
    scenario_data(replay_2024_spa, live_scenario).

% Test 7: An unregistered scenario name fails.
test(unknown_scenario_fails) :-
    \+ scenario(monsoon).

% Test 8: An unregistered scenario has no facts module.
test(unknown_scenario_data_fails) :-
    \+ scenario_data(monsoon, _).

% Test 9: An unknown module does not map to a scenario name.
test(unknown_scenario_name_fails) :-
    \+ scenario_name(unknown, _).

% Test 10: The wet scenario has a VSC-only fact that dry does not.
test(wet_only_vsc_status) :-
    wet_scenario:track_status(3, vsc),
    \+ base_scenario:track_status(3, vsc).

% Test 11: The sprint scenario has a shorter 10-lap horizon.
test(sprint_has_ten_laps) :-
    scenario_last_lap(sprint_scenario, 10),
    scenario_last_lap(base_scenario, 15).

% Test 12: The wet scenario keeps the 15-lap horizon.
test(wet_has_fifteen_laps) :-
    scenario_last_lap(wet_scenario, 15).

% Test 13: Every registered scenario supplies the documented contract.
test(all_scenarios_supply_contract) :-
    scenario_contract(Contract),
    forall(
        member(Module, [base_scenario, wet_scenario, sprint_scenario, live_scenario]),
        forall(
            member(Name/Arity, Contract),
            current_predicate(Module:Name/Arity)
        )
    ).

scenario_last_lap(Module, LastLap) :-
    findall(Lap, Module:lap_time(_, Lap, _), Laps),
    max_list(Laps, LastLap).

scenario_contract(
    [ team/1,
      driver/2,
      compound_pace/3,
      track_status/2,
      lap_time/3,
      stint/4,
      pit_stop/3,
      event/4
    ]
).

:- end_tests(scenario_registry).
