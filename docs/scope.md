# Project Scope: F1 RaceReasoner

## 1. Project Overview

**F1 RaceReasoner** is a declarative reasoning engine built with SWI-Prolog. The system models a simplified subset of Formula 1 race scenarios to evaluate the legality of on-track actions, assign penalties, and determine optimal pit stop strategies. Furthermore, it provides a readable proof tree for every query using a custom meta-interpreter.

## 2. Minimum Viable Product (MVP)

The project will be considered **complete and functional** (MVP achieved) when the following end-to-end workflow is fully operational:

1. **Data Loading:** The system loads a synthetic race scenario (drivers, laps, events, tire compounds).
2. **Normative Reasoning:** The system can evaluate queries regarding track limits, overtaking under Safety Car/VSC, DRS deployment, VSC delta compliance, blue flags, and pit exit safety, returning the applicable penalty.
3. **Strategy Evaluation:** The system can generate legal pit stop strategies (using lists and recursion) and calculate the best strategy based on race time (using arithmetic and `findall/3`).
4. **Explainability (XAI):** The system returns a structured, readable proof tree explaining _why_ a specific penalty was assigned or _why_ a strategy is optimal.
5. **Validation:** The repository includes an automated test suite (`plunit`) and a reproducible CLI demo script.

## 3. Out of Scope (Explicitly NOT included)

To ensure a high-quality, focused deliverable, the following features are explicitly **out of scope** and will not be implemented:

- **Full FIA Regulations:** The system uses a simplified, synthetic subset of F1 rules (e.g., a basic track limits rule, a basic SC overtaking rule). It is not a legal simulator.
- **Real-time Network Data in the MVP:** The domain, API, and UI will not connect to live timing APIs or real telemetry feeds. Their default data remains static Prolog facts. The post-MVP extension streams a deterministic replay clock over cached fixtures; that is simulated real-time, not a network feed, and does not change the MVP. OpenF1 is an optional, authenticated input, not a requirement.
- **Probabilistic Reasoning:** The system uses deterministic logic. It will not calculate probabilities of rain or the likelihood of a mechanical failure.

## 4. Declarative Coverage (Academic Requirements)

This project explicitly demonstrates the following declarative programming concepts covered in the course:

| Concept                 | Implementation in F1 RaceReasoner                              |
| :---------------------- | :------------------------------------------------------------- |
| **Facts and Rules**     | `data/base_scenario.pl`, `src/rules_legality.pl`               |
| **Lists and Recursion** | Generation of pit stop strategies in `src/strategy.pl`         |
| **SLD Resolution**      | Core Prolog execution and traceable via `src/explanation.pl`   |
| **Negation as Failure** | Used for defining legal actions (`\+ illegal_action`)          |
| **Cut (`!`)**           | Used in penalty assignment to ensure determinism               |
| **Arithmetic**          | Calculation of race times, tire degradation, and pit stop loss |
| **Deductive Databases** | The race state is modeled as a deductive database              |
| **Metaprogramming**     | A custom meta-interpreter (`solve/2`) to build proof trees     |

## 5. Definition of Done (General)

For the project to be submitted, the following criteria must be met:

- The code loads without errors or warnings in SWI-Prolog.
- The automated test suite runs successfully (`All tests passed`).
- The `README.md` provides clear instructions on how to run the demo.
- The final report and presentation slides are completed.

## 6. Post-MVP Extension

- **HTTP/JSON API:** A typed adapter in `api/` exposes the existing domain
  modules over HTTP. It validates inputs and never accepts arbitrary Prolog
  goals.
- **Graphical User Interface (GUI):** The MVP remains the CLI-only declarative
  reasoning engine documented in the original scope. The web UI in `frontend/`
  is an engineering extension that demonstrates the domain modules can be
  consumed by a real client without modifying `src/` or `data/`.
- **Source-Agnostic Ingester:** A standalone TypeScript service in `ingester/`
  normalizes a selected source into SQLite. Jolpica-F1 is the primary historical
  source; replay fixtures are mandatory for demos; OpenF1 is optional and opt-in
  via `INGESTER_SOURCE`. The current code ships the Jolpica, OpenF1, and
  fixture/replay adapters; Jolpica is the default source. The shipped catalogue
  snapshot covers 2025; a complete historical database is a paced, resumable
  SQLite backfill planned as follow-up work. The delivered demo does not depend
  on it. See [data-sources.md](data-sources.md) §9–§10.
- **Live Scenario Adapter:** A read-only Prolog layer in `live/` exposes the
  latest cached session through the scenario contract as `scenario(live)`.
  It does not modify `src/` or `data/`, and it does not poll a network source.
- **Deterministic Replay:** A replay runner in `ingester/replay/` writes a JSON
  fixture into the cache at 1x, 10x, or 100x. It is the mandatory demo and CI
  path. The registered `replay_2024_monza` and `replay_2024_spa` names let the
  API and `/live` page consume a replay as a scenario without changing the
  domain or touching the network.

The extension does not change the MVP criteria in §2 or the exclusions in §3.
Implementation boundaries and dependency rules are documented in
[architecture.md](architecture.md); runtime instructions are in
[../README.md](../README.md).
