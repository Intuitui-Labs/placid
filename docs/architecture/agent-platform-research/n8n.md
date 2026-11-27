---
title: "n8n: dated evolution and current assessment"
status: "active"
created: 2026-11-24
updated: 2026-11-24
author: "Naveen"
scribe: "Codex"
tags: [architecture, agent-work, research]
---

# n8n

[Main synthesis](../2026-11-24-agent-workflow-platform-comparison.md) · [Dated evidence register](../market-research/dated-evidence.md) · [All sources](../market-research/source-register.md)

Reviewed **24 November 2026**. Scope: Capabilities relevant to governed agent work; this is not a census of every product or patch.

## Current verified position

The repository marks 2.48.8 (23 November) as Latest/stable. A separately inspected 3.3.0 release dated 17 November is explicitly Pre-release, although the docs changelog says its features were released in 3.3. Both facts are recorded; 3.3 is not treated as universally stable.

Evidence: [E032](https://github.com/n8n-io/n8n-docs/blob/main/docs/changelog/README.md) · [E033](https://github.com/n8n-io/n8n/releases) · [E034](https://github.com/n8n-io/n8n/releases/tag/n8n@3.3.0). “Latest” here means the named release lane and sources inspected at this cutoff; service, SDK, hosted and preview versions are not collapsed into one number.

## Dated changes

| Date of event or statement | Version / scope | What changed | Availability / classification | Primary evidence |
|---|---|---|---|---|
| 08 Dec 2025 | 2.0 announcement | Introduces isolated task-runner defaults and separates saving edits from publishing the live workflow. | Beta on announcement date; stable date only scheduled in that article; capability | [E031](https://blog.n8n.io/introducing-n8n-2-0/) |
| 13 Oct 2026 | 2.44 node type policies | Documents instance/project allow/deny/delegate rules checked across authoring, execution, imports and agent tool use. | Released in documentation; plan availability requires checking; capability | [E032](https://github.com/n8n-io/n8n-docs/blob/main/docs/changelog/README.md) |
| 17 Nov 2026 | 3.3 agent archive/restore | Preserves agent configuration, versions, sessions and memory during archiving; stops publishing/schedules. | Documented feature; 3.3.0 tagged Pre-release; capability | [E032](https://github.com/n8n-io/n8n-docs/blob/main/docs/changelog/README.md) · [E034](https://github.com/n8n-io/n8n/releases/tag/n8n@3.3.0) |
| 23 Nov 2026 | 2.48.8 stable | Latest stable release remains in a different lane from the 3.x feature documentation. | Stable / Latest repository label; release-channel | [E033](https://github.com/n8n-io/n8n/releases) |

Calendar window: **08 Dec 2025–23 Nov 2026**. Publication dates, event dates, date precision and retrieval dates are separately recorded in the [evidence data](../market-research/dated-evidence.json). An unknown source publication date does not invalidate a release date explicitly listed in its table.

## Change and trend analysis

**Direction inferred from these milestones:** Secure workflow releases → hierarchical execution policies → versioned agent lifecycle and recoverable resources.

The trajectory is not only more connectors. Version 2 separates editing from production, policies govern what can run, and 3.x documentation treats agents as persistent resources with lifecycle and dependencies. This moves n8n toward an operational institution around automation, directly relevant to Placid’s tool and responsibility boundaries.

The stable/pre-release distinction resolves the apparent contradiction rather than choosing whichever version number is largest. The source also distinguishes archiving from deleting: retained state does not mean an agent may keep acting. That is a useful design pattern for suspension and revoked responsibility. Policy coverage is vendor-documented for named n8n paths, not proof that every external effect is mediated.

## Revision to the earlier assessment

The earlier selected-tool approval description understated platform-wide node policies and agent lifecycle. The dated correction is also methodological: docs release wording alone is insufficient to claim stable availability. Historical statements about 1.x support in the 2025 announcement are not applied to 2026 maintenance releases.

## Implication for Placid

Evaluate n8n as both an integration adapter and a simpler alternative to parts of Placid. Keep stable channel, entitlement and dependency behavior explicit. Adopt the distinction between editing work, publishing executable work and suspending a worker.

## Concrete comparison to run

Try a project policy deny through editor, CLI import and agent tool invocation; archive an agent used by another agent; change a workflow without publishing it. Inspect actual audit events and which active references fail safely.

This is a proposed experiment, not an experiment completed by writing this profile.

## Confidence and unresolved evidence

High for cited release facts; moderate for strategic interpretation.

No instance or plan was inspected. The reviewed changelog is a mutable main-branch source; stable and pre-release behavior must be verified on a pinned installation. Fair-code licensing is not assumed to grant unrestricted use.

## Primary evidence and date provenance

- **E032** [n8n product changelog source](https://github.com/n8n-io/n8n-docs/blob/main/docs/changelog/README.md) — official-release-notes; source publication: not established / rolling entry dates used; retrieved 2026-11-24. Main docs source; 2.x and 3.x entries 13 October node policies; 17 November archive/restore.
- **E033** [n8n repository releases](https://github.com/n8n-io/n8n/releases) — official-release-notes; source publication: not established / rolling entry dates used; retrieved 2026-11-24. Stable and beta release lanes stable / latest 2.48.8; 2026-11-23.
- **E034** [n8n 3.3.0 release](https://github.com/n8n-io/n8n/releases/tag/n8n@3.3.0) — official-release-notes; source publication: 2026-11-17; retrieved 2026-11-24. Pre-release Pre-release label; dated release heading.
- **E031** [n8n 2.0 announcement](https://blog.n8n.io/introducing-n8n-2-0/) — official-announcement; source publication: 2025-12-08; retrieved 2026-11-24.  Beta announcement; secure execution and Save/Publish separation.

## Earlier mechanism notes — historical

Retained from commit `71d91db` to preserve earlier findings and their citations. Release/maturity statements below describe that earlier review and are superseded by the dated assessment above. Not every earlier source was reopened in this pass.

Category: **Workflow and integration**. Research as of **24 November 2026**.

### Documented mechanism

Workflow can pause before a selected AI tool call; approval executes the proposed parameters, denial cancels it. Supplies a practical integration surface around agent work.

Evidence: [R02: n8n human review for tools](https://docs.n8n.io/build/integrate-ai/ai-examples/human-in-the-loop-for-tools.md); [R03: n8n press facts](https://n8n.io/press/).

### Boundaries and unknowns

Selective review covers configured tool paths, not arbitrary effects or completeness of reasoning.

### Access and operating cost

Fair-code Sustainable Use License with source available; cloud/self-managed options require plan/license review, not a blanket unrestricted-open-source assumption. No price quote or measured workload cost is established here.

### Implication for Placid

**Research interpretation:** High integration relevance for existing SaaS tools; evaluate as an adapter. This is a design assessment, not an implemented integration or procurement recommendation.

### Next question to test

Can approval be bound to the exact work version and parameters, and can alternate write paths bypass it?

### Evidence status

Recovered draft findings were checked against the official source pages linked above during consolidation. No account, deployment, security test or benchmark was run. Celonis is announcement-level evidence; other profiles describe documentation or repository mechanisms. Feature availability remains specific to version, hosting and entitlement.
