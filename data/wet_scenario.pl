%% =====================================================================
%% F1 Race Reasoner - Wet Scenario Module
%% =====================================================================
%% Self-contained wet-race facts. This module follows the scenario
%% contract but is never imported by base_scenario.pl.
%% =====================================================================

:- module(wet_scenario, [
    team/1,
    driver/2,
    compound_pace/3,
    compound_pace/4,
    track_status/2,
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
%% Wet Compounds: softer tyres degrade more than in the dry scenario
%% ---------------------------------------------------------------------
compound_pace(soft, 91.0, 1.2).
compound_pace(medium, 92.5, 0.8).
compound_pace(hard, 93.5, 0.5).

%% compound_pace(+Compound, +Lap, -BaseTime, -Degradation) is semidet.
%
%  Weather-aware view over the wet scenario's legacy pace facts. This
%  module has no weather/2 timeline, so laps default to dry and the
%  legacy values above are preserved.
%
compound_pace(Compound, Lap, Base, Deg) :-
    tyre_pace:weather_aware_pace(wet_scenario, Compound, Lap, Base, Deg).

%% ---------------------------------------------------------------------
%% Track Status: more SC and VSC periods than dry
%% ---------------------------------------------------------------------
track_status(3, vsc).
track_status(4, sc).
track_status(5, sc).
track_status(6, sc).
track_status(7, vsc).
track_status(8, sc).
track_status(9, vsc).

%% ---------------------------------------------------------------------
%% Lap Times: 15 laps, slower than dry
%% ---------------------------------------------------------------------
% Leclerc
lap_time(leclerc, 1, 96.5). lap_time(leclerc, 2, 96.8). lap_time(leclerc, 3, 100.5).
lap_time(leclerc, 4, 121.0). lap_time(leclerc, 5, 121.5). lap_time(leclerc, 6, 122.0).
lap_time(leclerc, 7, 116.0). lap_time(leclerc, 8, 122.5). lap_time(leclerc, 9, 116.5).
lap_time(leclerc, 10, 98.2). lap_time(leclerc, 11, 98.5). lap_time(leclerc, 12, 98.8).
lap_time(leclerc, 13, 99.0). lap_time(leclerc, 14, 99.2). lap_time(leclerc, 15, 99.5).

% Verstappen
lap_time(verstappen, 1, 96.2). lap_time(verstappen, 2, 96.5). lap_time(verstappen, 3, 100.0).
lap_time(verstappen, 4, 120.5). lap_time(verstappen, 5, 121.0). lap_time(verstappen, 6, 121.5).
lap_time(verstappen, 7, 115.5). lap_time(verstappen, 8, 122.0). lap_time(verstappen, 9, 116.0).
lap_time(verstappen, 10, 97.8). lap_time(verstappen, 11, 98.0). lap_time(verstappen, 12, 98.2).
lap_time(verstappen, 13, 98.5). lap_time(verstappen, 14, 98.8). lap_time(verstappen, 15, 99.0).

% Hamilton
lap_time(hamilton, 1, 97.0). lap_time(hamilton, 2, 97.2). lap_time(hamilton, 3, 101.0).
lap_time(hamilton, 4, 122.0). lap_time(hamilton, 5, 122.5). lap_time(hamilton, 6, 123.0).
lap_time(hamilton, 7, 117.0). lap_time(hamilton, 8, 123.5). lap_time(hamilton, 9, 117.5).
lap_time(hamilton, 10, 98.8). lap_time(hamilton, 11, 99.0). lap_time(hamilton, 12, 99.2).
lap_time(hamilton, 13, 99.5). lap_time(hamilton, 14, 99.8). lap_time(hamilton, 15, 100.0).

% Piastri
lap_time(piastri, 1, 97.5). lap_time(piastri, 2, 97.8). lap_time(piastri, 3, 101.5).
lap_time(piastri, 4, 123.0). lap_time(piastri, 5, 123.5). lap_time(piastri, 6, 124.0).
lap_time(piastri, 7, 118.0). lap_time(piastri, 8, 124.5). lap_time(piastri, 9, 118.5).
lap_time(piastri, 10, 99.2). lap_time(piastri, 11, 99.5). lap_time(piastri, 12, 99.8).
lap_time(piastri, 13, 100.0). lap_time(piastri, 14, 100.2). lap_time(piastri, 15, 100.5).

%% ---------------------------------------------------------------------
%% Stints
%% ---------------------------------------------------------------------
stint(leclerc, soft, 1, 5).
stint(leclerc, hard, 6, 15).
stint(verstappen, medium, 1, 10).
stint(verstappen, soft, 11, 15).
stint(hamilton, medium, 1, 15).
stint(piastri, soft, 1, 7).
stint(piastri, medium, 8, 15).

%% ---------------------------------------------------------------------
%% Pit Stops
%% ---------------------------------------------------------------------
pit_stop(leclerc, 6, 24.5).
pit_stop(verstappen, 11, 23.8).
pit_stop(piastri, 8, 24.2).

%% ---------------------------------------------------------------------
%% Events: wet-only incidents at laps 3 and 5
%% ---------------------------------------------------------------------
% Illegal overtake under VSC on lap 3.
event(3, overtake, hamilton, overtook(piastri)).
% Track limits on a wet lap.
event(5, track_limits, leclerc, turn_4).
% Unsafe release from the pit lane.
event(6, unsafe_release, sainz, released_into(hamilton)).
% Illegal overtake under VSC on lap 7.
event(7, overtake, verstappen, overtook(leclerc)).
% Track limits on a wet lap.
event(9, track_limits, piastri, turn_7).
