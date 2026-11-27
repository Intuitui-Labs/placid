---
title: "Zep / Graphiti: dated evolution and current assessment"
status: "active"
created: 2026-11-24
updated: 2026-11-24
author: "Naveen"
scribe: "Codex"
tags: [architecture, agent-work, research]
---

# Zep / Graphiti

[Main synthesis](../2026-11-24-agent-workflow-platform-comparison.md) · [Dated evidence register](../market-research/dated-evidence.md) · [All sources](../market-research/source-register.md)

Reviewed **24 November 2026**. Scope: Capabilities relevant to governed agent work; this is not a census of every product or patch.

## Current verified position

Managed Zep’s v4 changelog reaches 18 November 2026, with a pending-rollout caveat. Graphiti core 0.32.0 is published on PyPI on 23 November; reference MCP server 1.1.4 has a separate 23 November release. They must not be treated as identical products or versions.

Evidence: [E064](https://help.getzep.com/v4/changelog) · [E065](https://github.com/getzep/graphiti/releases) · [E066](https://pypi.org/project/graphiti-core/). “Latest” here means the named release lane and sources inspected at this cutoff; service, SDK, hosted and preview versions are not collapsed into one number.

## Dated changes

| Date of event or statement | Version / scope | What changed | Availability / classification | Primary evidence |
|---|---|---|---|---|
| 04 Nov 2026 | Managed Zep Agent Skills | Announces general availability of agent skills. | GA announcement; changelog rollout caveat; availability | [E064](https://help.getzep.com/v4/changelog) |
| 10 Nov 2026 | Managed Zep type hierarchies | Entity/edge hierarchies move from closed beta to general availability. | GA; availability | [E064](https://help.getzep.com/v4/changelog) |
| 18 Nov 2026 | Managed Zep content policy rules | Adds condition semantics and typed include rules. | Typed rules private preview for enabled accounts; capability | [E064](https://help.getzep.com/v4/changelog) |
| 23 Nov 2026 | Graphiti core 0.32.0 / MCP 1.1.4 | Package registry confirms core release; MCP tools add selected-group checks that reject cross-group UUID access. | Published distinct packages; security | [E065](https://github.com/getzep/graphiti/releases) · [E066](https://pypi.org/project/graphiti-core/) |

Calendar window: **04 Nov 2026–23 Nov 2026**. Publication dates, event dates, date precision and retrieval dates are separately recorded in the [evidence data](../market-research/dated-evidence.json). An unknown source publication date does not invalidate a release date explicitly listed in its table.

## Change and trend analysis

**Direction inferred from these milestones:** Temporal memory → typed ontologies, skills and content policies → more explicit operational and access boundaries.

The earlier “memory backend” label is now too narrow for managed Zep. Typed hierarchies, skills and content policy controls increase its relevance to structured organizational knowledge and governed context. The key comparative question becomes how facts, schema, applicability and policy connect—not whether a graph can remember an entity.

The MCP release shows that knowledge architecture has an execution boundary too: a stored relationship can be correct while a tool exposes it to the wrong group. Enforcing selected-group checks is distinct from retrieving more relevant facts. Neither managed content policies nor reference-server checks automatically create an authoritative professional-procedure model; their scopes must be examined separately.

## Revision to the earlier assessment

Replace the assumption that Graphiti and managed Zep can share one feature checklist. The open-source core, reference MCP server and managed v4 service have different releases and controls. The newest work includes governance and schema, not only extraction or search.

## Implication for Placid

Compare typed ontology and content-policy primitives before designing a bespoke knowledge layer. Placid should still distinguish observed facts, approved norms, applicability rules and acceptance evidence, and enforce access before context reaches a worker.

## Concrete comparison to run

Create a typed responsibility relationship and a conflicting temporal update, then test retrieval under two groups through the actual adapter. Verify that a UUID from another group is rejected and that a normative procedure cannot be silently replaced by an extracted conversational fact.

This is a proposed experiment, not an experiment completed by writing this profile.

## Confidence and unresolved evidence

High for cited release facts; moderate for strategic interpretation.

No managed account or reference-server execution tested. Zep changelog features may be pending rollout. A reference MCP server is not assumed to be a hardened multi-tenant production service; core publication does not prove managed feature parity.

## Primary evidence and date provenance

- **E064** [Zep v4 current changelog](https://help.getzep.com/v4/changelog) — official-release-notes; source publication: not established / rolling entry dates used; retrieved 2026-11-24. Managed Zep v4; rollout caveat 4 November skills; 10 November hierarchies; 18 November policy rules.
- **E065** [Graphiti releases](https://github.com/getzep/graphiti/releases) — official-release-notes; source publication: not established / rolling entry dates used; retrieved 2026-11-24. Separate core and reference MCP server packages mcp-v1.1.4; a61333e; 23 November.
- **E066** [Graphiti core package registry](https://pypi.org/project/graphiti-core/) — primary-package-registry; source publication: not established / rolling entry dates used; retrieved 2026-11-24.  0.32.0; 2026-11-23; publishing commit 083f0887f05a83bcee80b327a60a6bcae8c9f85b.

## Earlier mechanism notes — historical

Retained from commit `71d91db` to preserve earlier findings and their citations. Release/maturity statements below describe that earlier review and are superseded by the dated assessment above. Not every earlier source was reopened in this pass.

Category: **Knowledge and policy**. Research as of **24 November 2026**.

### Documented mechanism

Temporal context graphs represent entities, relationships and changing facts; Graphiti is an open-source framework behind the wider Zep offering.

Evidence: [R16: Graphiti overview](https://help.getzep.com/v4/graphiti/getting-started/overview).

### Boundaries and unknowns

Extracted facts are not automatically verified obligations, procedures or complete code-impact edges. Memory quality and policy applicability require different validation.

### Access and operating cost

Distinguish self-operated Graphiti from managed Zep; model/database/operations costs remain. No price quote or measured workload cost is established here.

### Implication for Placid

**Research interpretation:** Context/relationship backend candidate rather than a complete workflow authority. This is a design assessment, not an implemented integration or procurement recommendation.

### Next question to test

How are extracted relationships reviewed, corrected and linked to authoritative procedures?

### Evidence status

Recovered draft findings were checked against the official source pages linked above during consolidation. No account, deployment, security test or benchmark was run. Celonis is announcement-level evidence; other profiles describe documentation or repository mechanisms. Feature availability remains specific to version, hosting and entitlement.
