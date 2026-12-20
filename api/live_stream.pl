:- module(live_stream, [
    stream/1
]).

:- use_module(library(lists), [member/2]).
:- use_module(library(http/json)).
:- use_module('../live/live_timing').
:- use_module('../live/live_events').
:- use_module('../src/rules_penalties').
:- use_module(scenario_context).

%% stream(+Scope) is det.
%
%  Scope is latest or scope(Season, Round). The HTTP adapter validates
%  the query string before calling this predicate so invalid scopes are
%  rejected with a JSON error before SSE headers are written.
%
stream(Scope) :-
    write_headers,
    catch(start_stream(Scope), Error, stream_error(Error)).

stream_error(stream_closed) :-
    !.
stream_error(Error) :-
    print_message(warning, Error).

start_stream(Scope) :-
    initial_state(Scope, State),
    (   State == closed
    ->  true
    ;   stream_loop(Scope, State, 0)
    ).

initial_state(Scope, State) :-
    (   live_timing:session_for_scope(Scope, Session)
    ->  emit(session, Session),
        get_dict(sessionKey, Session, SessionKey),
        live_timing:timing_board(SessionKey, Timing),
        emit(timing, _{timing: Timing, initial: true}),
        live_timing:current_clock(SessionKey, Clock),
        emit(clock, _{simElapsedMs: Clock}),
        live_timing:track_board(SessionKey, Track),
        emit_initial_track(Track),
        live_timing:intervals(SessionKey, Intervals),
        emit_initial_intervals(Intervals),
        live_timing:max_event_cursor(SessionKey, Cursor),
        State = state(Session, Timing, Cursor, Clock, Track, Intervals)
    ;   emit(error, _{error: "No live session is available."}),
        State = closed
    ).

emit_initial_track(null) :-
    !.
emit_initial_track(Track) :-
    emit(track, _{track: Track, initial: true}).

emit_initial_intervals([]) :-
    !.
emit_initial_intervals(Intervals) :-
    emit(interval, _{interval: Intervals, initial: true}).

stream_loop(Scope, State, Count) :-
    sleep(1),
    catch(
        stream_tick(Scope, State, Count, Next, NextCount),
        stream_closed,
        Next = closed
    ),
    (   Next == closed
    ->  true
    ;   stream_loop(Scope, Next, NextCount)
    ).

stream_tick(Scope, State, Count, Next, NextCount) :-
    keep_alive,
    (   Count >= 2
    ->  poll(Scope, State, Next),
        NextCount = 0
    ;   Next = State,
        NextCount is Count + 1
    ).

poll(Scope, State0, State) :-
    State0 = state(Session0, Timing0, Cursor0, Clock0, Track0, Intervals0),
    (   live_timing:session_for_scope(Scope, Session)
    ->  true
    ;   Session = null
    ),
    (   Session == null
    ->  State = state(null, Timing0, Cursor0, Clock0, Track0, Intervals0)
    ;   (   Session \=@= Session0
        ->  emit(session, Session)
        ;   true
        ),
        get_dict(sessionKey, Session, SessionKey),
        live_timing:current_clock(SessionKey, Clock),
        (   Clock =:= Clock0
        ->  true
        ;   emit(clock, _{simElapsedMs: Clock})
        ),
        live_timing:timing_board(SessionKey, Timing),
        row_changes(Timing0, Timing, Changed, Removed),
        (   Changed == [],
            Removed == []
        ->  true
        ;   emit(timing, _{timing: Changed, removed: Removed})
        ),
        live_timing:track_board(SessionKey, Track),
        (   Track =@= Track0
        ->  true
        ;   emit(track, _{track: Track})
        ),
        live_timing:intervals(SessionKey, Intervals),
        row_changes(Intervals0, Intervals, IntervalChanged, IntervalRemoved),
        (   IntervalChanged == [],
            IntervalRemoved == []
        ->  true
        ;   emit(interval,
                _{interval: IntervalChanged, removed: IntervalRemoved})
        ),
        live_timing:events_since(SessionKey, Cursor0, Events, Cursor),
        forall(member(Event, Events), emit_event(Event)),
        State = state(Session, Timing, Cursor, Clock, Track, Intervals)
    ).

row_for_driver(Rows, Key, Row) :-
    member(Row, Rows),
    get_dict(driverNumber, Row, Key),
    !.

row_changes(Old, New, Changed, Removed) :-
    findall(Key,
            (   member(OldRow, Old),
                get_dict(driverNumber, OldRow, Key),
                \+ row_for_driver(New, Key, _)
            ),
            Removed),
    findall(NewRow,
            (   member(NewRow, New),
                get_dict(driverNumber, NewRow, Key),
                (   row_for_driver(Old, Key, OldRow)
                ->  OldRow \=@= NewRow
                ;   true
                )
            ),
            Changed).

emit_event(Event) :-
    emit(event, _{event: Event}),
    (   event_penalty(Event, Penalty)
    ->  get_dict(driver, Event, Driver),
        get_dict(lap, Event, Lap),
        emit(penalty, _{penalty: Penalty,
                        driver: Driver,
                        lap: Lap,
                        event: Event})
    ;   true
    ).

event_penalty(Event, Penalty) :-
    get_dict(driver, Event, Driver),
    Driver \== null,
    get_dict(lap, Event, Lap),
    integer(Lap),
    get_dict(category, Event, Category),
    get_dict(flag, Event, Flag),
    get_dict(message, Event, Message),
    Message \== null,
    get_dict(sector, Event, Sector),
    once(live_events:event_mapping(Category, Flag, Message, Sector, _, _)),
    catch(
        scenario_context:with_scenario(
            live,
            rules_penalties:penalty(Driver, Lap, FoundPenalty)
        ),
        _,
        fail
    ),
    Penalty = FoundPenalty.

write_headers :-
    format('Content-Type: text/event-stream~n', []),
    format('Cache-Control: no-cache~n', []),
    format('Connection: keep-alive~n', []),
    format('X-Accel-Buffering: no~n', []),
    format('~n', []),
    flush_output.

emit(Event, Data) :-
    (   catch(emit_unsafe(Event, Data), _, fail)
    ->  true
    ;   throw(stream_closed)
    ).

emit_unsafe(Event, Data) :-
    format('event: ~w~n', [Event]),
    format('data: ', []),
    json_write_dict(current_output, Data, [width(0)]),
    format('~n~n', []),
    flush_output.

keep_alive :-
    (   catch((format(': keep-alive~n~n', []), flush_output), _, fail)
    ->  true
    ;   throw(stream_closed)
    ).
