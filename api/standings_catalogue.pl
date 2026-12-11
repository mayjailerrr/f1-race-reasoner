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
:- use_module(library(lists), [numlist/3]).
:- use_module(library(thread)).
:- use_module(errors).
:- use_module(season_catalogue).
:- use_module(jolpica_client).
:- use_module(podiums_catalogue).
:- use_module(api_cache).
:- use_module(timeouts).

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
    concurrent(2,
               [ standings_catalogue:standings_payload(
                     driver, Year, Round, Payload),
                 standings_catalogue:safe_podiums(
                     Year, Round, DriverPodiums, _)
               ],
               []),
    standings_list(driver, Year, Round, Payload, List),
    drivers_from_list(List, Year, Round, DriverPodiums, Json).

fetch_constructor_standings(Year, Round, Json) :-
    concurrent(2,
               [ standings_catalogue:standings_payload(
                     constructor, Year, Round, Payload),
                 standings_catalogue:safe_podiums(
                     Year, Round, _, ConstructorPodiums)
               ],
               []),
    standings_list(constructor, Year, Round, Payload, List),
    constructors_from_list(List, Year, Round, ConstructorPodiums, Json).

safe_podiums(Year, Round, DriverPodiums, ConstructorPodiums) :-
    (   catch(timeouts:with_timeout(
                  3,
                  podiums_catalogue:podiums_after(
                      Year, Round, Drivers, Constructors)),
              _,
              fail)
    ->  DriverPodiums = Drivers,
        ConstructorPodiums = Constructors
    ;   DriverPodiums = unavailable,
        ConstructorPodiums = unavailable
    ).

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

drivers_from_list(List, Year, Round, DriverPodiums, Json) :-
    (   get_dict('DriverStandings', List, Entries),
        is_list(Entries)
    ->  true
    ;   api_error(internal_error,
                  "Jolpica-F1 returned an incomplete driver standings response.")
    ),
    length(Entries, EntryCount),
    numlist(1, EntryCount, FallbackPositions),
    maplist(driver_standing(DriverPodiums), Entries, FallbackPositions, Standings),
    Json = _{ season: Year,
              round: Round,
              type: driver,
              standings: Standings
            }.

driver_standing(DriverPodiums, Raw, FallbackPosition, Standing) :-
    position_value(Raw, FallbackPosition, Position),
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
    podium_count(DriverPodiums, NormalizedDriver, Podiums),
    Standing = _{ position: Position,
                  driver: NormalizedDriver,
                  driverNumber: DriverNumber,
                  team: Team,
                  points: Points,
                  wins: Wins,
                  podiums: Podiums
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

constructors_from_list(List, Year, Round, ConstructorPodiums, Json) :-
    (   get_dict('ConstructorStandings', List, Entries),
        is_list(Entries)
    ->  true
    ;   api_error(
            internal_error,
            "Jolpica-F1 returned an incomplete constructor standings response."
        )
    ),
    length(Entries, EntryCount),
    numlist(1, EntryCount, FallbackPositions),
    maplist(constructor_standing(ConstructorPodiums), Entries, FallbackPositions, Standings),
    Json = _{ season: Year,
              round: Round,
              type: constructor,
              standings: Standings
            }.

constructor_standing(ConstructorPodiums, Raw, FallbackPosition, Standing) :-
    position_value(Raw, FallbackPosition, Position),
    upstream_field(points, Raw, RawPoints),
    number_value(RawPoints, Points),
    upstream_field(wins, Raw, RawWins),
    int_value(RawWins, Wins),
    upstream_field('Constructor', Raw, Constructor),
    upstream_field(constructorId, Constructor, RawTeam),
    atom_value(RawTeam, Team),
    podium_count(ConstructorPodiums, Team, Podiums),
    Standing = _{ position: Position,
                  team: Team,
                  points: Points,
                  wins: Wins,
                  podiums: Podiums
                }.

%% ---------------------------------------------------------------------
%% Podium counts
%% ---------------------------------------------------------------------

podium_count(unavailable, _, null) :-
    !.
podium_count(Podiums, Key, Count) :-
    (   get_dict(Key, Podiums, Count)
    ->  true
    ;   Count = 0
    ).

%% ---------------------------------------------------------------------
%% Upstream value helpers
%% ---------------------------------------------------------------------

%% position_value(+Raw, +FallbackPosition, -Position) is det.
%
%  Ergast omits 'position' (and reports positionText "-") for drivers
%  that are still unranked, which happens early in a season when several
%  drivers share zero points. The response contract always carries an
%  integer position, so such entries take their place in the list order.
position_value(Raw, FallbackPosition, Position) :-
    (   get_dict(position, Raw, RawPosition)
    ->  int_value(RawPosition, Position)
    ;   Position = FallbackPosition
    ).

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
