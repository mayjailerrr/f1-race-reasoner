%% =====================================================================
%% F1 Race Reasoner - Replay Control State
%% =====================================================================
%% Persist and read the replay play/pause state and speed multiplier in
%% the shared SQLite cache. The replay runner polls this table before
%% every frame; the HTTP adapter is the only writer.
%% =====================================================================

:- module(live_control, [
    control_state/1,
    set_state/1,
    set_speed/1
]).

:- use_module('../live/live_db').

%% control_state(-Json) is det.
%
%  Return the current replay control state. Missing rows or an absent
%  table fall back to playing at the default speed.
%
control_state(_{state: State, speed: Speed}) :-
    control_value(state, RawState, playing),
    state_value(RawState, State),
    control_value(speed, RawSpeed, 10),
    speed_value(RawSpeed, Speed).

%% set_state(+State) is det.
%
%  Persist playing or paused.
%
set_state(State) :-
    (   State == playing
    ;   State == paused
    ),
    write_control(state, State).

%% set_speed(+Speed) is det.
%
%  Persist a speed multiplier in the documented range.
%
set_speed(Speed) :-
    number(Speed),
    Speed >= 0.1,
    Speed =< 1000,
    write_control(speed, Speed).

control_value(Key, Value, Default) :-
    format(atom(Sql),
           "SELECT value FROM replay_control WHERE key = '~w'",
           [Key]),
    (   catch(once(live_db:query(Sql, row(Raw))), _, fail)
    ->  Value = Raw
    ;   Value = Default
    ).

state_value(Raw, State) :-
    text_atom(Raw, Atom),
    (   Atom == paused
    ->  State = paused
    ;   State = playing
    ).

speed_value(Raw, Speed) :-
    (   text_atom(Raw, Atom),
        catch(atom_number(Atom, Parsed), _, fail),
        number(Parsed),
        Parsed >= 0.1,
        Parsed =< 1000
    ->  Speed = Parsed
    ;   Speed = 10
    ).

text_atom(Value, Atom) :-
    (   atom(Value)
    ->  Atom = Value
    ;   string(Value)
    ->  atom_string(Atom, Value)
    ;   number(Value)
    ->  number_string(Value, Atom)
    ;   fail
    ).

write_control(Key, Value) :-
    ensure_table,
    format(atom(Text), "~w", [Value]),
    format(atom(Sql),
           "INSERT INTO replay_control (key, value, updated_at) VALUES ('~w', '~w', strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at",
           [Key, Text]),
    once(live_db:query(Sql, _)).

ensure_table :-
    (   catch(live_db:table_exists(replay_control), _, fail)
    ->  true
    ;   live_db:query(
            "CREATE TABLE IF NOT EXISTS replay_control (key TEXT PRIMARY KEY, value TEXT NOT NULL, updated_at TEXT NOT NULL)",
            _)
    ).
