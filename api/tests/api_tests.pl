%% =====================================================================
%% F1 Race Reasoner - API Adapter Tests
%% =====================================================================

:- use_module(library(lists)).
:- use_module('../../api/handlers').
:- use_module('../../api/views').
:- use_module('../../api/json_codec').
:- use_module('../../src/explanation').

:- begin_tests(api_json).

test(drivers_json_count) :-
    drivers_json(_{drivers: Drivers}),
    length(Drivers, 5).

test(driver_json_summary) :-
    once(driver_json(leclerc, Json)),
    get_dict(driver, Json, leclerc),
    get_dict(team, Json, ferrari),
    get_dict(totalTime, Json, TotalTime),
    TotalTime > 0.

test(driver_json_has_stints_and_events) :-
    once(driver_json(leclerc, Json)),
    get_dict(stints, Json, Stints),
    length(Stints, 2),
    get_dict(pitStops, Json, [_{lap: 6, duration: 24.5}]),
    get_dict(events, Json, Events),
    length(Events, 3),
    once((member(Event, Events), get_dict(type, Event, track_limits))).

test(compounds_json_count) :-
    compounds_json(_{compounds: Compounds}),
    length(Compounds, 3).

test(events_json_count) :-
    events_json(_{events: Events}),
    length(Events, 8).

test(lap_json_sc) :-
    once(lap_json(7, Json)),
    get_dict(status, Json, sc),
    get_dict(events, Json, [Event]),
    get_dict(type, Event, overtake).

test(driver_lap_illegal) :-
    once(driver_lap_json(leclerc, 3, Json)),
    get_dict(legal, Json, false),
    get_dict(penalty, Json, five_second_penalty),
    get_dict(actions, Json, [Action]),
    get_dict(type, Action, track_limits).

test(driver_lap_clean) :-
    once(driver_lap_json(verstappen, 1, Json)),
    get_dict(legal, Json, true),
    get_dict(actions, Json, []),
    get_dict(penalty, Json, null).

test(driver_lap_tyre) :-
    once(driver_lap_json(leclerc, 10, Json)),
    get_dict(compound, Json, hard),
    get_dict(tyreAge, Json, 5).

test(strategies_json_sorted) :-
    once(strategies_json(leclerc, Json)),
    get_dict(strategies, Json, Strategies),
    length(Strategies, 30),
    findall(Time, ( member(S, Strategies), get_dict(totalTime, S, Time) ), Times),
    msort(Times, Sorted),
    Times == Sorted.

test(best_strategy_json) :-
    once(best_strategy_json(verstappen, Json)),
    get_dict(strategy, Json, [medium, soft]),
    get_dict(pitStops, Json, 1),
    get_dict(totalTime, Json, 1415.0).

:- end_tests(api_json).

:- begin_tests(api_explain).

test(explain_penalty) :-
    once(explain_json(_{kind: "penalty", driver: "leclerc", lap: 3}, Json)),
    get_dict(provable, Json, true),
    get_dict(goal, Json, "penalty(leclerc,3,five_second_penalty)"),
    get_dict(proof, Json, Proof),
    get_dict(type, Proof, rule),
    get_dict(cutApplied, Proof, true).

test(explain_legality_clean) :-
    once(explain_json(_{kind: "legality", driver: "verstappen", lap: 1}, Json)),
    get_dict(provable, Json, true),
    get_dict(proof, Json, Proof),
    get_dict(type, Proof, rule).

test(explain_legality_illegal) :-
    once(explain_json(_{kind: "legality", driver: "leclerc", lap: 3}, Json)),
    get_dict(provable, Json, false),
    get_dict(proof, Json, null).

test(explain_strategy) :-
    once(explain_json(_{kind: "strategy",
                        driver: "leclerc",
                        strategy: ["soft", "hard"]}, Json)),
    get_dict(provable, Json, true),
    get_dict(proof, Json, Proof),
    get_dict(type, Proof, rule).

test(explain_strategy_time_private_helpers) :-
    once(explain_json(_{kind: "strategy_time",
                        strategy: ["soft", "hard"]}, Json)),
    get_dict(provable, Json, true),
    get_dict(goal, Json, Goal),
    sub_string(Goal, _, _, _, "strategy_time([soft,hard],1,1419.1)").

test(explain_best_strategy) :-
    once(explain_json(_{kind: "best_strategy", driver: "verstappen"}, Json)),
    get_dict(provable, Json, true),
    get_dict(proof, Json, Proof),
    get_dict(type, Proof, rule).

test(explain_illegal_overtake) :-
    once(explain_json(_{kind: "illegal_overtake",
                        driver: "hamilton",
                        victim: "piastri",
                        lap: 7}, Json)),
    get_dict(provable, Json, true).

test(explain_unknown_driver) :-
    catch(explain_json(_{kind: "penalty", driver: "nobody", lap: 3}, _),
          error(api_error(Code, _), _),
          true),
    Code == not_found.

test(explain_unknown_kind) :-
    catch(explain_json(_{kind: "arbitrary_prolog"}, _),
          error(api_error(Code, _), _),
          true),
    Code == validation_error.

test(explain_invalid_lap) :-
    catch(explain_json(_{kind: "penalty", driver: "leclerc", lap: 99}, _),
          error(api_error(Code, _), _),
          true),
    Code == validation_error.

test(explain_unknown_compound) :-
    catch(explain_json(_{kind: "strategy_time",
                         strategy: ["soft", "banana"]}, _),
          error(api_error(Code, _), _),
          true),
    Code == validation_error.

test(explain_missing_field) :-
    catch(explain_json(_{kind: "penalty", driver: "leclerc"}, _),
          error(api_error(Code, _), _),
          true),
    Code == validation_error.

:- end_tests(api_explain).

:- begin_tests(api_codec).

test(proof_to_json_negation) :-
    once(solve(is_legal_lap(leclerc, 32), Tree)),
    proof_to_json(Tree, Json),
    get_dict(type, Json, rule),
    get_dict(body, Json, Body),
    get_dict(type, Body, negation),
    get_dict(status, Body, not_provable),
    get_dict(reason, Body, all_failed).

:- end_tests(api_codec).
