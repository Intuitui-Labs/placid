---
title: "OpenSpec / Fission AI: dated evolution and current assessment"
status: "active"
created: 2026-11-24
updated: 2026-11-24
author: "Naveen"
scribe: "Codex"
tags: [architecture, agent-work, research]
---

# OpenSpec / Fission AI

[Main synthesis](../2026-11-24-agent-workflow-platform-comparison.md) · [Dated evidence register](../market-research/dated-evidence.md) · [All sources](../market-research/source-register.md)

Reviewed **24 November 2026**. Scope: Capabilities relevant to governed agent work; this is not a census of every product or patch.

## Current verified position

2.1.1 (19 November 2026) is the latest reviewed release, superseding the search-index snapshot that still named 2.0.0. Shared skills, global installation and offline packaged skill delivery are successive changes; the underlying proposal/spec/design/task workflow is explicitly described as unchanged.

Evidence: [E067](https://github.com/Fission-AI/OpenSpec/releases/tag/v2.0.0) · [E068](https://github.com/Fission-AI/OpenSpec/releases) · [E069](https://github.com/Fission-AI/OpenSpec/releases/tag/v2.1.1). “Latest” here means the named release lane and sources inspected at this cutoff; service, SDK, hosted and preview versions are not collapsed into one number.

## Dated changes

| Date of event or statement | Version / scope | What changed | Availability / classification | Primary evidence |
|---|---|---|---|---|
| 11 Nov 2026 | 2.0.0 | Moves to one shared .agents/skills location and removes duplicate /opsx command delivery. | Released; migration affects integrations; breaking-change | [E067](https://github.com/Fission-AI/OpenSpec/releases/tag/v2.0.0) |
| 17 Nov 2026 | 2.1.0 | Adds global skills; installation initially depends on cloning skills from GitHub. | Released; developer-interface | [E068](https://github.com/Fission-AI/OpenSpec/releases) |
| 19 Nov 2026 | 2.1.1 | Bundles skills for offline installation and strengthens archive/strict validation behavior. | Released; workflows unchanged; reliability | [E069](https://github.com/Fission-AI/OpenSpec/releases/tag/v2.1.1) |

Calendar window: **11 Nov 2026–19 Nov 2026**. Publication dates, event dates, date precision and retrieval dates are separately recorded in the [evidence data](../market-research/dated-evidence.json). An unknown source publication date does not invalidate a release date explicitly listed in its table.

## Change and trend analysis

**Direction inferred from these milestones:** Per-agent generated commands → shared skills → reusable/offline delivery and safer spec updates.

The recent trajectory improves distribution and the integrity of existing specification workflows rather than inventing another planning process. Shared skills reduce divergence across coding agents; global/offline delivery reduces repeated setup and network dependence; safer archive handling addresses the risk of losing or corrupting the accepted specification. These details matter for a constrained individual as much as enterprise orchestration features.

This is a credible simpler substitute for parts of Placid. It already provides durable, reviewable change artifacts, and improving validation makes dismissal as “just files” untenable. The distinction to demonstrate is whether Placid’s canonical model adds justified applicability, dependency invalidation and mediated effects beyond what an agent can achieve through the artifact workflow. File-based structure alone neither proves nor disproves those capabilities.

## Revision to the earlier assessment

The earlier profile captured the basic artifact structure but omitted the current migration and integrity work. The indexed 2.0 release result was stale relative to the repository’s 2.1.1 listing; direct release inspection was necessary.

## Implication for Placid

Run OpenSpec as the low-overhead baseline for Placid’s first real work domain. Reuse artifact formats or skills where possible; require measured benefit before adding a new canonical interface that demands extra maintenance.

## Concrete comparison to run

Execute the same shared-dependency change using OpenSpec and Placid. Compare what a fresh worker can discover, what happens to an old approval, and whether archive/validation prevents loss of previously accepted requirements. Include offline setup effort.

This is a proposed experiment, not an experiment completed by writing this profile.

## Confidence and unresolved evidence

High for cited release facts; moderate for strategic interpretation.

No CLI installation, migration or archive test run. The release-date UI displayed month/day; 2026 is tied to the current release sequence and is not a captured full GitHub timestamp. Documentation guardrails do not establish an unbypassable effect boundary.

## Primary evidence and date provenance

- **E067** [OpenSpec 2.0](https://github.com/Fission-AI/OpenSpec/releases/tag/v2.0.0) — official-release-notes; source publication: 2026-11-11; retrieved 2026-11-24.  d12c281; shared skills; slash-command removal.
  Date precision: GitHub displays month/day; year is inferred from the current 2026 release sequence; full timestamp not captured.
- **E068** [OpenSpec release catalogue](https://github.com/Fission-AI/OpenSpec/releases) — official-release-notes; source publication: not established / rolling entry dates used; retrieved 2026-11-24.  2.1.0; 17 November; 8bd4b35.
- **E069** [OpenSpec 2.1.1](https://github.com/Fission-AI/OpenSpec/releases/tag/v2.1.1) — official-release-notes; source publication: 2026-11-19; retrieved 2026-11-24.  0c737dc; offline installation; archive/strict validation fixes.
  Date precision: GitHub displays month/day; year is inferred from the current 2026 release sequence; full timestamp not captured.

## Earlier mechanism notes — historical

Retained from commit `71d91db` to preserve earlier findings and their citations. Release/maturity statements below describe that earlier review and are superseded by the dated assessment above. Not every earlier source was reopened in this pass.

Category: **Software development**. Research as of **24 November 2026**.

### Documented mechanism

Repository-native proposal/spec/design/task artifacts and configurable schemas provide an agreement/workflow layer across coding assistants.

Evidence: [R17: OpenSpec repository](https://github.com/Fission-AI/OpenSpec); [R18: OpenSpec schema](https://github.com/Fission-AI/OpenSpec/blob/main/schemas/spec-driven/schema.yaml).

### Boundaries and unknowns

Artifact structure and skills are valuable; the reviewed schema does not establish an unbypassable effect boundary or complete semantic correctness.

### Access and operating cost

Public CLI/repository; adoption figures and integration economics not measured. No price quote or measured workload cost is established here.

### Implication for Placid

**Research interpretation:** Close low-friction substitute or format adapter; avoid treating all file-based systems as useless. This is a design assessment, not an implemented integration or procurement recommendation.

### Next question to test

Can its artifact schemas be reused while Placid adds version-bound evidence and actual effect controls?

### Evidence status

Recovered draft findings were checked against the official source pages linked above during consolidation. No account, deployment, security test or benchmark was run. Celonis is announcement-level evidence; other profiles describe documentation or repository mechanisms. Feature availability remains specific to version, hosting and entitlement.
