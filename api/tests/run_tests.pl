%% =====================================================================
%% F1 Race Reasoner - API Test Suite Entry Point
%% =====================================================================
%% Usage (from the repository root):
%%   swipl -g run_tests -t halt api/tests/run_tests.pl
%% =====================================================================

:- use_module(library(plunit)).
:- consult('api/tests/api_tests.pl').
