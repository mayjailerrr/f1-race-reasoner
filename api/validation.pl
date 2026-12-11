%% =====================================================================
%% F1 Race Reasoner - API Input Validation
%% =====================================================================
%% Typed validation for request bodies and path parameters. Every
%% failure throws api_error(validation_error, Message) or
%% api_error(not_found, Message); no raw Prolog goals are accepted.
%% =====================================================================

:- module(validation, [
    require_field/3,
    to_atom/2,
    resolve_scenario/2,
    parse_driver/2,
    parse_lap/2,
    parse_year/2,
    parse_round/2,
    current_year/1,
    parse_strategy/2,
    valid_lap/1,
    body_driver/2,
    body_driver_field/3,
    body_lap/2,
    body_lap_field/3,
    body_positive_int_field/3,
    body_strategy/2
]).

:- use_module(library(apply)).
:- use_module('../data/base_scenario').
:- use_module('../data/scenario_registry').
:- use_module('../data/tyre_pace', [tyre_compound/1]).
:- use_module('../src/facts').
:- use_module('../src/strategy').
:- use_module(errors).

%% ---------------------------------------------------------------------
%% Input validation
%% ---------------------------------------------------------------------

require_field(Key, Dict, Value) :-
    (   get_dict(Key, Dict, Value)
    ->  true
    ;   format(string(Message), "Missing required field: ~w", [Key]),
        api_error(validation_error, Message)
    ).

to_atom(Value, Atom) :-
    (   atom(Value)
    ->  Atom = Value
    ;   string(Value)
    ->  atom_string(Atom, Value)
    ;   api_error(validation_error, "Expected a string value.")
    ).

to_atom_field(Field, Value, Atom) :-
    (   atom(Value)
    ->  Atom = Value
    ;   string(Value)
    ->  atom_string(Atom, Value)
    ;   field_error(Field, "expected a string")
    ).

field_error(Field, Detail) :-
    format(string(Message), "Invalid field '~w': ~w.", [Field, Detail]),
    api_error(validation_error, Message).

%% resolve_scenario(+NameOrDefault, -Scenario) is det.
%
%  Resolve a requested scenario name to a registered scenario. The atom
%  default, or an unbound value, means the caller omitted the parameter
%  and selects dry. Unknown names raise api_error(validation_error, _).
%
resolve_scenario(default, dry) :-
    !.
resolve_scenario(Raw, dry) :-
    var(Raw),
    !.
resolve_scenario(Raw, Scenario) :-
    (   atom(Raw)
    ->  Atom = Raw
    ;   string(Raw)
    ->  atom_string(Atom, Raw)
    ;   field_error(scenario, "expected a string")
    ),
    (   scenario(Atom)
    ->  Scenario = Atom
    ;   findall(Name, scenario(Name), Names),
        atomic_list_concat(Names, ', ', Allowed),
        format(string(Message),
               "Unknown scenario: ~w. Allowed scenarios: ~w.",
               [Atom, Allowed]),
        api_error(validation_error, Message)
    ).

parse_driver(Raw, Driver) :-
    parse_driver_field(driver, Raw, Driver).

parse_driver_field(Field, Raw, Driver) :-
    to_atom_field(Field, Raw, Atom),
    (   driver(Atom, _)
    ->  Driver = Atom
    ;   format(string(Message), "Unknown driver: ~w", [Atom]),
        api_error(not_found, Message)
    ).

parse_lap(Raw, Lap) :-
    parse_lap_field(lap, Raw, Lap).

parse_lap_field(Field, Raw, Lap) :-
    (   integer(Raw)
    ->  Parsed = Raw
    ;   (   atom(Raw)
        ;   string(Raw)
        )
    ->  (   catch(atom_number(Raw, Number), _, fail),
            integer(Number)
        ->  Parsed = Number
        ;   field_error(Field, "expected an integer")
        )
    ;   field_error(Field, "expected an integer")
    ),
    (   valid_lap(Parsed)
    ->  Lap = Parsed
    ;   field_error(Field, "is outside the race scenario")
    ).

parse_positive_int_field(Field, Raw, Value) :-
    (   integer(Raw)
    ->  Parsed = Raw
    ;   (   atom(Raw)
        ;   string(Raw)
        )
    ->  (   catch(atom_number(Raw, Number), _, fail),
            integer(Number)
        ->  Parsed = Number
        ;   field_error(Field, "expected a positive integer")
        )
    ;   field_error(Field, "expected a positive integer")
    ),
    (   Parsed >= 1
    ->  Value = Parsed
    ;   field_error(Field, "must be at least 1")
    ).

parse_year(Raw, Year) :-
    parse_positive_int_field(year, Raw, Parsed),
    current_year(Current),
    (   Parsed >= 1950,
        Parsed =< Current
    ->  Year = Parsed
    ;   format(string(Message),
               "Invalid field 'year': must be between 1950 and ~w.",
               [Current]),
        api_error(validation_error, Message)
    ).

parse_round(Raw, Round) :-
    parse_positive_int_field(round, Raw, Round).

current_year(Year) :-
    get_time(Now),
    format_time(atom(Text), '%Y', Now),
    atom_number(Text, Year).

valid_lap(Lap) :-
    integer(Lap),
    Lap >= 1,
    lap_time(_, Lap, _).

parse_strategy(Raw, Strategy) :-
    (   is_list(Raw)
    ->  true
    ;   field_error(strategy, "expected a list of compounds")
    ),
    (   Raw \== []
    ->  true
    ;   field_error(strategy, "must not be empty")
    ),
    maplist(strategy_compound, Raw, Strategy),
    length(Strategy, NumStints),
    max_stints(MaxStints),
    (   NumStints =< MaxStints
    ->  true
    ;   format(string(Message),
               "Invalid field 'strategy': must contain at most ~w stints.",
               [MaxStints]),
        api_error(validation_error, Message)
    ).

strategy_compound(Raw, Compound) :-
    (   atom(Raw)
    ->  Compound = Raw
    ;   string(Raw)
    ->  atom_string(Compound, Raw)
    ;   field_error(strategy, "compounds must be strings")
    ),
    (   tyre_compound(Compound)
    ->  true
    ;   format(string(Message),
               "Invalid field 'strategy': unknown tyre compound ~w.",
               [Compound]),
        api_error(validation_error, Message)
    ).

body_driver(Body, Driver) :-
    body_driver_field(driver, Body, Driver).

body_driver_field(Field, Body, Driver) :-
    require_field(Field, Body, Raw),
    parse_driver_field(Field, Raw, Driver).

body_lap(Body, Lap) :-
    body_lap_field(lap, Body, Lap).

body_lap_field(Field, Body, Lap) :-
    require_field(Field, Body, Raw),
    parse_lap_field(Field, Raw, Lap).

body_positive_int_field(Field, Body, Value) :-
    require_field(Field, Body, Raw),
    parse_positive_int_field(Field, Raw, Value).

body_strategy(Body, Strategy) :-
    require_field(strategy, Body, Raw),
    parse_strategy(Raw, Strategy).
