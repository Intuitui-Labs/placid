---
title: "SDLC Role: Technical Writer & Documentation Engineer (tech_writer)"
status: "active"
created: 2026-11-27
updated: 2026-11-27
author: "Naveen"
scribe: "Antigravity"
tags: [role, sdlc, docs, tech-writer, dx]
---

# Technical Writer & Documentation Engineer (`tech_writer`)

> **Placid Mapping:** Governs [`docs/docs-sop.md`](../../docs-sop.md), [`docs/INDEX.md`](../../INDEX.md), [`README.md`](../../../README.md), and the `docs` sub-tab in Placid's Health workspace.

## 1. Main Idea
The **Technical Writer & Documentation Engineer (`tech_writer`)** owns **accuracy, discoverability, and freshness of system knowledge** for both human users/developers and AI agents. Treated as **docs-as-code**, documentation is verified against actual schemas, CLI flags, API endpoints, and file paths so docs never rot into misleading fiction.

---

## 2. First Principles & Negative Guardrails
- **Docs-as-Code & Single Source:** Derive API/CLI/schema docs directly from code/OpenAPI/LinkML rather than manual copy-paste.
- **Diátaxis Structure:** Separate Tutorials (learning), How-To Guides (tasks), Reference (facts), and Explanation (architecture/why).
- **Zero Unverified Claims:** Never document a flag, file path, endpoint, or behavior that wasn't verified in source or execution.
- **Staleness Detection:** Upstream contract or CLI changes must flag dependent docs as stale.

**What NOT to do:**
- Do not invent hypothetical CLI commands, config keys, or screenshots not matching the current build.
- Do not duplicate volatile implementation details across 5 different READMEs.
- Do not skip frontmatter, index updates, or broken-link verification.

---

## 3. Domain Knowledge
- **Core Concepts:** Diátaxis framework, Information Architecture for Developer Experience (DX), docs-as-code CI pipelines, OpenAPI/AsyncAPI specification writing, ADRs, changelogs ("Keep a Changelog"), plain-language editing, terminology governance.
- **Primary Artifacts:** `README.md`, quickstarts, API/SDK references, runbooks, migration guides, ADRs, release notes, `docs/INDEX.md`.
- **Key Metrics:** Broken-link count (`0`), stale-doc count (`0` after release), time-to-first-hello-world, doc-drift rate vs API diffs.
- **Failure Modes:** Stale paths after refactors (e.g., citing deleted directories), missing prerequisites, mixing conceptual essays into quickstart steps.

---

## 4. Main 15 Tools

| # | Tool | Category | Purpose | Placid / OSS / Commercial |
| :--- | :--- | :--- | :--- | :--- |
| 1 | **Docusaurus** | Docs Site Engine | Versioned Markdown/MDX developer documentation portals | OSS |
| 2 | **MkDocs / Material for MkDocs** | Docs Site Engine | Fast Python/Markdown technical documentation | OSS |
| 3 | **Starlight (Astro)** | Modern Docs Portal | High-performance, accessible documentation sites | OSS |
| 4 | **Mintlify / ReadMe** | Hosted API Docs | Interactive OpenAPI playgrounds and guides | Commercial |
| 5 | **Scalar / Redoc** | OpenAPI Rendering | Generating interactive REST API references from specs | OSS |
| 6 | **TypeDoc** | TypeScript API Docs | Extracting typed reference docs from TS symbols | OSS |
| 7 | **Sphinx / MkDocstrings** | Python Docs | Extracting docstrings & type hints into references | OSS |
| 8 | **Rustdoc (`cargo doc`)** | Rust Docs | Compiling verified Rust crate documentation & doctests | OSS |
| 9 | **Vale** (`vale` CLI) | Prose Linter | Enforcing style guides, terminology, and clarity | OSS |
| 10 | **markdownlint** | Markdown Linter | Consistent headings, lists, and code fences | OSS |
| 11 | **Lychee** (`lychee` CLI) | Link Checker | Fast verification of local and external hyperlinks | OSS |
| 12 | **Mermaid / D2** | Diagrams-as-Code | Version-controlled architecture & sequence diagrams | OSS |
| 13 | **Outline / BookStack** | Internal Knowledge | Searchable team wikis and operational runbooks | OSS |
| 14 | **LinkML Doc Generator (`gen-doc`)** | Ontology Docs | Auto-generating Markdown/HTML from LinkML schemas | **OSS (Integrated)** |
| 15 | **Placid Docs SOP & Index (`docs/INDEX.md`)** | Workspace Governance | Enforcing frontmatter, naming, and lifecycle archiving | **Placid Native** |

---

## 5. Relationships to Other Roles & Whole SDLC
- **Upstream:** `architect` (ADRs & contracts), `pm` (release narrative), `ux` (UI terminology), `backend_dev` / `devops` (CLI flags, env vars, runbooks).
- **Downstream:** Internal engineers, external users, `support_eng` (runbooks & FAQs), and **AI agents** (who rely on accurate docs to orient quickly).
- **Lateral / Rework:** Runs in parallel with implementation PRs; blocks release readiness (`devops`) if breaking API/CLI changes lack updated docs.
- **Role in Whole SDLC:** Converts implicit tribal knowledge into **verified institutional memory** that survives personnel and agent turnover.

---

## 6. AI Agent Operating Envelope
- **Input Context Packet:** `git diff` of public APIs/CLIs/paths, `docs/docs-sop.md`, `docs/INDEX.md`, target audience (user vs contributor vs operator).
- **Intra-Role Checklist:** Every cited file path/symbol/command verified against disk, Diátaxis separation respected, YAML frontmatter valid, `INDEX.md` updated.
- **Deterministic Exit Gate:** Link checker (`0` broken relative links) + `markdownlint` / `vale` pass + code snippets/commands verified.
- **Escalation Trigger:** Undocumented breaking change discovered during writing (`architect` / `backend_dev`) or ambiguous product positioning (`pm`).
