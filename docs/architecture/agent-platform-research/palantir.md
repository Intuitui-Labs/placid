---
title: "Palantir Foundry / AIP: dated evolution and current assessment"
status: "active"
created: 2026-11-24
updated: 2026-11-24
author: "Naveen"
scribe: "Codex"
tags: [architecture, agent-work, research]
---

# Palantir Foundry / AIP

[Main synthesis](../2026-11-24-agent-workflow-platform-comparison.md) · [Dated evidence register](../market-research/dated-evidence.md) · [All sources](../market-research/source-register.md)

Reviewed **24 November 2026**. Scope: Capabilities relevant to governed agent work; this is not a census of every product or patch.

## Current verified position

Continuous platform updates rather than one meaningful global version. The reviewed November announcements reach 19 November 2026. Agent Stack currently documents typed persistent sessions and event-driven state; agents in OSDK and AIP Logic session integration are still marked coming soon. Ontology SQL is GA, while AIP Insight and Audit Explorer have their own beta scopes.

Evidence: [E010](https://www.palantir.com/docs/foundry/announcements/2026-11) · [E011](https://www.palantir.com/docs/foundry/aip/agent-stack). “Latest” here means the named release lane and sources inspected at this cutoff; service, SDK, hosted and preview versions are not collapsed into one number.

## Dated changes

| Date of event or statement | Version / scope | What changed | Availability / classification | Primary evidence |
|---|---|---|---|---|
| 09 Jul 2026 | Pro-code agents | Scoped OSDK/OMCP/Palantir MCP authentication simplifies agents operating on Foundry data and tools. | Documented availability; capability | [E008](https://www.palantir.com/docs/foundry/announcements/2026-07) |
| 08 Sep 2026 | AIP Evolve | Goals, constraints, evaluations, supporting evidence and proposals coordinate improvement work; changes can be reviewed through Global Branching. | GA for enabled enrollments with required access and Marketplace product; capability | [E009](https://www.palantir.com/docs/foundry/announcements/2026-09) |
| 05 Nov 2026 | Audit Explorer | Adds a dedicated surface for investigating platform audit records. | Beta; selected enrollments; observability | [E010](https://www.palantir.com/docs/foundry/announcements/2026-11) |
| 12 Nov 2026 | Ontology SQL / SQL functions | Queryable operational semantics and reusable parameterized queries become generally available. | GA; week of 9 November stated; capability | [E010](https://www.palantir.com/docs/foundry/announcements/2026-11) |
| 19 Nov 2026 | AIP Insight | Ontology-grounded conversational analysis produces editable analysis paths. | Beta; AIP-enabled enrollments; capability | [E010](https://www.palantir.com/docs/foundry/announcements/2026-11) |

Calendar window: **09 Jul 2026–19 Nov 2026**. Publication dates, event dates, date precision and retrieval dates are separately recorded in the [evidence data](../market-research/dated-evidence.json). An unknown source publication date does not invalidate a release date explicitly listed in its table.

## Change and trend analysis

**Direction inferred from these milestones:** Domain-governed agents → evidence-backed improvement workflows → more operational access and inspection.

This is the strongest correction to a simple Placid-versus-agent-harness narrative. AIP Evolve already connects an objective to constraints, evaluation strategy, a proposal, evidence and a reviewable change. That overlaps the institutional learning loop, not just the domain ontology. November’s SQL and analysis work makes that semantic foundation usable through more interfaces.

There are two parallel trends: shared state across participants in Agent Stack, and improvement of AI systems through constrained change proposals in Evolve. They should not be conflated into a claim that every feature is integrated everywhere. Beta tools, enrollment prerequisites and coming-soon SDK paths remain separate. A published proposal also does not independently prove that its validation strategy was sufficient.

## Revision to the earlier assessment

The earlier profile correctly identified semantic operations but underrepresented AIP Evolve and dated operational progress. Placid cannot position purpose, constraints, evidence and review as ideas missing from Palantir. Agent Stack’s original launch date was not established from its live overview and is not fabricated here.

## Implication for Placid

Compare Placid directly with an Evolve-style change lifecycle. Any differentiation must concern the chosen work domain, portable obligation/evidence semantics, setup burden and demonstrated outcome—not the mere existence of roles, memory or approval.

## Concrete comparison to run

Trace one objective through allowed change types, versioned target, evaluation results, proposal and merge review. Ask whether a dependency change invalidates accepted evidence and whether the exported record preserves enough meaning to resume outside Foundry.

This is a proposed experiment, not an experiment completed by writing this profile.

## Confidence and unresolved evidence

High for cited release facts; moderate for strategic interpretation.

These are official descriptions and availability statements, not deployment, export-fidelity, cost or bypass tests. Publication date is not assumed to be the first date a feature existed.

## Primary evidence and date provenance

- **E010** [Palantir November announcements](https://www.palantir.com/docs/foundry/announcements/2026-11) — official-release-notes; source publication: not established / rolling entry dates used; retrieved 2026-11-24.  Ontology SQL GA; AIP Insight; Audit Explorer.
- **E011** [Palantir Agent Stack](https://www.palantir.com/docs/foundry/aip/agent-stack) — official-technical-docs; source publication: not established / rolling entry dates used; retrieved 2026-11-24. Live docs; release date unknown Sessions, typed context, events, integration availability.
- **E008** [Palantir July announcements](https://www.palantir.com/docs/foundry/announcements/2026-07) — official-release-notes; source publication: not established / rolling entry dates used; retrieved 2026-11-24.  Build, configure, and ship pro-code agents; 2026-07-09.
- **E009** [Palantir September announcements](https://www.palantir.com/docs/foundry/announcements/2026-09) — official-release-notes; source publication: not established / rolling entry dates used; retrieved 2026-11-24.  AIP Evolve; 2026-09-08.

## Earlier mechanism notes — historical

Retained from commit `71d91db` to preserve earlier findings and their citations. Release/maturity statements below describe that earlier review and are superseded by the dated assessment above. Not every earlier source was reopened in this pass.

**Finding:** the closest reviewed match to the shared semantic and institutional part of the idea; this is much more than a chatbot wrapper.

Ontology connects domain objects, properties and relationships with operations [P1](https://www.palantir.com/docs/foundry/ontology/overview). Action submission criteria evaluate conditions before an operation is accepted [P2](https://www.palantir.com/docs/foundry/action-types/submission-criteria). This makes domain semantics and governed operations usable by different interfaces instead of leaving all authority in instructions.

AIP Logic structures LLM work and tool use [P3](https://www.palantir.com/docs/foundry/logic/overview); Automate supplies triggers and effects [P4](https://www.palantir.com/docs/foundry/automate/overview). Proposed edits can be staged for human review [P10](https://www.palantir.com/docs/foundry/logic/aip-logic-integration-automate). Domain modelling, deterministic automation, model reasoning and acceptance are distinguishable mechanisms.

The newer **Agent Stack** adds persistent sessions, typed context items, events and state transitions across people and applications. Agents can use a visual builder, Palantir SDK or supported third-party SDKs; Manager provides access-controlled session inspection. The reviewed page marks typed OSDK agent interfaces and Logic/session integration **coming soon** [P5](https://www.palantir.com/docs/foundry/aip/agent-stack). This is a particularly direct response to continuity beyond one chat.

The older Agent Studio surface now redirects to **Chatbot Studio** [P8](https://www.palantir.com/docs/foundry/chatbot-studio/overview). Comparing only that assistant surface would miss Agent Stack. External/self-hosted model routes exist [P9](https://www.palantir.com/docs/foundry/aip/bring-your-own-model); that does not establish replaceability of every Foundry layer.

### Governance has scope

Configured action logs record successful action submissions, not failures or direct source writes outside the action path [P6](https://www.palantir.com/docs/foundry/action-types/action-log). Observability documents traces and 30-day execution history [P7](https://www.palantir.com/docs/foundry/aip-observability/overview). These are different audit layers, not one universal transcript.

AIP Logic read-time row/column permissions do not automatically propagate to generated outputs or proposed edits; additional markings/classification controls are required [P3](https://www.palantir.com/docs/foundry/logic/overview). Placid should preserve such distinctions rather than label a system simply “secure.”

**Research inference:** Palantir strongly overlaps the proposed semantic “fascia,” operational rules and agent office. We did not verify that it automatically discovers software dependency obligations, guarantees complete reasoning or offers the portable, personally affordable development foundation the user wants. Pricing, entitlements, deployment burden and export fidelity remain unknown.

**Placid implication:** use a shared domain model and governed operations for humans and agents; maintain typed session context and inspectable transitions. Do not claim those ideas are absent from established platforms. The open opportunity is an accessible, demonstrably useful implementation for the chosen work domain.


### Primary sources

Verified 24 November 2026. These are documented mechanisms, not hands-on validation. Publication dates not established unless listed in [sources.json](sources.json).

- **P1** [Ontology overview](https://www.palantir.com/docs/foundry/ontology/overview) — Live documentation; publication date not established.
- **P2** [Action submission criteria](https://www.palantir.com/docs/foundry/action-types/submission-criteria) — Live documentation; publication date not established.
- **P3** [AIP Logic overview](https://www.palantir.com/docs/foundry/logic/overview) — Live documentation; publication date not established.
- **P4** [Automate overview](https://www.palantir.com/docs/foundry/automate/overview) — Live documentation; publication date not established.
- **P5** [Agent Stack](https://www.palantir.com/docs/foundry/aip/agent-stack) — Live documentation; publication date not established.
- **P6** [Action log](https://www.palantir.com/docs/foundry/action-types/action-log) — Live documentation; publication date not established.
- **P7** [AIP observability](https://www.palantir.com/docs/foundry/aip-observability/overview) — Live documentation; publication date not established.
- **P8** [Chatbot Studio](https://www.palantir.com/docs/foundry/chatbot-studio/overview) — Live documentation; publication date not established.
- **P9** [Bring your own model](https://www.palantir.com/docs/foundry/aip/bring-your-own-model) — Live documentation; publication date not established.
- **P10** [Logic and Automate](https://www.palantir.com/docs/foundry/logic/aip-logic-integration-automate) — Live documentation; publication date not established.
