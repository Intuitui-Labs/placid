---
title: "Executing Placid's preceding response commitments"
status: active
created: 2026-11-23
updated: 2026-11-23
author: Naveen
scribe: Codex
tags: [implementation, dogfood, workflow, adapters]
---

# Scope and source

[The preceding two responses](2026-11-23-response-commitments.md) are preserved as source text, followed by a commitment inventory. This implementation applies that inventory to Placid itself. The baseline is commit `4a2fe9d`; the change includes the first implementation and this follow-through, since the earlier work was uncommitted.

## Execution plan and implemented result

| Commitment | Implemented mechanism | Acceptance evidence |
| --- | --- | --- |
| Project state survives conversation loss | SQLite tasks, task prerequisites, records, events and evidence | New connection reconstructs context and ready tasks |
| Agent workflow has a persistent checklist | `task`, `complete-task`, prerequisite ordering; open tasks block completion | Out-of-order completion rejected |
| Decisions, assumptions and uncertainty stay explicit | `record` with decision/assumption/question/reference/resolution kinds | Unresolved question blocks completion until referenced resolution |
| Foundation changes bring consumers into scope | Most-specific file ownership, validated dependency DAG, transitive impact closure | Dependency tests and actual core -> engine -> UI obligations |
| Existing tools remain pluggable | Command adapter and HTTP JSON evidence adapter | Real subprocess tests and local HTTP verifier tests |
| Evidence belongs to the actual work | SHA-256 source snapshot, policy included, executable modes and symlink identity | Changed/deleted files, policy edits, permissions and mismatched remote results rejected |
| Humans can inspect the same state | Read-only FastAPI adapter and `/changes` audit UI | API integration tests; browser rendering could not be verified in this runtime |
| Integrate with the existing project | Router mounted in existing engine; existing React header links to audit; Vite proxy | Existing Python integration suite and UI verification |
| Promote only verified work | `finish` recomputes readiness; PR workflow invokes checks and exports audit | Actual missing/stale gate rejection and final acceptance |

## Reproduce this real change

```sh
python placid.py context placid-follow-through
python placid.py audit placid-follow-through
python placid.py serve --port 8010
```

Open `http://127.0.0.1:8010/changes`. The existing engine also mounts the same read-only routes when run from this repository. CLI writes and the human view read the same `.placid/state.db`. API calls use short-lived SQLite connections. There is no independent UI state or mock project content.

For a subsequent change:

```sh
python placid.py start change-id "Intent" --base HEAD
python placid.py task change-id implement "Implement the bounded change"
python placid.py task change-id validate "Review evidence" --after implement
python placid.py record change-id decision "Chosen approach and why" --reference path/to/source
python placid.py complete-task change-id implement "What actually changed"
python placid.py verify change-id
python placid.py complete-task change-id validate "Reviewed the recorded check results"
python placid.py finish change-id
```

`verify` exits according to executable checks. `finish` additionally requires a completed work checklist and no unresolved questions. To resolve a question, add a `resolution` record whose `--reference` is the question's numeric `seq` from context. These records are explicit decision summaries, not hidden model reasoning.

## Adapter contract

Policy components declare owned paths, `depends_on` and required check IDs. Checks can originate at any component layer. A command adapter uses `argv`, `timeout_seconds`, captured exit status and output. Existing test tools, issue tracker CLIs and SaaS verification CLIs can implement this boundary without changing the core.

An `http-json` adapter uses a configured `url`, optional `token_env`, and timeout. URLs may contain `{change_id}`, `{check_id}` and `{fingerprint}`. A remote verifier must return JSON identifying the exact input it checked:

```json
{"status":"passed","change_id":"the-current-change-id","check_id":"the-required-check-id","fingerprint":"the-exact-source-fingerprint"}
```

A generic URL returning success is insufficient. Missing credentials, timeout, malformed data, unknown adapters and mismatched source or change IDs fail closed. The remote service's honesty and authenticated transport remain trust assumptions. No particular SaaS integration is claimed without configuring and testing that service. Captured tool output can contain secrets; configure tools accordingly.

## Trust boundaries and deliberate limits

This is an auditable local workflow, not a tamper-proof security product. An agent with filesystem access can modify local policy, SQLite and code. Protected independently owned policy and required remote CI remain necessary for a genuine merge boundary. The PR workflow is supplied but has not been run on GitHub or made a required branch check. Its dependency installers require network access.

Dependency discovery is declared, not omniscient. Unmapped files block acceptance; incorrect declared relationships can still omit semantic impact. Full-repository evidence invalidation is conservative. There is no concurrent agent lease/locking protocol, immutable remote event log, task reopening cascade, native SaaS connector, or semantic equivalence proof. Existing canonical graph nodes remain a separate domain model; references can identify them, but automatic bidirectional synchronization is not implemented.

The dashboard is read-only. Mutations and verification are intentionally available through the CLI; opening an audit page cannot execute a project command. The standalone server binds localhost. Do not expose the unauthenticated engine/audit service publicly.

## Verification

The new core suite contains 16 tests; together with five existing engine integration tests, 21 pass. Existing TypeScript checking and UI verification pass. The configured self-verification records exact command outputs and input fingerprints in `.placid/artifacts/follow-through-audit.json`. The recorded self-change demonstrates blocked completion before evidence and blocked completion after a temporary source mutation. Artifacts and runtime SQLite are ignored; reusable policy and implementation are tracked in Git.

Browser verification was attempted with Playwright. Downloading its bundled browser was denied; the installed Chromium then failed because the runtime denied its socket operation. The page is served and API-tested, but visual rendering is not claimed as verified.
