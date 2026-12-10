%% =====================================================================
%% F1 Race Reasoner - Weather-Aware Strategy Module
%% =====================================================================
%% Full-race strategy evaluation with per-lap weather. The legacy
%% strategy.pl remains the dry-baseline MVP path; this module adds the
%% optional compound_pace/4 view and the advisory compatibility rules in
%% regulations.pl.
%%
%% A strategy is still a list of compounds with the same even lap split
%% as strategy.pl. The lap argument of the public predicates selects the
%% weather used to compute lap times. Compound choice is never illegal:
%% running the wrong family is slow, and the best strategy simply avoids
%% it because the pace model charges the time loss.
%% =====================================================================

:- module(strategy_weather, [
    compound_pace_at/5,
    compound_mismatch_at/3,
    strategy_lap_compound/3,
    legal_strategy_weather/4,
    strategy_time_weather/4,
    best_strategy_weather/5
]).

:- use_module(library(lists), [sum_list/2]).
:- use_module('../data/scenario_registry').
:- use_module('../src/regulations', []).
:- use_module('../src/strategy').

%% compound_pace_at(+Scenario, +Compound, +Lap, -BaseTime, -Degradation) is semidet.
%
%  Weather-aware pace for Compound at Lap in Scenario.
%
compound_pace_at(Scenario, Compound, Lap, Base, Deg) :-
    scenario_data(Scenario, Module),
    call(Module:compound_pace(Compound, Lap, Base, Deg)).

%% compound_mismatch_at(+Scenario, +Compound, +Lap) is semidet.
%
%  Succeeds when Compound is legal at Lap but does not suit the weather,
%  so it pays a large lap-time penalty. The reason is available through
%  regulations:compound_weather_mismatch/3.
%
compound_mismatch_at(Scenario, Compound, Lap) :-
    scenario_weather(Scenario, Lap, Condition),
    regulations:compound_weather_mismatch(Compound, Condition, _).

%% strategy_lap_compound(+Strategy, +Lap, -Compound) is semidet.
%
%  Compound is the compound running on Lap under the even stint split
%  used by strategy_time/3 and strategy_time_weather/4.
%
strategy_lap_compound(Strategy, Lap, Compound) :-
    strategy_lap_start(Strategy, Lap, Compound, _).

%% legal_strategy_weather(+Scenario, +Driver, +Lap, -Strategy) is nondet.
%
%  Strategy is a two- or three-stint compound sequence that satisfies
%  the two-compound rule. Weather does not restrict compound choice:
%  any family is legal, but strategy_time_weather/4 charges the
%  off-family pace loss so best_strategy_weather/5 avoids it naturally.
%
legal_strategy_weather(Scenario, Driver, Lap, Strategy) :-
    integer(Lap),
    Lap >= 1,
    race_laps(TotalLaps),
    Lap =< TotalLaps,
    scenario_driver(Scenario, Driver),
    max_stints(Max),
    between(2, Max, NumStints),
    length(Strategy, NumStints),
    generate_weather_stints(Scenario, Strategy),
    \+ all_same_compound(Strategy).

%% strategy_time_weather(+Scenario, +Strategy, +PitStops, -TotalTime) is semidet.
%
%  TotalTime is the sum of each lap's weather-aware pace plus the fixed
%  pit-stop loss. The even split and degradation formula match
%  strategy:strategy_time/3, but each lap selects its own weather.
%
strategy_time_weather(Scenario, Strategy, PitStops, TotalTime) :-
    length(Strategy, NumStints),
    NumStints > 0,
    PitStops =:= NumStints - 1,
    race_laps(TotalLaps),
    findall(LapTime,
            (   between(1, TotalLaps, Lap),
                strategy_lap_start(Strategy, Lap, Compound, StartLap),
                compound_pace_at(Scenario, Compound, Lap, Base, Deg),
                Age is Lap - StartLap,
                LapTime is Base + Deg * Age
            ),
            LapTimes),
    length(LapTimes, TotalLaps),
    sum_list(LapTimes, StintsTime),
    strategy:pit_stop_loss(Loss),
    TotalTime is StintsTime + PitStops * Loss.

%% best_strategy_weather(+Scenario, +Driver, +Lap, -BestStrategy, -BestTime) is semidet.
%
%  BestStrategy is the legal weather-aware strategy for Driver at Lap
%  that minimises total race time.
%
best_strategy_weather(Scenario, Driver, Lap, BestStrategy, BestTime) :-
    findall(Time-Strategy,
            (   legal_strategy_weather(Scenario, Driver, Lap, Strategy),
                length(Strategy, NumStints),
                PitStops is NumStints - 1,
                strategy_time_weather(Scenario, Strategy, PitStops, Time)
            ),
            Pairs),
    Pairs \= [],
    sort(Pairs, [BestTime-BestStrategy|_]).

%% ---------------------------------------------------------------------
%% Internal helpers
%% ---------------------------------------------------------------------

scenario_driver(Scenario, Driver) :-
    scenario_data(Scenario, Module),
    call(Module:driver(Driver, _)).

generate_weather_stints(_, []).
generate_weather_stints(Scenario, [Compound|Rest]) :-
    scenario_compound(Scenario, Compound),
    generate_weather_stints(Scenario, Rest).

scenario_compound(Scenario, Compound) :-
    regulations:tyre_compound(Compound),
    compound_pace_at(Scenario, Compound, 1, _, _).

strategy_lap_start(Strategy, Lap, Compound, StartLap) :-
    race_laps(TotalLaps),
    Lap >= 1,
    Lap =< TotalLaps,
    length(Strategy, NumStints),
    NumStints > 0,
    BaseLaps is TotalLaps // NumStints,
    ExtraLaps is TotalLaps mod NumStints,
    strategy_lap_start_(Strategy, 1, BaseLaps, ExtraLaps, Lap, Compound, StartLap).

strategy_lap_start_([Compound|Rest], StartLap, BaseLaps, ExtraLaps, Lap,
                    AtCompound, AtStart) :-
    (   ExtraLaps > 0
    ->  Laps is BaseLaps + 1,
        RemainingExtra is ExtraLaps - 1
    ;   Laps = BaseLaps,
        RemainingExtra = 0
    ),
    EndLap is StartLap + Laps - 1,
    (   Lap >= StartLap,
        Lap =< EndLap
    ->  AtCompound = Compound,
        AtStart = StartLap
    ;   NextStart is EndLap + 1,
        strategy_lap_start_(Rest, NextStart, BaseLaps, RemainingExtra, Lap,
                            AtCompound, AtStart)
    ).
