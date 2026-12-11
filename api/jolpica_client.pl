%% =====================================================================
%% F1 Race Reasoner - Jolpica Catalogue Client
%% =====================================================================
%% Minimal transport for the season catalogue endpoints. Production
%% reads Jolpica-F1 over HTTP; tests point fixture_dir/1 at local JSON
%% responses so no request leaves the process.
%%
%% Jolpica is a shared public service. The client therefore paces
%% outbound requests, honours Retry-After, retries transient 429/5xx
%% responses with exponential backoff and jitter, and exposes the retry
%% delay calculator for tests.
%% =====================================================================

:- module(jolpica_client, [
    get_json/2,
    set_fixture_dir/1,
    clear_fixture_dir/0,
    fixture_dir/1,
    offline_mode/0,
    available_years/1,
    restrict_seasons/2,
    retry_delay_ms/3
]).

:- use_module(library(http/http_open)).
:- use_module(library(http/json)).
:- use_module(library(apply)).
:- use_module(library(random)).
:- use_module(errors).

:- dynamic fixture_dir/1.
:- dynamic offline_snapshot/1.
:- dynamic last_request_time/1.

%% ---------------------------------------------------------------------
%% Public API
%% ---------------------------------------------------------------------

get_json(Path, Json) :-
    ensure_fixture_dir,
    (   fixture_dir(_)
    ->  fixture_json(Path, Json)
    ;   catch(http_json(Path, Json), Error, transport_error(Error))
    ).

%% ensure_fixture_dir is det.
%
%  Honour JOLPICA_FIXTURE_DIR so a deployment can serve a checked-in
%  season snapshot without touching Jolpica. An empty value keeps the
%  live transport, which lets Compose users opt back in with
%  `JOLPICA_FIXTURE_DIR=` without editing the Compose file.
%
ensure_fixture_dir :-
    (   fixture_dir(_)
    ->  true
    ;   env_fixture_dir(Dir)
    ->  set_fixture_dir(Dir),
        assertz(offline_snapshot(true))
    ;   true
    ).

env_fixture_dir(Dir) :-
    catch(getenv('JOLPICA_FIXTURE_DIR', Raw), _, fail),
    Raw \== '',
    Dir = Raw.

set_fixture_dir(Dir) :-
    retractall(fixture_dir(_)),
    retractall(offline_snapshot(_)),
    assertz(fixture_dir(Dir)).

clear_fixture_dir :-
    retractall(fixture_dir(_)),
    retractall(offline_snapshot(_)).

%% offline_mode is semidet.
%
%  True when the fixture directory came from JOLPICA_FIXTURE_DIR, i.e.
%  the API is serving a bounded season snapshot rather than the live
%  catalogue. Programmatic set_fixture_dir/1 calls (tests) are not
%  offline mode, so they keep the full seasons list.
%
offline_mode :-
    offline_snapshot(true).

%% available_years(-Years) is det.
%
%  Seasons present in the snapshot, derived from the per-season calendar
%  files (`2025.json`). Empty when online or when the directory has no
%  season calendars.
%
available_years(Years) :-
    (   offline_mode,
        fixture_dir(Dir)
    ->  atom_concat(Dir, '/*.json', Pattern),
        expand_file_name(Pattern, Files),
        findall(Year,
                ( member(File, Files),
                  file_base_name(File, Base),
                  atom_concat(YearAtom, '.json', Base),
                  atom_number(YearAtom, Year)
                ),
                Found),
        sort(Found, Years)
    ;   Years = []
    ).

%% restrict_seasons(+Online, -Offline) is det.
%
%  In offline mode the seasons selector only offers seasons the
%  snapshot can actually answer, so a demo never lands on a year that
%  has no fixture. An empty snapshot falls back to the full list.
%
restrict_seasons(Seasons, Restricted) :-
    (   offline_mode,
        available_years(Available),
        Available \== []
    ->  include(season_available(Available), Seasons, Filtered),
        (   Filtered == []
        ->  Restricted = Seasons
        ;   Restricted = Filtered
        )
    ;   Restricted = Seasons
    ).

season_available(Available, Year) :-
    memberchk(Year, Available).

%% retry_delay_ms(+Attempt, +RetryAfter, -DelayMs) is det.
%
%  Delay before retry Attempt. RetryAfter is the raw Retry-After header
%  value (seconds, or '' when absent); an HTTP date is ignored. A
%  server-supplied delay is capped by JOLPICA_MAX_RETRY_AFTER_MS, while
%  exponential backoff is capped by JOLPICA_MAX_RETRY_MS. Both receive a
%  small random jitter so concurrent callers do not retry in lockstep.
%
retry_delay_ms(Attempt, RetryAfter, DelayMs) :-
    (   retry_after_ms(RetryAfter, HeaderMs)
    ->  max_retry_after_ms(MaxRetryAfter),
        cap_ms(HeaderMs, MaxRetryAfter, Delay0)
    ;   retry_base_ms(Base),
        max_retry_ms(MaxRetry),
        exponential_ms(Attempt, Base, Exponential),
        cap_ms(Exponential, MaxRetry, Delay0)
    ),
    jitter_ms(Jitter),
    DelayMs is Delay0 + Jitter.

cap_ms(Value, Max, Capped) :-
    (   Value > Max
    ->  Capped = Max
    ;   Capped = Value
    ).

%% ---------------------------------------------------------------------
%% Request pacing and retries
%% ---------------------------------------------------------------------

http_json(Path, Json) :-
    max_attempts(MaxAttempts),
    http_attempt(Path, 1, MaxAttempts, Json).

http_attempt(Path, Attempt, MaxAttempts, Json) :-
    throttle_request,
    catch(http_outcome(Path, Outcome),
          Error,
          Outcome = transport(Error)),
    (   Outcome = ok(Json)
    ->  true
    ;   Outcome = retry(Status, RetryAfter),
        http_retry(Path, Attempt, MaxAttempts, Status, RetryAfter, Json)
    ;   Outcome = transport(Error)
    ->  http_transport_retry(Path, Attempt, MaxAttempts, Error, Json)
    ;   Outcome = error(Status)
    ->  http_error(Status)
    ).

http_retry(Path, Attempt, MaxAttempts, Status, RetryAfter, Json) :-
    (   Attempt < MaxAttempts
    ->  retry_delay_ms(Attempt, RetryAfter, DelayMs),
        sleep_ms(DelayMs),
        NextAttempt is Attempt + 1,
        http_attempt(Path, NextAttempt, MaxAttempts, Json)
    ;   http_error(Status)
    ).

http_transport_retry(Path, Attempt, MaxAttempts, Error, Json) :-
    (   Attempt < MaxAttempts
    ->  retry_delay_ms(Attempt, '', DelayMs),
        sleep_ms(DelayMs),
        NextAttempt is Attempt + 1,
        http_attempt(Path, NextAttempt, MaxAttempts, Json)
    ;   transport_error(Error)
    ).

%% throttle_request is det.
%
%  Serialise the start of outbound requests and enforce a minimum gap
%  between them. The mutex is held while sleeping so queued callers
%  cannot all resume at once.
%
throttle_request :-
    with_mutex(jolpica_throttle, throttle_locked).

throttle_locked :-
    min_request_interval_ms(MinInterval),
    get_time(Now),
    (   last_request_time(Last)
    ->  ElapsedMs is (Now - Last) * 1000,
        WaitMs is MinInterval - ElapsedMs,
        sleep_ms(WaitMs)
    ;   true
    ),
    get_time(Stamp),
    retractall(last_request_time(_)),
    assertz(last_request_time(Stamp)).

http_outcome(Path, Outcome) :-
    base_url(Base),
    atom_concat(Base, Path, URL),
    setup_call_cleanup(
        http_open(
            URL,
            Stream,
            [ status_code(Status),
              timeout(4),
              header(retry_after, RetryAfter),
              request_header('User-Agent'-'F1-RaceReasoner/0.1'),
              request_header(accept-'application/json')
            ]
        ),
        read_outcome(Status, RetryAfter, Stream, Outcome),
        close(Stream)
    ).

read_outcome(Status, _, Stream, ok(Json)) :-
    Status >= 200,
    Status < 300,
    !,
    json_read_dict(Stream, Json, []).
read_outcome(Status, RetryAfter, _, retry(Status, RetryAfter)) :-
    retryable_status(Status),
    !.
read_outcome(Status, _, _, error(Status)).

retryable_status(429).
retryable_status(Status) :-
    Status >= 500,
    Status < 600.

http_error(404) :-
    !,
    api_error(not_found, "No Jolpica-F1 data is available for this request.").
http_error(429) :-
    !,
    api_error(rate_limited,
              "Jolpica-F1 is rate limiting requests; please try again shortly.").
http_error(Status) :-
    format(string(Message),
           "Jolpica-F1 returned HTTP ~w for this request.",
           [Status]),
    api_error(internal_error, Message).

%% ---------------------------------------------------------------------
%% Fixture transport
%% ---------------------------------------------------------------------

fixture_json(Path, Json) :-
    fixture_file(Path, File),
    catch(
        setup_call_cleanup(
            open(File, read, Stream, [encoding(utf8)]),
            json_read_dict(Stream, Json, []),
            close(Stream)
        ),
        Error,
        fixture_error(File, Error)
    ).

fixture_file(Path, File) :-
    fixture_dir(Dir),
    path_text(Path, Text),
    split_string(Text, "?", "", [PathOnly|QueryParts]),
    atom_string(PathAtom, PathOnly),
    atom_concat('/ergast/f1/', Relative, PathAtom),
    directory_file_path(Dir, Relative, Plain),
    (   exists_file(Plain)
    ->  File = Plain
    ;   query_fixture(Relative, QueryParts, QueryRelative),
        directory_file_path(Dir, QueryRelative, QueryFile),
        exists_file(QueryFile)
    ->  File = QueryFile
    ;   File = Plain
    ).

%% query_fixture(+Relative, +QueryParts, -QueryRelative) is semidet.
%
%  Paginated Jolpica reads share one path and differ only in the query
%  string. A snapshot therefore stores offset pages as
%  `results~limit=100_offset=100.json` next to the plain path, and the
%  plain name keeps working for single-page reads.
%
query_fixture(Relative, [Query|_], QueryRelative) :-
    Query \== "",
    file_name_extension(Base, Extension, Relative),
    split_string(Query, "&", "", QuerySegments),
    atomic_list_concat(QuerySegments, '_', Suffix),
    atomic_list_concat([Base, '~', Suffix], Stem),
    file_name_extension(Stem, Extension, QueryRelative).

%% ---------------------------------------------------------------------
%% Transport helpers
%% ---------------------------------------------------------------------

base_url(Base) :-
    (   catch(getenv('JOLPICA_BASE_URL', Raw), _, fail),
        Raw \== ''
    ->  atom_string(Value, Raw)
    ;   Value = 'https://api.jolpi.ca'
    ),
    strip_trailing_slash(Value, Base).

strip_trailing_slash(Value, Stripped) :-
    (   atom_concat(Stripped, '/', Value)
    ->  true
    ;   Stripped = Value
    ).

path_text(Path, Text) :-
    (   atom(Path)
    ->  atom_string(Path, Text)
    ;   string(Path)
    ->  Text = Path
    ;   format(string(Text), "~w", [Path])
    ).

fixture_error(_, error(existence_error(source_sink, _), _)) :-
    !,
    api_error(not_found, "No Jolpica-F1 fixture exists for this request.").
fixture_error(_, Error) :-
    throw(Error).

transport_error(Error) :-
    (   Error = error(api_error(_, _), _)
    ->  throw(Error)
    ;   Error = error(existence_error(source_sink, _), _)
    ->  api_error(internal_error, "Jolpica-F1 could not be reached.")
    ;   api_error(internal_error,
                  "Jolpica-F1 returned an invalid response.")
    ).

%% ---------------------------------------------------------------------
%% Configuration
%% ---------------------------------------------------------------------

max_attempts(Max) :-
    env_nonneg_integer('JOLPICA_MAX_ATTEMPTS', 3, Raw),
    Max is max(Raw, 1).

retry_base_ms(Base) :-
    env_nonneg_integer('JOLPICA_RETRY_BASE_MS', 400, Base).

max_retry_ms(Max) :-
    env_nonneg_integer('JOLPICA_MAX_RETRY_MS', 2000, Max).

max_retry_after_ms(Max) :-
    env_nonneg_integer('JOLPICA_MAX_RETRY_AFTER_MS', 4500, Max).

jitter_ms(Jitter) :-
    env_nonneg_integer('JOLPICA_RETRY_JITTER_MS', 150, Max),
    (   Max > 0
    ->  random_between(0, Max, Jitter)
    ;   Jitter = 0
    ).

min_request_interval_ms(Interval) :-
    env_nonneg_integer('JOLPICA_MIN_REQUEST_INTERVAL_MS', 350, Interval).

exponential_ms(Attempt, Base, Delay) :-
    Exponent is max(Attempt - 1, 0),
    Delay is Base * (1 << Exponent).

retry_after_ms(Raw, Milliseconds) :-
    Raw \== '',
    (   number(Raw)
    ->  Seconds = Raw
    ;   catch(atom_number(Raw, Seconds), _, fail)
    ),
    Seconds >= 0,
    Milliseconds is round(Seconds * 1000).

sleep_ms(Milliseconds) :-
    Milliseconds > 0,
    !,
    Seconds is Milliseconds / 1000,
    sleep(Seconds).
sleep_ms(_).

env_nonneg_integer(Name, Default, Value) :-
    (   catch(getenv(Name, Raw), _, fail),
        Raw \== '',
        catch(atom_number(Raw, Parsed), _, fail),
        integer(Parsed),
        Parsed >= 0
    ->  Value = Parsed
    ;   Value = Default
    ).
