%% =====================================================================
%% F1 Race Reasoner - Live Scenario
%% =====================================================================
%% Registry-facing module for the live SQLite scenario. It delegates the
%% contract predicates to live_facts.pl so data/scenario_registry.pl can
%% treat live like any other scenario.
%% =====================================================================

:- module(live_scenario, [
    team/1,
    driver/2,
    compound_pace/3,
    compound_pace/4,
    track_status/2,
    lap_time/3,
    stint/4,
    pit_stop/3,
    event/4,
    all_facts/1
]).

:- use_module(live_facts, []).

team(Team) :-
    live_facts:team(Team).

driver(Driver, Team) :-
    live_facts:driver(Driver, Team).

compound_pace(Compound, BaseTime, Degradation) :-
    live_facts:compound_pace(Compound, BaseTime, Degradation).

%% compound_pace/4 is the weather-aware contract view. The cache has no
%% weather timeline, so the lap is ignored and the baseline values apply.
compound_pace(Compound, _Lap, BaseTime, Degradation) :-
    live_facts:compound_pace(Compound, BaseTime, Degradation).

track_status(Lap, Status) :-
    live_facts:track_status(Lap, Status).

lap_time(Driver, Lap, Time) :-
    live_facts:lap_time(Driver, Lap, Time).

stint(Driver, Compound, StartLap, EndLap) :-
    live_facts:stint(Driver, Compound, StartLap, EndLap).

pit_stop(Driver, Lap, Duration) :-
    live_facts:pit_stop(Driver, Lap, Duration).

event(Lap, Type, Driver, Details) :-
    live_facts:event(Lap, Type, Driver, Details).

all_facts(Fact) :-
    live_facts:all_facts(Fact).
