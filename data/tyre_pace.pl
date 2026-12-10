%% =====================================================================
%% F1 Race Reasoner - Tyre Pace Catalog
%% =====================================================================
%% Shared compound classification and weather-dependent pace values.
%% Scenario modules expose compound_pace/4 on top of this catalog; the
%% legacy compound_pace/3 remains the dry-baseline compatibility view.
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
    ;   weather_pace(wet, Compound, Base, Deg)
    ).
condition_pace(Module, mixed, Compound, Base, Deg) :-
    condition_pace(Module, dry, Compound, Base, Deg).
condition_pace(_Module, Condition, Compound, Base, Deg) :-
    Condition \== dry,
    Condition \== mixed,
    weather_pace(Condition, Compound, Base, Deg).

%% ---------------------------------------------------------------------
%% Non-dry pace values
%% weather_pace(Condition, Compound, BaseTime, DegradationPerLap)
%%
%% Intermediate is curated at about 103% of the dry medium pace and wet
%% at about 110%. Dry compounds are included so a caller can still
%% compute a time for an illegal compound/weather combination.
%% ---------------------------------------------------------------------
weather_pace(intermediate, soft, 92.7, 1.0).
weather_pace(intermediate, medium, 94.2, 0.5).
weather_pace(intermediate, hard, 95.3, 0.25).
weather_pace(intermediate, intermediate, 94.5, 0.9).
weather_pace(intermediate, wet, 100.5, 1.1).

weather_pace(wet, soft, 99.0, 1.2).
weather_pace(wet, medium, 100.7, 0.6).
weather_pace(wet, hard, 101.8, 0.3).
weather_pace(wet, intermediate, 94.5, 0.9).
weather_pace(wet, wet, 100.5, 1.1).
