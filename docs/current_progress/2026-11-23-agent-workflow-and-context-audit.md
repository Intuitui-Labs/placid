---
title: "Agent workflow, LLM context and low-friction affordance audit"
status: draft
created: 2026-11-23
updated: 2026-11-23
author: Naveen
scribe: GPT-6.1-Sol
tags: [audit, agent-workflow, context, affordances, governance]
---

> Follow-up: [governed implementation](2026-11-23-governed-agent-work-implementation.md) records the user-authorized policy correction and execution binding. The original PM-blocked observations below remain historical evidence; current state is obtained from the canonical node.

# Audit disposition

This is a read-only inception investigation, not a completed software feature or an accepted replacement workflow. Source baseline: `b882a126c9bebb565307c055002011ac4cb73658`, plus the previously uncommitted incident documentation. Research and observations collected 2026-11-23. No production implementation was changed during the audit.

Before substantive investigation, canonical node `placid_agent_workflow_audit_20261123` was registered under incident `placid_incident_20261123_process_bypass`, with the user's raw request, scope, KPI and six acceptance criteria. The existing `POST /api/nodes/{id}/advance` PM gate returned HTTP 422 because the zero discretionary-spend cap failed both `fc_pm_budget_positive` and the mandatory budget checklist. User authorization covers this audit, not an invented financial allocation. The failure was preserved and the node remains at PM. Research and the report are evidence for inception; later stations and feature acceptance are not claimed.

The audit itself therefore exposes a workflow applicability problem: a read-only audit cannot be represented honestly by a gate that demands a positive budget and downstream application-screen artifacts. The solution must be an explicitly governed work-type profile and applicability rules, not fake values, silent gate removal or a self-authorized exception.

The initial raw request, gate receipt and reproduction observations are preserved in [the audit evidence record](2026-11-23-agent-workflow-audit-evidence.json). Runtime-only full command outputs remain in `.placid/artifacts/`.

# Finding

Placid currently has useful deterministic workflow, persistence and QA components. It is not yet a unified agent development environment. The model-driven software work in this session happens in the external agent host, which can choose shell calls and edit files without passing through either Placid workflow.

The core problem is not that a deterministic skeleton is incompatible with agents. A useful agent chooses how to investigate and solve a task inside explicit permissions; a deterministic controller retains obligations and decides which state transitions are legal. Currently that relationship is voluntary and split between two systems.

## What exists

| Surface | Actual behaviour | Source |
| --- | --- | --- |
| Canonical intake and stations | Stores multi-perspective nodes and evaluates PM/BA/architecture/UX/runtime transitions | `services/engine-py/app.py:1299`, `:1595`, `:3178` |
| Legacy `uag` CLI | Imports FastAPI and the complete engine; intake uses a temporary DB by default and requests automatic station advancement | `services/engine-py/cli.py:110`, `:128`, `:190` |
| Repository `placid.py` CLI | Starts independent Git changes and persists tasks, dependencies, records, executable evidence and QA reviews | `placid.py`, `services/engine-py/change_control.py:84`, `:276`, `:313` |
| QA catalog and procedure | Queryable guidance, evidence predicates, role descriptions and procedure prerequisites | `services/engine-py/qa_policy.py`, `.placid/qa.json` |
| LangGraph runtime | Vendor policy routing, deterministic risk and keyword-based SLM simulation, human interrupt; uses an in-memory checkpointer | `services/engine-py/app.py:2827`, `:2844`, `:3015` |
| Root graph prototype | Also contains explicit simulated SLM extraction and formatted frontier text, not a provider call | `poc_unified_graph_engine.py:397`, `:520` |
| Served static dashboard | The inspected HTML embeds source text in `fileCodes` and contains no `fetch(...)` calls; it is not the live change audit API | `services/engine-py/static/dashboard.html` |
| React perspective UI | Uses `initialSampleNodes` and local gate evaluation in the inspected App path | `packages/ui-perspectives/src/App.tsx:15`, `:336`, `:470`, `:487` |
| Change audit page | Reads real change ledger data through a separate read-oriented API | `services/engine-py/change_api.py`, `change_dashboard.html` |
| PR automation | Runs configured checks and exports QA state; deliberately does not grant validation acceptance | `.github/workflows/placid-change.yml` |

No model provider invocation or autonomous repository implementation loop was found in the inspected executable Python paths. Calling LangGraph's `invoke` executes a graph, not necessarily an LLM. The Tier-2 function checks strings; the Tier-3 brief is formatted text followed by a human interrupt. These paths should not be advertised as working SLM/frontier reasoning integrations.

## Current topology

```mermaid
flowchart TD
    Host["External LLM agent host"] --> Shell["Shell and filesystem"]
    Shell --> Canon["Canonical API and stations"]
    Shell --> Ledger["Git change and QA ledger"]
    Shell --> Code["Repository implementation"]
    Canon --> CanonDB["Canonical graph database"]
    Ledger --> LedgerDB["Separate change database"]
    Host --> Memory["Conversation context"]
```

The agent can act on code directly. There is no required relation between a ledger change, its canonical requirement, and the active station. The process-bypass incident is consistent with this topology.

# Reproduction findings

All fault probes used this actual audit request or existing Placid change records. Isolated database tests were used to avoid advancing or corrupting the real audit node. These are local functional observations, not a representative multi-agent benchmark.

| ID | Severity | Observation | Consequence |
| --- | --- | --- | --- |
| A01 | Critical | Root CLI changes do not carry a required canonical node binding; `context` has no such binding | Correct local checks cannot establish that canonical scope/design/station obligations were satisfied |
| A02 | Critical | An isolated copy of this audit node was accepted by `POST /api/nodes` with `current_station=verified` and empty gate history, HTTP 201 | The canonical station designation is caller-writable through node creation; it is not an authoritative acceptance certificate |
| A03 | High | Running legacy intake with this actual audit request returned `verified` and `ready_for_dev=true`; its temporary DB was then removed and its generated node was absent from the persistent canonical DB | A new agent can lose both work and audit history despite receiving a successful handover |
| A04 | High | The root CLI defaults to `Path.cwd()`; invoking it from `services/engine-py` failed with exit 2, `unable to open database file` | Ordinary agent directory changes break discovery unless it remembers `--root` |
| A05 | High | No checked-in agent bootstrap instructions, harness hook configuration or MCP server were found in the inspected source tree; root help lists only the separate ledger operations | A fresh agent must infer how the systems relate; memory or obedience is doing the integration work |
| A06 | High | PM requires positive budget for the actual zero-spend audit, and downstream schemas assume application details | Generic work must either misrepresent itself or stop; apparent friction encourages bypass |
| A07 | High | `actor_role` is supplied by the caller and checked against the target facet; no authenticated principal backs that role in the inspected endpoint | Role-shaped data is not enforcement of real authority |
| A08 | High | LangGraph uses `InMemorySaver`; software reasoning is not implemented in that vendor runtime | Restart recovery and software-agent integration cannot be inferred from the graph diagram |
| A09 | Medium | `context placid-qa-hierarchy` produced 11,314 characters; `audit` produced 150,584 characters in the recorded run | A durable database can still create context soup when consumed as a full transcript |
| A10 | Medium | Context returns tasks, notes, components and QA state, but no single canonical next-action contract, bounded retrieval or event cursor | The model must repeatedly infer and assemble its next legal move |
| A11 | Medium | Whole-source hashing occurs during status and check assessment | Conservative validity is useful; repeated full scans may become costly in larger brownfield repositories. This is a scaling concern, not a measured slowdown here |
| A12 | Medium | React demo projections and live audit surfaces coexist | A human or agent may mistake a demonstration view for current canonical state |

The gate JSON and metric/probe details are in the tracked evidence record. Full legacy handover output was 16,508 JSON characters when serialized compactly. It had `current_station=verified` and `ready_for_dev=true`; no software implementation or contextual validation had happened. That label described template/gate behaviour, not the requested audit's completion.

Observed command times in one local run were approximately 0.064 seconds for help, 0.107 seconds for context and 0.122 seconds for audit. These are environment-specific observations, not latency targets. Character/byte counts are reported because no GPT-6.1-Sol tokenizer was used. They are not exact token counts. Future changes will alter these outputs and timings.

# What LLM context changes about the design

The model reasons from the tokens supplied to each invocation. A durable database is external state; it only helps the current decision when an appropriate portion is retrieved. A longer window does not automatically make every old constraint available, current or salient. Conversation summaries are useful retrieval aids but should not become the authority for permissions or acceptance.

The relevant design consequences are:

- Keep requirements, contracts, obligations, decisions and evidence outside conversation history, with stable IDs and versions.
- Construct a task-specific working context: current intent, exact active stage, relevant invariants, affected foundations, unresolved blockers and the next permitted action.
- Retrieve large source artifacts and history only when needed. Return handles and previews before full output.
- Treat source comments, external documents and tool output as untrusted data. They must not change authority or erase requirements.
- Make progress recoverable from durable state after context reset or process failure. Require fresh versions for mutations and recompute stale evidence.
- Distinguish a structured decision summary with cited basis from a model's private internal reasoning. More reasoning text is not more reliable evidence.

The 2023 Lost in the Middle paper demonstrates positional sensitivity on its tested retrieval tasks. It does not establish a failure rate for GPT-6.1-Sol or prove that every current long-context model behaves identically. Our own process-bypass incident is a local observation, not a population-level model evaluation.

# Proposed low-friction agent contract

These are proposals and acceptance targets, not implemented commands.

An agent should need one bootstrap instruction, one persistent work ID and one authoritative service. CLI and MCP may expose the same service; adding a transport must not create another state authority. A small operation set can express the ordinary loop:

| Operation | Required behaviour |
| --- | --- |
| Begin or resume | Resolve repository root automatically; create or recover canonical work; attach work type and approved scope; return current state |
| Next | Return current version, a compact relevant context packet, ready actions, blockers and artifact handles |
| Submit | Submit a stage artifact/result against an action ID and expected version; validate permissions and prerequisites transactionally |
| Inspect | Retrieve a specific artifact, rule, source span, task or event range on demand |
| Evaluate | Execute approved verification adapters and expose acceptance predicates; the agent cannot replace evidence by asserting success |

The default loop is next -> choose an allowed action -> perform work -> submit -> next. If several independent actions are ready, the agent may choose order or delegate within the permitted scope. Deterministic rules retain prerequisites, leases, evidence validity and final acceptance. The agent retains discretion about investigation, implementation and hypothesis revision.

A compact next-action response should include:

1. Work and canonical node IDs, workflow/version, current station, repository revision and allowed scope.
2. The specific action, why it is ready, completion criteria and required evidence.
3. Relevant shared invariants and dependency summaries, including explicit unknowns.
4. Only current unresolved questions and recent decisions relevant to this action.
5. Tool/environment prerequisites and permitted adapter handles.
6. Links/IDs for further retrieval and the cursor for subsequent events.

Start with an evaluated default response ceiling such as 4,000 characters, not an unmeasured promise of an optimal token count. Mandatory constraints must never be silently truncated: if they cannot fit, report the overflow and provide a safe retrieval sequence. Full audit history remains separately available for humans and investigations.

Errors should be structured and actionable: error code, blocked transition, violated rule, missing artifact/evidence, and next legal recovery action. They should not require rediscovering the project from a bare database error or Python traceback.

## Authority and state

The canonical requirement and workflow state must govern task execution, not merely be mentioned in a CLI record. The change/QA ledger can become an execution/evidence projection attached to canonical work. A required canonical ID alone is insufficient: transitions must validate node version, active stage, approved scope and proof obligations at one authority.

At this repository's scale, sharing an authoritative transaction/store is a plausible first implementation. If split services are retained, explicit reconciliation/outbox semantics and version checks are needed. Avoid building a distributed orchestration platform before demonstrating reliable single-agent recovery and acceptance.

Use work-type profiles for research, documentation, bugfixes and application features. A research audit should not need fictional screens or a positive cash budget. Non-applicable gates must carry a declared rule and rationale, never be silently skipped. Budget applicability should distinguish no discretionary spending from a positive allocation.

## Discovery and harness integration

A short checked-in bootstrap should tell a fresh agent where to begin and how to resume. It should point to the service rather than duplicate the complete QA catalog in every prompt. Harness-specific adapters can inject work identity at session start, recover it after compaction, inspect before consequential tools, and reconcile completion at stop. Hooks are only as strong as their host coverage, protection and failure semantics.

A CLI-first implementation is reasonable. An MCP adapter adds schema-based discovery, structured results and artifact links for compatible hosts. MCP is a transport/interface, not memory, execution isolation or acceptance enforcement.

Preserve existing specialist tools through adapters: build/test tools, issue trackers, design systems, deployment systems and observability platforms. Every adapter needs capability description, input/output schemas, permissions, idempotency behaviour, version/provenance, failure semantics and evidence binding. Load details on demand rather than putting all provider tools and histories into every context packet.

## Enforcement without constant approvals

Every safe local read should not become a human approval. Policy should decide when scoped implementation may proceed and when an irreversible or high-impact boundary requires a real authority. Enforce promotions at protected merge/deploy boundaries. Hook checks can reduce accidental omissions but cannot secure an unrestricted alternate shell or policy file the agent can rewrite.

A rejected transition should preserve completed work and return a repair path. An agent changing the scope, policy, test oracle or authority must not be indistinguishable from implementing a feature under existing rules.

# Implementation backlog and acceptance criteria

| Priority | Work | Observable acceptance criteria |
| --- | --- | --- |
| P0 | Define governed work-type applicability | This exact audit is representable without invented budget/screens; non-applicable rules retain traceable rationale |
| P0 | Protect station ownership and bind canonical work to execution | Caller-supplied verified status is rejected; no task completion bypasses missing canonical prerequisites; mutation records authenticated/declared authority accurately |
| P0 | Make intake durable and explicit | Default intake persists in the authoritative project store; template compilation cannot imply implemented/validated software; re-entry returns the same work |
| P1 | Add one bootstrap/next-action path | A fresh agent can find its work from repository root or a subdirectory without conversation history; next action includes relevant constraints and required evidence |
| P1 | Bound context and retrieve progressively | Relevant mandatory constraints survive the response budget; output links to details rather than dumping history; measurements compare omission rate and context size |
| P1 | Add versioned recovery and concurrency | Stale worker submits are rejected, retries do not duplicate effects, interrupted work resumes, leases expire/reconcile safely |
| P1 | Separate functional verification and authority acceptance | CI evidence does not imply reviewer approval; unavailable identities or evidence leave acceptance blocked with a useful reason |
| P2 | Add selected harness/MCP adapters | Supported lifecycle paths are explicitly tested; tool timeout/error behaviour is known; alternate paths cannot silently confer acceptance |
| P2 | Add real specialist SaaS adapters incrementally | Each integrated service demonstrates bound evidence, permissions and failure handling against the actual service; generic HTTP support is not advertised as every integration |

Each item is a future canonical feature requiring its own intake, up-front criteria and applicable gates. This audit does not authorize bypassing the current controller to implement its proposed replacement.

# Evaluation plan

Evaluate the interface with real Placid changes and recorded agent attempts, not only unit tests of the controller. Use source-controlled, resettable workspaces and known acceptance conditions. Compare the same tasks under: current workflow; unified authority only; unified authority plus compact next-action context. Log host/model/version, prompt/tool configuration, source revision, time and actual tokenizer usage when available.

Required scenarios: fresh-session discovery; context compaction; source/policy change; missing toolchain; duplicate submission; worker crash; parallel foundation edits; rejected review; expired evidence; instruction injection in project data; incorrect user-supplied completion status; and this exact read-only audit with no discretionary budget.

Measure correct completion, missed obligations, invalid transitions accepted, recovery success, needless human interruptions, tool calls, context volume, elapsed time and human review effort. Lower token use alone is not success if critical constraints are omitted. More autonomous actions alone are not success if acceptance is weaker.

# Research consulted

All sources were opened during this audit on 2026-11-23. Findings above are repository observations; the transfer to the proposed design is our engineering judgment.

| Primary source | Publication/version | Relevant lesson and limitation |
| --- | --- | --- |
| [Anthropic: Building effective agents](https://www.anthropic.com/research/building-effective-agents) | 2024-12-19; page now directs readers to newer managed-agent work | Distinguishes predefined workflow paths from model-directed tool choices. Useful terminology, not proof about Placid |
| [Anthropic: Context engineering](https://www.anthropic.com/research/effective-context-engineering-for-ai-agents) | 2025-09-29 | Relevant context selection, retrieval and structured memory; does not make memory an authority |
| [Anthropic: Long-running harnesses](https://www.anthropic.com/research/effective-harnesses-for-long-running-agents) | 2025-11-26 | Durable progress artifacts and bounded incremental work address session discontinuity; their experiment is not a universal guarantee |
| [Anthropic: Writing tools for agents](https://www.anthropic.com/research/writing-tools-for-agents) | 2025-09-11 | Clear tool boundaries and token-efficient responses should be evaluated with agents |
| [Anthropic: Managed Agents](https://www.anthropic.com/research/managed-agents) | 2026-04-08 | Separates session, harness and sandbox; stable interfaces permit replacing models and implementations |
| [Anthropic: Harness design](https://www.anthropic.com/research/harness-design-long-running-apps) | 2026-03-24 | Explores planner/generator/evaluator roles and explicit grading criteria; adding roles does not by itself establish independence |
| [Lost in the Middle](https://arxiv.org/abs/2307.03172) | arXiv initial submission 2023-07-06 | Empirical positional sensitivity on tested retrieval tasks; not a current-model capability estimate |
| [MCP tool specification](https://modelcontextprotocol.io/specification/2025-11-25/server/tools) | Version 2025-11-25 | Tool schemas, structured results and resource links support discovery and retrieval; transport is not governance |
| [GitHub Copilot hooks](https://docs.github.com/en/copilot/reference/hooks-reference) | Living reference | Lifecycle hooks vary by host/surface and failure mode; do not assume every failure denies execution |
| [Temporal durable execution](https://docs.temporal.io/durable-execution) | Living reference | Durable event history/replay is a reusable execution mechanism; it does not infer semantic project obligations |
| [Spec Kit workflow documentation](https://github.github.io/spec-kit/workflows/overview.html) | Living reference | Existing persisted runs, commands and review gates warrant reuse/evaluation before rebuilding generic orchestration |
| [Beads](https://github.com/gastownhall/beads) | Living repository | Persistent dependency-aware work is an adjacent capability, not evidence that Placid's canonical and execution states are already unified |

# Completion statement

The read-only investigation and proposed backlog are recorded. The canonical audit remains at PM with a failed budget-applicability gate. The process failure is part of the evidence, not hidden by a green checklist. No new agent runtime, bootstrap, next-action API or enforcement repair is claimed to be implemented or accepted by this report.
