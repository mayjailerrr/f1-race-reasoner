%% =====================================================================
%% F1 Race Reasoner - API Cache Tests
%% =====================================================================
%% Unit tests for the Jolpica protection layer: LRU reuse, stale
%% fallback when the upstream fails, request coalescing and the retry
%% delay calculator. No request leaves the process.
%% =====================================================================

:- module(api_cache_tests, []).

:- use_module(library(plunit)).
:- use_module(library(thread)).
:- use_module('../api_cache').
:- use_module('../jolpica_client').

:- dynamic call_count/1.

:- begin_tests(api_cache).

%% ---------------------------------------------------------------------
%% Cache behaviour
%% ---------------------------------------------------------------------

test(fresh_entry_avoids_a_second_fetch, [cleanup(clean_cache)]) :-
    api_cache:cached(fresh_key,
                     api_cache_tests:counted_value(first, First), First),
    api_cache:cached(fresh_key,
                     api_cache_tests:counted_value(second, Second), Second),
    First == first,
    Second == first,
    call_count(1).

test(expired_entry_falls_back_to_stale_value, [cleanup(clean_cache)]) :-
    setenv('CATALOGUE_CACHE_TTL_SECONDS', '1'),
    api_cache:cached(stale_key,
                     api_cache_tests:counted_value(catalogue, Value), Value),
    expire_entry(stale_key),
    api_cache:cached(stale_key, api_cache_tests:failing_goal(Stale), Stale),
    Stale == catalogue,
    call_count(2).

test(stale_fallback_is_served_within_the_grace_window,
     [cleanup(clean_cache)]) :-
    setenv('CATALOGUE_CACHE_TTL_SECONDS', '1'),
    api_cache:cached(stale_key,
                     api_cache_tests:counted_value(catalogue, Value), Value),
    expire_entry(stale_key),
    api_cache:cached(stale_key, api_cache_tests:failing_goal(_), _),
    api_cache:cached(stale_key, api_cache_tests:failing_goal(Second), Second),
    Second == catalogue,
    call_count(2).

test(failed_fetch_without_entry_propagates, [cleanup(clean_cache)]) :-
    catch(api_cache:cached(missing_key,
                           api_cache_tests:failing_goal(_), _),
          error(upstream_down, _),
          true),
    call_count(1).

test(concurrent_misses_share_one_fetch, [cleanup(clean_cache)]) :-
    findall(cache_read, between(1, 5, _), Goals),
    concurrent(5, Goals, []),
    call_count(1).

test(lru_evicts_the_least_recently_used_entry, [cleanup(clean_cache)]) :-
    setenv('CATALOGUE_CACHE_MAX_ENTRIES', '2'),
    api_cache:cached(first_key,
                     api_cache_tests:counted_value(one, _), _),
    api_cache:cached(second_key,
                     api_cache_tests:counted_value(two, _), _),
    api_cache:cached(third_key,
                     api_cache_tests:counted_value(three, _), _),
    \+ api_cache:cache_entry(first_key, _, _, _),
    api_cache:cache_entry(second_key, _, _, _),
    api_cache:cache_entry(third_key, _, _, _).

%% ---------------------------------------------------------------------
%% Retry delays
%% ---------------------------------------------------------------------

test(retry_after_seconds_are_honoured, [cleanup(clean_cache)]) :-
    unsetenv('JOLPICA_RETRY_JITTER_MS'),
    retry_delay_ms(1, '2', Delay),
    Delay >= 2000,
    Delay < 2300.

test(retry_after_is_capped, [cleanup(clean_cache)]) :-
    setenv('JOLPICA_MAX_RETRY_AFTER_MS', '10'),
    retry_delay_ms(1, '120', Delay),
    Delay < 1000.

test(backoff_grows_exponentially_without_a_retry_after,
     [cleanup(clean_cache)]) :-
    setenv('JOLPICA_RETRY_JITTER_MS', '0'),
    setenv('JOLPICA_RETRY_BASE_MS', '100'),
    setenv('JOLPICA_MAX_RETRY_MS', '2000'),
    retry_delay_ms(1, '', First),
    retry_delay_ms(2, '', Second),
    retry_delay_ms(3, '', Third),
    retry_delay_ms(8, '', Capped),
    First =:= 100,
    Second =:= 200,
    Third =:= 400,
    Capped =:= 2000.

test(unparsable_retry_after_falls_back_to_backoff,
     [cleanup(clean_cache)]) :-
    setenv('JOLPICA_RETRY_JITTER_MS', '0'),
    setenv('JOLPICA_RETRY_BASE_MS', '100'),
    retry_delay_ms(1, 'Wed, 21 Oct 2015 07:28:00 GMT', Delay),
    Delay =:= 100.

test(sleep_accepts_integer_milliseconds, [cleanup(clean_cache)]) :-
    get_time(Start),
    jolpica_client:sleep_ms(20),
    get_time(End),
    Elapsed is End - Start,
    Elapsed >= 0.01.

test(no_sleep_for_zero_or_negative_milliseconds, [cleanup(clean_cache)]) :-
    jolpica_client:sleep_ms(0),
    jolpica_client:sleep_ms(-5).

:- end_tests(api_cache).

%% ---------------------------------------------------------------------
%% Helpers
%% ---------------------------------------------------------------------

counted_value(Tag, Value) :-
    count_call,
    Value = Tag.

failing_goal(_) :-
    count_call,
    throw(error(upstream_down, _)).

cache_read :-
    api_cache:cached(coalesced_key,
                     api_cache_tests:slow_value(shared, Shared), Shared),
    Shared == shared.

slow_value(Tag, Value) :-
    count_call,
    sleep(0.05),
    Value = Tag.

count_call :-
    with_mutex(api_cache_test_counter, count_call_locked).

count_call_locked :-
    (   retract(call_count(Count0))
    ->  Count is Count0 + 1
    ;   Count = 1
    ),
    assertz(call_count(Count)).

expire_entry(Key) :-
    api_cache:retract(cache_entry(Key, _, LastUsed, Value)),
    assertz(api_cache:cache_entry(Key, 0.0, LastUsed, Value)).

clean_cache :-
    api_cache:reset,
    retractall(call_count(_)),
    unsetenv('CATALOGUE_CACHE_TTL_SECONDS'),
    unsetenv('CATALOGUE_CACHE_MAX_ENTRIES'),
    unsetenv('CATALOGUE_STALE_RETRY_SECONDS'),
    unsetenv('JOLPICA_MAX_RETRY_AFTER_MS'),
    unsetenv('JOLPICA_MAX_RETRY_MS'),
    unsetenv('JOLPICA_RETRY_BASE_MS'),
    unsetenv('JOLPICA_RETRY_JITTER_MS').
