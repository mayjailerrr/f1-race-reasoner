%% =====================================================================
%% F1 Race Reasoner - Penalty Assignment Rules
%% =====================================================================
%% This module maps illegal actions to specific penalties.
%% =====================================================================

:- module(rules_penalties, [
    penalty/3
]).

:- use_module('../src/rules_legality').
:- use_module('../src/rules_drs').
:- use_module('../src/rules_flags').
:- use_module('../src/rules_vsc').

%% penalty(+Driver, +Lap, -PenaltyType) is semidet.
%
%  PenaltyType is the penalty assigned to Driver for the illegal action
%  committed on the given Lap.
%
%    - Penalty mapping:
%      - Track limits       -> five_second_penalty
%      - Illegal overtake   -> drive_through
%      - Unsafe release     -> ten_second_penalty
%      - DRS violation      -> drive_through
%      - VSC delta breach   -> ten_second_penalty
%      - Blue flag ignored  -> five_second_penalty
%
%  Tyre/weather mismatch is not an illegal action and therefore has no
%  penalty. Running the wrong family only costs lap time.
%
penalty(Driver, Lap, five_second_penalty) :-
    exceeded_track_limits(Driver, Lap),
    !.
penalty(Driver, Lap, drive_through) :-
    illegal_overtake(Driver, _, Lap),
    !.
penalty(Driver, Lap, ten_second_penalty) :-
    unsafe_release(Driver, Lap),
    !.
penalty(Driver, Lap, drive_through) :-
    drs_violation(Driver, Lap, _),
    !.
penalty(Driver, Lap, ten_second_penalty) :-
    vsc_delta_violation(Driver, Lap, _),
    !.
penalty(Driver, Lap, five_second_penalty) :-
    blue_flag_violation(Driver, Lap, _),
    !.
