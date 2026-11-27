---
title: "ADR Ledger: Placid Phase 1.2 Architecture Closure & Technology Decisions"
status: "active"
created: 2026-11-25
updated: 2026-11-25
author: "Naveen"
scribe: "Antigravity"
tags: [decisions, adr, sqlite, duckdb, linkml, restate, temporal, verification, worktrees]
---

# ADR Ledger: Placid Phase 1.2 Architecture Closure & Technology Decisions

> **Context:** Closes the architectural challenges raised in [Phase 1.1](../architecture/2026-11-25-phase-1-1-architectural-challenge-and-decision-validation.md) and formalizes the binding decisions for [Phase 1.2 Closure & Bootstrap Readiness](../architecture/2026-11-25-phase-1-2-architecture-closure-and-bootstrap-readiness.md).

---

## Accepted Architectural Decisions

### ADR-001: Unified SQLite OLTP/Event Store; Remove Per-Request DuckDB Attach
* **Status:** **Accepted (Provisional for Implementation)**
* **Evidence:** Measured `query_via_attached_duckdb` (`services/engine-py/app.py#L1691`) incurs ~183 ms attach overhead (~207 ms total) to count 2 rows in `canonical_graph.db`; `sqlite_scanner` materializes vectors rather than zero-copy shared memory; `action_types.py` opens SQLite without WAL or `busy_timeout`.
* **Decision:** Standardize on a single unified SQLite Data Access Layer (`PRAGMA journal_mode=WAL`, `PRAGMA busy_timeout=5000`, `PRAGMA foreign_keys=ON`) managed via **Alembic** migrations. Remove per-request `:memory:` DuckDB attach from operational API routes; reserve DuckDB strictly for optional offline/async analytics over exported snapshots.

### ADR-002: Local SQLite Checkpoint Engine for Slice 1 Behind `OrchestrationPort`
* **Status:** **Accepted**
* **Evidence:** Neither `temporalio` nor `restate` is installed in `pyproject.toml`. `services/engine-py/workflow/factory_graph.py` currently compiles `self._compiled_graph` with `InMemorySaver()` and bypasses it in `execute_role_step()`.
* **Decision:** Do not deploy an external Restate or Temporal server for Slice 1. Implement `OrchestrationPort` over a transactional SQLite state/checkpoint engine (`executions`, `events`, `leases`) with tracked OS subprocesses and crash-recovery scanning on startup. Defer Restate vs. Temporal to ADR-008 post-slice spike.

### ADR-003: Bounded LinkML Scope for Shared DTOs & Polymath Code Graph
* **Status:** **Accepted**
* **Evidence:** `packages/graph-pipeline/ontology/code-graph.linkml.yaml` compiles cleanly and passes `pyshacl`, but carries 64 lint warnings including a `cgo` prefix collision (`Common Greenhouse Ontology`), and currently mixes static AST concepts with task approvals.
* **Decision:** Restrict LinkML to shared cross-language DTO schemas (Polymath `CodeGraph` + shared `WorkItem`/`Evidence`/`Event` contracts) generating Pydantic v2 and TypeScript types. Fix the `cgo` prefix collision. Keep workflow orchestration logic, runtime execution tables, and database schema migrations native to their respective tools.

### ADR-004: Tiered Visualization Consolidation (`@xyflow/react` + `DsmMatrixView` + Single Canvas Engine)
* **Status:** **Accepted**
* **Evidence:** Polymath extracted 4,641 nodes and 10,967 edges in Phase 0.1 (far exceeding `@xyflow/react` DOM node scalability). `packages/graph-viewer` Vite build chunks total >6 MB across overlapping engines (`Cytoscape` 1.88 MB, `ThreeDGraph` 1.46 MB, `G6` 1.40 MB).
* **Decision:** Standardize operational/workflow/swimlane views (<300 nodes) on **`@xyflow/react` + `elkjs`**, dense dependency/cycle audits on **`DsmMatrixView`**, and high-scale AST/symbol subgraphs (>300 nodes) on **one** lazy-loaded Canvas renderer (`AntV G6` v5 or `Cytoscape.js`—resolved in ADR-007). Retire `3d-force-graph` and duplicate renderers.

### ADR-005: Ed25519-Signed Provenance, Authentic Test Parsing, & Removal of `<= 100 LoC` Rule
* **Status:** **Accepted**
* **Evidence:** FNV-1a is non-cryptographic (`crates/core-rust/src/lib.rs#L162`, `app.py#L374`); `roles/qa/role.py#L41` runs `exit(0)`; `action_types.py#L210` runs Python `eval()`.
* **Decision:** Replace FNV-1a evidence claims with SHA-256 content hashes + **Ed25519 asymmetric signatures** keyed outside agent-writable directories, bound to `(snapshot_id, changeset_id, policy_hash)`. Require structured test-runner parsing (`tests_executed > 0`). Eliminate `eval()` in `action_types.py`. Remove the universal `<= 100 LoC` cap in favor of policy-configurable blast-radius rules.

### ADR-006: Isolated `git worktree`, `MutationLease`, and `GIT_INDEX_FILE` Snapshots
* **Status:** **Accepted**
* **Decision:** Every mutating `WorkerSession` operates in a detached `git worktree` protected by a SQLite-transactional `MutationLease` (enforcing `409 LEASE_CONFLICT` on overlapping paths). `RepositorySnapshot` hashes exact working state using an isolated temporary `GIT_INDEX_FILE` and `git write-tree` without mutating the operator's working index.

---

## Unresolved Decisions (Explicitly Deferred)

### ADR-007: Selection of Single High-Density Canvas Renderer (`AntV G6` v5 vs. `Cytoscape.js`)
* **Status:** **Unresolved (Deferred to Step 3)**
* **Context:** Both renderers currently exist in `packages/graph-viewer/src/renderers/`. `G6Renderer` (1.40 MB) uses `elkLayout` externally; `CytoscapeRenderer` (1.88 MB) uses `cytoscape-elk` with compound group containers. Selection requires benchmarking 1,000+ node compound AST subgraphs.

### ADR-008: Final Distributed Durable Engine (`Restate` vs. `Temporal`)
* **Status:** **Unresolved (Deferred to Post-Slice Spike)**
* **Context:** Restate (`1.8.1-hotfix.3`) offers a single Rust binary well-suited to local Windows and lean self-hosting; Temporal (`1.32.2`) offers mature multi-worker enterprise orchestration. Final selection requires executing the Windows crash-recovery and `awakeable`/signal benchmark outlined in [agent-platform-research/restate.md](../architecture/agent-platform-research/restate.md).

---

## Explicitly Rejected Proposals

* **REJECTED-1:** Universal single LinkML ontology forcing all 24 concepts (static ASTs, append-only events, mutable tasks, runtime workflows) into one schema.
* **REJECTED-2:** Fixed 8-stage sequential pipeline (`services/engine-py/workflow/factory_graph.py`) and `InMemorySaver` checkpointing.
* **REJECTED-3:** Universal `<= 100 LoC` code change cap (`sdd_ears.py#L45`) and exit-code-only (`exit(0)`) verification gates.
