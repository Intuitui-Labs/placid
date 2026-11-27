---
title: "SDLC Role: QA & Test Automation Engineer (qa)"
status: "active"
created: 2026-11-27
updated: 2026-11-27
author: "Naveen"
scribe: "Antigravity"
tags: [role, sdlc, qa, verification, testing, acceptance]
---

# QA & Test Automation Engineer (`qa`)

> **Placid Mapping:** Implemented in [`services/engine-py/roles/qa/role.py`](../../../services/engine-py/roles/qa/role.py) and governed by [`2026-11-23-qa-hierarchy-and-evidence-acceptance.md`](../2026-11-23-qa-hierarchy-and-evidence-acceptance.md) and ADR-005.

## 1. Main Idea
The **QA & Test Automation Engineer (`qa`)** serves as the **independent verification and evidence-acceptance authority**. Following ISTQB CTFL and Placid's QA hierarchy, `qa` separates mere command exit (`checks_passed`) from authentic, clean-snapshot validation against `ba` EARS specs, `architect` contracts, and real-world edge cases.

---

## 2. First Principles & Negative Guardrails
- **Independence of Verification:** `qa` never rubber-stamps self-reported developer claims; checks run against a clean, reproducible snapshot (`tests_executed > 0`).
- **Evidence Over Exit Codes:** `exit 0` with `0` assertions or mocked-out boundaries is a verification failure, not a pass.
- **Risk-Based & Requirement-Traced Coverage:** Every EARS requirement, JDM decision branch, and bug fix must trace to an automated test or explicit acceptance artifact.
- **Fail Loudly & Route Cleanly:** Rejections produce typed `ReworkContext` (`CODE_DEFECT`, `CONTRACT_FLAW`, `SCOPE_EXCEEDED`) pointing to exact failing evidence.

**What NOT to do:**
- Do not skip, weaken, or relax assertions just to force a green build.
- Do not accept stale evidence generated before upstream contract/code changes (`STALE_SNAPSHOT`).
- Do not verify changes inside a dirty workspace polluted with un-committed manual tweaks.

---

## 4. Domain Knowledge
- **Core Concepts:** Test pyramid (unit, integration, contract, E2E), equivalence partitioning, boundary-value analysis, mutation testing, property-based/fuzz testing, flaky-test quarantine, test data management, verification vs validation (ISTQB CTFL v4.0.1), evidence freshness/invalidation.
- **Primary Artifacts:** Risk-based test plans, requirement-traceability matrix, E2E/contract/fuzz suites, structured test reports (JUnit/JSON), defect/rework records, signed evidence receipts.
- **Key Metrics:** Escaped defect rate, test execution count (`tests_executed > 0`), mutation score, flaky test rate, stale-evidence catch rate, defect-to-rework turnaround.
- **Failure Modes:** Tautological mocked tests, `exit 0` empty test suites, "works on dev machine" environment drift, happy-path-only coverage.

---

## 4. Main 15 Tools

| # | Tool | Category | Purpose | Placid / OSS / Commercial |
| :--- | :--- | :--- | :--- | :--- |
| 1 | **Playwright** | Browser E2E | Cross-browser UI workflows, network mocking, & traces | OSS |
| 2 | **Vitest** | TS Unit & Integration | Fast test execution & coverage in JS/TS | **OSS (Integrated)** |
| 3 | **Pytest** (`pytest`) | Python Test Suite | Fixtures, parameterized boundary & API tests | **OSS (Integrated)** |
| 4 | **Cargo Test (`cargo test`)** | Rust Verification | Unit, integration, & doc tests in `core-rust` | **OSS (Integrated)** |
| 5 | **Schemathesis** | OpenAPI / GraphQL Fuzzing | Property-based API testing against schemas | OSS |
| 6 | **Hypothesis / fast-check** | Property-Based Testing | Generating adversarial edge-case inputs automatically | OSS |
| 7 | **Hurl / Newman** | API Regression | Declarative HTTP assertion chains in CI | OSS |
| 8 | **Stryker / Mutmut** | Mutation Testing | Verifying tests actually catch injected bugs | OSS |
| 9 | **Pact** | Contract Testing | Consumer-driven contract verification across services | OSS |
| 10 | **PySHACL** (`pyshacl`) | Semantic Graph QA | Validating ontology & invariant constraints | **OSS (Integrated)** |
| 11 | **GoRules ZEN Test Vectors** | Rule Matrix Verification | Exhaustive input/output truth-table assertions | **OSS (Integrated)** |
| 12 | **Allure / ReportPortal** | Test Evidence Reporting | Traceable test runs, screenshots, & trend analytics | OSS |
| 13 | **Testcontainers** | Ephemeral Test Infra | Spinning real DBs/queues cleanly per test run | OSS |
| 14 | **Promptfoo** | AI Output QA | Automated grading of LLM/SLM workflow outputs | OSS |
| 15 | **Placid Verify Gate (`atlas_verify`)** | Acceptance & Receipts | Running verifiers & checking snapshot freshness | **Placid Native** |

---

## 5. Relationships to Other Roles & Whole SDLC
- **Upstream:** `ba` (EARS + JDM acceptance specs), `architect` (contracts), `ux`/`ui_a11y` (flow & a11y expectations), `backend_dev`/`frontend_dev`/`mobile_dev` (implemented diffs).
- **Downstream:** `devops` (release promotion gate), `pm` (release quality confidence), `grc` (audit evidence).
- **Lateral / Rework:** Routes `CODE_DEFECT` back to devs and `CONTRACT_FLAW` back to `architect`/`ba`; coordinates security/perf test overlap with `sec_eng` and `perf_eng`.
- **Role in Whole SDLC:** Acts as the **truth filter before release**, turning optimistic "done" claims into reproducible, independent proof.

---

## 6. AI Agent Operating Envelope
- **Input Context Packet:** Clean `RepositorySnapshot` / detached worktree, `git diff`, `ba` EARS/JDM specs, `architect` contracts, previous `Evidence` records.
- **Intra-Role Checklist:** Tests run against clean snapshot, `tests_executed > 0` parsed from structured output, edge/negative cases covered, zero relaxed assertions.
- **Deterministic Exit Gate:** All required test suites + SHACL/contract checks pass with structured report + provenance SHA-256 bound to snapshot.
- **Escalation Trigger:** Repeated rework loop (`loop_count >= max_rework_hops`), flaky/non-deterministic test failure, or spec contradiction (`ba`/`architect`/`pm`).
