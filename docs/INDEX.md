---
title: "Documentation Index"
status: "active"
created: 2026-11-20
updated: 2026-11-20
author: "Naveen"
scribe: "Antigravity"
tags: [docs, index, changelog]
---

# Documentation Index

Central index of all architecture specifications, decisions (ADRs), infrastructure runbooks, and research audits for the `E:\Unified-Agentic-Graph` polyglot monorepo, organized according to [docs-sop.md](docs-sop.md).

## Directory Structure

- **`Core/`** — Master system blueprint and canonical multi-perspective control plane model
- **`architecture/`** — Probabilistic agent boundaries, role reality audits, platform constraints, and role CLI/DSL matrices
- **`decisions/`** — Architecture Decision Records (ADRs)
- **`infra/`** — Polyglot `pnpm 12.21` runbooks and 2026 toolchain tracking
- **`current_progress/`** — Active implementation plans and archived milestones (`old_docs/`)

---

## 📘 Core Docs & Master Blueprint

| Document | Description |
| :--- | :--- |
| [Core/unified-agentic-graph-blueprint.md](Core/unified-agentic-graph-blueprint.md) | **Master Blueprint & Velocity Log:** RPA/KNIME/LangGraph convergence, OSS stack matrix (`LangGraph`, `GoRules ZEN`, `Huly`, `React Flow`, `Temporal`, `Langfuse`), 5 hard engineering problems, and Python + TypeScript + Rust polyglot architecture. |

---

## 🏛️ Architecture & Critiques

| Document | Description |
| :--- | :--- |
| [architecture/2026-11-20-probabilistic-blackhole-and-safe-zones.md](architecture/2026-11-20-probabilistic-blackhole-and-safe-zones.md) | **Probabilistic Blackhole & Safe Zones:** Exponential reliability decay ($p^n$), combinatorial state explosion ($b^d$), homogeneous monocultures, MAST & Thoughtworks/Fowler findings, the "Senior Tax" review bottleneck, and Safe vs. Forbidden Zones. |
| [architecture/2026-11-20-role-perspectives-vs-ai-tool-claims.md](architecture/2026-11-20-role-perspectives-vs-ai-tool-claims.md) | **Role Perspectives vs. Tool Claims:** Reality check across PM, BA, Architect, Project Manager, and QA/Audit AI point-tools ("PRD Slop", silent assumptions, traceability gaps) vs. our Canonical Graph solutions. |
| [architecture/2026-11-20-four-pillars-constraints-and-pitfalls.md](architecture/2026-11-20-four-pillars-constraints-and-pitfalls.md) | **Four Pillars Teardown & Better UIs:** Documented constraints, bottlenecks, and pitfalls of Palantir AIP/Foundry, Camunda 8, AWS Kiro/Tessl, and Huly/Fibery, plus 5 interfaces beyond chat. |
| [architecture/2026-11-20-role-cli-dsl-capabilities-and-adoption-matrix.md](architecture/2026-11-20-role-cli-dsl-capabilities-and-adoption-matrix.md) | **Role CLI & DSL Adoption Matrix:** Unpacks the "Zero-Cost Anti-Slop Compiler" intent and exhaustively evaluates CLIs across all 6 roles (`LikeC4`, `Structurizr`, `D2`, `Spectral`, `Cedar`, `zen-engine`, `Schemathesis`, `Promptfoo`, `Taskwarrior`, `DuckDB`) with Embed / Adapter / Skip verdicts. |
| [architecture/2026-11-22-business-to-tech-layers-and-qa-spine.md](architecture/2026-11-22-business-to-tech-layers-and-qa-spine.md) | **Business-to-Tech 3-Layer Mental Model & QA Spine:** Maps PM, BA, ProjM, Architect, UX, UI, Accessibility (a11y), Dev, and QA across 3 horizontal layers + QA as the vertical connecting spine, plus TypeScript `7.1.0-beta` opt-in cases. |
| [architecture/2026-11-22-exhaustive-role-tools-oss-cli-and-glossary.md](architecture/2026-11-22-exhaustive-role-tools-oss-cli-and-glossary.md) | **Exhaustive Role Tools, OSS Alternatives, CLI Matrix & Glossary:** Explains every abbreviation (`DSL`, `JDM`, `GoRules`, `ZEN Engine`, `C4`, `HITL`, `FNV-1a`, etc.), catalogs ~10 tools per role (including Braze $\rightarrow$ `Dittofeed`/`Laudspeaker`/`Novu`, `PostHog`, `Penpot`, `Axe`, `LikeC4`, `Schemathesis`) with links, and defines what belongs in 1 DB vs. external adapters. |
| [architecture/2026-11-22-verified-factory-line-and-hierarchical-nodes.md](architecture/2026-11-22-verified-factory-line-and-hierarchical-nodes.md) | **Verified Factory Line & Hierarchical Order:** Documents the 6-station `Poka-Yoke` conveyor belt with per-station QA gates, strict hierarchical ordering of nodes (L0/L1/L2) and roles, and integration of all documented CLIs and external adapters. |

---

## ⚖️ Architecture Decision Records (ADRs)

| Document | Description |
| :--- | :--- |
| [decisions/2026-11-20-anti-slop-control-plane-and-hybrid-db-adr.md](decisions/2026-11-20-anti-slop-control-plane-and-hybrid-db-adr.md) | **ADR — Anti-Slop Control Plane & Hybrid DB Spine:** Pivot from autonomous AI role-play to deterministic crystallization, 2026 graph-relational DB evaluation (PostgreSQL + AGE, DuckDB 2.0 + DuckPGQ, SurrealDB 3.0, SQLite), and the 5 essential database primitives. |

---

## 🛠️ Infra, Workflows & Toolchain Runbooks

| Document | Description |
| :--- | :--- |
| [docs-sop.md](docs-sop.md) | **Documentation SOP:** Directory layout, dual naming conventions, mandatory YAML frontmatter, and archiving lifecycle (aligned with `C:\x\docs\docs-sop.md`). |
| [infra/polyglot-pnpm-v12-guide.md](infra/polyglot-pnpm-v12-guide.md) | **Polyglot `pnpm v12.21` Runbook:** Concise developer guide for `python.enabled`, `cargo.enabled`, `E:\.pnpm-store\v11` same-drive hard-linking, `.venv`/`pylock.toml`, Windows `cargo` PATH setup, and TS 7 (`tsgo`) overrides. |
| [infra/2026-11-20-shiny-object-syndrome-2026-toolchains.md](infra/2026-11-20-shiny-object-syndrome-2026-toolchains.md) | **Grounded Nov 2026 Toolchain Audit:** Verified status and Adopt-vs-Wait matrix for TypeScript `7.0.2` / `7.1.0-beta` (`tsgo`), Rust `1.100.0`, and Python `3.15` / `3.16.0a2`. |

---

## Changelog

### 2026-11-22
- **Added:** [architecture/2026-11-22-verified-factory-line-and-hierarchical-nodes.md](architecture/2026-11-22-verified-factory-line-and-hierarchical-nodes.md) — Canonical Verified Factory Line model (6 stations + local QA gates), hierarchical node & role precedence, and unified tool/adapter wiring.
- **Added:** [architecture/2026-11-22-exhaustive-role-tools-oss-cli-and-glossary.md](architecture/2026-11-22-exhaustive-role-tools-oss-cli-and-glossary.md) — Full glossary of abbreviations/concepts, exhaustive role-by-role commercial/OSS/CLI catalog (including Braze $\rightarrow$ Dittofeed/Laudspeaker/Novu), and the 1-DB vs. external-adapter boundary rule.
- **Added:** [architecture/2026-11-22-business-to-tech-layers-and-qa-spine.md](architecture/2026-11-22-business-to-tech-layers-and-qa-spine.md) — Maps all business-to-tech roles (PM, BA, ProjM, Architect, UX, UI, a11y, Dev, QA) onto the 3-layer + QA-spine mental model and documents TypeScript `7.1.0-beta` cases.

### 2026-11-20
- **Adopted SOP:** Created [docs-sop.md](docs-sop.md) and [INDEX.md](INDEX.md) modeled on `C:\x\docs\docs-sop.md`, reorganizing all existing docs into `Core/`, `architecture/`, `decisions/`, and `infra/` with mandatory YAML frontmatter.
- **Added:** [infra/polyglot-pnpm-v12-guide.md](infra/polyglot-pnpm-v12-guide.md) documenting `pnpm 12.21.0` polyglot workspace mechanics across Python, Rust, and TypeScript.
- **Added:** [architecture/2026-11-20-role-cli-dsl-capabilities-and-adoption-matrix.md](architecture/2026-11-20-role-cli-dsl-capabilities-and-adoption-matrix.md) cataloging role-specific CLI/DSL tools, limitations, and Embed/Adapter/Skip decisions.
