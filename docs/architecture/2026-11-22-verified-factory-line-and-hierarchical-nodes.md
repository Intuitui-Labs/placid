---
title: "Verified Factory Line Architecture, Hierarchical Node/Role Order & Tool Integration"
status: "active"
created: 2026-11-22
updated: 2026-11-22
author: "Naveen"
scribe: "Antigravity"
tags: [architecture, factory-line, hierarchy, poka-yoke, roles, cli, workflow, qa-spine]
---

# Verified Factory Line Architecture, Hierarchical Node/Role Order & Tool Integration

Consolidates the complete operational model for `E:\Unified-Agentic-Graph`: a **Deterministic Assembly Line with Per-Station QA Gates**, strict **Hierarchical Ordering of Both Nodes and Roles**, and clean integration of the **OSS tools, CLIs, and external adapters** documented across this repository.

---

## 1. The Verified Factory Line ("Jidoka / Poka-Yoke" Conveyor Belt)

Rather than an unbounded "AI magic box" that generates sprawling unverified output, a requirement moves like **one physical part** (`CanonicalGraphNode` in SQLite) through sequential stations. **No station can advance until its local deterministic QA gate passes:**

```text
[Raw Requirement]
       │
       ▼
┌───────────────────────────────────────────────────────────────────────────┐
│ STATION 1: PM STATION (`pm` facet — Layer 0 Outcome)                      │
│ • Machinery: Goal, measurable KPIs, `budget_cap_usd`, `scope_approved`    │
│ • External Signal: `PostHog` (`@posthog/cli`) / `Formbricks` metrics      │
│ • Local QA Gate: Valid KPI? Budget > 0? `scope_approved == true`?         │
└────────────────────────────────────┬──────────────────────────────────────┘
                                     │ PASS -> Stamp `pm` ETag & advance
                                     ▼
┌───────────────────────────────────────────────────────────────────────────┐
│ STATION 2: BA & PROJM STATION (`ba` & `projm` facets — Layer 0 -> 1)      │
│ • Machinery: `acceptance_criteria`, GoRules `.jdm.json` rules, SLA, deps  │
│ • Local QA Gate: `zen_engine.validate()`, `verifyJdmFallbackOrdering()`,  │
│                  `POST /api/nodes/{id}/detect-gaps`, cycle check on edges │
└────────────────────────────────────┬──────────────────────────────────────┘
                                     │ PASS -> Stamp `ba`/`projm` ETags & advance
                                     ▼
┌───────────────────────────────────────────────────────────────────────────┐
│ STATION 3: ARCHITECT STATION (`architect` facet — Layer 1 Boundary)       │
│ • Machinery: Zero-trust `allowed_input_fields`, `allowed_tools`, C4 model │
│ • Adapter CLIs: `likec4` (C4 + MCP), `spectral` (OpenAPI), `cedar` (ABAC) │
│ • Local QA Gate: `tsc --noEmit` (TS 7.1), Pydantic/Zod contract check     │
└────────────────────────────────────┬──────────────────────────────────────┘
                                     │ PASS -> Stamp `architect` ETag & advance
                                     ▼
┌───────────────────────────────────────────────────────────────────────────┐
│ STATION 4: UX / UI / ACCESSIBILITY STATION (Layer 1 Glass)                │
│ • Machinery: Role-filtered Perspective Lenses, `@xyflow/react`, JDM UI    │
│ • Adapter CLIs: `Penpot` tokens, `Storybook`, `@axe-core/cli` / `pa11y`   │
│ • Local QA Gate: a11y contrast/keyboard/ARIA audit + UI projection test   │
└────────────────────────────────────┬──────────────────────────────────────┘
                                     │ PASS -> Advance
                                     ▼
┌───────────────────────────────────────────────────────────────────────────┐
│ STATION 5: RUNTIME & E2E VERIFICATION (`services/engine-py` + `core-rust`)│
│ • Machinery: LangGraph subgraphs + `interrupt()` HITL + Rust `zen-engine` │
│ • Adapter Hooks: `Dittofeed`/`Novu` (user journeys), `Langfuse`/`OpenLIT` │
│ • Final QA Gate: `pytest`, `schemathesis` API fuzzing, `cargo check`,     │
│                  FNV-1a signed `DecisionReceipt` persisted to SQLite      │
└────────────────────────────────────┬──────────────────────────────────────┘
                                     │ Post-Run Analytics (Zero-Copy)
                                     ▼
┌───────────────────────────────────────────────────────────────────────────┐
│ STATION 6: KAIZEN / CRYSTALLIZATION LOOP (`DuckDB 2.0.1 sqlite_scanner`)  │
│ • Machinery: Scans `decision_receipts` (`READ_ONLY`), clusters repeated   │
│   Tier-3 HITL approvals, feeds 1-line JDM rule diffs back to Station 2    │
└───────────────────────────────────────────────────────────────────────────┘
```

### What We Want vs. What We Do NOT Want

| We **WANT** | We **DO NOT WANT** |
| :--- | :--- |
| Conveyor belt with per-station deterministic gates (`Poka-Yoke`). | "One-shot AI magic" dumping 30 unreviewed files at the end. |
| LLMs acting only as small scoped power-tools *inside* a station (e.g., drafting a 1-line JDM row). | Autonomous peer-to-peer agent group chats burning tokens without deterministic bounds. |
| One canonical part (`CanonicalGraphNode`) mutated via facet-locked ETags. | Six disconnected SaaS databases (Notion, Excel, Jira, Miro, Postman, Datadog). |
| Pause/resume Human-in-the-Loop (`interrupt()`) when confidence or blast radius trips. | Agents silently guessing past ambiguities or self-grading their own compliance. |

---

## 2. Hierarchical Order of Nodes AND Roles (Remembering the Full Spine)

Both **the graph data** and **the role authority** are strictly hierarchical—never flat:

### A. Hierarchical Order of Nodes (Multi-Altitude Semantic Zoom)
1. **Layer 0 — Macro Outcome Node (`layer_depth = 0`, `parent_node_id = None`):**
   * Owns business intent, KPIs, budget cap, and the top-level `scope_approved` kill-switch.
2. **Layer 1 — Meso Policy & Contract Subgraph (`layer_depth = 1`, `parent_node_id -> Layer 0`):**
   * Owns GoRules JDM decision tables, SLAs, dependency edges (`PARENT_OF`, `DEPENDS_ON`, `ESCALATES_TO`), zero-trust `allowed_input_fields`, and `@xyflow/react` compound grouping.
3. **Layer 2 — Micro Execution & Adapter Leaf (`layer_depth = 2`, `parent_node_id -> Layer 1`):**
   * Executes the **4-Tier Hybrid Router** (`Tier 0: zen-engine Rust JDM` $\rightarrow$ `Tier 1: Tabular Risk ML` $\rightarrow$ `Tier 2: Scoped SLM + Pydantic` $\rightarrow$ `Tier 3: Frontier LLM + LangGraph interrupt() HITL`) or dispatches to external adapters (`Dittofeed`, `PostHog`, `LikeC4`).

**Two-Way Hierarchical Flow:**
* **Top-Down Decomposition:** L0 intent constrains L1 rules/contracts, which constrain L2 execution.
* **Bottom-Up Escalation:** L2 low-confidence or high-blast-radius anomalies pause and escalate up to L1 (BA/ProjM) or L0 (PM HITL).
* **Self-Hardening Feedback:** L2 receipts cluster via DuckDB and graduate upward into L1 Tier-0 JDM rules.

### B. Hierarchical Order of Roles (Authority & Precedence)
1. **Tier 1 Authority — Outcome & Governance (L0):** **Product Manager** (Goal/Budget/Scope) & **Project Manager** (SLA/Dependencies/Escalation).
2. **Tier 2 Authority — Policy, Boundary & Experience (L1):** **Business Analyst** (JDM rules/Acceptance) & **Software Architect** (Zero-trust field scope, C4, API schemas) + **UX / UI / Accessibility** (Role lenses, `@xyflow/react`, WCAG/APCA).
3. **Tier 3 Authority — Execution Substrate (L2):** **Backend / Runtime Devs** (LangGraph, Rust `core-rust` & `zen-engine`, SQLite + DuckDB `sqlite_scanner`, `pnpm 12.21`).
4. **Cross-Cutting Spine (L0–L2):** **QA & Compliance Auditor** (`qa_audit` + station gates) — enforces facet RBAC (`403`), optimistic ETags (`409`), bi-temporal `node_versions`, and FNV-1a `DecisionReceipt` lineage across all three tiers.

---

## 3. How All Documented Tools & Workflows Plug In

* **Core Polyglot Spine (Active in `E:\Unified-Agentic-Graph`):** `pnpm 12.21.0` (`python.enabled`, `cargo.enabled`, `E:\.pnpm-store\v11`), TypeScript `7.1.0-beta`, Rust `crates/core-rust`, Python `services/engine-py` (FastAPI + LangGraph + GoRules `zen-engine` + SQLite WAL + DuckDB `2.0.1`).
* **Station Verification CLIs:** `zen_engine.validate()`, `detect-gaps`, `tsc --noEmit`, `cargo check --tests`, `pytest`, `schemathesis`, `LikeC4` (`likec4` + MCP), `Spectral`, `Cedar`, `@axe-core/cli` / `Pa11y`, `Promptfoo`, `Hurl`.
* **External Specialized Adapters (Never Rebuilt Inside the Monolith):** **Dittofeed / Laudspeaker / Novu** (Braze-style multi-channel user journeys), **PostHog** (clickstream & feature flags), **Penpot** (design tokens & vectors), **Langfuse / OpenLIT** (OTel spans).

See [docs/INDEX.md](../INDEX.md) for every detailed reference document behind each station.

---

## 4. User Journeys, Screen Transitions & Navigation State Machines

When you ask *"user goes to Screen A $\rightarrow$ Screen B $\rightarrow$ Screen C, and pressing Back from C must go to A—who does that and who verifies it?"*, you are talking about **Navigation State Machines**, which sit right at the seam between **Business Policy (Station 2)** and **UX/UI (Station 4)**.

### A. Two Very Different Things Called "User Journey"
1. **In-App Screen & Navigation Flow (`Screen A -> B -> C -> Back -> A`):** Owned by **UX + Frontend/UI + QA** using typed routers and statecharts (`XState`, `TanStack Router` / `Next.js` / `Expo Router`).
2. **Cross-Channel Lifecycle Journey (`Signup -> Day 2 Email -> Day 7 Push`):** Owned by **PM + Growth** using external messaging adapters (`Dittofeed`, `Laudspeaker`, `Novu`, `PostHog`).

### B. Who Does What & Who Verifies In-App Screen Transitions

| Step in Factory Line | Role | What They Own for Screen Transitions | How It Is Verified (QA Gate) |
| :--- | :--- | :--- | :--- |
| **1. Transition Rules (Station 2)** | **BA + PM** | Conditional branching rules (e.g., *"If `vendor_verified == false`, route to Tax Upload screen before Payout"*). | `zen_engine.validate()` + `detect-gaps` confirms no unhandled branch leaves a dead end. |
| **2. Screen Flow & Back-Stack Map (Station 4A)** | **UX Designer** | Screen nodes, entry points, **explicit Back targets** (`back_target(C) = A`), modal vs. push rules, loading/empty/error states. | Static graph check: zero orphan screens, zero broken back-stack targets, every error state has a recovery edge. |
| **3. Typed Router / Statechart (Station 4B)** | **UI / Frontend Dev** | Implements the exact flow in **`XState`** (statechart) + typed route params (`Next.js` / `TanStack Router` / `Expo Router`). | `tsc --noEmit` (TypeScript 7.1) verifies route params & transition event types statically. |
| **4. E2E Traversal (Spine)** | **QA Engineer** | Automated path assertions (`Playwright` / `Maestro`): actually clicks `A -> B -> C -> Back` and asserts URL/screen == `A` + `@axe-core/cli` a11y pass on every screen state. | CI blocks merge if any transition or back-button path deviates from the canonical statechart. |

