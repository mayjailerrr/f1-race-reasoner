:- module(live_endpoints_tests, []).

:- use_module(library(plunit)).
:- use_module(library(lists), [last/2, member/2, memberchk/2]).
:- use_module(library(http/http_open)).
:- use_module(library(http/json)).
:- use_module(library(socket)).
:- use_module('../server').
:- use_module('../../live/tests/live_fixture').
:- use_module('../../live/live_db').

:- dynamic test_port/1.

:- begin_tests(live_endpoints,
               [ setup(setup_live),
                 cleanup(cleanup_live)
               ]).

test(current_session) :-
    get_json('/api/v1/live/sessions/current', 200, Session),
    get_dict(sessionKey, Session, 9001),
    get_dict(sessionName, Session, "Race"),
    get_dict(sessionType, Session, "Race"),
    get_dict(isCancelled, Session, false).

test(calendar_lists_race_sessions_for_the_latest_season) :-
    get_json('/api/v1/live/calendar', 200, Dict),
    get_dict(season, Dict, 2024),
    get_dict(races, Dict, Races),
    length(Races, 2),
    Races = [First, Second],
    get_dict(round, First, 1),
    get_dict(sessionKey, First, 8998),
    get_dict(sessionName, First, "Race"),
    get_dict(round, Second, 2),
    get_dict(sessionKey, Second, 9001).

test(driver_standings_are_computed_from_final_positions) :-
    get_json('/api/v1/live/standings?type=driver', 200, Dict),
    get_dict(season, Dict, 2024),
    get_dict(type, Dict, "driver"),
    get_dict(standings, Dict, Rows),
    length(Rows, 3),
    Rows = [First, Second, Third],
    get_dict(position, First, 1),
    get_dict(driver, First, "norris"),
    get_dict(team, First, "mclaren"),
    get_dict(points, First, 25),
    get_dict(wins, First, 1),
    get_dict(position, Second, 2),
    get_dict(driver, Second, "leclerc"),
    get_dict(points, Second, 18),
    get_dict(position, Third, 3),
    get_dict(driver, Third, "sainz"),
    get_dict(points, Third, 15).

test(constructor_standings_aggregate_driver_points) :-
    get_json('/api/v1/live/standings?type=constructor', 200, Dict),
    get_dict(type, Dict, "constructor"),
    get_dict(standings, Dict, Rows),
    length(Rows, 2),
    Rows = [First, Second],
    get_dict(position, First, 1),
    get_dict(team, First, "ferrari"),
    get_dict(points, First, 33),
    get_dict(position, Second, 2),
    get_dict(team, Second, "mclaren"),
    get_dict(points, Second, 25),
    get_dict(wins, Second, 1).

test(standings_reject_unknown_type) :-
    get_json('/api/v1/live/standings?type=team', 422, Dict),
    get_dict(error, Dict, Error),
    get_dict(code, Error, "VALIDATION_ERROR").

test(timing_board_is_ordered_by_position) :-
    get_json('/api/v1/live/timing', 200, Dict),
    get_dict(timing, Dict, Rows),
    length(Rows, 3),
    Rows = [First, Second, Last],
    get_dict(position, First, 1),
    get_dict(driver, First, "norris"),
    get_dict(driverNumber, First, 4),
    get_dict(compound, First, "soft"),
    get_dict(tyreAge, First, 1),
    get_dict(gap, First, 0.0),
    get_dict(interval, First, null),
    get_dict(position, Second, 2),
    get_dict(driver, Second, "leclerc"),
    get_dict(laps, Second, 3),
    get_dict(lastLapTime, Second, 91.0),
    get_dict(bestLapTime, Second, 90.5),
    get_dict(lapStartedAt, Second, "2024-01-02T13:04:32.300Z"),
    get_dict(lapDuration, Second, SecondLap),
    SecondLap =:= 91.0,
    get_dict(position, Last, 3),
    get_dict(driver, Last, "sainz").

test(timing_board_reports_the_session_clock) :-
    get_json('/api/v1/live/timing', 200, Dict),
    get_dict(clock, Dict, Clock),
    get_dict(simElapsedMs, Clock, SimElapsedMs),
    SimElapsedMs >= 300000.

test(timing_board_derives_clock_gaps_and_lap_start) :-
    call_cleanup(
        (   seed_gap_session,
            get_json('/api/v1/live/timing', 200, Dict),
            get_dict(clock, Dict, Clock),
            get_dict(simElapsedMs, Clock, SimElapsedMs),
            SimElapsedMs =:= 181000,
            get_dict(timing, Dict, [First, Second, Third]),
            get_dict(driverNumber, First, 1),
            get_dict(gap, First, LeaderGap),
            LeaderGap =:= 0.0,
            get_dict(interval, First, LeaderInterval),
            LeaderInterval == null,
            get_dict(lapStartedAt, First, "2024-02-01T13:03:00.000Z"),
            get_dict(lapDuration, First, LeaderLap),
            LeaderLap =:= 90.0,
            get_dict(driverNumber, Second, 2),
            get_dict(gap, Second, SecondGap),
            SecondGap =:= 0.9,
            get_dict(interval, Second, SecondInterval),
            SecondInterval =:= 0.9,
            get_dict(driverNumber, Third, 3),
            get_dict(gap, Third, ThirdGap),
            ThirdGap =:= 2.0,
            get_dict(interval, Third, ThirdInterval),
            ThirdInterval =:= 1.1
        ),
        cleanup_session(9002)
    ).

test(timing_board_defaults_weather_dry) :-
    get_json('/api/v1/live/timing', 200, Dict),
    get_dict(weather, Dict, Weather),
    get_dict(lap, Weather, 0),
    get_dict(condition, Weather, "dry").

test(timing_board_reports_rain) :-
    call_cleanup(
        (   live_db:query(
                "INSERT INTO event (event_key, session_key, driver_number, lap_number, category, scope, message) VALUES ('rain1', 9001, NULL, 2, 'Weather', 'Track', 'RAIN STARTING')",
                _),
            get_json('/api/v1/live/timing', 200, Dict),
            get_dict(weather, Dict, Weather),
            get_dict(lap, Weather, 2),
            get_dict(condition, Weather, "wet")
        ),
        live_db:query("DELETE FROM event WHERE event_key = 'rain1'", _)).

test(timing_board_reports_drying_track) :-
    call_cleanup(
        (   live_db:query(
                "INSERT INTO event (event_key, session_key, driver_number, lap_number, category, scope, message) VALUES ('rain2', 9001, NULL, 2, 'Weather', 'Track', 'RAIN STARTING')",
                _),
            live_db:query(
                "INSERT INTO event (event_key, session_key, driver_number, lap_number, category, scope, message) VALUES ('dry2', 9001, NULL, 3, 'Weather', 'Track', 'TRACK SURFACE: DRY')",
                _),
            get_json('/api/v1/live/timing', 200, Dict),
            get_dict(weather, Dict, Weather),
            get_dict(lap, Weather, 3),
            get_dict(condition, Weather, "dry")
        ),
        (   live_db:query("DELETE FROM event WHERE event_key = 'rain2'", _),
            live_db:query("DELETE FROM event WHERE event_key = 'dry2'", _)
        )).

test(events_since_cursor) :-
    get_json('/api/v1/live/events?since=0', 200, Dict),
    get_dict(cursor, Dict, Cursor),
    Cursor >= 9,
    get_dict(events, Dict, Events),
    length(Events, 9),
    Events = [First|_],
    get_dict(cursor, First, 1),
    get_dict(driver, First, "leclerc"),
    get_dict(message, First, "TRACK LIMITS AT TURN 4"),
    last(Events, Last),
    get_dict(message, Last, "YELLOW FLAG IN SECTOR 2"),
    format(atom(Path), '/api/v1/live/events?since=~w', [Cursor]),
    get_json(Path, 200, Empty),
    get_dict(cursor, Empty, Cursor),
    get_dict(events, Empty, []).

test(live_track_status_maps_sc_and_vsc) :-
    get_json('/api/v1/track-status?scenario=live', 200, Dict),
    get_dict(trackStatus, Dict, Statuses),
    memberchk(_{lap: 3, status: "sc"}, Statuses),
    memberchk(_{lap: 2, status: "vsc"}, Statuses).

test(live_event_mapping_penalties_and_unmapped_events) :-
    post_json('/api/v1/penalty?scenario=live',
              _{driver: "leclerc", lap: 3},
              200,
              TrackLimits),
    get_dict(penalty, TrackLimits, "five_second_penalty"),
    post_json('/api/v1/penalty?scenario=live',
              _{driver: "sainz", lap: 2},
              200,
              UnsafeRelease),
    get_dict(penalty, UnsafeRelease, "ten_second_penalty"),
    post_json('/api/v1/penalty?scenario=live',
              _{driver: "norris", lap: 3},
              200,
              Overtake),
    get_dict(penalty, Overtake, "drive_through"),
    post_json('/api/v1/penalty?scenario=live',
              _{driver: "leclerc", lap: 2},
              200,
              VscDelta),
    get_dict(penalty, VscDelta, "ten_second_penalty"),
    post_json('/api/v1/penalty?scenario=live',
              _{driver: "norris", lap: 1},
              200,
              BlueFlag),
    get_dict(penalty, BlueFlag, "five_second_penalty"),
    post_json('/api/v1/penalty?scenario=live',
              _{driver: "sainz", lap: 1},
              200,
              Unmapped),
    Unmapped == null.

test(events_invalid_since) :-
    get_json('/api/v1/live/events?since=not-a-number', 422, Dict),
    get_dict(error, Dict, Error),
    get_dict(code, Error, "VALIDATION_ERROR").

test(control_defaults_to_playing) :-
    get_json('/api/v1/live/control', 200, Dict),
    get_dict(state, Dict, "playing"),
    get_dict(speed, Dict, 10).

test(control_pause_play_and_speed) :-
    post_json('/api/v1/live/control', _{action: "pause"}, 200, Paused),
    get_dict(state, Paused, "paused"),
    get_dict(speed, Paused, 10),
    post_json('/api/v1/live/control',
              _{action: "setSpeed", speed: 100},
              200,
              Fast),
    get_dict(state, Fast, "paused"),
    get_dict(speed, Fast, 100),
    get_json('/api/v1/live/control', 200, ReadBack),
    get_dict(state, ReadBack, "paused"),
    get_dict(speed, ReadBack, 100),
    post_json('/api/v1/live/control', _{action: "play"}, 200, Played),
    get_dict(state, Played, "playing"),
    get_dict(speed, Played, 100).

test(control_rejects_unknown_action) :-
    post_json('/api/v1/live/control', _{action: "rewind"}, 422, Dict),
    get_dict(error, Dict, Error),
    get_dict(code, Error, "VALIDATION_ERROR").

test(control_rejects_invalid_speed) :-
    post_json('/api/v1/live/control',
              _{action: "setSpeed", speed: 0.05},
              422,
              Slow),
    get_dict(error, Slow, SlowError),
    get_dict(code, SlowError, "VALIDATION_ERROR"),
    post_json('/api/v1/live/control',
              _{action: "setSpeed", speed: 1001},
              422,
              Fast),
    get_dict(error, Fast, FastError),
    get_dict(code, FastError, "VALIDATION_ERROR"),
    post_json('/api/v1/live/control',
              _{action: "setSpeed"},
              422,
              Missing),
    get_dict(error, Missing, MissingError),
    get_dict(code, MissingError, "VALIDATION_ERROR").

test(stream_initial_snapshot_and_timing_diff) :-
    test_url('/api/v1/live/stream', URL),
    http_open(URL, Stream, [status_code(Status)]),
    Status == 200,
    set_stream(Stream, timeout(6)),
    call_cleanup(
        (   read_sse_event(Stream, session, Session),
            get_dict(sessionKey, Session, 9001),
            read_sse_event(Stream, timing, InitialData),
            get_dict(initial, InitialData, true),
            get_dict(timing, InitialData, InitialRows),
            length(InitialRows, 3),
            read_sse_event(Stream, clock, ClockData),
            get_dict(simElapsedMs, ClockData, ClockMs),
            ClockMs >= 300000,
            live_db:query(
                "INSERT INTO lap (session_key, driver_number, lap_number, lap_duration) VALUES (9001, 16, 4, 90.9)",
                _),
            read_sse_event(Stream, timing, DiffData),
            get_dict(timing, DiffData, Changed),
            member(Row, Changed),
            get_dict(driver, Row, "leclerc"),
            get_dict(laps, Row, 4),
            get_dict(lastLapTime, Row, 90.9)
        ),
        close(Stream)
    ).

test(stream_emits_event_and_penalty) :-
    test_url('/api/v1/live/stream', URL),
    http_open(URL, Stream, [status_code(Status)]),
    Status == 200,
    set_stream(Stream, timeout(6)),
    call_cleanup(
        (   read_sse_event(Stream, session, _),
            read_sse_event(Stream, timing, _),
            read_sse_event(Stream, clock, _),
            live_db:query(
                "INSERT INTO event (event_key, session_key, driver_number, lap_number, category, scope, sector, message) VALUES ('e10', 9001, 16, 3, 'RaceControl', 'Driver', 5, 'TRACK LIMITS AT TURN 5')",
                _),
            read_sse_event(Stream, event, EventData),
            get_dict(event, EventData, Event),
            get_dict(message, Event, "TRACK LIMITS AT TURN 5"),
            get_dict(driver, Event, "leclerc"),
            read_sse_event(Stream, penalty, PenaltyData),
            get_dict(penalty, PenaltyData, "five_second_penalty"),
            get_dict(driver, PenaltyData, "leclerc"),
            get_dict(lap, PenaltyData, 3),
            post_json('/api/v1/explain/v2/penalty?scenario=live',
                      _{driver: "leclerc", lap: 3},
                      200,
                      Explain),
            get_dict(originalGoal, Explain, "penalty(leclerc,3,A)"),
            get_dict(boundGoal, Explain,
                     "penalty(leclerc,3,five_second_penalty)"),
            get_dict(kind, Explain, "rule"),
            get_dict(children, Explain, [_|_]),
            live_db:query(
                "INSERT INTO event (event_key, session_key, driver_number, lap_number, category, scope, message) VALUES ('e11', 9001, 16, 3, 'RaceControl', 'Driver', 'UNDER INVESTIGATION')",
                _),
            live_db:query(
                "INSERT INTO event (event_key, session_key, driver_number, lap_number, category, scope, sector, message) VALUES ('e12', 9001, 16, 3, 'RaceControl', 'Driver', 6, 'TRACK LIMITS AT TURN 6')",
                _),
            read_sse_event(Stream, Tag11, Data11),
            Tag11 == event,
            get_dict(event, Data11, Event11),
            get_dict(message, Event11, "UNDER INVESTIGATION"),
            read_sse_event(Stream, Tag12, Data12),
            Tag12 == event,
            get_dict(event, Data12, Event12),
            get_dict(message, Event12, "TRACK LIMITS AT TURN 6"),
            read_sse_event(Stream, Tag13, Data13),
            Tag13 == penalty,
            get_dict(penalty, Data13, "five_second_penalty")
        ),
        (   close(Stream),
            forall(member(Key, ['e10', 'e11', 'e12']),
                   (   format(atom(Sql),
                              "DELETE FROM event WHERE event_key = '~w'",
                              [Key]),
                       live_db:query(Sql, _)
                   ))
        )
    ).

test(stream_client_disconnect_keeps_server_alive) :-
    test_url('/api/v1/live/stream', URL),
    http_open(URL, Stream, [status_code(Status)]),
    Status == 200,
    set_stream(Stream, timeout(6)),
    read_sse_event(Stream, session, _),
    close(Stream),
    sleep(4),
    get_json('/api/v1/health', 200, Dict),
    get_dict(status, Dict, "ok").

test(session_scope_filters_by_season_and_round) :-
    get_json('/api/v1/live/sessions/current?season=2024&round=2', 200, Session),
    get_dict(sessionKey, Session, 9001),
    get_dict(round, Session, 2),
    get_dict(trackSource, Session, "synthetic"),
    get_json('/api/v1/live/sessions/current?season=2024&round=1', 200, First),
    get_dict(sessionKey, First, 8998),
    get_dict(round, First, null),
    get_json('/api/v1/live/sessions/current?season=2024&round=9',
             404,
             Missing),
    get_dict(error, Missing, Error),
    get_dict(code, Error, "NOT_FOUND").

test(scope_requires_season_and_round_together) :-
    get_json('/api/v1/live/sessions/current?season=2024', 422, MissingRound),
    get_dict(error, MissingRound, MissingRoundError),
    get_dict(code, MissingRoundError, "VALIDATION_ERROR"),
    get_json('/api/v1/live/sessions/current?round=2', 422, MissingSeason),
    get_dict(error, MissingSeason, MissingSeasonError),
    get_dict(code, MissingSeasonError, "VALIDATION_ERROR"),
    get_json('/api/v1/live/sessions/current?season=abc&round=2',
             422,
             BadSeason),
    get_dict(error, BadSeason, BadSeasonError),
    get_dict(code, BadSeasonError, "VALIDATION_ERROR"),
    get_json('/api/v1/live/sessions/current?season=2024&round=0',
             422,
             BadRound),
    get_dict(error, BadRound, BadRoundError),
    get_dict(code, BadRoundError, "VALIDATION_ERROR").

test(timing_scope_filters_by_season_and_round) :-
    get_json('/api/v1/live/timing?season=2024&round=2', 200, Latest),
    get_dict(session, Latest, LatestSession),
    get_dict(sessionKey, LatestSession, 9001),
    get_dict(timing, Latest, Rows),
    length(Rows, 3),
    get_json('/api/v1/live/timing?season=2024&round=1', 200, First),
    get_dict(session, First, FirstSession),
    get_dict(sessionKey, FirstSession, 8998),
    get_dict(timing, First, []),
    get_dict(clock, First, Clock),
    get_dict(simElapsedMs, Clock, 7200000),
    get_dict(weather, First, Weather),
    get_dict(condition, Weather, "dry"),
    get_json('/api/v1/live/timing?season=2024&round=9', 404, Missing),
    get_dict(error, Missing, MissingError),
    get_dict(code, MissingError, "NOT_FOUND").

test(events_scope_filters_by_season_and_round) :-
    get_json('/api/v1/live/events?since=0&season=2024&round=2',
             200,
             Latest),
    get_dict(events, Latest, Events),
    length(Events, 9),
    get_json('/api/v1/live/events?since=0&season=2024&round=1',
             200,
             First),
    get_dict(cursor, First, 0),
    get_dict(events, First, []),
    get_json('/api/v1/live/events?since=0&season=2024&round=9',
             404,
             Missing),
    get_dict(error, Missing, MissingError),
    get_dict(code, MissingError, "NOT_FOUND").

test(stream_scope_filters_by_season_and_round) :-
    test_url('/api/v1/live/stream?season=2024&round=1', URL),
    http_open(URL, Stream, [status_code(Status)]),
    Status == 200,
    set_stream(Stream, timeout(6)),
    call_cleanup(
        (   read_sse_event(Stream, session, Session),
            get_dict(sessionKey, Session, 8998),
            read_sse_event(Stream, timing, TimingData),
            get_dict(initial, TimingData, true),
            get_dict(timing, TimingData, []),
            read_sse_event(Stream, clock, ClockData),
            get_dict(simElapsedMs, ClockData, 7200000)
        ),
        close(Stream)
    ).

test(stream_rejects_incomplete_scope) :-
    get_json('/api/v1/live/stream?season=2024', 422, Dict),
    get_dict(error, Dict, Error),
    get_dict(code, Error, "VALIDATION_ERROR").

test(stream_emits_track_and_interval_diffs) :-
    test_url('/api/v1/live/stream', URL),
    call_cleanup(
        (   seed_stream_pack_rows,
            http_open(URL, Stream, [status_code(Status)]),
            Status == 200,
            set_stream(Stream, timeout(8)),
            call_cleanup(
                (   read_sse_event(Stream, session, Session),
                    get_dict(sessionKey, Session, 9001),
                    read_sse_event(Stream, timing, _),
                    read_sse_event(Stream, clock, _),
                    read_sse_event(Stream, track, TrackData),
                    get_dict(initial, TrackData, true),
                    get_dict(track, TrackData, Track),
                    get_dict(source, Track, "real"),
                    get_dict(viewBox, Track, "0 0 1000 700"),
                    get_dict(path, Track, [FirstPoint|_]),
                    get_dict(x, FirstPoint, 0),
                    read_sse_event(Stream, interval, IntervalData),
                    get_dict(initial, IntervalData, true),
                    get_dict(interval, IntervalData, InitialIntervals),
                    length(InitialIntervals, 2),
                    live_db:query(
                        "INSERT INTO interval (session_key, driver_number, date, gap_to_leader, interval) VALUES (9001, 16, '2024-01-02T15:06:00+00:00', 1.5, 1.5)",
                        _),
                    read_sse_event(Stream, clock, ClockDiff),
                    get_dict(simElapsedMs, ClockDiff, 7560000),
                    read_sse_event(Stream, interval, DiffData),
                    get_dict(interval, DiffData, Changed),
                    member(ChangedRow, Changed),
                    get_dict(driverNumber, ChangedRow, 16),
                    get_dict(gapToLeader, ChangedRow, 1.5),
                    get_dict(interval, ChangedRow, 1.5),
                    get_dict(removed, DiffData, [])
                ),
                close(Stream)
            )
        ),
        cleanup_stream_pack_rows
    ).

:- end_tests(live_endpoints).


seed_stream_pack_rows :-
    live_db:query(
        "INSERT INTO track (session_key, path_json, view_box, source) VALUES (9001, '[{\"x\":0,\"y\":0},{\"x\":10,\"y\":20},{\"x\":0,\"y\":0}]', '0 0 1000 700', 'real')",
        _),
    live_db:query(
        "INSERT INTO interval (session_key, driver_number, date, gap_to_leader, interval) VALUES (9001, 4, '2024-01-02T13:05:00+00:00', 0.0, 0.0)",
        _),
    live_db:query(
        "INSERT INTO interval (session_key, driver_number, date, gap_to_leader, interval) VALUES (9001, 16, '2024-01-02T13:05:00+00:00', 1.2, 1.2)",
        _).

cleanup_stream_pack_rows :-
    forall(member(Table, [track, interval, weather, track_sample]),
           (   format(atom(Sql), "DELETE FROM ~w WHERE session_key = 9001", [Table]),
               live_db:query(Sql, _)
           )).

setup_live :-
    live_fixture:setup_live_db,
    seed_calendar,
    seed_positions,
    start_test_server(3).

cleanup_live :-
    (   retract(test_port(_))
    ->  stop_server
    ;   true
    ),
    live_fixture:teardown_live_db.

seed_calendar :-
    live_db:query(
        "INSERT INTO session (session_key, meeting_key, year, session_name, session_type, country_name, location, circuit_short_name, date_start, date_end, is_cancelled, source, updated_at) VALUES (8998, 100, 2024, 'Race', 'Race', 'Testland', 'Test City', 'Test Circuit', '2024-01-01T13:00:00+00:00', '2024-01-01T15:00:00+00:00', 0, 'fixture', '2024-01-01T13:00:00+00:00')",
        _),
    live_db:query(
        "INSERT INTO session (session_key, meeting_key, year, session_name, session_type, country_name, location, circuit_short_name, date_start, date_end, is_cancelled, source, updated_at) VALUES (8999, 100, 2024, 'Qualifying', 'Qualifying', 'Testland', 'Test City', 'Test Circuit', '2024-01-01T10:00:00+00:00', '2024-01-01T11:00:00+00:00', 0, 'fixture', '2024-01-01T10:00:00+00:00')",
        _).

seed_positions :-
    live_db:query(
        "INSERT INTO \"position\" (session_key, driver_number, date, position) VALUES (9001, 4, '2024-01-02T13:05:00+00:00', 1)",
        _),
    live_db:query(
        "INSERT INTO \"position\" (session_key, driver_number, date, position) VALUES (9001, 16, '2024-01-02T13:05:00+00:00', 2)",
        _),
    live_db:query(
        "INSERT INTO \"position\" (session_key, driver_number, date, position) VALUES (9001, 55, '2024-01-02T13:05:00+00:00', 3)",
        _).

%% A second, later session with internally consistent lap and position
%% data. The main fixture keeps the tiny shape the older tests assert on,
%% which has more completed laps for P2 than for P1; this session is the
%% one used to assert exact gaps, intervals and the session clock.
seed_gap_session :-
    live_db:query(
        "INSERT INTO session (session_key, meeting_key, year, session_name, session_type, country_name, location, circuit_short_name, date_start, date_end, is_cancelled, source, updated_at) VALUES (9002, 200, 2024, 'Race', 'Race', 'Testland', 'Test City', 'Test Circuit', '2024-02-01T13:00:00+00:00', NULL, 0, 'fixture', '2024-02-01T13:00:00+00:00')",
        _),
    forall(member(DriverSql, [
        "INSERT INTO driver (session_key, driver_number, full_name, name_acronym, team_name, last_name) VALUES (9002, 1, 'Ana Alpha', 'ALP', 'Alpha', 'Alpha')",
        "INSERT INTO driver (session_key, driver_number, full_name, name_acronym, team_name, last_name) VALUES (9002, 2, 'Bob Bravo', 'BRV', 'Bravo', 'Bravo')",
        "INSERT INTO driver (session_key, driver_number, full_name, name_acronym, team_name, last_name) VALUES (9002, 3, 'Cara Charlie', 'CHR', 'Charlie', 'Charlie')",
        "INSERT INTO lap (session_key, driver_number, lap_number, date_start, lap_duration) VALUES (9002, 1, 1, '2024-02-01T13:00:00+00:00', 90.0)",
        "INSERT INTO lap (session_key, driver_number, lap_number, date_start, lap_duration) VALUES (9002, 1, 2, '2024-02-01T13:01:30.000Z', 90.0)",
        "INSERT INTO lap (session_key, driver_number, lap_number, date_start, lap_duration) VALUES (9002, 2, 1, '2024-02-01T13:00:00+00:00', 90.5)",
        "INSERT INTO lap (session_key, driver_number, lap_number, date_start, lap_duration) VALUES (9002, 2, 2, '2024-02-01T13:01:30.500Z', 90.4)",
        "INSERT INTO lap (session_key, driver_number, lap_number, date_start, lap_duration) VALUES (9002, 3, 1, '2024-02-01T13:00:00+00:00', 91.0)",
        "INSERT INTO \"position\" (session_key, driver_number, date, position) VALUES (9002, 1, '2024-02-01T13:03:01+00:00', 1)",
        "INSERT INTO \"position\" (session_key, driver_number, date, position) VALUES (9002, 2, '2024-02-01T13:03:01+00:00', 2)",
        "INSERT INTO \"position\" (session_key, driver_number, date, position) VALUES (9002, 3, '2024-02-01T13:03:01+00:00', 3)"
    ]), live_db:query(DriverSql, _)).

cleanup_session(SessionKey) :-
    forall(member(Table, ["\"position\"", "lap", "driver", "session"]),
           (   format(atom(Sql),
                      "DELETE FROM ~w WHERE session_key = ~w",
                      [Table, SessionKey]),
               live_db:query(Sql, _)
           )).

start_test_server(0) :-
    !,
    fail.
start_test_server(Attempts) :-
    free_port(Port),
    (   catch(start_server(Port), _, fail)
    ->  assertz(test_port(Port))
    ;   stop_server,
        Next is Attempts - 1,
        start_test_server(Next)
    ).

free_port(Port) :-
    tcp_socket(Socket),
    setup_call_cleanup(true,
                       tcp_bind(Socket, Port),
                       tcp_close_socket(Socket)).

test_url(Path, URL) :-
    test_port(Port),
    format(atom(URL), 'http://127.0.0.1:~w~w', [Port, Path]).

get_json(Path, ExpectedStatus, Dict) :-
    test_url(Path, URL),
    http_open(URL, Stream, [status_code(Status)]),
    call_cleanup(once(json_read_dict(Stream, Dict)),
                 close(Stream)),
    Status == ExpectedStatus.

post_json(Path, Body, ExpectedStatus, Dict) :-
    test_url(Path, URL),
    with_output_to(atom(JSON), json_write_dict(current_output, Body)),
    http_open(URL, Stream,
              [ method(post),
                post(atom(application/json, JSON)),
                status_code(Status)
              ]),
    call_cleanup(once(json_read_dict(Stream, Dict)),
                 close(Stream)),
    Status == ExpectedStatus.

read_sse_event(Stream, Event, Data) :-
    read_line_to_string(Stream, Line),
    (   Line == end_of_file
    ->  Event = end_of_file,
        Data = end_of_file
    ;   Line == ""
    ->  read_sse_event(Stream, Event, Data)
    ;   string_concat("event: ", EventText, Line)
    ->  atom_string(Event, EventText),
        read_sse_data(Stream, Data)
    ;   read_sse_event(Stream, Event, Data)
    ).

read_sse_data(Stream, Data) :-
    read_line_to_string(Stream, Line),
    (   Line == end_of_file
    ->  Data = end_of_file
    ;   Line == ""
    ->  read_sse_data(Stream, Data)
    ;   string_concat("data: ", Json, Line)
    ->  atom_json_dict(Json, Data, []),
        read_sse_blank(Stream)
    ;   read_sse_data(Stream, Data)
    ).

read_sse_blank(Stream) :-
    read_line_to_string(Stream, Line),
    (   Line == ""
    ->  true
    ;   Line == end_of_file
    ->  true
    ;   read_sse_blank(Stream)
    ).
