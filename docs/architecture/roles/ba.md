---
title: "SDLC Role: Business Analyst (ba)"
status: "active"
created: 2026-11-27
updated: 2026-11-27
author: "Naveen"
scribe: "Antigravity"
tags: [role, sdlc, ba, jdm, ears, rules]
---

# Business Analyst (`ba`)

> **Placid Mapping:** Implemented in [`services/engine-py/roles/ba/role.py`](../../../services/engine-py/roles/ba/role.py), [`services/engine-py/sdd_ears.py`](../../../services/engine-py/sdd_ears.py), and GoRules `zen-engine`.

## 1. Main Idea
The **Business Analyst (`ba`)** eliminates ambiguity between human intent and executable logic. This role translates `pm` outcomes and `grc` regulations into **deterministic business rules (GoRules JDM decision tables)**, **EARS-syntax requirements**, **domain state transitions**, and **exhaustive edge-case acceptance criteria**.

---

## 2. First Principles & Negative Guardrails
- **Zero Unhandled Branches:** Every decision input combination must resolve deterministically (explicit hit policy + fallback/escalation row).
- **EARS Precision:** Requirements must follow verifiable triggers and responses (*"When `<trigger>`, if `<precondition>`, the system shall `<response>`"*).
- **Progressive Crystallization:** Repeated LLM/human judgement patterns should be crystallized into zero-token Tier-0 JDM rules.
- **Policy-Code Separation:** Keep business thresholds and routing logic in inspectable decision models rather than burying them in imperative code.

**What NOT to do:**
- Do not leave "etc.", "TBD", or ambiguous natural language inside acceptance criteria.
- Do not hardcode implementation details (SQL indexes, React hooks, container configs).
- Do not bypass `grc` regulatory constraints when simplifying decision tables.

---

## 3. Domain Knowledge
- **Core Concepts:** Decision Model and Notation (DMN / GoRules JDM), Easy Approach to Requirements Syntax (EARS), Domain-Driven Design (Ubiquitous Language, Bounded Contexts), state-transition matrices, boundary-value analysis, BPMN process modeling.
- **Primary Artifacts:** EARS requirement specs, `.jdm.json` decision tables, domain glossary & ontology atoms (`D`/`P`/`C`), Given-When-Then acceptance scenarios, exception matrices.
- **Key Metrics:** Unhandled decision path count (`0`), requirement ambiguity defects, rule coverage %, crystallization ratio (Tier-0 rules vs LLM calls).
- **Failure Modes:** Contradictory rules, missing boundary values (`0`, `null`, negative, max), silent default approvals on unknown states.

---

## 4. Main 15 Tools

| # | Tool | Category | Purpose | Placid / OSS / Commercial |
| :--- | :--- | :--- | :--- | :--- |
| 1 | **GoRules ZEN Engine** (`zen-engine`) | Rule Evaluation | Sub-ms Rust evaluation of JDM decision tables | **OSS (Integrated)** |
| 2 | **GoRules JDM Editor** (`@gorules/jdm-editor`) | Rule Authoring | Visual spreadsheet-style decision table editor | OSS |
| 3 | **SDD EARS Parser** (`sdd_ears.py`) | Requirement Linting | Parses and validates EARS requirement syntax | **Placid Native** |
| 4 | **Camunda 8 / Zeebe Modeler** | Process Modeling | BPMN 2.0 + DMN enterprise process & rule diagrams | OSS / Commercial |
| 5 | **Flowable** | Case & Process | CMMN adaptive case management & DMN modeling | OSS |
| 6 | **Cucumber / Gherkin** (`pytest-bdd`) | BDD Specifications | Executable Given-When-Then behavior specs | OSS |
| 7 | **LinkML** | Domain Ontology | Defining domain entities, enums, and constraints | **OSS (Integrated)** |
| 8 | **SHACL / `pyshacl`** | Constraint Validation | Machine-checking domain graph invariants | **OSS (Integrated)** |
| 9 | **NocoDB / Baserow** | Domain Tables | Collaborative structured rule & data matrices | OSS |
| 10 | **dbt-core** | Business Metrics | Canonical metric definitions in analytics layer | OSS |
| 11 | **Metabase** | Exploratory BI | Validating historical edge-case distributions | OSS |
| 12 | **DuckDB** | Data Profiling | Fast SQL inspection of real-world edge-case data | **OSS (Integrated)** |
| 13 | **Alloy Analyzer** | Formal Logic | Verifying consistency of state/rule invariants | **OSS (Integrated)** |
| 14 | **CUE** (`cue`) | Schema & Policy | Unifying constraints, defaults, and rule validation | **OSS (Integrated)** |
| 15 | **Open Policy Agent (OPA / Rego)** | Declarative Policy | Expressing fine-grained eligibility & rule logic | OSS |

---

## 5. Relationships to Other Roles & Whole SDLC
- **Upstream:** `pm` (approved goals/KPIs/scope), `grc` (regulatory rules), `ux` (user journey exceptions).
- **Downstream:** `architect` (models schemas/APIs around domain rules), `backend_dev` (integrates JDM/domain invariants), `qa` (derives boundary & BDD tests from EARS/JDM).
- **Lateral / Rework:** Works closely with `ai_eng` to crystallize repetitive agent routing into JDM tables; escalates scope gaps back to `pm`.
- **Role in Whole SDLC:** Acts as the **semantic translator (L0 → L1)**, turning human business intent into deterministic truth tables and testable specs.

---

## 6. AI Agent Operating Envelope
- **Input Context Packet:** Approved `pm` charter, existing LinkML/ontology definitions, current `.jdm.json` tables, `grc` constraints.
- **Intra-Role Checklist:** Every requirement written in EARS, every rule branch covered with boundary cases, ubiquitous glossary terms linked to L0 atoms.
- **Deterministic Exit Gate:** `zen-engine` evaluation passes test vector matrix + `sdd_ears.py` syntax valid + SHACL/CUE validation clean.
- **Escalation Trigger:** Conflicting business policies, undefined financial/risk thresholds, or regulatory interpretation questions (`pm` / `grc`).
