%% =====================================================================
%% F1 Race Reasoner - API Errors
%% =====================================================================
%% Uniform JSON error replies for the HTTP adapter. Public error codes
%% are uppercase; api/2 arguments use lowercase atoms so callers can
%% throw api_error(timeout, Message) and get a TIMEOUT JSON payload.
%% =====================================================================

:- module(errors, [
    api_error/2,
    reply_error/2,
    reply_error/3,
    throw_api_error/3,
    reply_exception/1
]).

:- use_module(library(http/http_json)).

%% api_error(+Code, +Message) is det.
%
%  Throw an API error. Code is an atom or string such as bad_request,
%  validation_error, not_found, timeout or internal_error.
%
api_error(Code, Message) :-
    throw(error(api_error(Code, Message), _)).

%% reply_error(+Status, +Error) is det.
%
%  Reply with the documented error envelope:
%      {"error":{"code":"...","message":"..."}}
%  Error is normally api_error(Code, Message). The Code-Message form is
%  accepted as a convenience.
%
reply_error(Status, api_error(Code, Message)) :-
    !,
    reply_error_payload(Status, Code, Message).
reply_error(Status, Code-Message) :-
    !,
    reply_error_payload(Status, Code, Message).

%% reply_error(+Status, +Code, +Message) is det.
%
%  Backwards-compatible three-argument form used by older handlers.
%
reply_error(Status, Code, Message) :-
    reply_error_payload(Status, Code, Message).

%% throw_api_error(+Status, +Code, +Message) is det.
%
%  Legacy thrower retained for compatibility. New code should use
%  api_error/2 so the HTTP status is derived from the error code.
%
throw_api_error(Status, Code, Message) :-
    throw(error(api(Status, Code, Message), _)).

%% reply_exception(+Error) is det.
%
%  Translate an uncaught exception into the documented error envelope.
%
reply_exception(Error) :-
    map_exception(Error, Status, Code, Message),
    reply_error(Status, api_error(Code, Message)).

map_exception(error(api(Status, Code, Message), _),
              Status, Code, Message) :-
    !.
map_exception(error(api_error(Code, Message), _),
              Status, Code, Message) :-
    !,
    status_for_code(Code, Status).
map_exception(error(syntax_error(_), _),
              400, bad_request,
              "The request body is not valid JSON.") :-
    !.
map_exception(error(type_error(_, _), _),
              400, validation_error,
              "A request value has the wrong type.") :-
    !.
map_exception(_, 500, internal_error, "An unexpected error occurred.").

status_for_code(Code, Status) :-
    code_atom(Code, Atom),
    (   status_for(Atom, Status)
    ->  true
    ;   Status = 500
    ).

status_for(bad_request, 400).
status_for(validation_error, 422).
status_for(not_found, 404).
status_for(method_not_allowed, 405).
status_for(timeout, 408).
status_for(rate_limited, 503).
status_for(internal_error, 500).

reply_error_payload(Status, Code, Message) :-
    code_json(Code, JsonCode),
    message_text(Message, Text),
    catch(reply_json_dict(_{error: _{code: JsonCode, message: Text}},
                          [status(Status)]),
          _,
          true).

code_json(Code, JsonCode) :-
    code_atom(Code, Atom),
    (   code_map(Atom, JsonCode)
    ->  true
    ;   upcase_atom(Atom, JsonCode)
    ).

code_map(bad_request, 'BAD_REQUEST').
code_map(validation_error, 'VALIDATION_ERROR').
code_map(not_found, 'NOT_FOUND').
code_map(timeout, 'TIMEOUT').
code_map(rate_limited, 'RATE_LIMITED').
code_map(internal_error, 'INTERNAL_ERROR').

code_atom(Code, Atom) :-
    (   atom(Code)
    ->  Atom = Code
    ;   string(Code)
    ->  atom_string(Atom, Code)
    ;   Atom = internal_error
    ).

message_text(Message, Text) :-
    (   string(Message)
    ->  Text = Message
    ;   atom(Message)
    ->  atom_string(Message, Text)
    ;   format(string(Text), "~w", [Message])
    ).
