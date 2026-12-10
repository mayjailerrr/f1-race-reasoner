%% =====================================================================
%% F1 Race Reasoner - Tyre Pace Catalog
%% =====================================================================
%% Shared compound classification and weather-dependent pace values.
%% Scenario modules expose compound_pace/4 on top of this catalog; the
%% legacy compound_pace/3 remains the dry-baseline compatibility view.
%%
%% Tyre choice is not a legality question in Formula 1: a driver may run
%% any allocated compound in any condition. Running the wrong tyre family
%% is simply very slow, so this catalog encodes the time cost instead of
%% a penalty. Dry compounds lose grip on a damp or wet track, and
%% wet-weather compounds overheat and wear on a dry track.
%% =====================================================================

:- module(tyre_pace, [
    tyre_compound/1,
    dry_compound/1,
    wet_compound/1,
    compound_class/2,
    weather_aware_pace/5,
    weather_pace/4
]).

%% ---------------------------------------------------------------------
%% Compound catalog
%% ---------------------------------------------------------------------
tyre_compound(soft).
tyre_compound(medium).
tyre_compound(hard).
tyre_compound(intermediate).
tyre_compound(wet).

dry_compound(soft).
dry_compound(medium).
dry_compound(hard).

wet_compound(intermediate).
wet_compound(wet).

compound_class(Compound, dry) :-
    dry_compound(Compound).
compound_class(Compound, wet) :-
    wet_compound(Compound).

%% ---------------------------------------------------------------------
%% Weather-aware pace composition
%% weather_aware_pace(+Module, +Compound, +Lap, -BaseTime, -Degradation)
%%
%% Module is the scenario module that owns the dry compound_pace/3 facts.
%% Lap selects the weather through the module's optional weather/2
%% predicate; when the module has no timeline, the lap is dry.
%% ---------------------------------------------------------------------
weather_aware_pace(Module, Compound, Lap, Base, Deg) :-
    weather_condition_at(Module, Lap, Condition),
    once(condition_pace(Module, Condition, Compound, Base, Deg)).

weather_condition_at(Module, Lap, Condition) :-
    (   current_predicate(Module:weather/2),
        call(Module:weather(Lap, Condition))
    ->  true
    ;   Condition = dry
    ).

condition_pace(Module, dry, Compound, Base, Deg) :-
    (   dry_compound(Compound)
    ->  call(Module:compound_pace(Compound, Base, Deg))
    ;   weather_pace(dry, Compound, Base, Deg)
    ).
condition_pace(_Module, mixed, Compound, Base, Deg) :-
    weather_pace(intermediate, Compound, Base, Deg).
condition_pace(_Module, Condition, Compound, Base, Deg) :-
    Condition \== dry,
    Condition \== mixed,
    weather_pace(Condition, Compound, Base, Deg).

%% ---------------------------------------------------------------------
%% Weather pace values
%% weather_pace(Condition, Compound, BaseTime, DegradationPerLap)
%%
%% Intermediate tyres are curated at about 103% of the dry medium pace
%% and full wets at about 110% when they are in their element. Off-family
%% compounds carry a large lap-time penalty: roughly 6-8 seconds per lap
%% for slicks on a damp track and 10+ seconds per lap on a wet track.
%% Wet-weather tyres on a dry track overheat and lose around 5-13 seconds
%% per lap depending on the compound.
%% ---------------------------------------------------------------------
weather_pace(dry, intermediate, 96.8, 1.3).
weather_pace(dry, wet, 104.0, 1.6).

weather_pace(intermediate, soft, 100.8, 1.4).
weather_pace(intermediate, medium, 101.9, 0.8).
weather_pace(intermediate, hard, 102.8, 0.6).
weather_pace(intermediate, intermediate, 94.5, 0.9).
weather_pace(intermediate, wet, 96.5, 0.8).

weather_pace(wet, soft, 110.0, 1.6).
weather_pace(wet, medium, 111.2, 1.1).
weather_pace(wet, hard, 112.0, 0.7).
weather_pace(wet, intermediate, 102.5, 1.0).
weather_pace(wet, wet, 100.5, 1.1).
