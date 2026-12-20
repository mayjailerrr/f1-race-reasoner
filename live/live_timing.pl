:- module(live_timing, [
    current_session/1,
    session_for_scope/2,
    timing_board/1,
    timing_board/2,
    track_board/1,
    track_board/2,
    intervals/1,
    intervals/2,
    weather_timeline/1,
    weather_timeline/2,
    events_since/3,
    events_since/4,
    max_event_cursor/1,
    max_event_cursor/2,
    current_lap/1,
    current_clock/1,
    current_clock/2
]).

:- use_module(library(lists), [last/2, max_list/2]).
:- use_module(library(http/json), [json_read_dict/2]).
:- use_module(live_db).
:- use_module(live_names).

%% current_session(-Session) is det.
%
%  Latest cached session. Use session_for_scope/2 when the caller passes
%  ?season= and ?round=.
%
current_session(Session) :-
    session_for_scope(latest, Session).

%% session_for_scope(+Scope, -Session) is det.
%
%  Scope is latest or scope(Season, Round). A scoped lookup prefers the
%  stored session.round and falls back to the calendar order of Race
%  sessions for older caches that have no stored round.
%
session_for_scope(Scope, Session) :-
    catch(once(with_connection(session_for_scope_db(Scope, Session))), _, fail).

session_for_scope_db(latest, Session) :-
    current_session_db(Session).
session_for_scope_db(scope(Season, Round), Session) :-
    scoped_session_db(Season, Round, Session).

current_session_db(Session) :-
    live_db:query(
        "SELECT session_key, meeting_key, year, round, track_source, session_name, session_type, country_name, location, circuit_short_name, date_start, date_end, is_cancelled, source, updated_at FROM session ORDER BY date_start DESC, session_key DESC LIMIT 1",
        Row),
    session_row_to_dict(Row, Session).

scoped_session_db(Season, Round, Session) :-
    (   scoped_session_by_round(Season, Round, Row)
    ->  true
    ;   scoped_session_by_calendar_order(Season, Round, SessionKey),
        session_by_key(SessionKey, Row)
    ),
    session_row_to_dict(Row, Session).

scoped_session_by_round(Season, Round, Row) :-
    format(atom(Sql),
           "SELECT session_key, meeting_key, year, round, track_source, session_name, session_type, country_name, location, circuit_short_name, date_start, date_end, is_cancelled, source, updated_at FROM session WHERE year = ~w AND round = ~w ORDER BY date_start DESC, session_key DESC LIMIT 1",
           [Season, Round]),
    catch(live_db:query(Sql, Row), _, fail),
    non_null_row(Row).

%% Older caches and v1 replay fixtures may not store session.round.
%% The calendar numbers race sessions by start time, so resolve a missing
%% stored round the same way. A stored round always wins when present.
scoped_session_by_calendar_order(Season, Round, SessionKey) :-
    Offset is Round - 1,
    format(atom(Sql),
           "SELECT session_key FROM session WHERE session_type = 'Race' AND year = ~w ORDER BY date_start ASC, session_key ASC LIMIT 1 OFFSET ~w",
           [Season, Offset]),
    catch(live_db:query(Sql, row(SessionKey)), _, fail),
    integer(SessionKey).

session_by_key(SessionKey, Row) :-
    format(atom(Sql),
           "SELECT session_key, meeting_key, year, round, track_source, session_name, session_type, country_name, location, circuit_short_name, date_start, date_end, is_cancelled, source, updated_at FROM session WHERE session_key = ~w",
           [SessionKey]),
    live_db:query(Sql, Row).

non_null_row(Row) :-
    Row = row(Key, _, _, _, _, _, _, _, _, _, _, _, _, _, _),
    Key \== '$null$',
    Key \== null.

session_row_to_dict(
    row(Key, Meeting, Year, Round, TrackSource, Name, Type, Country, Location,
        Circuit, Start, End, Cancelled, Source, Updated),
    Session) :-
    bool_value(Cancelled, CancelledBool),
    db_value(Key, SessionKey),
    db_value(Meeting, MeetingValue),
    db_value(Year, YearValue),
    db_value(Round, RoundValue),
    db_value(TrackSource, TrackSourceValue),
    db_value(Name, NameValue),
    db_value(Type, TypeValue),
    db_value(Country, CountryValue),
    db_value(Location, LocationValue),
    db_value(Circuit, CircuitValue),
    db_value(Start, StartValue),
    db_value(End, EndValue),
    db_value(Source, SourceValue),
    db_value(Updated, UpdatedValue),
    Session = _{sessionKey: SessionKey,
                meetingKey: MeetingValue,
                year: YearValue,
                round: RoundValue,
                trackSource: TrackSourceValue,
                sessionName: NameValue,
                sessionType: TypeValue,
                countryName: CountryValue,
                location: LocationValue,
                circuitShortName: CircuitValue,
                dateStart: StartValue,
                dateEnd: EndValue,
                isCancelled: CancelledBool,
                source: SourceValue,
                updatedAt: UpdatedValue}.

timing_board(Rows) :-
    once(with_connection(
            ( live_db:latest_session_key(SessionKey),
              timing_board_db(SessionKey, Rows) ))).

timing_board(SessionKey, Rows) :-
    once(with_connection(timing_board_db(SessionKey, Rows))).

timing_board_db(SessionKey, Rows) :-
    session_start_iso(SessionKey, SessionStart),
    findall(Row-RaceTimeMs,
            timing_row_db(SessionKey, SessionStart, Row, RaceTimeMs),
            Unsorted),
    predsort(compare_timing_pair, Unsorted, Sorted),
    apply_gaps(Sorted, Rows).

%% track_board(-Track) is det.
%
%  Circuit geometry for the latest session. Track is null when the
%  session has no captured geometry; otherwise it mirrors the pack
%  track object with camelCase viewBox and parsed {x, y} points.
%
track_board(Track) :-
    once(with_connection(
            ( live_db:latest_session_key(SessionKey),
              track_board_db(SessionKey, Track) ))).

track_board(SessionKey, Track) :-
    once(with_connection(track_board_db(SessionKey, Track))).

track_board_db(SessionKey, Track) :-
    format(atom(Sql),
           "SELECT path_json, view_box, source FROM track WHERE session_key = ~w",
           [SessionKey]),
    (   catch(live_db:query(Sql, row(PathJson, ViewBox, Source)), _, fail)
    ->  path_json_value(PathJson, Path),
        db_value(ViewBox, ViewBoxValue),
        db_value(Source, SourceValue),
        Track = _{source: SourceValue,
                  viewBox: ViewBoxValue,
                  path: Path}
    ;   Track = null
    ).

path_json_value('$null$', null) :-
    !.
path_json_value(null, null) :-
    !.
path_json_value(Text, Path) :-
    (   atom(Text)
    ->  atom_string(Text, Json)
    ;   string(Text)
    ->  Json = Text
    ;   Text = Json
    ),
    catch(
        setup_call_cleanup(
            open_string(Json, Stream),
            json_read_dict(Stream, Path0),
            close(Stream)),
        _,
        fail),
    Path = Path0.
path_json_value(_, null).

%% intervals(-Intervals) is det.
%
%  Latest exact interval row per driver for the latest session. Rows
%  are ordered by driver number so SSE diffs are stable. An empty table
%  yields [].
%
intervals(Intervals) :-
    once(with_connection(
            ( live_db:latest_session_key(SessionKey),
              intervals_db(SessionKey, Intervals) ))).

intervals(SessionKey, Intervals) :-
    once(with_connection(intervals_db(SessionKey, Intervals))).

intervals_db(SessionKey, Intervals) :-
    format(atom(Sql),
           "SELECT i.driver_number, i.date, i.gap_to_leader, i.interval FROM interval i JOIN (SELECT driver_number, MAX(date) AS max_date FROM interval WHERE session_key = ~w GROUP BY driver_number) latest ON latest.driver_number = i.driver_number AND latest.max_date = i.date WHERE i.session_key = ~w ORDER BY i.driver_number ASC",
           [SessionKey, SessionKey]),
    catch(findall(Row, interval_row(Sql, Row), Intervals), _, Intervals = []).

interval_row(Sql, Row) :-
    live_db:query(Sql, row(Number, Date, Gap, Interval)),
    db_value(Date, DateValue),
    db_value(Gap, GapValue),
    db_value(Interval, IntervalValue),
    Row = _{driverNumber: Number,
            date: DateValue,
            gapToLeader: GapValue,
            interval: IntervalValue}.

%% weather_timeline(-Rows) is det.
%
%  Chronological weather samples for the latest session.
%
weather_timeline(Rows) :-
    once(with_connection(
            ( live_db:latest_session_key(SessionKey),
              weather_timeline_db(SessionKey, Rows) ))).

weather_timeline(SessionKey, Rows) :-
    once(with_connection(weather_timeline_db(SessionKey, Rows))).

weather_timeline_db(SessionKey, Rows) :-
    format(atom(Sql),
           "SELECT date, air_temp, track_temp, rainfall, humidity, wind_speed, wind_direction FROM weather WHERE session_key = ~w ORDER BY date ASC",
           [SessionKey]),
    catch(findall(Row, weather_row(Sql, Row), Rows), _, Rows = []).

weather_row(Sql, Row) :-
    live_db:query(Sql,
                  row(Date, Air, Track, Rain, Humidity, Wind, Direction)),
    db_value(Date, DateValue),
    db_value(Air, AirValue),
    db_value(Track, TrackValue),
    db_value(Rain, RainValue),
    db_value(Humidity, HumidityValue),
    db_value(Wind, WindValue),
    db_value(Direction, DirectionValue),
    Row = _{date: DateValue,
            airTemp: AirValue,
            trackTemp: TrackValue,
            rainfall: RainValue,
            humidity: HumidityValue,
            windSpeed: WindValue,
            windDirection: DirectionValue}.

timing_row_db(SessionKey, SessionStart, Row, RaceTimeMs) :-
    format(atom(Sql),
           "SELECT driver_number, full_name, last_name, name_acronym, team_name FROM driver WHERE session_key = ~w",
           [SessionKey]),
    live_db:query(Sql, row(Number, FullName, LastName, Acronym, TeamName)),
    driver_value(FullName, LastName, Acronym, Driver),
    team_value(TeamName, Team),
    position_value(SessionKey, Number, Position),
    lap_stats(SessionKey, Number, Laps, LastLap, LastTime, BestTime),
    stint_value(SessionKey, Number, Laps, Compound, TyreAge),
    lap_clock(SessionKey, SessionStart, Number, LapStartedAt, LapDuration, RaceTimeMs),
    Row = _{position: Position,
            driver: Driver,
            driverNumber: Number,
            team: Team,
            laps: Laps,
            lastLap: LastLap,
            lastLapTime: LastTime,
            bestLapTime: BestTime,
            compound: Compound,
            tyreAge: TyreAge,
            lapStartedAt: LapStartedAt,
            lapDuration: LapDuration}.

session_start_iso(SessionKey, Start) :-
    format(atom(Sql),
           "SELECT date_start FROM session WHERE session_key = ~w",
           [SessionKey]),
    (   catch(live_db:query(Sql, row(Raw)), _, fail),
        db_value(Raw, Value),
        Value \== null
    ->  Start = Value
    ;   Start = null
    ).

%% lap_clock(-LapStartedAt, -LapDuration, -RaceTimeMs)
%
%  The timing board needs two things the completed-lap rows do not expose
%  directly: when the in-progress lap began, and how long the driver has
%  been racing. Both are derived from the last completed lap, so a driver
%  with no timed lap yet gets nulls and the UI falls back to static dots.
%
lap_clock(SessionKey, SessionStart, Number, LapStartedAt, LapDuration, RaceTimeMs) :-
    SessionStart \== null,
    format(atom(Sql),
           "SELECT strftime('%Y-%m-%dT%H:%M:%fZ', date_start, '+' || lap_duration || ' seconds'), lap_duration, (julianday(date_start) - julianday('~w')) * 86400000.0 + lap_duration * 1000.0 FROM lap WHERE session_key = ~w AND driver_number = ~w AND date_start IS NOT NULL AND lap_duration IS NOT NULL ORDER BY lap_number DESC LIMIT 1",
           [SessionStart, SessionKey, Number]),
    catch(live_db:query(Sql, row(StartRaw, DurationRaw, RaceRaw)), _, fail),
    db_value(StartRaw, LapStartedAt),
    (   number(DurationRaw)
    ->  LapDuration is round(DurationRaw * 1000) / 1000
    ;   LapDuration = null
    ),
    (   number(RaceRaw)
    ->  RaceTimeMs is round(RaceRaw)
    ;   RaceTimeMs = null
    ).
lap_clock(_, _, _, null, null, null).

apply_gaps(Pairs, Rows) :-
    leader_reference(Pairs, LeaderTimeMs, LeaderLaps),
    add_gap_rows(Pairs, LeaderTimeMs, LeaderLaps, null, Rows).

leader_reference(Pairs, LeaderTimeMs, LeaderLaps) :-
    member(Row-RaceTimeMs, Pairs),
    integer(RaceTimeMs),
    get_dict(laps, Row, RawLaps),
    integer(RawLaps),
    !,
    LeaderTimeMs = RaceTimeMs,
    LeaderLaps = RawLaps.
leader_reference(_, null, null).

add_gap_rows([], _, _, _, []).
add_gap_rows([Row-RaceTimeMs|Rest], LeaderTimeMs, LeaderLaps, PrevGap, [Out|Outs]) :-
    gap_seconds(Row, RaceTimeMs, LeaderTimeMs, LeaderLaps, Gap),
    (   number(Gap), number(PrevGap), Gap > PrevGap
    ->  Interval is round((Gap - PrevGap) * 1000) / 1000
    ;   Interval = null
    ),
    (   number(Gap)
    ->  NextGap = Gap
    ;   NextGap = PrevGap
    ),
    put_dict(#{gap: Gap, interval: Interval}, Row, Out),
    add_gap_rows(Rest, LeaderTimeMs, LeaderLaps, NextGap, Outs).

%% gap_seconds(+Row, +RaceTimeMs, +LeaderTimeMs, +LeaderLaps, -Gap)
%
%  Gap to the leader from cumulative lap-time starts. A one-lap deficit is
%  converted with the driver's own last-lap duration, so a lapped car
%  reports a positive gap instead of a negative one and the value does not
%  flicker between lap completions. More than two laps down means the
%  driver retired or is no longer running, so the gap is unknown rather
%  than a meaningless multiple of a lap. Official classifications can also
%  disagree with road order after a time penalty, which is why the gaps
%  are not forced to be monotonic with position. Exact interval rows arrive
%  with the captured race packs (docs/race-packs.md).
%
gap_seconds(Row, RaceTimeMs, LeaderTimeMs, LeaderLaps, Gap) :-
    integer(RaceTimeMs),
    integer(LeaderTimeMs),
    integer(LeaderLaps),
    get_dict(laps, Row, Laps),
    integer(Laps),
    Deficit is LeaderLaps - Laps,
    Deficit =< 2,
    !,
    get_dict(lapDuration, Row, Duration),
    (   number(Duration)
    ->  LapSeconds = Duration
    ;   LapSeconds = 90
    ),
    Raw is (RaceTimeMs - LeaderTimeMs) / 1000 + Deficit * LapSeconds,
    (   Raw =< 0
    ->  Gap = 0.0
    ;   Gap is round(Raw * 1000) / 1000
    ).
gap_seconds(_, _, _, _, null).

position_value(SessionKey, Number, Position) :-
    format(atom(Sql),
           "SELECT position FROM \"position\" WHERE session_key = ~w AND driver_number = ~w ORDER BY date DESC LIMIT 1",
           [SessionKey, Number]),
    (   catch(live_db:query(Sql, row(Raw)), _, fail)
    ->  db_value(Raw, Position)
    ;   Position = null
    ).

lap_stats(SessionKey, Number, Laps, LastLap, LastTime, BestTime) :-
    max_lap(SessionKey, Number, Laps),
    last_completed_lap(SessionKey, Number, LastLap, LastTime),
    best_lap(SessionKey, Number, BestTime).

max_lap(SessionKey, Number, Laps) :-
    format(atom(Sql),
           "SELECT MAX(lap_number) FROM lap WHERE session_key = ~w AND driver_number = ~w",
           [SessionKey, Number]),
    (   catch(live_db:query(Sql, row(Raw)), _, fail)
    ->  db_value(Raw, Laps)
    ;   Laps = null
    ).

last_completed_lap(SessionKey, Number, LastLap, LastTime) :-
    format(atom(Sql),
           "SELECT lap_number, lap_duration FROM lap WHERE session_key = ~w AND driver_number = ~w AND lap_duration IS NOT NULL ORDER BY lap_number DESC LIMIT 1",
           [SessionKey, Number]),
    (   catch(live_db:query(Sql, row(Lap, Time)), _, fail)
    ->  LastLap = Lap,
        LastTime = Time
    ;   LastLap = null,
        LastTime = null
    ).

best_lap(SessionKey, Number, BestTime) :-
    format(atom(Sql),
           "SELECT MIN(lap_duration) FROM lap WHERE session_key = ~w AND driver_number = ~w AND lap_duration IS NOT NULL",
           [SessionKey, Number]),
    (   catch(live_db:query(Sql, row(Raw)), _, fail)
    ->  db_value(Raw, BestTime)
    ;   BestTime = null
    ).

stint_value(SessionKey, Number, Laps, Compound, TyreAge) :-
    format(atom(Sql),
           "SELECT compound, lap_start, tyre_age_at_start FROM stint WHERE session_key = ~w AND driver_number = ~w ORDER BY stint_number DESC LIMIT 1",
           [SessionKey, Number]),
    (   catch(live_db:query(Sql, row(CompoundName, StartLap, AgeAtStart)), _, fail)
    ->  compound_value(CompoundName, Compound),
        tyre_age(Laps, StartLap, AgeAtStart, TyreAge)
    ;   Compound = null,
        TyreAge = null
    ).

tyre_age(Laps, StartLap, AgeAtStart0, TyreAge) :-
    integer(Laps),
    integer(StartLap),
    !,
    (   integer(AgeAtStart0)
    ->  AgeAtStart = AgeAtStart0
    ;   AgeAtStart = 0
    ),
    TyreAge is Laps - StartLap + 1 + AgeAtStart.
tyre_age(_, _, _, null).

driver_value(FullName, LastName, Acronym, Driver) :-
    (   live_names:driver_name_atom(FullName, LastName, Acronym, Driver)
    ->  true
    ;   Driver = null
    ).

team_value(TeamName, Team) :-
    (   live_names:team_name_atom(TeamName, Team)
    ->  true
    ;   Team = null
    ).

compound_value(CompoundName, Compound) :-
    (   live_names:text_atom(CompoundName, Atom)
    ->  downcase_atom(Atom, Compound)
    ;   Compound = null
    ).

bool_value('$null$', null) :-
    !.
bool_value(Value, Bool) :-
    integer(Value),
    !,
    (   Value =:= 0
    ->  Bool = false
    ;   Bool = true
    ).
bool_value(Value, Value).

db_value('$null$', null) :-
    !.
db_value(null, null) :-
    !.
db_value(Value, Value).

compare_timing_pair(Order, RowA-_, RowB-_) :-
    compare_timing_row(Order, RowA, RowB).

compare_timing_row(Order, A, B) :-
    get_dict(position, A, PositionA),
    get_dict(position, B, PositionB),
    compare_position(PositionA, PositionB, PositionOrder),
    (   PositionOrder == (=)
    ->  get_dict(driverNumber, A, NumberA),
        get_dict(driverNumber, B, NumberB),
        compare(Order, NumberA, NumberB)
    ;   Order = PositionOrder
    ).

compare_position(null, null, =) :-
    !.
compare_position(null, _, >) :-
    !.
compare_position(_, null, <) :-
    !.
compare_position(A, B, Order) :-
    compare(Order, A, B).

events_since(Cursor, Events, NextCursor) :-
    once(with_connection(
            ( live_db:latest_session_key(SessionKey),
              events_since_db(SessionKey, Cursor, Events, NextCursor) ))).

events_since(SessionKey, Cursor, Events, NextCursor) :-
    once(with_connection(
            events_since_db(SessionKey, Cursor, Events, NextCursor))).

events_since_db(SessionKey, Cursor, Events, NextCursor) :-
    format(atom(Sql),
           "SELECT e.rowid, e.event_key, e.date, e.driver_number, e.lap_number, e.category, e.flag, e.scope, e.sector, e.message, d.full_name, d.last_name, d.name_acronym FROM event e LEFT JOIN driver d ON d.session_key = e.session_key AND d.driver_number = e.driver_number WHERE e.session_key = ~w AND e.rowid > ~w ORDER BY e.rowid ASC",
           [SessionKey, Cursor]),
    findall(Event, events_since_row(Sql, Event), Events),
    (   Events == []
    ->  NextCursor = Cursor
    ;   last(Events, LastEvent),
        get_dict(cursor, LastEvent, NextCursor)
    ).

events_since_row(Sql, Event) :-
    live_db:query(Sql,
                  row(Cursor, EventKey, Date, Number, Lap, Category, Flag,
                      Scope, Sector, Message, FullName, LastName, Acronym)),
    driver_value(FullName, LastName, Acronym, Driver),
    db_value(EventKey, EventKeyValue),
    db_value(Date, DateValue),
    db_value(Number, NumberValue),
    db_value(Lap, LapValue),
    db_value(Category, CategoryValue),
    db_value(Flag, FlagValue),
    db_value(Scope, ScopeValue),
    db_value(Sector, SectorValue),
    db_value(Message, MessageValue),
    Event = _{cursor: Cursor,
              eventKey: EventKeyValue,
              date: DateValue,
              driver: Driver,
              driverNumber: NumberValue,
              lap: LapValue,
              category: CategoryValue,
              flag: FlagValue,
              scope: ScopeValue,
              sector: SectorValue,
              message: MessageValue}.

current_lap(Lap) :-
    once(with_connection(current_lap_db(Lap))).

current_lap_db(Lap) :-
    live_db:latest_session_key(SessionKey),
    findall(Candidate, current_lap_candidate(SessionKey, Candidate), Candidates),
    (   Candidates == []
    ->  Lap = 0
    ;   max_list(Candidates, Lap)
    ).

current_lap_candidate(SessionKey, Lap) :-
    format(atom(Sql),
           "SELECT MAX(lap_number) FROM lap WHERE session_key = ~w",
           [SessionKey]),
    catch(live_db:query(Sql, row(Raw)), _, fail),
    integer(Raw),
    Lap = Raw.
current_lap_candidate(SessionKey, Lap) :-
    format(atom(Sql),
           "SELECT MAX(lap_number) FROM event WHERE session_key = ~w",
           [SessionKey]),
    catch(live_db:query(Sql, row(Raw)), _, fail),
    integer(Raw),
    Lap = Raw.
current_lap_candidate(SessionKey, Lap) :-
    format(atom(Sql),
           "SELECT MAX(lap_start) FROM stint WHERE session_key = ~w",
           [SessionKey]),
    catch(live_db:query(Sql, row(Raw)), _, fail),
    integer(Raw),
    Lap = Raw.

max_event_cursor(Cursor) :-
    once(with_connection(
            ( live_db:latest_session_key(SessionKey),
              max_event_cursor_db(SessionKey, Cursor) ))).

max_event_cursor(SessionKey, Cursor) :-
    once(with_connection(max_event_cursor_db(SessionKey, Cursor))).

max_event_cursor_db(SessionKey, Cursor) :-
    format(atom(Sql),
           "SELECT COALESCE(MAX(rowid), 0) FROM event WHERE session_key = ~w",
           [SessionKey]),
    live_db:query(Sql, row(Cursor)).

%% current_clock(-SimElapsedMs) is det.
%
%  Simulated session clock in milliseconds since session.date_start: the
%  latest timestamp observed across laps, positions, events and the session
%  end. The replay runner writes rows as the race advances, so this is the
%  closest thing to "now" the cache exposes. Returns 0 when the cache has
%  no session or no timestamped rows.
%
current_clock(SimElapsedMs) :-
    once(with_connection(
            ( live_db:latest_session_key(SessionKey),
              current_clock_db(SessionKey, SimElapsedMs) ))).

current_clock(SessionKey, SimElapsedMs) :-
    once(with_connection(current_clock_db(SessionKey, SimElapsedMs))).

current_clock_db(SessionKey, SimElapsedMs) :-
    session_start_iso(SessionKey, SessionStart),
    (   SessionStart \== null,
        clock_ms_sql(SessionStart, SessionKey, Sql),
        catch(live_db:query(Sql, row(Raw)), _, fail),
        number(Raw)
    ->  SimElapsedMs is max(0, round(Raw))
    ;   SimElapsedMs = 0
    ).

clock_ms_sql(SessionStart, SessionKey, Sql) :-
    format(atom(Sql),
           "SELECT MAX(ms) FROM (SELECT (julianday(date_start) - julianday('~w')) * 86400000.0 + lap_duration * 1000.0 AS ms FROM lap WHERE session_key = ~w AND date_start IS NOT NULL AND lap_duration IS NOT NULL UNION ALL SELECT (julianday(date) - julianday('~w')) * 86400000.0 AS ms FROM \"position\" WHERE session_key = ~w AND date IS NOT NULL UNION ALL SELECT (julianday(date) - julianday('~w')) * 86400000.0 AS ms FROM event WHERE session_key = ~w AND date IS NOT NULL UNION ALL SELECT (julianday(date) - julianday('~w')) * 86400000.0 AS ms FROM track_sample WHERE session_key = ~w AND date IS NOT NULL UNION ALL SELECT (julianday(date) - julianday('~w')) * 86400000.0 AS ms FROM interval WHERE session_key = ~w AND date IS NOT NULL UNION ALL SELECT (julianday(date) - julianday('~w')) * 86400000.0 AS ms FROM weather WHERE session_key = ~w AND date IS NOT NULL UNION ALL SELECT (julianday(date_end) - julianday('~w')) * 86400000.0 AS ms FROM session WHERE session_key = ~w AND date_end IS NOT NULL)",
           [SessionStart, SessionKey,
            SessionStart, SessionKey,
            SessionStart, SessionKey,
            SessionStart, SessionKey,
            SessionStart, SessionKey,
            SessionStart, SessionKey,
            SessionStart, SessionKey]).
