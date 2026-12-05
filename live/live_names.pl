%% =====================================================================
%% F1 Race Reasoner - Live Name Normalization
%% =====================================================================
%% OpenF1 stores display names and team labels. The domain contract uses
%% lowercase atoms such as leclerc and ferrari, so this module normalizes
%% the SQLite values without changing src/.
%% =====================================================================

:- module(live_names, [
    driver_name_atom/4,
    team_name_atom/2,
    text_atom/2
]).

:- use_module(library(lists), [delete/3, last/2]).

%% driver_name_atom(+FullName, +LastName, +Acronym, -Driver) is semidet.
%
%  Prefer last_name, then the final token of full_name, then the
%  three-letter acronym. The result is a lowercase identifier such as
%  leclerc or antonelli.
%
driver_name_atom(FullName, LastName, Acronym, Driver) :-
    (   name_candidate(LastName, Raw)
    ->  true
    ;   name_candidate(FullName, Full)
    ->  last_token(Full, Raw)
    ;   name_candidate(Acronym, Raw)
    ),
    normalize_identifier(Raw, Driver).

%% text_atom(+Value, -Atom) is semidet.
%
%  Convert a non-null SQLite text value to an atom.
%
text_atom(Value, Atom) :-
    name_candidate(Value, Atom).

%% team_name_atom(+Name, -Team) is semidet.
%
%  Normalize a team label to a lowercase atom with underscores, removing
%  the common racing suffixes so Red Bull Racing becomes red_bull.
%
team_name_atom(Name, Team) :-
    name_candidate(Name, Raw),
    normalize_identifier(Raw, Normalized),
    strip_team_suffix(Normalized, Team).

name_candidate(Value, Atom) :-
    \+ is_null(Value),
    to_atom(Value, Atom0),
    Atom0 \== '',
    Atom = Atom0.

is_null(Value) :-
    (   var(Value)
    ;   Value == '$null$'
    ;   Value == null
    ;   Value == ''
    ).

to_atom(Value, Atom) :-
    atom(Value),
    !,
    Atom = Value.
to_atom(Value, Atom) :-
    string(Value),
    !,
    atom_string(Atom, Value).
to_atom(Value, Atom) :-
    number(Value),
    !,
    term_to_atom(Value, Atom).

last_token(Value, Token) :-
    to_atom(Value, Atom),
    split_string(Atom, " \t", " \t", Parts0),
    delete(Parts0, '', Parts),
    last(Parts, Token).

normalize_identifier(Value, Atom) :-
    to_atom(Value, Atom0),
    downcase_atom(Atom0, Lower),
    atom_chars(Lower, Chars),
    normalize_chars(Chars, NormalizedChars),
    atomic_list_concat(NormalizedChars, Atom).

normalize_chars([], []).
normalize_chars([Char|Chars], [Char|Rest]) :-
    char_type(Char, alnum),
    !,
    normalize_chars(Chars, Rest).
normalize_chars([_|Chars], ['_'|Rest]) :-
    normalize_chars(Chars, Rest).

strip_team_suffix(Name, Team) :-
    (   atom_concat(Base, '_racing', Name),
        Base \== ''
    ->  Team = Base
    ;   atom_concat(Base, '_f1_team', Name),
        Base \== ''
    ->  Team = Base
    ;   atom_concat(Base, '_formula_one_team', Name),
        Base \== ''
    ->  Team = Base
    ;   Team = Name
    ).
