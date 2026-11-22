---
title: "Role CLIs & Text DSLs: Capabilities, Limitations & Adoption Matrix"
status: "active"
created: 2026-11-20
updated: 2026-11-20
author: "Naveen"
scribe: "Antigravity"
tags: [architecture, cli, dsl, c4, likec4, structurizr, cedar, spectral, promptfoo, schemathesis]
---

# Role CLIs & Text DSLs: Capabilities, Limitations & Adoption Matrix

> **Grounded Baseline (November 20, 2026):** Evaluates the main CLI tools and text DSLs used across software team roles—why they align with the **Anti-Slop Canonical Graph**, their real operational flaws, and exactly which ones to **Embed**, **Adapt**, or **Skip**.

---

## 1. Unpacking Your Architectural Intent: Why Role CLIs & DSLs?

Your instinct—*"get CLI tools usually used by each role (e.g., C4 by Architect) and connect them"*—is one of the sharpest ways to defeat the probabilistic LLM blackhole. Three deeper architectural principles sit beneath that idea:

1. **Zero-Cost Deterministic Anti-Slop Compilers:**
   Unconstrained Markdown/chat from an LLM creates review fatigue ("slop"). When a role works in a **strict text DSL with a fast CLI compiler** (`likec4`, `zen-engine`, `cedar`, `spectral`, `schemathesis`, `tsc`), syntax errors, broken references, and schema violations fail in `< 50ms` at `\$0.00` token cost *before* any human ever has to review the diff.
2. **Agent-Native Execution Surface:**
   AI coding agents and CI gates interact far more reliably with deterministic CLI flags and structured JSON stdin/stdout than with fragile mouse-click web GUIs.
3. **"Many Doors, One Canonical Graph" (Bidirectional Adapters):**
   Instead of rebuilding six separate SaaS web interfaces from scratch, our `SQLite + DuckDB` Canonical Graph acts as the **hub**, while specialized role CLIs act as **projectors/validators** (`CanonicalGraphNode` $\leftrightarrow$ `.likec4`, `.jdm.json`, `OpenAPI`, `.cedar`, `.feature`).

---

## 2. Exhaustive Role-by-Role CLI & DSL Catalog

### Role 1: Software & Enterprise Architect

| CLI / Tool | Runtime | Core Capabilities | Documented Issues & Limitations | Verdict |
| :--- | :--- | :--- | :--- | :--- |
| **LikeC4 (`likec4`)** | TypeScript / Node / Docker | Code-first C4 model DSL (`.likec4`) decoupling model definitions from views; `likec4 build / export / serve` outputs static portals, SVG/PNG, and exposes **MCP server** tools for AI agents; uses React Flow underneath. | Custom DSL requires manual translation from legacy Visio/EA tools; deeply nested multi-system auto-layouts can still need manual boundary tuning. | **ADAPTER** *(great C4 export/MCP view over our graph)* |
| **Structurizr CLI (`structurizr`)** | Java + external renderers | Strict enterprise C4 DSL (`model`, `views`, ADRs); exports to PlantUML, Mermaid, JSON, static HTML (`push`/`pull`/`export`). | Sequential/imperative DSL scoping (`this`) feels rigid vs. LikeC4; PNG/SVG CLI export depends on Puppeteer or Graphviz `dot`, breaking lightweight CI containers. | **SKIP** *(replaced cleanly by LikeC4 + `@xyflow/react`)* |
| **D2 (`d2`)** | Go binary / WASM | Fast declarative diagramming (`d2 compile`, `d2 watch`) with pluggable **Dagre**, **ELK**, and **TALA** layout engines. | Feature disparity across engines (advanced `near`/sizing features locked behind proprietary **TALA**); lacks native C4 model semantics out of the box. | **SKIP / OPTIONAL** |
| **Spectral (`@stoplight/spectral-cli`)** | Node.js | Industry-standard linter for OpenAPI, AsyncAPI, and JSON Schema contracts using JSONPath rulesets. | Performance degrades noticeably on massive enterprise specs (> 50k lines). | **ADAPTER** *(lint exported FastAPI/Pydantic OpenAPI contracts)* |
| **Cedar (`cedar-policy` CLI)** | Rust (`cargo`) | AWS policy-as-code engine (`permit` / `forbid` over `principal, action, resource` triples) with bounded latency and formal schema verification. | Intentionally **not Turing-complete** (complex multi-hop context logic must live outside Cedar); requires decoupling authorization checks cleanly. | **ADAPTER (Phase 2)** *(if facet RBAC evolves to fine-grained ABAC)* |
| **Dependency Cruiser / Fallow (`C:\x` pattern)** | Node / Rust | Static dependency boundary enforcement (`dependency-cruiser`) and dead-code/anti-slop detection (`fallow`). | Requires TypeScript 6 override for `dependency-cruiser` until TypeScript `7.1` programmatic AST API stabilizes. | **EMBED (CI Gate)** |

### Role 2: Business Analyst (BA)

| CLI / Tool | Runtime | Core Capabilities | Documented Issues & Limitations | Verdict |
| :--- | :--- | :--- | :--- | :--- |
| **GoRules `zen-engine` (JDM)** | Rust (`PyO3` / `NAPI-RS`) | Evaluates lightweight **JSON Decision Models (`.jdm.json`)** in sub-millisecond Rust with full per-rule execution traces (`trace=True`). | No standalone enterprise BPMN engine; intentionally scoped to decision tables & expression graphs. | **EMBED IN SPINE** *(already our Tier-0 engine)* |
| **Camunda `dmn-cli` / Modeler** | Java / Node | Standard OMG DMN 1.3 XML decision table evaluation and FEEL expressions. | Heavy XML format vs. JSON; JVM/Camunda Zeebe ecosystem friction (`C7 -> C8` rewrite, variable bloat anti-pattern). | **SKIP** *(GoRules JDM is lighter, faster, and Python/TS native)* |
| **Gherkin / Cucumber (`gherkin-lint` / `pytest-bdd`)** | Node / Python | Machine-readable `Given / When / Then` acceptance criteria living alongside code. | Teams often write verbose, brittle prose steps that drift from unit tests unless strictly bound to schema assertions. | **OPTIONAL** *(useful if translating `acceptance_criteria` to BDD tests)* |
| **dbt Core (`dbt`)** | Python | SQL-first business metric transformations, lineage DAGs, and data tests. | Overkill unless analytics warehouse modeling spans dozens of raw business tables beyond DuckDB `sqlite_scanner`. | **SKIP FOR NOW** |

### Role 3: Product Manager (PM)

| CLI / Tool | Runtime | Core Capabilities | Documented Issues & Limitations | Verdict |
| :--- | :--- | :--- | :--- | :--- |
| **GitHub `spec-kit` / `openspec` + `markdownlint-cli2`** | CLI / Markdown | Structured spec templates (`requirements.md` in EARS syntax $\rightarrow$ `design.md` $\rightarrow$ `tasks.md`) with lint checks. | Prone to **"Spec Overhead & Silent Gap-Filling"**: Markdown still hides micro-ambiguities that coding agents invent answers for, creating review fatigue. | **SKIP PROSE / KEEP EARS IDS** *(keep Layer-0 KPIs & scope gates structured in SQLite instead)* |
| **Hurl (`hurl`) / Bruno CLI (`bru`)** | Rust (`hurl`) / Node (`bru`) | Plain-text / Git-friendly HTTP acceptance test flows asserting end-to-end product user journeys directly against APIs. | Covers API journeys only, not visual UI flows. | **ADAPTER** *(great lightweight CLI for PM/QA end-to-end API assertions)* |

### Role 4: Project Manager (ProjM / PMO)

| CLI / Tool | Runtime | Core Capabilities | Documented Issues & Limitations | Verdict |
| :--- | :--- | :--- | :--- | :--- |
| **Taskwarrior (`task`)** | C++ / Rust CLI | Fast local-first plain-text CLI task database (`task next`, `task add`, custom attributes) easily scripted by agents. | Creates a **separate local database** disconnected from `canonical_nodes`, re-introducing the exact multi-DB drift we are eliminating. | **SKIP** *(expose `ProjMPerspective` CLI directly over our SQLite DB instead)* |
| **GitHub CLI (`gh`) / Linear / Jira CLIs** | Go / Node | Syncs PRs, releases, and external stakeholder tickets from terminal/CI. | External tracker tickets go stale unless strictly treated as read-only mirrors of canonical node states. | **ADAPTER (Outbound Sync)** |
| **Mermaid CLI (`mmdc`)** | Node + Puppeteer | Renders `.mmd` sequence/Gantt/flow diagrams to SVG/PNG in CI. | Heavy headless Chromium/Puppeteer dependency breaks containers and slows builds; modern apps render Mermaid/React Flow client-side. | **SKIP** *(render client-side or use `likec4`/`@xyflow/react`)* |

### Role 5: Developer & Runtime Engineer

| CLI / Tool | Runtime | Core Capabilities | Documented Issues & Limitations | Verdict |
| :--- | :--- | :--- | :--- | :--- |
| **`pnpm` (`v12.21.0`)** | Rust | Polyglot workspace manager (`TypeScript` + `Python` + `Cargo`), `catalog:` SSoT, same-drive hard-linking (`E:\.pnpm-store\v11`), `pylock.toml`. | Experimental Python/Cargo features require `cargo` on `PATH` and careful root-vs-package script wiring. | **EMBED IN SPINE** *(active)* |
| **`tsc` (TypeScript `7.0.2` `tsgo`)** | Go native binary | Sub-second strict static type verification across monorepo contracts. | No stable JS compiler API until `7.1.0`; legacy AST plugins need TS 6 overrides. | **EMBED IN SPINE** *(active)* |
| **`cargo` / `ruff` / `uv`** | Rust | Ultrafast Rust linting/checking (`cargo check --tests`), Python linting/formatting (`ruff`), and fallback wheel resolution (`uv`). | Missing VC++ Build Tools on Windows blocks native Rust test binary linking unless `x86_64-pc-windows-gnu` is installed. | **EMBED IN SPINE** *(active)* |
| **`langgraph-cli` / `temporal` CLI** | Python / Go | Local dev server, checkpoint inspection, and crash-proof durable workflow replay. | `temporal` adds a Go server + DB cluster operational footprint only justified once multi-day distributed workers exceed single-node SQLite/Postgres. | **EMBED (`langgraph`) / PHASE 2 (`temporal`)** |

### Role 6: QA, Security & Compliance Auditor

| CLI / Tool | Runtime | Core Capabilities | Documented Issues & Limitations | Verdict |
| :--- | :--- | :--- | :--- | :--- |
| **Schemathesis (`schemathesis`)** | Python CLI | Automatic property-based API fuzzing directly from FastAPI OpenAPI / GraphQL schemas; catches 500s, contract mismatches, and edge crashes. | Fuzzing requires careful test-DB isolation so generated mutations don't pollute persistent state. | **EMBED / HIGH PRIORITY** *(run directly against `services/engine-py` OpenAPI schema)* |
| **Promptfoo (`promptfoo`)** | Node CLI | Matrix testing (`prompt x model x test case`), red-teaming, and multi-turn coding/MCP agent assertions (`promptfoo eval`). | Evaluates LLM behavior offline/CI, not deterministic business rules (`zen-engine` handles those). | **ADAPTER (Tier-2/3 Evals)** *(calibrate SLM confidence thresholds & adversarial safety)* |
| **DuckDB CLI (`duckdb`)** | C++ single binary | Direct ad-hoc SQL & SQL/PGQ inspection over attached `canonical_graph.db` (`sqlite_scanner`) and Parquet exports. | Single-writer locking if opened read-write while FastAPI runs; always attach **`READ_ONLY`**. | **EMBED IN SPINE** *(active via `duckdb 2.0.1`)* |
| **Gitleaks / OSV-Scanner (`gitleaks`, `osv-scanner`)** | Go binaries | Zero-config secret scanning and polyglot vulnerability scanning across `Cargo.lock`, `pnpm-lock.yaml`, and `pylock.toml`. | None significant; standard fast CI hygiene gates. | **EMBED (CI Gate)** |

---

## 3. The Brutal Filter: What We Actually Need vs. Skip

To avoid building an unmaintainable Rube Goldberg machine of 20 CLIs:

1. **Keep in Core Spine Now (Tier A — 6 Essential Tools):**
   `pnpm 12.21` (polyglot orchestration) + `zen-engine` (Rust Tier-0 JDM) + `tsc` TS 7 (contract check) + `pytest` & `schemathesis` (API/contract fuzzing) + `duckdb` (`READ_ONLY` receipt/crystallization analytics) + `cargo` / `ruff`.
2. **Add Only as Thin Adapters Later (Tier B — 4 High-Leverage Tools):**
   `likec4` (project `CanonicalGraphNode` into interactive C4 diagrams + MCP), `promptfoo` (offline calibration of Tier-2 SLMs), `cedar-policy` (if multi-tenant ABAC outgrows simple facet RBAC), and `hurl` (plain-text API smoke journeys).
3. **Explicitly Skip (Tier C — Trap Tools):**
   `structurizr-cli` (Puppeteer/Java friction), XML `dmn-cli`, `mmdc` Puppeteer CLI, standalone `taskwarrior` DBs (splits state!), and heavy prose spec-generators (creates slop!).

### The Real Secret
Instead of wiring 15 third-party CLIs for PM/ProjM/BA/Architect, **give our own `services/engine-py` ONE thin unified CLI (`uag` / Typer)** that lets every role (and agent) run `uag project --role ba`, `uag gaps --node ...`, `uag export --format likec4`, and `uag crystallize` over the **single SQLite + DuckDB database**.
