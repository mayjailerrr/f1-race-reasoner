%% =====================================================================
%% F1 Race Reasoner - Live SQLite Connection
%% =====================================================================
%% Shared connection and query helpers for the live scenario adapter.
%% The cache is written by ingester/ and is read-only from this layer.
%% =====================================================================

:- module(live_db, [
    db_path/1,
    connect/1,
    disconnect/0,
    with_connection/1,
    available/0,
    query/2,
    table_exists/1,
    latest_session_key/1
]).

:- catch(use_module(library(prosqlite)), _, true).

:- dynamic connection/1.
:- thread_local db_section/0.

%  prosqlite keeps one connection per file for the whole process, and an
%  HTTP worker thread can otherwise drive that handle while another thread
%  is inside it, which crashes the C layer. Every open/query/close cycle is
%  therefore serialised; nested calls in the same thread reuse the cycle
%  already in progress through db_section/0.
:- mutex_create(live_db_mutex).

:- meta_predicate with_connection(0).

%% db_path(-Path) is det.
%
%  Resolve the SQLite cache path. INGESTER_DB_PATH is shared with the
%  ingester; LIVE_DB_PATH is a live-specific override. The default is the
%  ingester's default cache location.
%
db_path(Path) :-
    (   env_path('INGESTER_DB_PATH', IngesterPath)
    ->  Path = IngesterPath
    ;   env_path('LIVE_DB_PATH', LivePath)
    ->  Path = LivePath
    ;   Path = 'ingester/cache.db'
    ).

%% connect(+Path) is det.
%
%  Open Path as the live connection. An existing connection is closed
%  first. The extension is not rewritten, so cache.db stays cache.db.
%  The connection is intentionally not closed by this predicate.
%
connect(Path) :-
    disconnect,
    sqlite_connect(Path, live_cache, [ext(''), exists(false)]),
    catch(sqlite_query(live_cache, "PRAGMA busy_timeout = 5000", _), _, true),
    assertz(connection(Path)).

%% disconnect is det.
%
%  Close the live connection if one is open. Safe to call repeatedly.
%
disconnect :-
    (   connection(_)
    ->  catch(sqlite_disconnect(live_cache), _, true),
        retractall(connection(_))
    ;   true
    ).

%% with_connection(:Goal) is semidet.
%
%  Run Goal with the live connection open. If none exists, open the
%  configured cache and close it again after Goal. A missing file fails
%  instead of creating an empty database. Nested calls reuse the
%  connection opened by the outermost call in the same thread. The goal
%  keeps the lock across backtracking, so nondeterministic queries remain
%  complete.
%
with_connection(Goal) :-
    (   db_section
    ->  call(Goal)
    ;   setup_call_cleanup(
            ( mutex_lock(live_db_mutex), assertz(db_section) ),
            with_connection_locked(Goal),
            ( retractall(db_section), mutex_unlock(live_db_mutex) )
        )
    ).

%% The connection check happens inside the lock, so it cannot race with
%% another thread that is closing the same shared handle.
with_connection_locked(Goal) :-
    (   connection(_)
    ->  call(Goal)
    ;   open_configured_connection,
        setup_call_cleanup(true, call(Goal), disconnect)
    ).

%% available is semidet.
%
%  True when a connection is open or the configured cache file exists.
%
available :-
    connection(_),
    !.
available :-
    db_path(Path),
    (   Path == ':memory:'
    ->  true
    ;   exists_file(Path)
    ).

%% query(+Sql, -Row) is nondet.
%
%  Run Sql on the shared connection and yield each row as row(...).
%
query(Sql, Row) :-
    with_connection(query_db(Sql, Row)).

query_db(Sql, Row) :-
    sqlite_query(live_cache, Sql, Row0),
    Row0 = Row.

%% table_exists(+Table) is semidet.
%
%  True when the SQLite schema contains Table.
%
table_exists(Table) :-
    format(atom(Sql),
           "SELECT name FROM sqlite_master WHERE type = 'table' AND name = '~w'",
           [Table]),
    query(Sql, row(Table)).

%% latest_session_key(-SessionKey) is semidet.
%
%  Select the most recent session in the cache. The ingester may hold
%  more than one session, so the live adapter always reads one session.
%
latest_session_key(SessionKey) :-
    once(query(
        "SELECT session_key FROM session ORDER BY date_start DESC, session_key DESC LIMIT 1",
        row(SessionKey))).

open_configured_connection :-
    db_path(Path),
    (   Path == ':memory:'
    ->  true
    ;   exists_file(Path)
    ),
    connect(Path).

env_path(Name, Path) :-
    catch(getenv(Name, Value), _, fail),
    Value \== '',
    Path = Value.
