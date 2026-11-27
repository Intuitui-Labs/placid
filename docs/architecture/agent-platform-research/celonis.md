---
title: "Celonis: dated evolution and current assessment"
status: "active"
created: 2026-11-24
updated: 2026-11-24
author: "Naveen"
scribe: "Codex"
tags: [architecture, agent-work, research]
---

# Celonis

[Main synthesis](../2026-11-24-agent-workflow-platform-comparison.md) · [Dated evidence register](../market-research/dated-evidence.md) · [All sources](../market-research/source-register.md)

Reviewed **24 November 2026**. Scope: Capabilities relevant to governed agent work; this is not a census of every product or patch.

## Current verified position

Latest public update found in the reviewed index is 16 November 2026. It still lists Celonis Context Model under Coming Soon, targeted for the end of November. The showcase article uses launch language but supplies no exact publication date. This evidence does not establish Context Model GA as of 24 November.

Evidence: [E057](https://www.celonis.com/news/article/finally-enterprise-ai-gets-the-context-it-needs-to-succeed-celonis-next-2026) · [E058](https://community.celonis.com/product-updates) · [E059](https://community.celonis.com/product-updates/check-out-the-latest-celonis-platform-updates-6906). “Latest” here means the named release lane and sources inspected at this cutoff; service, SDK, hosted and preview versions are not collapsed into one number.

## Dated changes

| Date of event or statement | Version / scope | What changed | Availability / classification | Primary evidence |
|---|---|---|---|---|
| 14 Oct 2026 | New navigation / design announcement | Schedules navigation and a new frontend experience for November without changing underlying data or permissions. | Planned rollout on announcement date; announcement | [E058](https://community.celonis.com/product-updates) |
| 02 Nov 2026 | Platform updates | Documents OAuth migration for app clients, adoption monitoring and modeling/navigation improvements. | Released items distinguished from planned design rollout; capability | [E058](https://community.celonis.com/product-updates) |
| 16 Nov 2026 | Context Model availability notice | Places Context Model in Coming Soon with end-of-November target. | Planned; not proven GA; availability | [E059](https://community.celonis.com/product-updates/check-out-the-latest-celonis-platform-updates-6906) |
| 2026; exact date unknown | 2026 Context Model showcase | Positions process data, business knowledge and decision intelligence as a combined context model. | Announcement; exact event/publication day unknown; announcement | [E057](https://www.celonis.com/news/article/finally-enterprise-ai-gets-the-context-it-needs-to-succeed-celonis-next-2026) |

Calendar window: **14 Oct 2026–16 Nov 2026**. Publication dates, event dates, date precision and retrieval dates are separately recorded in the [evidence data](../market-research/dated-evidence.json). An unknown source publication date does not invalidate a release date explicitly listed in its table.

## Change and trend analysis

**Direction inferred from these milestones:** Operational/process intelligence → broader business context and decision intelligence → staged delivery and UX consolidation.

The strategic direction is unusually close to the user’s concern: an agent needs to understand how the organization works, not just retrieve documents. Celonis explicitly joins process history with business knowledge and decision intelligence. That changes the competitive framing even while the availability evidence remains incomplete.

The longitudinal conclusion is limited but useful: documented operational-intelligence and platform improvements are accompanied by a move toward a richer context product, with a staged delivery notice rather than verified general availability. Observing processes can tell us what happened; obligations and professional procedures also require justified statements about what ought to happen. That distinction remains useful to Placid, but it is an architectural question to test against Celonis rather than proof of an empty category.

## Revision to the earlier assessment

The previous profile correctly labeled announcement evidence but left availability as a generic unknown. There is now dated contrary evidence to a casual “already GA” reading: the official 16 November notice still says Coming Soon. Its boilerplate GA sentence must not be applied to the separately labeled planned releases.

## Implication for Placid

Treat Celonis as a direct strategic comparator for institutional context. Do not adopt a required Context Model integration based on a showcase. Evaluate the actual schema, policy semantics, workflow authority and availability when technical access is available.

## Concrete comparison to run

Ask whether a stated business procedure and an observed process deviation are represented differently, how each is versioned, and what event invalidates an agent’s previous recommendation. Verify actual rollout and API documentation before implementation.

This is a proposed experiment, not an experiment completed by writing this profile.

## Confidence and unresolved evidence

High for the dated planned-release notice; moderate for strategy; insufficient for Context Model GA or implementation contracts.

Public technical documentation for the planned feature was not available through the retrieved link; the docs route exposed too little content. No tenant access or performance test performed. Confidence in the announced direction is moderate; current GA remains unestablished.

## Primary evidence and date provenance

- **E057** [Celonis Context Model showcase article](https://www.celonis.com/news/article/finally-enterprise-ai-gets-the-context-it-needs-to-succeed-celonis-next-2026) — official-announcement; source publication: not established / rolling entry dates used; retrieved 2026-11-24. 2026 event; exact publication date not established .
- **E058** [Celonis public product updates index](https://community.celonis.com/product-updates) — official-release-notes; source publication: not established / rolling entry dates used; retrieved 2026-11-24. Official community product updates 2026-10-14, 2026-11-02, 2026-11-16 entries.
- **E059** [Celonis 16 November product update](https://community.celonis.com/product-updates/check-out-the-latest-celonis-platform-updates-6906) — official-product-update; source publication: 2026-11-16; retrieved 2026-11-24.  Context Model under Coming Soon / end of November; GA applies to released items.

## Earlier mechanism notes — historical

Retained from commit `71d91db` to preserve earlier findings and their citations. Release/maturity statements below describe that earlier review and are superseded by the dated assessment above. Not every earlier source was reopened in this pass.

Category: **Knowledge and policy**. Research as of **24 November 2026**.

### Documented mechanism

Announced Context Model combines process data, business knowledge and decision intelligence on its Process Intelligence Graph.

Evidence: [R13: Celonis Context Model announcement](https://www.celonis.com/news/article/finally-enterprise-ai-gets-the-context-it-needs-to-succeed-celonis-next-2026).

### Boundaries and unknowns

This entry rests on a vendor announcement, not verified technical implementation or universal availability. Observed operations are not a complete statement of what ought to happen.

### Access and operating cost

Enterprise process-intelligence offering; cost, access and integration effort unverified. No price quote or measured workload cost is established here.

### Implication for Placid

**Research interpretation:** Direct challenge to claiming business context or institutional knowledge is an empty market. This is a design assessment, not an implemented integration or procurement recommendation.

### Next question to test

Which announced context features have technical contracts and confirmed availability for the intended account?

### Evidence status

Recovered draft findings were checked against the official source pages linked above during consolidation. No account, deployment, security test or benchmark was run. Celonis is announcement-level evidence; other profiles describe documentation or repository mechanisms. Feature availability remains specific to version, hosting and entitlement.
