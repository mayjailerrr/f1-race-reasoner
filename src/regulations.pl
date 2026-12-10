%% =====================================================================
%% F1 Race Reasoner - Compound and Weather Regulations
%% =====================================================================
%% Tyre compounds are never illegal because of the weather. A driver may
%% run any allocated compound in any condition; choosing the wrong family
%% only costs lap time (see data/tyre_pace.pl). This module classifies the
%% mismatch so callers can advise a strategy, but the mismatch is not a
%% penalty and does not make an action illegal.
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
    compound_suited/2,
    compound_weather_mismatch/3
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
%% Compound and weather compatibility
%%
%% A mismatch is advisory: the compound is legal but slow. The reason
%% atoms are stable so callers can explain the time loss.
%% ---------------------------------------------------------------------
compound_weather_mismatch(Compound, Condition, dry_compound_on_wet_track) :-
    dry_compound(Compound),
    wet_condition(Condition).

compound_weather_mismatch(Compound, Condition, wet_compound_on_dry_track) :-
    wet_compound(Compound),
    dry_condition(Condition).

%% compound_suited(+Compound, +Condition) is semidet.
%
%  Succeeds when the compound family matches the track condition. This is
%  advice, not legality: a false result means the compound will lose time.
%
compound_suited(Compound, Condition) :-
    tyre_compound(Compound),
    weather_condition(Condition),
    \+ compound_weather_mismatch(Compound, Condition, _).

%% compound_allowed(+Compound, +Condition) is semidet.
%
%  Compatibility predicate. Every catalog compound may run in every
%  weather condition; changing tyre family is a performance decision,
%  not a rule violation.
%
compound_allowed(Compound, Condition) :-
    tyre_compound(Compound),
    weather_condition(Condition).
