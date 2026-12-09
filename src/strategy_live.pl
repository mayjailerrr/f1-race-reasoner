:- module(strategy_live, [
    legal_strategy_live/3
]).

:- use_module(library(lists), [append/3]).
:- use_module(library(pairs), [pairs_values/2]).
:- use_module('../data/base_scenario').
:- use_module('../src/strategy').

legal_strategy_live(Driver, CurrentLap, Strategy) :-
    integer(CurrentLap),
    CurrentLap >= 1,
    legal_strategy(Driver, Strategy),
    findall(StartLap-Compound,
            ( stint(Driver, Compound, StartLap, EndLap),
              EndLap =< CurrentLap
            ),
            StintPairs),
    keysort(StintPairs, SortedStints),
    pairs_values(SortedStints, Completed),
    append(Completed, _, Strategy).
