%% =====================================================================
%% F1 Race Reasoner - Scenario Registry Tests
%% =====================================================================

:- use_module('../data/scenario_registry').

:- begin_tests(scenario_registry).

% Test 1: The dry scenario is registered.
test(dry_registered) :-
    scenario(dry).

% Test 2: The registry maps the dry module to its API name.
test(dry_name_mapping) :-
    scenario_name(base_scenario, dry).

% Test 3: The dry scenario resolves to a facts module.
test(dry_data_available) :-
    scenario_data(dry, _).

% Test 4: The dry facts module is base_scenario.
test(dry_data_points_to_base_scenario) :-
    scenario_data(dry, base_scenario).

% Test 5: An unregistered scenario name fails.
test(unknown_scenario_fails) :-
    \+ scenario(wet).

% Test 6: An unregistered scenario has no facts module.
test(unknown_scenario_data_fails) :-
    \+ scenario_data(wet, _).

% Test 7: An unknown module does not map to a scenario name.
test(unknown_scenario_name_fails) :-
    \+ scenario_name(unknown, _).

% Test 8: The dry scenario supplies the documented contract.
test(dry_scenario_contract) :-
    forall(
        member(Name/Arity,
               [ team/1,
                 driver/2,
                 compound_pace/3,
                 track_status/2,
                 lap_time/3,
                 stint/4,
                 pit_stop/3,
                 event/4
               ]),
        current_predicate(base_scenario:Name/Arity)
    ).

:- end_tests(scenario_registry).
