---
title: "Restate: dated evolution and current assessment"
status: "active"
created: 2026-11-24
updated: 2026-11-24
author: "Naveen"
scribe: "Codex"
tags: [architecture, agent-work, research]
---

# Restate

[Main synthesis](../2026-11-24-agent-workflow-platform-comparison.md) · [Dated evidence register](../market-research/dated-evidence.md) · [All sources](../market-research/source-register.md)

Reviewed **24 November 2026**. Scope: Capabilities relevant to governed agent work; this is not a census of every product or patch.

## Current verified position

The reviewed server list reaches v1.8.1-hotfix.3 on 20 November 2026; this is identified as a hotfix artifact, not silently renamed 1.8.2 or universal GA. The most recent relevant Cloud announcement found is built-in webhooks on 17 November. Server, SDK and Cloud features have different release identities.

Evidence: [E041](https://restate.dev/blog/webhooks) · [E042](https://github.com/restatedev/restate/releases). “Latest” here means the named release lane and sources inspected at this cutoff; service, SDK, hosted and preview versions are not collapsed into one number.

## Dated changes

| Date of event or statement | Version / scope | What changed | Availability / classification | Primary evidence |
|---|---|---|---|---|
| 07 Jul 2026 | 1.7 | Introduces Virtual Queues and flow-control primitives, with opt-in/fresh-cluster restrictions at that stage. | Released; initial feature restrictions; capability | [E038](https://restate.dev/blog/announcing-restate-1-7) · [E039](https://restate.dev/blog/announcing-restate-1-8) |
| 15 Oct 2026 | 1.8 | Enables virtual-queue scheduling by default and adds visibility into waiting invocations. | Released; capability | [E039](https://restate.dev/blog/announcing-restate-1-8) |
| 03 Nov 2026 | TypeScript durable coroutines | Documents concurrent routines inside durable functions with recovery semantics. | Technical announcement; SDK-specific; capability | [E040](https://restate.dev/blog/durable_coroutines) |
| 17 Nov 2026 | Cloud webhooks | GitHub/Linear and other events can start handlers through managed durable ingress. | Cloud feature announcement; capability | [E041](https://restate.dev/blog/webhooks) |
| 20 Nov 2026 | 1.8.1-hotfix.3 | Latest server artifact seen in the release list. | Hotfix artifact; maintenance | [E042](https://github.com/restatedev/restate/releases) |

Calendar window: **07 Jul 2026–20 Nov 2026**. Publication dates, event dates, date precision and retrieval dates are separately recorded in the [evidence data](../market-research/dated-evidence.json). An unknown source publication date does not invalidate a release date explicitly listed in its table.

## Change and trend analysis

**Direction inferred from these milestones:** Durable calls → capacity-aware scheduling → lower-friction concurrent agents and event-driven initiation.

The progression addresses the work surrounding durability: how capacity is shared, why execution waits, how concurrent agent routines recover and how external events initiate work. This reduces the amount of queue and webhook plumbing an application needs to assemble. It is a more practical comparison with Temporal than comparing a single checkpoint feature.

The shift from opt-in virtual queues to default scheduling is operationally material: it changes how load and fairness are controlled. A webhook can trigger work reliably without understanding its business legitimacy. Placid still needs to decide whether an event creates a new responsibility, updates an existing case or should be rejected as a stale duplicate.

## Revision to the earlier assessment

The earlier profile described recorded routing but omitted July–November scheduler, concurrency and ingress changes. No vendor performance or cost advantage is accepted from the blog title; those require a representative benchmark.

## Implication for Placid

Compare Restate and Temporal on the same long-lived work and failure scenario. Keep Placid’s event-to-obligation interpretation above the runtime. Avoid building a queue scheduler before testing whether this existing substrate meets the workload.

## Concrete comparison to run

Feed duplicate and out-of-order repository events, limit concurrent workers, crash during a specialist call and inspect pending work. Compare queue visibility, recovery behavior and adapter complexity under an equal workload.

This is a proposed experiment, not an experiment completed by writing this profile.

## Confidence and unresolved evidence

High for cited release facts; moderate for strategic interpretation.

No runtime benchmark or reliability test was executed. A Cloud webhook feature does not establish identical self-hosted ingress. Latest artifact ordering and release labels are preserved without an invented stability designation.

## Primary evidence and date provenance

- **E041** [Restate Cloud webhooks](https://restate.dev/blog/webhooks) — official-technical-announcement; source publication: 2026-11-17; retrieved 2026-11-24.  .
- **E042** [Restate server releases](https://github.com/restatedev/restate/releases) — official-release-notes; source publication: not established / rolling entry dates used; retrieved 2026-11-24. 1.8.x / maintenance lines v1.8.1-hotfix.3; 20 November; bc55288.
- **E038** [Restate 1.7](https://restate.dev/blog/announcing-restate-1-7) — official-technical-announcement; source publication: 2026-07-07; retrieved 2026-11-24.  .
- **E039** [Restate 1.8](https://restate.dev/blog/announcing-restate-1-8) — official-technical-announcement; source publication: 2026-10-15; retrieved 2026-11-24.  .
- **E040** [Restate durable coroutines](https://restate.dev/blog/durable_coroutines) — official-technical-announcement; source publication: 2026-11-03; retrieved 2026-11-24.  .

## Earlier mechanism notes — historical

Retained from commit `71d91db` to preserve earlier findings and their citations. Release/maturity statements below describe that earlier review and are superseded by the dated assessment above. Not every earlier source was reopened in this pass.

Category: **Durable execution**. Research as of **24 November 2026**.

### Documented mechanism

Routing choices, calls and results are journaled so recovery can continue after a recorded agent choice without asking the model to choose again.

Evidence: [R06: Restate multi-agent orchestration](https://docs.restate.dev/ai/patterns/multi-agent).

### Boundaries and unknowns

Durability is not semantic correctness or universal exactly-once external effects; an integration needs effect/idempotency design.

### Access and operating cost

Developer infrastructure; deployment and license economics not assessed. No price quote or measured workload cost is established here.

### Implication for Placid

**Research interpretation:** Potential durable backend; compare with Temporal against actual local-to-remote needs. This is a design assessment, not an implemented integration or procurement recommendation.

### Next question to test

How are irreversible effects reconciled after an ambiguous timeout?

### Evidence status

Recovered draft findings were checked against the official source pages linked above during consolidation. No account, deployment, security test or benchmark was run. Celonis is announcement-level evidence; other profiles describe documentation or repository mechanisms. Feature availability remains specific to version, hosting and entitlement.
