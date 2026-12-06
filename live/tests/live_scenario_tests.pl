%% =====================================================================
%% F1 Race Reasoner - Live Scenario Tests
%% =====================================================================

:- module(live_scenario_tests, []).

:- use_module(library(lists), [memberchk/2]).
:- use_module(library(plunit)).
:- use_module(live_fixture).
:- use_module('../../data/scenario_registry').
:- use_module('../live_scenario').
:- use_module('../../api/scenario_context').
:- use_module('../../src/rules_penalties').
:- use_module('../../src/strategy').
:- use_module('../live_db').

:- begin_tests(live_scenario,
               [setup(setup_live_db), cleanup(teardown_live_db)]).

test(registry_contract) :-
    scenario(live),
    scenario_name(live_scenario, live),
    scenario_data(live, live_scenario),
    scenario(replay_2024_monza),
    scenario(replay_2024_spa),
    scenario_data(replay_2024_monza, live_scenario),
    scenario_data(replay_2024_spa, live_scenario).

test(contract_predicates_are_exported) :-
    scenario_contract(Contract),
    forall(memberchk(Name/Arity, Contract),
           current_predicate(live_scenario:Name/Arity)).

test(live_scenario_delegates) :-
    once(live_scenario:driver(leclerc, ferrari)),
    once(live_scenario:lap_time(leclerc, 3, 91.0)),
    once(live_scenario:stint(leclerc, medium, 3, 15)),
    once(live_scenario:event(3, track_limits, leclerc, turn_4)).

test(live_all_facts_is_nonempty) :-
    findall(Fact, live_scenario:all_facts(Fact), Facts),
    Facts \== [],
    memberchk(driver(leclerc, ferrari), Facts),
    memberchk(track_status(3, sc), Facts).

test(penalty_uses_live_cache) :-
    init_scenario_context,
    with_scenario(live, penalty(leclerc, 3, Penalty)),
    Penalty == five_second_penalty.

test(replay_scenario_uses_live_cache) :-
    init_scenario_context,
    with_scenario(replay_2024_monza, penalty(leclerc, 3, Penalty)),
    Penalty == five_second_penalty,
    with_scenario(replay_2024_spa, strategy:race_laps(Laps)),
    Laps =:= 3.

test(replay_scenario_is_not_snapshotted) :-
    init_scenario_context,
    with_scenario(replay_2024_monza, strategy:race_laps(3)),
    live_db:query(
        "INSERT INTO lap (session_key, driver_number, lap_number, lap_duration) VALUES (9001, 16, 4, 90.9)",
        _),
    setup_call_cleanup(
        true,
        with_scenario(replay_2024_monza, strategy:race_laps(4)),
        live_db:query(
            "DELETE FROM lap WHERE session_key = 9001 AND driver_number = 16 AND lap_number = 4",
            _)).

test(live_race_laps_reaches_strategy) :-
    init_scenario_context,
    with_scenario(live, strategy:race_laps(Laps)),
    Laps =:= 3.

test(static_scenario_is_restored) :-
    init_scenario_context,
    with_scenario(live, true),
    base_scenario:driver(leclerc, ferrari),
    \+ base_scenario:driver(norris, _),
    base_scenario:track_status(7, sc).

scenario_contract(
    [ team/1,
      driver/2,
      compound_pace/3,
      track_status/2,
      lap_time/3,
      stint/4,
      pit_stop/3,
      event/4
    ]).

:- end_tests(live_scenario).
