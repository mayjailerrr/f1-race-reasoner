%% =====================================================================
%% F1 Race Reasoner - JSON Codec
%% =====================================================================
%% Converts the domain terms consumed by the API (proof trees, events,
%% illegal actions and strategies) into dicts that json_write_dict/3
%% can serialize directly.
%% =====================================================================

:- module(json_codec, [
    proof_to_json/2,
    event_to_json/2,
    action_to_json/2,
    strategy_to_json/4,
    goal_text/2
]).

%% proof_to_json(+Tree, -Json) is det.
%
%  Json is a JSON-friendly representation of a proof tree produced by
%  explanation:solve/2. Goal terms are rendered as text so the client
%  never receives raw Prolog variables or operators.
%
proof_to_json(true, _{type: true}) :- !.
proof_to_json(proof(Goal, fact), Json) :-
    !,
    goal_text(Goal, Text),
    Json = _{type: fact, goal: Text}.
proof_to_json(proof(Goal, builtin), Json) :-
    !,
    goal_text(Goal, Text),
    Json = _{type: builtin, goal: Text}.
proof_to_json(proof(Goal, rule(Body)), Json) :-
    !,
    goal_text(Goal, Text),
    proof_to_json(Body, BodyJson),
    Json = _{type: rule, goal: Text, body: BodyJson}.
proof_to_json(proof((A, B), conj(PA, PB)), Json) :-
    !,
    goal_text(A, TextA),
    goal_text(B, TextB),
    proof_to_json(PA, JsonA),
    proof_to_json(PB, JsonB),
    Json = _{type: conjunction,
             left: TextA,
             right: TextB,
             leftProof: JsonA,
             rightProof: JsonB}.
proof_to_json(proof(\+ G, not_provable(G)), Json) :-
    !,
    goal_text(G, Text),
    Json = _{type: negation, goal: Text, status: not_provable}.
proof_to_json(Tree, Json) :-
    goal_text(Tree, Text),
    Json = _{type: unknown, term: Text}.

%% event_to_json(+Event, -Json) is det.
%
%  Event is a base_scenario:event/4 term.
%
event_to_json(event(Lap, Type, Driver, Details), Json) :-
    goal_text(Details, DetailsText),
    Json = _{lap: Lap, type: Type, driver: Driver, details: DetailsText}.

%% action_to_json(+Reason, -Json) is det.
%
%  Reason is an illegal_action/3 reason.
%
action_to_json(track_limits, _{type: track_limits}) :- !.
action_to_json(unsafe_release, _{type: unsafe_release}) :- !.
action_to_json(illegal_overtake(Victim),
               _{type: illegal_overtake, victim: Victim}) :- !.

%% strategy_to_json(+Strategy, +PitStops, +TotalTime, -Json) is det.
%
strategy_to_json(Strategy, PitStops, TotalTime, Json) :-
    Json = _{strategy: Strategy, pitStops: PitStops, totalTime: TotalTime}.

%% goal_text(+Term, -Text) is det.
%
%  Render a term as a stable string. Variables are numbered before
%  printing so the output does not depend on internal variable ids.
%
goal_text(Term, Text) :-
    copy_term(Term, Copy),
    numbervars(Copy, 0, _),
    with_output_to(string(Text),
                   write_term(Copy, [quoted(true), numbervars(true)])).
