---
title: "Dify: dated evolution and current assessment"
status: "active"
created: 2026-11-24
updated: 2026-11-24
author: "Naveen"
scribe: "Codex"
tags: [architecture, agent-work, research]
---

# Dify

[Main synthesis](../2026-11-24-agent-workflow-platform-comparison.md) · [Dated evidence register](../market-research/dated-evidence.md) · [All sources](../market-research/source-register.md)

Reviewed **24 November 2026**. Scope: Capabilities relevant to governed agent work; this is not a census of every product or patch.

## Current verified position

1.20.0 (18 November 2026) is the latest release found in the reviewed repository. New HITL uses reusable recipients, messaging/email delivery and verified forms. OpenTelemetry trace export is added. Optional Agent Knowledge Base from 1.18 remains a separately configured beta integration; release-package availability is not assumed to match cloud rollout.

Evidence: [E035](https://github.com/langgenius/dify/releases/tag/1.18.0) · [E036](https://github.com/langgenius/dify/releases) · [E037](https://github.com/langgenius/dify/releases/tag/1.20.0). “Latest” here means the named release lane and sources inspected at this cutoff; service, SDK, hosted and preview versions are not collapsed into one number.

## Dated changes

| Date of event or statement | Version / scope | What changed | Availability / classification | Primary evidence |
|---|---|---|---|---|
| 23 Oct 2026 | 1.18.0 | Adds agent-selected output routes, portable app packages and nested execution inspection; introduces an opt-in Agent Knowledge Base. | Released; knowledge integration Beta / opt-in; capability | [E035](https://github.com/langgenius/dify/releases/tag/1.18.0) |
| 23 Oct 2026 | 1.18 migration | Composition v2 changes persisted session compatibility; old Agent AskHuman paths are removed while shared Workflow Human Input remains supported. | Breaking lifecycle transition; breaking-change | [E035](https://github.com/langgenius/dify/releases/tag/1.18.0) |
| 04 Nov 2026 | 1.19.0 | Exports nested Workflow Tool execution structure and packages tool dependencies more coherently. | Released; capability | [E036](https://github.com/langgenius/dify/releases) |
| 18 Nov 2026 | 1.20.0 | Adds reusable cross-channel human review and OTel export; updates Langfuse integration after its legacy endpoint retirement. | Released; feature configuration required; capability | [E037](https://github.com/langgenius/dify/releases/tag/1.20.0) |

Calendar dates in the GitHub release listing show day/month; the year is interpreted from the current 2026 release context, not a captured full timestamp.

Calendar window: **23 Oct 2026–18 Nov 2026**. Publication dates, event dates, date precision and retrieval dates are separately recorded in the [evidence data](../market-research/dated-evidence.json). An unknown source publication date does not invalidate a release date explicitly listed in its table.

## Change and trend analysis

**Direction inferred from these milestones:** Visual app builder → composable agent/workflow applications → operational review and nested observability.

The product is converging on composable work with operational review, not just isolated prompt nodes. App packages, nested execution graphs and workflow-level human decisions reduce the amount of custom infrastructure needed to move work between apps and participants. The review-delivery system supplies identity and routing concerns absent from a simple pause node.

Migration is the critical counterpoint. Old agent forms can stop resuming after a protocol transition; newly converted snapshots are not readable by older runtimes. Durable-looking state is only useful if deployment upgrades preserve a valid continuation path. That is a concrete challenge to Placid’s own promise of resumable work: versioned work must include compatible executors and migrations, not just an artifact hash.

## Revision to the earlier assessment

The earlier profile reduced Dify to a Human Input node. The newer releases add output routing, portable composed apps, knowledge integration, nested execution and authenticated review delivery. Their deployment requirements and limitations belong in the comparison, rather than being omitted as generic unknowns.

## Implication for Placid

Use Dify as a reference for packaging and human-review UX, and consider an adapter where visual workflows are useful. Placid should own explicit continuation compatibility and invalidation rules if it promises longer-lived institutional memory.

## Concrete comparison to run

Pause nested work before a human decision, then perform a supported version upgrade. Verify the original approval identity, deadline, task version and continuation path; export/import a composed app and inspect whether referenced resources preserve their meaning.

This is a proposed experiment, not an experiment completed by writing this profile.

## Confidence and unresolved evidence

High for cited release facts; moderate for strategic interpretation.

No upgrade or self-hosted/cloud parity test was performed. KnowledgeFS is optional and has separate services and setup requirements. Trace totals can have scope limitations; traces do not establish semantic acceptance.

## Primary evidence and date provenance

- **E035** [Dify 1.18.0](https://github.com/langgenius/dify/releases/tag/1.18.0) — official-release-notes; source publication: 2026-10-23; retrieved 2026-11-24.  Agent routing, app packages, composition v2 migration.
- **E036** [Dify release history](https://github.com/langgenius/dify/releases) — official-release-notes; source publication: not established / rolling entry dates used; retrieved 2026-11-24.  1.19.0; 4 November; nested tracing.
- **E037** [Dify 1.20.0](https://github.com/langgenius/dify/releases/tag/1.20.0) — official-release-notes; source publication: 2026-11-18; retrieved 2026-11-24.  New HITL; OTel; configuration and migration requirements.

## Earlier mechanism notes — historical

Retained from commit `71d91db` to preserve earlier findings and their citations. Release/maturity statements below describe that earlier review and are superseded by the dated assessment above. Not every earlier source was reopened in this pass.

Category: **Workflow and integration**. Research as of **24 November 2026**.

### Documented mechanism

Visual workflow node pauses execution for a form and routes onward from predefined human decisions. The node palette combines model, code, branching and knowledge retrieval.

Evidence: [R05: Dify Human Input node](https://docs.dify.ai/en/cloud/use-dify/nodes/human-input).

### Boundaries and unknowns

A human node and retrieval system do not automatically encode professional responsibilities or shared dependency obligations. Cloud documentation does not prove identical self-managed availability.

### Access and operating cost

Application platform; hosting, provider usage and feature entitlements need separate validation. No price quote or measured workload cost is established here.

### Implication for Placid

**Research interpretation:** Useful low-friction workflow UX reference; compare before building another canvas. This is a design assessment, not an implemented integration or procurement recommendation.

### Next question to test

Which Human Input capabilities are available in the intended self-managed deployment, and what survives restart?

### Evidence status

Recovered draft findings were checked against the official source pages linked above during consolidation. No account, deployment, security test or benchmark was run. Celonis is announcement-level evidence; other profiles describe documentation or repository mechanisms. Feature availability remains specific to version, hosting and entitlement.
