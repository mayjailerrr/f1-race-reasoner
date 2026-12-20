%% =====================================================================
%% F1 Race Reasoner - Live Event Translation
%% =====================================================================
%% Translate OpenF1 race-control rows into the domain event/4 and
%% track_status/2 shapes. OpenF1 does not expose stable domain events,
%% so the mapping is deliberately conservative and message-driven.
%% =====================================================================

:- module(live_events, [
    event/4,
    event_mapping/6,
    track_status/2,
    current_weather/2,
    current_weather/3
]).

:- use_module(library(lists), [member/2]).
:- use_module(live_db).
:- use_module(live_names).

%% event(?Lap, ?Type, ?Driver, ?Details) is nondet.
%
%  Map race-control messages to the domain event vocabulary:
%  track_limits, unsafe_release, overtake, blue_flag, and vsc_delta.
%  Messages outside this honest subset produce no event and therefore
%  never fabricate a penalty.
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
    event_mapping(Category, Flag, Message, Sector, Type, Details).

%% event_mapping(+Category, +Flag, +Message, +Sector, -Type, -Details) is semidet.
%
%  Pure message classifier used by both the cached fact reader and the
%  live stream. Unmapped messages fail instead of producing a domain event.
%
event_mapping(Category, Flag, Message, Sector, Type, Details) :-
    event_type(Category, Flag, Message, Sector, Type, Details).

event_type(_, _, Message, Sector, track_limits, Details) :-
    message_contains(Message, 'TRACK LIMITS'),
    !,
    turn_details(Message, Sector, Details).
event_type(_, _, Message, _, unsafe_release, released_into(unknown)) :-
    message_contains(Message, 'UNSAFE RELEASE'),
    !.
event_type(_, _, Message, _, overtake, overtook(unknown)) :-
    message_contains(Message, 'OVERTAKE'),
    !.
event_type(_, _, Message, _, blue_flag, ignored(unknown)) :-
    message_contains(Message, 'BLUE FLAG'),
    message_contains(Message, 'IGNORED'),
    !.
event_type(_, _, Message, _, vsc_delta, delta(Delta)) :-
    message_contains(Message, 'VSC DELTA'),
    !,
    vsc_delta_value(Message, Delta).

vsc_delta_value(Message, Delta) :-
    live_names:text_atom(Message, Atom),
    atom_string(Atom, Text),
    split_string(Text, " \t\r\n:=,", " \t\r\n:=,", Tokens),
    member(Token, Tokens),
    atom_string(TokenAtom, Token),
    catch(atom_number(TokenAtom, Value), _, fail),
    number(Value),
    Value > 0,
    !,
    Delta = Value.
vsc_delta_value(_, 0.0).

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
track_status_type(_, _, Message, vsc) :-
    message_contains(Message, 'UNDER VSC'),
    !.
track_status_type(_, _, Message, sc) :-
    message_contains(Message, 'SAFETY CAR'),
    !.

turn_details(Message, Sector, Details) :-
    turn_number(Message, Sector, Turn),
    !,
    format(atom(Details), 'turn_~w', [Turn]).
turn_details(_, _, unknown).

turn_number(_, Sector, Sector) :-
    integer(Sector),
    Sector > 0,
    !.
turn_number(Message, _, Turn) :-
    live_names:text_atom(Message, Atom),
    upcase_atom(Atom, Upper),
    atom_string(Upper, Text),
    sub_string(Text, Before, 4, After, "TURN"),
    Start is Before + 4,
    sub_string(Text, Start, After, 0, Trailing),
    split_string(Trailing, " \t\r\n", " \t\r\n", [Token|_]),
    atom_string(TurnAtom, Token),
    catch(atom_number(TurnAtom, Value), _, fail),
    integer(Value),
    Value > 0,
    Turn = Value.

%% current_weather(-Lap, -Condition) is det.
%
%  Latest weather-related race-control message in the session. The
%  message vocabulary is intentionally conservative; when no weather
%  message exists the session defaults to dry.
%
current_weather(Lap, Condition) :-
    with_connection(
        ( live_db:latest_session_key(SessionKey),
          current_weather_db(SessionKey, Lap, Condition) )).

current_weather(SessionKey, Lap, Condition) :-
    with_connection(current_weather_db(SessionKey, Lap, Condition)).

current_weather_db(SessionKey, Lap, Condition) :-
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
