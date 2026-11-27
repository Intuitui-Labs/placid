---
title: "Placid Phase 1.1: Architectural Challenge and Decision Validation"
status: "active"
created: 2026-11-25
updated: 2026-11-25
author: "Naveen"
scribe: "Antigravity"
tags: [architecture, challenge, validation, bounded-contexts, sqlite, duckdb, restate, temporal, verification]
---

# Placid Phase 1.1 — Architectural Challenge and Decision Validation

> **Note:** Reviewed against the Phase 1 architectural baseline ([2026-11-25-phase-1-architectural-synthesis-and-engineering-programme.md](2026-11-25-phase-1-architectural-synthesis-and-engineering-programme.md)) and Phase 0/0.1 forensic evidence. Subsequently refined and closed in [2026-11-25-phase-1-2-architecture-closure-and-bootstrap-readiness.md](2026-11-25-phase-1-2-architecture-closure-and-bootstrap-readiness.md).

---

## 1. Architecture Challenge Report

Reviewing the Phase 1 synthesis against the actual codebase exposes seven premature decisions and hidden technical flaws that must be corrected before implementation begins:

| # | Phase 1 Premature Decision / Assumption | Empirical Reality & Technical Refutation |
| :--- | :--- | :--- |
| **1** | **"Unify everything into one LinkML canonical ontology"** | **Over-consolidation.** Static code-graph structures (`GraphNode`, `GraphEdge`), append-only runtime telemetry (`Event`, `Execution`), and mutable work governance (`WorkItem`, `Policy`) have incompatible lifecycles, mutability rules, and query patterns. LinkML's `code-graph.linkml.yaml` currently mixes static ASTs with `SoftwareTask`/`Approval` and already exhibits 64 lint warnings plus a `cgo` prefix collision. |
| **2** | **"8 Role Workspaces arranged on a 6-station conveyor"** | **Pipeline rigidity.** `services/engine-py/workflow/factory_graph.py` hardcodes a linear conveyor (`pm -> ba -> architect -> ux -> dev -> qa`) with fixed rework edges. Worse, `execute_role_step()` builds `self._compiled_graph` and then **completely bypasses it** (`factory_graph.py#L207-L208`), invoking Python handlers directly and storing rework in a volatile dict (`self._active_rework_contexts`). Real engineering is non-linear: multiple workers collaborate in one workspace, a single worker shifts roles, and tasks do not always visit all 8 roles. |
| **3** | **"Zero-Copy Attached DuckDB 2.0.1 over SQLite WAL"** | **False "zero-copy" claim & connection overhead.** `query_via_attached_duckdb` (`app.py#L1691-L1703`) creates a new `:memory:` DuckDB instance, runs `LOAD sqlite_scanner;`, and runs `ATTACH ... (TYPE SQLITE, READ_ONLY)` on *every request*. Empirically measured on this host: **~183 ms** attach overhead + **~207 ms** total to count 2 rows. `sqlite_scanner` decodes SQLite rows into DuckDB column vectors (it is not zero-copy shared memory), and `app.py` stores facets as `TEXT` JSON blobs requiring runtime parsing. |
| **4** | **"Consolidate all visualization onto `@xyflow/react` + ELK and drop Cytoscape/G6"** | **Scale mismatch.** Phase 0.1 extraction produced **4,641 nodes and 10,967 edges**. `@xyflow/react` renders DOM HTML elements per node and degrades severely past ~300–500 interactive nodes. Meanwhile, `packages/graph-viewer` already includes `LayeredSwimlaneRenderer` (React Flow), `DsmMatrixView` (N×N matrix avoiding hairballs), and Canvas/WebGL renderers (`CytoscapeRenderer`, `G6Renderer`). No single renderer covers both 15-node workflow orchestration and 4,600-node code dependency graphs. |
| **5** | **"Exit code 0 + `<= 100 LoC` verifies correctness"** | **Hollow verification.** As documented in [2026-11-23-qa-hierarchy-and-evidence-acceptance.md](2026-11-23-qa-hierarchy-and-evidence-acceptance.md) (whose `placid.py` CLI does not exist in this repo), exit code `0` is merely an execution observation, not proof of correctness (`roles/qa/role.py#L41` literally runs `exit(0)`). Additionally, `<= 100 LoC` (`sdd_ears.py#L45`, `roles/dev/role.py#L5`) is an arbitrary universal heuristic that breaks legitimate refactors, schema migrations, and generated lock/type files. |
| **6** | **"Adopt Temporal or Restate immediately"** | **Unbenchmarked operational commitment.** Neither `temporalio` nor `restate` exists in `pyproject.toml`. Temporal requires running a multi-service server + persistence store (heavy on local Windows dev), while Restate runs as a single binary but still introduces external server lifecycle dependencies. Neither was tested against Placid's local-first Windows requirement. |
| **7** | **"Initial Vertical Slice: Fix `.cargo/config.toml` MSVC linker"** | **Wrong slice.** Fixing a single 5-line TOML linker config tests compiler invocation, but **fails** to prove real project onboarding, repository AST/dependency intelligence on application code, multi-file agent reasoning, human domain review, or persisted cross-step recovery. |

---

## 2. Revised Domain and Bounded-Context Model

Do **not** merge all 24 domain concepts into one universal ontology. Separate them into **five bounded contexts** communicating strictly via immutable IDs and domain events.

```mermaid
flowchart LR
    subgraph BC1["1. Portfolio & Target Context"]
        Project
        Repository
        RepositorySnapshot
        Component
    end

    subgraph BC2["2. Engineering Intelligence Context (Polymath)"]
        Artifact
        ChangeSet
        CodeGraph["Code Graph Nodes/Edges<br/>(File, Symbol, Import, Call)"]
    end

    subgraph BC3["3. Capability & Workspace Context"]
        Role
        Capability
        Tool
        KnowledgeResource
        Procedure
        Workspace
        Worker
    end

    subgraph BC4["4. Work & Orchestration Context"]
        Requirement
        WorkItem
        Workflow
        Assignment
        Execution
        Event["Event (Append-Only)"]
    end

    subgraph BC5["5. Governance, Verification & Evidence Context"]
        Policy
        Verification
        Evidence["Evidence (Signed/Immutable)"]
        Decision
        Approval
    end

    Project --> Repository
    Repository --> RepositorySnapshot
    RepositorySnapshot --> CodeGraph
    Requirement --> WorkItem
    WorkItem --> Assignment
    Assignment --> Role
    Assignment --> Worker
    Assignment --> Workspace
    Execution --> ChangeSet
    Verification --> RepositorySnapshot
    Verification --> Policy
    Verification --> Evidence
    Approval --> Decision
```

### Concept Classification & Ownership Matrix

| Concept | Bounded Context | Mutability / Lifecycle | Shared Identifier | LinkML Codegen? | Rationale |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `Project` | Portfolio & Target | Mutable entity (slow lifecycle) | `project_id` (`placid:proj:<slug>`) | **Yes** (Contract) | Top-level boundary separating Placid, Gurudevi, and external targets. |
| `Repository` | Portfolio & Target | Mutable entity (URI, default branch) | `repo_id` | **Yes** (Contract) | Maps a project to one or more Git working trees. |
| `RepositorySnapshot` | Portfolio & Target | **Immutable value** (commit SHA + working-tree diff hash) | `snapshot_id` (`sha256:...`) | **Yes** (Contract) | Essential anchor so intelligence, execution, and verification bind to exact code state. |
| `Component` | Portfolio / Intelligence | Derived projection (rebuilt from snapshot/manifest) | `component_id` | **Yes** (Polymath) | Logical package/module/service boundary (`crates/core-rust`, `services/engine-py`). |
| `Artifact` | Intelligence | Immutable per snapshot or execution | `artifact_id` (`sha256:...`) | **Yes** | Build outputs, JDM tables, OpenAPI specs, SARIF reports. |
| `ChangeSet` | Intelligence | Immutable patch/diff against a `RepositorySnapshot` | `changeset_id` | **Yes** | Captures touched files, AST delta, and base/target snapshot IDs. |
| `Requirement` | Work & Orchestration | Versioned entity (`req_id`, `version`) | `req_id` | **Yes** (Contract) | EARS clauses & acceptance criteria; changes create new revisions. |
| `WorkItem` | Work & Orchestration | Mutable state machine (`open`, `active`, `blocked`, `done`) | `work_item_id` | **Yes** (Contract) | Unit of engineering obligation linked to `Requirement` & `Component`. |
| `Workflow` | Work & Orchestration | Versioned DAG / state definition | `workflow_id` + `version` | **No** (Engine-native) | Orchestration topology belongs to the runtime engine, not semantic RDF. |
| `Assignment` | Work & Orchestration | Mutable binding (`WorkItem` + `Role` + `Worker` + `Workspace`) | `assignment_id` | **Yes** | Decouples *who* does the work from *what* role contract governs it. |
| `Execution` | Work & Orchestration | Lifecycle instance (`pending -> running -> suspended -> finished`) | `execution_id` | **No** (Runtime table) | Bound to durable runner state; emits `Event` records. |
| `Event` | Work & Orchestration | **Append-only immutable fact** | `event_id` (ULID/UUIDv7) | **Yes** (CloudEvents schema) | `TaskDispatched`, `GateFailed`, `HumanOverrideRecorded`, `AgentToolCalled`. Never mutated. |
| `Role` | Capability & Workspace | Versioned contract (capabilities, permissions, constraints) | `role_id` + `version` | **Yes** | Reusable responsibility contract; NOT a workflow stage. |
| `Capability` | Capability & Workspace | Declarative skill/affordance spec | `capability_id` | **Yes** | E.g., `ast_impact_analysis`, `jdm_rule_authoring`, `rust_test_execution`. |
| `Tool` | Capability & Workspace | Executable adapter descriptor (CLI, MCP, HTTP) | `tool_id` | **No** (Adapter registry) | Runtime binding spec; varies per host OS and sandbox. |
| `KnowledgeResource` | Capability & Workspace | Versioned document / pattern / SOP | `knowledge_id` + `hash` | **No** (Markdown + metadata) | `role_knowledge.py` packs, ADRs, SOPs, OSS references. |
| `Procedure` | Capability & Workspace | Versioned reusable checklist / DAG template | `procedure_id` + `version` | **Yes** (Contract) | Separates reusable QA/dev procedures from hardwired code. |
| `Workspace` | Capability & Workspace | Environment configuration + mounted context | `workspace_id` | **No** (Runtime env) | Working directory, sandbox policy, active `KnowledgeResource` + `Tool` bindings. |
| `Worker` | Capability & Workspace | Entity identity (`human` or `agent` adapter + model) | `worker_id` | **Yes** (Identity) | Interchangeable human user or coding agent instance. |
| `Policy` | Governance & Evidence | **Immutable versioned rule set** (JDM / OPA / SHACL) | `policy_id` + `policy_hash` | **No** (GoRules JDM / Rego / SHACL) | Governs gates, blast-radius limits, and promotion criteria. |
| `Verification` | Governance & Evidence | Execution of a check suite against `RepositorySnapshot` + `Policy` | `verification_id` | **Yes** | Records method, scope, runner identity, and pass/fail status. |
| `Evidence` | Governance & Evidence | **Immutable signed record** (logs, test XML/JSON, exit code, hash) | `evidence_id` (`sha256:...`) | **Yes** | Must bind `snapshot_id` + `policy_hash` + timestamp + runner attestation. |
| `Decision` | Governance & Evidence | **Append-only outcome** (`approved`, `rejected`, `deferred`, `overridden`) | `decision_id` | **Yes** | Outputs of GoRules JDM or human review. |
| `Approval` | Governance & Evidence | **Immutable signed authorization event** | `approval_id` | **Yes** | Binds `Decision`, authenticated `Worker` (human), and `Evidence` IDs. |

---

## 3. Role and Workspace Interaction Model

Roles are **reusable capability contracts**, not sequential pipeline stages. Workflows dynamically compose `Assignment` records linking `(WorkItem, Role, Workspace, Worker)`.

```mermaid
flowchart TB
    WorkItem["WorkItem (e.g., Fix Auth Boundary)"]

    subgraph Orchestration["Dynamic Workflow Composition (Not Fixed 1..8 Sequence)"]
        Assign1["Assignment A:<br/>Role = Architect<br/>Worker = Human / Agent<br/>Workspace = Arch-WS"]
        Assign2["Assignment B:<br/>Role = Developer<br/>Worker = Agent-1<br/>Workspace = Dev-Sandbox-1"]
        Assign3["Assignment C:<br/>Role = Developer<br/>Worker = Human Reviewer<br/>Workspace = Dev-Sandbox-1"]
        Assign4["Assignment D:<br/>Role = Security + QA<br/>Worker = Automated Gate + Human<br/>Workspace = Clean-Verify-WS"]
    end

    SharedCtx["Shared Project Context<br/>(RepositorySnapshot, LinkML Contracts, Policies, ADRs)"]

    WorkItem --> Assign1
    WorkItem --> Assign2
    Assign2 <-->|"Cross-Role Consultation / Rework"| Assign1
    Assign2 <-->|"Co-working in same Workspace"| Assign3
    Assign3 --> Assign4

    SharedCtx -.->|"Read-Only Scope"| Assign1
    SharedCtx -.->|"Scoped Mount"| Assign2
    SharedCtx -.->|"Immutable Snapshot"| Assign4
```

* **Dynamic Role Assignment:** Tasks select roles dynamically based on `WorkItem` classification and blast radius.
* **N:M Worker-to-Workspace & Worker-to-Role Mapping:** Multiple workers collaborate within a workspace via distinct `WorkerSession`s; a solo human operator switches between `PM`, `Architect`, and `QA Approver` roles with role identity recorded on every `Decision`/`Approval`.
* **Authority Boundaries:** `Dev` workers cannot mutate `Policy`, `Verification` criteria, or mark their own `WorkItem` as `verified`.

---

## 4. Data Architecture Comparison (SQLite WAL + DuckDB Challenge)

### Empirical Evidence Observed
* `services/engine-py/app.py#L1722-L1731`: Sets `PRAGMA journal_mode=WAL;` per connection open, with no `busy_timeout`.
* `services/engine-py/action_types.py#L148,L174`: Opens separate `sqlite3.connect(self.db_path)` connections without WAL mode or `busy_timeout`.
* `services/engine-py/app.py#L1691-L1703`: `query_via_attached_duckdb` opens a fresh `:memory:` DuckDB instance per call, runs `LOAD sqlite_scanner;`, attaches `canonical_graph.db`, runs the query, and closes. Measured benchmark: **`load=182.66ms, attach=183.60ms, query=207.27ms`** for `SELECT COUNT(*) FROM spine.canonical_nodes` (2 rows).

### Comparison Matrix

| Criterion | SQLite Only (WAL + `busy_timeout`) | SQLite WAL + DuckDB (`sqlite_scanner`) | PostgreSQL (`JSONB` + Recursive CTEs) | PostgreSQL + `Apache AGE` / External Graph | Event Log + Materialized Projections |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **Concurrent Writes** | Single writer; needs strict `busy_timeout` + single DAL. | Same as SQLite only; DuckDB attaches `READ_ONLY`. | True multi-writer MVCC. | Same as Postgres. | Append-only writes are lock-light. |
| **Zero-Copy Claim** | N/A | **Disproven.** `sqlite_scanner` decodes rows into DuckDB column vectors; ~183 ms attach penalty per call. | Single engine; zero ETL. | External graph DB requires sync/ETL; AGE adds Cypher-to-SQL overhead. | Projections updated via replay. |
| **Analytical Interference** | Competes with writer IO if unindexed. | Long DuckDB scans can pin SQLite WAL frames. | Read replicas / queues isolate load. | Graph DB isolates CPU at high ops cost. | Analytical views read separate projections. |
| **Graph Traversal** | Recursive CTEs handle 1–6 hop trees cleanly <100k nodes. | DuckPGQ creates ephemeral CSR per connection. | Recursive CTEs + `ltree` + GIN. | openCypher; degrades on unindexed 6+ hops. | Precomputed adjacency tables or in-memory TS/Rust indices. |
| **Recovery & Migration** | Single-file ACID; requires Alembic. | DuckDB `:memory:` is volatile. | Battle-tested PITR + Alembic. | Dual migration burden if using external graph DB. | Event replay + upcasters. |

---

## 5. Workflow Engine Decision Matrix

* **Existing Evidence:** `services/engine-py/workflow/factory_graph.py` compiles `self._compiled_graph` using `InMemorySaver()`, then **bypasses it** in `execute_role_step()` (`#L207-L208`), storing rework context in a volatile Python dict. Neither `temporalio` nor `restate` is installed.

| Scenario | Temporal | Restate (v1.8+) | Camunda 8 (Zeebe) | LangGraph (`SqliteSaver`) |
| :--- | :--- | :--- | :--- | :--- |
| **Agent Reasoning vs. Workflow** | **Excellent** (Workflows vs. Activities). | **Excellent** (`ctx.run` durable journals). | Good via external job workers. | **Weak** (mixes LLM loops with durable control flow). |
| **HITL Suspension** | Native Signals/Updates (days/months). | Native `ctx.awakeable()` HTTP/RPC suspension. | Native Zeebe User Tasks. | Basic (`interrupt()` requires custom worker polling). |
| **Retries & Recovery** | Event-sourced deterministic replay + heartbeats. | Virtual queues + journaled replay. | Zeebe worker retries + Operate. | Node-level retry only; no distributed lease heartbeats. |
| **Rework Loops** | Standard imperative loops in Workflow code. | Standard imperative loops in Python/TS. | Messy cyclic BPMN arrows. | Native cyclic edges (risk of infinite loop burn). |
| **Local Windows Ops** | **Heavy** (Server + DB + visibility store). | **Lightweight** (Single Rust binary). | **Heavy** (JVM/Zeebe + Elasticsearch + Operate licensing). | **Zero external server** (embedded SQLite). |

---

## 6. Visualization Architecture Comparison

| Graph Type | Scale | Optimal Renderer | Rationale |
| :--- | :--- | :--- | :--- |
| **Operational / Workspaces / Workflows** | 5–50 nodes | **`@xyflow/react` + ELK** | Interactive HTML cards, inline approvals, live SSE status badges. |
| **Architecture Diagrams (C4 / Swimlanes)** | 10–150 nodes | **`@xyflow/react` (`LayeredSwimlaneRenderer`)** | Strict horizontal/vertical layer containment. |
| **Repository Dependency Audit** | 50–5,000 nodes | **`DsmMatrixView`** | Eliminates hairballs; highlights cycles below/above diagonal. |
| **AST & Symbol Call Graphs** | 500–10,000+ nodes | **Canvas/WebGL (`AntV G6` v5 or `Cytoscape`)** | `@xyflow/react` DOM nodes freeze at 4,641 extracted nodes; Canvas holds 60 FPS. |
| **Semantic Knowledge Graph** | 50–1,000 nodes | **Lazy Canvas ego-subgraph (1–2 hops)** | Avoids full-ontology clutter. |
| **Historical Event Graph** | Time-series | **Causal Timeline / Table** | Preserves chronological causality and replay ordering. |

---

## 7. Verification, Revised Vertical Slice & ADR Summary

* **Verification:** Exit code `0` alone is rejected. Verification requires independent clean-snapshot execution, structured test-count parsing (`tests_executed > 0`), Ed25519 provenance signatures, policy-hash binding, and automatic `STALE_SNAPSHOT` invalidation. The arbitrary `<= 100 LoC` limit is removed in favor of policy-configured blast-radius metrics.
* **Revised Vertical Slice:** Use Placid to govern a real code & UI wiring task on `c:\projects\placid` itself—onboarding `placid` via `RepositorySnapshot`, running Polymath blast-radius analysis, executing an external coding agent in an isolated worktree + lease, suspending for live Human UI approval/rework over SSE, and running independent clean-worktree verification with signed evidence.
* **Full Closure Specification:** Operational contracts, snapshots, worktree leases, command/event SSE protocol, bootstrap stages (B0–B3), explicit acceptance tests, and closed technology decisions are formalized in [2026-11-25-phase-1-2-architecture-closure-and-bootstrap-readiness.md](2026-11-25-phase-1-2-architecture-closure-and-bootstrap-readiness.md) and [../decisions/2026-11-25-phase-1-2-architecture-closure-adrs.md](../decisions/2026-11-25-phase-1-2-architecture-closure-adrs.md).
