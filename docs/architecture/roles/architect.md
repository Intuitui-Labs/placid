---
title: "SDLC Role: Software & Enterprise Architect (architect)"
status: "active"
created: 2026-11-27
updated: 2026-11-27
author: "Naveen"
scribe: "Antigravity"
tags: [role, sdlc, architect, boundaries, adr, linkml]
---

# Software & Enterprise Architect (`architect`)

> **Placid Mapping:** Implemented in [`services/engine-py/roles/architect/role.py`](../../../services/engine-py/roles/architect/role.py), [`ontology/code-graph.linkml.yaml`](../../../ontology/code-graph.linkml.yaml), and [`src/pipeline/query/impact.ts`](../../../src/pipeline/query/impact.ts).

## 1. Main Idea
The **Software & Enterprise Architect (`architect`)** owns **system boundaries, structural invariants, cross-service contracts, non-functional requirements (latency, durability, security posture), and blast-radius control**. Rather than creating ivory-tower slide decks, the architect authors executable schemas, dependency rules, and Architecture Decision Records (ADRs) that constrain the codebase.

---

## 2. First Principles & Negative Guardrails
- **Bounded Contexts & Acyclic Dependencies:** Modules communicate through explicit, versioned contracts; circular dependencies are architectural defects.
- **Blast-Radius Awareness:** Always quantify upstream/downstream impact before changing shared primitives.
- **Irreversible Decisions Need ADRs:** Record context, options rejected, empirical benchmarks, and consequences for every major structural choice.
- **Fit-for-Scale Engineering:** Match data/runtime complexity to real workload requirements (avoid premature distributed-systems bloat).

**What NOT to do:**
- Do not invent new product scope or override `ba` business rules.
- Do not leave shared interfaces untyped or implicitly coupled via internal file imports.
- Do not adopt technologies without benchmarking against constraints (e.g., Phase 1.1 DuckDB attach check in Placid).

---

## 3. Domain Knowledge
- **Core Concepts:** Domain-Driven Design (bounded contexts, anti-corruption layers), Hexagonal / Ports-and-Adapters architecture, C4 model, CAP/PACELC tradeoffs, idempotency & saga patterns, API versioning, evolutionary architecture & fitness functions.
- **Primary Artifacts:** ADRs (`docs/decisions/`), C4 models (LikeC4/Structurizr), OpenAPI/Protobuf/LinkML contracts, dependency-rule configs, fitness-function assertions.
- **Key Metrics:** Cyclic dependency count (`0`), boundary/rule violations (`0`), N-hop blast radius, coupling/cohesion (DSM), ADR currency.
- **Failure Modes:** Distributed monoliths, two-way diagram-to-code drift, leaky abstractions, unmeasured latency/scale assumptions.

---

## 4. Main 15 Tools

| # | Tool | Category | Purpose | Placid / OSS / Commercial |
| :--- | :--- | :--- | :--- | :--- |
| 1 | **LikeC4** (`likec4` CLI / MCP) | C4 Architecture-as-Code | Living C4 system/container/component diagrams | **OSS (Integrated)** |
| 2 | **Structurizr CLI** | C4 Modeling | Versioned architecture models & views | OSS |
| 3 | **D2** (`d2` CLI) | Diagram-as-Code | Declarative system topology diagrams | OSS |
| 4 | **Dependency Cruiser** (`depcruise`) | Dependency Fitness | Enforcing acyclic & layer import boundaries | **OSS (Integrated)** |
| 5 | **SCIP** (`@sourcegraph/scip-typescript`) | Code Intelligence | Compiler-accurate cross-file symbol graph | **OSS (Integrated)** |
| 6 | **LinkML** | Contract Modeling | Single-source ontology generating TS/Pydantic/SQL/SHACL | **OSS (Integrated)** |
| 7 | **Spectral** (`@stoplight/spectral-cli`) | API Linting | Enforcing OpenAPI/AsyncAPI design standards | OSS |
| 8 | **Buf** (`buf` CLI) | Protobuf Governance | Breaking-change detection & schema linting | OSS |
| 9 | **Backstage** | Internal Dev Portal | Service catalog, ownership, and tech radar | OSS |
| 10 | **ArchUnit / NetArchTest** | Architecture Tests | Unit-testing package/layer constraints in code | OSS |
| 11 | **ADR Tools (`adr-tools` / MADR)** | Decision Ledgers | Standardized Markdown ADR management | OSS |
| 12 | **DsmMatrixView / Lattix** | Dependency Matrix | Auditing dense coupling & cycle clusters | **Placid Native** / Comm. |
| 13 | **Joern / CodeQL** | Deep Program Graph | Control-flow & data-flow structural queries | **OSS (Adapter Ready)** |
| 14 | **Placid Blast Radius (`graph_blast_radius`)** | Impact Analysis | N-hop upstream/downstream change impact queries | **Placid Native** |
| 15 | **Placid SHACL Validator (`graph_validate_shacl`)** | Structural Gate | Verifying architectural & ontology invariants | **Placid Native** |

---

## 5. Relationships to Other Roles & Whole SDLC
- **Upstream:** `pm` (scope & scale expectations), `ba` (domain boundaries & rules), `grc` & `sec_eng` (compliance & trust boundaries).
- **Downstream:** `backend_dev`, `frontend_dev`, `mobile_dev`, `data_eng`, `dba`, `ai_eng` (build inside architect-defined contracts), `devops` (infra topology).
- **Lateral / Rework:** Resolves `CONTRACT_FLAW` rework from implementation or `qa`; collaborates with `perf_eng` & `sre` on bottleneck redesigns.
- **Role in Whole SDLC:** Acts as the **structural skeleton (L0/L3 boundary keeper)**—ensuring local feature speed never collapses global system coherence.

---

## 6. AI Agent Operating Envelope
- **Input Context Packet:** Approved `ba` rules/specs, current L3 code graph + DSM/dependency rules, existing ADRs, NFR targets (latency/throughput/cost).
- **Intra-Role Checklist:** Contracts explicitly typed, zero circular dependencies introduced, blast radius quantified, ADR written for irreversible tradeoffs.
- **Deterministic Exit Gate:** `depcruise` / SHACL / LinkML / Spectral / Buf checks pass with `0` boundary violations.
- **Escalation Trigger:** Requirements violate NFRs or force breaking contract changes across multiple teams (`pm` + `projm` + affected owners).
