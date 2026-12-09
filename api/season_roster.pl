%% =====================================================================
%% F1 Race Reasoner - Season Roster Catalogue
%% =====================================================================
%% Builds season-scoped team and driver rosters from Jolpica-F1. The
%% opening-round results define the season entry list, while the
%% constructors endpoint supplies team metadata. Curated team colours
%% are read from ingester/src/data/team-colors.json because Jolpica-F1
%% does not publish a colour palette.
%% =====================================================================

:- module(season_roster, [
    season_teams_json/2,
    season_drivers_json/2
]).

:- use_module(library(apply)).
:- use_module(library(http/json)).
:- use_module(library(lists)).
:- use_module(errors).
:- use_module(jolpica_client).
:- use_module(api_cache).

%% ---------------------------------------------------------------------
%% Public payloads
%% ---------------------------------------------------------------------

season_teams_json(Year, Json) :-
    format(atom(Key), 'roster:teams:~w', [Year]),
    api_cache:cached(
        Key,
        season_roster:fetch_season_teams(Year, Json),
        Json
    ).

season_drivers_json(Year, Json) :-
    format(atom(Key), 'roster:drivers:~w', [Year]),
    api_cache:cached(
        Key,
        season_roster:fetch_season_drivers(Year, Json),
        Json
    ).

%% ---------------------------------------------------------------------
%% Jolpica reads
%% ---------------------------------------------------------------------

fetch_season_teams(Year, Json) :-
    format(
        atom(Path),
        '/ergast/f1/~w/constructors.json?limit=100&offset=0',
        [Year]
    ),
    jolpica_client:get_json(Path, Payload),
    (   get_dict('MRData', Payload, MRData),
        get_dict('ConstructorTable', MRData, ConstructorTable),
        get_dict('Constructors', ConstructorTable, RawTeams),
        is_list(RawTeams)
    ->  true
    ;   api_error(
            internal_error,
            "Jolpica-F1 returned an unexpected constructors response."
        )
    ),
    (   RawTeams == []
    ->  format(string(Message),
               "No teams are available for the ~w season.",
               [Year]),
        api_error(not_found, Message)
    ;   true
    ),
    team_colors(Colors),
    maplist(team_json(Colors), RawTeams, Teams0),
    predsort(compare_team, Teams0, Teams),
    Json = _{season: Year, teams: Teams}.

fetch_season_drivers(Year, Json) :-
    format(
        atom(Path),
        '/ergast/f1/~w/1/results.json?limit=100&offset=0',
        [Year]
    ),
    jolpica_client:get_json(Path, Payload),
    (   get_dict('MRData', Payload, MRData),
        get_dict('RaceTable', MRData, RaceTable),
        get_dict('Races', RaceTable, Races),
        is_list(Races)
    ->  true
    ;   api_error(
            internal_error,
            "Jolpica-F1 returned an unexpected driver roster response."
        )
    ),
    (   Races = [Race|_]
    ->  true
    ;   Races == []
    ->  format(string(Message),
               "No drivers are available for the ~w season.",
               [Year]),
        api_error(not_found, Message)
    ;   api_error(
            internal_error,
            "Jolpica-F1 returned an invalid driver roster."
        )
    ),
    (   get_dict('Results', Race, Results),
        is_list(Results)
    ->  true
    ;   api_error(
            internal_error,
            "Jolpica-F1 returned an incomplete driver roster response."
        )
    ),
    (   Results == []
    ->  format(string(Message),
               "No drivers are available for the ~w season.",
               [Year]),
        api_error(not_found, Message)
    ;   true
    ),
    maplist(driver_json, Results, Drivers0),
    predsort(compare_driver, Drivers0, Drivers),
    Json = _{season: Year, drivers: Drivers}.

%% ---------------------------------------------------------------------
%% Public row builders
%% ---------------------------------------------------------------------

team_json(Colors, Raw, Json) :-
    upstream_field(constructorId, Raw, RawTeam),
    atom_value(RawTeam, Team),
    upstream_field(name, Raw, RawName),
    text_value(RawName, Name),
    upstream_field(nationality, Raw, RawNationality),
    text_value(RawNationality, Nationality),
    team_color(Colors, Team, Primary, Secondary),
    Json = _{ team: Team,
              name: Name,
              nationality: Nationality,
              colors: _{ primary: Primary,
                         secondary: Secondary
                       }
            }.

driver_json(Raw, Json) :-
    upstream_field('Driver', Raw, RawDriver),
    upstream_field(driverId, RawDriver, RawDriverId),
    atom_value(RawDriverId, UpstreamDriver),
    normalize_driver_id(UpstreamDriver, Driver),
    upstream_field(permanentNumber, RawDriver, RawNumber),
    int_value(RawNumber, Number),
    upstream_field(code, RawDriver, RawCode),
    text_value(RawCode, Code),
    upstream_field(givenName, RawDriver, RawGivenName),
    text_value(RawGivenName, GivenName),
    upstream_field(familyName, RawDriver, RawFamilyName),
    text_value(RawFamilyName, FamilyName),
    atomic_list_concat([GivenName, FamilyName], ' ', Name),
    upstream_field(nationality, RawDriver, RawNationality),
    text_value(RawNationality, Nationality),
    upstream_field('Constructor', Raw, RawConstructor),
    upstream_field(constructorId, RawConstructor, RawTeam),
    atom_value(RawTeam, Team),
    Json = _{ driver: Driver,
              name: Name,
              number: Number,
              code: Code,
              nationality: Nationality,
              team: Team
            }.

normalize_driver_id(max_verstappen, verstappen) :-
    !.
normalize_driver_id(kevin_magnussen, magnussen) :-
    !.
normalize_driver_id(Driver, Driver).

%% ---------------------------------------------------------------------
%% Curated team colours
%% ---------------------------------------------------------------------

team_colors(Colors) :-
    api_cache:cached(
        team_colors,
        season_roster:read_team_colors(Colors),
        Colors
    ).

read_team_colors(Colors) :-
    team_colors_path(Path),
    catch(
        setup_call_cleanup(
            open(Path, read, Stream, [encoding(utf8)]),
            json_read_dict(Stream, Colors, []),
            close(Stream)
        ),
        _,
        api_error(
            internal_error,
            "The curated team colour palette could not be read."
        )
    ),
    (   is_dict(Colors)
    ->  true
    ;   api_error(
            internal_error,
            "The curated team colour palette is not a JSON object."
        )
    ).

team_colors_path(Path) :-
    (   catch(getenv('TEAM_COLORS_PATH', Raw), _, fail),
        Raw \== ''
    ->  atom_string(Path, Raw)
    ;   once(source_file(season_roster:_, Source))
    ->  absolute_file_name(Source, SourcePath),
        file_directory_name(SourcePath, ApiDirectory),
        directory_file_path(
            ApiDirectory,
            '../ingester/src/data/team-colors.json',
            Path
        )
    ;   api_error(
            internal_error,
            "The curated team colour palette path could not be resolved."
        )
    ).

team_color(Colors, Team, Primary, Secondary) :-
    (   get_dict(Team, Colors, Entry),
        is_dict(Entry),
        get_dict(primary, Entry, Primary),
        get_dict(secondary, Entry, Secondary)
    ->  true
    ;   Primary = null,
        Secondary = null
    ).

%% ---------------------------------------------------------------------
%% Ordering and upstream value helpers
%% ---------------------------------------------------------------------

compare_team(Order, Left, Right) :-
    get_dict(team, Left, LeftTeam),
    get_dict(team, Right, RightTeam),
    compare(Order, LeftTeam, RightTeam).

compare_driver(Order, Left, Right) :-
    get_dict(team, Left, LeftTeam),
    get_dict(team, Right, RightTeam),
    compare(TeamOrder, LeftTeam, RightTeam),
    (   TeamOrder == (=)
    ->  get_dict(number, Left, LeftNumber),
        get_dict(number, Right, RightNumber),
        compare(NumberOrder, LeftNumber, RightNumber),
        (   NumberOrder == (=)
        ->  get_dict(driver, Left, LeftDriver),
            get_dict(driver, Right, RightDriver),
            compare(Order, LeftDriver, RightDriver)
        ;   Order = NumberOrder
        )
    ;   Order = TeamOrder
    ).

upstream_field(Key, Dict, Value) :-
    (   get_dict(Key, Dict, Value)
    ->  true
    ;   api_error(
            internal_error,
            "Jolpica-F1 returned an incomplete season roster response."
        )
    ).

atom_value(Raw, Atom) :-
    (   atom(Raw)
    ->  Atom = Raw
    ;   string(Raw)
    ->  atom_string(Atom, Raw)
    ;   api_error(
            internal_error,
            "Jolpica-F1 returned an invalid season roster identifier."
        )
    ).

text_value(Raw, Text) :-
    (   string(Raw)
    ->  Text = Raw
    ;   atom(Raw)
    ->  Text = Raw
    ;   format(string(Text), "~w", [Raw])
    ).

int_value(Raw, Integer) :-
    (   integer(Raw)
    ->  Integer = Raw
    ;   (   atom(Raw)
        ;   string(Raw)
        ),
        catch(atom_number(Raw, Integer), _, fail),
        integer(Integer)
    ),
    !.
int_value(_, _) :-
    api_error(
        internal_error,
        "Jolpica-F1 returned an invalid season roster number."
    ).

