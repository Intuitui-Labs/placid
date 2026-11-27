---
title: "Agent work platforms: current evidence, evolution and implications for Placid"
status: "active"
created: 2026-11-24
updated: 2026-11-24
author: "Naveen"
scribe: "Codex"
tags: [architecture, agent-work, research, evolution]
---

# Agent work platforms: what changed and what it means for Placid

**Research cutoff: 24 November 2026.** This is the main synthesis of seventeen company/project profiles, 73 selected milestones and 69 primary-source records inspected for this pass. The earlier five-platform snapshot and twelve draft summaries were insufficient for a current competitive assessment. Each profile now contains a dated history, current release/availability boundaries, a change analysis, revised judgment and a concrete comparison to run.

The main conclusion has changed in degree and specificity: established platforms are developing the environment around agent work—discovery, shared context, executable processes, development workflows, human intervention, policy, recovery, evaluation and operational control. Placid is entering a populated, converging design space. Its usefulness must be established against these current mechanisms and simpler existing workflows.

The [Placid concept](2026-11-24-placid-working-organisation.md) describes the intended system. This report describes external evidence and its implications; it does not approve an integration or establish market demand.

## Current position and direction for every company/project

Dates below are the relevant latest verified lane or statement, not a claim that every product in the company was exhaustively checked. Direct source links, chronology and unresolved issues are in each linked profile.

| Company / project | Current position established by sources | Direction of change |
|---|---|---|
| [Camunda](agent-platform-research/camunda.md) | 8.10 minor: 13 Oct 2026; Core 8.10.10 / Connectors 8.10.6: 18 Nov; 8.11 unreleased | Process engineering, reusable assets, testing and control around bounded agents |
| [Palantir](agent-platform-research/palantir.md) | Nov announcements through 19 Nov; Evolve GA 8 Sep with prerequisites; some Agent Stack integrations coming soon | Shared semantic work plus constrained, evidence-backed system improvement |
| [UiPath](agent-platform-research/uipath.md) | Flow GA 17 Sep; chat agents GA 10 Nov; IDE features Preview; 19 Nov retracts Case app/API availability | Process, case and coding-agent lifecycle converge |
| [LangChain / LangGraph / Deep Agents](agent-platform-research/langchain-langgraph.md) | Python: 1.5.2 on 18 Nov; 1.2.24 / 0.7.41 on 20 Nov | Stable runtimes, resume identity and explicit harness/context failures |
| [Temporal](agent-platform-research/temporal.md) | Server 1.32.2: 2 Nov; framework integrations GA 30 Oct; Azure Public Preview 17 Nov | Durable execution becomes easier to reuse through existing frameworks |
| [CrewAI](agent-platform-research/crewai.md) | 1.15.45: 24 Nov; conversational sessions remain experimental | Continuing sessions and versioned deliverables alongside flows |
| [n8n](agent-platform-research/n8n.md) | Stable 2.48.8: 23 Nov; 3.3.0: 17 Nov, explicitly Pre-release | Policies, release separation and persistent agent-resource lifecycle |
| [Dify](agent-platform-research/dify.md) | 1.20.0: 18 Nov; optional knowledge integration has distinct beta/deployment scope | Composed apps, nested work and operational human review |
| [Restate](agent-platform-research/restate.md) | Server list reaches 1.8.1-hotfix.3: 20 Nov; Cloud webhooks announced 17 Nov | Capacity-aware durable scheduling, concurrency and initiation |
| [Flowable](agent-platform-research/flowable.md) | Enterprise 2026.1.5.2: 19 Nov; OSS 8.0.0: 26 Feb | Case-governed AI with evaluation and consolidated administration |
| [Workato](agent-platform-research/workato.md) | Product Hub through 3 Nov; on-prem agent 34.1: 11 Nov; headless launch was beta | Programmable lifecycle and enterprise connectivity beyond chat |
| [Appian](agent-platform-research/appian.md) | Cloud 26.10: 30 Oct; quarterly self-managed 26.9: 25 Sep | Dependency-aware app development, agent registry and AI data exposure |
| [Pega](agent-platform-research/pega.md) | Infinity 26 GA: 14 Jul; 26.1.1: 1 Sep; older-line maintenance is separate | Case/federation platform extends into design/runtime coding-harness integration |
| [Celonis](agent-platform-research/celonis.md) | 16 Nov notice still plans Context Model for end of Nov; GA not established | Business context beyond process history, with staged availability |
| [Open Policy Agent](agent-platform-research/open-policy-agent.md) | Core 1.22.4: 12 Nov; Java Wasm integration 2.1.0 described 5 Nov | Mature policy evaluation across more enforcement environments |
| [Zep / Graphiti](agent-platform-research/zep-graphiti.md) | Managed changelog through 18 Nov; core 0.32.0 / MCP 1.1.4: 23 Nov | Typed knowledge, policy and access boundaries; product lanes differ |
| [OpenSpec](agent-platform-research/openspec.md) | 2.1.1: 19 Nov; 2.0 and 2.1 migrations have distinct meanings | Shared/offline skills and safer specification integrity |

## What the dated evidence actually changes

### 1. Structured agent work is expanding in both directions

Traditional process platforms are adding agent choice; agent frameworks are adding operational control. Camunda’s 8.8→8.10 sequence adds process engineering and reusable assets around execution. Flowable’s December 2025→July 2026 releases add external agents, timelines, guardrails and evaluations around cases. UiPath’s September→November notes connect durable flows and case decisions with coding-agent authoring and IDE use.

From the other direction, LangGraph’s 2025 1.0 runtime work is followed by stricter resume identity in November 2026. n8n adds hierarchical node policies and persistent agent lifecycle. Dify adds composable nested work, migration rules and cross-channel review. These are mechanisms, not just a change in branding.

**Implication:** the boundary cannot be “they have agents; Placid has an organization.” The comparison must examine which responsibilities, relationships and authorities are represented and what each system actually enforces. See [Camunda](agent-platform-research/camunda.md), [Flowable](agent-platform-research/flowable.md), [UiPath](agent-platform-research/uipath.md), [LangGraph](agent-platform-research/langchain-langgraph.md), [n8n](agent-platform-research/n8n.md) and [Dify](agent-platform-research/dify.md).

### 2. The development lifecycle is part of the competition

Palantir’s September Evolve announcement connects goals and constraints to evaluations, evidence, proposals and branch review. Appian Composer already coordinates development across objects and dependencies, while 26.10 adds registry-level agent discovery. Pega Infinity 26 connects design/runtime MCP with developers’ coding harnesses. UiPath documents coding-agent skills that author and validate process artifacts.

This is closer to Placid’s intended purpose→procedure→work→evidence loop than a generic agent SDK comparison suggested. The scope still differs: a Foundry resource, an Appian object estate and an arbitrary software repository are not interchangeable. Those differences need inspection; they do not establish product absence.

**Implication:** Placid must compare its actual change lifecycle against these precedents, including development and acceptance, rather than comparing only runtime tool calls. See [Palantir](agent-platform-research/palantir.md), [Appian](agent-platform-research/appian.md), [Pega](agent-platform-research/pega.md) and [UiPath](agent-platform-research/uipath.md).

### 3. Context is becoming typed and governed

Palantir represents ongoing shared work through typed context and state transitions. Managed Zep adds type hierarchies, skills and content-policy features, while Graphiti’s separate MCP work addresses group isolation. Celonis announces a combination of process data, business knowledge and decision intelligence, but the dated public notice still leaves Context Model planned.

These differ from a professional procedure system: an extracted fact, a domain relation, an access restriction and an approved obligation are different kinds of information. The evidence supports investigating that distinction. It does not support claiming that organizational context or business knowledge is an untouched market.

**Implication:** Placid should specify the meaning and authority of each relationship it stores. A graph database or retrieval backend is an implementation choice; it is not evidence that the relations are complete or justified. See [Palantir](agent-platform-research/palantir.md), [Zep / Graphiti](agent-platform-research/zep-graphiti.md) and [Celonis](agent-platform-research/celonis.md).

### 4. Durability is becoming a reusable integration layer

Temporal’s 30 October GA announcement names framework/language integrations, reducing the need to reconstruct agent workflows just to gain durable execution. Restate’s July→November work addresses scheduling, concurrency and ingress around durable execution. Their documentation still leaves application-level effect reconciliation and business acceptance as separate concerns.

**Implication:** evaluate an adapter around the work semantics before building another distributed execution substrate. Compare the same workload, language, failure modes and operating burden; vendor performance claims and case studies do not settle that comparison. See [Temporal](agent-platform-research/temporal.md) and [Restate](agent-platform-research/restate.md).

### 5. Operational fixes reveal the difficult requirements

The latest changes repeatedly concern the seams: stale interrupt answers, model refusal, compaction failure, nested workflow continuation, protocol migrations, failed vendor requests and cross-group UUID access. These show why “memory,” “approval,” “success” and “trace” are insufficient as undifferentiated feature labels.

A current interruption can be answered using stale business facts. A resumed session can require a runtime that no longer understands its snapshot. A connector can report successful invocation despite failed business execution. An access check can evaluate the wrong group. These are different failure cases with different owners.

**Implication:** Placid’s core comparison should trace one real obligation across these boundaries. Name the work version, dependency version, worker/runtime compatibility, effect identity, evidence and accepting authority. See [LangGraph](agent-platform-research/langchain-langgraph.md), [Dify](agent-platform-research/dify.md), [UiPath](agent-platform-research/uipath.md), [OPA](agent-platform-research/open-policy-agent.md) and [Graphiti](agent-platform-research/zep-graphiti.md).

### 6. Simpler substitutes are improving too

CrewAI’s November releases add continuing interaction and versioned deliverables. OpenSpec’s 2.0→2.1.1 sequence improves shared skill delivery, offline setup and safe updating of specifications while retaining the workflow itself. These may solve enough of a person’s problem with less setup than a new institutional platform.

**Implication:** compare Placid against a competent use of these tools, including the time spent maintaining Placid’s procedures and graph. More structure is useful only if it reduces omissions or effort on real work. See [CrewAI](agent-platform-research/crewai.md) and [OpenSpec](agent-platform-research/openspec.md).

## Revised position for Placid

Placid’s candidate focus remains the accountable relationship between intent, applicable professional procedures, project dependencies, assignments, effects and versioned acceptance. Several parts already have strong precedents. The opportunity is a hypothesis about how well an accessible implementation combines them for a chosen work domain.

| Proposed Placid value | Current overlap to investigate | What Placid still needs to demonstrate |
|---|---|---|
| Fresh-worker navigation and responsibility | Pega federation, Flowable cases, Appian Registry | A replacement worker discovers its legitimate next action without hidden chat knowledge |
| Purpose and constrained improvement | Palantir Evolve, Appian Composer, UiPath coding-agent lifecycle | Goals become applicable obligations with clear authority and reviewable exceptions |
| Version-bound acceptance | LangGraph strict resume; proposal/spec and evaluation workflows | A real shared dependency change invalidates precisely the affected acceptance |
| Typed professional/project knowledge | Palantir semantics, managed Zep ontology/policy, Celonis direction | Facts, advice, mandatory rules and exceptions have distinct provenance and applicability |
| Governed effects | OPA enforcement model, n8n policies, enterprise action boundaries | The actual effect path blocks a denied/stale action; unrestricted local bypass is addressed |
| Continuity across workers and failures | Temporal, Restate, framework checkpoints and sessions | Resume preserves business meaning, compatible execution and reconciled effects |
| Low overhead for an individual | OpenSpec, CrewAI and existing workflow tools | Measured setup, maintenance, model/context cost and fewer meaningful omissions |

No source set here proves that every platform automatically discovers every unstated brownfield obligation. Equally, a missing claim in this review is not proof that an integration cannot implement it. This remains a research boundary rather than a uniqueness claim.

## Concrete next comparison, grounded in Placid itself

Use the actual canonical work/submission/evidence protocol as the first comparison subject. Change a shared contract consumed by existing work, record its dependents, interrupt the worker, change the contract again, and submit the earlier result. The acceptance criterion is explicit: affected evidence becomes stale and the next worker can discover why and what to do.

Run that case against Placid’s current controller and the simplest credible existing workflow. Inspect the relevant existing runtime/approval mechanism before deciding to replace it. Each profile names a narrower experiment for its layer. Keep implementation approval separate from the research record; none of these experiments was completed in this research pass.

Measure discovery effort, incorrectly accepted stale work, recovery behavior, setup/maintenance work and actual model/context usage. Those results can justify ownership boundaries. A theoretical ability to express a workflow or a vendor’s claimed reliability is not the same evidence.

## Evidence quality, freshness and navigation

The [dated evidence register](market-research/dated-evidence.md) explains source/date rules, records conflicts and shows coverage for every platform. Its [JSON companion](market-research/dated-evidence.json) retains event-level dates, release lane, maturity, source locators, retrieval date, date precision and researcher interpretation. The [complete source register](market-research/source-register.md) retains the historical 47-reference inventory separately from this pass’s 69 current primary-source records.

Sources were opened and relevant sections inspected. GitHub/PyPI release facts were cross-checked where available; full timestamps were not captured for all abbreviated GitHub dates. Several public pages were stale, incomplete or contradictory, and the resolution is recorded rather than hidden. No full-page immutable archive, vendor account test, benchmark, pricing study or independent assurance was performed.

The new dated sections are authoritative for this research cutoff. Earlier detailed mechanism notes remain explicitly historical in each profile to preserve findings and links without confusing old Preview labels or release snapshots with current status. The prior synthesis is recoverable in repository commit `71d91db`.
