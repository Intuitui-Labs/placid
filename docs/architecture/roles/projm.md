---
title: "SDLC Role: Project & Delivery Manager (projm)"
status: "active"
created: 2026-11-27
updated: 2026-11-27
author: "Naveen"
scribe: "Antigravity"
tags: [role, sdlc, projm, wbs, cpm, delivery]
---

# Project & Delivery Manager (`projm`)

> **Placid Mapping:** Modeled in Placid L2 WBS/CPM execution (`WorkItem`, `DEPENDS_ON`, `atlas_get_frontier`) and the `projm` facet in architecture docs.

## 1. Main Idea
The **Project & Delivery Manager (`projm`)** owns **execution topology, dependency sequencing, critical path, capacity, and SLA governance**. Rather than pushing status-meeting theater, this role maintains an accurate Work Breakdown Structure (WBS) DAG so humans and agents always know what is ready, blocked, stale, or on the critical path.

---

## 2. First Principles & Negative Guardrails
- **Critical Path Clarity:** Optimize end-to-end throughput along the longest dependent chain (CPM), not local busyness.
- **Explicit Dependencies:** Every cross-team or cross-role handoff must be a typed graph edge (`DEPENDS_ON`, `CONSTRAINS`), never tribal memory.
- **WIP Limits & Lease Safety:** Limit concurrent mutations on overlapping modules to prevent merge thrash and rework waste.
- **Truthful Status Over Optimism:** Progress is measured by verified gate completions, not "percent feeling done."

**What NOT to do:**
- Do not override `qa`, `sec_eng`, or `grc` verification gates to hit an arbitrary calendar date.
- Do not invent technical estimates or rewrite architecture (`architect` / `dev` domain).
- Do not allow circular `DEPENDS_ON` edges in the WBS graph.

---

## 3. Domain Knowledge
- **Core Concepts:** Work Breakdown Structure (WBS), Critical Path Method (CPM), DAG scheduling, Theory of Constraints, Little's Law (WIP vs cycle time), RAID logs (Risks, Assumptions, Issues, Dependencies), Earned Value / burn-down.
- **Primary Artifacts:** WBS task graph, critical-path schedule, dependency & blocker matrix, SLA/escalation policy, milestone readiness report.
- **Key Metrics:** Lead time, cycle time, flow efficiency, WIP count, blocked/stale item aging, SLA breach rate.
- **Failure Modes:** Phantom progress (unverified tasks marked done), hidden dependency chains, parallel agent collisions on shared files, unmonitored HITL approval bottlenecks.

---

## 4. Main 15 Tools

| # | Tool | Category | Purpose | Placid / OSS / Commercial |
| :--- | :--- | :--- | :--- | :--- |
| 1 | **OpenProject** | Enterprise PM & Gantt | WBS, Gantt timelines, budgets, and dependencies | OSS |
| 2 | **Plane** | Agile Delivery | Sprint cycles, modules, and issue workflows | OSS |
| 3 | **Huly** | Unified Project Ops | Cross-linked tasks, docs, and team timelines | OSS |
| 4 | **Jira + Advanced Roadmaps** | Enterprise Tracking | Dependency tracking and release governance | Commercial |
| 5 | **Linear** | Engineering Velocity | Triage, cycles, and automated workflow states | Commercial |
| 6 | **Taskwarrior** (`task` CLI) | CLI Task Graph | Scriptable local task dependencies and urgency scoring | OSS |
| 7 | **GitHub Projects / `gh` CLI** | Repo-Native Tracking | PR-linked boards, milestones, and status automation | Commercial / CLI |
| 8 | **Shortcut / Asana** | Cross-Functional Plans | Milestone coordination across product & ops | Commercial |
| 9 | **Temporal Web UI** | Durable Workflow Ops | Tracking long-running execution SLAs and HITL waits | OSS |
| 10 | **Focalboard / Vikunja** | Kanban / Table Views | Multi-view task boards over structured records | OSS |
| 11 | **Graphviz / Mermaid** | Dependency Graphs | Rendering WBS DAGs and critical-path charts | OSS |
| 12 | **DuckDB** | Delivery Analytics | SQL analytics on cycle time, rework loops, and SLA trends | OSS |
| 13 | **Placid CPM Co-Execution (`atlas_get_frontier`)** | Frontier Dispatch | Computes unblocked ready tasks & critical path in L2 | **Placid Native** |
| 14 | **Placid Fascia Impact (`atlas_explore_fascia_impact`)** | Ripple Risk | Identifies downstream WBS items invalidated by upstream edits | **Placid Native** |
| 15 | **Placid Live Pulse (`atlas_catalog`)** | Execution Telemetry | Real-time ready, running, waiting-HITL, and stale counts | **Placid Native** |

---

## 5. Relationships to Other Roles & Whole SDLC
- **Upstream:** `pm` (approved scope & deadlines), `architect` (technical decomposition & component boundaries).
- **Downstream:** All execution roles (`ux`, `backend_dev`, `frontend_dev`, `qa`, `devops`) via `Assignment` dispatch.
- **Lateral / Rework:** Coordinates `MutationLease` / worktree contention across parallel devs; escalates HITL approval delays to `pm`/`grc`/`sec_eng`.
- **Role in Whole SDLC:** Acts as the **L2 scheduler & flow governor**, converting static specs into an acyclic, non-colliding execution plan.

---

## 6. AI Agent Operating Envelope
- **Input Context Packet:** Approved `pm` scope, `architect` component/dependency map, active `WorkItem` frontier, current `MutationLease` locks, SLA thresholds.
- **Intra-Role Checklist:** Acyclic `DEPENDS_ON` graph, every task has an owner role + acceptance gate, critical path calculated, overlapping workspace paths serialized.
- **Deterministic Exit Gate:** DAG cycle check passes (`0` cycles), every `WorkItem` maps to valid `Role` and `Evidence` contract.
- **Escalation Trigger:** Critical-path SLA breach, unresolvable circular dependency, or prolonged human gate block (`awaitingHumanCount`).
