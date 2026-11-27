---
title: "Open Policy Agent: dated evolution and current assessment"
status: "active"
created: 2026-11-24
updated: 2026-11-24
author: "Naveen"
scribe: "Codex"
tags: [architecture, agent-work, research]
---

# Open Policy Agent

[Main synthesis](../2026-11-24-agent-workflow-platform-comparison.md) · [Dated evidence register](../market-research/dated-evidence.md) · [All sources](../market-research/source-register.md)

Reviewed **24 November 2026**. Scope: Capabilities relevant to governed agent work; this is not a census of every product or patch.

## Current verified position

The reviewed repository identifies v1.22.4 (12 November 2026) as latest. Java Wasm 2.1.0 is a separate integration described on 5 November. Current agent-tool documentation makes OPA the decision point and the harness the enforcement point; the date that guide was introduced was not established.

Evidence: [E061](https://www.openpolicyagent.org/blog/opa-java-wasm-new-home) · [E062](https://github.com/open-policy-agent/opa/releases/tag/v1.22.4) · [E063](https://www.openpolicyagent.org/docs/agent-tool-calling). “Latest” here means the named release lane and sources inspected at this cutoff; service, SDK, hosted and preview versions are not collapsed into one number.

## Dated changes

| Date of event or statement | Version / scope | What changed | Availability / classification | Primary evidence |
|---|---|---|---|---|
| 20 Dec 2024 | OPA 1.0 | Makes modern Rego syntax and stricter consistency defaults part of the stable language contract. | 1.0 announcement; capability | [E060](https://www.openpolicyagent.org/blog) |
| 05 Nov 2026 | Java Wasm 2.1.0 | Moves the Java integration under OPA with new coordinates/runtime and in-process policy evaluation. | Published integration; separate version from core; capability | [E061](https://www.openpolicyagent.org/blog/opa-java-wasm-new-home) |
| 12 Nov 2026 | Core 1.22.4 | Patches a Go HTTP server vulnerability. | Released maintenance/security fix; security | [E062](https://github.com/open-policy-agent/opa/releases/tag/v1.22.4) |

Calendar window: **20 Dec 2024–12 Nov 2026**. Publication dates, event dates, date precision and retrieval dates are separately recorded in the [evidence data](../market-research/dated-evidence.json). An unknown source publication date does not invalidate a release date explicitly listed in its table.

## Change and trend analysis

**Direction inferred from these milestones:** Consistent policy language → broader embedded evaluation → maintained policy boundary for agent tool calls.

OPA’s trajectory is continuity and portability of policy evaluation, not transformation into a complete agent office. The 1.0 language defaults reduce inconsistency; the Java integration makes embedding the same policy model easier; the latest core patch is maintenance, not a new reasoning capability. Agent-tool use is a contemporary application of an established separation of decision and enforcement.

That separation is decisive for Placid. A model request can be judged by policy, but the process with filesystem/network authority must obey the result. Adding an OPA dependency would not fix Placid’s unrestricted local bypass boundary by itself. Policy validity also depends on correct facts: an allow decision over stale or forged work metadata can be perfectly evaluated and still wrong for the current case.

## Revision to the earlier assessment

The earlier profile had the correct architectural warning but no dated evolution. This pass avoids claiming that an undated agent-tool guide is a newly released 2026 feature. Java integration versions and Workato’s unrelated on-prem “OPA” are kept distinct.

## Implication for Placid

Reuse a mature policy engine where policies need portable evaluation; keep enforcement in the actual effect path and bind inputs to canonical work and target versions. Do not build a custom policy language merely to rename roles.

## Concrete comparison to run

Deny one tool effect using canonical inputs, then attempt it through an alternate CLI/filesystem path. Repeat with a stale policy bundle and stale work metadata. Record which boundary truly prevents the action and which only records a denial.

This is a proposed experiment, not an experiment completed by writing this profile.

## Confidence and unresolved evidence

High for cited release facts; moderate for strategic interpretation.

No policy integration or bypass test executed in this research. The security release is evidence of maintenance, not a claim that every deployment is secure. The agent-tool guide’s publication date remains unknown.

## Primary evidence and date provenance

- **E061** [OPA Java Wasm project move](https://www.openpolicyagent.org/blog/opa-java-wasm-new-home) — official-technical-announcement; source publication: 2026-11-05; retrieved 2026-11-24.  .
- **E062** [OPA 1.22.4 security release](https://github.com/open-policy-agent/opa/releases/tag/v1.22.4) — official-release-notes; source publication: 2026-11-12; retrieved 2026-11-24. Core OPA ba39415; Go HTTP server fix.
  Date precision: GitHub displays month/day; year is inferred from the current 2026 release sequence; full timestamp not captured.
- **E063** [OPA agent tool calling](https://www.openpolicyagent.org/docs/agent-tool-calling) — official-technical-docs; source publication: not established / rolling entry dates used; retrieved 2026-11-24.  Harness PEP versus OPA PDP; date of feature introduction unknown.
- **E060** [OPA 1.0 announcement / dated blog](https://www.openpolicyagent.org/blog) — official-announcement; source publication: not established / rolling entry dates used; retrieved 2026-11-24.  Announcing OPA 1.0; 2024-12-20.

## Earlier mechanism notes — historical

Retained from commit `71d91db` to preserve earlier findings and their citations. Release/maturity statements below describe that earlier review and are superseded by the dated assessment above. Not every earlier source was reopened in this pass.

Category: **Knowledge and policy**. Research as of **24 November 2026**.

### Documented mechanism

Policy-as-code evaluates tool requests before execution; the harness is the enforcement point. Bundles update policy and decision logs record input/result.

Evidence: [R14: OPA overview](https://www.openpolicyagent.org/docs); [R15: OPA agent tool calling](https://www.openpolicyagent.org/docs/agent-tool-calling).

### Boundaries and unknowns

A decision service does not enforce itself: every relevant tool/effect path must actually ask and honour the decision. Policies must be authored and tested.

### Access and operating cost

Open-source policy engine; integration and operations still cost effort. No price quote or measured workload cost is established here.

### Implication for Placid

**Research interpretation:** High reuse relevance for effect permissions; do not rebuild a policy language unnecessarily. This is a design assessment, not an implemented integration or procurement recommendation.

### Next question to test

Where will the enforcement point live, and can any relevant tool or filesystem effect bypass it?

### Evidence status

Recovered draft findings were checked against the official source pages linked above during consolidation. No account, deployment, security test or benchmark was run. Celonis is announcement-level evidence; other profiles describe documentation or repository mechanisms. Feature availability remains specific to version, hosting and entitlement.
