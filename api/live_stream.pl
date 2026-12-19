:- module(live_stream, [
    stream/1
]).

:- use_module(library(lists), [member/2]).
:- use_module(library(http/json)).
:- use_module('../live/live_timing').
:- use_module('../live/live_events').
:- use_module('../src/rules_penalties').
:- use_module(scenario_context).

stream(_Request) :-
    write_headers,
    catch(start_stream, Error, stream_error(Error)).

stream_error(stream_closed) :-
    !.
stream_error(Error) :-
    print_message(warning, Error).

start_stream :-
    initial_state(State),
    (   State == closed
    ->  true
    ;   stream_loop(State, 0)
    ).

initial_state(State) :-
    (   live_timing:current_session(Session)
    ->  emit(session, Session),
        live_timing:timing_board(Timing),
        emit(timing, _{timing: Timing, initial: true}),
        live_timing:current_clock(Clock),
        emit(clock, _{simElapsedMs: Clock}),
        live_timing:max_event_cursor(Cursor),
        State = state(Session, Timing, Cursor, Clock)
    ;   emit(error, _{error: "No live session is available."}),
        State = closed
    ).

stream_loop(State, Count) :-
    sleep(1),
    catch(
        stream_tick(State, Count, Next, NextCount),
        stream_closed,
        Next = closed
    ),
    (   Next == closed
    ->  true
    ;   stream_loop(Next, NextCount)
    ).

stream_tick(State, Count, Next, NextCount) :-
    keep_alive,
    (   Count >= 2
    ->  poll(State, Next),
        NextCount = 0
    ;   Next = State,
        NextCount is Count + 1
    ).

poll(state(Session0, Timing0, Cursor0, Clock0), state(Session, Timing, Cursor, Clock)) :-
    (   live_timing:current_session(Session)
    ->  true
    ;   Session = null
    ),
    (   Session \== null,
        Session \=@= Session0
    ->  emit(session, Session)
    ;   true
    ),
    live_timing:current_clock(Clock),
    (   Clock =:= Clock0
    ->  true
    ;   emit(clock, _{simElapsedMs: Clock})
    ),
    live_timing:timing_board(Timing),
    timing_changes(Timing0, Timing, Changed, Removed),
    (   Changed == [],
        Removed == []
    ->  true
    ;   emit(timing, _{timing: Changed, removed: Removed})
    ),
    live_timing:events_since(Cursor0, Events, Cursor),
    forall(member(Event, Events), emit_event(Event)).

timing_changes(Old, New, Changed, Removed) :-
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

row_for_driver(Rows, Key, Row) :-
    member(Row, Rows),
    get_dict(driverNumber, Row, Key),
    !.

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
