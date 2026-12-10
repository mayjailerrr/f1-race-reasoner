%% =====================================================================
%% F1 Race Reasoner - Mixed Weather Scenario Module
%% =====================================================================
%% The dry race with a changing weather timeline. This module follows
%% the scenario contract, adds the optional weather/2 predicate, and is
%% never imported by base_scenario.pl.
%% =====================================================================

:- module(mixed_scenario, [
    team/1,
    driver/2,
    compound_pace/3,
    compound_pace/4,
    track_status/2,
    weather/2,
    lap_time/3,
    stint/4,
    pit_stop/3,
    event/4
]).

:- use_module(tyre_pace).

%% ---------------------------------------------------------------------
%% Teams and Drivers (same roster as dry)
%% ---------------------------------------------------------------------
team(ferrari).
team(red_bull).
team(mercedes).
team(mclaren).

driver(leclerc, ferrari).
driver(sainz, ferrari).
driver(verstappen, red_bull).
driver(hamilton, mercedes).
driver(piastri, mclaren).

%% ---------------------------------------------------------------------
%% Tire Compounds and Pace (same as dry)
%% compound_pace(Compound, BaseTime, DegradationPerLap)
%% ---------------------------------------------------------------------
compound_pace(soft, 90.0, 0.8).
compound_pace(medium, 91.5, 0.4).
compound_pace(hard, 92.5, 0.2).

%% compound_pace(+Compound, +Lap, -BaseTime, -Degradation) is semidet.
%
%  Lap selects the mixed weather timeline: dry laps use the legacy pace
%  facts, wet laps use the wet-weather table.
%
compound_pace(Compound, Lap, Base, Deg) :-
    tyre_pace:weather_aware_pace(mixed_scenario, Compound, Lap, Base, Deg).

%% ---------------------------------------------------------------------
%% Track Status (same as dry)
%% ---------------------------------------------------------------------
track_status(6, sc).
track_status(7, sc).
track_status(8, sc).
track_status(10, vsc).

%% ---------------------------------------------------------------------
%% Weather Timeline
%% weather(Lap, Condition)
%% Starts dry, becomes wet on lap 8, and dries again on lap 13.
%% ---------------------------------------------------------------------
weather(1, dry).
weather(2, dry).
weather(3, dry).
weather(4, dry).
weather(5, dry).
weather(6, dry).
weather(7, dry).
weather(8, wet).
weather(9, wet).
weather(10, wet).
weather(11, wet).
weather(12, wet).
weather(13, dry).
weather(14, dry).
weather(15, dry).

%% ---------------------------------------------------------------------
%% Lap Times (same as dry)
%% lap_time(Driver, Lap, TimeInSeconds)
%% ---------------------------------------------------------------------
% Leclerc (Ferrari)
lap_time(leclerc, 1, 90.5). lap_time(leclerc, 2, 90.8). lap_time(leclerc, 3, 91.0).
lap_time(leclerc, 4, 91.2). lap_time(leclerc, 5, 91.5). lap_time(leclerc, 6, 115.0).
lap_time(leclerc, 7, 130.0). lap_time(leclerc, 8, 130.5). lap_time(leclerc, 9, 92.0).
lap_time(leclerc, 10, 92.2). lap_time(leclerc, 11, 92.5). lap_time(leclerc, 12, 92.8).
lap_time(leclerc, 13, 93.0). lap_time(leclerc, 14, 93.2). lap_time(leclerc, 15, 93.5).

% Verstappen (Red Bull)
lap_time(verstappen, 1, 90.2). lap_time(verstappen, 2, 90.5). lap_time(verstappen, 3, 90.8).
lap_time(verstappen, 4, 91.0). lap_time(verstappen, 5, 91.2). lap_time(verstappen, 6, 114.5).
lap_time(verstappen, 7, 129.5). lap_time(verstappen, 8, 130.0). lap_time(verstappen, 9, 91.5).
lap_time(verstappen, 10, 91.8). lap_time(verstappen, 11, 92.0). lap_time(verstappen, 12, 92.2).
lap_time(verstappen, 13, 92.5). lap_time(verstappen, 14, 92.8). lap_time(verstappen, 15, 93.0).

% Hamilton (Mercedes)
lap_time(hamilton, 1, 91.0). lap_time(hamilton, 2, 91.2). lap_time(hamilton, 3, 91.5).
lap_time(hamilton, 4, 91.8). lap_time(hamilton, 5, 92.0). lap_time(hamilton, 6, 116.0).
lap_time(hamilton, 7, 131.0). lap_time(hamilton, 8, 131.5). lap_time(hamilton, 9, 92.5).
lap_time(hamilton, 10, 92.8). lap_time(hamilton, 11, 93.0). lap_time(hamilton, 12, 93.2).
lap_time(hamilton, 13, 93.5). lap_time(hamilton, 14, 93.8). lap_time(hamilton, 15, 94.0).

% Piastri (McLaren)
lap_time(piastri, 1, 91.5). lap_time(piastri, 2, 91.8). lap_time(piastri, 3, 92.0).
lap_time(piastri, 4, 92.2). lap_time(piastri, 5, 92.5). lap_time(piastri, 6, 117.0).
lap_time(piastri, 7, 132.0). lap_time(piastri, 8, 132.5). lap_time(piastri, 9, 93.0).
lap_time(piastri, 10, 93.2). lap_time(piastri, 11, 93.5). lap_time(piastri, 12, 93.8).
lap_time(piastri, 13, 94.0). lap_time(piastri, 14, 94.2). lap_time(piastri, 15, 94.5).

%% ---------------------------------------------------------------------
%% Stints (same as dry)
%% stint(Driver, Compound, StartLap, EndLap)
%% ---------------------------------------------------------------------
stint(leclerc, soft, 1, 5).
stint(leclerc, hard, 6, 15).
stint(verstappen, medium, 1, 10).
stint(verstappen, soft, 11, 15).
stint(hamilton, medium, 1, 15).

%% ---------------------------------------------------------------------
%% Pit Stops (same as dry)
%% pit_stop(Driver, Lap, DurationSeconds)
%% ---------------------------------------------------------------------
pit_stop(leclerc, 6, 24.5).
pit_stop(verstappen, 11, 23.8).

%% ---------------------------------------------------------------------
%% Events & Incidents (same as dry)
%% event(Lap, EventType, Driver, Details)
%% ---------------------------------------------------------------------
event(3, track_limits, leclerc, turn_4).
event(6, unsafe_release, sainz, released_into(hamilton)).
event(7, overtake, hamilton, overtook(piastri)).
event(8, drs_use, leclerc, active).
event(9, blue_flag, piastri, ignored(hamilton)).
event(10, vsc_delta, verstappen, delta(0.8)).
event(10, vsc_delta, leclerc, delta(0.0)).
event(12, overtake, verstappen, overtook(leclerc)).
