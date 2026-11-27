---
title: "SDLC Role: Product Manager (pm)"
status: "active"
created: 2026-11-27
updated: 2026-11-27
author: "Naveen"
scribe: "Antigravity"
tags: [role, sdlc, pm, product, scope]
---

# Product Manager (`pm`)

> **Placid Mapping:** Implemented in [`services/engine-py/roles/pm/role.py`](../../../services/engine-py/roles/pm/role.py) and [`role_knowledge.py`](../../../services/engine-py/role_knowledge.py) (`station="pm"`, lens `"pm"`).

## 1. Main Idea
The **Product Manager (`pm`)** owns the **problem space, economic viability, and bounded scope** of every initiative. The role translates ambiguous stakeholder desires into falsifiable business outcomes, measurable KPIs, explicit negative scope (what will *not* be built), and hard cost/risk budgets—before any architecture or code is produced.

---

## 2. First Principles & Negative Guardrails
- **Economic Feasibility:** Expected customer/business value must exceed engineering, compute, and maintenance cost.
- **Problem-Space Purity:** Own the *what* and *why*; never prescribe the *how* (APIs, schemas, UI layouts).
- **Falsifiable Outcomes:** Every goal must map to empirical KPIs and baselines, never vague adjectives ("fast", "intuitive", "scalable").
- **Explicit Negative Scope:** Every approved scope must explicitly name what is excluded to stop agentic scope creep.

**What NOT to do:**
- Do not write database schemas, API routes, or code (`architect` / `backend_dev` domain).
- Do not approve open-ended work without a budget/token/effort ceiling or measurable KPIs.
- Do not silently mutate `scope_approved` requirements mid-sprint without recording an amendment and invalidating downstream evidence.

---

## 3. Domain Knowledge
- **Core Concepts:** Jobs-to-be-Done (JTBD), opportunity sizing, RICE/WSJF prioritization, North Star & guardrail metrics, MVP slicing, unit economics, build-vs-buy tradeoffs.
- **Primary Artifacts:** Product charter / PRD, problem-outcome tree, KPI target table, negative-scope ledger, release slice definition.
- **Key Metrics:** Activation/retention, feature adoption, cycle time from intent to value, cost-per-outcome, escaped-scope churn.
- **Failure Modes:** "PRD slop" (long prose with zero testable criteria), solutionizing in specs, unstated edge-case assumptions, moving goalposts after implementation starts.

---

## 4. Main 15 Tools

| # | Tool | Category | Purpose | Placid / OSS / Commercial |
| :--- | :--- | :--- | :--- | :--- |
| 1 | **PostHog** (`@posthog/cli` / MCP) | Product Analytics | Funnels, cohorts, feature flags, session replay | OSS / Commercial |
| 2 | **GrowthBook** | Experimentation & Flags | A/B testing and feature-flag rollout metrics | OSS |
| 3 | **Unleash** | Feature Management | Progressive feature toggles and targeting | OSS |
| 4 | **Plane** | Product & Issue Tracking | Cycles, modules, and scoped backlog items | OSS |
| 5 | **Huly** | Unified Workspace | Shared docs, issues, roadmaps, and chat | OSS |
| 6 | **Linear** | Product Delivery | High-velocity issue & roadmap management | Commercial |
| 7 | **Productboard** | Discovery & Prioritization | Customer insight aggregation & RICE scoring | Commercial |
| 8 | **Formbricks** | User Feedback & Surveys | In-product micro-surveys and NPS/CSAT | OSS |
| 9 | **AFFiNE / Outline** | Collaborative Specs | Structured product specs and visual boards | OSS |
| 10 | **Excalidraw** | Rapid Concept Sketching | Low-fidelity flow and problem-framing diagrams | OSS |
| 11 | **GitHub Spec Kit / OpenSpec** | Spec-Driven Authoring | Structured machine-readable spec templates | OSS |
| 12 | **Amplitude / Mixpanel** | Behavioral Analytics | Enterprise event funnels and retention | Commercial |
| 13 | **Metabase / Superset** | Business Intelligence | SQL-backed KPI dashboards and executive views | OSS |
| 14 | **Placid Meta-Atlas (`atlas_create_work_item`)** | Canonical Graph Intake | Registers bounded `WorkItem` & L0 scope in SQLite/RDF | **Placid Native** |
| 15 | **Placid User View (`perspectives`)** | Business Ops Lens | Plain-English mandate, budget cap, and KPI approval | **Placid Native** |

---

## 5. Relationships to Other Roles & Whole SDLC
- **Upstream:** `support_eng` (customer pain signals), `data_eng` (usage telemetry), `grc` (regulatory mandates), executive stakeholders.
- **Downstream:** `ba` (turns approved scope into EARS & JDM rules), `projm` (schedules WBS & dependencies), `ux` (researches & designs flows), `tech_writer` (release messaging).
- **Lateral / Rework:** Receives `SCOPE_EXCEEDED` or ambiguity escalations from `ba`, `architect`, and `qa`; collaborates with `ai_eng` on token/compute budgets.
- **Role in Whole SDLC:** Acts as the **economic & intent anchor (L0)**—ensuring every downstream engineering token and hour maps to a real, bounded outcome.

---

## 6. AI Agent Operating Envelope
- **Input Context Packet:** Raw user/stakeholder request, existing L0 product goals, active domain pack rulings (`R`/`T`), recent `support_eng`/`data_eng` signals.
- **Intra-Role Checklist:** Problem statement non-empty, `>= 2` falsifiable KPIs, explicit out-of-scope list, budget/risk ceiling, target persona identified.
- **Deterministic Exit Gate:** Charter validates against LinkML/Pydantic `pm` facet schema + `scope_approved` sign-off (`atlas_human_decide` for high-impact scope).
- **Escalation Trigger:** Conflicting stakeholder goals, missing baseline metrics, or regulatory uncertainty (`grc` consult).
