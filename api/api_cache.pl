%% =====================================================================
%% F1 Race Reasoner - API Response Cache
%% =====================================================================
%% Shared in-memory LRU cache for Jolpica-backed API views. Entries are
%% keyed by caller-supplied atoms and expire after a configurable TTL.
%%
%% Jolpica is a shared public service, so the cache also protects it:
%% concurrent misses on the same key are coalesced into one upstream
%% request, and a failed refresh falls back to the last known value
%% instead of failing the endpoint. Stale values are reused for a short
%% grace period before the cache tries the upstream again.
%% =====================================================================

:- module(api_cache, [
    cached/3,
    reset/0
]).

:- meta_predicate cached(+, 0, -).

:- dynamic cache_entry/4.

%% cached(+Key, :Goal, -Value) is semidet.
%
%  Return the cached value for Key, or call Goal once and cache its
%  first successful value. Goal failures are not cached.
%
%  If Goal throws while an expired entry exists, the expired value is
%  served and kept fresh for CATALOGUE_STALE_RETRY_SECONDS (default
%  60) so a rate-limited or unreachable Jolpica does not empty the API.
%
cached(Key, Goal, Value) :-
    (   cache_lookup(Key, Value)
    ->  true
    ;   coalesced_fetch(Key, Goal, Value)
    ).

reset :-
    with_mutex(api_cache,
               retractall(cache_entry(_, _, _, _))).

%% ---------------------------------------------------------------------
%% Fetch coalescing
%% ---------------------------------------------------------------------
%% A per-key mutex serialises misses. Waiters block on the mutex and,
%% once inside, re-check the cache before issuing their own request. The
%% mutex is held across the network call on purpose: that is what turns
%% N concurrent page loads into a single Jolpica request.
%% ---------------------------------------------------------------------

coalesced_fetch(Key, Goal, Value) :-
    atom_concat(api_cache_fetch_, Key, Mutex),
    with_mutex(Mutex,
               (   cache_lookup(Key, Value)
               ->  true
               ;   fetch_and_store(Key, Goal, Value)
               )).

fetch_and_store(Key, Goal, Value) :-
    catch(once(call(Goal)) -> cache_put(Key, Value),
          Error,
          stale_value_or_error(Key, Error, Value)).

stale_value_or_error(Key, Error, Value) :-
    (   serve_stale(Key, Value)
    ->  true
    ;   throw(Error)
    ).

%% ---------------------------------------------------------------------
%% LRU internals
%% ---------------------------------------------------------------------

cache_lookup(Key, Value) :-
    with_mutex(api_cache,
               cache_lookup_locked(Key, Value)).

cache_lookup_locked(Key, Value) :-
    retract(cache_entry(Key, Created, _, Cached)),
    !,
    get_time(Now),
    cache_ttl(Ttl),
    (   Now - Created =< Ttl
    ->  Value = Cached,
        % Keep even the expired entry: it is the stale fallback and its
        % last-used stamp must stay current for LRU trimming.
        assertz(cache_entry(Key, Created, Now, Cached))
    ;   assertz(cache_entry(Key, Created, Now, Cached)),
        fail
    ).

serve_stale(Key, Value) :-
    with_mutex(api_cache,
               serve_stale_locked(Key, Value)).

serve_stale_locked(Key, Value) :-
    retract(cache_entry(Key, Created, _, Cached)),
    !,
    get_time(Now),
    cache_ttl(Ttl),
    stale_retry_seconds(Grace),
    StaleCreated is Now - Ttl + min(Grace, Ttl),
    Refreshed is max(Created, StaleCreated),
    assertz(cache_entry(Key, Refreshed, Now, Cached)),
    Value = Cached.

cache_put(Key, Value) :-
    with_mutex(api_cache,
               (   retractall(cache_entry(Key, _, _, _)),
                   get_time(Now),
                   assertz(cache_entry(Key, Now, Now, Value)),
                   trim_cache
               )).

trim_cache :-
    cache_max_entries(Max),
    findall(LastUsed-Key,
            cache_entry(Key, _, LastUsed, _),
            Entries),
    length(Entries, Count),
    (   Count > Max
    ->  sort(Entries, Sorted),
        Excess is Count - Max,
        remove_oldest(Excess, Sorted)
    ;   true
    ).

remove_oldest(Excess, Sorted) :-
    length(Oldest, Excess),
    append(Oldest, _, Sorted),
    forall(member(_-Key, Oldest),
           retract(cache_entry(Key, _, _, _))).

cache_ttl(Ttl) :-
    env_integer('CATALOGUE_CACHE_TTL_SECONDS', 3600, Ttl).

cache_max_entries(Max) :-
    env_integer('CATALOGUE_CACHE_MAX_ENTRIES', 64, Max).

stale_retry_seconds(Seconds) :-
    env_integer('CATALOGUE_STALE_RETRY_SECONDS', 60, Seconds).

env_integer(Name, Default, Value) :-
    (   catch(getenv(Name, Raw), _, fail),
        Raw \== '',
        catch(atom_number(Raw, Parsed), _, fail),
        integer(Parsed),
        Parsed >= 0
    ->  Value = Parsed
    ;   Value = Default
    ).
