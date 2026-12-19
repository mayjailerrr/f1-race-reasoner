%% =====================================================================
%% F1 Race Reasoner - Live Facts Tests
%% =====================================================================

:- module(live_facts_tests, []).

:- use_module(library(lists), [memberchk/2]).
:- use_module(library(plunit)).
:- use_module(live_fixture).
:- use_module('../live_db').
:- use_module('../live_facts').

:- begin_tests(live_facts,
               [setup(setup_live_db), cleanup(teardown_live_db)]).

test(team_contract) :-
    once(team(ferrari)),
    once(team(mclaren)).

test(driver_contract) :-
    once(driver(leclerc, ferrari)),
    once(driver(norris, mclaren)),
    once(driver(sainz, ferrari)).

test(lap_time_contract) :-
    once(lap_time(leclerc, 3, 91.0)),
    once(lap_time(norris, 1, 91.5)),
    \+ lap_time(norris, 3, _).

test(stint_contract) :-
    once(stint(leclerc, soft, 1, 2)),
    once(stint(leclerc, medium, 3, 15)),
    once(stint(norris, soft, 1, 15)).

test(pit_stop_contract) :-
    once(pit_stop(leclerc, 3, 0.0)),
    once(pit_stop(sainz, 3, 0.0)).

test(event_contract) :-
    once(event(3, track_limits, leclerc, turn_4)),
    once(event(2, unsafe_release, sainz, released_into(unknown))),
    once(event(3, overtake, norris, overtook(unknown))),
    once(event(1, blue_flag, norris, ignored(unknown))),
    once(event(2, vsc_delta, leclerc, delta(0.8))),
    \+ event(1, _, sainz, _).

test(track_status_contract) :-
    once(track_status(3, sc)),
    once(track_status(2, vsc)).

test(compound_pace_contract) :-
    once(compound_pace(soft, 90.0, 0.8)),
    once(compound_pace(medium, 91.5, 0.4)),
    once(compound_pace(hard, 92.5, 0.2)).

test(bound_query_skips_nonmatching_rows) :-
    once(query("SELECT 1 UNION ALL SELECT 3", row(3))).

test(all_facts_contains_contract_rows) :-
    findall(Fact, all_facts(Fact), Facts),
    memberchk(team(ferrari), Facts),
    memberchk(driver(leclerc, ferrari), Facts),
    memberchk(lap_time(leclerc, 3, 91.0), Facts),
    memberchk(stint(leclerc, medium, 3, 15), Facts),
    memberchk(pit_stop(leclerc, 3, 0.0), Facts),
    memberchk(event(3, track_limits, leclerc, turn_4), Facts),
    memberchk(track_status(3, sc), Facts),
    memberchk(compound_pace(soft, 90.0, 0.8), Facts).

:- end_tests(live_facts).
