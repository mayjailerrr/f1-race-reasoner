# F1 RaceReasoner 🏎️

A declarative reasoning engine for Formula 1 race strategy and regulations, built with SWI-Prolog.

## Overview

**F1 RaceReasoner** is a logic-based system designed to model a subset of Formula 1 race scenarios. It allows users to query the legality of on-track actions, determine applicable penalties, and evaluate race strategies. 

Unlike imperative systems, this project focuses on the **"what"** rather than the **"how"**. It leverages Prolog's declarative nature, using facts, rules, and SLD resolution to deduce conclusions. It also features a metaprogramming component that returns a **proof tree explanation** for every query, making the reasoning process completely transparent and traceable.

## Features

- **Race State Modeling:** drivers, laps, tire compounds, stints, and race events (Safety Car, VSC, track limits).
- **Normative Reasoning:** evaluate if an action is legal or subject to a penalty based on a simplified F1 rulebook.
- **Strategy Evaluation:** generate and compare legal pit stop strategies based on time and tire degradation.
- **Explainable AI (XAI):** instead of just returning `true` or `false`, the system generates a readable proof tree using a custom meta-interpreter.
- **Declarative Core:** facts, rules, lists, recursion, SLD resolution, negation as failure, cut, arithmetic, deductive databases and metaprogramming.

## Tech Stack

- **Language:** [SWI-Prolog](https://www.swi-prolog.org/)
- **Paradigm:** Declarative Logic Programming
- **Testing:** `plunit` (native SWI-Prolog test framework)

## Project Structure

```text
F1-RaceReasoner/
├── data/               
│   └── base_scenario.pl        # Synthetic race facts (drivers, laps, events)
├── demos/              
│   └── demo.pl                 # Guided 5-section demo
├── docs/               
│   ├── scope.md                # MVP scope and out-of-scope items
│   ├── data-model.md           # Entities, predicates and arities
│   └── rules.md                # Rules, assumptions and limitations
├── src/                
│   ├── facts.pl                # Basic access predicates
│   ├── rules_legality.pl       # Legality rules (with NAF)
│   ├── rules_penalties.pl      # Penalty assignment (with cut)
│   ├── strategy.pl             # Strategy generation and evaluation
│   ├── explanation.pl          # Meta-interpreter (SLD proof trees)
│   └── pretty_print.pl         # Readable proof tree formatting
└── tests/              
    ├── run_tests.pl            # Test suite entry point
    └── *_tests.pl              # 69 tests across 8 modules
```

## Getting Started

### Prerequisites

You need SWI-Prolog installed on your system. 
- **Windows:** `winget install --id SWI-Prolog.SWI-Prolog -e`
- **macOS:** `brew install swi-prolog`
- **Linux:** `sudo apt-get install swi-prolog`

### Installation

1. Clone the repository:
   ```bash
   git clone https://github.com/mayjailerrr/f1-race-reasoner.git
   cd f1-race-reasoner
   ```

## Usage 

Load any module from the repository root, for example:
```bash
?- [src/rules_penalties].
?- penalty(leclerc, 3, P).
P = five_second_penalty.
```

### Legal queries with explanation

```bash
?- [src/explanation].
?- explain(penalty(hamilton, 7, P), Tree).
```
This prints the SLD proof tree to stdout and unifies Tree with the structured term.

### Strategy enumeration

```bash
?- [src/strategy].
?- findall(S, legal_strategy(leclerc, S), All), length(All, N).
N = 30.
?- best_strategy(verstappen, S, T).
S = [medium, soft],
T = 1415.0.
```

## Demo

A self-contained 5-section tour of the system (scenario, legality, penalties, strategy, explainability):
```bash
swipl -g demo -t halt demos/demo.pl
```

## Testing

The project uses SWI-Prolog's native `plunit` framework. From the repository root:

```bash
swipl -g run_tests -t halt tests/run_tests.pl
```
Expected output ends with All 69 tests passed.

## Documentation

- docs/scope.md — MVP scope and out-of-scope items

- docs/data-model.md — entities, predicates and arities

- docs/rules.md — rules, numeric assumptions and meta-interpreter limitations

## License

This project is for academic purposes.