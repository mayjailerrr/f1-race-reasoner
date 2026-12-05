%% =====================================================================
%% F1 Race Reasoner - Live Facts
%% =====================================================================
%% Read the ingester's SQLite cache and expose the same predicate shapes
%% as data/base_scenario.pl. src/ is not imported or modified here.
%% =====================================================================

:- module(live_facts, [
    team/1,
    driver/2,
    compound_pace/3,
    track_status/2,
    lap_time/3,
    stint/4,
    pit_stop/3,
    event/4,
    all_facts/1
]).

:- use_module(live_db).
:- use_module(live_events, []).
:- use_module(live_names).
:- use_module(library(lists), [member/2]).

%% team(?Team) is nondet.
team(Team) :-
    with_connection(team_db(Team)).

team_db(Team) :-
    live_db:latest_session_key(SessionKey),
    format(atom(Sql),
           "SELECT DISTINCT team_name FROM driver WHERE session_key = ~w AND team_name IS NOT NULL",
           [SessionKey]),
    live_db:query(Sql, row(Name)),
    live_names:team_name_atom(Name, Team0),
    Team0 = Team.

%% driver(?Driver, ?Team) is nondet.
driver(Driver, Team) :-
    with_connection(driver_db(Driver, Team)).

driver_db(Driver, Team) :-
    live_db:latest_session_key(SessionKey),
    format(atom(Sql),
           "SELECT driver_number, full_name, last_name, name_acronym, team_name FROM driver WHERE session_key = ~w",
           [SessionKey]),
    live_db:query(Sql, row(_, FullName, LastName, Acronym, TeamName)),
    live_names:driver_name_atom(FullName, LastName, Acronym, Driver0),
    Driver0 = Driver,
    live_names:team_name_atom(TeamName, Team0),
    Team0 = Team.

%% compound_pace(?Compound, ?BaseTime, ?Degradation) is nondet.
%
%  The ingester schema stores compound identity, not pace. The adapter
%  therefore uses the baseline pace table used by the dry scenario. A
%  compound present in SQLite is exposed; if the table is missing or
%  empty, the full baseline set is exposed.
%
compound_pace(Compound, BaseTime, Degradation) :-
    with_connection(compound_pace_db(Compound, BaseTime, Degradation)).

compound_pace_db(Compound, BaseTime, Degradation) :-
    compound_codes(Codes),
    member(Code, Codes),
    compound_code(Code, Compound),
    compound_pace_values(Compound, BaseTime, Degradation).

compound_codes(Codes) :-
    (   live_db:table_exists(compound)
    ->  findall(Code, live_db:query("SELECT code FROM compound", row(Code)), Found),
        (   Found == []
        ->  Codes = [soft, medium, hard, intermediate, wet, unknown]
        ;   Codes = Found
        )
    ;   Codes = [soft, medium, hard, intermediate, wet, unknown]
    ).

compound_code(Code, Compound) :-
    live_names:text_atom(Code, Atom),
    downcase_atom(Atom, Compound).

compound_pace_values(soft, 90.0, 0.8).
compound_pace_values(medium, 91.5, 0.4).
compound_pace_values(hard, 92.5, 0.2).
compound_pace_values(intermediate, 96.0, 1.0).
compound_pace_values(wet, 100.0, 1.2).
compound_pace_values(unknown, 95.0, 1.0).

%% track_status(?Lap, ?Status) is nondet.
track_status(Lap, Status) :-
    live_events:track_status(Lap, Status).

%% lap_time(?Driver, ?Lap, ?Time) is nondet.
lap_time(Driver, Lap, Time) :-
    with_connection(lap_time_db(Driver, Lap, Time)).

lap_time_db(Driver, Lap, Time) :-
    live_db:latest_session_key(SessionKey),
    format(atom(Sql),
           "SELECT l.lap_number, l.lap_duration, d.full_name, d.last_name, d.name_acronym FROM lap l JOIN driver d ON d.session_key = l.session_key AND d.driver_number = l.driver_number WHERE l.session_key = ~w AND l.lap_duration IS NOT NULL",
           [SessionKey]),
    live_db:query(Sql, row(Lap0, Time0, FullName, LastName, Acronym)),
    Lap0 = Lap,
    Time0 = Time,
    live_names:driver_name_atom(FullName, LastName, Acronym, Driver0),
    Driver0 = Driver.

%% stint(?Driver, ?Compound, ?StartLap, ?EndLap) is nondet.
stint(Driver, Compound, StartLap, EndLap) :-
    with_connection(stint_db(Driver, Compound, StartLap, EndLap)).

stint_db(Driver, Compound, StartLap, EndLap) :-
    live_db:latest_session_key(SessionKey),
    format(atom(Sql),
           "SELECT s.compound, s.lap_start, s.lap_end, d.full_name, d.last_name, d.name_acronym FROM stint s JOIN driver d ON d.session_key = s.session_key AND d.driver_number = s.driver_number WHERE s.session_key = ~w",
           [SessionKey]),
    live_db:query(Sql, row(CompoundName, StartLap0, EndLap0, FullName, LastName, Acronym)),
    compound_code(CompoundName, Compound0),
    Compound0 = Compound,
    StartLap0 = StartLap,
    EndLap0 = EndLap,
    live_names:driver_name_atom(FullName, LastName, Acronym, Driver0),
    Driver0 = Driver.

%% pit_stop(?Driver, ?Lap, ?Duration) is nondet.
%
%  The ingester schema has no pit-stop duration. A pit stop is inferred
%  from consecutive stints, and its duration is reported as 0.0 until a
%  duration source is added.
%
pit_stop(Driver, Lap, 0.0) :-
    with_connection(pit_stop_db(Driver, Lap)).

pit_stop_db(Driver, Lap) :-
    live_db:latest_session_key(SessionKey),
    format(atom(Sql),
           "SELECT s1.lap_end + 1, d.full_name, d.last_name, d.name_acronym FROM stint s1 JOIN stint s2 ON s1.session_key = s2.session_key AND s1.driver_number = s2.driver_number AND s2.stint_number = s1.stint_number + 1 AND s2.lap_start = s1.lap_end + 1 JOIN driver d ON d.session_key = s1.session_key AND d.driver_number = s1.driver_number WHERE s1.session_key = ~w",
           [SessionKey]),
    live_db:query(Sql, row(Lap0, FullName, LastName, Acronym)),
    Lap0 = Lap,
    live_names:driver_name_atom(FullName, LastName, Acronym, Driver0),
    Driver0 = Driver.

%% event(?Lap, ?Type, ?Driver, ?Details) is nondet.
event(Lap, Type, Driver, Details) :-
    live_events:event(Lap, Type, Driver, Details).

%% all_facts(-Fact) is nondet.
%
%  Enumerate every contract fact in one connection. Used by the scenario
%  context to snapshot live data per request without changing src/.
%
all_facts(Fact) :-
    with_connection(all_fact(Fact)).

all_fact(Fact) :- team(Team), Fact = team(Team).
all_fact(Fact) :- driver(Driver, Team), Fact = driver(Driver, Team).
all_fact(Fact) :- compound_pace(C, B, D), Fact = compound_pace(C, B, D).
all_fact(Fact) :- track_status(Lap, Status), Fact = track_status(Lap, Status).
all_fact(Fact) :- lap_time(Driver, Lap, Time), Fact = lap_time(Driver, Lap, Time).
all_fact(Fact) :- stint(Driver, C, Start, End), Fact = stint(Driver, C, Start, End).
all_fact(Fact) :- pit_stop(Driver, Lap, Duration), Fact = pit_stop(Driver, Lap, Duration).
all_fact(Fact) :- event(Lap, Type, Driver, Details), Fact = event(Lap, Type, Driver, Details).
