---
title: "Dated platform research: evidence and coverage"
status: "active"
created: 2026-11-24
updated: 2026-11-24
author: "Naveen"
scribe: "Codex"
tags: [architecture, agent-work, research]
---

# Dated platform research evidence

[Main synthesis](../2026-11-24-agent-workflow-platform-comparison.md) · [Structured evidence](dated-evidence.json) · [Complete source register](source-register.md)

Cutoff: **24 November 2026**. This pass revisits all seventeen existing company/project families. It records relevant latest work, historical anchors, status changes, operational implications and corrections to the earlier assessment. It does not claim to catalogue every product a company sells or every patch in every SDK.

## How dates and evidence are interpreted

- **Event date:** the date of a release, announcement, correction or documented transition. An announcement date is not automatically an availability date.
- **Source publication date:** recorded independently; often unknown for mutable documentation and rolling catalogues.
- **Retrieval date:** 24 November 2026. It proves when this research inspected the source, not when a feature launched.
- **Version/channel:** runtime, component, language SDK, hosted service and docs version are separate. A docs banner cannot date the historical release article it contains.
- **Maturity:** GA, Preview, Beta, Experimental, planned, pre-release and maintenance are carried at feature level. The absence of a label does not become GA.
- **Date precision:** package registries and vendor release tables provide full calendar dates. Some GitHub pages display day/month only; where the year is interpreted from the current 2026 release context, that basis is explicit. Full timestamps were not captured for those entries.
- **Analysis:** each profile explains its own evidence window. A sequence of eighteen days is recent direction, not a demonstrated multi-year trend. Product facts are separated from the researcher’s conclusions and proposed tests.

## Source conflicts and their resolution

| Case | Observed problem | Resolution used |
|---|---|---|
| Camunda | An 8.8 article appears inside an 8.10 documentation shell | Keep article subject, docs channel, minor release and patch dates separate; 8.11 is unreleased |
| UiPath | 15 September Flow GA date was corrected; November Case app/API announcements were withdrawn | Use corrected 17 September date; retain 19 November retraction as evidence |
| n8n | Docs describe 3.3 features while repository Latest/stable is 2.48.8 | Inspect 3.3.0 directly: it is Pre-release; preserve both lanes |
| Appian | 26.9 latest-version link returned 26.9, but 26.10 exists | Open 26.10 and its official support table; separate monthly Cloud from quarterly self-managed |
| Flowable | Production, next and staging catalogues show different patch levels | Ground current status in production docs; future Control removal does not establish a 2026.2 release |
| Workato | Dynamic latest on-prem version placeholder is blank; paginated changelog snippets mix neighboring dates | Use explicit version headings and inspected item date; distinguish on-prem OPA from Open Policy Agent |
| Celonis | Showcase launch wording and a generic GA sentence coexist with Coming Soon list | Keep Context Model planned in dated public evidence; do not extend GA boilerplate to planned items |
| OpenSpec | Search snapshot says 2.0 latest while repository lists 2.1.1 | Use directly opened releases and record the older snapshot as stale |
| Zep / Graphiti | Managed v4, core and MCP packages share branding but not release contracts | Record independent versions, access controls and maturity |
| Palantir | Live release-notes route rendered a loading shell | Use opened dated monthly announcements; do not treat search snippets as a fully inspected release feed |

## Per-platform coverage

| Profile | Dated window | Events | Interpreted direction |
|---|---|---|---|
| [Camunda](../agent-platform-research/camunda.md) | 2025-10-14–2026-11-18 | 5 | BPMN with bounded agents → unified operations → process engineering, asset reuse and agent testing |
| [Palantir Foundry / AIP](../agent-platform-research/palantir.md) | 2026-07-09–2026-11-19 | 5 | Domain-governed agents → evidence-backed improvement workflows → more operational access and inspection |
| [UiPath / Maestro](../agent-platform-research/uipath.md) | 2026-09-15–2026-11-19 | 6 | Business-process agent orchestration → durable flow authoring and case decisions → coding-agent and IDE integration |
| [LangChain / LangGraph / Deep Agents](../agent-platform-research/langchain-langgraph.md) | 2025-10-22–2026-11-20 | 5 | Stable agent runtime and middleware → explicit resume identity → context and harness failure handling |
| [Temporal](../agent-platform-research/temporal.md) | 2026-09-15–2026-11-19 | 6 | Durable workflow substrate → packaged framework integrations → managed deployment and operational controls |
| [CrewAI](../agent-platform-research/crewai.md) | 2026-11-06–2026-11-24 | 3 | Stateful crews and flows → persistent conversations → versioned deliverables and execution hardening |
| [n8n](../agent-platform-research/n8n.md) | 2025-12-08–2026-11-23 | 4 | Secure workflow releases → hierarchical execution policies → versioned agent lifecycle and recoverable resources |
| [Dify](../agent-platform-research/dify.md) | 2026-10-23–2026-11-18 | 4 | Visual app builder → composable agent/workflow applications → operational review and nested observability |
| [Restate](../agent-platform-research/restate.md) | 2026-07-07–2026-11-20 | 5 | Durable calls → capacity-aware scheduling → lower-friction concurrent agents and event-driven initiation |
| [Flowable](../agent-platform-research/flowable.md) | 2025-12-16–2026-11-19 | 4 | AI inside case/process models → governed external agents and evaluation → consolidated operations |
| [Workato](../agent-platform-research/workato.md) | 2026-08-17–2026-11-11 | 5 | Chat-accessed genies → headless programmable lifecycle → longer-running tasks and enterprise connectivity |
| [Appian](../agent-platform-research/appian.md) | 2026-06-26–2026-10-30 | 3 | Agent process tasks → governed application development and context management → cross-application agent discovery |
| [Pega](../agent-platform-research/pega.md) | 2026-06-08–2026-10-01 | 4 | Governed cases and federation → discoverable agents/workflows → coding-harness integration at design and runtime |
| [Celonis](../agent-platform-research/celonis.md) | 2026-10-14–2026-11-16 | 4 | Operational/process intelligence → broader business context and decision intelligence → staged delivery and UX consolidation |
| [Open Policy Agent](../agent-platform-research/open-policy-agent.md) | 2024-12-20–2026-11-12 | 3 | Consistent policy language → broader embedded evaluation → maintained policy boundary for agent tool calls |
| [Zep / Graphiti](../agent-platform-research/zep-graphiti.md) | 2026-11-04–2026-11-23 | 4 | Temporal memory → typed ontologies, skills and content policies → more explicit operational and access boundaries |
| [OpenSpec / Fission AI](../agent-platform-research/openspec.md) | 2026-11-11–2026-11-19 | 3 | Per-agent generated commands → shared skills → reusable/offline delivery and safer spec updates |

## Limits of this validation

Primary-source reading establishes what the maintainer documents or announces. It does not independently establish operational correctness, resistance to bypass, semantic completeness, affordability or suitability. No account, deployment, paid report or benchmark was used. Existing detailed mechanism notes remain visibly historical; current release claims come from the dated sections.

The evidence data stores researcher-authored claim summaries, source URLs, entry locators, available release identifiers, date basis and retrieval metadata. It is not represented as a signed vendor attestation or an immutable archive of every page. Old source records remain in the full register with their historical scope.
