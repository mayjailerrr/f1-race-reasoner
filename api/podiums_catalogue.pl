%% =====================================================================
%% F1 Race Reasoner - Podium Counts
%% =====================================================================
%% Derives cumulative driver and constructor podium counts from the
%% season's race results. The full result list is cached per season so
%% standings for different rounds reuse one upstream read.
%% =====================================================================

:- module(podiums_catalogue, [
    podiums_after/4
]).

:- use_module(library(apply)).
:- use_module(library(thread)).
:- use_module(errors).
:- use_module(jolpica_client).
:- use_module(api_cache).

podiums_after(Year, Round, DriverPodiums, ConstructorPodiums) :-
    format(atom(Key), 'results:podiums:~w', [Year]),
    api_cache:cached(Key,
                     podiums_catalogue:fetch_podium_results(Year, Results),
                     Results),
    findall(Driver,
            (   member(result(ResultRound, Driver, _), Results),
                ResultRound =< Round
            ),
            Drivers),
    findall(Constructor,
            (   member(result(ResultRound, _, Constructor), Results),
                ResultRound =< Round
            ),
            Constructors),
    count_values(Drivers, DriverPodiums),
    count_values(Constructors, ConstructorPodiums).

%% ---------------------------------------------------------------------
%% Jolpica results
%% ---------------------------------------------------------------------

fetch_podium_results(Year, Results) :-
    % Six concurrent pages cover the maximum number of classified
    % results in a season (24 races x 24 cars = 576).
    numlist(0, 5, PageIndexes),
    maplist(result_page_goal(Year), PageIndexes, Goals),
    concurrent(6, Goals, []),
    maplist(goal_page, Goals, Pages),
    findall(result(Round, Driver, Constructor),
            (   member(Page, Pages),
                page_podium(Page, Round, Driver, Constructor)
            ),
            Duplicates),
    sort(Duplicates, Results).

result_page_goal(Year, PageIndex, jolpica_client:get_json(Path, _Page)) :-
    Offset is PageIndex * 100,
    result_path(Year, Offset, Path).

goal_page(jolpica_client:get_json(_, Page), Page).

result_path(Year, Offset, Path) :-
    format(atom(Path),
           '/ergast/f1/~w/results.json?limit=100&offset=~w',
           [Year, Offset]).

page_podium(Page, Round, Driver, Constructor) :-
    (   get_dict('MRData', Page, MRData),
        get_dict('RaceTable', MRData, Table),
        get_dict('Races', Table, Races),
        is_list(Races)
    ->  true
    ;   api_error(internal_error,
                  "Jolpica-F1 returned an unexpected results response.")
    ),
    member(Race, Races),
    race_podium(Race, Round, Driver, Constructor).

race_podium(Race, Round, Driver, Constructor) :-
    (   get_dict(round, Race, RawRound),
        get_dict('Results', Race, Results),
        is_list(Results)
    ->  int_value(RawRound, Round)
    ;   api_error(internal_error,
                  "Jolpica-F1 returned an incomplete race result.")
    ),
    member(Result, Results),
    result_podium(Result, Driver, Constructor).

result_podium(Result, Driver, Constructor) :-
    (   get_dict(position, Result, RawPosition),
        get_dict('Driver', Result, DriverData),
        get_dict(driverId, DriverData, RawDriver),
        get_dict('Constructor', Result, ConstructorData),
        get_dict(constructorId, ConstructorData, RawConstructor)
    ->  true
    ;   api_error(internal_error,
                  "Jolpica-F1 returned an incomplete race result.")
    ),
    int_value(RawPosition, Position),
    (   Position =< 3
    ->  atom_value(RawDriver, RawDriverId),
        normalize_driver_id(RawDriverId, Driver),
        atom_value(RawConstructor, Constructor)
    ;   fail
    ).

normalize_driver_id(max_verstappen, verstappen) :-
    !.
normalize_driver_id(kevin_magnussen, magnussen) :-
    !.
normalize_driver_id(Driver, Driver).

%% ---------------------------------------------------------------------
%% Counting helpers
%% ---------------------------------------------------------------------

count_values(Values, Counts) :-
    foldl(count_value, Values, #{}, Counts).

count_value(Key, Counts0, Counts) :-
    (   get_dict(Key, Counts0, Current)
    ->  Next is Current + 1,
        put_dict(Key, Counts0, Next, Counts)
    ;   put_dict(Key, Counts0, 1, Counts)
    ).

atom_value(Raw, Atom) :-
    (   atom(Raw)
    ->  Atom = Raw
    ;   string(Raw)
    ->  atom_string(Atom, Raw)
    ;   api_error(internal_error,
                  "Jolpica-F1 returned an invalid result identifier.")
    ).

int_value(Raw, Value) :-
    (   integer(Raw)
    ->  Value = Raw
    ;   number(Raw)
    ->  Value is truncate(Raw)
    ;   raw_number(Raw, Number)
    ->  (   integer(Number)
        ->  Value = Number
        ;   Value is truncate(Number)
        )
    ;   api_error(internal_error,
                  "Jolpica-F1 returned an invalid result number.")
    ).

raw_number(Raw, Number) :-
    (   atom(Raw)
    ;   string(Raw)
    ),
    catch(atom_number(Raw, Number), _, fail),
    number(Number).
