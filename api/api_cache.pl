%% =====================================================================
%% F1 Race Reasoner - API Response Cache
%% =====================================================================
%% Shared in-memory LRU cache for Jolpica-backed API views. Entries are
%% keyed by caller-supplied atoms and expire after a configurable TTL.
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
cached(Key, Goal, Value) :-
    (   cache_get(Key, Cached)
    ->  Value = Cached
    ;   once(call(Goal)),
        cache_put(Key, Value)
    ).

reset :-
    with_mutex(api_cache,
               retractall(cache_entry(_, _, _, _))).

%% ---------------------------------------------------------------------
%% LRU internals
%% ---------------------------------------------------------------------

cache_get(Key, Value) :-
    with_mutex(api_cache,
               cache_get_locked(Key, Value)).

cache_get_locked(Key, Value) :-
    retract(cache_entry(Key, Created, _, Cached)),
    !,
    get_time(Now),
    cache_ttl(Ttl),
    (   Now - Created =< Ttl
    ->  assertz(cache_entry(Key, Created, Now, Cached)),
        Value = Cached
    ;   fail
    ).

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

env_integer(Name, Default, Value) :-
    (   catch(getenv(Name, Raw), _, fail),
        Raw \== '',
        catch(atom_number(Raw, Parsed), _, fail),
        integer(Parsed),
        Parsed >= 0
    ->  Value = Parsed
    ;   Value = Default
    ).
