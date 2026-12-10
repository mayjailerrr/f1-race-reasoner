%% =====================================================================
%% F1 Race Reasoner - Live Event Translation
%% =====================================================================
%% Translate OpenF1 race-control rows into the domain event/4 and
%% track_status/2 shapes. OpenF1 does not expose stable domain events,
%% so the mapping is deliberately conservative and message-driven.
%% =====================================================================

:- module(live_events, [
    event/4,
    track_status/2,
    current_weather/2
]).

:- use_module(library(lists), [member/2]).
:- use_module(live_db).
:- use_module(live_names).

%% event(?Lap, ?Type, ?Driver, ?Details) is nondet.
%
%  Map race-control messages to the domain event vocabulary:
%  track_limits, unsafe_release, and overtake.
%
event(Lap, Type, Driver, Details) :-
    with_connection(event_db(Lap, Type, Driver, Details)).

event_db(Lap, Type, Driver, Details) :-
    live_db:latest_session_key(SessionKey),
    format(atom(Sql),
           "SELECT e.lap_number, e.driver_number, e.category, e.flag, e.sector, e.message, d.full_name, d.last_name, d.name_acronym FROM event e JOIN driver d ON d.session_key = e.session_key AND d.driver_number = e.driver_number WHERE e.session_key = ~w AND e.lap_number IS NOT NULL AND e.driver_number IS NOT NULL",
           [SessionKey]),
    live_db:query(Sql,
                  row(Lap0, _, Category, Flag, Sector, Message,
                      FullName, LastName, Acronym)),
    Lap0 = Lap,
    live_names:driver_name_atom(FullName, LastName, Acronym, Driver0),
    Driver0 = Driver,
    event_type(Category, Flag, Message, Sector, Type, Details).

event_type(_, _, Message, Sector, track_limits, Details) :-
    message_contains(Message, 'TRACK LIMITS'),
    !,
    turn_details(Sector, Details).
event_type(_, _, Message, _, unsafe_release, released_into(unknown)) :-
    message_contains(Message, 'UNSAFE RELEASE'),
    !.
event_type(_, _, Message, _, overtake, overtook(unknown)) :-
    message_contains(Message, 'OVERTAKE'),
    !.

%% track_status(?Lap, ?Status) is nondet.
%
%  Map Safety Car and Virtual Safety Car messages to sc and vsc.
%
track_status(Lap, Status) :-
    with_connection(track_status_db(Lap, Status)).

track_status_db(Lap, Status) :-
    live_db:latest_session_key(SessionKey),
    format(atom(Sql),
           "SELECT lap_number, category, flag, message FROM event WHERE session_key = ~w AND lap_number IS NOT NULL",
           [SessionKey]),
    live_db:query(Sql, row(Lap0, Category, Flag, Message)),
    Lap0 = Lap,
    track_status_type(Category, Flag, Message, Status).

track_status_type(_, _, Message, vsc) :-
    message_contains(Message, 'VIRTUAL SAFETY CAR'),
    !.
track_status_type(_, _, Message, sc) :-
    message_contains(Message, 'SAFETY CAR'),
    !.

turn_details(Sector, Details) :-
    integer(Sector),
    Sector > 0,
    !,
    format(atom(Details), 'turn_~w', [Sector]).
turn_details(_, unknown).

%% current_weather(-Lap, -Condition) is det.
%
%  Latest weather-related race-control message in the session. The
%  message vocabulary is intentionally conservative; when no weather
%  message exists the session defaults to dry.
%
current_weather(Lap, Condition) :-
    with_connection(current_weather_db(Lap, Condition)).

current_weather_db(Lap, Condition) :-
    live_db:latest_session_key(SessionKey),
    format(atom(Sql),
           "SELECT lap_number, message FROM event WHERE session_key = ~w AND lap_number IS NOT NULL AND message IS NOT NULL ORDER BY lap_number DESC, rowid DESC",
           [SessionKey]),
    (   live_db:query(Sql, row(Lap0, Message)),
        weather_condition(Message, Condition0)
    ->  Lap = Lap0,
        Condition = Condition0
    ;   Lap = 0,
        Condition = dry
    ).

weather_condition(Message, dry) :-
    message_contains_any(Message,
                         ['TRACK SURFACE: DRY', 'TRACK DRY', 'TRACK IS DRY',
                          'DRYING']),
    !.
weather_condition(Message, wet) :-
    message_contains_any(Message,
                         ['TRACK SURFACE: WET', 'TRACK WET', 'WET TRACK',
                          'TRACK IS WET', 'RAIN']),
    !.
weather_condition(Message, intermediate) :-
    message_contains_any(Message,
                         ['TRACK SURFACE: DAMP', 'TRACK DAMP', 'DAMP',
                          'INTERMEDIATE']).

message_contains_any(Message, Needles) :-
    member(Needle, Needles),
    message_contains(Message, Needle),
    !.

message_contains(Value, Needle) :-
    live_names:text_atom(Value, Atom),
    upcase_atom(Atom, Upper),
    sub_atom(Upper, _, _, _, Needle).
