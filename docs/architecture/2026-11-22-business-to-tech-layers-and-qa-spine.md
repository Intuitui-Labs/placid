---
title: "Business-to-Tech 3-Layer Mental Model, Role Mapping & QA Connecting Spine"
status: "active"
created: 2026-11-22
updated: 2026-11-22
author: "Naveen"
scribe: "Antigravity"
tags: [architecture, mental-model, roles, qa, ux, ui, a11y, typescript-7-1]
---

# Business-to-Tech 3-Layer Mental Model, Role Mapping & QA Connecting Spine

Captures the exact mental model unifying business roles (PM, BA, ProjM), design/experience/boundary roles (UX, UI, Accessibility, Architect), engineering/runtime roles (Frontend/Backend Dev), and **QA as the vertical connecting spine**, plus when TypeScript `7.1.0-beta` is used.

---

## 1. The Real Mental Model: 3 Horizontal Layers + 1 Vertical Connecting Spine

Your intuition is exact: software delivery is **3 horizontal layers** stacked from intent to execution, held together by **QA/Audit as the vertical connecting tissue** (not an afterthought at the end of a waterfall):

```text
================================================================================
  LAYER 0: BUSINESS & POLICY LAYER ("WHY & WHAT")
  • Roles: Product Manager (PM), Project Manager (ProjM), Business Analyst (BA)
  • Canonical Facets: `pm` (goals, KPIs, budget caps), `projm` (SLAs, deps),
                      `ba` (acceptance criteria, GoRules JDM truth tables)
================================================================================
         ▲  Translated into Contracts & Experience  ▼
================================================================================
  LAYER 1: EXPERIENCE, INTERFACE & BOUNDARY LAYER ("WHO SEES WHAT & CONTRACT")
  • Roles: UX Designer, UI Engineer, Accessibility (a11y), Software Architect
  • Canonical Facets & Surfaces:
    - Architect: `architect` (zero-trust `allowed_input_fields`, `LikeC4`, schemas)
    - UX:        Role-filtered Perspective Lenses, Semantic Zoom, HITL flows
    - UI:        `@xyflow/react` compound canvas, `@gorules/jdm-editor`, tokens
    - a11y:      Keyboard nav, focus order, APCA/WCAG contrast, ARIA semantics
================================================================================
         ▲  Compiled & Executed Against  ▼
================================================================================
  LAYER 2: EXECUTION & DURABLE SUBSTRATE LAYER ("HOW IT RUNS")
  • Roles: Backend / Runtime / Data Engineers (Python, Rust, SQLite/DuckDB/PG)
  • Canonical Facets: `router` (4-Tier Hybrid Router), `zen-engine` (Rust JDM),
                      LangGraph cyclic subgraphs + `interrupt()`, DuckDB OLAP
================================================================================

  VERTICAL CONNECTING SPINE (CROSS-CUTTING ACROSS ALL 3 LAYERS):
  ┌──────────────────────────────────────────────────────────────────────────┐
  │  QA, VERIFICATION & AUDIT (`qa_audit` + CI/Contract Gates)               │
  │  • Connects L0 <-> L1: Do UI/UX/a11y flows & APIs enforce BA/PM rules?   │
  │  • Connects L1 <-> L2: `tsc`, `schemathesis`, `pytest`, `promptfoo`,     │
  │                        a11y checks (`axe`), Rust `cargo check --tests`.  │
  │  • Connects L2 -> L0:  FNV-1a `DecisionReceipt` lineage & DuckDB drift.  │
  └──────────────────────────────────────────────────────────────────────────┘
```

---

## 2. Complete Role-by-Role Mapping (Business $\rightarrow$ Tech $\rightarrow$ Canonical Node)

| Role | Layer | Primary Concern | Concrete Artifact / Tool in This Stack | Verification / Connecting Gate |
| :--- | :--- | :--- | :--- | :--- |
| **Product Manager (PM)** | **L0** | Why build it, ROI, budget cap, scope gate | `PMPerspective` (`goal`, `kpis`, `budget_cap_usd`, `scope_approved`) | Live DuckDB cost-per-tier rollup vs. `budget_cap_usd` |
| **Project Manager (ProjM)** | **L0** | Dependencies, SLAs, owners, HITL bottlenecks | `ProjMPerspective` (`owner_role`, `sla_ms`, `dependencies`, `escalation_target`) | `canonical_edges` cycle checks & LangGraph HITL queue latency |
| **Business Analyst (BA)** | **L0 $\rightarrow$ L1** | Edge cases, business rules, compliance logic | `BAPerspective` (`acceptance_criteria`, GoRules `.jdm.json` truth table) | `zen_decision.validate()` + `detect-gaps` 1-line rule diffs |
| **Software Architect** | **L1** | System boundaries, zero-trust data scope, APIs | `ArchitectPerspective` (`allowed_input_fields`, `allowed_tools`), `LikeC4` | Scope-stripping unit tests + `Spectral` OpenAPI lint |
| **UX Designer** | **L1** | Cognitive load, role lens filtering, HITL clarity | Role Lens projections (`PM/BA/ProjM/Arch`), Semantic Zoom hierarchy | Task-completion & review-fatigue audits (diff-first cards vs. prose) |
| **UI Engineer** | **L1** | Interactive canvas, forms, state sync, TypeScript | `packages/ui-perspectives`, `@xyflow/react`, `@gorules/jdm-editor` | `tsc --noEmit` (TS 7), Vitest component/contract tests |
| **Accessibility (a11y)** | **L1** | Inclusive operability for all users & assistive tech | Keyboard-navigable canvas/tables, focus traps in HITL modals, APCA contrast | Automated `axe` / Playwright a11y gates + keyboard-only smoke tests |
| **Backend / Runtime Dev** | **L2** | Durable execution, hybrid routing, DB, FFI | `services/engine-py` (LangGraph + FastAPI + SQLite/DuckDB), `crates/core-rust` | `pytest`, `cargo check --tests`, `schemathesis` API fuzzing |
| **QA / Auditor** | **Spine (L0–L2)** | **Connecting all layers** so intent never drifts from runtime | `QAAuditPerspective` (`test_assertions`, FNV-1a `DecisionReceipt`s) | End-to-end invariant matrix linking `trace_id` $\rightarrow$ `ba_rule_version` $\rightarrow$ `layer0_node_id` |

---

## 3. Why QA Is the "Connecting Work" (And Why Dev Splits Across L1 & L2)

1. **Why Dev appears in 2 layers:**
   * **Frontend / UI Dev** sits in **Layer 1** alongside UX and Accessibility—turning role lenses, JDM tables, and a11y semantics into typed React/TypeScript components.
   * **Backend / Runtime Dev** sits in **Layer 2**—turning Architect contracts and BA JDM tables into deterministic Rust/Python execution, durable checkpoints, and DuckDB analytics.
2. **Why QA is the connecting spine:**
   * Without QA connecting the layers, **L0 (PM/BA) becomes wishful thinking**, **L1 (UX/UI/a11y/Architect) becomes pretty mockups**, and **L2 (Backend/Agents) drifts silently**.
   * QA writes and runs the cross-layer invariants: verifying that an accessible UI form in L1 sends a schema-valid payload to L2, triggers the exact BA JDM rule from L0, and emits a tamper-evident `DecisionReceipt` back up to L0.

---

## 4. When to Use TypeScript `7.1.0-beta` vs. `7.0.2`

In `E:\Unified-Agentic-Graph\pnpm-workspace.yaml`, `typescript: "^7.0.2"` is ideal for pure type-checking (`tsc --noEmit`). Use **`7.1.0-beta`** specifically for the **few cases** that need:
1. **Programmatic Compiler / AST APIs (`typescript/sync`, `typescript/async`, `typescript/fs`, `typescript/ast`):** TypeScript 7.0 removed the JS compiler API; `7.1.0-beta` restores it so custom codegen, schema-to-TypeScript extractors, or linters can run natively on TS 7.
2. **Framework Content Mappers:** Virtual file mapping for `.vue`, `.svelte`, or custom DSLs mapping diagnostics back to original lines.
3. **ES2026 / Wasm Features:** `--target es2026` (`Math.sumPrecise`, `Promise.allKeyed`, `Iterator.zip`) or TC39 `import source` for WebAssembly modules.

*(Note from `C:\x\pnpm-workspace.yaml`: If you upgrade `typescript` to `7.1.0-beta` while using legacy AST tools like `eslint`, `typescript-eslint`, or `dependency-cruiser` that still expect the TS 6 internal API, override their nested `typescript` dependency to `"npm:@typescript/typescript6@^6.0.2"`.)*
