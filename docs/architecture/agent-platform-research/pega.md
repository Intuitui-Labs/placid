---
title: "Pega: dated evolution and current assessment"
status: "active"
created: 2026-11-24
updated: 2026-11-24
author: "Naveen"
scribe: "Codex"
tags: [architecture, agent-work, research]
---

# Pega

[Main synthesis](../2026-11-24-agent-workflow-platform-comparison.md) · [Dated evidence register](../market-research/dated-evidence.md) · [All sources](../market-research/source-register.md)

Reviewed **24 November 2026**. Scope: Capabilities relevant to governed agent work; this is not a census of every product or patch.

## Current verified position

Infinity 26 GA is explicitly dated 14 July 2026. The official update catalogue lists 26.1.1 on 1 September as the newest 26-line entry, alongside a newer-by-date 25.1.4 maintenance release on 1 October. A later timestamp on an older line does not make that line the new platform generation.

Evidence: [E055](https://www.pega.com/about/news/press-releases/pega-infinity-26-now-available-deliver-predictable-outcomes-predictable) · [E056](https://support.pega.com/installation-and-update-information-pega-products). “Latest” here means the named release lane and sources inspected at this cutoff; service, SDK, hosted and preview versions are not collapsed into one number.

## Dated changes

| Date of event or statement | Version / scope | What changed | Availability / classification | Primary evidence |
|---|---|---|---|---|
| 08 Jun 2026 | MCP / agentic assignments / document agent | Announces agent-to-process access with availability expected in Q3. | Announcement / planned at that date; announcement | [E054](https://www.pega.com/about/news/press-releases/pega-powers-ai-agents-reliably-drive-mission-critical-work) |
| 14 Jul 2026 | Infinity 26 / 26.1.0 | Announces GA, including agent orchestration, Infinity Studio and design/runtime MCP integration with external coding harnesses. | GA announcement; feature entitlement applies; availability | [E055](https://www.pega.com/about/news/press-releases/pega-infinity-26-now-available-deliver-predictable-outcomes-predictable) · [E056](https://support.pega.com/installation-and-update-information-pega-products) |
| 01 Sep 2026 | 26.1.1 | Latest 26-line release listed in the official update catalogue. | Released; maintenance | [E056](https://support.pega.com/installation-and-update-information-pega-products) |
| 01 Oct 2026 | 25.1.4 | Maintenance continues on an older supported line. | Older-line maintenance; not newer major generation; maintenance | [E056](https://support.pega.com/installation-and-update-information-pega-products) |

Calendar window: **08 Jun 2026–01 Oct 2026**. Publication dates, event dates, date precision and retrieval dates are separately recorded in the [evidence data](../market-research/dated-evidence.json). An unknown source publication date does not invalidate a release date explicitly listed in its table.

## Change and trend analysis

**Direction inferred from these milestones:** Governed cases and federation → discoverable agents/workflows → coding-harness integration at design and runtime.

Pega is expanding an established case/work model into a federation layer for agents and into the development tools that create those systems. The June-to-July sequence is a useful evidence transition: planned functionality is followed by an explicit GA announcement rather than assumed to have shipped when first described. The release catalogue then separates active product lines.

The predictable-AI framing emphasizes governing runtime while using AI at design time. That is close to Placid’s deterministic-stations/probabilistic-reasoning distinction. It is still a vendor architecture and commercial claim: the earlier technical training describes a Fabric Control Agent that uses AI reasoning, so the whole platform must not be called deterministic. The stated case-based pricing also does not establish affordability for this user.

## Revision to the earlier assessment

The earlier federation profile omitted Infinity 26’s dated design/runtime MCP and coding-harness integration. Those capabilities weaken any claim that established case platforms cannot work with developers’ chosen coding agents. GA of the suite is not independent evidence that every fabric configuration or third-party connection is ready in every tenant.

## Implication for Placid

Compare portable work ownership and source-of-truth federation with Pega’s model. Placid should explicitly identify the authority for each work state and acceptance decision, and show why its chosen domain and operating scale are better served by the proposed implementation.

## Concrete comparison to run

Inspect a federated assignment whose source state changes during delegation; verify identity mapping, authoritative state refresh and completion reconciliation. Compare a generated application change with the same dependency-change/stale-evidence case used for other platforms.

This is a proposed experiment, not an experiment completed by writing this profile.

## Confidence and unresolved evidence

High for cited release facts; moderate for strategic interpretation.

No Pega deployment or commercial contract reviewed. GA and release dates are verified official statements; token savings, flat-fee economics and outcome guarantees were not measured.

## Primary evidence and date provenance

- **E055** [Pega Infinity 26 availability](https://www.pega.com/about/news/press-releases/pega-infinity-26-now-available-deliver-predictable-outcomes-predictable) — official-announcement; source publication: 2026-07-14; retrieved 2026-11-24.  GA announcement; design/runtime MCP and coding-harness integration.
- **E056** [Pega installation/update release catalogue](https://support.pega.com/installation-and-update-information-pega-products) — official-release-notes; source publication: not established / rolling entry dates used; retrieved 2026-11-24. Infinity 26 / maintained 25 line 26.1.1: 2026-09-01; 25.1.4: 2026-10-01.
- **E054** [Pega agentic/MCP announcement](https://www.pega.com/about/news/press-releases/pega-powers-ai-agents-reliably-drive-mission-critical-work) — official-announcement; source publication: 2026-06-08; retrieved 2026-11-24.  Announced capabilities; Infinity 26 expected Q3.

## Earlier mechanism notes — historical

Retained from commit `71d91db` to preserve earlier findings and their citations. Release/maturity statements below describe that earlier review and are superseded by the dated assessment above. Not every earlier source was reopened in this pass.

Category: **Process and case platforms**. Research as of **24 November 2026**.

### Documented mechanism

Case Fabric federates assignments while source applications retain authoritative state. Agentic Process Fabric registers capabilities and uses a control agent to delegate across agents/workflows, with A2A/MCP integrations.

Evidence: [R11: Pega Agentic Process Fabric](https://academy.pega.com/topic/orchestrating-enterprise-agents-pega-agentic-process-fabric/v1/in/111086); [R12: Pega Case Fabric](https://academy.pega.com/topic/federating-work-pega-case-fabric/v1/in/110131/111086).

### Boundaries and unknowns

The control agent itself uses AI reasoning; orchestration branding does not imply every route is deterministic. Exact installed version prerequisites must be checked.

### Access and operating cost

Enterprise platform and connected application configuration; no personal affordability or pricing validated. No price quote or measured workload cost is established here.

### Implication for Placid

**Research interpretation:** Close precedent for responsibility, next work, federation and source ownership. This is a design assessment, not an implemented integration or procurement recommendation.

### Next question to test

How are identities, authorization and stale state reconciled across connected source systems?

### Evidence status

Recovered draft findings were checked against the official source pages linked above during consolidation. No account, deployment, security test or benchmark was run. Celonis is announcement-level evidence; other profiles describe documentation or repository mechanisms. Feature availability remains specific to version, hosting and entitlement.
