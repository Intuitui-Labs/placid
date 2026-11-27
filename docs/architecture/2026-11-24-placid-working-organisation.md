---
title: "Placid as an executable working organisation"
status: "active"
created: 2026-11-24
updated: 2026-11-24
author: "Naveen"
scribe: "Codex"
tags: [architecture, agent-work, research]
---

# Placid as an executable working organisation

Placid should organise work before an agent starts reasoning. A worker enters an existing institution: it can discover its assignment, responsibility, relevant knowledge, procedures, permitted operations, dependencies, outstanding questions, evidence requirements and next destination. Its reasoning contributes to this organisation; the organisation must survive replacement of the worker, loss of its conversation and changes of model or tool.

This records the user's clarified intent. It is a target architecture, **not a claim that the current implementation already delivers every layer**. External findings are kept in the [separate comparison](2026-11-24-agent-workflow-platform-comparison.md).

## The problem being addressed

An LLM invocation begins with model behaviour plus whatever instructions, history and tools its runtime supplies. If responsibilities and procedures exist only in that context, people repeatedly restate them. Longer conversations accumulate unrelated facts, stale assumptions and partial decisions. Remembering a sentence is different from maintaining an outstanding obligation. A model may comply in one run and omit the same step in another.

Larger software projects magnify this problem: a new application soon has existing contracts, dependencies, shared foundations and historical decisions. A vertical feature cannot safely be treated as a fresh isolated prompt. Development also sits inside needs analysis, product decisions, architecture, design, verification, release and operation. Those responsibilities must exist even when one person or agent performs several of them.

Human organisations offer useful mechanisms—roles, professional knowledge, operating procedures, records and escalation—but humans are not deterministic either. Placid should implement explicit mechanisms rather than reproduce organisational theatre or assume that naming an agent “architect” provides architectural competence.

## Distinct layers of the working environment

| Layer | What persists | What it does for a worker |
|---|---|---|
| Purpose and responsibility | Outcomes, scope, accountable owner, role boundaries, escalation authority | Establishes what the assignment is for and where authority ends |
| Professional knowledge | Principles, rationale, patterns, anti-patterns, applicability and exceptions | Supports judgment; distinguishes mandatory rules from advice |
| Domain and project model | Entities, relationships, contracts, invariants, shared components, dependencies and decisions | Identifies what a change touches and what it must preserve |
| Procedures and rules | SOPs, ordered/parallel steps, preconditions, decision rules, checklists, exception routes | Produces obligations before dispatch and determines legal transitions |
| Assignment and context | Work item, current state, unresolved questions, bounded relevant records with provenance | Gives the next worker a usable starting point without replaying all chat |
| Execution and integration | Tool contracts, permissions, adapters, credentials boundary, effect receipts | Enables concrete work through governed operations |
| Evidence and acceptance | Executed checks, artifact versions, review basis, rejection reasons, invalidation links | Determines what is accepted, by whom, and under which limits |

These are interacting layers, not seven mandatory serial departments. A role is a responsibility/view over them, not necessarily a separate model invocation. A professional principle may guide reasoning; a machine-checkable invariant may block execution. A retrieved document is knowledge input, not an executable procedure merely because it is available to a model.

## How work should flow

```mermaid
flowchart TD
  A["Request and existing project state"] --> B["Resolve responsibilities and applicable obligations"]
  K["Knowledge, rules and dependency model"] --> B
  B --> C["Ready assignment and bounded context"]
  C --> D["Human, code or agent worker"]
  D --> E["Governed operations and artifacts"]
  E --> F["Evidence and acceptance"]
  F -->|"Rejected or uncertain"| C
  F -->|"Accepted"| G["Update shared state and handoff"]
  G --> K
```

The next step must come from recorded state and applicable procedure. The worker can propose decomposition, ask for missing facts, choose among allowed methods and suggest a procedure amendment. It cannot make a required review disappear by forgetting it. Amendments, waivers and emergencies need explicit authority, reason, scope and records; otherwise rigid rules become a source of hidden workarounds.

A request should not automatically create six agents. Use code for routing, dependency expansion, schema validation and existing automated checks. Spend model calls where interpretation or judgment is needed. Context should explain the present obligation and expose query/navigation paths into the larger model. Mandatory information that cannot fit must produce a visible overflow or a narrower assignment, not silent omission.

## Brownfield work is the normal case

Shared foundations and vertical slices coexist. Record edges such as “depends on”, “implements”, “constrained by”, “verified by” and “owned by” with versions and provenance. Changing a shared contract should identify affected slices and invalidate relevant acceptance evidence. Otherwise an audit log only explains how an inadequate change passed.

Automatic impact discovery will be incomplete. Static analysis, schemas, tests, issue trackers and human knowledge can supply candidate relationships; accountable review must resolve important unknowns. A graph does not become truthful merely by being structured. Missing edges, stale professional rules, conflicting SOPs and false evidence are first-class failure modes.

## Deterministic structure and probabilistic judgment

Determinism applies to defined checks, state transitions, permissions and reproducible policy evaluation. It does not guarantee complete requirements, correct models, sound judgment or successful external systems. Retry and resume do not imply exactly-once external effects; effectful adapters need idempotency, receipts or reconciliation.

Auditability means preserving decision artifacts, inputs, versions, tool effects, evidence and authority. It does not require access to private model chain-of-thought, nor does a persuasive explanation establish correctness. Independent validation is useful where the consequence warrants it; another model with the same blind spots is not automatically independent.

A controller can enforce a boundary only when relevant effects actually pass through it. An agent with unrestricted filesystem or service credentials can bypass a local CLI. Trusted effect boundaries, least privilege and remote acceptance are architectural work, not promises that an AGENTS.md file can enforce.

## Modularity and the role of skills and harnesses

Skills and instruction files can teach a worker how to enter the office: discover work, request context and submit results. They should reference the authority rather than duplicate a second policy system inside prose. Harnesses can already provide persistence, permissions and workflow; terminology is not a reliable competitive boundary.

Placid's portable contracts should cover work identity/version, context queries, procedure definitions, operation schemas, evidence receipts, acceptance and export. Model, agent runtime, CLI, process engine, knowledge backend, issue tracker, QA executor and human review surface can then have adapters. Replacing one layer still requires semantic compatibility, migrations, security and failure handling; “plug anything in” is an objective, not an implemented guarantee.

## Current Placid and the next implementation work

Current code has canonical work intake/stations, versioned submissions, a subordinate execution ledger, compact next-action packets, task dependencies, QA applicability and evidence acceptance, and invalidation/freshness checks. See [the implementation record](../current_progress/2026-11-23-governed-agent-work-implementation.md). This research itself entered canonical work `placid-office-research` before report writing.

Those mechanisms provide part of the road. They do not yet establish a complete proactive professional knowledge model, arbitrary project-wide dependency discovery, an interchangeable orchestration backend, trusted remote effect mediation or independently validated release acceptance. Current local checks must not be advertised as these capabilities.

Prioritise a small, executable vertical extension in Placid itself: model a real shared contract and its consuming work, derive obligations from a versioned procedure, dispatch a bounded assignment, change that contract, and prove that dependent acceptance becomes stale. Define failure cases and acceptance before coding. Only then generalise adapters and a queryable knowledge/procedure catalogue. Dogfooding starts at intake, not by attaching an audit report after implementation.

## Evaluation questions

Can a fresh worker resume without conversational memory? Can it discover why an obligation applies, which source established it and who may change it? Does shared-state change invalidate affected evidence? Can a rejected or interrupted effect be reconciled? Can the same procedure use a human, code or different model? Does a low-risk path avoid unnecessary reasoning and review? Can the user inspect unresolved coverage rather than receive a false “done”?

These questions test the intended organisation. Token reductions, reliability improvements and personal affordability remain hypotheses until measured on real work. The external research shows substantial precedents; Placid's useful contribution must be demonstrated through its integrated behaviour and accessibility, not a claim to have invented structured agents.

## Research navigation

The [main platform research synthesis](2026-11-24-agent-workflow-platform-comparison.md) links seventeen company/project profiles and the consolidated source register. Research informs this target architecture; it does not make proposed integrations implemented or prove market demand.

## Dated competitive revision — 24 November 2026

The [revised comparison](2026-11-24-agent-workflow-platform-comparison.md) now analyzes dated evolution across all seventeen profiles. Palantir Evolve, Appian Composer/Registry, UiPath coding-agent workflows, LangGraph strict resume, managed Zep schema/policy and current durable-framework integrations materially increase the known overlap with this vision. This concept therefore states an intended implementation to evaluate, not an unserved institutional category or a proven distinctive invention.

The first comparison remains Placid’s real shared contract and dependent acceptance. Its usefulness must be measured against a credible existing workflow, including setup and maintenance effort. No runtime integration is approved or completed by this research revision.
