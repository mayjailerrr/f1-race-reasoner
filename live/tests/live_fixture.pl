%% =====================================================================
%% F1 Race Reasoner - Live Test Fixture
%% =====================================================================
%% Builds an in-memory SQLite cache with the subset of the ingester
%% schema used by the live adapter. No network; a temporary working
%% directory absorbs prosqlite's ':memory:' file handling.
%% =====================================================================

:- module(live_fixture, [
    setup_live_db/0,
    teardown_live_db/0
]).

:- use_module(library(lists), [member/2]).
:- use_module('../../live/live_db').

:- dynamic fixture_dir/1.

setup_live_db :-
    tmp_file(live_cache_dir, Directory0),
    catch(delete_file(Directory0), _, true),
    make_directory(Directory0),
    working_directory(OldDirectory, Directory0),
    live_db:connect(':memory:'),
    working_directory(_, OldDirectory),
    directory_file_path(Directory0, ':memory:', MemoryFile),
    catch(delete_file(MemoryFile), _, true),
    assertz(fixture_dir(Directory0)),
    create_schema,
    seed_data.

teardown_live_db :-
    live_db:disconnect,
    (   retract(fixture_dir(Directory))
    ->  catch(delete_directory(Directory), _, true)
    ;   true
    ).

create_schema :-
    schema_sql(Sqls),
    forall(member(Sql, Sqls), live_db:query(Sql, _)).

schema_sql([
    'CREATE TABLE session (session_key INTEGER PRIMARY KEY, meeting_key INTEGER, year INTEGER, round INTEGER, track_source TEXT, session_name TEXT, session_type TEXT, country_name TEXT, location TEXT, circuit_short_name TEXT, date_start TEXT, date_end TEXT, is_cancelled INTEGER, source TEXT, updated_at TEXT)',
    'CREATE TABLE driver (session_key INTEGER NOT NULL, driver_number INTEGER NOT NULL, meeting_key INTEGER, broadcast_name TEXT, full_name TEXT, name_acronym TEXT, team_name TEXT, team_colour TEXT, first_name TEXT, last_name TEXT, headshot_url TEXT, country_code TEXT, updated_at TEXT, PRIMARY KEY (session_key, driver_number))',
    'CREATE TABLE compound (code TEXT PRIMARY KEY, display_name TEXT, is_wet INTEGER, sort_order INTEGER, updated_at TEXT)',
    'CREATE TABLE lap (session_key INTEGER NOT NULL, driver_number INTEGER NOT NULL, lap_number INTEGER NOT NULL, meeting_key INTEGER, date_start TEXT, lap_duration REAL, duration_sector_1 REAL, duration_sector_2 REAL, duration_sector_3 REAL, i1_speed REAL, i2_speed REAL, st_speed REAL, is_pit_out_lap INTEGER, segments_sector_1 TEXT, segments_sector_2 TEXT, segments_sector_3 TEXT, updated_at TEXT, PRIMARY KEY (session_key, driver_number, lap_number))',
    'CREATE TABLE stint (session_key INTEGER NOT NULL, driver_number INTEGER NOT NULL, stint_number INTEGER NOT NULL, meeting_key INTEGER, lap_start INTEGER, lap_end INTEGER, compound TEXT, tyre_age_at_start INTEGER, updated_at TEXT, PRIMARY KEY (session_key, driver_number, stint_number))',
    'CREATE TABLE "position" (session_key INTEGER NOT NULL, driver_number INTEGER NOT NULL, date TEXT NOT NULL, meeting_key INTEGER, position INTEGER, updated_at TEXT, PRIMARY KEY (session_key, driver_number, date))',
    'CREATE TABLE event (event_key TEXT PRIMARY KEY, session_key INTEGER NOT NULL, meeting_key INTEGER, date TEXT, driver_number INTEGER, lap_number INTEGER, category TEXT, flag TEXT, scope TEXT, sector INTEGER, qualifying_phase INTEGER, message TEXT, updated_at TEXT)',
    'CREATE TABLE track_sample (session_key INTEGER NOT NULL, driver_number INTEGER NOT NULL, date TEXT NOT NULL, lap_number INTEGER, progress REAL, PRIMARY KEY (session_key, driver_number, date))',
    'CREATE TABLE interval (session_key INTEGER NOT NULL, driver_number INTEGER NOT NULL, date TEXT NOT NULL, gap_to_leader REAL, interval REAL, PRIMARY KEY (session_key, driver_number, date))',
    'CREATE TABLE weather (session_key INTEGER NOT NULL, date TEXT NOT NULL, air_temp REAL, track_temp REAL, rainfall INTEGER, humidity REAL, wind_speed REAL, wind_direction REAL, PRIMARY KEY (session_key, date))',
    'CREATE TABLE track (session_key INTEGER PRIMARY KEY, path_json TEXT, view_box TEXT, source TEXT)',
    'CREATE TABLE replay_control (key TEXT PRIMARY KEY, value TEXT NOT NULL, updated_at TEXT NOT NULL)'
]).

seed_data :-
    seed_sql(Sqls),
    forall(member(Sql, Sqls), live_db:query(Sql, _)).

seed_sql([
    'INSERT INTO session (session_key, meeting_key, year, round, track_source, session_name, session_type, country_name, location, circuit_short_name, date_start, date_end, is_cancelled, source, updated_at) VALUES (9001, 101, 2024, 2, "synthetic", "Race", "Race", "Testland", "Test City", "Test Circuit", "2024-01-02T13:00:00+00:00", "2024-01-02T15:00:00+00:00", 0, "fixture", "2024-01-02T13:00:00+00:00")',
    'INSERT INTO driver (session_key, driver_number, full_name, name_acronym, team_name, last_name) VALUES (9001, 16, "Charles Leclerc", "LEC", "Ferrari", "Leclerc")',
    'INSERT INTO driver (session_key, driver_number, full_name, name_acronym, team_name, last_name) VALUES (9001, 4, "Lando Norris", "NOR", "McLaren", "Norris")',
    'INSERT INTO driver (session_key, driver_number, full_name, name_acronym, team_name, last_name) VALUES (9001, 55, "Carlos Sainz", "SAI", "Ferrari", "Sainz")',
    'INSERT INTO compound (code, display_name, is_wet, sort_order) VALUES ("soft", "Soft", 0, 1)',
    'INSERT INTO compound (code, display_name, is_wet, sort_order) VALUES ("medium", "Medium", 0, 2)',
    'INSERT INTO compound (code, display_name, is_wet, sort_order) VALUES ("hard", "Hard", 0, 3)',
    'INSERT INTO lap (session_key, driver_number, lap_number, date_start, lap_duration) VALUES (9001, 16, 1, "2024-01-02T13:00:00+00:00", 90.5)',
    'INSERT INTO lap (session_key, driver_number, lap_number, date_start, lap_duration) VALUES (9001, 16, 2, "2024-01-02T13:01:30.500Z", 90.8)',
    'INSERT INTO lap (session_key, driver_number, lap_number, date_start, lap_duration) VALUES (9001, 16, 3, "2024-01-02T13:03:01.300Z", 91.0)',
    'INSERT INTO lap (session_key, driver_number, lap_number, date_start, lap_duration) VALUES (9001, 4, 1, "2024-01-02T13:00:00+00:00", 91.5)',
    'INSERT INTO lap (session_key, driver_number, lap_number, date_start, lap_duration) VALUES (9001, 55, 1, "2024-01-02T13:00:00+00:00", 91.8)',
    'INSERT INTO lap (session_key, driver_number, lap_number, date_start, lap_duration) VALUES (9001, 55, 2, "2024-01-02T13:01:31.800Z", 92.0)',
    'INSERT INTO stint (session_key, driver_number, stint_number, lap_start, lap_end, compound) VALUES (9001, 16, 1, 1, 2, "soft")',
    'INSERT INTO stint (session_key, driver_number, stint_number, lap_start, lap_end, compound) VALUES (9001, 16, 2, 3, 15, "medium")',
    'INSERT INTO stint (session_key, driver_number, stint_number, lap_start, lap_end, compound) VALUES (9001, 4, 1, 1, 15, "soft")',
    'INSERT INTO stint (session_key, driver_number, stint_number, lap_start, lap_end, compound) VALUES (9001, 55, 1, 1, 2, "medium")',
    'INSERT INTO stint (session_key, driver_number, stint_number, lap_start, lap_end, compound) VALUES (9001, 55, 2, 3, 15, "soft")',
    'INSERT INTO event (event_key, session_key, driver_number, lap_number, category, flag, scope, sector, message) VALUES ("e1", 9001, 16, 3, "RaceControl", NULL, "Driver", 4, "TRACK LIMITS AT TURN 4")',
    'INSERT INTO event (event_key, session_key, driver_number, lap_number, category, flag, scope, sector, message) VALUES ("e2", 9001, 55, 2, "RaceControl", NULL, "Driver", NULL, "UNSAFE RELEASE")',
    'INSERT INTO event (event_key, session_key, driver_number, lap_number, category, flag, scope, sector, message) VALUES ("e3", 9001, 4, 3, "RaceControl", NULL, "Driver", NULL, "OVERTAKE")',
    'INSERT INTO event (event_key, session_key, driver_number, lap_number, category, flag, scope, sector, message) VALUES ("e4", 9001, NULL, 3, "SafetyCar", NULL, "Track", NULL, "SAFETY CAR DEPLOYED")',
    'INSERT INTO event (event_key, session_key, driver_number, lap_number, category, flag, scope, sector, message) VALUES ("e5", 9001, NULL, 2, "SafetyCar", NULL, "Track", NULL, "VIRTUAL SAFETY CAR DEPLOYED")',
    'INSERT INTO event (event_key, session_key, driver_number, lap_number, category, flag, scope, sector, message) VALUES ("e6", 9001, 4, 1, "RaceControl", NULL, "Driver", NULL, "BLUE FLAG IGNORED")',
    'INSERT INTO event (event_key, session_key, driver_number, lap_number, category, flag, scope, sector, message) VALUES ("e7", 9001, 16, 2, "RaceControl", NULL, "Driver", NULL, "VSC DELTA 0.8")',
    'INSERT INTO event (event_key, session_key, driver_number, lap_number, category, flag, scope, sector, message) VALUES ("e8", 9001, 55, 1, "RaceControl", NULL, "Driver", NULL, "UNDER INVESTIGATION")',
    'INSERT INTO event (event_key, session_key, driver_number, lap_number, category, flag, scope, sector, message) VALUES ("e9", 9001, NULL, 1, "Flag", "YELLOW", "Track", NULL, "YELLOW FLAG IN SECTOR 2")'
]).
