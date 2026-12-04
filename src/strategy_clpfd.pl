%% =====================================================================
%% F1 Race Reasoner - CLP(FD) Stint Duration Model
%% =====================================================================
%% Models the number of laps spent on each stint as finite-domain
%% variables. This module only constrains durations; compound selection
%% and the race-time objective are handled outside the solver.
%% =====================================================================

:- module(strategy_clpfd, [
    valid_durations/2
]).

:- use_module(library(clpfd)).
:- use_module('../src/strategy', [race_laps/1, max_stints/1]).

%% valid_durations(+NumStints, -Durations) is nondet.
%
%  True when Durations is a list of NumStints positive integer stint
%  durations whose sum is race_laps/1. NumStints must be between 1 and
%  max_stints/1.
%
%  The model is integer-only: it constrains lap counts, not tyre
%  compounds or race time. The solver does not optimize a time
%  objective; race time is computed outside the solver after a duration
%  assignment is chosen.
%
%  @param NumStints Number of stints (integer, 1..max_stints/1).
%  @param Durations List of positive integer durations summing to
%                   race_laps/1.
%
valid_durations(NumStints, Durations) :-
    integer(NumStints),
    max_stints(MaxStints),
    NumStints >= 1,
    NumStints =< MaxStints,
    race_laps(TotalLaps),
    length(Durations, NumStints),
    Durations ins 1..TotalLaps,
    sum(Durations, #=, TotalLaps),
    label(Durations).
