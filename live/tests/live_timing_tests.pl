:- module(live_timing_tests, []).

:- use_module(library(plunit)).
:- use_module(library(lists), [last/2]).
:- use_module('../live_db').
:- use_module('../live_timing').
:- use_module('live_fixture').

:- begin_tests(live_timing,
               [ setup(live_fixture:setup_live_db),
                 cleanup(live_fixture:teardown_live_db)
               ]).

test(scoped_session_uses_stored_round) :-
    reset_fixture_state,
    live_timing:session_for_scope(scope(2024, 2), Session),
    get_dict(sessionKey, Session, 9001),
    get_dict(round, Session, 2),
    get_dict(trackSource, Session, synthetic).

test(scoped_session_falls_back_to_calendar_order) :-
    reset_fixture_state,
    live_db:query(
        "INSERT INTO session (session_key, meeting_key, year, round, track_source, session_name, session_type, country_name, location, circuit_short_name, date_start, date_end, is_cancelled, source, updated_at) VALUES (8998, 100, 2024, NULL, NULL, 'Race', 'Race', 'Testland', 'Test City', 'Test Circuit', '2024-01-01T13:00:00+00:00', '2024-01-01T15:00:00+00:00', 0, 'fixture', '2024-01-01T13:00:00+00:00')",
        _),
    live_timing:session_for_scope(scope(2024, 1), First),
    get_dict(sessionKey, First, 8998),
    get_dict(round, First, null),
    live_timing:session_for_scope(scope(2024, 2), Second),
    get_dict(sessionKey, Second, 9001),
    \+ live_timing:session_for_scope(scope(2024, 3), _).

test(track_board_reads_captured_geometry) :-
    reset_fixture_state,
    live_db:query(
        "INSERT INTO track (session_key, path_json, view_box, source) VALUES (9001, '[{\"x\":0,\"y\":0},{\"x\":10,\"y\":20},{\"x\":0,\"y\":0}]', '0 0 1000 700', 'real')",
        _),
    live_timing:track_board(Track),
    Track \== null,
    get_dict(source, Track, real),
    get_dict(viewBox, Track, '0 0 1000 700'),
    get_dict(path, Track, [First, Second, Third]),
    get_dict(x, First, 0),
    get_dict(y, First, 0),
    get_dict(x, Second, 10),
    get_dict(y, Second, 20),
    get_dict(x, Third, 0),
    get_dict(y, Third, 0).

test(track_board_is_null_without_geometry) :-
    reset_fixture_state,
    live_timing:track_board(Track),
    Track == null.

test(intervals_return_latest_row_per_driver) :-
    reset_fixture_state,
    live_db:query(
        "INSERT INTO interval (session_key, driver_number, date, gap_to_leader, interval) VALUES (9001, 4, '2024-01-02T13:05:00+00:00', 0.0, 0.0)",
        _),
    live_db:query(
        "INSERT INTO interval (session_key, driver_number, date, gap_to_leader, interval) VALUES (9001, 4, '2024-01-02T13:06:00+00:00', 0.5, 0.5)",
        _),
    live_db:query(
        "INSERT INTO interval (session_key, driver_number, date, gap_to_leader, interval) VALUES (9001, 16, '2024-01-02T13:05:00+00:00', NULL, NULL)",
        _),
    live_timing:intervals(Intervals),
    Intervals = [First, Second],
    get_dict(driverNumber, First, 4),
    get_dict(date, First, '2024-01-02T13:06:00+00:00'),
    get_dict(gapToLeader, First, 0.5),
    get_dict(interval, First, 0.5),
    get_dict(driverNumber, Second, 16),
    get_dict(gapToLeader, Second, null),
    get_dict(interval, Second, null).

test(weather_timeline_is_chronological) :-
    reset_fixture_state,
    live_db:query(
        "INSERT INTO weather (session_key, date, air_temp, track_temp, rainfall, humidity, wind_speed, wind_direction) VALUES (9001, '2024-01-02T13:10:00+00:00', 22.0, 30.0, 1, 80.0, 3.5, 180.0)",
        _),
    live_db:query(
        "INSERT INTO weather (session_key, date, air_temp, track_temp, rainfall, humidity, wind_speed, wind_direction) VALUES (9001, '2024-01-02T13:00:00+00:00', 20.0, 28.0, 0, 60.0, 1.5, 90.0)",
        _),
    live_timing:weather_timeline(Rows),
    Rows = [First, Second],
    get_dict(date, First, '2024-01-02T13:00:00+00:00'),
    get_dict(airTemp, First, 20.0),
    get_dict(trackTemp, First, 28.0),
    get_dict(rainfall, First, 0),
    get_dict(humidity, First, 60.0),
    get_dict(windSpeed, First, 1.5),
    get_dict(windDirection, First, 90.0),
    get_dict(date, Second, '2024-01-02T13:10:00+00:00'),
    get_dict(rainfall, Second, 1).

test(clock_covers_v2_tables) :-
    reset_fixture_state,
    live_db:query("UPDATE session SET date_end = NULL WHERE session_key = 9001", _),
    live_timing:current_clock(Initial),
    Initial =:= 272300,
    live_db:query(
        "INSERT INTO track_sample (session_key, driver_number, date, lap_number, progress) VALUES (9001, 16, '2024-01-02T13:06:00+00:00', 3, 0.5)",
        _),
    live_timing:current_clock(AfterTrackSample),
    AfterTrackSample =:= 360000,
    live_db:query(
        "INSERT INTO interval (session_key, driver_number, date, gap_to_leader, interval) VALUES (9001, 16, '2024-01-02T13:07:00+00:00', 0.0, 0.0)",
        _),
    live_timing:current_clock(AfterInterval),
    AfterInterval =:= 420000,
    live_db:query(
        "INSERT INTO weather (session_key, date, air_temp, track_temp, rainfall, humidity, wind_speed, wind_direction) VALUES (9001, '2024-01-02T13:08:00+00:00', 20.0, 28.0, 0, 60.0, 1.5, 90.0)",
        _),
    live_timing:current_clock(AfterWeather),
    AfterWeather =:= 480000,
    live_timing:current_clock(9001, ScopedClock),
    ScopedClock =:= 480000.

test(events_since_is_scoped_to_session) :-
    reset_fixture_state,
    live_db:query(
        "INSERT INTO session (session_key, meeting_key, year, round, track_source, session_name, session_type, country_name, location, circuit_short_name, date_start, date_end, is_cancelled, source, updated_at) VALUES (8998, 100, 2024, 1, NULL, 'Race', 'Race', 'Testland', 'Test City', 'Test Circuit', '2024-01-01T13:00:00+00:00', '2024-01-01T15:00:00+00:00', 0, 'fixture', '2024-01-01T13:00:00+00:00')",
        _),
    live_db:query(
        "INSERT INTO event (event_key, session_key, driver_number, lap_number, category, flag, scope, sector, message) VALUES ('scoped1', 8998, NULL, 1, 'Flag', 'YELLOW', 'Track', NULL, 'YELLOW FLAG')",
        _),
    live_timing:events_since(9001, 0, LatestEvents, _),
    length(LatestEvents, 9),
    last(LatestEvents, Last),
    get_dict(message, Last, 'YELLOW FLAG IN SECTOR 2'),
    live_timing:events_since(8998, 0, ScopedEvents, ScopedCursor),
    length(ScopedEvents, 1),
    ScopedEvents = [ScopedEvent],
    get_dict(message, ScopedEvent, 'YELLOW FLAG'),
    live_timing:max_event_cursor(8998, MaxCursor),
    ScopedCursor =:= MaxCursor,
    MaxCursor > 9.

%% plunit runs setup once per unit, so every test starts from the same
%% fixture state by clearing the rows a prior test may have inserted.
reset_fixture_state :-
    forall(member(Table, [track, track_sample, interval, weather]),
           (   format(atom(Sql), "DELETE FROM ~w", [Table]),
               live_db:query(Sql, _)
           )),
    live_db:query("DELETE FROM event WHERE session_key <> 9001", _),
    live_db:query("DELETE FROM session WHERE session_key <> 9001", _),
    live_db:query("UPDATE session SET date_end = '2024-01-02T15:00:00+00:00' WHERE session_key = 9001", _).

:- end_tests(live_timing).
