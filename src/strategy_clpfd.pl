%% =====================================================================
%% F1 Race Reasoner - CLP(FD) Stint Duration Model
%% =====================================================================
%% Models the number of laps spent on each stint as finite-domain
%% variables. This module only constrains durations; compound selection
%% and the race-time objective are handled outside the solver.
%% =====================================================================

:- module(strategy_clpfd, [
    valid_durations/2,
    stint_time_table/3,
    compound_index/2,
    index_compound/2,
    duration_indexed_stint_time/4,
    minimize_strategy_time/3,
    best_strategy_clpfd/3
]).

:- use_module(library(clpfd)).
:- use_module(library(lists)).
:- use_module('../src/strategy', [
    race_laps/1,
    max_stints/1,
    stint_time/3,
    legal_strategy/2
]).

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

%% compound_index(+Compound, -Index) is det.
%
%  Index is the CLP(FD) table index for Compound:
%  soft = 1, medium = 2, hard = 3.
%
compound_index(soft, 1).
compound_index(medium, 2).
compound_index(hard, 3).

%% index_compound(-Compound, +Index) is det.
%
%  Compound is the tyre compound at table Index. This is the inverse of
%  compound_index/2 and fails for an unknown index.
%
index_compound(Compound, Index) :-
    integer(Index),
    compound_index(Compound, Index).

%% stint_time_table(+Compound, +Duration, -ScaledTime) is det.
%
%  ScaledTime is the integer time for Compound over Duration laps, in
%  deciseconds: round(10 * Time), where Time is the existing
%  strategy:stint_time/3 result. Decisecond scaling keeps the lookup
%  table integer-only for CLP(FD) element/3 constraints.
%
%  The floating-point formula in strategy:stint_time/3 remains the
%  single source of truth; this predicate only scales its result.
%
%  @param Compound   Tyre compound (soft, medium, or hard).
%  @param Duration   Positive integer number of laps.
%  @param ScaledTime Integer time in deciseconds.
%
stint_time_table(Compound, Duration, ScaledTime) :-
    compound_index(Compound, _),
    integer(Duration),
    Duration >= 1,
    stint_time(Compound, Duration, Time),
    ScaledTime is round(10 * Time).

%% duration_indexed_stint_time(+NumStints, +Compounds, -Indices, -Times) is det.
%
%  Builds one element/3 lookup per stint. Indices are CLP(FD) variables
%  in 1..race_laps/1 and Times are their corresponding decisecond stint
%  times from the compound's table row. The caller can constrain the
%  indices and later label them; this predicate itself does not call
%  label/1 and does not enumerate durations.
%
%  @param NumStints Number of stints (positive integer).
%  @param Compounds List of tyre compounds, length NumStints.
%  @param Indices   List of duration index variables, length NumStints.
%  @param Times     List of decisecond time variables, length NumStints.
%
duration_indexed_stint_time(NumStints, Compounds, Indices, Times) :-
    integer(NumStints),
    NumStints >= 1,
    length(Compounds, NumStints),
    length(Indices, NumStints),
    length(Times, NumStints),
    race_laps(TotalLaps),
    Indices ins 1..TotalLaps,
    duration_indexed_stint_time_(Compounds, Indices, Times, TotalLaps).

duration_indexed_stint_time_([], [], [], _).
duration_indexed_stint_time_(
    [Compound|Compounds],
    [Index|Indices],
    [Time|Times],
    TotalLaps
) :-
    stint_time_row(Compound, TotalLaps, Row),
    element(Index, Row, Time),
    duration_indexed_stint_time_(Compounds, Indices, Times, TotalLaps).

stint_time_row(Compound, TotalLaps, Row) :-
    findall(
        ScaledTime,
        ( between(1, TotalLaps, Duration),
          stint_time_table(Compound, Duration, ScaledTime)
        ),
        Row
    ).

%% minimize_strategy_time(+Strategy, -Durations, -Time) is semidet.
%
%  Durations is the duration split for Strategy that minimizes the
%  scaled race time, and Time is that total time in seconds including
%  pit stops. The comparison is performed in integer deciseconds and
%  converted to seconds only at the boundary.
%
%  Fails when Strategy has no valid duration model.
%
minimize_strategy_time(Strategy, Durations, Time) :-
    minimize_strategy_scaled_time(Strategy, Durations, ScaledTime),
    Time is ScaledTime / 10.

minimize_strategy_scaled_time(Strategy, Durations, ScaledTime) :-
    length(Strategy, NumStints),
    NumStints > 0,
    duration_indexed_stint_time(NumStints, Strategy, Indices, Times),
    strategy:pit_stop_loss(Loss),
    PitStopLossDs is round(10 * Loss),
    findall(
        TotalScaled-Durations,
        ( valid_durations(NumStints, Durations),
          Indices = Durations,
          sum_list(Times, StintsScaled),
          TotalScaled is StintsScaled + (NumStints - 1) * PitStopLossDs
        ),
        Candidates
    ),
    Candidates \= [],
    sort(Candidates, [ScaledTime-Durations|_]).

%% best_strategy_clpfd(+Driver, -Strategy, -Time) is semidet.
%
%  Strategy is the legal compound sequence for Driver with the minimum
%  total race time under the CLP(FD) duration model, and Time is that
%  time in seconds. This is a pedagogical alternative to
%  strategy:best_strategy/3; it does not replace the existing even-split
%  strategy model.
%
best_strategy_clpfd(Driver, Strategy, Time) :-
    findall(
        ScaledTime-Strategy,
        ( legal_strategy(Driver, Strategy),
          minimize_strategy_scaled_time(Strategy, _, ScaledTime)
        ),
        Candidates
    ),
    Candidates \= [],
    sort(Candidates, [ScaledTime-Strategy|_]),
    Time is ScaledTime / 10.
