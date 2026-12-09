:- module(live_timing, [
    current_session/1,
    timing_board/1,
    events_since/3,
    max_event_cursor/1,
    current_lap/1
]).

:- use_module(library(lists), [last/2, max_list/2]).
:- use_module(live_db).
:- use_module(live_names).

current_session(Session) :-
    catch(once(with_connection(current_session_db(Session))), _, fail).

current_session_db(Session) :-
    live_db:query(
        "SELECT session_key, meeting_key, year, session_name, session_type, country_name, location, circuit_short_name, date_start, date_end, is_cancelled, source, updated_at FROM session ORDER BY date_start DESC, session_key DESC LIMIT 1",
        row(Key, Meeting, Year, Name, Type, Country, Location, Circuit,
            Start, End, Cancelled, Source, Updated)),
    bool_value(Cancelled, CancelledBool),
    db_value(Key, SessionKey),
    db_value(Meeting, MeetingValue),
    db_value(Year, YearValue),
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
    once(with_connection(timing_board_db(Rows))).

timing_board_db(Rows) :-
    live_db:latest_session_key(SessionKey),
    findall(Row, timing_row_db(SessionKey, Row), Unsorted),
    predsort(compare_timing_row, Unsorted, Rows).

timing_row_db(SessionKey, Row) :-
    format(atom(Sql),
           "SELECT driver_number, full_name, last_name, name_acronym, team_name FROM driver WHERE session_key = ~w",
           [SessionKey]),
    live_db:query(Sql, row(Number, FullName, LastName, Acronym, TeamName)),
    driver_value(FullName, LastName, Acronym, Driver),
    team_value(TeamName, Team),
    position_value(SessionKey, Number, Position),
    lap_stats(SessionKey, Number, Laps, LastLap, LastTime, BestTime),
    stint_value(SessionKey, Number, Laps, Compound, TyreAge),
    Row = _{position: Position,
            driver: Driver,
            driverNumber: Number,
            team: Team,
            laps: Laps,
            lastLap: LastLap,
            lastLapTime: LastTime,
            bestLapTime: BestTime,
            compound: Compound,
            tyreAge: TyreAge}.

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
    once(with_connection(events_since_db(Cursor, Events, NextCursor))).

events_since_db(Cursor, Events, NextCursor) :-
    live_db:latest_session_key(SessionKey),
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
    once(with_connection(max_event_cursor_db(Cursor))).

max_event_cursor_db(Cursor) :-
    live_db:latest_session_key(SessionKey),
    format(atom(Sql),
           "SELECT COALESCE(MAX(rowid), 0) FROM event WHERE session_key = ~w",
           [SessionKey]),
    live_db:query(Sql, row(Cursor)).
