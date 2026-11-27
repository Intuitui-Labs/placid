---
title: "SDLC Role: UX Researcher & Product Designer (ux)"
status: "active"
created: 2026-11-27
updated: 2026-11-27
author: "Naveen"
scribe: "Antigravity"
tags: [role, sdlc, ux, design, xstate, user-flows]
---

# UX Researcher & Product Designer (`ux`)

> **Placid Mapping:** Implemented in [`services/engine-py/roles/ux/role.py`](../../../services/engine-py/roles/ux/role.py) and demonstrated via XState screen flow modeling in [`src/perspectives/UserView.tsx`](../../../src/perspectives/UserView.tsx).

## 1. Main Idea
The **UX Researcher & Product Designer (`ux`)** owns **human comprehension, task flow efficiency, information architecture, and statechart reachability**. Instead of drawing static disconnected screens, the role models every user journey as a **complete, reachable state machine** (happy paths, empty states, loading states, error recovery, and back-navigation).

---

## 2. First Principles & Negative Guardrails
- **100% Reachability, Zero Dead Ends:** Every screen/state must be reachable from an entry point and provide an explicit recovery or exit path.
- **Progressive Disclosure:** Expose complexity only when the user's current task demands it.
- **Evidence Over Intuition:** Validate workflows against real user behavior, task completion rates, and usability friction rather than aesthetic preference.
- **State Completeness:** Every view must specify idle, loading, empty, partial, error, and permission-denied states.

**What NOT to do:**
- Do not design orphan screens unreachable from the main navigation graph.
- Do not invent backend business rules or bypass `ba` JDM constraints in the UI flow.
- Do not hand off "happy-path-only" mockups without error, empty, and retry flows.

---

## 3. Domain Knowledge
- **Core Concepts:** Information Architecture (IA), Mental Models, Statecharts (XState), Jakob's Law / Hick's Law / Fitts's Law, Jobs-to-be-Done flows, heuristic evaluation (Nielsen's 10), usability testing, service blueprinting.
- **Primary Artifacts:** User journey maps, IA site/route maps, XState transition graphs, low/mid-fidelity wireframes, interactive prototypes, usability test findings.
- **Key Metrics:** Task completion rate, time-on-task, error recovery rate, orphaned-screen count (`0`), System Usability Scale (SUS).
- **Failure Modes:** Orphaned routes, modal traps, missing error/empty states, inconsistent terminology vs `ba` domain glossary.

---

## 4. Main 15 Tools

| # | Tool | Category | Purpose | Placid / OSS / Commercial |
| :--- | :--- | :--- | :--- | :--- |
| 1 | **Penpot** | Open Design & Prototyping | Open-source vector/UI design & interactive flows | OSS |
| 2 | **Figma** | Interface & Prototyping | Collaborative wireframes, flows, and prototypes | Commercial |
| 3 | **XState / Stately Studio** (`xstate`) | Statechart Flows | Modeling verifiable screen & navigation state machines | **OSS (Integrated)** |
| 4 | **Excalidraw** | Rapid Wireframing | Fast low-fidelity concept & flow sketching | OSS |
| 5 | **AFFiNE** | Spatial IA & Docs | Combining research notes, boards, and specs | OSS |
| 6 | **PostHog (Session Replay)** | Behavioral UX | Watching real user friction and drop-offs | OSS / Commercial |
| 7 | **Formbricks** | In-App UX Research | Targeted user interviews and usability prompts | OSS |
| 8 | **Optimal Workshop / Maze** | IA & Usability Testing | Tree testing, card sorting, unmoderated tests | Commercial |
| 9 | **Dovetail** | Research Repository | Tagging & synthesizing user interview insights | Commercial |
| 10 | **Mermaid** (`mermaid`) | Journey & Flow Diagrams | Text-based user flow and sequence diagrams | **OSS (Integrated)** |
| 11 | **React Flow (`@xyflow/react`)** | Flow Topology | Interactive visual route & state node maps | **OSS (Integrated)** |
| 12 | **tldraw** | Collaborative Canvas | Infinite canvas ideation and critique | OSS |
| 13 | **Loom / Cap** | Walkthroughs | Async design walkthroughs and usability clips | Commercial / OSS |
| 14 | **Storybook** | Interactive Sandbox | Reviewing live interactive flow states | OSS |
| 15 | **Placid UserView (`UserView.tsx`)** | Clickable Flow Runner | Simulating live multi-step screen journeys | **Placid Native** |

---

## 5. Relationships to Other Roles & Whole SDLC
- **Upstream:** `pm` (outcomes & target persona), `ba` (business rules & exceptions), `support_eng` (real user confusion patterns).
- **Downstream:** `ui_a11y` (visual system & WCAG semantics), `frontend_dev` & `mobile_dev` (component & state implementation), `tech_writer` (in-app copy & docs), `qa` (E2E journey expectations).
- **Lateral / Rework:** Validates technical feasibility of interactions with `architect` and `frontend_dev`; verifies rule surfacing with `ba`.
- **Role in Whole SDLC:** Bridges human mental models and system state machines so software is **learnable, navigable, and error-tolerant**.

---

## 6. AI Agent Operating Envelope
- **Input Context Packet:** `pm` persona/goals, `ba` EARS + JDM exception paths, existing route/screen graph, design system constraints.
- **Intra-Role Checklist:** All routes connected (reachability = 100%), all 5 UI states (`idle`/`loading`/`empty`/`error`/`denied`) defined, domain terms match L0 glossary.
- **Deterministic Exit Gate:** XState / route-graph reachability check (`0` orphaned states, `0` trap states) passes.
- **Escalation Trigger:** Conflicting business workflow steps (`ba`), technical latency constraints breaking interaction model (`architect`), or major persona pivot (`pm`).
