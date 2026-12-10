%% =====================================================================
%% F1 Race Reasoner - Per-Request Scenario Context
%% =====================================================================
%% The domain modules import data/base_scenario directly. To select a
%% scenario per request without changing src/, this module swaps the
%% base_scenario facts for the duration of one request and restores the
%% dry facts in a cleanup handler.
%%
%% Requests are serialized with a mutex so a concurrent request can
%% never observe another request's temporary facts. The swap is
%% per-request state only; no scenario remains installed after cleanup.
%% =====================================================================

:- module(scenario_context, [
    with_scenario/2,
    init_scenario_context/0
]).

:- use_module(library(lists), [member/2, max_list/2]).
:- use_module('../data/scenario_registry').
:- use_module('../src/strategy').

:- meta_predicate with_scenario(+, 0).

:- dynamic initialized/0.
:- dynamic scenario_fact/2.
:- dynamic scenario_race_laps/2.

%% ---------------------------------------------------------------------
%% Public API
%% ---------------------------------------------------------------------

%% init_scenario_context is det.
%
%  Snapshot every registered scenario and make the base facts dynamic.
%  Idempotent and safe to call from multiple threads.
%
init_scenario_context :-
    (   initialized
    ->  true
    ;   with_mutex(scenario_context_mutex, init_scenario_context_locked)
    ).

%% with_scenario(+Scenario, :Goal) is det.
%
%  Install Scenario's facts, run Goal, and restore dry facts even when
%  Goal throws. All fact-reading API requests share the same mutex.
%
with_scenario(Scenario, Goal) :-
    init_scenario_context,
    with_mutex(scenario_context_mutex,
        setup_call_cleanup(
            install_scenario(Scenario),
            call(Goal),
            install_scenario(dry)
        )).

%% ---------------------------------------------------------------------
%% Initialization
%% ---------------------------------------------------------------------

init_scenario_context_locked :-
    (   initialized
    ->  true
    ;   retractall(scenario_fact(_, _)),
        retractall(scenario_race_laps(_, _)),
        make_scenario_predicates_dynamic,
        snapshot_scenarios,
        assertz(initialized)
    ).

make_scenario_predicates_dynamic :-
    scenario_fact_predicates(Predicates),
    forall(member(Pred/Arity, Predicates),
           dynamic(base_scenario:Pred/Arity)),
    dynamic(strategy:race_laps/1).

snapshot_scenarios :-
    findall(Name, (scenario(Name), \+ scenario_dynamic(Name)), Names),
    forall(member(Name, Names), snapshot_scenario(Name)).

scenario_dynamic(Name) :-
    scenario_data(Name, live_scenario).

snapshot_scenario(Name) :-
    scenario_data(Name, Module),
    scenario_fact_predicates(Predicates),
    forall(member(Pred/Arity, Predicates),
           snapshot_predicate(Name, Module, Pred, Arity)),
    scenario_last_lap(Module, LastLap),
    assertz(scenario_race_laps(Name, LastLap)).

snapshot_predicate(Name, Module, Pred, Arity) :-
    functor(Template, Pred, Arity),
    (   current_predicate(Module:Pred/Arity)
    ->  findall(Template, call(Module:Template), Facts),
        forall(member(Fact, Facts),
               assertz(scenario_fact(Name, Fact)))
    ;   true
    ).

scenario_last_lap(Module, LastLap) :-
    findall(Lap, Module:lap_time(_, Lap, _), Laps),
    max_list(Laps, LastLap).

%% ---------------------------------------------------------------------
%% Fact installation
%% ---------------------------------------------------------------------

install_scenario(Name) :-
    scenario_data(Name, _),
    scenario_facts_for(Name, Facts),
    scenario_last_lap_for(Name, Facts, LastLap),
    retract_base_facts,
    forall(member(Fact, Facts),
           assertz(base_scenario:Fact)),
    retractall(strategy:race_laps(_)),
    assertz(strategy:race_laps(LastLap)).

scenario_facts_for(Name, Facts) :-
    scenario_dynamic(Name),
    !,
    findall(Fact, live_scenario:all_facts(Fact), Facts).
scenario_facts_for(Name, Facts) :-
    findall(Fact, scenario_fact(Name, Fact), Facts).

scenario_last_lap_for(Name, Facts, LastLap) :-
    scenario_dynamic(Name),
    !,
    findall(Lap, member(lap_time(_, Lap, _), Facts), Laps),
    Laps \= [],
    max_list(Laps, LastLap).
scenario_last_lap_for(Name, _, LastLap) :-
    scenario_race_laps(Name, LastLap).

retract_base_facts :-
    scenario_fact_predicates(Predicates),
    forall(member(Pred/Arity, Predicates),
           (   functor(Template, Pred, Arity),
               retractall(base_scenario:Template)
           )).

scenario_fact_predicates(
    [ team/1,
      driver/2,
      compound_pace/3,
      track_status/2,
      weather/2,
      lap_time/3,
      stint/4,
      pit_stop/3,
      event/4
    ]
).
