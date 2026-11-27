---
title: "Placid Phase 1.2: Architecture Closure and Bootstrap Readiness"
status: "active"
created: 2026-11-25
updated: 2026-11-25
author: "Naveen"
scribe: "Antigravity"
tags: [architecture, closure, bootstrap, worktrees, snapshots, sse, evidence, vertical-slice]
---

# Placid Phase 1.2 — Architecture Closure and Bootstrap Readiness

> **Scope:** Architectural closure on the [Phase 1.1 Challenge](2026-11-25-phase-1-1-architectural-challenge-and-decision-validation.md) baseline (`c:\projects\placid`). Resolves the six outstanding architectural concerns, finalizes technology decisions, refines the vertical slice with explicit acceptance tests, and defines the implementation authorization checklist.

---

## 1. Phase 1.2 Architectural Amendments

Building directly on the Phase 1.1 baseline, six specific gaps are closed:

1. **Bootstrap Separation:** Placid cannot orchestrate its own creation until a minimal external-agent-built core (SQLite state spine, snapshotter, worktree manager, runner, SSE UI) exists. Development transitions cleanly from human-supervised IDE/CLI coding to Placid-governed execution across four explicit stages.
2. **Strict Worktree & Lease Isolation:** Shared logical workspaces never mean shared mutable directories. Every mutating `WorkerSession` operates in an isolated `git worktree` governed by an explicit, TTL-bounded `MutationLease`.
3. **Deterministic Snapshot Specification:** `RepositorySnapshot` captures exact Git state (`HEAD` SHA + tracked working diff + untracked file manifest) via Git's isolated temporary index (`GIT_INDEX_FILE`), yielding a reproducible `snapshot_id` (`sha256:...`).
4. **Formal Command/Event Wire Contract:** Commands carry client `idempotency_key` and `expected_etag`; Events carry ULID `event_id` and monotonic `sequence_num` supporting SSE `Last-Event-ID` replay and snapshot resync on buffer gaps.
5. **Cryptographic & Runner Trust Boundary:** SHA-256 proves *content integrity only*, never trusted execution. Trust requires runner provenance + structured test-result parsing (confirming non-zero assertions executed) + asymmetric signature (Ed25519) + automated staleness invalidation.
6. **Minimal Local State Machine First, External Engine Deferred:** Do **not** deploy Restate or Temporal for Slice 1. Close Slice 1 using an explicit SQLite transactional state machine (`Execution` + `Lease` + `Event` tables) behind `OrchestrationPort`; treat Restate vs. Temporal as an isolated post-slice adapter decision.

---

## 2. Final Bounded-Context and Relationship Model

Five strictly bounded contexts communicate exclusively via immutable IDs and domain events:

```
┌──────────────────────────────────┐       ┌──────────────────────────────────┐
│ 1. PORTFOLIO & TARGET CONTEXT    │       │ 2. ENGINEERING INTELLIGENCE      │
│ • Project (project_id)           │       │    (Polymath Substrate)          │
│ • Repository (repo_id)           │──1:N─>│ • CodeGraph (per snapshot_id)    │
│ • RepositorySnapshot (immutable) │       │ • Component / File / Symbol      │
│                                  │       │ • ChangeSet (base->head diff)    │
└────────────────┬─────────────────┘       └────────────────┬─────────────────┘
                 │ snapshot_id                              │ blast_radius / diff
                 ▼                                          ▼
┌─────────────────────────────────────────────────────────────────────────────┐
│ 3. CAPABILITY & WORKSPACE CONTEXT                                           │
│ • RoleContract (role_id, capabilities, permissions)                         │
│ • LogicalWorkspace (context, KnowledgeResources, Procedure, Policies)       │
│ • Worker (human | agent_adapter) • WorkerSession (worktree_path, lease_id)  │
└───────────────────────────────────────┬─────────────────────────────────────┘
                                        │ assignment_id / session_id
                                        ▼
┌──────────────────────────────────┐       ┌──────────────────────────────────┐
│ 4. WORK & ORCHESTRATION CONTEXT  │       │ 5. GOVERNANCE & EVIDENCE CONTEXT │
│ • Requirement (req_id, version)  │       │ • Policy (policy_id, policy_hash)│
│ • WorkItem (work_item_id, etag)  │──1:N─>│ • Verification (claim, method)   │
│ • Assignment (Role+Worker+WS)    │       │ • Evidence (signed, immutable)   │
│ • Execution (state, checkpoint)  │       │ • Decision & Approval (signed)   │
│ • Event (append-only, seq_num)   │       │                                  │
└──────────────────────────────────┘       └──────────────────────────────────┘
```

### Key Cross-Context Invariants
* **Immutable Anchors:** `RepositorySnapshot`, `ChangeSet`, `Event`, `Evidence`, `Decision`, and `Approval` are strictly append-only/immutable.
* **No Cyclic Ownership:** `Portfolio` and `Intelligence` never import `Orchestration`. `Orchestration` references `snapshot_id` and `role_id` by ID; `Governance` validates `(snapshot_id, changeset_id, policy_hash)` independently.

---

## 3. Bootstrap and Recursive-Development Model

Placid resolves the bootstrap paradox through four non-overlapping operational modes:

| Stage | Driver | Target | Governance & Verification Mechanism | Exit Criteria to Next Stage |
| :--- | :--- | :--- | :--- | :--- |
| **B0: Pre-Placid Bootstrap** *(Current Phase)* | Human Operator + External Coding Agents (IDE/CLI agents) | `c:\projects\placid` (Core Spine & Slice 1 prerequisites) | Human reviews diffs directly; native CLI runners (`pytest`, `vitest`, `tsc`, `cargo test`) run manually in shell. | Phase A prerequisites operational: SQLite DAL + Alembic, Snapshotter, Worktree/Lease manager, Runner, SSE API + UI wired. |
| **B1: Assisted Self-Hosting** *(Vertical Slice 1)* | Placid Core Engine (invoking **one** external agent via `AgentAdapter` in an isolated worktree) | `c:\projects\placid` (Single bounded task) | Placid creates snapshot, extracts Polymath graph, enforces worktree lease, runs independent verifier, suspends for Human HITL approval in UI. | Slice 1 acceptance tests pass 100% including server-kill recovery and rework loop. |
| **B2: Governed Recursive Dogfooding** | Placid orchestrating multi-task changes on `c:\projects\placid` itself | Placid features, adapters, and UI enhancements | **Self-Modification Guardrail Active:** Any `ChangeSet` touching `verification/`, `policy/`, or `orchestration/` requires regression meta-tests run by the **prior stable verification binary/commit** + mandatory Human Approval. | Placid completes >= 3 non-trivial self-upgrades without bypassing gates or corrupting state. |
| **B3: Multi-Project Operation** | Placid operating concurrently across Placid + external targets | `Gurudevi` and additional target repositories | Strict `Project` + `Repository` isolation; separate DB-scoped policies per project; shared reusable Polymath and `RoleContract` catalogs. | External project (`Gurudevi`) onboarded and passing independent verification. |

---

## 4. Workspace Isolation Contract

Preventing concurrent human or AI workers from clobbering the same working tree requires separating **Logical Workspaces** from **Physical Execution Directories**:

1. **Logical Workspace (`LogicalWorkspace`):**
   - Contains **read-only shared project context** (Polymath graph for `snapshot_id`, `Requirement`, `Policy`, `KnowledgeResource`, `Procedure`).
   - Defines allowed `Tool` capabilities and path-scope patterns (e.g., `allow_write: ["packages/ui-perspectives/**"]`).
2. **Worker Session & Isolated Worktree (`WorkerSession`):**
   - Every mutating session spawns an isolated Git worktree:  
     `git worktree add --detach <placid_worktrees_dir>/<session_id> <base_commit_sha>`  
     followed by applying the exact `RepositorySnapshot` state.
   - **Read-only sessions** (e.g., `Architect` inspection, `Verification` runner) mount a detached read-only worktree or ephemeral snapshot checkout—never the human's active working tree.
3. **Mutation Leases (`MutationLease`):**
   - Before a session can write files or commit a `ChangeSet`, it must acquire a SQLite-transactional `MutationLease`:
     ```json
     {
       "lease_id": "lease_01J...",
       "repo_id": "placid",
       "session_id": "sess_01J...",
       "worktree_path": "C:/.../worktrees/sess_01J...",
       "scope_globs": ["services/engine-py/**"],
       "exclusive_paths": true,
       "acquired_at_utc": "...",
       "expires_at_utc": "...",
       "heartbeat_at_utc": "..."
     }
     ```
   - **Conflict Rule:** Two active leases in the same `repo_id` cannot hold overlapping `scope_globs` (or target the same `WorkItem`) simultaneously. Attempting a second lease fails deterministically with `409 LEASE_CONFLICT`.
   - **Expiry & Recovery:** Workers renew `heartbeat_at_utc` periodically; expired leases are revoked safely, preserving the abandoned worktree for inspection or cleanup without corrupting `main`.
4. **Artifact Exchange & Promotion:**
   - Sessions **never** push directly to `main` or modify another session's worktree.
   - Completed work produces an immutable `ChangeSet` (`git diff --binary <base> <session_head>` + untracked manifest) stored in Placid's artifact store.
   - Only after `Verification` + human `Approval` passes does a dedicated Promotion action apply the `ChangeSet` to the target branch.

---

## 5. Repository Snapshot Contract

To ensure Polymath intelligence, agent execution, and QA verification operate on **provably identical source bytes**:

### 5.1 Deterministic Construction
Given a target `repo_root`, Placid constructs a `RepositorySnapshot` without mutating the user's Git index (`HEAD` or staging area):
1. Record `head_commit_sha = git rev-parse HEAD` and `branch_ref`.
2. Copy `.git/index` to a temporary index file (`$TMP/placid-idx-<uuid>`), set `GIT_INDEX_FILE`, and run:
   - `git add -A -- <repo_root>` (respecting `.gitignore`, excluding `.git/` and Placid worktrees).
   - `tree_sha = git write-tree` (produces Git's exact Merkle tree hash of the **entire working state**, including tracked modifications and untracked non-ignored files).
   - Compute `dirty_patch_sha256` from `git diff --binary HEAD` (comparing `HEAD` against the temporary index).
3. Canonical `snapshot_id = "snap:" + sha256(f"{repo_id}|{head_commit_sha}|{tree_sha}")`.

### 5.2 Exact Reproduction
Any isolated `WorkerSession` or `Verification` runner reproduces the exact byte-for-byte snapshot via:
1. `git worktree add --detach <target_dir> <head_commit_sha>`
2. If `tree_sha != HEAD^{tree}`: run `git --work-tree=<target_dir> read-tree <tree_sha>` + `git --work-tree=<target_dir> checkout-index -a -f` inside an isolated index.

### 5.3 Invalidation Rules
* A `RepositorySnapshot` is immutable and never altered.
* Before any `Verification` or `Promotion` runs, Placid recomputes the current workspace `tree_sha`; if `current_tree_sha != work_item.target_snapshot.tree_sha`, existing `Evidence` and `CodeGraph` analyses bound to the old `snapshot_id` are flagged `STALE_SNAPSHOT` and blocked from authorizing promotion until re-verified on the new snapshot.

---

## 6. Command and Event Protocol

### 6.1 Event Identity, Ordering, and Replay
Every state mutation inside `Execution`, `WorkItem`, `Lease`, `Verification`, or `Approval` appends a row to the `events` table inside the **same SQLite ACID transaction** as the state update (Transactional Outbox pattern):
* `event_id`: ULID / UUIDv7 (time-ordered, globally unique).
* `sequence_num`: `INTEGER PRIMARY KEY AUTOINCREMENT` (strictly monotonic global sequence across the single-writer SQLite DB).
* `aggregate_type` & `aggregate_id`: e.g., `work_item:wi_123`.
* `aggregate_version`: Monotonic integer per aggregate (`1, 2, 3...`).
* `causation_id` & `correlation_id`: Links event back to the triggering `command_id` and `trace_id`.

### 6.2 SSE Stream & Reconnection
* **Endpoint:** `GET /api/events/stream?project_id=...`
* **Wire Format:** Standard SSE `id: <sequence_num>\nevent: <event_type>\ndata: <json>\n\n`.
* **Reconnection:** Browser `EventSource` automatically sends `Last-Event-ID: <seq>`. Server queries `SELECT * FROM events WHERE sequence_num > ? ORDER BY sequence_num ASC`.
* **Gap Detection:** If the client detects a missing sequence number or if the requested `Last-Event-ID` exceeds the replay window, server emits an `EventStreamResetRequired` frame forcing the client to fetch `GET /api/projects/{id}/state` (`snapshot_seq`) and resume SSE from `snapshot_seq`.

### 6.3 Command Lifecycle, Idempotency & Optimistic Concurrency
* **Inbound Endpoint:** `POST /api/commands`
* **Envelope:**
  ```json
  {
    "command_id": "cmd_01J...",
    "idempotency_key": "client-uuid-v4",
    "command_type": "ApproveWorkItem | RequestRework | DispatchAgentTask | AcquireLease",
    "target_id": "wi_123",
    "expected_etag": "sha256:...",
    "actor": { "worker_id": "human:naveen", "role_id": "qa_approver" },
    "payload": {}
  }
  ```
* **Lifecycle States:** `RECEIVED -> VALIDATING -> COMMITTED (emits Events) | REJECTED (403/409/422) | FAILED`.
* **Idempotency:** SQLite `commands` table enforces `UNIQUE(idempotency_key)`. Duplicate retries return the original stored `CommandReceipt` without re-executing side effects.
* **Optimistic Concurrency:** If `expected_etag != current_entity.etag`, command fails deterministically with `409 CONFLICT` carrying the latest state + `etag`.
* **Authorization:** Server validates `actor.role_id` has capability permission for `command_type` against the active `Policy` before mutating state—never trusting client-asserted status changes.

---

## 7. Evidence Trust Model

**Core Principle:** *SHA-256 proves content integrity (that bytes were not altered after hashing). SHA-256 alone does **not** prove the runner was authentic, independent, or executed real assertions.*

| Trust Dimension | Mechanism Required | Enforcement |
| :--- | :--- | :--- |
| **1. Content Integrity** | SHA-256 digest of stdout/stderr logs, structured test reports, `ChangeSet` diff, and `policy_hash`. | Computed by the verification runner at completion; stored alongside raw artifact blobs. |
| **2. Runner Provenance** | `RunnerAttestation` metadata: `runner_id`, host OS, Python/Node/Rust toolchain versions, isolated `worktree_path`, working commit/tree SHA, start/end timestamps. | Captured automatically by the Placid Runner process, never self-reported by an AI coding agent. |
| **3. Cryptographic Signing** | Local/CI **Ed25519 asymmetric keypair** (`signing_key` held outside agent-writable directories; e.g., `%LOCALAPPDATA%\placid\keys\`). | Runner signs canonical `EvidencePayload`; Human Operator signs `Approval`. Verifiable offline via public key without trusting SQLite file mutability. *(Replaces non-cryptographic FNV-1a).* |
| **4. Test Authenticity** | **Exit code 0 + Structured Output Parsing.** Verification fails if `tests_executed == 0`, if assertions were globally skipped, or if test files were deleted/weakened by the `ChangeSet`. | Adapters parse native runner output (`pytest --junitxml` / JSON, `vitest --reporter=json`, `cargo test --message-format=json`). `sys.executable -c "exit(0)"` is structurally rejected. |
| **5. Stale Evidence Detection** | Every `Evidence` record explicitly binds `(snapshot_id, changeset_id, policy_hash, ttl_seconds)`. | Any readiness query checks `evidence.snapshot_id == active_snapshot_id` AND `evidence.policy_hash == active_policy_hash`. Mismatch automatically renders `status = STALE`. |
| **6. Human Authorization & Overrides** | Explicit `HumanApproval` / `HumanOverride` record containing `target_evidence_ids`, `rationale`, `override_scope`, `expires_at`, and operator signature. | Failed `Verification` stays `FAILED` forever; an override creates a separate auditable `Approval(outcome="overridden")` record visible in all UI audit views. |

---

## 8. Persistence and Orchestration Resolution

### Minimal Local SQLite Checkpoint Engine vs. General-Purpose Durable Engine
For **Slice 1**, Placid will **NOT** require an external Restate or Temporal server daemon. Instead, `OrchestrationPort` will be backed by a **Minimal Local SQLite Execution Engine**:
* **Mechanism:** Every `Execution` is a persistent state machine row in SQLite (`executions` table: `execution_id`, `work_item_id`, `current_state`, `checkpoint_json`, `lease_id`, `attempt_count`, `updated_at`). Long-running external calls run as tracked OS subprocesses (`pid`, `stdout_log_path`, `heartbeat_at`). Transitions commit atomically with `events` and `work_items`.
* **Recovery Guarantees & Failure Semantics:**
  - **Server Crash Mid-Step:** On startup, FastAPI scans `executions WHERE current_state IN ('RUNNING_AGENT', 'RUNNING_VERIFIER', 'EXTRACTING_GRAPH')`. If `pid` is dead or `lease` expired, it marks the interrupted attempt `INTERRUPTED_BY_CRASH`, releases the lease, emits `ExecutionInterruptedEvent`, and transitions cleanly to `RETRY_READY` or `NEEDS_HUMAN_ATTENTION`.
  - **Human Suspension (HITL):** State transitions to `AWAITING_HUMAN_APPROVAL` and terminates running subprocesses. State persists inertly on disk across unlimited restarts until `POST /api/commands` (`Approve` or `RequestRework`) arrives.
  - **Execution Semantics:** Activities are **at-most-once per lease** without human/policy retry, and **idempotent on state commit**. Distributed worker scheduling and multi-day timer replay remain cleanly behind `OrchestrationPort` for post-slice evaluation of Restate vs. Temporal.

---

## 9. Closed Technology Decisions

| Area | Proven Findings (Observed) | Untested Assumptions | Closed Decision |
| :--- | :--- | :--- | :--- |
| **SQLite & DuckDB** | `app.py#L1727` sets WAL per connect without `busy_timeout`; `action_types.py` omits WAL; `query_via_attached_duckdb()` incurs ~183 ms attach / ~207 ms total to count 2 rows (`canonical_graph.db`) and is not zero-copy. | Analytical query performance over >100k events on Parquet vs. SQLite indexes. | Standardize on **SQLite (unified DAL, WAL, `busy_timeout=5000`, `foreign_keys=ON`, Alembic)** for all OLTP/Events/Evidence. **Remove per-request DuckDB attach from API paths.** |
| **LinkML Boundaries** | `code-graph.linkml.yaml` compiles to TS/JSON Schema/SQL/OWL/SHACL and passes `pyshacl`, with 64 lint warnings + `cgo` prefix collision. | None for DTO generation. | Use **LinkML strictly for shared cross-language DTOs** (Polymath `CodeGraph` + governance DTOs), generating Pydantic v2 + TS. Fix `cgo` collision. Keep workflows & DB migrations native. |
| **Restate vs. Temporal** | Neither SDK is installed. Docs track Restate `1.8.1-hotfix.3` (single Rust binary) and Temporal `1.32.2` (multi-component cluster). | Windows local Defender/filesystem latency of `restate-server.exe` vs. Temporal dev server. | **Local Windows Slice 1:** Local SQLite state engine behind `OrchestrationPort`. **Post-Slice Target:** Prefer **Restate** for single-host/Windows ergonomics; retain **Temporal** behind `OrchestrationPort` for enterprise multi-region fleets. |
| **Graph Renderers** | `graph-pipeline` extracted 4,641 nodes / 10,967 edges. `graph-viewer` chunks: Cytoscape (1.88 MB), 3D Force (1.46 MB), ELK (1.46 MB), G6 (1.40 MB); `ui-perspectives`: 510 kB. | Exact frame rate threshold between `@xyflow/react` DOM vs. G6/Cytoscape at 500–2,000 nodes on target hardware. | **`@xyflow/react` + `elkjs`** for workflows/workspaces/swimlanes (<300 nodes); **`DsmMatrixView`** for dependency audits; **one lazy Canvas renderer (`AntV G6` v5 or `Cytoscape`)** for >300-node AST subgraphs. Retire `3d-force-graph` and duplicate renderers. |

---

## 10. Revised Vertical-Slice Specification

**Target Project:** `c:\projects\placid` itself.  
**Target Engineering Task Executed Inside the Slice:** Wire one real backend-to-UI operational flow (`GET /api/projects` + blast-radius query + live task/evidence state) replacing static mock data in `packages/ui-perspectives`.

### 10.1 Pre-Slice Capabilities (Mode B0 Bootstrap) vs. Slice Execution (Mode B1)

| Component | Built Before Slice (Mode B0 Bootstrap) | Executed / Proven During Slice (Mode B1) |
| :--- | :--- | :--- |
| **1. Storage & Migrations** | Unified SQLite DAL (`WAL`, `busy_timeout=5000`), Alembic initial schema (`projects`, `repositories`, `snapshots`, `work_items`, `assignments`, `executions`, `events`, `leases`, `verifications`, `evidence`, `approvals`). | Stores live `Project`, `Snapshot`, `WorkItem`, `Event`, and `Evidence` records across process restarts. |
| **2. Snapshotter & Worktree Manager** | `SnapshotService` (temporary `GIT_INDEX_FILE` tree hash) & `WorktreeLeaseManager` (`git worktree add` + SQLite `MutationLease`). | Snapshots `c:\projects\placid` at exact working state; allocates isolated worktree + lease for the Developer agent. |
| **3. Polymath Bridge** | Fix `c:/x` hardcoded fallback in `graph-pipeline`; expose CLI/JSON call accepting `--repo` + snapshot path; exclude `dist/` in Vitest. | Runs real DepCruise + SCIP extraction on the snapshot; returns exact N-hop blast radius of the targeted UI/Python files. |
| **4. Dev Workspace & Agent Adapter** | `DevWorkspace` contract + **one** `ExternalAgentAdapter` (spawns configured CLI coding agent in isolated worktree). | Real external coding agent modifies code & tests inside the isolated worktree and emits a `ChangeSet` (`git diff`). |
| **5. Independent Verifier & Signer** | `VerificationRunner` (clean snapshot worktree + `ChangeSet`, runs real `pytest` / `tsc` / `vitest`, parses structured counts/exit codes, signs `Evidence` with local Ed25519 key). | Independently verifies the `ChangeSet` in a clean worktree (never trusting agent output) and persists signed `Evidence`. |
| **6. Command/Event API & UI** | FastAPI `POST /api/commands` (idempotency + ETag) & `GET /api/events/stream` (SSE replay); minimal `ui-perspectives` connected view showing real `WorkItem`, blast-radius subgraph, `Evidence` status, and `Approve`/`Rework` buttons. | Live UI updates via SSE during agent run; Human Operator triggers **Request Rework** once and **Approve** after inspection via `POST /api/commands`. |

### 10.2 Explicit Acceptance Tests

1. **AT-1 (Snapshot & Intelligence Parity):** Modify 1 tracked file without committing; trigger snapshot + extraction. Verify `snapshot_id` reflects the uncommitted byte state and Polymath lists real files in `c:\projects\placid` (not `c:/x`).
2. **AT-2 (Lease & Worktree Isolation):** Acquire a lease on `packages/ui-perspectives/**`; attempt a second overlapping lease. Verify `409 LEASE_CONFLICT`. Verify agent writes strictly inside `<worktrees>/<session_id>` while primary `c:\projects\placid` `git status` remains untouched.
3. **AT-3 (Process Crash & HITL Recovery):** Kill FastAPI while execution is at `AWAITING_HUMAN_APPROVAL`; restart and reconnect SSE with `Last-Event-ID`. Verify state reloads from SQLite and missed events replay cleanly without duplicate steps.
4. **AT-4 (Rework Loop & Optimistic Concurrency):** Submit `POST /api/commands` with stale `expected_etag` -> verify `409 CONFLICT`. Submit valid `RequestRework` -> verify prior `Evidence` is marked superseded and new agent attempt executes.
5. **AT-5 (Independent Verification & Stale Invalidation):** Verify clean-worktree `VerificationRunner` records `tests_executed > 0`, `exit_code == 0`, valid Ed25519 signature, and human `Approval`. Modify 1 byte in target worktree -> verify `Evidence` immediately resolves as `STALE_SNAPSHOT`.

---

## 11. Implementation Authorization Checklist

Implementation of **Mode B0 Prerequisites** is ready for authorization once the Human Chief Operator confirms:

- [ ] **Git Hygiene Confirmed:** Disposition of existing uncommitted baseline changes (7 modified tracked files, 37 untracked paths) decided before creating the B0 implementation branch.
- [ ] **Target External Coding Agent Selected:** Single CLI/API agent adapter (`claude`, `codex`, `gemini`, or headless runner) designated for Slice 1.
- [ ] **Local Signing Key Location Approved:** Ed25519 signing key directory outside `c:\projects\placid` (e.g., `%LOCALAPPDATA%\placid\keys\`) confirmed.
- [ ] **Pre-Slice Step 0 Fixes Approved:** `.cargo/config.toml` MSVC linker repair, running all 19 pytest tests in `test:py`, excluding `dist/` in Vitest, parameterizing `c:/x` in `graph-pipeline`, and removing `eval()` in `action_types.py`.
- [ ] **ADR Ledger Accepted:** Provisional acceptance of ADR-001 through ADR-006 (see [../decisions/2026-11-25-phase-1-2-architecture-closure-adrs.md](../decisions/2026-11-25-phase-1-2-architecture-closure-adrs.md)).
