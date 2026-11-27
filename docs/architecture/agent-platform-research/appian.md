---
title: "Appian: dated evolution and current assessment"
status: "active"
created: 2026-11-24
updated: 2026-11-24
author: "Naveen"
scribe: "Codex"
tags: [architecture, agent-work, research]
---

# Appian

[Main synthesis](../2026-11-24-agent-workflow-platform-comparison.md) · [Dated evidence register](../market-research/dated-evidence.md) · [All sources](../market-research/source-register.md)

Reviewed **24 November 2026**. Scope: Capabilities relevant to governed agent work; this is not a census of every product or patch.

## Current verified position

26.10 is the latest cloud release verified here, dated 30 October 2026 in the official support table. Self-managed upgrades are quarterly (.3/.6/.9/.12), so 26.9 (25 September) remains the latest verified self-managed release. The 26.9 page’s latest-version link returned the same page; following that link alone would have missed 26.10.

Evidence: [E051](https://docs.appian.com/suite/help/26.10/Appian_Release_Notes.html) · [E052](https://docs.appian.com/suite/help/26.10/cloud-support.html) · [E053](https://docs.appian.com/suite/help/26.10/self-managed-support.html). “Latest” here means the named release lane and sources inspected at this cutoff; service, SDK, hosted and preview versions are not collapsed into one number.

## Dated changes

| Date of event or statement | Version / scope | What changed | Availability / classification | Primary evidence |
|---|---|---|---|---|
| 26 Jun 2026 | 26.6 | Release baseline for Composer’s Build-view application development, identified retrospectively in later notes. | Release date and feature reference independently linked; capability | [E050](https://docs.appian.com/suite/help/26.9/Appian_Release_Notes.html) · [E053](https://docs.appian.com/suite/help/26.10/self-managed-support.html) |
| 25 Sep 2026 | 26.9 | Adds tool-result filtering, richer run inspection and selected cloud-agnostic self-managed AI capabilities; carries 26.8 process-agent setup improvements. | Released; capability-specific deployment scope; capability | [E050](https://docs.appian.com/suite/help/26.9/Appian_Release_Notes.html) · [E052](https://docs.appian.com/suite/help/26.10/cloud-support.html) · [E053](https://docs.appian.com/suite/help/26.10/self-managed-support.html) |
| 30 Oct 2026 | 26.10 | Adds Agent Registry with ownership/tools/health, Agentic RPA and explicit publishing of data for analytics/AI. | Cloud release; not universal self-managed parity; capability | [E051](https://docs.appian.com/suite/help/26.10/Appian_Release_Notes.html) · [E052](https://docs.appian.com/suite/help/26.10/cloud-support.html) |

Calendar window: **26 Jun 2026–30 Oct 2026**. Publication dates, event dates, date precision and retrieval dates are separately recorded in the [evidence data](../market-research/dated-evidence.json). An unknown source publication date does not invalidate a release date explicitly listed in its table.

## Change and trend analysis

**Direction inferred from these milestones:** Agent process tasks → governed application development and context management → cross-application agent discovery.

The progression ties agents to the broader application estate. Composer already plans changes and accounts for object dependencies; later releases improve context filtering and inspection, then add a registry for discovering agents across applications. That overlaps Placid’s proposed navigation, ownership and operational visibility. The 26.10 record-publication setting also shows that exposing data to AI is an explicit governance action.

Agentic RPA expands what an agent can do on screens, while registry metrics describe how agents operate. Neither proves that a generated change is semantically complete. Appian’s dependency-aware generation is nevertheless a direct precedent that the earlier comparison missed; it cannot be dismissed as a typed Execute AI Agent node.

## Revision to the earlier assessment

Replace the 26.9-only snapshot and process-node-only assessment. Distinguish the 26.10 cloud release from the 26.9 self-managed line. Selected self-managed AI in 26.9 is not evidence that every AI agent or registry feature runs offline.

## Implication for Placid

Treat Appian as a serious application-lifecycle substitute and compare Placid’s intended responsibility/dependency model against Composer plus Registry. The accessible work model and evidence semantics must be demonstrated at the chosen deployment scale.

## Concrete comparison to run

Follow one change from story and generated tasks to object dependencies, diff review and agent run. Change a shared dependency and inspect whether prior acceptance is invalidated. Compare cloud and self-managed availability before making an implementation choice.

This is a proposed experiment, not an experiment completed by writing this profile.

## Confidence and unresolved evidence

High for cited release facts; moderate for strategic interpretation.

No account, license tier, hotfix installation or dependency-invalidation experiment tested. Official release dates are verified; broad correctness and enterprise reliability language remains vendor positioning.

## Primary evidence and date provenance

- **E051** [Appian 26.10 release notes](https://docs.appian.com/suite/help/26.10/Appian_Release_Notes.html) — official-release-notes; source publication: not established / rolling entry dates used; retrieved 2026-11-24. 26.10 cloud release Agent Registry, Agentic RPA, MCP data publishing, Composer.
- **E052** [Appian cloud release dates](https://docs.appian.com/suite/help/26.10/cloud-support.html) — official-release-notes; source publication: not established / rolling entry dates used; retrieved 2026-11-24. Cloud support 26.10: 2026-10-30; 26.9: 2026-09-25.
- **E053** [Appian self-managed release/support policy](https://docs.appian.com/suite/help/26.10/self-managed-support.html) — official-release-notes; source publication: not established / rolling entry dates used; retrieved 2026-11-24. Quarterly self-managed releases 26.6: 2026-06-26; 26.9: 2026-09-25.
- **E050** [Appian 26.9 release notes](https://docs.appian.com/suite/help/26.9/Appian_Release_Notes.html) — official-release-notes; source publication: not established / rolling entry dates used; retrieved 2026-11-24. Includes 26.7–26.9 features Agent outputs, prompt caching, Composer, selected self-managed AI.

## Earlier mechanism notes — historical

Retained from commit `71d91db` to preserve earlier findings and their citations. Release/maturity statements below describe that earlier review and are superseded by the dated assessment above. Not every earlier source was reopened in this pass.

Category: **Process and case platforms**. Research as of **24 November 2026**.

### Documented mechanism

Process models invoke Execute AI Agent with typed inputs and outputs including success, error, summary, run ID and consumed AI actions.

Evidence: [R10: Appian agents in a process](https://docs.appian.com/suite/help/26.9/use-agents-in-a-process.html).

### Boundaries and unknowns

Structured receipts are useful but do not establish correct reasoning. The page identifies advanced/premium tiers and usage limits.

### Access and operating cost

Commercial process platform with capability tiers; not a verified low-cost personal option. No price quote or measured workload cost is established here.

### Implication for Placid

**Research interpretation:** Useful process-to-agent contract reference. This is a design assessment, not an implemented integration or procurement recommendation.

### Next question to test

Can a failed or stale agent result prevent downstream process acceptance?

### Evidence status

Recovered draft findings were checked against the official source pages linked above during consolidation. No account, deployment, security test or benchmark was run. Celonis is announcement-level evidence; other profiles describe documentation or repository mechanisms. Feature availability remains specific to version, hosting and entitlement.
