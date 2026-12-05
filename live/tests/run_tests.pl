%% =====================================================================
%% F1 Race Reasoner - Live Test Suite Entry Point
%% =====================================================================
%% Usage (from the repository root):
%%   swipl -g run_tests -t halt live/tests/run_tests.pl
%% =====================================================================

:- use_module(library(apply)).
:- use_module(library(filesex)).
:- use_module(library(plunit)).

loader_file(File) :-
    file_base_name(File, Base),
    Base == 'run_tests.pl'.

:- expand_file_name('live/tests/*_tests.pl', Files0),
   exclude(loader_file, Files0, Files),
   maplist(consult, Files).
