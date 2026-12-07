:- module(live_championship, [
    calendar/1,
    standings/2
]).

:- use_module(library(lists)).
:- use_module(live_db).
:- use_module(live_names).

calendar(Json) :-
    catch(once(with_connection(calendar_db(Json))), _, fail).

calendar_db(Json) :-
    race_season(Season),
    format(atom(Sql),
           "SELECT session_key, meeting_key, year, session_name, country_name, location, circuit_short_name, date_start, date_end, is_cancelled FROM session WHERE session_type = 'Race' AND year = ~w ORDER BY date_start ASC, session_key ASC",
           [Season]),
    findall(Race, calendar_row(Sql, Race), Races0),
    Races0 \== [],
    number_races(Races0, 1, Races),
    Json = _{season: Season, races: Races}.

calendar_row(Sql, Race) :-
    live_db:query(
        Sql,
        row(Key, Meeting, Year, Name, Country, Location, Circuit, Start, End,
            Cancelled)),
    bool_value(Cancelled, CancelledBool),
    db_value(Key, SessionKey),
    db_value(Meeting, MeetingKey),
    db_value(Year, YearValue),
    db_value(Name, SessionName),
    db_value(Country, CountryName),
    db_value(Location, LocationValue),
    db_value(Circuit, CircuitName),
    db_value(Start, DateStart),
    db_value(End, DateEnd),
    Race = _{sessionKey: SessionKey,
             meetingKey: MeetingKey,
             year: YearValue,
             sessionName: SessionName,
             countryName: CountryName,
             location: LocationValue,
             circuitShortName: CircuitName,
             dateStart: DateStart,
             dateEnd: DateEnd,
             isCancelled: CancelledBool}.

number_races([], _, []).
number_races([Race0|Rest], Round, [Race|Races]) :-
    put_dict(round, Race0, Round, Race),
    Next is Round + 1,
    number_races(Rest, Next, Races).

standings(driver, Json) :-
    catch(once(with_connection(driver_standings_db(Json))), _, fail).
standings(constructor, Json) :-
    catch(once(with_connection(constructor_standings_db(Json))), _, fail).

driver_standings_db(Json) :-
    race_season(Season),
    driver_standings_sql(SqlTemplate),
    format(atom(Sql), SqlTemplate, [Season]),
    findall(Entry, driver_standing_row(Sql, Entry), Entries0),
    Entries0 \== [],
    sort_standings(driver, Entries0, Sorted),
    number_standings(Sorted, 1, Entries),
    Json = _{season: Season, type: driver, standings: Entries}.

constructor_standings_db(Json) :-
    race_season(Season),
    constructor_standings_sql(SqlTemplate),
    format(atom(Sql), SqlTemplate, [Season]),
    findall(Entry, constructor_standing_row(Sql, Entry), Entries0),
    Entries0 \== [],
    sort_standings(team, Entries0, Sorted),
    number_standings(Sorted, 1, Entries),
    Json = _{season: Season, type: constructor, standings: Entries}.

race_season(Season) :-
    live_db:query(
        "SELECT year FROM session WHERE session_type = 'Race' AND year IS NOT NULL ORDER BY date_start DESC, session_key DESC LIMIT 1",
        row(Season)).

driver_standings_sql(
    "SELECT MAX(d.driver_number), d.full_name, d.last_name, d.name_acronym, d.team_name, COALESCE(SUM(CASE p.position WHEN 1 THEN 25 WHEN 2 THEN 18 WHEN 3 THEN 15 WHEN 4 THEN 12 WHEN 5 THEN 10 WHEN 6 THEN 8 WHEN 7 THEN 6 WHEN 8 THEN 4 WHEN 9 THEN 2 WHEN 10 THEN 1 ELSE 0 END), 0), COALESCE(SUM(CASE WHEN p.position = 1 THEN 1 ELSE 0 END), 0) FROM session s JOIN driver d ON d.session_key = s.session_key LEFT JOIN (SELECT p1.session_key, p1.driver_number, p1.position FROM \"position\" p1 JOIN (SELECT session_key, driver_number, MAX(date) AS max_date FROM \"position\" GROUP BY session_key, driver_number) p2 ON p1.session_key = p2.session_key AND p1.driver_number = p2.driver_number AND p1.date = p2.max_date) p ON p.session_key = s.session_key AND p.driver_number = d.driver_number WHERE s.session_type = 'Race' AND s.year = ~w GROUP BY d.full_name, d.last_name, d.name_acronym, d.team_name ORDER BY 6 DESC, 7 DESC, d.full_name ASC").

constructor_standings_sql(
    "SELECT d.team_name, COALESCE(SUM(CASE p.position WHEN 1 THEN 25 WHEN 2 THEN 18 WHEN 3 THEN 15 WHEN 4 THEN 12 WHEN 5 THEN 10 WHEN 6 THEN 8 WHEN 7 THEN 6 WHEN 8 THEN 4 WHEN 9 THEN 2 WHEN 10 THEN 1 ELSE 0 END), 0), COALESCE(SUM(CASE WHEN p.position = 1 THEN 1 ELSE 0 END), 0) FROM session s JOIN driver d ON d.session_key = s.session_key LEFT JOIN (SELECT p1.session_key, p1.driver_number, p1.position FROM \"position\" p1 JOIN (SELECT session_key, driver_number, MAX(date) AS max_date FROM \"position\" GROUP BY session_key, driver_number) p2 ON p1.session_key = p2.session_key AND p1.driver_number = p2.driver_number AND p1.date = p2.max_date) p ON p.session_key = s.session_key AND p.driver_number = d.driver_number WHERE s.session_type = 'Race' AND s.year = ~w AND d.team_name IS NOT NULL GROUP BY d.team_name ORDER BY 2 DESC, 3 DESC, d.team_name ASC").

driver_standing_row(
    Sql,
    _{driver: Driver,
      driverNumber: DriverNumber,
      team: Team,
      points: Points,
      wins: Wins}) :-
    live_db:query(Sql,
                  row(Number, FullName, LastName, Acronym, TeamName, Points0,
                      Wins0)),
    int_or_null(Number, DriverNumber),
    driver_key(FullName, LastName, Acronym, Driver),
    team_key(TeamName, Team),
    int_value(Points0, Points),
    int_value(Wins0, Wins).

constructor_standing_row(
    Sql,
    _{team: Team,
      points: Points,
      wins: Wins}) :-
    live_db:query(Sql, row(TeamName, Points0, Wins0)),
    team_key(TeamName, Team),
    int_value(Points0, Points),
    int_value(Wins0, Wins).

driver_key(FullName, LastName, Acronym, Driver) :-
    (   live_names:driver_name_atom(FullName, LastName, Acronym, Found)
    ->  Driver = Found
    ;   Driver = unknown
    ).

team_key(TeamName, Team) :-
    (   live_names:team_name_atom(TeamName, Found)
    ->  Team = Found
    ;   Team = unknown
    ).

sort_standings(Key, Entries, Sorted) :-
    predsort(compare_standing(Key), Entries, Sorted).

compare_standing(Key, Order, A, B) :-
    get_dict(points, A, PointsA),
    get_dict(points, B, PointsB),
    get_dict(wins, A, WinsA),
    get_dict(wins, B, WinsB),
    get_dict(Key, A, NameA),
    get_dict(Key, B, NameB),
    compare_standing_values(PointsA, PointsB, WinsA, WinsB, NameA, NameB, Order).

compare_standing_values(PointsA, PointsB, _, _, _, _, <) :-
    PointsA > PointsB,
    !.
compare_standing_values(PointsA, PointsB, _, _, _, _, >) :-
    PointsA < PointsB,
    !.
compare_standing_values(_, _, WinsA, WinsB, _, _, <) :-
    WinsA > WinsB,
    !.
compare_standing_values(_, _, WinsA, WinsB, _, _, >) :-
    WinsA < WinsB,
    !.
compare_standing_values(_, _, _, _, NameA, NameB, Order) :-
    compare(Order, NameA, NameB).

number_standings([], _, []).
number_standings([Entry0|Rest], Position, [Entry|Entries]) :-
    put_dict(position, Entry0, Position, Entry),
    Next is Position + 1,
    number_standings(Rest, Next, Entries).

int_or_null(Value, null) :-
    (   Value == '$null$'
    ;   Value == null
    ),
    !.
int_or_null(Value, Integer) :-
    integer(Value),
    !,
    Integer = Value.
int_or_null(Value, Integer) :-
    number(Value),
    !,
    Integer is truncate(Value).

int_value(Value, Integer) :-
    (   int_or_null(Value, Found)
    ->  (   Found == null
        ->  Integer = 0
        ;   Integer = Found
        )
    ;   Integer = 0
    ).

bool_value('$null$', null) :-
    !.
bool_value(null, null) :-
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
