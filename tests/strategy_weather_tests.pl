%% =====================================================================
%% F1 Race Reasoner - Weather-Aware Strategy Tests
%% =====================================================================

:- use_module('../data/scenario_registry').
:- use_module('../data/tyre_pace', [weather_pace/4]).
:- use_module('../src/regulations',
              [ tyre_compound/1,
                dry_compound/1,
                wet_compound/1,
                compound_class/2,
                compound_allowed/2,
                compound_suited/2,
                compound_weather_mismatch/3
              ]).
:- use_module('../src/rules_legality').
:- use_module('../src/strategy').
:- use_module('../src/strategy_weather').
:- use_module(library(lists), [member/2]).

:- begin_tests(strategy_weather).

% Compound data
% Test 1: Intermediate and wet compounds are curated at about 103% and 110%.
test(curated_wet_compound_pace) :-
    weather_pace(intermediate, intermediate, IntBase, IntDeg),
    weather_pace(wet, wet, WetBase, WetDeg),
    base_scenario:compound_pace(medium, 1, MediumBase, _),
    IntBase =:= 94.5,
    IntDeg =:= 0.9,
    WetBase =:= 100.5,
    WetDeg =:= 1.1,
    abs(IntBase / MediumBase - 1.03) < 0.01,
    abs(WetBase / MediumBase - 1.10) < 0.01.

% Test 2: A dry lap keeps the legacy dry pace.
test(base_dry_pace_unchanged) :-
    base_scenario:compound_pace(soft, 1, 90.0, 0.8),
    base_scenario:compound_pace(soft, 15, 90.0, 0.8).

% Test 3: The wet scenario keeps its legacy pace under the default dry weather.
test(wet_scenario_pace_unchanged) :-
    wet_scenario:compound_pace(soft, 1, 91.0, 1.2),
    wet_scenario:compound_pace(soft, 15, 91.0, 1.2).

% Test 4: The mixed scenario selects dry pace on lap 1.
test(mixed_dry_lap_pace) :-
    mixed_scenario:compound_pace(soft, 1, 90.0, 0.8),
    mixed_scenario:compound_pace(hard, 1, 92.5, 0.2).

% Test 5: The mixed scenario charges a large loss for slicks on lap 8.
test(mixed_wet_lap_pace) :-
    mixed_scenario:compound_pace(soft, 8, 110.0, 1.6),
    mixed_scenario:compound_pace(intermediate, 8, 102.5, 1.0),
    mixed_scenario:compound_pace(wet, 8, 100.5, 1.1).

% Test 6: The mixed scenario overheats wet tyres after it dries on lap 13.
test(mixed_drying_lap_pace) :-
    mixed_scenario:compound_pace(soft, 13, 90.0, 0.8),
    mixed_scenario:compound_pace(wet, 13, 104.0, 1.6).

% Test 6b: Off-family compounds are always slower than the suited family.
test(off_family_compounds_are_slower) :-
    mixed_scenario:compound_pace(soft, 8, SoftOnWet, _),
    mixed_scenario:compound_pace(wet, 8, WetOnWet, _),
    SoftOnWet > WetOnWet,
    mixed_scenario:compound_pace(intermediate, 13, IntOnDry, _),
    mixed_scenario:compound_pace(soft, 13, SoftOnDry, _),
    IntOnDry > SoftOnDry.

% Test 7: Every catalog compound has a weather-aware pace.
test(all_compounds_have_weather_pace) :-
    forall(
        regulations:tyre_compound(Compound),
        compound_pace_at(mixed, Compound, 1, _, _)
    ).

% Regulations
% Test 8: Dry compounds are legal but mismatched on wet laps.
test(dry_compounds_mismatch_on_wet_laps) :-
    forall(
        regulations:dry_compound(Compound),
        (   regulations:compound_allowed(Compound, wet),
            regulations:compound_weather_mismatch(
                Compound, wet, dry_compound_on_wet_track)
        )
    ).

% Test 9: Wet compounds are legal but mismatched on dry laps.
test(wet_compounds_mismatch_on_dry_laps) :-
    forall(
        regulations:wet_compound(Compound),
        (   regulations:compound_allowed(Compound, dry),
            regulations:compound_weather_mismatch(
                Compound, dry, wet_compound_on_dry_track)
        )
    ).

% Test 10: Matching compounds are allowed and suited.
test(compounds_allowed_in_matching_weather) :-
    regulations:compound_allowed(soft, dry),
    regulations:compound_allowed(medium, dry),
    regulations:compound_allowed(hard, dry),
    regulations:compound_allowed(intermediate, intermediate),
    regulations:compound_allowed(intermediate, wet),
    regulations:compound_allowed(wet, wet),
    regulations:compound_suited(soft, dry),
    regulations:compound_suited(intermediate, wet),
    regulations:compound_suited(wet, wet),
    \+ regulations:compound_suited(wet, dry).

% Test 11: Mixed weather accepts and suits both families.
test(mixed_weather_accepts_all_compounds) :-
    forall(
        regulations:tyre_compound(Compound),
        (   regulations:compound_allowed(Compound, mixed),
            regulations:compound_suited(Compound, mixed)
        )
    ).

% Test 12: The regulations expose a stable mismatch reason.
test(compound_mismatch_reasons) :-
    once(regulations:compound_weather_mismatch(
             soft, wet, dry_compound_on_wet_track)),
    once(regulations:compound_weather_mismatch(
             intermediate, dry, wet_compound_on_dry_track)).

% Test 13: compound_mismatch_at follows the mixed weather timeline.
test(compound_mismatch_at_mixed_timeline) :-
    compound_mismatch_at(mixed, hard, 8),
    \+ compound_mismatch_at(mixed, intermediate, 8),
    \+ compound_mismatch_at(mixed, hard, 1),
    compound_mismatch_at(mixed, intermediate, 13).

% Strategy legality
% Test 14: A dry strategy is legal at lap 1 on the mixed scenario.
test(dry_strategy_legal_at_lap_one) :-
    once(legal_strategy_weather(mixed, leclerc, 1, [soft, hard])).

% Test 15: The same dry strategy stays legal on a wet lap; it is only slow.
test(dry_strategy_legal_but_slow_on_wet_lap) :-
    once(legal_strategy_weather(mixed, leclerc, 8, [soft, hard])),
    strategy_time_weather(mixed, [soft, hard], 1, StrategyTime),
    best_strategy_weather(mixed, leclerc, 8, _, BestTime),
    StrategyTime > BestTime.

% Test 16: The best lap-8 strategy runs a wet-weather compound on lap 8.
test(best_strategy_respects_wet_lap) :-
    best_strategy_weather(mixed, leclerc, 8, Strategy, Time),
    number(Time),
    Time > 0,
    Strategy \= [soft, hard],
    strategy_lap_compound(Strategy, 8, Compound),
    regulations:wet_compound(Compound).

% Test 17: The best lap-1 strategy starts on a dry compound.
test(best_strategy_starts_dry) :-
    best_strategy_weather(mixed, leclerc, 1, Strategy, _),
    strategy_lap_compound(Strategy, 1, Compound),
    regulations:dry_compound(Compound).

% Test 18: The advisory classifier detects a dry tyre on a wet mixed lap.
test(mixed_tyre_mismatch_detected) :-
    once(rules_legality:tyre_compound_mismatch(
             mixed_scenario, leclerc, 8, hard, dry_compound_on_wet_track)).

% Test 19: Dry laps at the start and after lap 13 have no mismatch.
test(mixed_tyre_suited_on_dry_laps) :-
    \+ rules_legality:tyre_compound_mismatch(mixed_scenario, leclerc, 1, _, _),
    \+ rules_legality:tyre_compound_mismatch(mixed_scenario, leclerc, 13, _, _).

% Test 20: The installed dry scenario has no tyre mismatch.
test(base_has_no_tyre_mismatch) :-
    \+ rules_legality:tyre_compound_mismatch(leclerc, 8, _, _),
    \+ rules_legality:tyre_compound_mismatch(verstappen, 12, _, _).

% Test 20b: A tyre mismatch is not an illegal action.
test(tyre_mismatch_is_not_illegal) :-
    \+ rules_legality:illegal_action(leclerc, 8, tyre_compound(_, _)).

% Static-scenario compatibility
% Test 21: Weather-aware times match the legacy formula for static scenarios.
test(static_scenarios_match_legacy_time) :-
    forall(
        (   member(Module-Scenario,
                   [ base_scenario-dry,
                     wet_scenario-wet,
                     sprint_scenario-sprint
                   ]),
            strategy:legal_strategy(leclerc, Strategy)
        ),
        (   length(Strategy, NumStints),
            PitStops is NumStints - 1,
            legacy_time(Module, Strategy, PitStops, LegacyTime),
            strategy_time_weather(Scenario, Strategy, PitStops, WeatherTime),
            abs(WeatherTime - LegacyTime) < 0.01
        )
    ).

% Test 22: The dry scenario keeps the legacy best strategy and time.
test(dry_best_matches_legacy) :-
    legacy_best(base_scenario, verstappen, LegacyStrategy, LegacyTime),
    best_strategy_weather(dry, verstappen, 1, WeatherStrategy, WeatherTime),
    WeatherStrategy == LegacyStrategy,
    abs(WeatherTime - LegacyTime) < 0.01.

% Test 23: The wet scenario keeps the legacy best strategy and time.
test(wet_best_matches_legacy) :-
    legacy_best(wet_scenario, verstappen, LegacyStrategy, LegacyTime),
    best_strategy_weather(wet, verstappen, 1, WeatherStrategy, WeatherTime),
    WeatherStrategy == LegacyStrategy,
    abs(WeatherTime - LegacyTime) < 0.01.

legacy_time(Module, Strategy, PitStops, Time) :-
    length(Strategy, NumStints),
    NumStints > 0,
    PitStops =:= NumStints - 1,
    race_laps(TotalLaps),
    BaseLaps is TotalLaps // NumStints,
    ExtraLaps is TotalLaps mod NumStints,
    legacy_stints_time(Module, Strategy, BaseLaps, ExtraLaps, StintsTime),
    strategy:pit_stop_loss(Loss),
    Time is StintsTime + PitStops * Loss.

legacy_stints_time(_, [], _, _, 0).
legacy_stints_time(Module, [Compound|Rest], BaseLaps, ExtraLaps, Total) :-
    (   ExtraLaps > 0
    ->  Laps is BaseLaps + 1,
        RemainingExtra is ExtraLaps - 1
    ;   Laps = BaseLaps,
        RemainingExtra = 0
    ),
    Module:compound_pace(Compound, Base, Deg),
    StintTime is Laps * Base + Deg * (Laps * (Laps - 1) / 2),
    legacy_stints_time(Module, Rest, BaseLaps, RemainingExtra, RestTime),
    Total is StintTime + RestTime.

legacy_best(Module, Driver, Strategy, Time) :-
    findall(Total-StrategyCandidate,
            (   strategy:legal_strategy(Driver, StrategyCandidate),
                length(StrategyCandidate, NumStints),
                PitStops is NumStints - 1,
                legacy_time(Module, StrategyCandidate, PitStops, Total)
            ),
            Pairs),
    Pairs \= [],
    sort(Pairs, [Time-Strategy|_]).

:- end_tests(strategy_weather).
