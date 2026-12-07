%% =====================================================================
%% F1 Race Reasoner - Jolpica Catalogue Client
%% =====================================================================
%% Minimal transport for the season catalogue endpoints. Production
%% reads Jolpica-F1 over HTTP; tests point fixture_dir/1 at local JSON
%% responses so no request leaves the process.
%% =====================================================================

:- module(jolpica_client, [
    get_json/2,
    set_fixture_dir/1,
    clear_fixture_dir/0,
    fixture_dir/1
]).

:- use_module(library(http/http_open)).
:- use_module(library(http/json)).
:- use_module(errors).

:- dynamic fixture_dir/1.

get_json(Path, Json) :-
    (   fixture_dir(_)
    ->  fixture_json(Path, Json)
    ;   catch(http_json(Path, Json), Error, transport_error(Error))
    ).

set_fixture_dir(Dir) :-
    retractall(fixture_dir(_)),
    assertz(fixture_dir(Dir)).

clear_fixture_dir :-
    retractall(fixture_dir(_)).

fixture_json(Path, Json) :-
    fixture_file(Path, File),
    catch(
        setup_call_cleanup(
            open(File, read, Stream, [encoding(utf8)]),
            json_read_dict(Stream, Json, []),
            close(Stream)
        ),
        Error,
        fixture_error(File, Error)
    ).

fixture_file(Path, File) :-
    fixture_dir(Dir),
    path_text(Path, Text),
    split_string(Text, "?", "", [PathOnly|_]),
    atom_string(PathAtom, PathOnly),
    atom_concat('/ergast/f1/', Relative, PathAtom),
    directory_file_path(Dir, Relative, File).

http_json(Path, Json) :-
    base_url(Base),
    atom_concat(Base, Path, URL),
    setup_call_cleanup(
        http_open(
            URL,
            Stream,
            [ status_code(Status),
              timeout(4),
              request_header('User-Agent'-'F1-RaceReasoner/0.1'),
              request_header(accept-'application/json')
            ]
        ),
        (   http_status(Status),
            json_read_dict(Stream, Json, [])
        ),
        close(Stream)
    ).

http_status(200) :-
    !.
http_status(404) :-
    api_error(not_found, "No Jolpica-F1 data is available for this request.").
http_status(Status) :-
    format(string(Message),
           "Jolpica-F1 returned HTTP ~w for this request.",
           [Status]),
    api_error(internal_error, Message).

base_url(Base) :-
    (   catch(getenv('JOLPICA_BASE_URL', Raw), _, fail),
        Raw \== ''
    ->  atom_string(Value, Raw)
    ;   Value = 'https://api.jolpi.ca'
    ),
    strip_trailing_slash(Value, Base).

strip_trailing_slash(Value, Stripped) :-
    (   atom_concat(Stripped, '/', Value)
    ->  true
    ;   Stripped = Value
    ).

path_text(Path, Text) :-
    (   atom(Path)
    ->  atom_string(Path, Text)
    ;   string(Path)
    ->  Text = Path
    ;   format(string(Text), "~w", [Path])
    ).

fixture_error(_, error(existence_error(source_sink, _), _)) :-
    !,
    api_error(not_found, "No Jolpica-F1 fixture exists for this request.").
fixture_error(_, Error) :-
    throw(Error).

transport_error(Error) :-
    (   Error = error(api_error(_, _), _)
    ->  throw(Error)
    ;   Error = error(existence_error(source_sink, _), _)
    ->  api_error(internal_error, "Jolpica-F1 could not be reached.")
    ;   api_error(internal_error,
                  "Jolpica-F1 returned an invalid response.")
    ).
