---
title: "AI-Comfortable SDLC Role Workflow: Context Engineering, Progressive Tooling & Deterministic Handoffs"
status: "active"
created: 2026-11-27
updated: 2026-11-27
author: "Naveen"
scribe: "Antigravity"
tags: [architecture, research, workflow, context-engineering, sdlc, roles, langgraph, temporal]
---

# AI-Comfortable SDLC Role Workflow: Context Engineering, Progressive Tooling & Deterministic Handoffs

> **Core Question:** Given a 20-role SDLC taxonomy where each role brings deep domain knowledge, strict invariants, and ~15 specialized tools (300 tools total), **how do we design a workflow that an AI agent can comfortably follow, sustain, and hand off—both *within* each role and *between* roles—without context rot, tool confusion, or runaway loops?**

> **Executable Implementation:** Operationalized in [`ontology/sdlc-kernel.linkml.yaml`](../../ontology/sdlc-kernel.linkml.yaml), [`ontology/packs/sdlc/`](../../ontology/packs/sdlc/), [`src/pipeline/roleProfiles.ts`](../../src/pipeline/roleProfiles.ts), and `/api/engine/role-route` + `/api/engine/sdlc-context` (`atlas_role_route` / `atlas_sdlc_context` MCP tools).

---

## 1. Why Multi-Role SDLCs Break AI Agents Today

When teams take a rich human SDLC (20 roles × 15 tools × nuanced domain rules) and naively hand it to an LLM, five predictable failure modes emerge:

1. **Tool & Schema Overload (`20 × 15 = 300` tools):**
   Giving an agent dozens of overlapping tool schemas inflates system tokens, degrades tool-selection accuracy, and invites "confused deputy" mistakes (e.g., an implementation agent calling a deployment or policy-override tool).
2. **Context Rot & "Lost-in-the-Middle" Drift:**
   Passing an entire conversation transcript across `pm -> ba -> architect -> dev -> qa` mixes stale exploratory brainstorming with binding constraints. Models lose precision as irrelevant tokens accumulate.
3. **Compounding Reliability Decay ($p^n$ Trap) on Serial Waterfalls:**
   If every task is forced sequentially through 20 roles with $p = 0.92$ per-step reliability, end-to-end success drops to $0.92^{20} \approx 0.19$ unless deterministic gates catch errors locally and **only the required roles** are activated.
4. **Role Costume Theater vs. Real Boundaries:**
   Telling an LLM *"Act like a Senior Security Engineer"* without providing actual threat-surface diffs, SAST runners, and negative constraints produces plausible-sounding prose instead of verified security checks.
5. **Ambiguous Natural-Language Handoffs & Infinite Rework:**
   Prose handoffs (*"Backend looks good, please test"*) drop exact commit/snapshot hashes, changed edge cases, and open assumptions—leading to Ping-Pong rework loops between `dev` and `qa`.

---

## 2. The Core Paradigm: "The Desk, The Briefcase, and The Airlock"

Building on Placid's [Working Organisation](2026-11-24-placid-working-organisation.md), [Office & Station Substrate](2026-11-24-office-and-station-substrate-vs-ghost-harness.md), and [Phase 1.1/1.2 Closure](2026-11-25-phase-1-2-architecture-closure-and-bootstrap-readiness.md) models, an **AI-comfortable workflow** separates three concerns:

1. **The Desk (Intra-Role Workspace):**
   A bounded workstation containing **only** that role's principles, checklist, negative guardrails, and active tool subset (`<= 7` live affordances).
2. **The Briefcase (Compiled Context Packet):**
   Context engineering treats the LLM context window like RAM. Instead of replaying chat history, a deterministic **Context Compiler** packs only:
   - The `WorkItem` intent & EARS acceptance criteria
   - A 1–2 hop ontology / SCIP blast-radius slice from `placid-atlas`
   - Prior role `HandoffPacket` artifacts & open questions
   - Active `MutationLease` allowed file paths
3. **The Airlock (Inter-Role Deterministic Gate):**
   An agent never promotes its own work to the next role by prose assertion. Between every role transition sits a deterministic **Airlock** (TypeScript/Python/Rust/SHACL/JDM/Test checks) that validates schema, verifies snapshot hashes, stamps `Evidence`, and routes either forward, backward via typed `ReworkContext`, or to a human via `atlas_human_decide`.

---

## 3. Dynamic Role Composition (Never Run 20 Roles Blindly)

Placid Phase 1.1 established that **roles are reusable capability contracts, not a fixed 20-step assembly line**. An AI workflow stays fast and low-cost by using a **Tier-0 Deterministic Role Router** (GoRules JDM over `WorkItem` metadata + L3 `graph_blast_radius`) to compose the smallest valid role DAG per task:

| Change Archetype | Trigger Signal (Tier-0 JDM / Blast Radius) | Activated Role Subgraph |
| :--- | :--- | :--- |
| **Docs / Copy Fix** | Diff touches only `docs/**` or `*.md` | `tech_writer` $\to$ deterministic link/lint gate |
| **UI Token / A11y Polish** | Diff touches `src/viewer/**` or CSS tokens; `0` API changes | `ui_a11y` $\to$ `frontend_dev` $\to$ `qa` (`axe` + Playwright) |
| **Standard Feature Slice** | New endpoint + UI + schema | `pm` $\to$ `ba` $\to$ `architect` $\to$ [`backend_dev` ‖ `frontend_dev`] $\to$ `qa` |
| **Schema / Auth / Payment Slice** | Touches `ontology/`, migrations, `server/` auth, or financial JDM | `pm` $\to$ `ba` + `grc` $\to$ `architect` + `dba` + `sec_eng` $\to$ `backend_dev` $\to$ `qa` + `sec_eng` $\to$ `devops` |
| **Live Sev-1 Incident** | Alert / `/api/events` SLO burn | `sre` (mitigate) $\to$ `support_eng` (comms) $\to$ `backend_dev`/`devops` (hotfix) $\to$ `qa` (postmortem regression) |

**Why this keeps the AI comfortable:** Each role invocation sees a focused, realistic slice of work rather than bureaucratic noise, and parallel branches (e.g., `backend_dev` ‖ `frontend_dev` once `architect` locks contracts) run concurrently in isolated `git worktree` + `MutationLease` sandboxes.

---

## 4. How an AI Works Comfortably *Within* Each Role (The 5-Step Micro-Loop)

Every one of the 20 roles in [`sdlc-roles-taxonomy.md`](sdlc-roles-taxonomy.md) becomes effortless for an AI agent when execution inside the role follows one uniform **5-Step Intra-Role Micro-Loop**:

```mermaid
flowchart LR
    O["1. Orient<br/>(Read Compiled Briefcase<br/>+ 1-2 Hop Graph Slice)"] --> F["2. Frame<br/>(Check Principles, EARS,<br/>Checklist & Lease)"]
    F -->|"Ambiguity / Missing Input"| Q["Ask / Escalate Early<br/>(Typed Question / HITL)"]
    F -->|"Clear"| A["3. Act<br/>(Scoped Tool Use in<br/>Worktree / Sandbox)"]
    A --> V["4. Self-Verify<br/>(Deterministic Linters,<br/>SHACL, JDM, Unit Tests)"]
    V -->|"Local Fail"| A
    V -->|"Local Pass"| P["5. Package<br/>(Emit HandoffPacket +<br/>SHA-256 Snapshot & Exit)"]
```

### Taming the "15 Tools Per Role" Problem: Progressive Tool Disclosure
Asking an AI to choose among 15 tools per role (let alone 300 globally) is noisy. Instead, split each role's 15 tools into **three runtime tiers**:
1. **Tier A — Always-Mounted Core (`<= 5` tools):** The exact 3–5 primary MCP/CLI tools for that role's inner loop (e.g., for `backend_dev`: `read_file`, `edit_file`, `run_command` scoped to tests/linters, `graph_blast_radius`, `atlas_complete_task`).
2. **Tier B — On-Demand CLI / Catalog Adapters (`~7` tools):** Not mounted as live MCP tool schemas by default; listed as one-line entries in the role's `Catalog` card and invoked via CLI or lazy MCP only when needed (e.g., `schemathesis`, `hurl`, `sqlfluff`, `axe`).
3. **Tier C — External / Organizational Systems (`~3` tools):** Issue trackers, BI portals, or cloud consoles (`Linear`, `Metabase`, `Grafana`, `Vault`) accessed strictly through governed gateway adapters or human HITL steps.

### Memory & Context Hygiene Inside a Role
- **Pull-on-Demand Graph Navigation:** Instead of pasting 4,000 nodes into the prompt, give the agent `graph_search_nodes` and `graph_blast_radius` so it pulls only the exact upstream/downstream callers it needs.
- **Explicit Negative Guardrails ("What NOT to do"):** Models perform dramatically better when forbidden cross-role actions are explicit and physically enforced by the runtime (e.g., `backend_dev` cannot edit `ontology/constraints.shacl.ttl` or `qa` test acceptance policies inside the same `WorkItem` session).
- **Local Self-Repair Budget:** Inside Step 4 (`Self-Verify`), allow up to `3` tight edit-and-test iterations on compiler/test errors before surfacing a structured failure instead of thrashing indefinitely.

---

## 5. How AI Moves Comfortably *Between* Roles (Inter-Role Orchestration)

Transitions between roles are governed by **macro-orchestration** (LangGraph / Temporal / Placid SQLite `OrchestrationPort`), never by conversational whim.

```mermaid
flowchart TD
    R1["Role N Completes Step<br/>(e.g., Architect / Backend)"] --> HP["Emit Typed HandoffPacket<br/>(snapshot_sha, artifacts, evidence)"]
    HP --> GATE{"Deterministic Airlock Gate<br/>(Schema + SHACL + Tests + Policy)"}
    GATE -->|"Pass"| NEXT["Dispatch Next Role Assignment<br/>(Fresh Context, New Briefcase)"]
    GATE -->|"Fail: Defect / Contract Flaw"| REWORK{"Rework Budget Check<br/>(loop_count < max_hops?)"}
    REWORK -->|"Yes"| BACK["Route Typed ReworkContext<br/>back to Owner Role"]
    REWORK -->|"No (Loop Cap Hit)"| HITL["Suspend & Escalate<br/>(atlas_human_decide)"]
    NEXT -->|"Upstream Contract Edited"| STALE["Fascia Propagator<br/>Marks Downstream Evidence STALE"]
```

### A. The Typed `HandoffPacket` Contract
Every inter-role transition emits a structured record stored in SQLite/RDF—so the next agent **starts fresh with zero prior chat transcript**:

```json
{
  "work_item_id": "wi_auth_boundary_042",
  "from_role": "architect",
  "to_role": "backend_dev",
  "snapshot_sha": "4a2fe9d9c504cd06674ed11b981a9d302279a5a8",
  "policy_hash": "3a09206941527d1f5c08ab92fda66589a7070aabab77e98cb40e68ad5dc78a25",
  "artifacts_produced": [
    "docs/decisions/2026-11-27-auth-boundary-adr.md",
    "ontology/code-graph.linkml.yaml"
  ],
  "allowed_mutation_paths": ["server/apiPlugin.ts", "server/__tests__/apiSecurity.test.ts"],
  "acceptance_gates": ["pnpm run check-types", "vitest run server/__tests__/apiSecurity.test.ts"],
  "open_questions": [],
  "evidence_ids": ["ev_shacl_019", "ev_blast_021"]
}
```

### B. Bounded Rework & Typology of Backward Routing
When a downstream role (`qa`, `sec_eng`, `perf_eng`, `dba`) rejects a handoff, it does **not** dump raw logs into a chat reply. It emits a typed `ReworkContext` (extending [`services/engine-py/roles/base.py`](../../services/engine-py/roles/base.py)):
- `CODE_DEFECT` $\to$ routes to `backend_dev` / `frontend_dev` / `mobile_dev`
- `CONTRACT_FLAW` $\to$ routes to `architect` / `dba` (and invalidates downstream implementations)
- `RULE_AMBIGUITY` $\to$ routes to `ba` / `pm`
- `SECURITY_BLOCK` $\to$ routes to `backend_dev` + `sec_eng` review
- `A11Y_OR_UX_REGRESSION` $\to$ routes to `ui_a11y` / `ux`

**Anti-Thrash Circuit Breaker:** Each edge enforces `max_rework_hops` (typically `2`). If `loop_count > 2`, the engine refuses another blind AI retry and suspends cleanly at `atlas_human_decide` with the exact diff and failure history.

### C. Cross-Role Verification Independence & Staleness Propagation
1. **Clean-Snapshot Separation:** `qa` and `sec_eng` run against a clean `RepositorySnapshot` (detached `git worktree`), using a fresh agent context (and optionally a distinct model family) so the author's blind spots aren't repeated by the reviewer.
2. **Automatic `STALE_SNAPSHOT` Invalidation:** When any upstream role (`pm`, `ba`, `architect`, `dba`) amends a rule, contract, or shared file, Placid's `ChangePropagator` / `synthesizeFasciaEdges` (`src/server-bun/`) traverses `DEFINES`/`DEPENDS_ON`/`CONSTRAINS` edges and marks downstream verification receipts stale—forcing targeted re-verification instead of shipping outdated green badges.

---

## 6. Mapping This Research Back to Placid Today

Much of Placid's foundation is already aligned with this workflow—here is what exists vs. the concrete gaps to close next:

| Capability | Current State in Placid | Next Implementation Step |
| :--- | :--- | :--- |
| **Role Knowledge & Contracts** | 6 roles implemented in `services/engine-py/roles/` + `role_knowledge.py` (`pm`, `ba`, `architect`, `ux`, `dev`, `qa`). | Generalize `RoleManifest` into LinkML/YAML packs covering all 20 roles (with `core_tools <= 5`, `cli_tools`, `negative_guardrails`, and `exit_gates`). |
| **Code Graph & Impact** | `src/pipeline/` SCIP extraction, `graph_blast_radius`, `SnapshotProvenanceManifest`. | Enable `dependencyCruiser` (`import` layer) and `src/*`/`services/*` rollup grouping so inter-file blast radius and cycle gates work on Placid itself. |
| **Work Execution & Ripple** | `src/server-bun/` SQLite (`WorkItem`), `atlas_get_frontier`, `atlas_claim_task`, `atlas_complete_task`, `fascia.ts` propagation. | Add formal `HandoffPacket` records, `MutationLease` path enforcement per `WorkerSession`, and `max_rework_hops` escalation triggers. |
| **Workflow Runtime** | `services/engine-py/workflow/factory_graph.py` (fixed sequence) + `action_types.py` + `sdd_ears.py`. | Replace fixed 8-step sequence with `OrchestrationPort` over durable SQLite checkpoints + Tier-0 GoRules JDM role-composition router. |
| **Agent Gateway & UI** | `placid-atlas` MCP (21 tools), SEP-1865 MCP App (`PlacidMcpApp.tsx`), `CatalogWorkspace` (`L0`–`L5`). | Add role-filtered `ContextPacket` builder endpoint (`/api/engine/context-packet/:workItemId/:roleId`) so any external agent (Claude, Gemini, Codex, local SLM) gets a ready-to-execute briefcase in one call. |

---

## 7. Summary: Why This Makes AI Comfortable

An AI agent performs reliably across a 20-role SDLC not because it memorizes 20 personas at once, but because **the workspace carries the memory, boundaries, tools, and gates**:
- **Inside a role:** Small context, `<= 5` primary tools, clear checklist, local deterministic checks, tight retry cap.
- **Between roles:** Typed `HandoffPacket`s, fresh context windows, deterministic airlock gates, bounded `ReworkContext`, and automatic staleness propagation.
- **Across the whole SDLC:** Dynamic role composition activates only the necessary roles, while `L0–L5` keeps business intent, architecture, code, security, and live operations anchored to one live graph.
