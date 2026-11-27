---
title: "Placid Phase 1: Architectural Synthesis and Engineering Programme"
status: "active"
created: 2026-11-25
updated: 2026-11-25
author: "Naveen"
scribe: "Antigravity"
tags: [architecture, synthesis, operating-environment, reflexivity, linkml, poka-yoke, temporal, zen-engine]
---

# Placid Phase 1: Architectural Synthesis and Engineering Programme

## 1. Product Charter

### 1.1 Core Identity
**Placid is an open-source, reflexive engineering operating environment.**  
It provides the shared cognitive, operational, and verification substrate through which **human operators and autonomous AI agents** jointly understand, specify, develop, test, and govern complex software systems.

```
       ┌─────────────────────────────────────────────────────────────┐
       │                   HUMAN CHIEF OPERATOR                      │
       │     (Strategy, Domain Boundaries, Final Policy Authority)    │
       └──────────────────────────────┬──────────────────────────────┘
                                      │
                   Commands, Intent   │   Verified Receipts,
                    & HITL Reviews    │   Blast Radii, Alerts
                                      ▼
       ┌─────────────────────────────────────────────────────────────┐
       │             PLACID ENGINEERING OPERATING ENVIRONMENT         │
       │  Shared Semantic Foundation • Orchestration • Verification  │
       └──────────────┬───────────────────────────────┬──────────────┘
                      │                               │
        Placid Dogfooding                             │ External Target Projects
        (Reflexive Evolution)                         │ (e.g., Gurudevi)
                      ▼                               ▼
       ┌──────────────────────────────┐┌──────────────────────────────┐
       │   PLACID REPOSITORY CORE     ││  EXTERNAL SOFTWARE SYSTEMS   │
       │  (Kernel, Engines, Canvases) ││   (Apps, Backend Services)   │
       └──────────────────────────────┘└──────────────────────────────┘
```

### 1.2 The Reflexive Mandate
Placid is fundamentally **reflexive**: it must be capable of operating on its own source code, dependencies, architecture models, and verification suites using the exact same mechanisms it provides for external projects. This reflexivity accelerates development velocity while preventing architectural drift through continuous dogfooding.

### 1.3 What Placid Is NOT (Anti-Patterns & Non-Goals)
* **NOT merely a coding-agent launcher:** Placid does not simply spin up subprocesses running prompt-to-patch loops in an unmonitored vacuum.
* **NOT a generic workflow visual builder:** Placid is not a drag-and-drop node graph (e.g., n8n, Dify) that replaces strongly-typed engineering code with untyped JSON blobs.
* **NOT a collection of superficial agent personas:** Roles in Placid are not whimsical prompt personas ("You are an expert PM"); they are **formal capability, tool, and invariant contracts** operating inside bounded workspaces.
* **NOT a standalone code graph application:** Visual code graphs are not an end product; they serve as an **active spatial index and blast-radius sensor** for engineering operations.
* **NOT a software factory toy:** Placid does not generate synthetic boilerplate that bypasses local linters and compiler toolchains.

---

## 2. Project Boundaries & System Topology

Placid operates in an ecosystem alongside other distinct projects. Maintaining explicit boundary isolation prevents monolithization and dependency entanglement.

```mermaid
graph TD
    subgraph HumanOperator["Human Operational Plane"]
        Operator["Human Chief Engineer / Operator"]
    end

    subgraph PlacidSystem["Placid Engineering Operating Environment"]
        PlacidCore["Placid Core Platform<br/>(c:\projects\placid)"]
        SemanticSpine["Shared Semantic Spine<br/>(LinkML + SQLite WAL)"]
        Workspaces["Role Workspaces<br/>(BA, Arch, Dev, QA...)"]
        Conveyor["Durable Verification Conveyor<br/>(Poka-Yoke Gates)"]
    end

    subgraph ReusableSubstrates["Reusable Engineering Substrates"]
        Polymath["Polymath Code Intelligence<br/>(@intuitui-labs/graph-pipeline)<br/>(Tree-sitter, SCIP, DepCruise)"]
        ZenRules["GoRules Zen Engine<br/>(Deterministic JDM Execution)"]
    end

    subgraph TargetProjects["Managed Target Systems"]
        Dogfood["Placid Itself<br/>(Reflexive Self-Engineering)"]
        Gurudevi["Gurudevi Application<br/>(Independent Target System)"]
        ExternalApps["Future Client / SME Projects"]
    end

    Operator <-->|Bidirectional Ops Cockpit| PlacidCore
    PlacidCore --> SemanticSpine
    PlacidCore --> Workspaces
    PlacidCore --> Conveyor

    PlacidCore -->|Imports as Service| Polymath
    PlacidCore -->|Embeds via PyO3| ZenRules

    Conveyor -->|Governs & Verifies| Dogfood
    Conveyor -->|Governs & Verifies| Gurudevi
    Conveyor -->|Governs & Verifies| ExternalApps
```

### Boundary Definitions
1. **Placid (`c:\projects\placid`):** The primary engineering operating environment: kernel, state machines, role workspace harnesses, verification conveyors, and human operational cockpits.
2. **Polymath / Code Intelligence (`@intuitui-labs/graph-pipeline`):** An independent, reusable code analysis and ontology substrate. Placid consumes Polymath via standard programmatic APIs and MCP tools to extract ASTs, SCIP symbol graphs, and module dependencies.
3. **Gurudevi (`c:\projects\gurudevi-attic` or future repo):** An independent consumer application. It is a **target system managed by Placid**, not part of Placid’s internal codebase.
4. **Other Workspace Repositories (`c:\projects\*`):** Projects like `decision-models`, `packages/form-builder-engine`, and `rn-terrain` remain distinct, sovereign projects. Placid does not merge or scan them unless explicitly configured as a managed target repository.

---

## 3. Capability Map Across Architectural Domains

```
┌────────────────────────────────────────────────────────────────────────────────────────────────────────┐
│                                PLACID PLATFORM CAPABILITY MAP                                         │
├────────────────────────────────────────────────────────────────────────────────────────────────────────┤
│ 1. SHARED SEMANTIC FOUNDATION                                                                          │
│    • Canonical LinkML Entity Model       • Provenance Ledger (W3C PROV-O)  • Version Vectors / ETags   │
│    • Graph Relational Storage (SQLite)   • Fast Analytics (DuckDB)         • Bounded URI Naming        │
├────────────────────────────────────────────────────────────────────────────────────────────────────────┤
│ 2. REPOSITORY & ENGINEERING INTELLIGENCE                                                               │
│    • Module Dependency Graphs (DepCruise)• Compiler Symbol Graphs (SCIP)   • AST Ingestion (Tree-sitter)│
│    • N-Hop Blast-Radius Calculator       • Architecture Models (LikeC4)    • Change Impact Analyzer    │
├────────────────────────────────────────────────────────────────────────────────────────────────────────┤
│ 3. PROFESSIONAL ROLE WORKSPACES                                                                        │
│    • Business Analyst (EARS & JDM)       • System Architect (C4 & Scope)   • UX Architect (XState Nav) │
│    • Developer (Atomic Units <=100 LoC)  • QA Auditor (Exit 0 Evidence)    • Security / DevOps Enforcer│
├────────────────────────────────────────────────────────────────────────────────────────────────────────┤
│ 4. KNOWLEDGE & POLICY INFRASTRUCTURE                                                                   │
│    • First-Principles Knowledge Packs    • Negative Guardrails Catalog     • SDLC Standard SOPs        │
│    • Architecture Decision Records (ADRs)• EARS Specification Templates    • Reusable OSS Catalog      │
├────────────────────────────────────────────────────────────────────────────────────────────────────────┤
│ 5. ORCHESTRATION & DURABLE EXECUTION                                                                   │
│    • Deterministic State Conveyor        • Replayable Activity Sagas       • Isolated Process Runners  │
│    • Human-in-the-Loop (HITL) Suspension • Bidirectional Rework Routing   • Precondition Predicates   │
├────────────────────────────────────────────────────────────────────────────────────────────────────────┤
│ 6. VERIFICATION, EVIDENCE & GOVERNANCE                                                                 │
│    • Subprocess Verification Gates       • SHA-256 Audit Trail Chains      • Back-Stack BFS Invariants │
│    • Facet-Level RBAC Enforcement        • Non-Bypassable Poka-Yoke Gates  • Promotion & Merge Tokens  │
├────────────────────────────────────────────────────────────────────────────────────────────────────────┤
│ 7. HUMAN OPERATIONAL INTERFACE (DUAL-LENS COCKPIT)                                                     │
│    • Factory Overview Dashboard          • Dynamic Persona Lens Projector  • Interactive Topology Canvas│
│    • GoRules JDM Decision Sandbox        • XState Wireframe Flow Runner    • Live Telemetry Stream     │
└────────────────────────────────────────────────────────────────────────────────────────────────────────┘
```

---

## 4. Domain Model and Shared Ontology

The Phase 0/0.1 audit revealed a sharp split between Universe A (ad-hoc Pydantic models in `engine-py`) and Universe B (LinkML code-graph ontology in `graph-pipeline`).  
**Placid Phase 1 unifies both into a single LinkML canonical ontology.**

```mermaid
classDiagram
    class Project {
        +String project_id
        +String name
        +URI repo_root
        +String active_branch
    }

    class Component {
        +String component_id
        +String layer
        +String technology
        +String file_path
    }

    class WorkItem {
        +String item_id
        +String title
        +String status
        +String assigned_role
        +int estimated_loc
    }

    class RoleContract {
        +String role_id
        +int station_index
        +String[] allowed_input_fields
        +String[] allowed_tools
        +String[] poka_yoke_rules
    }

    class WorkerSession {
        +String session_id
        +String worker_type
        +String model_name
        +String active_role_id
    }

    class DecisionReceipt {
        +String receipt_id
        +String trace_id
        +String timestamp_utc
        +String rule_version
        +String decision_outcome
        +String sha256_evidence_hash
    }

    class VerificationGate {
        +String gate_id
        +String command
        +int expected_exit_code
        +bool passed
    }

    Project "1" --> "*" Component : contains
    Project "1" --> "*" WorkItem : tracks
    WorkItem "*" --> "1" RoleContract : governed_by
    WorkerSession "*" --> "1" RoleContract : operates_as
    WorkerSession "1" --> "*" DecisionReceipt : produces
    DecisionReceipt "1" --> "1" VerificationGate : validated_by
```

### 4.1 Canonical Identifier and Versioning Scheme
* **Namespace Scheme:** All entity URIs follow `placid:<project-id>:<entity-type>:<entity-id>` (e.g., `placid:core:component:engine_py`).
* **Optimistic Concurrency:** Every entity maintains an `etag` computed as `sha256(canonical_json(entity))` to guarantee atomic read-modify-write safety across human and AI updates.
* **Storage Architecture:** Dual-engine storage spine:
  - **SQLite OLTP:** Single file `canonical_graph.db` with WAL mode enabled for acid writes, state machines, receipts, and session transactions.
  - **Attached DuckDB Engine:** Executes zero-copy vector/analytical queries and multi-hop graph rollups directly against the SQLite file without data duplication.

---

## 5. Role and Workspace Model

Placid enforces strict conceptual boundaries between the **Role**, the **Workspace**, and the **Worker**:

| Dimension | Definition | Implementation In Placid |
| :--- | :--- | :--- |
| **Role** | A formal responsibility, capability, and policy contract. | LinkML contract defining input schema, output schema, allowed tools, and invariant gates. |
| **Workspace** | The dedicated operating environment, contextual memory, working files, and tools. | Isolated workspace directory containing staged files, scoped knowledge packs, and sandboxed CLI adapters. |
| **Worker** | The operational entity executing actions inside the workspace. | Either a **Human Engineer** (via Cockpit UI) or an **AI Agent** (via tool harness). |

### 5.1 The 8 Professional Workspaces

```
┌────────────────────────────────────────────────────────────────────────────────────────────────────────┐
│                                   THE 8 PLACID ROLE WORKSPACES                                         │
├────────────────────┬───────────────────────────────────┬───────────────────────────────────────────────┤
│ Workspace          │ Scope & Mandatory Responsibilities│ Allowed Tools & Kinetic Adapters              │
├────────────────────┼───────────────────────────────────┼───────────────────────────────────────────────┤
│ 1. Business        │ • EARS syntax requirement parsing │ • GoRules zen-engine JDM simulator            │
│    Analyst (BA)    │ • JDM decision table generation   │ • EARS syntax linter                          │
│                    │ • Zero-token deterministic rules  │ • Markdown requirements spec compiler         │
├────────────────────┼───────────────────────────────────┼───────────────────────────────────────────────┤
│ 2. Project         │ • Dependency graph sequencing     │ • DuckDB graph query engine                   │
│    Manager (PM)    │ • Budget ceiling allocation ($)   │ • SLA tracking chronometer                    │
│                    │ • KPI tracking and SLA monitoring │ • Human approval escalation dispatcher        │
├────────────────────┼───────────────────────────────────┼───────────────────────────────────────────────┤
│ 3. System          │ • C4 L2 Component architecture    │ • LikeC4 compiler / renderer                  │
│    Architect       │ • Zero-trust field scoping        │ • OpenAPI 3.1 contract validator              │
│                    │ • Blast-radius impact analysis    │ • Polymath blast-radius query engine          │
├────────────────────┼───────────────────────────────────┼───────────────────────────────────────────────┤
│ 4. UX Interaction  │ • Route statechart compilation    │ • XState 6 statechart compiler                │
│    Architect       │ • Reversible back-stack navigation│ • Graph BFS reachability validator            │
│                    │ • W3C a11y semantic landmarking   │ • Wireframe mockup runner                     │
├────────────────────┼───────────────────────────────────┼───────────────────────────────────────────────┤
│ 5. Development     │ • Atomic code implementation      │ • Language compilers (`rustc`, `tsc`)         │
│    Engineer (Dev)  │ • Strict <= 100 LoC per work unit │ • Tree-sitter AST diff verifier               │
│                    │ • Unit test authoring             │ • Git slice commit & patch formatter          │
├────────────────────┼───────────────────────────────────┼───────────────────────────────────────────────┤
│ 6. QA & Compliance │ • Zero-tolerance exit code 0 gate │ • Native test runners (`cargo test`, `pytest`)│
│    Auditor (QA)    │ • CTFL / NIST evidence logging    │ • SHACL graph validator (`pyshacl`)           │
│                    │ • Bidirectional rework routing    │ • Coverage & regression analyzer              │
├────────────────────┼───────────────────────────────────┼───────────────────────────────────────────────┤
│ 7. Security        │ • Zero-trust credential scoping   │ • AST secret scanner                          │
│    Engineer        │ • Dependency CVE analysis         │ • Dependency vulnerability checker            │
│                    │ • Precondition policy enforcement │ • Cedar policy engine                         │
├────────────────────┼───────────────────────────────────┼───────────────────────────────────────────────┤
│ 8. DevOps / SRE    │ • Monorepo build optimization     │ • `pnpm` workspace manager                    │
│    Engineer        │ • Environment parity verification │ • Container runner / process isolator         │
│                    │ • Release packaging and tagging   │ • Linker path and environment diagnostician   │
└────────────────────┴───────────────────────────────────┴───────────────────────────────────────────────┘
```

---

## 6. Execution and Orchestration Architecture

```mermaid
sequenceDiagram
    autonumber
    actor User as Human Operator
    participant UI as Placid Cockpit (React 19)
    participant Engine as Orchestration Spine (FastAPI)
    participant DB as SQLite WAL Store
    participant Worker as Agent / Tool Harness
    participant Gate as Poka-Yoke Invariant Gate

    User->>UI: Submit Engineering Task / Requirement
    UI->>Engine: POST /api/tasks (IntakeRequest)
    Engine->>DB: Persist Task & Transition to 'ba' Workspace
    Engine->>Worker: Dispatch BA Workspace Job
    Worker->>Engine: Return EARS Spec & GoRules JDM Decision Table
    Engine->>Gate: Evaluate Station 2 Gate (Zero Unhandled Rule Paths)
    alt Gate Passed
        Gate-->>Engine: Gate Receipt (Exit 0, Passed)
        Engine->>DB: Log Audit Step & Advance to 'architect'
        Engine->>UI: Broadcast Station Advance (SSE Event)
    else Gate Failed (Missing Rule / Invariant Breach)
        Gate-->>Engine: Gate Receipt (BLOCKED, Error Diagnostics)
        Engine->>DB: Log Blocking Step & Trigger Rework
        Engine->>Worker: Route Backward Rework (e.g., BA -> PM)
        Engine->>UI: Alert Operator (Exception Highlight)
    end
```

### 6.1 Deterministic vs. Non-Deterministic Separation
Following the proven Temporal pattern:
1. **The Orchestration Spine (Deterministic Brain):** Functions as a strict event-driven state machine. Given a history of past events, its transitions are 100% deterministic, reproducible, and verifiable. It manages state transitions, gate receipts, and routing logic without performing raw network calls or arbitrary code execution.
2. **The Worker Activities (Non-Deterministic Hands):** All external calls (spawning an LLM agent, running `cargo test`, compiling TypeScript, or querying a git log) are encapsulated inside isolated worker activities. Each activity execution records:
   - Request payload
   - Execution duration
   - Environment context
   - Exact stdout/stderr
   - Process exit code
   - Cryptographic SHA-256 evidence hash

### 6.2 State Persistence and Resumability
* Checkpoints are written to SQLite tables (`task_checkpoints`, `node_versions`) before and after every transition.
* If the engine process crashes or restarts, it reloads the latest verified checkpoint and resumes execution without re-running completed activities or losing state.

---

## 7. Human Operational Interface (Information Architecture)

The front-end must not be a disconnected mock. It must be an **operational systems cockpit** providing clear, actionable visibility into both high-level business objectives and low-level code mechanics.

```
┌────────────────────────────────────────────────────────────────────────────────────────────────────────┐
│ PLACID COCKPIT HEADER: [Project: placid (main)] [Station: Station 3 (Architect)] [Mode: Systems/Ops]   │
├───────────────────────────────────┬────────────────────────────────────────────────────────────────────┤
│ 1. WORKSPACE NAVIGATOR            │ 2. COMPOUND TOPOLOGY CANVAS (@xyflow/react + ELK)                  │
│    ▼ placid (Monorepo)            │ ┌────────────────────────────────────────────────────────────────┐ │
│      ├─ crates/core-rust          │ │  Layer 0: Monorepo Root Boundary                               │ │
│      ├─ services/engine-py        │ │  ┌───────────────────────┐   ┌───────────────────────────────┐ │ │
│      └─ packages/ui-perspectives  │ │  │ crates/core-rust      │──>│ services/engine-py            │ │ │
│                                   │ │  │ [lib.rs] (Risk Kernel)│   │ [app.py] (FastAPI Spine)      │ │ │
│    ▼ Active Station Conveyor      │ │  └───────────────────────┘   └──────────────┬────────────────┘ │ │
│      [1:PM] -> [2:BA] -> [3:Arch]*│ │                                             │                  │ │
│      -> [4:UX] -> [5:Dev] -> [6:QA│ │                                             ▼                  │ │
│                                   │ │                              ┌───────────────────────────────┐ │ │
│    ▼ Persona Lens Filter          │ │                              │ packages/ui-perspectives      │ │ │
│      (•) All Systems              │ │                              │ [App.tsx] (Cockpit UI)        │ │ │
│      ( ) Business Analyst (JDM)   │ │                              └───────────────────────────────┘ │ │
│      ( ) Architect (C4 & Scopes)  │ └────────────────────────────────────────────────────────────────┘ │
│      ( ) UX Screens & Navigation  │                                                                    │
├───────────────────────────────────┴────────────────────────────────────────────────────────────────────┤
│ 3. CONTEXTUAL DRAWER & EXCEPTION INSPECTOR (Toggles on node selection or gate exception)               │
│    • Invariant Status: ⚠️ Station Gate 5 Blocked — Linker Failure in crates/core-rust (msvcrt.lib)      │
│    • Blast-Radius Impact: 3 Downstream Services Affected • Precondition: Exit code 0 required         │
│    • Actions: [Trigger Agent Repair] [Inspect Raw Logs] [Escalate to Human Override]                  │
└────────────────────────────────────────────────────────────────────────────────────────────────────────┘
```

### 7.1 Information Architecture Principles
1. **Contextual Object Profiles:** Selecting any file, task, or station node on the canvas opens a contextual inspector showing its active role, contracts, upstream/downstream blast radius, and latest evidence receipt.
2. **Exception-Oriented Management:** When all invariants pass, the UI remains calm and minimal. When a gate fails, the canvas highlights the exact fault line, its upstream root cause, and downstream impact.
3. **True Dual-Mode Perspective:** A single click toggles between:
   - **Business Operations View:** Mandate progress, EARS requirement fulfillment, GoRules JDM decision sandboxes, and clickable wireframe simulators.
   - **Systems Cockpit View:** C4 microservice boundaries, AST call graphs, compile receipts, container health, and SQLite table schemas.

---

## 8. Bidirectional Event and Command Architecture

To bridge the gap discovered in Phase 0 where the React UI had zero backend connectivity, Placid establishes a bidirectional event and command bus over HTTP and Server-Sent Events (SSE).

```
   [ UI Cockpit / CLI Client ]                    [ Placid Backend Spine ]
               │                                             │
               │────── 1. POST /api/commands ───────────────>│ (Dispatches to Engine)
               │   (Command: DispatchTask, ToggleCondition)  │
               │                                             │
               │<───── 2. 202 Accepted (CommandReceipt) ─────│ (Idempotency Key)
               │                                             │
               │<═════ 3. GET /api/events/stream (SSE) ══════│ (Real-Time Push)
               │   (Event: NodeUpdated, GateFailed, Alert)   │
```

### 8.1 Wire Protocols & Contracts
* **Commands (Inbound):** Strongly-typed JSON commands sent via `POST /api/commands`:
  - `DispatchTaskCommand`: Assigns a new engineering slice to a specific workspace.
  - `UpdateFailureConditionCommand`: Enables or tunes a Poka-Yoke invariant.
  - `HumanApprovalCommand`: Resolves a HITL gate suspension with human approval notes.
* **Events (Outbound Stream):** High-throughput Server-Sent Events emitted via `GET /api/events/stream`:
  - `NodeStateChangedEvent`: Transmits updated entity facets and optimistic concurrency ETags.
  - `VerificationReceiptEmittedEvent`: Notifies the UI of pass/fail test runs with stdout snippets.
  - `ConveyorAdvancedEvent`: Signals station advancement across the 6-station line.
* **Optimistic Updates:** The React UI renders intent immediately, reconciling with the authoritative event stream via entity version vectors.

---

## 9. Repository Intelligence Integration Model

The Polymath codebase analysis engine (`packages/graph-pipeline`) provides rich code intelligence that must be properly integrated into Placid.

```mermaid
graph LR
    subgraph RepoDisk["Target Repository Workspace"]
        Files["Source Code & Configurations<br/>(Rust, Python, TypeScript)"]
    end

    subgraph Adapters["Polymath Extractor Adapters"]
        SCIP["SCIP Adapter<br/>(@scip-code/scip)"]
        TreeSitter["Tree-sitter Adapter<br/>(web-tree-sitter AST)"]
        DepCruise["Dependency-Cruiser<br/>(Module Imports)"]
    end

    subgraph KnowledgeStore["Placid Intelligence Engine"]
        LinkML["LinkML Code Graph Model<br/>(code-graph.linkml.yaml)"]
        ImpactEngine["Blast-Radius & Reachability<br/>(N-Hop Transitive Closures)"]
        MCPServer["Placid Intelligence MCP Server<br/>(graph_blast_radius, search)"]
    end

    Files --> SCIP
    Files --> TreeSitter
    Files --> DepCruise

    SCIP --> LinkML
    TreeSitter --> LinkML
    DepCruise --> LinkML

    LinkML --> ImpactEngine
    ImpactEngine --> MCPServer
```

### 9.1 Ingestion Triggers
1. **Initial Workspace Onboarding:** Full extraction index compiled into `canonical_graph.db`.
2. **Post-Agent Patch Trigger:** After an AI agent modifies code in Station 5 (Dev), an incremental extraction runs exclusively over the touched files to calculate blast radius and verify that no unauthorized boundaries were violated.
3. **Pre-Commit Verification Gate:** Git pre-commit hooks verify that all dependencies adhere to declared Layer 0 boundaries using dependency-cruiser.

### 9.2 Elimination of Hardcoded Paths
All hardcoded references (such as `process.env.GRAPH_TARGET_REPO ?? 'c:/x'`) are strictly parameterized to resolve against the active project's configured `repo_root`.

---

## 10. Open-Source Software (OSS) Adoption and Build-vs-Buy Matrix

Placid adheres to a strict engineering principle: **Never implement custom greenfield code where mature, verified OSS alternatives exist.**

| Architectural Subsystem | Candidate OSS Technologies | Recommendation | Strategy | Justification & Architecture Rationale |
| :--- | :--- | :--- | :--- | :--- |
| **Durable Workflow Orchestration** | Temporal, Camunda 8 (Zeebe), Restate, LoopForge, Archon | **Temporal or Restate via thin adapter** | **ADOPT (Adapter)** | Building a custom distributed event-replay state engine in Python is a waste of engineering capital. Temporal and Restate provide world-class durability, automatic activity retries, and failure recovery. |
| **Business Rule Decisions** | GoRules `zen-engine`, Camunda DMN | **GoRules `zen-engine`** | **RETAIN (Existing)** | Already integrated in `engine-py`. The Rust PyO3 engine executes JSON Decision Models in sub-millisecond times with zero prompt token burn. |
| **Semantic Modeling & Validation** | LinkML, RDF/OWL, SHACL, JSON Schema | **LinkML + SHACL** | **ADOPT (Unify)** | LinkML compiles one canonical schema into Pydantic models, TypeScript interfaces, SQL DDL, and SHACL shapes. Eliminates dual-universe schema drift. |
| **Code Intelligence & AST** | Tree-sitter, SCIP, Joern, dependency-cruiser | **SCIP + Tree-sitter + DepCruise** | **RETAIN & WIRE** | Already functional in `graph-pipeline`. Simply parameterize repository roots and wire query outputs directly into Station 3 (Architect) and Station 5 (Dev). |
| **Graph Visualization Canvas** | Cytoscape.js, AntV G6, 3D Graph, @xyflow/react, ELK | **@xyflow/react + ELK (`elkjs`)** | **CONSOLIDATE** | Retire Cytoscape and AntV G6 (eliminating 4+ MB of bloated bundles). `@xyflow/react` combined with `elkjs` provides ideal compound node grouping and performance. |
| **Agent Sandboxing & Execution** | OpenShell, Docker / Podman CLI, E2B | **Container / OpenShell sandbox** | **ADOPT** | Raw subprocess execution or Python `eval()` is insecure. Agents generating code must run inside isolated process sandboxes with resource caps. |
| **Precondition Evaluation** | Simple-Eval, AST whitelist, GoRules Zen | **GoRules Zen Expressions** | **REPLACE `eval()`** | Replace native Python `eval()` in `action_types.py` with GoRules Zen expressions or an AST-parsed whitelist to eliminate code execution vulnerabilities. |

---

## 11. Security and Verification Architecture

Placid's security architecture operates on **verifiable proof, not conversational trust**:

```
[ Inbound Requirement ] ──> [ Zero-Trust Scoping Filter ] ──> [ Sandboxed Activity Runner ]
                                                                        │
                                                                        ▼
[ Git Branch Merge ] <── [ Invariant Poka-Yoke Gate ] <── [ Exit Code 0 Verification ]
```

### 11.1 Zero-Trust Scoping Filter
When an agent or tool is invoked in any station, it receives a strictly partitioned payload:
* Fields outside the station's `allowed_input_fields` contract are stripped deterministically.
* Tools outside `allowed_tools` are withheld from the worker's execution harness.

### 11.2 Independent Verification Gates
Verification is completely decoupled from worker execution:
1. **Compilation Gate:** Native compiler (`cargo check`, `tsc`) must exit 0.
2. **Test Suite Gate:** Dedicated test runners (`cargo test`, `pytest`, `vitest`) must execute authentic assertions and return exit code 0.
3. **Structural AST Diff Gate:** Tree-sitter verifies that changes conform to work-unit size constraints ($\le 100$ LoC).
4. **Cryptographic Provenance:** Receipts record SHA-256 digests of the input context, output patch, process exit code, and stdout logs. Tamper-evident receipts are signed and stored in SQLite.

---

## 12. Recursive Engineering Model (Self-Reflexivity)

Placid achieves true reflexivity through a tripartite operating cycle:

```
                  ┌─────────────────────────────────────────────────────────┐
                  │                 THE REFLEXIVE CYCLE                     │
                  └────────────────────────────┬────────────────────────────┘
                                               │
                                               ▼
                         ┌───────────────────────────────────────────┐
                         │ 1. PLACID OPERATES ON EXTERNAL SYSTEMS    │
                         │    (e.g., builds features for Gurudevi)   │
                         └─────────────────────┬─────────────────────┘
                                               │ Verified Telemetry &
                                               │ Edge-Case Insights
                                               ▼
                         ┌───────────────────────────────────────────┐
                         │ 2. PLACID OPERATES ON PLACID ITSELF       │
                         │    (e.g., repairs its own build configs,  │
                         │     adds workspaces, refactors backends)  │
                         └─────────────────────┬─────────────────────┘
                                               │ Proven Capabilities
                                               │ & Stabilized Tools
                                               ▼
                         ┌───────────────────────────────────────────┐
                         │ 3. PLACID UPGRADES ITS OWN SUBSTRATE      │
                         │    (Enhances LinkML schemas, refines JDM  │
                         │     rules, optimizes verification gates)  │
                         └───────────────────────────────────────────┘
```

### Preventing Circular Self-Validation
A critical risk of reflexive AI architectures is **tautological validation** (where an agent approves its own flawed code because its self-test shares the same blind spot). Placid prevents this through three architectural iron walls:
1. **External Process Authority:** Placid never treats an agent's self-reported "I verified this" as evidence. Only native process exit codes from external tools (`cargo`, `pytest`, `vitest`) are accepted.
2. **Separation of Roles:** The worker generating code (Dev) is structurally barred from executing the verification gate (QA); QA gates run in separate sandboxes.
3. **Human Gatekeeper Authority:** High-impact promotions (such as modifying Placid's own kernel or gate invariants) require mandatory human operational approval.

---

## 13. Incremental Implementation Roadmap & The Initial Vertical Slice

We reject "big bang" rewrites. Implementation proceeds across four disciplined, incremental phases:

```
Phase 1.1: Baseline & Toolchain Stabilization
├── Fix MSVC linker in .cargo/config.toml (ensure cargo test exits 0)
├── Eliminate hardcoded c:/x paths in graph-pipeline
└── Consolidate pytest suite in engine-py (execute all 19 tests in test:py)

Phase 1.2: Core Spine & Bidirectional Wire
├── Wire FastAPI backend to packages/ui-perspectives over SSE
├── Replace Python eval() in action_types.py with AST-safe expression runner
└── Unify domain entities using LinkML codegen across Python and TypeScript

Phase 1.3: Repository Intelligence Integration
├── Connect Polymath SCIP and DepCruise extraction to Placid SQLite database
└── Embed ELK layout engine into @xyflow/react canvas

Phase 1.4: Durable Orchestration & Agent Sandboxing
├── Implement Temporal/Restate activity harness for Station 5 (Dev)
└── Enforce containerized execution for code-generation activities
```

---

## 14. The Initial Vertical Slice: Dogfooding Placid

To prove the entire architectural pipeline end-to-end with zero speculation, Placid will execute **one thin, complete vertical slice on itself**:

### 14.1 Target Objective
**Diagnose and permanently repair the broken Rust linker in `crates/core-rust` so that `cargo test` exits with code 0, verified through the complete Placid conveyor.**

### 14.2 Step-by-Step Execution Workflow
1. **Target Project:** Placid monorepo (`c:\projects\placid`).
2. **Station 1 (PM):** Formulate task mandate: `Repair Windows MSVC linker path in .cargo/config.toml to restore authentic cargo test execution`.
3. **Station 2 (BA):** EARS syntax specification compiled:
   - `[REQ-RUST-01] When cargo test is invoked on crates/core-rust, the process shall link against MSVC CRT and return exit code 0.`
4. **Station 3 (Architect):** Polymath intelligence extracts dependencies of `crates/core-rust` and calculates zero downstream blast radius outside build configs.
5. **Station 4 (UX / Cockpit):** Operational UI renders the active task node and displays the blocked Station 5 gate status.
6. **Station 5 (Dev):** A real coding worker modifies `.cargo/config.toml` to supply the correct MSVC CRT library directory without breaking existing toolchain paths.
7. **Station 6 (QA & Verification):** The QA gate executes authentic native verification:
   ```powershell
   & "$env:USERPROFILE\.cargo\bin\cargo.exe" test --manifest-path Cargo.toml
   ```
   Requires authentic exit code 0 and records the SHA-256 evidence receipt into `canonical_graph.db`.
8. **Operational UI Broadcast:** The backend emits a real-time SSE event to the React cockpit, transitioning the conveyor badge from `BLOCKED` to `VERIFIED`.

---

## 15. Summary of Architecture Decisions (ADR Ledger)

| Decision Area | Verified Existing Capability | Proposed Target Architecture | Unresolved Question | Alternative Considered | Architecture Rationale |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **Durable State** | In-memory LangGraph with volatile state dict. | Temporal or Restate workflow activity runner. | Self-hosted Temporal vs Restate server overhead on Windows. | Custom SQLite WAL state machine. | Custom state replay engines accumulate edge-case bugs. Proven OSS engines handle retries and sagas reliably. |
| **Decision Rules** | GoRules `zen-engine` PyO3 in `engine-py`. | Retain and standardize GoRules for all BA stations. | None. Fully verified. | Camunda DMN. | Zen engine is fast, embedded, and already operational. |
| **Domain Schemas** | Split: Pydantic in engine-py vs LinkML in pipeline. | Single LinkML model generating Py and TS contracts. | Prefix commons collision for `cgo`. | Manual dual maintenance of Pydantic and TS interfaces. | Manual schema synchronization causes guaranteed drift. LinkML provides authoritative single-source codegen. |
| **Canvas UI** | Disconnected `@xyflow/react` in ui-perspectives. | Wire `@xyflow/react` to FastAPI backend via SSE events. | Optimal refresh rate for large multi-agent AST streaming. | Cytoscape / AntV G6 multi-page viewer. | `@xyflow/react` is modern, highly customizable, and already integrated into Placid's primary UI. |
| **Rust Kernel** | Pure Rust `crates/core-rust`, isolated. | Keep Rust for deterministic verification invariants; export FFI via PyO3 when needed. | MSVC linker path resolution across diverse Windows dev setups. | Complete rewrite in pure Python. | Rust provides compile-time memory safety, sub-millisecond execution, and cross-platform determinism. |
