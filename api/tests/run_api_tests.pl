%% =====================================================================
%% F1 Race Reasoner - API Test Suite Entry Point
%% =====================================================================
%% Thin loader for api/tests/*_tests.pl.
%%
%% Usage (from the repository root):
%%   swipl -g run_tests -t halt api/tests/run_api_tests.pl
%% =====================================================================

:- use_module(library(plunit)).
:- use_module(library(apply)).
:- use_module(library(filesex)).

loader_file(File) :-
    file_base_name(File, Base),
    (   Base == 'run_api_tests.pl'
    ;   Base == 'run_tests.pl'
    ).

:- expand_file_name('api/tests/*_tests.pl', Files0),
   exclude(loader_file, Files0, Files),
   maplist(consult, Files).
