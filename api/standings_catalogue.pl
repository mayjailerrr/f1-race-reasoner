%% =====================================================================
%% F1 Race Reasoner - Championship Standings Catalogue
%% =====================================================================
%% Builds driver and constructor standings after a specific round from
%% Jolpica-F1. Round existence is checked against the cached season
%% calendar before an upstream request is made.
%% =====================================================================

:- module(standings_catalogue, [
    driver_standings_json/3,
    constructor_standings_json/3
]).

:- use_module(library(apply)).
:- use_module(errors).
:- use_module(season_catalogue).
:- use_module(jolpica_client).
:- use_module(api_cache).

%% ---------------------------------------------------------------------
%% Public payloads
%% ---------------------------------------------------------------------

driver_standings_json(Year, Round, Json) :-
    validate_round(Year, Round),
    format(atom(Key), 'standings:driver:~w:~w', [Year, Round]),
    api_cache:cached(Key,
                     standings_catalogue:fetch_driver_standings(Year, Round, Json),
                     Json).

constructor_standings_json(Year, Round, Json) :-
    validate_round(Year, Round),
    format(atom(Key), 'standings:constructor:~w:~w', [Year, Round]),
    api_cache:cached(Key,
                     standings_catalogue:fetch_constructor_standings(Year, Round, Json),
                     Json).

validate_round(Year, Round) :-
    once(season_catalogue:race_json(Year, Round, _)).

%% ---------------------------------------------------------------------
%% Jolpica reads
%% ---------------------------------------------------------------------

fetch_driver_standings(Year, Round, Json) :-
    standings_payload(driver, Year, Round, Payload),
    standings_list(driver, Year, Round, Payload, List),
    drivers_from_list(List, Year, Round, Json).

fetch_constructor_standings(Year, Round, Json) :-
    standings_payload(constructor, Year, Round, Payload),
    standings_list(constructor, Year, Round, Payload, List),
    constructors_from_list(List, Year, Round, Json).

standings_payload(Type, Year, Round, Payload) :-
    standings_path(Type, Year, Round, Path),
    jolpica_client:get_json(Path, Payload).

standings_path(driver, Year, Round, Path) :-
    format(atom(Path),
           '/ergast/f1/~w/~w/driverStandings.json',
           [Year, Round]).
standings_path(constructor, Year, Round, Path) :-
    format(atom(Path),
           '/ergast/f1/~w/~w/constructorStandings.json',
           [Year, Round]).

standings_list(Type, Year, Round, Payload, List) :-
    (   get_dict('MRData', Payload, MRData),
        get_dict('StandingsTable', MRData, Table),
        get_dict('StandingsLists', Table, Lists)
    ->  true
    ;   api_error(internal_error,
                  "Jolpica-F1 returned an unexpected standings response.")
    ),
    (   is_list(Lists),
        Lists = [List|_]
    ->  true
    ;   is_list(Lists)
    ->  format(string(Message),
               "No ~w standings are available after round ~w of ~w.",
               [Type, Round, Year]),
        api_error(not_found, Message)
    ;   api_error(internal_error,
                  "Jolpica-F1 returned an invalid standings list.")
    ).

%% ---------------------------------------------------------------------
%% Driver standings
%% ---------------------------------------------------------------------

drivers_from_list(List, Year, Round, Json) :-
    (   get_dict('DriverStandings', List, Entries),
        is_list(Entries)
    ->  true
    ;   api_error(internal_error,
                  "Jolpica-F1 returned an incomplete driver standings response.")
    ),
    maplist(driver_standing, Entries, Standings),
    Json = _{ season: Year,
              round: Round,
              type: driver,
              standings: Standings
            }.

driver_standing(Raw, Standing) :-
    upstream_field(position, Raw, RawPosition),
    int_value(RawPosition, Position),
    upstream_field(points, Raw, RawPoints),
    number_value(RawPoints, Points),
    upstream_field(wins, Raw, RawWins),
    int_value(RawWins, Wins),
    upstream_field('Driver', Raw, Driver),
    upstream_field(driverId, Driver, RawDriverId),
    atom_value(RawDriverId, DriverId),
    normalize_driver_id(DriverId, NormalizedDriver),
    driver_number(Driver, DriverNumber),
    driver_team(Raw, Team),
    Standing = _{ position: Position,
                  driver: NormalizedDriver,
                  driverNumber: DriverNumber,
                  team: Team,
                  points: Points,
                  wins: Wins
                }.

driver_number(Driver, DriverNumber) :-
    (   get_dict(permanentNumber, Driver, RawNumber)
    ->  int_or_null(RawNumber, DriverNumber)
    ;   DriverNumber = null
    ).

driver_team(Raw, Team) :-
    (   get_dict('Constructors', Raw, [Constructor|_]),
        get_dict(constructorId, Constructor, RawTeam)
    ->  atom_value(RawTeam, Team)
    ;   Team = null
    ).

normalize_driver_id(max_verstappen, verstappen) :-
    !.
normalize_driver_id(kevin_magnussen, magnussen) :-
    !.
normalize_driver_id(Driver, Driver).

%% ---------------------------------------------------------------------
%% Constructor standings
%% ---------------------------------------------------------------------

constructors_from_list(List, Year, Round, Json) :-
    (   get_dict('ConstructorStandings', List, Entries),
        is_list(Entries)
    ->  true
    ;   api_error(
            internal_error,
            "Jolpica-F1 returned an incomplete constructor standings response."
        )
    ),
    maplist(constructor_standing, Entries, Standings),
    Json = _{ season: Year,
              round: Round,
              type: constructor,
              standings: Standings
            }.

constructor_standing(Raw, Standing) :-
    upstream_field(position, Raw, RawPosition),
    int_value(RawPosition, Position),
    upstream_field(points, Raw, RawPoints),
    number_value(RawPoints, Points),
    upstream_field(wins, Raw, RawWins),
    int_value(RawWins, Wins),
    upstream_field('Constructor', Raw, Constructor),
    upstream_field(constructorId, Constructor, RawTeam),
    atom_value(RawTeam, Team),
    Standing = _{ position: Position,
                  team: Team,
                  points: Points,
                  wins: Wins
                }.

%% ---------------------------------------------------------------------
%% Upstream value helpers
%% ---------------------------------------------------------------------

upstream_field(Key, Dict, Value) :-
    (   get_dict(Key, Dict, Value)
    ->  true
    ;   api_error(internal_error,
                  "Jolpica-F1 returned an incomplete standings response.")
    ).

atom_value(Raw, Atom) :-
    (   atom(Raw)
    ->  Atom = Raw
    ;   string(Raw)
    ->  atom_string(Atom, Raw)
    ;   api_error(internal_error,
                  "Jolpica-F1 returned an invalid standings identifier.")
    ).

number_value(Raw, Value) :-
    (   number(Raw)
    ->  Value = Raw
    ;   raw_number(Raw, Parsed)
    ->  Value = Parsed
    ;   api_error(internal_error,
                  "Jolpica-F1 returned an invalid standings number.")
    ).

raw_number(Raw, Number) :-
    (   atom(Raw)
    ;   string(Raw)
    ),
    catch(atom_number(Raw, Number), _, fail),
    number(Number).

int_value(Raw, Value) :-
    number_value(Raw, Number),
    (   integer(Number)
    ->  Value = Number
    ;   Value is truncate(Number)
    ).

int_or_null(null, null) :-
    !.
int_or_null('$null$', null) :-
    !.
int_or_null(Raw, Value) :-
    (   raw_number(Raw, Parsed)
    ->  int_value(Parsed, Value)
    ;   Value = null
    ).
