---
title: "ADR: Placid Phase 1 Architectural Consolidation & Reflexive Engineering Operating Environment"
status: "active"
created: 2026-11-25
updated: 2026-11-25
author: "Naveen"
scribe: "Antigravity"
tags: [adr, architecture, consolidation, reflexivity, linkml, temporal, poka-yoke]
---

# ADR: Placid Phase 1 Architectural Consolidation & Reflexive Engineering Operating Environment

## Context and Problem Statement
Phase 0 forensic audit and Phase 0.1 audit validation revealed that Placid suffered from an architectural split-brain state:
1. **Universe A (SDLC Factory Line):** `crates/core-rust`, `services/engine-py`, and `packages/ui-perspectives` attempted to model a multi-perspective SDLC assembly line, but operated with simulated agent steps, zero FFI binding to Rust, a disconnected UI that makes zero backend network calls, and in-memory non-durable LangGraph state.
2. **Universe B (Polymath Code Intelligence):** `packages/graph-pipeline` and `packages/graph-viewer` implemented formal LinkML, RDF, SHACL, SCIP, Tree-sitter, and Dependency-Cruiser code graphs, but were completely disconnected from Universe A, had missing root configs, and fell back to hardcoded external paths (`c:/x`).
3. **Core Product Redefinition:** Placid is not merely an agent launcher or code graph viewer; it is a **reusable, reflexive engineering operating environment** enabling human operators and AI workers to develop external software projects (e.g., Gurudevi) and develop Placid itself.

## Decision Drivers
* **Reflexivity:** The system must be capable of using its own workspaces and verification gates to develop and repair itself.
* **Independent Verification:** Agent self-reporting cannot be treated as evidence. Only native compiler and test runner exit codes constitute proof of correctness.
* **Zero Greenfield Duplication:** Established, production-proven OSS systems (Temporal/Restate for durability, GoRules `zen-engine` for deterministic rules, LinkML for single-source schemas, ELK for layout) must be adopted via adapters rather than rewritten from scratch.
* **Single Authoritative Semantic Spine:** Unify Universe A and Universe B schemas into LinkML.

## Considered Options
1. **Option 1: Complete Rewrite (Greenfield Monolith)** — Discard existing work and build a new platform from scratch. (Rejected: Discards valuable working assets like GoRules zen-engine, LinkML pipeline, and React canvases).
2. **Option 2: Status Quo with Superficial Fixes** — Keep universes separate, fix linker paths, and add more mock agent scripts. (Rejected: Leaves fundamental architectural disconnects and fake UI intact).
3. **Option 3: Disciplined Architectural Synthesis & Incremental Consolidation (Selected)** — Formally adopt LinkML as the canonical schema generator, wire the React cockpit to FastAPI via Server-Sent Events, integrate Polymath code intelligence as a reusable capability, adopt Temporal/Restate for durable activities, and prove the architecture via a thin dogfooding vertical slice.

## Decision Outcome
Chosen Option: **Option 3 (Disciplined Architectural Synthesis & Incremental Consolidation)**.

### Architectural Commitments:
1. **Project Boundaries:** Placid is the operating environment; Polymath is a reusable capability substrate; Gurudevi is an independent managed target system.
2. **Semantic Foundation:** LinkML in `packages/graph-pipeline/ontology/code-graph.linkml.yaml` is expanded to become the single authoritative source of truth for both code intelligence and SDLC work governance.
3. **Durable Execution:** Adopt Temporal or Restate workflow activity patterns. Workflows manage state transitions deterministically; activities execute LLM agents, compilers, and test suites with replayability.
4. **Precondition Safety:** Replace Python `eval()` in `action_types.py` with GoRules Zen expressions or an AST-parsed whitelist.
5. **Bidirectional Cockpit:** Wire `@xyflow/react` in `packages/ui-perspectives` directly to FastAPI SSE event streams, eliminating client-side mock isolation.
6. **Zero-Tolerance Invariant Gates:** Require native process exit code 0 (`cargo test`, `pytest`, `vitest`) before advancing conveyor stations.

## Status & Next Steps
* **Status:** Accepted as the architectural foundation for Phase 1.
* **Next Step:** Authorize and execute the thin vertical slice (dogfooding Placid to repair the MSVC linker in `.cargo/config.toml` under full conveyor governance).
