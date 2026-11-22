---
title: "Role Perspectives vs. What AI Tools Claim vs. Canonical Graph Reality"
status: "active"
created: 2026-11-20
updated: 2026-11-20
author: "Naveen"
scribe: "Antigravity"
tags: [architecture, role-perspectives, anti-slop, traceability]
---
# 02. Role Perspectives vs. What AI Tools Claim vs. Canonical Graph Reality

> **Core Thesis:** Every role in a software/operations team wants AI speed without losing control—yet existing AI point-tools merely accelerate **local text generation** while worsening **cross-role alignment and review fatigue**.

---

## Role-by-Role Reality Check (2025–2026)

### 1. Product Managers (PMs)
* **Popular AI Tools:** ChatPRD, Productboard AI, Notion AI.
* **What Tools Proclaim:** *"Turn a one-sentence idea into a complete PRD, roadmap, and user stories in 30 seconds."*
* **What Happens in Reality:**
  * Generates **"PRD Slop"**—voluminous, generic documents full of plausible boilerplate that ignore legacy database constraints, compliance edge cases, and team capacity.
  * Stakeholders and engineers stop reading 15-page AI PRDs, triggering **spec fatigue** and silent misalignment.
* **How Our Canonical Graph Solves It (`PMPerspective` — Layer 0):**
  * PMs do **not** generate bloated prose walls; they own structured Layer-0 nodes containing `goal`, measurable `kpis`, `budget_cap_usd`, and the `scope_approved` circuit-breaker gate.
  * Every downstream Tier-0/1/2/3 execution receipt links straight back to `layer0_node_id`, so PMs see live budget burn and exception rates instead of stale documents.

### 2. Business Analysts (BAs)
* **Popular AI Tools:** Atlassian Rovo, Pega GenAI Blueprint, general LLM chat assistants.
* **What Tools Proclaim:** *"Automatically extract requirements, edge cases, and process flows from interviews and legacy docs."*
* **What Happens in Reality:**
  * Prose requirements remain inherently ambiguous. When handed directly to coding agents or workflow bots, **the agent silently invents dangerous assumptions** for every unspecified edge case.
  * In enterprise settings (Pega Blueprint), generated models lock teams into proprietary runtime silos.
* **How Our Canonical Graph Solves It (`BAPerspective` — Layer 1):**
  * BAs work directly in **GoRules JSON Decision Models (`jdm_decision_model`)**—visual truth tables backed by compiled Rust (`zen-engine`)—alongside versioned `acceptance_criteria`.
  * When real-world edge cases trip Tier-3 HITL approvals repeatedly, the **Progressive Crystallization loop** proposes a concrete new JDM table row for BA review instead of burying rules in Markdown.

### 3. Software & Enterprise Architects
* **Popular AI Tools:** Spec-Driven Development IDEs (AWS Kiro, Tessl, GitHub Spec Kit), AI diagramming tools.
* **What Tools Proclaim:** *"Spec-as-source eliminates architectural drift and guarantees clean system boundaries."*
* **What Happens in Reality:**
  * **Specification Overhead:** Moving the bottleneck upstream requires humans to write hyper-explicit specs; if any invariant is left fuzzy, AI agents silently violate boundaries.
  * Traditional architecture diagrams drift out of sync the moment developers patch production code, and agents given broad database/repo context cause **context rot and security blast-radius leaks**.
* **How Our Canonical Graph Solves It (`ArchitectPerspective` — Zero-Trust Contract):**
  * Architectural boundaries are **executable runtime filters**, not passive diagrams.
  * Each node enforces `allowed_input_fields`, `allowed_tools`, and `output_fields`. In `services/engine-py/app.py`, unlisted keys (e.g., `secret_internal_margin`) are stripped deterministically before any SLM or LLM sees the payload.

### 4. Project Managers (ProjM / PMO)
* **Popular AI Tools:** Linear AI, Jira / Atlassian Rovo, Motion.
* **What Tools Proclaim:** *"Autonomous sprint grooming, dependency mapping, and predictive delivery timelines."*
* **What Happens in Reality:**
  * Ticket trackers remain **isolated databases** disconnected from actual runtime execution. Statuses go stale because developers and automated workflows do not update Jira/Linear reliably.
  * Human approvals (HITL) happen in Slack/email, creating invisible bottlenecks with no SLA tracking.
* **How Our Canonical Graph Solves It (`ProjMPerspective` — Control Plane):**
  * `owner_role`, `sla_ms`, `dependencies`, and `escalation_target` live on the exact same `CanonicalGraphNode` executed by LangGraph.
  * When LangGraph hits `interrupt()`, the escalation target (`Product Manager (HITL)`) and SLA state are native graph telemetry—not an external manual ticket.

### 5. Developers, QA & Compliance Auditors
* **Popular AI Tools:** Autonomous coding agents, LangSmith, Arize Phoenix, OpenLIT.
* **What Tools Proclaim:** *"10x engineering throughput with full LLM observability."*
* **What Happens in Reality:**
  * **Archaeological Code Reviews:** Reviewing huge multi-file AI PRs without direct spec-to-rule traceability exhausts senior engineers.
  * **Traceability Gap:** Standard LLM observability logs raw prompts, token counts, and spans—great for debugging API latency, but unable to answer an auditor's question: *"Which business requirement version and human sign-off authorized this specific model tier to make a \$48,000 decision?"*
* **How Our Canonical Graph Solves It (`QAAuditPerspective` & `RouterPolicyPerspective`):**
  * Every execution persists an immutable **`DecisionReceipt`** signed with a deterministic 64-bit FNV-1a digest (`fnv1a64:...`), tying `trace_id` $\rightarrow$ `layer0_node_id` $\rightarrow$ `executed_node_id` $\rightarrow$ `ba_rule_version` $\rightarrow$ `router_tier` $\rightarrow$ `rationale` $\rightarrow$ `human_approver`.

---

## Summary: Stopping Slop at the Boundary

| Failure Mode in Today's AI Point-Tools | Structural Fix in the Canonical Graph |
| :--- | :--- |
| 15-page AI PRDs nobody reads ("PRD Slop") | Structured Layer-0 KPIs, budget caps & scope gates (`PMPerspective`) |
| Ambiguous prose causing silent agent guesses | Executable GoRules JDM truth tables + Pydantic contracts (`BAPerspective` + `ArchitectPerspective`) |
| Stale Jira tickets & invisible approval delays | Shared runtime SLA & escalation graph (`ProjMPerspective` + LangGraph `interrupt()`) |
| Token-only logs with zero business lineage | FNV-1a signed `DecisionReceipt` linking runtime back to PM goal & BA rule version (`QAAuditPerspective`) |
