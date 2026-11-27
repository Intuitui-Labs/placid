---
title: "Flowable: dated evolution and current assessment"
status: "active"
created: 2026-11-24
updated: 2026-11-24
author: "Naveen"
scribe: "Codex"
tags: [architecture, agent-work, research]
---

# Flowable

[Main synthesis](../2026-11-24-agent-workflow-platform-comparison.md) · [Dated evidence register](../market-research/dated-evidence.md) · [All sources](../market-research/source-register.md)

Reviewed **24 November 2026**. Scope: Capabilities relevant to governed agent work; this is not a census of every product or patch.

## Current verified position

The production release catalogue lists enterprise components at 2026.1.5.2 (19 November 2026), and open-source Flowable at 8.0.0 (26 February). They are separate product lanes. The latest major enterprise release is 2026.1; statements about 2026.2 removal of Control describe a future transition, not a released 2026.2 product.

Evidence: [E044](https://documentation.flowable.com/latest/admin/release-notes/2026.1.0-release) · [E045](https://documentation.flowable.com/latest/admin/release-notes/latest). “Latest” here means the named release lane and sources inspected at this cutoff; service, SDK, hosted and preview versions are not collapsed into one number.

## Dated changes

| Date of event or statement | Version / scope | What changed | Availability / classification | Primary evidence |
|---|---|---|---|---|
| 16 Dec 2025 | 2025.2.01 / AI Studio | Adds agent tooling, A2A external-agent support and invocation timelines to the modeled case/process environment. | Released enterprise features; capability | [E043](https://documentation.flowable.com/latest/admin/release-notes/2025.2.01-release) |
| 26 Feb 2026 | Open Source 8.0.0 | Current OSS release line identified separately from the enterprise agentic platform. | OSS release; product-boundary | [E045](https://documentation.flowable.com/latest/admin/release-notes/latest) |
| 16 Jul 2026 | 2026.1.0 | Adds guardrailing, MCP operations, asynchronous agent evaluators and Hub as Control successor. | Released enterprise; asynchronous evaluation is not pre-effect prevention; capability | [E044](https://documentation.flowable.com/latest/admin/release-notes/2026.1.0-release) |
| 19 Nov 2026 | 2026.1.5.2 | Current enterprise patch release recorded across platform components. | Released; maintenance | [E045](https://documentation.flowable.com/latest/admin/release-notes/latest) |

Calendar window: **16 Dec 2025–19 Nov 2026**. Publication dates, event dates, date precision and retrieval dates are separately recorded in the [evidence data](../market-research/dated-evidence.json). An unknown source publication date does not invalidate a release date explicitly listed in its table.

## Change and trend analysis

**Direction inferred from these milestones:** AI inside case/process models → governed external agents and evaluation → consolidated operations.

Flowable’s case model is an important precedent for an organization where the available tasks change with the case state. Its release history shows this is being extended with external agents, operational timelines, guardrails and evaluation rather than abandoned for an unconstrained agent loop. The administration shift to Hub also brings the surrounding operational institution into the product comparison.

Prevention and evaluation must remain separate: an asynchronous response evaluator can diagnose quality after a call, while a blocking guardrail must run at the appropriate effect boundary. A case model can govern permitted work without supplying the domain knowledge needed to decide that the model is complete. The dated evidence supports increasing integration and governance, not automatic correctness.

## Revision to the earlier assessment

The earlier profile did not establish versions or chronology. Production, next and staging documentation returned different current patch values during research; only the production catalogue is used for the current-status claim. Enterprise AI capabilities are not attributed to OSS 8.0.0.

## Implication for Placid

Use Flowable as a close comparator for flexible responsibility and next-work semantics, not merely as a BPMN engine. Compare CMMN case applicability and event-driven task availability with Placid’s current fixed stations before deciding whether another workflow representation is needed.

## Concrete comparison to run

Model a case with optional work, prerequisites, a late external event and an agent proposal. Inspect whether tasks become unavailable at the right state and whether post-execution evaluation can accidentally be mistaken for authorization.

This is a proposed experiment, not an experiment completed by writing this profile.

## Confidence and unresolved evidence

High for cited release facts; moderate for strategic interpretation.

No enterprise installation, OSS parity, account entitlement or upgrade was tested. Vendor audit-report availability in release notes is not an independent report reviewed in this study.

## Primary evidence and date provenance

- **E044** [Flowable 2026.1 release notes](https://documentation.flowable.com/latest/admin/release-notes/2026.1.0-release) — official-release-notes; source publication: not established / rolling entry dates used; retrieved 2026-11-24. Enterprise 2026.1 Initial release 2026-07-16; guardrails, MCP, evaluators, Hub.
- **E045** [Flowable current release catalogue](https://documentation.flowable.com/latest/admin/release-notes/latest) — official-release-notes; source publication: not established / rolling entry dates used; retrieved 2026-11-24. Production documentation; not next/staging 2026.1.5.2; 2026-11-19; OSS 8.0.0; 2026-02-26.
- **E043** [Flowable 2025.2 release notes](https://documentation.flowable.com/latest/admin/release-notes/2025.2.01-release) — official-release-notes; source publication: not established / rolling entry dates used; retrieved 2026-11-24. Enterprise 2025.2 Initial release 2025-12-16; AI Studio.

## Earlier mechanism notes — historical

Retained from commit `71d91db` to preserve earlier findings and their citations. Release/maturity statements below describe that earlier review and are superseded by the dated assessment above. Not every earlier source was reopened in this pass.

Category: **Process and case platforms**. Research as of **24 November 2026**.

### Documented mechanism

Combines agent models with BPMN/CMMN/DMN. Case lifecycle determines which plan items are currently available as agent tools.

Evidence: [R07: Flowable AI capabilities](https://documentation.flowable.com/latest/ai/ai-introduction).

### Boundaries and unknowns

Latest enterprise capabilities are not automatically present in every open-source engine or deployment; arbitrary code-obligation discovery not established.

### Access and operating cost

Enterprise documentation; distinguish commercial platform from community engines and verify entitlement. No price quote or measured workload cost is established here.

### Implication for Placid

**Research interpretation:** Very close institutional-process comparator; CMMN is important for flexible work. This is a design assessment, not an implemented integration or procurement recommendation.

### Next question to test

Can a modeled case expose only currently applicable work while preserving evidence and exception authority?

### Evidence status

Recovered draft findings were checked against the official source pages linked above during consolidation. No account, deployment, security test or benchmark was run. Celonis is announcement-level evidence; other profiles describe documentation or repository mechanisms. Feature availability remains specific to version, hosting and entitlement.
