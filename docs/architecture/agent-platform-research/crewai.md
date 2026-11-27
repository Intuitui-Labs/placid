---
title: "CrewAI: dated evolution and current assessment"
status: "active"
created: 2026-11-24
updated: 2026-11-24
author: "Naveen"
scribe: "Codex"
tags: [architecture, agent-work, research]
---

# CrewAI

[Main synthesis](../2026-11-24-agent-workflow-platform-comparison.md) · [Dated evidence register](../market-research/dated-evidence.md) · [All sources](../market-research/source-register.md)

Reviewed **24 November 2026**. Scope: Capabilities relevant to governed agent work; this is not a census of every product or patch.

## Current verified position

1.15.45 was published on 24 November 2026 and is present in both the repository and PyPI. November includes experimental conversational sessions, versioned artifacts and PDF output. These releases describe the framework; they do not establish parity with every AMP managed feature.

Evidence: [E027](https://github.com/crewAIInc/crewAI/releases/tag/1.15.36) · [E028](https://github.com/crewAIInc/crewAI/releases/tag/1.15.44) · [E029](https://github.com/crewAIInc/crewAI/releases/tag/1.15.45) · [E030](https://pypi.org/project/crewai/). “Latest” here means the named release lane and sources inspected at this cutoff; service, SDK, hosted and preview versions are not collapsed into one number.

## Dated changes

| Date of event or statement | Version / scope | What changed | Availability / classification | Primary evidence |
|---|---|---|---|---|
| 06 Nov 2026 | 1.15.36 | Adds conversational Agent sessions. | Experimental feature in released framework; capability | [E027](https://github.com/crewAIInc/crewAI/releases/tag/1.15.36) · [E030](https://pypi.org/project/crewai/) |
| 19 Nov 2026 | 1.15.44 | Adds versioned, shareable saved artifacts and updates flow guidance to use them. | Released; capability | [E028](https://github.com/crewAIInc/crewAI/releases/tag/1.15.44) · [E030](https://pypi.org/project/crewai/) |
| 24 Nov 2026 | 1.15.45 | Adds PDF artifact generation; corrects schema handling, authentication and redirect credential behavior. | Released; capability | [E029](https://github.com/crewAIInc/crewAI/releases/tag/1.15.45) · [E030](https://pypi.org/project/crewai/) |

Calendar window: **06 Nov 2026–24 Nov 2026**. Publication dates, event dates, date precision and retrieval dates are separately recorded in the [evidence data](../market-research/dated-evidence.json). An unknown source publication date does not invalidate a release date explicitly listed in its table.

## Change and trend analysis

**Direction inferred from these milestones:** Stateful crews and flows → persistent conversations → versioned deliverables and execution hardening.

The evidence establishes a short November trajectory from execution state toward continuing interaction and usable deliverables. Artifacts now have versions and sharing semantics; that overlaps Placid’s need to hand work between workers and reviewers. The PDF addition is output packaging, whereas schema/authentication fixes address execution integrity. These changes should not be counted as equivalent architectural breakthroughs.

Conversational sessions are still experimental, and artifact versioning is not the same as binding acceptance to the input/dependency versions that produced an artifact. An agent can save a correctly versioned file that answers the wrong requirement. This distinction is where a business obligation model might add value, subject to a direct test.

## Revision to the earlier assessment

The earlier profile was a generic flows summary and omitted the release published today. Replace the implicit roleplay-only framing with an assessment that includes stateful flows, sessions and artifact lifecycle. The evidence window here is eighteen days, so it supports recent direction rather than a multi-year market trend.

## Implication for Placid

Evaluate CrewAI as a worker and artifact producer. Placid should preserve work identity, input versions, output identities and acceptance authority across it, rather than treating every saved file as accepted work.

## Concrete comparison to run

Create two revisions of one deliverable from different input versions, pause for review, then resume after a requirement change. Check whether old artifact approval can be distinguished from current acceptance and whether saving outputs can cause duplicate external effects.

This is a proposed experiment, not an experiment completed by writing this profile.

## Confidence and unresolved evidence

High for cited release facts; moderate for strategic interpretation.

No AMP account, artifact-sharing entitlement or session durability test was performed. Feature release is not independent proof of correctness; experimental status is preserved.

## Primary evidence and date provenance

- **E027** [CrewAI 1.15.36](https://github.com/crewAIInc/crewAI/releases/tag/1.15.36) — official-release-notes; source publication: 2026-11-06; retrieved 2026-11-24. Python framework .
- **E028** [CrewAI 1.15.44](https://github.com/crewAIInc/crewAI/releases/tag/1.15.44) — official-release-notes; source publication: 2026-11-19; retrieved 2026-11-24. Python framework 374c053.
- **E029** [CrewAI 1.15.45](https://github.com/crewAIInc/crewAI/releases/tag/1.15.45) — official-release-notes; source publication: 2026-11-24; retrieved 2026-11-24. Python framework 29311ae.
- **E030** [CrewAI package history](https://pypi.org/project/crewai/) — primary-package-registry; source publication: not established / rolling entry dates used; retrieved 2026-11-24.  1.15.36, 1.15.44 and 1.15.45 upload dates.

## Earlier mechanism notes — historical

Retained from commit `71d91db` to preserve earlier findings and their citations. Release/maturity statements below describe that earlier review and are superseded by the dated assessment above. Not every earlier source was reopened in this pass.

Category: **Developer frameworks**. Research as of **24 November 2026**.

### Documented mechanism

Flows provide typed state, event-driven start/listen/router methods and persisted snapshots. Crews can run inside a surrounding flow; role-based delegation is only part of the framework.

Evidence: [R01: CrewAI Flows](https://docs.crewai.com/v1.15.45/en/concepts/flows).

### Boundaries and unknowns

Persisted state does not establish complete requirements or authoritative procedure knowledge; persistence configuration and recovery behaviour need testing.

### Access and operating cost

Developer SDK and commercial platform; commercial entitlement and total costs not assessed. No price quote or measured workload cost is established here.

### Implication for Placid

**Research interpretation:** Study as a worker/flow adapter, not a novel institution by itself. This is a design assessment, not an implemented integration or procurement recommendation.

### Next question to test

Can a worker resume a persisted flow without duplicating a real external effect?

### Evidence status

Recovered draft findings were checked against the official source pages linked above during consolidation. No account, deployment, security test or benchmark was run. Celonis is announcement-level evidence; other profiles describe documentation or repository mechanisms. Feature availability remains specific to version, hosting and entitlement.
