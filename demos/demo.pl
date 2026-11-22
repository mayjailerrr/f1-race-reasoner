%% =====================================================================
%% F1 Race Reasoner - Guided Demo
%% =====================================================================
%% A 5-8 minute tour of the system: scenario, legality, penalties,
%% strategy and explainability.
%%
%% Usage (from the repository root):
%%   swipl -g demo -t halt demos/demo.pl    # runs the full demo and exits
%%
%% Or interactively:
%%   swipl demos/demo.pl
%%   ?- demo.
%%   ?- section_1.   % run a single section
%% =====================================================================

:- use_module('../data/base_scenario').
:- use_module('../src/facts').
:- use_module('../src/rules_legality').
:- use_module('../src/rules_penalties').
:- use_module('../src/strategy').
:- use_module('../src/explanation').
:- use_module('../src/pretty_print').

%% demo/0 is det.
%
%  Runs all five sections of the guided demo.
%
demo :-
    section_1,
    section_2,
    section_3,
    section_4,
    section_5,
    nl,
    format("=== End of demo ===~n").

%% ---------------------------------------------------------------------
%% Section 1: The scenario
%% ---------------------------------------------------------------------
section_1 :-
    banner("1. The scenario"),
    format("Synthetic 15-lap race with 4 teams, 5 drivers and 3 compounds.~n~n"),
    format("Drivers:~n"),
    forall(driver(D, T), format("  ~w (~w)~n", [D, T])),
    format("~nCompounds (base lap time, degradation per lap):~n"),
    forall(compound_pace(C, B, Deg),
           format("  ~w: base ~ws, degrades ~ws/lap~n", [C, B, Deg])),
    format("~nTrack status:~n"),
    forall(track_status(L, S), format("  lap ~w: ~w~n", [L, S])),
    format("  all other laps: green (default)~n").

%% ---------------------------------------------------------------------
%% Section 2: Legality
%% ---------------------------------------------------------------------
section_2 :-
    banner("2. Is an action legal?"),
    check("exceeded_track_limits(leclerc, 3)",   exceeded_track_limits(leclerc, 3)),
    check("exceeded_track_limits(verstappen, 3)", exceeded_track_limits(verstappen, 3)),
    check("is_legal_lap(verstappen, 3)",         is_legal_lap(verstappen, 3)),
    check("illegal_overtake(hamilton, piastri, 7)",  illegal_overtake(hamilton, piastri, 7)),
    check("illegal_overtake(verstappen, leclerc, 12)", illegal_overtake(verstappen, leclerc, 12)),
    check("allowed_overtake(verstappen, leclerc, 12)", allowed_overtake(verstappen, leclerc, 12)),
    check("fully_legal_lap(verstappen, 1)",      fully_legal_lap(verstappen, 1)),
    check("fully_legal_lap(leclerc, 3)",         fully_legal_lap(leclerc, 3)).

%% ---------------------------------------------------------------------
%% Section 3: Penalties
%% ---------------------------------------------------------------------
section_3 :-
    banner("3. Penalties"),
    format("Each illegal action maps to exactly one penalty (cut ensures determinism):~n~n"),
    forall(penalty(D, L, P),
           format("  penalty(~w, ~w, ~w)~n", [D, L, P])),
    format("~nA clean lap receives no penalty:~n"),
    (   penalty(verstappen, 1, P2)
    ->  format("  penalty(verstappen, 1, ~w)  % unexpected~n", [P2])
    ;   format("  penalty(verstappen, 1, _)  ->  false~n")
    ).

%% ---------------------------------------------------------------------
%% Section 4: Strategy
%% ---------------------------------------------------------------------
section_4 :-
    banner("4. Strategy"),
    findall(S, legal_strategy(leclerc, S), All),
    length(All, N),
    format("Leclerc has ~w legal strategies (two-compound rule, max 3 stints).~n~n", [N]),
    format("Some examples with total race time:~n"),
    forall(member(S, [[soft,hard], [hard,soft], [hard,soft,medium]]),
           ( length(S, NS), P is NS - 1,
             strategy_time(S, P, T),
             format("  ~w  (pit stops: ~w)  ->  ~2f s~n", [S, P, T]) )),
    format("~nIllegal combinations are rejected:~n"),
    (   legal_strategy(leclerc, [soft, soft])
    ->  format("  [soft, soft]  ->  true  % unexpected~n")
    ;   format("  [soft, soft]  ->  false (single-compound rule)~n")
    ),
    format("~nBest strategy for Verstappen (findall/3 + sort/2):~n"),
    best_strategy(verstappen, BS, BT),
    format("  ~w  ->  ~2f s~n", [BS, BT]),
    format("~nBest strategy for Leclerc:~n"),
    best_strategy(leclerc, BL, BLT),
    format("  ~w  ->  ~2f s~n", [BL, BLT]).

%% ---------------------------------------------------------------------
%% Section 5: Explanation (XAI)
%% ---------------------------------------------------------------------
section_5 :-
    banner("5. Explainability (XAI)"),
    format("The meta-interpreter builds an SLD proof tree for any query.~n"),
    explain_and_show(exceeded_track_limits(leclerc, 3)),
    explain_and_show(penalty(hamilton, 7, _)),
    explain_and_show(is_legal_lap(leclerc, 32)),
    explain_and_show(legal_strategy(leclerc, [soft, hard])),
    format("~nWhen the goal is not provable:~n"),
    (   solve(penalty(leclerc, 32, _), _)
    ->  format("  penalty(leclerc, 32, _)  ->  true  % unexpected~n")
    ;   format("  penalty(leclerc, 32, _)  ->  no proof found~n")
    ).

%% ---------------------------------------------------------------------
%% Helpers
%% ---------------------------------------------------------------------

%% check(+Label, :Goal) is det.
%
%  Prints "Label -> true/false" without throwing on failure.
%
check(Label, Goal) :-
    (   call(Goal)
    ->  format("  ~w  ->  true~n", [Label])
    ;   format("  ~w  ->  false~n", [Label])
    ).

%% explain_and_show(:Goal) is det.
%
%  Runs explain/2 on Goal and discards the returned tree
%  (pretty_print already printed it to stdout).
%
explain_and_show(Goal) :-
    format("~nQuery: ~w~n", [Goal]),
    (   explain(Goal, _)
    ->  true
    ;   format("  (explain/2 failed)~n")
    ).

%% banner(+Text) is det.
%
%  Prints a visual separator for a demo section.
%
banner(Text) :-
    nl,
    format("~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~n"),
    format("  ~w~n", [Text]),
    format("~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~n").