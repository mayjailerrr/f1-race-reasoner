%% =====================================================================
%% F1 Race Reasoner - Season and Race Catalogue
%% =====================================================================
%% Builds the public season, calendar and race payloads from Jolpica
%% data. Calendar data is cached as an internal race representation so
%% the calendar and race endpoints share one upstream request.
%% =====================================================================

:- module(season_catalogue, [
    seasons_json/1,
    calendar_json/2,
    race_json/3,
    reset_cache/0
]).

:- use_module(library(lists)).
:- use_module(library(apply)).
:- use_module(errors).
:- use_module(validation).
:- use_module(jolpica_client).
:- use_module(api_cache).

%% ---------------------------------------------------------------------
%% Public payloads
%% ---------------------------------------------------------------------

seasons_json(Json) :-
    api_cache:cached(seasons, season_catalogue:fetch_seasons(Seasons), Seasons),
    Json = _{seasons: Seasons}.

calendar_json(Year, Json) :-
    calendar_data(Year, Races),
    maplist(public_race, Races, PublicRaces),
    Json = _{season: Year, races: PublicRaces}.

race_json(Year, Round, Json) :-
    calendar_data(Year, Races),
    (   member(Race, Races),
        get_dict(round, Race, Round)
    ->  true
    ;   format(string(Message),
               "Round ~w was not found in the ~w season calendar.",
               [Round, Year]),
        api_error(not_found, Message)
    ),
    public_race(Race, BaseJson),
    get_dict(sessions, Race, Sessions),
    put_dict(sessions, BaseJson, Sessions, Json).

%% ---------------------------------------------------------------------
%% Jolpica reads
%% ---------------------------------------------------------------------

fetch_seasons(Seasons) :-
    jolpica_client:get_json(
        '/ergast/f1/seasons.json?limit=100&offset=0',
        Payload
    ),
    (   get_dict('MRData', Payload, MRData),
        get_dict('SeasonTable', MRData, SeasonTable),
        get_dict('Seasons', SeasonTable, RawSeasons)
    ->  findall(Year,
                ( member(RawSeason, RawSeasons),
                  season_year(RawSeason, Year)
                ),
                RawYears),
        include(catalogue_year, RawYears, Years),
        sort(Years, SortedYears),
        jolpica_client:restrict_seasons(SortedYears, Seasons),
        (   Seasons \== []
        ->  true
        ;   api_error(not_found, "Jolpica-F1 returned no seasons.")
        )
    ;   api_error(
            internal_error,
            "Jolpica-F1 returned an unexpected seasons response."
        )
    ).

fetch_calendar(Year, Races) :-
    format(atom(Path), '/ergast/f1/~w.json', [Year]),
    jolpica_client:get_json(Path, Payload),
    (   get_dict('MRData', Payload, MRData),
        get_dict('RaceTable', MRData, RaceTable),
        get_dict('Races', RaceTable, RawRaces)
    ->  (   RawRaces == []
        ->  format(string(Message),
                   "No calendar is available for the ~w season.",
                   [Year]),
            api_error(not_found, Message)
        ;   maplist(race_data, RawRaces, Races)
        )
    ;   api_error(
            internal_error,
            "Jolpica-F1 returned an unexpected calendar response."
        )
    ).

season_year(RawSeason, Year) :-
    get_dict(season, RawSeason, RawYear),
    integer_value(RawYear, Year).

catalogue_year(Year) :-
    catalogue_start(Start),
    current_year(Current),
    between(Start, Current, Year).

catalogue_start(Start) :-
    current_year(Current),
    env_integer('F1_SEASONS_START', 1950, Configured),
    (   Configured >= 1950,
        Configured =< Current
    ->  Start = Configured
    ;   Start = 1950
    ).

race_data(RawRace, Race) :-
    get_dict('round', RawRace, RawRound),
    integer_value(RawRound, Round),
    get_dict('raceName', RawRace, RaceName),
    get_dict('Circuit', RawRace, Circuit),
    get_dict('circuitName', Circuit, CircuitName),
    get_dict('Location', Circuit, Location),
    get_dict('country', Location, Country),
    get_dict('date', RawRace, Date),
    (   get_dict('Sprint', RawRace, _)
    ->  IsSprint = true
    ;   IsSprint = false
    ),
    race_sessions(RawRace, Sessions),
    Race = _{ round: Round,
              raceName: RaceName,
              circuit: CircuitName,
              country: Country,
              date: Date,
              isSprint: IsSprint,
              sessions: Sessions
            }.

%% ---------------------------------------------------------------------
%% Calendar entries
%% ---------------------------------------------------------------------

public_race(Race, Json) :-
    get_dict(round, Race, Round),
    get_dict(raceName, Race, RaceName),
    get_dict(circuit, Race, Circuit),
    get_dict(country, Race, Country),
    get_dict(date, Race, Date),
    get_dict(isSprint, Race, IsSprint),
    Json = _{ round: Round,
              raceName: RaceName,
              circuit: Circuit,
              country: Country,
              date: Date,
              isSprint: IsSprint
            }.

race_sessions(RawRace, Sessions) :-
    findall(Key-Session, session(RawRace, Key, Session), Pairs),
    keysort(Pairs, Sorted),
    findall(Session, member(_-Session, Sorted), Sessions).

session(RawRace, Key, Session) :-
    get_dict(date, RawRace, Date),
    session_time(RawRace, Time, SortTime),
    session_key(Date, SortTime, Key),
    Session = _{name: 'Race', date: Date, time: Time}.

session(RawRace, Key, Session) :-
    session_field(Field, Name),
    get_dict(Field, RawRace, RawSession),
    get_dict(date, RawSession, Date),
    session_time(RawSession, Time, SortTime),
    session_key(Date, SortTime, Key),
    Session = _{name: Name, date: Date, time: Time}.

session_field('FirstPractice', 'Practice 1').
session_field('SecondPractice', 'Practice 2').
session_field('ThirdPractice', 'Practice 3').
session_field('SprintQualifying', 'Sprint Qualifying').
session_field('Sprint', 'Sprint').
session_field('Qualifying', 'Qualifying').

session_time(RawSession, Time, SortTime) :-
    (   get_dict(time, RawSession, RawTime)
    ->  Time = RawTime,
        SortTime = RawTime
    ;   Time = null,
        SortTime = ""
    ).

session_key(Date, Time, Key) :-
    atomic_list_concat([Date, Time], 'T', Key).

%% ---------------------------------------------------------------------
%% Cached calendar representation
%% ---------------------------------------------------------------------

calendar_data(Year, Races) :-
    format(atom(Key), 'calendar:~w', [Year]),
    api_cache:cached(Key, season_catalogue:fetch_calendar(Year, Races), Races).

reset_cache :-
    api_cache:reset.

%% ---------------------------------------------------------------------
%% Environment and JSON value helpers
%% ---------------------------------------------------------------------

env_integer(Name, Default, Value) :-
    (   catch(getenv(Name, Raw), _, fail),
        Raw \== '',
        catch(atom_number(Raw, Parsed), _, fail),
        integer(Parsed),
        Parsed >= 0
    ->  Value = Parsed
    ;   Value = Default
    ).

integer_value(Value, Integer) :-
    (   integer(Value)
    ->  Integer = Value
    ;   atom(Value)
    ->  atom_number(Value, Integer)
    ;   string(Value)
    ->  atom_string(Atom, Value),
        atom_number(Atom, Integer)
    ;   fail
    ).
