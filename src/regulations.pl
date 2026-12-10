%% =====================================================================
%% F1 Race Reasoner - Compound and Weather Regulations
%% =====================================================================
%% Configurable tyre-compound legality. The compound catalog and pace
%% values live in data/tyre_pace.pl; this module owns the rule that maps
%% weather conditions to the compounds that may run on them.
%% =====================================================================

:- module(regulations, [
    tyre_compound/1,
    dry_compound/1,
    wet_compound/1,
    compound_class/2,
    weather_condition/1,
    dry_condition/1,
    wet_condition/1,
    compound_allowed/2,
    compound_illegal/3
]).

:- use_module('../data/tyre_pace', []).

tyre_compound(Compound) :-
    tyre_pace:tyre_compound(Compound).

dry_compound(Compound) :-
    tyre_pace:dry_compound(Compound).

wet_compound(Compound) :-
    tyre_pace:wet_compound(Compound).

compound_class(Compound, Class) :-
    tyre_pace:compound_class(Compound, Class).

%% ---------------------------------------------------------------------
%% Weather classes
%% ---------------------------------------------------------------------
weather_condition(dry).
weather_condition(intermediate).
weather_condition(wet).
weather_condition(mixed).

dry_condition(dry).

wet_condition(intermediate).
wet_condition(wet).

%% ---------------------------------------------------------------------
%% Legality rules
%%
%% Dry-weather compounds are illegal on wet or intermediate laps, and
%% wet-weather compounds are illegal on dry laps. Mixed laps accept both
%% families. The rule reasons are stable atoms so callers can report why
%% a compound was rejected.
%% ---------------------------------------------------------------------
compound_illegal(Compound, Condition, dry_compound_on_wet_track) :-
    dry_compound(Compound),
    wet_condition(Condition).

compound_illegal(Compound, Condition, wet_compound_on_dry_track) :-
    wet_compound(Compound),
    dry_condition(Condition).

compound_allowed(Compound, Condition) :-
    tyre_compound(Compound),
    weather_condition(Condition),
    \+ compound_illegal(Compound, Condition, _).
