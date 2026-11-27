---
title: "LangChain / LangGraph / Deep Agents: dated evolution and current assessment"
status: "active"
created: 2026-11-24
updated: 2026-11-24
author: "Naveen"
scribe: "Codex"
tags: [architecture, agent-work, research]
---

# LangChain / LangGraph / Deep Agents

[Main synthesis](../2026-11-24-agent-workflow-platform-comparison.md) · [Dated evidence register](../market-research/dated-evidence.md) · [All sources](../market-research/source-register.md)

Reviewed **24 November 2026**. Scope: Capabilities relevant to governed agent work; this is not a census of every product or patch.

## Current verified position

The verified Python package lane is LangChain 1.5.2 (18 November), LangGraph 1.2.24 and Deep Agents 0.7.41 (20 November). SDK, CLI, persistence packages and managed services have independent versions. These numbers do not describe JavaScript packages or all hosted deployments.

Evidence: [E018](https://pypi.org/project/langchain/) · [E019](https://pypi.org/project/langgraph/) · [E021](https://github.com/langchain-ai/deepagents/releases) · [E022](https://pypi.org/project/deepagents/). “Latest” here means the named release lane and sources inspected at this cutoff; service, SDK, hosted and preview versions are not collapsed into one number.

## Dated changes

| Date of event or statement | Version / scope | What changed | Availability / classification | Primary evidence |
|---|---|---|---|---|
| 22 Oct 2025 | LangChain / LangGraph 1.0 | Separates a standard customizable agent loop from a lower-level durable graph runtime; middleware supports intervention. | 1.0 release; capability | [E015](https://www.langchain.com/blog/langchain-langgraph-1dot0) |
| 05 Nov 2026 | LangGraph 1.2.20 | Gives interrupts distinct IDs and introduces strict resume mode rejecting stale interrupt answers. | Released; strict mode must be selected appropriately; capability | [E016](https://github.com/langchain-ai/langgraph/releases/tag/1.2.20) · [E019](https://pypi.org/project/langgraph/) |
| 05 Nov 2026 | Deep Agents 0.7.33 / 0.7.34 | Reports model/subagent refusals and failed compaction; fixes summarization cutoff identity. | Released SDK changes; capability | [E020](https://github.com/langchain-ai/deepagents/blob/main/libs/deepagents/CHANGELOG.md) |
| 18 Nov 2026 | LangChain 1.5.2 | Latest package upload confirmed in the reviewed Python registry. | Published package; maintenance | [E018](https://pypi.org/project/langchain/) |
| 20 Nov 2026 | LangGraph 1.2.24 / Deep Agents 0.7.41 | Repairs message-delta handling; LangGraph handles null checkpoints and Deep Agents adopts its reducer. | Published packages; reliability | [E017](https://github.com/langchain-ai/langgraph/releases/tag/1.2.24) · [E019](https://pypi.org/project/langgraph/) · [E021](https://github.com/langchain-ai/deepagents/releases) · [E022](https://pypi.org/project/deepagents/) |

Calendar window: **22 Oct 2025–20 Nov 2026**. Publication dates, event dates, date precision and retrieval dates are separately recorded in the [evidence data](../market-research/dated-evidence.json). An unknown source publication date does not invalidate a release date explicitly listed in its table.

## Change and trend analysis

**Direction inferred from these milestones:** Stable agent runtime and middleware → explicit resume identity → context and harness failure handling.

The long-term shift is toward a stable runtime plus replaceable harness policy, with recent work on the identities and boundaries that make pause/resume safe. Strict resume directly overlaps an important Placid concern: a human answer can become stale relative to the interruption being answered. Placid should inspect and reuse this behavior rather than assume the underlying framework cannot reject stale work.

Recent refusal, compaction and reducer fixes show that context engineering is executable behavior with failure modes, not merely a larger prompt. Nevertheless, interrupt identity is narrower than business evidence validity: a correctly resumed node can still operate on changed project dependencies unless the application binds those dependencies. The trend supports composing a canonical work model with an existing runtime.

## Revision to the earlier assessment

The previous description of flexible primitives was too generic. Dated strict-resume and harness-recovery work materially narrows the set of mechanisms Placid can claim to add. The 2025 1.0 stability pledge applies to those frameworks; it does not prove every newer Deep Agents package or hosted feature has the same contract.

## Implication for Placid

Keep business obligations and their versions in Placid, but evaluate framework resume identities and failure signals before implementing another interruption protocol. Pin component versions separately and propagate refusal/compaction failure into work readiness.

## Concrete comparison to run

Pause on two interrupts, change the target work version, and submit an earlier response using strict resume. Then test a compaction failure and a worker restart. Distinguish runtime rejection from the additional dependency-aware rejection Placid must own.

This is a proposed experiment, not an experiment completed by writing this profile.

## Confidence and unresolved evidence

High for cited release facts; moderate for strategic interpretation.

Package publication and release descriptions were checked; no installation, interoperability or restart experiment was executed. Model context, checkpoint state and approved evidence remain separate contracts.

## Primary evidence and date provenance

- **E018** [LangChain package history](https://pypi.org/project/langchain/) — primary-package-registry; source publication: not established / rolling entry dates used; retrieved 2026-11-24.  1.5.2; uploaded 2026-11-18.
- **E019** [LangGraph package history](https://pypi.org/project/langgraph/) — primary-package-registry; source publication: not established / rolling entry dates used; retrieved 2026-11-24.  1.2.24; uploaded 2026-11-20.
- **E021** [Deep Agents releases](https://github.com/langchain-ai/deepagents/releases) — official-release-notes; source publication: not established / rolling entry dates used; retrieved 2026-11-24. Separate SDK/CLI/ACP packages SDK 0.7.41; 5568767.
- **E022** [Deep Agents package history](https://pypi.org/project/deepagents/) — primary-package-registry; source publication: not established / rolling entry dates used; retrieved 2026-11-24.  0.7.41; uploaded 2026-11-20.
- **E015** [LangChain / LangGraph 1.0 announcement](https://www.langchain.com/blog/langchain-langgraph-1dot0) — official-announcement; source publication: 2025-10-22; retrieved 2026-11-24.  .
- **E016** [LangGraph 1.2.20 release](https://github.com/langchain-ai/langgraph/releases/tag/1.2.20) — official-release-notes; source publication: 2026-11-05; retrieved 2026-11-24. Python package Strict resume; interrupt IDs.
- **E020** [Deep Agents changelog](https://github.com/langchain-ai/deepagents/blob/main/libs/deepagents/CHANGELOG.md) — official-release-notes; source publication: not established / rolling entry dates used; retrieved 2026-11-24. Python SDK 0.7.33 and 0.7.34; 2026-11-05.
- **E017** [LangGraph 1.2.24 release](https://github.com/langchain-ai/langgraph/releases/tag/1.2.24) — official-release-notes; source publication: 2026-11-20; retrieved 2026-11-24. Python package 58a6e1c.

## Earlier mechanism notes — historical

Retained from commit `71d91db` to preserve earlier findings and their citations. Release/maturity statements below describe that earlier review and are superseded by the dated assessment above. Not every earlier source was reopened in this pass.

**Finding:** not one uniform multi-agent roleplay product. The family includes workflow primitives and a more opinionated agent harness.

LangGraph explicitly distinguishes predetermined workflow paths from agents that choose their process/tools [L1](https://docs.langchain.com/oss/python/langgraph/workflows-agents). Developers can combine ordinary code, model steps and conditional routing; an application need not delegate all sequencing to a model.

Persistence separates thread-scoped graph checkpoints from stores for cross-thread information [L2](https://docs.langchain.com/oss/python/langgraph/persistence). This supplies continuity, not an automatically valid institutional knowledge base. The application determines what facts, rules and responsibilities those records represent.

Interrupts support pause, human review and resume. Documentation warns that side effects before an interrupt must be idempotent because resumption can re-execute node code [L3](https://docs.langchain.com/oss/python/langgraph/interrupts). An approval screen alone is insufficient if an external write has already happened.

Deep Agents adds planning, filesystem-based context, delegation and memory on LangChain/LangGraph [L4](https://docs.langchain.com/oss/python/deepagents/overview). That is a substantive harness with context facilities; it is not by itself a prescribed BA/architecture/QA institution. Managed Deep Agents is labelled **Beta** on the reviewed overview; this should not be generalised to every SDK feature.

### Fit and remaining work

**Research inference:** a flexible substrate for Placid's workers or for implementing its procedural machinery. It can express a deterministic workflow, a dynamic agent, or both. Whether an application behaves like “agents in different hats” depends on the application design, not just its dependency on LangChain.

A checkpoint is not a proof of correct state. A store is not automatically a typed dependency model. A plan generated by a model is not equivalent to a versioned, applicable SOP. The reviewed material does not supply an out-of-the-box, domain-complete professional obligation system for arbitrary brownfield development.

**Placid implication:** keep procedure/knowledge authority independent of a worker's conversation, while using checkpoints, interrupts and context tooling where helpful. Budget-aware routing and inherited obligations must be implemented and measured in the application. Open-source availability does not mean zero hosting, model, integration or maintenance cost. No runtime tests or cost benchmarks were performed in this review.


### Primary sources

Verified 24 November 2026. These are documented mechanisms, not hands-on validation. Publication dates not established unless listed in [sources.json](sources.json).

- **L1** [Workflows and agents](https://docs.langchain.com/oss/python/langgraph/workflows-agents) — Live Python docs.
- **L2** [Persistence](https://docs.langchain.com/oss/python/langgraph/persistence) — Live Python docs.
- **L3** [Interrupts](https://docs.langchain.com/oss/python/langgraph/interrupts) — Live Python docs.
- **L4** [Deep Agents overview](https://docs.langchain.com/oss/python/deepagents/overview) — Live Python docs.
