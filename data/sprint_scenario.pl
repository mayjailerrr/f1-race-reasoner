%% =====================================================================
%% F1 Race Reasoner - Sprint Scenario Module
%% =====================================================================
%% Self-contained sprint-format facts. This module follows the scenario
%% contract but is never imported by base_scenario.pl.
%% =====================================================================

:- module(sprint_scenario, [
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
%% Sprint Compounds
%% ---------------------------------------------------------------------
compound_pace(soft, 90.0, 0.8).
compound_pace(medium, 91.5, 0.4).
compound_pace(hard, 92.5, 0.2).

%% compound_pace(+Compound, +Lap, -BaseTime, -Degradation) is semidet.
%
%  Weather-aware view over the sprint's legacy pace facts. No weather
%  timeline is declared, so every lap defaults to dry.
%
compound_pace(Compound, Lap, Base, Deg) :-
    tyre_pace:weather_aware_pace(sprint_scenario, Compound, Lap, Base, Deg).

%% ---------------------------------------------------------------------
%% Track Status: a single VSC period
%% ---------------------------------------------------------------------
track_status(5, vsc).

%% ---------------------------------------------------------------------
%% Lap Times: 10 laps
%% ---------------------------------------------------------------------
% Leclerc
lap_time(leclerc, 1, 90.5). lap_time(leclerc, 2, 90.8). lap_time(leclerc, 3, 91.0).
lap_time(leclerc, 4, 91.2). lap_time(leclerc, 5, 95.5). lap_time(leclerc, 6, 92.0).
lap_time(leclerc, 7, 92.2). lap_time(leclerc, 8, 92.5). lap_time(leclerc, 9, 92.8).
lap_time(leclerc, 10, 93.0).

% Verstappen
lap_time(verstappen, 1, 90.2). lap_time(verstappen, 2, 90.5). lap_time(verstappen, 3, 90.8).
lap_time(verstappen, 4, 91.0). lap_time(verstappen, 5, 95.0). lap_time(verstappen, 6, 91.5).
lap_time(verstappen, 7, 91.8). lap_time(verstappen, 8, 92.0). lap_time(verstappen, 9, 92.2).
lap_time(verstappen, 10, 92.5).

% Hamilton
lap_time(hamilton, 1, 91.0). lap_time(hamilton, 2, 91.2). lap_time(hamilton, 3, 91.5).
lap_time(hamilton, 4, 91.8). lap_time(hamilton, 5, 96.0). lap_time(hamilton, 6, 92.5).
lap_time(hamilton, 7, 92.8). lap_time(hamilton, 8, 93.0). lap_time(hamilton, 9, 93.2).
lap_time(hamilton, 10, 93.5).

% Piastri
lap_time(piastri, 1, 91.5). lap_time(piastri, 2, 91.8). lap_time(piastri, 3, 92.0).
lap_time(piastri, 4, 92.2). lap_time(piastri, 5, 96.5). lap_time(piastri, 6, 93.0).
lap_time(piastri, 7, 93.2). lap_time(piastri, 8, 93.5). lap_time(piastri, 9, 93.8).
lap_time(piastri, 10, 94.0).

%% ---------------------------------------------------------------------
%% Simpler Stints: one pit stop for Leclerc, no stops for the others
%% ---------------------------------------------------------------------
stint(leclerc, soft, 1, 5).
stint(leclerc, medium, 6, 10).
stint(verstappen, medium, 1, 10).
stint(hamilton, medium, 1, 10).

%% ---------------------------------------------------------------------
%% Pit Stops
%% ---------------------------------------------------------------------
pit_stop(leclerc, 6, 23.5).

%% ---------------------------------------------------------------------
%% Events: one VSC overtake, fewer than the dry scenario
%% ---------------------------------------------------------------------
event(5, overtake, hamilton, overtook(piastri)).
