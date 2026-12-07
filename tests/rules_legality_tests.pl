%% =====================================================================
%% F1 Race Reasoner - Rules Legality Tests
%% =====================================================================

:- use_module('../data/base_scenario').
:- use_module('../src/facts').
:- use_module('../src/rules_legality').

:- begin_tests(rules_legality).

% Track limits exceeded
% Test 1:
test(track_limits_exceeded) :-
    exceeded_track_limits(leclerc, 3).

% Test 2:
test(track_limits_clean) :-
    \+ exceeded_track_limits(verstappen, 3).

% Unsafe release
% Test 3:
test(unsafe_release_sainz) :-
    unsafe_release(sainz, 6).

% Test 4:
test(unsafe_release_hamilton_fails) :-
    \+ unsafe_release(hamilton, 6).

% Illegal overtake
% Test 5: 
test(illegal_overtake_under_sc, [nondet]) :-
    illegal_overtake(hamilton, piastri, 7).

% Test 6:
test(legal_overtake_under_green) :-
    \+ illegal_overtake(verstappen, leclerc, 12).

% Allowed overtake
% Test 7: 
test(allowed_under_green) :-
    allowed_overtake(verstappen, leclerc, 12).

% Test 8: 
test(not_allowed_under_sc) :-
    \+ allowed_overtake(hamilton, piastri, 7).

% Overall legality check
% Test 9:
test(illegal_action_track_limits, [nondet]) :-
    illegal_action(leclerc, 3, track_limits).

% Test 10:
test(illegal_action_unsafe_release, [nondet]) :-
    illegal_action(sainz, 6, unsafe_release).

% Test 11:
test(illegal_action_illegal_overtake, [nondet]) :-
    illegal_action(hamilton, 7, illegal_overtake(piastri)).

% Test 12:
test(fully_legal_lap_clean) :-
    fully_legal_lap(verstappen, 1).

% Test 13:
test(fully_legal_lap_with_track_limits) :-
    \+ fully_legal_lap(leclerc, 3).

% Test 14:
test(fully_legal_lap_with_unsafe_release) :-
    \+ fully_legal_lap(sainz, 6).

test(illegal_action_drs_violation) :-
    once(illegal_action(leclerc, 8, drs_violation(sc))).

test(illegal_action_vsc_delta_violation) :-
    once(illegal_action(verstappen, 10, vsc_delta_violation(0.8))).

test(illegal_action_blue_flag_violation) :-
    once(illegal_action(piastri, 9, blue_flag_violation(hamilton))).

test(fully_legal_lap_with_drs_violation) :-
    \+ fully_legal_lap(leclerc, 8).

test(fully_legal_lap_with_vsc_delta_violation) :-
    \+ fully_legal_lap(verstappen, 10).

test(fully_legal_lap_with_blue_flag_violation) :-
    \+ fully_legal_lap(piastri, 9).

test(fully_legal_lap_clean_after_extension) :-
    fully_legal_lap(verstappen, 9).

:- end_tests(rules_legality).
