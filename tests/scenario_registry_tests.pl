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

% Test 4: The mixed-weather scenario is registered.
test(mixed_registered) :-
    scenario(mixed).

% Test 5: The registry maps each module to its API name.
test(scenario_name_mappings) :-
    scenario_name(base_scenario, dry),
    scenario_name(wet_scenario, wet),
    scenario_name(sprint_scenario, sprint),
    scenario_name(mixed_scenario, mixed),
    scenario_name(live_scenario, live),
    scenario_name(live_scenario, replay_2024_monza),
    scenario_name(live_scenario, replay_2024_spa).

% Test 6: Each scenario resolves to a facts module.
test(scenario_data_available) :-
    scenario_data(dry, _),
    scenario_data(wet, _),
    scenario_data(sprint, _),
    scenario_data(mixed, _),
    scenario_data(live, _),
    scenario_data(replay_2024_monza, _),
    scenario_data(replay_2024_spa, _).

% Test 7: Each scenario resolves to its expected facts module.
test(scenario_data_modules) :-
    scenario_data(dry, base_scenario),
    scenario_data(wet, wet_scenario),
    scenario_data(sprint, sprint_scenario),
    scenario_data(mixed, mixed_scenario),
    scenario_data(live, live_scenario),
    scenario_data(replay_2024_monza, live_scenario),
    scenario_data(replay_2024_spa, live_scenario).

% Test 8: An unregistered scenario name fails.
test(unknown_scenario_fails) :-
    \+ scenario(monsoon).

% Test 9: An unregistered scenario has no facts module.
test(unknown_scenario_data_fails) :-
    \+ scenario_data(monsoon, _).

% Test 10: An unknown module does not map to a scenario name.
test(unknown_scenario_name_fails) :-
    \+ scenario_name(unknown, _).

% Test 11: The wet scenario has a VSC-only fact that dry does not.
test(wet_only_vsc_status) :-
    wet_scenario:track_status(3, vsc),
    \+ base_scenario:track_status(3, vsc).

% Test 12: The sprint scenario has a shorter 10-lap horizon.
test(sprint_has_ten_laps) :-
    scenario_last_lap(sprint_scenario, 10),
    scenario_last_lap(base_scenario, 15).

% Test 13: The wet scenario keeps the 15-lap horizon.
test(wet_has_fifteen_laps) :-
    scenario_last_lap(wet_scenario, 15).

% Test 14: Every registered scenario supplies the documented contract.
test(all_scenarios_supply_contract) :-
    scenario_contract(Contract),
    forall(
        member(Module, [base_scenario, wet_scenario, sprint_scenario,
                        mixed_scenario, live_scenario]),
        forall(
            member(Name/Arity, Contract),
            current_predicate(Module:Name/Arity)
        )
    ).

% Test 15: The mixed scenario starts dry, turns wet on lap 8, and dries on lap 13.
test(mixed_weather_timeline) :-
    mixed_scenario:weather(1, dry),
    mixed_scenario:weather(7, dry),
    mixed_scenario:weather(8, wet),
    mixed_scenario:weather(12, wet),
    mixed_scenario:weather(13, dry),
    mixed_scenario:weather(15, dry).

% Test 16: Lap 10 is wet in the mixed scenario.
test(mixed_lap_ten_is_wet) :-
    mixed_scenario:weather(10, wet).

% Test 17: The base scenario has no weather facts, so wet is not provable.
test(base_has_no_weather_predicate) :-
    \+ current_predicate(base_scenario:weather/2),
    \+ scenario_weather(dry, 10, wet).

% Test 18: Scenarios without weather/2 default to dry through the registry.
test(weather_defaults_to_dry) :-
    scenario_weather(dry, 10, dry),
    scenario_weather(wet, 10, dry),
    scenario_weather(sprint, 10, dry).

% Test 19: The registry resolves the mixed scenario's weather facts.
test(scenario_weather_uses_mixed_facts) :-
    scenario_weather(mixed, 1, dry),
    scenario_weather(mixed, 10, wet),
    scenario_weather(mixed, 15, dry).

% Test 20: Every declared weather condition is part of the allowed vocabulary.
test(weather_conditions_allowed) :-
    forall(
        mixed_scenario:weather(_, Condition),
        weather_condition(Condition)
    ).

% Test 21: The registry exposes the four allowed conditions.
test(weather_condition_vocabulary) :-
    forall(
        member(Condition, [dry, wet, intermediate, mixed]),
        weather_condition(Condition)
    ).

scenario_last_lap(Module, LastLap) :-
    findall(Lap, Module:lap_time(_, Lap, _), Laps),
    max_list(Laps, LastLap).

scenario_contract(
    [ team/1,
      driver/2,
      compound_pace/3,
      compound_pace/4,
      track_status/2,
      lap_time/3,
      stint/4,
      pit_stop/3,
      event/4
    ]
).

:- end_tests(scenario_registry).
