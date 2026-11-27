---
title: "Temporal: dated evolution and current assessment"
status: "active"
created: 2026-11-24
updated: 2026-11-24
author: "Naveen"
scribe: "Codex"
tags: [architecture, agent-work, research]
---

# Temporal

[Main synthesis](../2026-11-24-agent-workflow-platform-comparison.md) · [Dated evidence register](../market-research/dated-evidence.md) · [All sources](../market-research/source-register.md)

Reviewed **24 November 2026**. Scope: Capabilities relevant to governed agent work; this is not a census of every product or patch.

## Current verified position

The reviewed server release list marks 1.32.2 (2 November) latest. Cloud availability is separate: poller autoscaling is GA; Azure Cloud is Public Preview as of 17 November and requires approved access. The 30 October framework integrations are explicitly GA, with language-specific coverage.

Evidence: [E023](https://temporal.io/changelog) · [E024](https://temporal.io/blog/ai-framework-integrations) · [E026](https://github.com/temporalio/temporal/releases). “Latest” here means the named release lane and sources inspected at this cutoff; service, SDK, hosted and preview versions are not collapsed into one number.

## Dated changes

| Date of event or statement | Version / scope | What changed | Availability / classification | Primary evidence |
|---|---|---|---|---|
| 15 Sep 2026 | Standalone Activities | Durable job processing becomes generally available. | GA; capability | [E023](https://temporal.io/changelog) |
| 30 Oct 2026 | AI framework integrations | GA integrations cover Google ADK, OpenAI Agents SDK, Strands, LangGraph and others, with specific language support. | GA; individual language/package scope; capability | [E024](https://temporal.io/blog/ai-framework-integrations) |
| 30 Oct 2026 | Poller autoscaling | Adjusts worker polling concurrency with demand. | GA; capability | [E023](https://temporal.io/changelog) |
| 02 Nov 2026 | Server 1.32.2 | Latest server release identified in the reviewed list. | Released server artifact; maintenance | [E026](https://github.com/temporalio/temporal/releases) |
| 17 Nov 2026 | Temporal Cloud on Azure | Adds Azure deployment availability with controlled onboarding. | Public Preview; access by approval; capability | [E023](https://temporal.io/changelog) |
| 19 Nov 2026 | AI ecosystem / developer tooling | Documents expanded integration of durable patterns into AI development surfaces. | Announcement; partner-specific scope; ecosystem | [E025](https://temporal.io/blog/temporal-ai-partner-ecosystem) |

Calendar window: **15 Sep 2026–19 Nov 2026**. Publication dates, event dates, date precision and retrieval dates are separately recorded in the [evidence data](../market-research/dated-evidence.json). An unknown source publication date does not invalidate a release date explicitly listed in its table.

## Change and trend analysis

**Direction inferred from these milestones:** Durable workflow substrate → packaged framework integrations → managed deployment and operational controls.

Temporal remains a durable execution foundation, but the practical integration burden has changed. The earlier report left specific agent integrations unestablished; the GA announcement now names supported framework/language combinations and maps model/tool work to recorded Activities. This makes it more plausible to keep Placid’s work semantics while swapping worker frameworks.

Its current trend is delivery and operation of durable agents across existing developer ecosystems, rather than requiring a new agent language. Cloud previews and server releases are different products; a server patch number says nothing about Azure entitlement. The framework integration may prevent replay from issuing a recorded call again, but an external service that performed an effect before an ambiguous timeout can still require idempotency or reconciliation.

## Revision to the earlier assessment

Replace the earlier “specific agent SDK integrations not established” statement. They are now established as vendor-documented GA for named combinations. Do not promote Workflow Streams, Azure or payload-encryption pre-release features merely because adjacent integrations are GA.

## Implication for Placid

Compare reuse through one supported framework integration against Placid’s existing local execution. Define business versioning, effect identity and evidence acceptance above the runtime; do not rebuild durability merely to preserve a custom work model.

## Concrete comparison to run

Use one agent framework supported in the intended language. Crash after a recorded model result, wait for a human, and inject an ambiguous external-write timeout. Measure which replay work is reused and what reconciliation remains application responsibility.

This is a proposed experiment, not an experiment completed by writing this profile.

## Confidence and unresolved evidence

High for cited release facts; moderate for strategic interpretation.

No deployment, operational-cost or failure-recovery benchmark was run. Server language SDKs have independent releases. Customer outcomes in ecosystem announcements are vendor claims, not measured Placid results.

## Primary evidence and date provenance

- **E023** [Temporal platform changelog](https://temporal.io/changelog) — official-release-notes; source publication: not established / rolling entry dates used; retrieved 2026-11-24. Cloud/server/SDK entries distinguished September–November 2026 availability.
- **E024** [Temporal AI framework integrations GA](https://temporal.io/blog/ai-framework-integrations) — official-technical-announcement; source publication: 2026-10-30; retrieved 2026-11-24.  .
- **E026** [Temporal server releases](https://github.com/temporalio/temporal/releases) — official-release-notes; source publication: not established / rolling entry dates used; retrieved 2026-11-24. Server v1.32.2; 6d08582; 2 November.
- **E025** [Temporal production AI ecosystem](https://temporal.io/blog/temporal-ai-partner-ecosystem) — official-announcement; source publication: 2026-11-19; retrieved 2026-11-24.  .

## Earlier mechanism notes — historical

Retained from commit `71d91db` to preserve earlier findings and their citations. Release/maturity statements below describe that earlier review and are superseded by the dated assessment above. Not every earlier source was reopened in this pass.

**Finding:** an execution foundation rather than a complete professional working organisation.

Temporal workflow execution persists progress through recorded history [T1](https://docs.temporal.io/workflow-execution). Workflow definitions have deterministic replay requirements [T2](https://docs.temporal.io/workflow-definition). This supports long-lived procedural coordination without requiring a model to remember what already happened.

**Architectural inference:** nondeterministic model/network work belongs behind recorded effect/activity boundaries; the surrounding workflow can coordinate retry, waiting and recovery. Deterministic replay means consistent reconstruction of workflow decisions from history, not identical new model answers or proof of business correctness.

### Fit and limits

A durable engine does not itself define product responsibilities, architectural principles, a project ontology, acceptance criteria or the completeness of a change-impact graph. Those belong to applications and integrations on top. Durable history also does not make every external side effect exactly once; effect implementations need appropriate idempotency/reconciliation design.

**Placid implication:** consider a Temporal adapter when work spans workers, outages, timers and long human waits. Keep Placid's domain/procedure/acceptance contracts above the engine so its meaning is not reduced to a job queue. A single-user local controller need not inherit a distributed deployment before it has a demonstrated need.

Documentation was reviewed, not a running Temporal deployment or AI integration. Specific agent SDK integrations, pricing, operational cost and migration compatibility were not established. This is a durable-workflow comparator, not a claim that Temporal supplies a ready-made replacement for UiPath, Palantir, Camunda or Placid.


### Primary sources

Verified 24 November 2026. These are documented mechanisms, not hands-on validation. Publication dates not established unless listed in [sources.json](sources.json).

- **T1** [Workflow execution](https://docs.temporal.io/workflow-execution) — Live docs.
- **T2** [Workflow definition](https://docs.temporal.io/workflow-definition) — Live docs.
