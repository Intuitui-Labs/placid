---
title: "Implementing the canonical-bound agent workflow and zero-spend correction"
status: active
created: 2026-11-23
updated: 2026-11-24
author: Naveen
scribe: GPT-6.1-Sol
tags: [implementation, canonical-work, agent-affordance, applicability]
---

# Authorized correction

The user requested implementation of the agent-workflow audit recommendations and repair of its blocker. Canonical node `placid_workflow_correction_20261123` was registered under `placid_agent_workflow_audit_20261123` before source implementation. Scope, six acceptance criteria, architecture and interface contracts were recorded up front. The existing policy CRUD interface was used to change the cash-cap predicate from positive to nonnegative: zero means no discretionary spending. No permission to buy services was inferred.

The correction passed PM, BA, architecture and interface gates before source edits; runtime was left pending. The original failed audit receipts remain in history and node versions. After explicit work-type/rationale fields were implemented, both the correction and the original audit were re-evaluated under those semantics, reaching runtime without invented money or screens. See [the initial scope and configuration-change record](2026-11-23-governed-agent-work-intake.json).

## Implemented behaviour

- Canonical requirements and execution/QA records use one configured SQLite database. Existing `.placid/state.db` records are copied transactionally once; the old file remains a backup. ID collisions fail rather than silently replacing evidence. Old unbound changes are not retroactively certified.
- Governed project changes require a canonical binding. Tasks cannot complete and checks cannot run before the canonical prerequisite gates. Final ledger completion requires the canonical runtime gate as well as current checks and QA acceptance.
- New canonical nodes cannot supply their own advanced station or receipts. Default intake creates a durable, unapproved PM requirement, retaining the actual text without manufacturing acceptance criteria, architecture or screens. Automatic station advancement is rejected outside explicit demonstration mode.
- `work begin/resume/next/inspect/submit/reconcile/check/close` share the same controller. Root discovery walks parent directories; the launcher prefers the installed project virtual environment. `AGENTS.md` gives a short bootstrap instead of duplicating the QA catalog in every prompt.
- Next-action packets expose canonical identity, stage, version, scope, mandatory criteria, permitted tools, blockers and retrieval handles. If the packet cannot fit the requested character budget, it returns an explicit overflow blocker rather than dropping constraints. Full context and paged events remain inspectable.
- Versioned action submissions reject stale context. Canonical writes use transactional comparisons of the previous facets and station. Runtime acceptance additionally pins the ledger version and checks it under the same SQLite write lock, so a concurrent new task, question, failed check or rejected review cannot receive a stale canonical verification stamp. Stage advances accept an expected-state token. Completed action keys replay recorded results and cannot be reused with different content.
- Canonical subject facets participate in evidence fingerprints. Changing an upstream artifact resets downstream station approvals; prior snapshots retain the historical receipts. Source, policy or scope changes invalidate existing verification and reviews.
- Zero-spend work requires a rationale. CLI, research and documentation profiles require applicability reasons. Nonvisual work records why screen gates do not apply and must specify its interaction/research protocol. Research/documentation do not fabricate an implementation stack.
- The live audit API exposes `/api/work/{id}/next` over this same state. Existing specialist checks and HTTP evidence adapters remain reusable; no new SaaS connection or MCP server is claimed.

## Agent loop

```sh
python placid.py work begin my-work "Actual requirement" --kind cli
python placid.py work next my-work
python placid.py work inspect my-work --view schema
python placid.py work inspect my-work --view node
python placid.py work submit my-work --version VERSION --key UNIQUE_ACTION --facet pm --file pm.json
python placid.py work submit my-work --version NEW_VERSION --key UNIQUE_ADVANCE --advance
```

Submit the relevant facet and advance only when the active gate permits it. A nonvisual interface is specified in BA `spec_clauses`; it is not represented as fake screens. QA assertions must be declared before checks. At runtime, perform implementation and validation tasks, execute `work check`, record a scoped QA review referencing current evidence IDs, then invoke `work close`. A green check never supplies its own validation approval.

The current correction can be inspected with `work next placid-workflow-correction`, `work inspect placid-workflow-correction --view node`, and `work inspect placid-workflow-correction --view context`. The original audit is linked to `placid-agent-audit` once adopted into the shared execution record.

## Verification scope

The integration suite uses the actual controller, FastAPI routes, SQLite transactions and disposable Git repositories to exercise persistent identity, raw intake, zero-budget rationale, nonvisual applicability, caller-forged status rejection, canonical prerequisites, stale submissions, action retries, expected-state transitions, source/contract invalidation, output bounds, event paging, subdirectory recovery, migration and final runtime acceptance. Earlier vendor examples remain explicitly named demonstration helpers; their tests no longer define the production intake contract.

The actual correction and original audit are additionally driven through the canonical-bound controller. Runtime exports in `.placid/artifacts/` retain their current status, evidence and local review. Final acceptance is a runtime observation from those records, not a conclusion inferred merely from this document existing.

## Limits

This is a local governed workflow, not protection against an agent that can arbitrarily edit the database or controller. Role names remain declared locally, not authenticated organizational authority. Required remote checks, signed independent attestations, deployment protection, SaaS connectors and MCP/harness-specific adapters are not implemented by this change.

Transactions protect canonical writes and stale transitions. Actions are reserved before mutations, so a concurrent duplicate cannot execute the same action again. A crash after a side effect can leave a pending reservation; this blocks acceptance. `work reconcile` requires a current version, an observed-outcome summary and a matching persisted postcondition (or an unchanged pre-action node). Ambiguous outcomes remain blocked. This is local state reconciliation, not proof of who performed the action. Fully atomic command/outbox replay and distributed worker leases remain future work. Interrupted intake/checklist setup is resumable from its persisted initialization record. Full-repository fingerprinting remains conservative and may be expensive at scale.

Research/documentation work with no Git source diff can use the project's explicit `no_source_checks`; it still needs canonical gates, tasks, checks and QA review. An empty or invalid check policy cannot silently approve it. CI runs regression checks and exports candidate identity/test reports, but does not fabricate or import an approved canonical node from a transient checkout. Trusted remote evidence ingestion and merge protection remain external integration work.

The demonstration UI remains labelled by its existing source; this change does not convert all sample React views into a live project editor. The read-only change audit and new next-action endpoint use actual state. Browser rendering and production performance/security/restore readiness are not established by CLI integration tests. Independent release acceptance remains unavailable until trusted identity and remote attestation are implemented.

Configured Python checks execute using the active project interpreter and record the resolved command in evidence. This was corrected after the actual self-check caught a base-Python/virtual-environment mismatch.

The correction was resumed on 2026-11-24 from the existing canonical work, rather than registering a new unrelated change. A rejection replay retains its rejection status; successful retries cannot convert a rejected action into acceptance.
