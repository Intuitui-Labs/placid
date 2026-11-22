---
title: "Exhaustive Role Tools, OSS Alternatives (Including Braze/User Journey), CLI Matrix & Core Glossary"
status: "active"
created: 2026-11-22
updated: 2026-11-22
author: "Naveen"
scribe: "Antigravity"
tags: [architecture, glossary, oss, cli, braze, dittofeed, posthog, a11y, likec4, gorules]
---

# Exhaustive Role Tools, OSS Alternatives, CLI Matrix & Core Glossary

---

## 1. Core Abbreviations, Acronyms & Concrete Usage Glossary

Every technical abbreviation used across `E:\Unified-Agentic-Graph` explained with **what it stands for**, **what it actually is**, and **how we use it**:

| Term | Full Name | Concrete Meaning & How It Is Used in Our Stack |
| :--- | :--- | :--- |
| **DSL** | **Domain-Specific Language** | A focused mini-language designed for one domain rather than general programming (e.g., `.likec4` for C4 architecture, SQL for queries, `.cedar` for permissions). Forces deterministic syntax checks (`<50ms`) instead of fuzzy LLM prose. |
| **GoRules** | **GoRules (`gorules.io`)** | Open-source business rules ecosystem (`github.com/gorules/zen`). Provides the visual spreadsheet-like React rule editor (`@gorules/jdm-editor`) + the ultra-fast Rust evaluation engine (`zen-engine`). |
| **JDM** | **JSON Decision Model** | GoRules' lightweight JSON format (`.jdm.json`) for decision tables and expression graphs (`inputNode -> decisionTableNode -> outputNode`). Replaces heavy enterprise XML DMN files. |
| **ZEN Engine** | **`zen-engine` (Rust)** | The compiled Rust execution engine for JDM files (`zen-engine==2.1.8` via PyO3 in Python, `@gorules/zen-engine` via NAPI-RS in Node/TS). Evaluates our Tier-0 deterministic rules in `~90–350µs` at `\$0.00` token cost. |
| **DMN** | **Decision Model and Notation** | OMG enterprise standard (XML-based) for modeling repeatable business decisions as truth tables (used by Camunda, Drools). GoRules JDM is the modern JSON-native equivalent. |
| **BPMN** | **Business Process Model and Notation** | OMG standard flowchart notation for modeling multi-step workflows, gateways, timers, and human tasks (used by Camunda 8). |
| **C4** | **Context, Containers, Components, Code** | Simon Brown's 4-level hierarchical architecture diagramming model—zooming from high-level system context down to containers, components, and code (`LikeC4`, `Structurizr`). |
| **HITL** | **Human-in-the-Loop** | Explicit runtime pause where automation yields control to a human decision-maker. Implemented in `services/engine-py/app.py` via LangGraph `interrupt()` and resumed via `Command(resume=...)`. |
| **SSoT** | **Single Source of Truth** | One canonical record (`CanonicalGraphNode` in SQLite/Postgres) from which all role views (`pm`, `ba`, `projm`, `architect`, `qa_audit`) are projected—eliminating copy-paste drift. |
| **OLTP** | **Online Transaction Processing** | Row-oriented database workloads optimized for fast concurrent point reads/writes and ACID state updates (`SQLite` locally $\rightarrow$ `PostgreSQL` in prod). |
| **OLAP** | **Online Analytical Processing** | Columnar database workloads optimized for scanning thousands/millions of historical rows for aggregations and pattern mining (`DuckDB 2.0.1` attaching SQLite via `sqlite_scanner`). |
| **SQL/PGQ** | **SQL Property Graph Queries** | ISO SQL:2023 standard extension adding graph pattern-matching (`MATCH (a)-[e]->(b)`) inside SQL (`DuckPGQ` extension for DuckDB). |
| **FNV-1a** | **Fowler–Noll–Vo Hash (64-bit)** | Fast, deterministic non-cryptographic hash (`fnv1a64:...`) implemented identically in `crates/core-rust` and `services/engine-py` for tamper-evident `DecisionReceipt` digests and per-facet ETags. |
| **ETag** | **Entity Tag (Optimistic Lock)** | Version fingerprint per role facet (`if_match_etag` on `PATCH /api/nodes/{id}/facet/{role}`). Prevents two roles from overwriting each other (`409 Conflict`). |
| **RBAC / ABAC** | **Role- / Attribute-Based Access Control** | **RBAC** restricts actions by role (`actor_role == role`, `403` otherwise); **ABAC** adds fine-grained attribute policies (e.g., AWS `Cedar`). |
| **SDD & EARS** | **Spec-Driven Dev & Easy Approach to Requirements Syntax** | Writing structured specs (`requirements.md` $\rightarrow$ `design.md` $\rightarrow$ `tasks.md`) before code generation (AWS Kiro, Tessl). EARS enforces `"When <trigger>, the system shall <action>"`. |
| **SLM** | **Small Language Model** | Compact, low-cost/local model (e.g., 1B–9B params) used in **Tier 2** for narrow structured extraction guarded by Pydantic schemas and confidence thresholds. |
| **MCP** | **Model Context Protocol** | Standard JSON-RPC protocol exposing tools, schemas, and resources cleanly to AI agents (used by `LikeC4`, `Fibery`, `PostHog`, etc.). |
| **OTel** | **OpenTelemetry** | Vendor-neutral tracing/metrics standard (`openlit`, `langfuse`) emitting structured spans across runtime steps. |
| **a11y / WCAG / APCA** | **Accessibility / Web Content Accessibility Guidelines / Accessible Perceptual Contrast Algorithm** | Engineering standards ensuring keyboard navigation, screen-reader semantics, focus management, and perceptual color contrast (`axe-core`, `pa11y`, `lighthouse`). |
| **FFI / PyO3 / NAPI-RS / UniFFI** | **Foreign Function Interface** | Calling compiled Rust from other languages: **PyO3** (Python C-API wheels), **NAPI-RS** (Node/TS `.node` addons + `.d.ts`), **UniFFI** (Mozilla multi-target C-ABI generator for Swift, Kotlin, Python). |

---

## 2. Exhaustive Role-by-Role Tool Catalog (Commercial $\rightarrow$ OSS $\rightarrow$ CLI/API & Links)

### A. Product Manager (PM) & Analytics
| Commercial Standard | OSS Alternative | Link (GitHub / Site) | CLI / API Support |
| :--- | :--- | :--- | :--- |
| **Amplitude / Mixpanel** | **PostHog** | https://github.com/PostHog/posthog | **Yes:** `@posthog/cli` + REST API + MCP |
| **Typeform / Qualtrics** | **Formbricks** | https://github.com/formbricks/formbricks | **REST/GraphQL API** (no standalone CLI) |
| **LaunchDarkly** | **Unleash** / **GrowthBook** | https://github.com/Unleash/unleash | **SDKs + REST API** |
| **Productboard / Aha!** | **Plane** / **Huly** | https://github.com/makeplane/plane | **REST API + Webhooks** (community CLIs) |
| **Notion / Confluence** | **Outline** / **AFFiNE** | https://github.com/toeverything/AFFiNE | **API + Local-first CRDT** |
| **Google Analytics** | **Umami** / **Plausible** | https://github.com/umami-software/umami | **JSON REST API** |
| **Miro / FigJam** | **Excalidraw** / **AFFiNE** | https://github.com/excalidraw/excalidraw | **NPM / Embeddable React** |
| **ChatPRD / Spec Tools** | **GitHub Spec Kit / OpenSpec** | https://github.com/github/spec-kit | **CLI + Markdown templates** |
| **Loom** | **Cap** (OSS Loom) | https://github.com/CapSoftware/Cap | **Desktop App** |

### B. Customer & User Journey / Messaging (The **Braze** Example)
| Commercial Standard | OSS Alternative | Link (GitHub / Site) | CLI / API Support |
| :--- | :--- | :--- | :--- |
| **Braze / Customer.io** | **Dittofeed** | https://github.com/dittofeed/dittofeed | **Yes:** `admin-cli` + REST API (Email, SMS, Push, WhatsApp) |
| **Braze / Iterable** | **Laudspeaker** | https://github.com/laudspeaker/laudspeaker | **UI + PostHog plugin + API** |
| **Knock / Courier** | **Novu** | https://github.com/novuhq/novu | **Yes:** `novu` CLI + TS/Py SDKs (notification workflows) |
| **Segment (CDP)** | **RudderStack** / **Jitsu** | https://github.com/rudderlabs/rudder-server | **CLI + Event SDKs** |
| **Intercom / Zendesk** | **Chatwoot** | https://github.com/chatwoot/chatwoot | **REST API + Webhooks** |
| **Flagship / Optimizely** | **GrowthBook** | https://github.com/growthbook/growthbook | **SDKs + REST API** |

### C. Business Analyst (BA) & Business Intelligence
| Commercial Standard | OSS Alternative | Link (GitHub / Site) | CLI / API Support |
| :--- | :--- | :--- | :--- |
| **Pega / Decisions / Drools** | **GoRules ZEN Engine** | https://github.com/gorules/zen | **Rust / PyO3 (`zen-engine`) / NAPI-RS + JDM JSON** |
| **Camunda Enterprise** | **Camunda CE** / **Flowable** | https://github.com/camunda/camunda | **Yes:** `zbctl` / REST & Java APIs |
| **Tableau / Power BI / Looker** | **Metabase** / **Apache Superset** | https://github.com/metabase/metabase | **Yes:** `superset` CLI + Metabase REST API |
| **Airtable / Smartsheet** | **NocoDB** / **Baserow** | https://github.com/nocodb/nocodb | **REST API + Webhooks** |
| **KNIME Server / Alteryx** | **KNIME AP** / **DuckDB** | https://github.com/duckdb/duckdb | **Yes:** `duckdb` CLI + Python/SQL |
| **dbt Cloud** | **dbt-core** | https://github.com/dbt-labs/dbt-core | **Yes:** `dbt` CLI |
| **Cucumber Studio** | **Gherkin / `pytest-bdd`** | https://github.com/pytest-dev/pytest-bdd | **Yes:** `pytest` / `gherkin-lint` CLI |

### D. Software & Enterprise Architect
| Commercial Standard | OSS Alternative | Link (GitHub / Site) | CLI / API Support |
| :--- | :--- | :--- | :--- |
| **IcePanel / Sparx EA** | **LikeC4** | https://github.com/likec4/likec4 | **Yes:** `likec4` CLI (`build`/`export`/`serve`) + **MCP** |
| **Structurizr Cloud** | **Structurizr CLI** | https://github.com/structurizr/cli | **Yes:** `structurizr` Java CLI (`push`/`pull`/`export`) |
| **Lucidchart / Terrastruct** | **D2** | https://github.com/terrastruct/d2 | **Yes:** `d2` Go CLI (`compile`/`watch`/`layout`) |
| **Stoplight Platform** | **Spectral** | https://github.com/stoplightio/spectral | **Yes:** `@stoplight/spectral-cli` |
| **OPA Styra / AWS IAM** | **Cedar Policy** | https://github.com/cedar-policy/cedar | **Yes:** `cedar` Rust CLI |
| **NDepend / Lattix** | **Dependency Cruiser** | https://github.com/sverweij/dependency-cruiser | **Yes:** `depcruise` CLI |
| **Spotify Port / OpsLevel** | **Backstage** | https://github.com/backstage/backstage | **Yes:** `backstage-cli` |
| **Terraform Enterprise** | **OpenTofu** | https://github.com/opentofu/opentofu | **Yes:** `tofu` Go CLI |

### E. Project Manager (ProjM / PMO)
| Commercial Standard | OSS Alternative | Link (GitHub / Site) | CLI / API Support |
| :--- | :--- | :--- | :--- |
| **Linear / Jira** | **Plane** | https://github.com/makeplane/plane | **REST API + Webhooks** |
| **Linear + Notion + Slack** | **Huly** | https://github.com/hcengineering/platform | **Reactive API + Workspace CLI** |
| **MS Project / Jira Portfolio** | **OpenProject** | https://github.com/opf/openproject | **REST API v3** |
| **Trello** | **Focalboard** / **Vikunja** | https://github.com/mattermost/focalboard | **REST API** |
| **CLI Issue Trackers** | **Taskwarrior** / **GitHub `gh`** | https://github.com/GothenburgBitFactory/taskwarrior | **Yes:** `task` / `gh` CLIs |

### F. UX, UI & Accessibility (`a11y`)
| Commercial Standard | OSS Alternative | Link (GitHub / Site) | CLI / API Support |
| :--- | :--- | :--- | :--- |
| **Figma** | **Penpot** | https://github.com/penpot/penpot | **REST API + SVG/CSS web standards** |
| **Deque Axe Enterprise** | **Axe-core CLI** | https://github.com/dequelabs/axe-core | **Yes:** `@axe-core/cli` |
| **Siteimprove / WAVE** | **Pa11y** / **Lighthouse** | https://github.com/pa11y/pa11y | **Yes:** `pa11y`, `pa11y-ci`, `lighthouse` CLIs |
| **Chromatic / UI Kits** | **Storybook + `addon-a11y`** | https://github.com/storybookjs/storybook | **Yes:** `storybook` CLI + test-runner |
| **Node Canvas Builders** | **xyflow / React Flow** | https://github.com/xyflow/xyflow | **Library (React/Svelte)** |
| **BrowserStack** | **Playwright** | https://github.com/microsoft/playwright | **Yes:** `playwright` CLI |

### G. Developer, Runtime & QA / Security
| Commercial Standard | OSS Alternative | Link (GitHub / Site) | CLI / API Support |
| :--- | :--- | :--- | :--- |
| **LangSmith / Datadog LLM** | **Langfuse** / **OpenLIT** | https://github.com/langfuse/langfuse | **SDKs + OTel endpoints** |
| **Postman Enterprise** | **Hurl** / **Bruno** | https://github.com/Orange-OpenSource/hurl | **Yes:** `hurl` / `bru` CLIs |
| **API Fuzzing Suites** | **Schemathesis** | https://github.com/schemathesis/schemathesis | **Yes:** `schemathesis` Python CLI |
| **LLM Eval Suites** | **Promptfoo** | https://github.com/promptfoo/promptfoo | **Yes:** `promptfoo` CLI (`eval`) |
| **AWS Step Functions** | **Temporal** / **LangGraph** | https://github.com/temporalio/temporal | **Yes:** `temporal` / `langgraph` CLIs |
| **Snyk / Secret Scanning** | **Gitleaks** / **OSV-Scanner** | https://github.com/gitleaks/gitleaks | **Yes:** `gitleaks` / `osv-scanner` CLIs |

---

## 3. Stepping Back: Why Were All These Tools Founded? (And What Goes in 1 DB vs. External Adapters?)

Stepping back from the list of ~60 tools above, **they were not founded randomly.** Five structural forces split software work into separate tools:
1. **Incompatible Cognitive Primitives:** A UX designer needs spatial vector manipulation (Penpot/Figma); a BA needs truth tables (GoRules); a Developer needs ASTs & git diffs (`tsc`, `cargo`); a PM needs funnels (PostHog).
2. **Incompatible Runtime Physics:** Sending 50 million personalized push notifications/emails (Braze/Dittofeed) or ingesting 100k clickstream events/sec (PostHog) requires specialized event queues and time-series storage—you **cannot** put that inside the same SQLite table as PM OKRs.
3. **Conway's Law & Departmental Budgets:** Every VP buys software tailored to their own department's vocabulary.
4. **Compliance & Blast-Radius Isolation:** Secret scanners (`gitleaks`), auth engines (`Cedar`), and API fuzzers (`schemathesis`) exist specifically to sit *outside* application code and challenge it adversarially.

### What This Means for `E:\Unified-Agentic-Graph` (The Boundary Rule)
Do **not** try to rebuild **Braze/Dittofeed**, **PostHog**, **Penpot**, or **Superset** inside one giant monolith. Instead, draw a razor-sharp line:

| Belongs INSIDE the 1 Canonical Graph DB (`SQLite/Postgres + DuckDB`) | Stays OUTSIDE as Connected Event/CLI Adapters |
| :--- | :--- |
| **Intent, Scope, Rules, Contracts, Dependencies, SLAs, HITL Approvals, & Audit Receipts.** *(Small, high-leverage governance state that causes catastrophic drift when split across Notion/Jira/Miro/Excel.)* | **High-volume specialized engines:** Bulk messaging (**Dittofeed/Novu**), clickstream analytics (**PostHog**), pixel design (**Penpot**), heavy BI (**Metabase**), and CI fuzzers (**Schemathesis**, **Axe CLI**, **LikeC4** exports). |

Your Canonical Graph owns **the unbroken governance spine**—and external tools simply **subscribe to state events** or **project/validate** from that single truth.
