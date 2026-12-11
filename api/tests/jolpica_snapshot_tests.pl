%% =====================================================================
%% F1 Race Reasoner - Offline Snapshot Tests
%% =====================================================================
%% Verifies JOLPICA_FIXTURE_DIR snapshot mode: the seasons list only
%% offers cached years, query-suffixed pages resolve to their own files,
%% and an empty value keeps the live transport.
%% =====================================================================

:- module(jolpica_snapshot_tests, []).

:- use_module(library(plunit)).
:- use_module(library(lists), [last/2]).
:- use_module('../jolpica_client').
:- use_module('../season_catalogue').
:- use_module('../standings_catalogue').
:- use_module('../api_cache').

snapshot_setup :-
    setenv('JOLPICA_FIXTURE_DIR', 'api/fixtures/jolpica'),
    jolpica_client:clear_fixture_dir,
    jolpica_client:ensure_fixture_dir,
    api_cache:reset.

snapshot_cleanup :-
    jolpica_client:clear_fixture_dir,
    unsetenv('JOLPICA_FIXTURE_DIR'),
    api_cache:reset.

:- begin_tests(jolpica_snapshot).

test(offline_seasons_list_only_cached_years,
     [ setup(snapshot_setup),
       cleanup(snapshot_cleanup)
     ]) :-
    season_catalogue:seasons_json(Json),
    get_dict(seasons, Json, Seasons),
    Seasons == [2025].

test(offline_calendar_reads_the_snapshot,
     [ setup(snapshot_setup),
       cleanup(snapshot_cleanup)
     ]) :-
    season_catalogue:calendar_json(2025, Json),
    get_dict(season, Json, 2025),
    get_dict(races, Json, Races),
    length(Races, 24),
    Races = [First|_],
    get_dict(round, First, 1),
    get_dict(raceName, First, "Australian Grand Prix").

test(offset_pages_resolve_to_query_fixtures,
     [ setup(snapshot_setup),
       cleanup(snapshot_cleanup)
     ]) :-
    jolpica_client:fixture_file(
        '/ergast/f1/2025/results.json?limit=100&offset=200',
        File),
    atomic_list_concat(Parts, '/', File),
    last(Parts, 'results~limit=100_offset=200.json').

test(single_page_reads_use_the_plain_path,
     [ setup(snapshot_setup),
       cleanup(snapshot_cleanup)
     ]) :-
    jolpica_client:fixture_file(
        '/ergast/f1/2025/constructors.json?limit=100&offset=0',
        File),
    atomic_list_concat(Parts, '/', File),
    last(Parts, 'constructors.json').

test(unranked_drivers_still_get_a_position,
     [ setup(snapshot_setup),
       cleanup(snapshot_cleanup)
     ]) :-
    standings_catalogue:driver_standings_json(2025, 1, Json),
    get_dict(standings, Json, Standings),
    length(Standings, 20),
    maplist([S, P]>>get_dict(position, S, P), Standings, Positions),
    Positions == [1, 2, 3, 4, 5, 6, 7, 8, 9, 10,
                  11, 12, 13, 14, 15, 16, 17, 18, 19, 20].

test(empty_fixture_dir_keeps_the_live_transport,
     [ setup(setenv('JOLPICA_FIXTURE_DIR', '')),
       cleanup(snapshot_cleanup)
     ]) :-
    \+ jolpica_client:fixture_dir(_),
    jolpica_client:ensure_fixture_dir,
    \+ jolpica_client:fixture_dir(_),
    \+ jolpica_client:offline_mode.

:- end_tests(jolpica_snapshot).
