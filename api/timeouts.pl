%% =====================================================================
%% F1 Race Reasoner - API Timeouts
%% =====================================================================
%% Single place to tune the request budget for the HTTP adapter.
%% =====================================================================

:- module(timeouts, [
    with_api_timeout/1,
    with_timeout/2
]).

:- meta_predicate with_api_timeout(0).
:- meta_predicate with_timeout(+, 0).

:- use_module(library(time)).
:- use_module(errors).

%% with_api_timeout(:Goal) is semidet.
%
%  Run Goal with a ten-second wall-clock budget. The budget is larger
%  than the legacy five seconds because Jolpica transport retries may
%  legitimately spend a couple of seconds backing off. If the budget is
%  exhausted, throw api_error(timeout, Message).
%
with_api_timeout(Goal) :-
    with_limit(10, Goal, "Request timed out after 10 seconds.").

%% with_timeout(+Seconds, :Goal) is semidet.
%
%  Legacy configurable variant retained for compatibility.
%
with_timeout(Seconds, Goal) :-
    with_limit(Seconds, Goal, "Request timed out.").

with_limit(Seconds, Goal, Message) :-
    catch(call_with_time_limit(Seconds, Goal),
          Error,
          handle_timeout(Error, Message)).

handle_timeout(Error, Message) :-
    (   Error == time_limit_exceeded
    ;   Error = error(time_limit_exceeded, _)
    ),
    !,
    api_error(timeout, Message).
handle_timeout(Error, _) :-
    throw(Error).
