---
title: "QA hierarchy, reusable process and scoped evidence acceptance"
status: active
created: 2026-11-23
updated: 2026-11-23
author: Naveen
scribe: Codex
tags: [qa, verification, validation, evidence, dogfood]
---

# What can be accepted?

A command returning zero is an execution observation. It is acceptable only as evidence for its declared claim, using a suitable method, on the correct source and policy version, within a stated time window. It does not establish whole-product correctness. Placid now separates `checks_passed`, per-evidence QA acceptance, validation review, and final change readiness.

Verification examines conformance to specified requirements. Validation examines fitness for users' intended tasks and environment. Testing provides information about quality and defects; QA governs and improves the process producing and assessing that information. QA includes requirement review, test design, execution controls, review of results, acceptance policy, and corrective learning. A QA procedure is not the same thing as a test suite.

The terminology and principles were checked against [ISTQB CTFL v4.0.1](https://istqb.org/wp-content/uploads/2024/11/ISTQB_CTFL_Syllabus_v4.0.1.pdf), published 2024-09-15 and accessed 2026-11-23. [NIST SSDF 1.1](https://csrc.nist.gov/pubs/sp/800/218/final), published February 2022 and accessed 2026-11-23, supports integrating secure development practices throughout the lifecycle. These references inform our own implementation; this project makes no certification or complete standards-conformance claim.

## Different hierarchies answer different questions

There is no universal number of QA layers. Test levels, quality attributes, workflow stages and authority are different axes. Conventional test levels include component, component integration, system, system integration and acceptance. Security, performance, accessibility and reliability cut across such levels.

Placid's configurable quality scopes are:

| Scope | Main obligation | Evidence and gaps |
| --- | --- | --- |
| Intent | Identify user task, expected benefit, risks and ambiguities | Acceptance scenarios and contextual validation; local review is not field research |
| Design | Preserve shared contracts, boundaries, ownership and compatibility | Design review, contract cases, threat and migration analysis |
| Component | Check local invariants, boundaries and failure handling | Unit/property/negative tests; syntax alone establishes parsing only |
| Integration | Verify actual seams, durable state, retries and idempotence | Real database/API/restart scenarios; disclose mocks |
| System | Check application journeys and relevant quality attributes | End-to-end/device/a11y/performance checks; current UI invariant checks do not prove rendering |
| Operations | Establish deployability, recovery and observability | Release identity, rollback/restore drills, alert exercises |
| Assurance | Verify QA's own adequacy and rejection behaviour | Meta-tests, evidence provenance, freshness and residual gaps |

A level without executable evidence is returned with empty coverage; a catalog checklist does not silently fill it. Project-specific acceptance criteria determine which gaps are blockers. The development profile does not require every scope and cannot be relabelled as production readiness.

Authority is represented separately: quality owner -> QA lead -> specialist -> executor, with reviewer reporting to the quality owner. These are responsibility lenses, not authenticated identities or mandatory staff positions. The schema validates parent references and cycles. Policy owners must control these declarations at a trusted boundary before relying on authority enforcement.

## Knowledge hierarchy

The versioned catalog contains principles, policies, rules, checklists, procedures, patterns, anti-patterns and heuristics. Parent relationships connect specific guidance to its policy and general purpose. Every item has a stable ID, kind, quality scope, text and enforcement label. Guidance is explicitly distinguished from executable predicates.

Each scope has its own checklist, testing patterns, cautions and prioritisation heuristics. The assurance scope includes testing the evaluator with missing, expired, mismatched and rejected evidence. Catalog entries and parent relationships are materialized in SQLite; reviews and decisions remain in the same durable ledger as changes.

## Procedure and acceptance

The default procedure is scope -> verification -> validation -> acceptance. A DAG supports independent branches and joins; `parallel_batches`, `ready_steps`, step definitions and states are queryable by an agent. A branch may select specific check IDs. The executor checks procedure prerequisites before each check and before recording validation; a later completed task cannot retroactively legalize an earlier out-of-order action. Independent branches are schedulable in parallel; the current command runner executes checks sequentially. We do not claim concurrent execution merely because a graph has parallel branches.

Scope requires a recorded work checklist, mapped changes and resolved questions. Execution produces source-bound observations. QA checks the claim, method, explicit acceptance criterion, policy digest and observation time. Validation requires a recorded reviewer summary with limitations and the exact current evidence IDs. Acceptance also requires all work tasks complete. A new matching rejection overrides an earlier acceptance. Source changes, policy changes and expired evidence invalidate applicability.

Reviews are declared local assessments, not proofs of correctness. The development profile permits this limited assurance. The release profile requires remote executable evidence and independent validation; a locally supplied actor name or `independent-validation` label cannot satisfy independence. A trusted external identity/attestation integration is not yet implemented, so release acceptance remains blocked. This is a boundary, not an implemented certification system.

## Commands and integration

```sh
python placid.py qa catalog --kind principle
python placid.py qa catalog --level integration --kind anti-pattern
python placid.py qa catalog --parent assurance-policy
python placid.py qa workflow placid-qa-hierarchy
python placid.py qa assess placid-qa-hierarchy
python placid.py qa assess placid-qa-hierarchy --mode release
```

After inspecting actual evidence, record a scoped validation assessment:

```sh
python placid.py qa review CHANGE --actor REVIEWER \
  --summary "Basis of the assessment and user scenario checked" \
  --limitations "What has not been demonstrated" --evidence ID1 ID2
```

`--verdict reject` records a rejection. `--kind independent-validation` records the declaration but does not establish trust or unlock release acceptance. `qa assess` exits nonzero on rejection; `qa workflow` provides the same report without using its exit status as an acceptance gate.

Read-only endpoints expose `/api/qa/catalog` with kind/level/parent filters and `/api/changes/{id}/qa`. The human audit page includes QA evidence judgments, reasons, gaps, workflow state and reviews. It reads the same records as the CLI.

## Default adoption by other applications

Placid uses `.placid/qa.json` for its own development. `qa init` installs the reusable `services/engine-py/qa_defaults.json` into another project with an existing `.placid/project.json`. It refuses to overwrite an existing profile. The template carries the general catalog, roles and default process, but deliberately contains no invented project-specific claims. Unregistered evidence claims block QA acceptance until the application's check IDs have appropriate claim/method/level/acceptance/limitations declarations.

Once QA is adopted, a persistent adoption marker and the project policy prevent silently deleting the profile to downgrade acceptance. Existing legacy callers that have never adopted QA and do not require it still function, but their status explicitly says QA is disabled and no assurance is claimed. Their checks cannot be advertised as having passed this QA process. A consuming application must opt into and configure the default; installing the profile does not automatically prove its quality.

## Self-application and remaining limits

The actual change `placid-qa-hierarchy` contains tasks to define policy, implement the evaluator and verify it. Required obligations include QA evaluator tests, change-control tests, existing engine tests, Python syntax and existing UI checks. QA acceptance remains false after successful execution until the scoped review and task requirements are satisfied.

Meta-tests challenge missing claims, stale policy, old evidence, bad review references, rejected reviews, false independence declarations, malformed hierarchy and cyclic procedures. They verify the checker against known failures; they do not prove it contains no defects. The regression suites and review summaries state their own limits.

The CI workflow exports executable evidence and QA state; it no longer fabricates a validation review or claims final acceptance merely from green jobs. Protected merge policy and trusted independent review integration remain external work. A policy owner with unrestricted write access can still weaken policy. Audit records are locally mutable, not cryptographically immutable. Operational drills, representative user validation, browser rendering and production performance/security reviews remain unverified unless added as real checks and evidence.
