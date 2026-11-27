---
title: "Placid governing its own change-control implementation"
status: superseded
created: 2026-11-23
updated: 2026-11-23
author: Naveen
scribe: Codex
tags: [dogfood, change-control, adapters, evidence]
---

> Follow-up implementation: [Response commitments and execution](2026-11-23-follow-through.md). The text below records the initial implementation; its adapter and integration limitations are historical.

# Actual change: persistent obligations for Placid itself

The former `uag dogfood-feature` demonstrates a seeded vendor journey. This change adds a separate, dependency-free CLI for real Git changes to this repository. It does not replace the existing graph APIs or pretend the two models are already synchronized.

## Reproduce

From the repository root, before accepting a change:

```sh
python placid.py start self-change "Implement durable change obligations in Placid"
python placid.py finish self-change
python placid.py verify self-change
python placid.py finish self-change
python placid.py audit self-change
```

Start captures HEAD as the baseline; use `--base <commit>` for an already committed change. Missing evidence makes `finish` exit 1. Verification runs the configured executable checks. Each invocation opens the same SQLite database, allowing a new agent/process to continue. Reusing an ID is rejected, preserving its original intent and baseline.

## Model and boundaries

`.placid/project.json` declares actual repository components, paths, consumer-to-foundation dependencies and executable checks. SQLite materializes components, dependency edges and per-change obligations; it retains changes, check evidence and chronological events. Impact propagates from changed foundations to declared consumers, including transitive dependencies. Unmapped files block acceptance rather than silently escaping checks.

The current command adapter accepts an argument array (no shell interpolation), timeout and exit status. Existing test suites and SaaS CLIs can participate by providing executable checks. They must return failure when their required remote result is unavailable or fails. No SaaS connector, credential management, remote attestation or plugin marketplace is implemented here. A later adapter can implement the same evidence contract; unknown adapters currently fail closed.

Evidence records command, output, status and a SHA-256 fingerprint of all Git-tracked and nonignored untracked file contents. Edits, deletions and policy changes invalidate it. A check that mutates source cannot pass. Fingerprinting the whole repository is deliberately conservative until trustworthy finer-grained input tracking exists. Runtime databases, caches and generated artifacts are ignored; policy is tracked. Secrets should not be printed by check commands: recorded output is not redacted.

Completion is computed each time, not a permanent green flag. The event log records both blocked and accepted attempts. These are local records, not signed or immutable attestations. Concurrency and adversarial modification of SQLite/policy are outside this first implementation's trust boundary.

## Verification and adoption

The tests exercise temporary real Git repositories, durable SQLite connections, subprocess failures, timeouts, source mutation, evidence invalidation, dependency propagation and unmapped paths. The self-change uses this same mechanism against the real files introduced here. Syntax checking is explicitly weaker than full engine integration testing.

A pull-request workflow derives obligations against the PR base and uploads the audit. UI and Rust checks require their actual toolchains; this workflow currently installs Python only, so changes requiring unavailable tools fail closed. Add toolchain setup as those areas are adopted. Configure a required remote check and protect policy/workflow files before relying on this as a merge boundary. A workflow supplied by an untrusted PR is not an independent verifier.

## Next useful increments

Connect change IDs to canonical node IDs without coupling the stdlib core to demo runtime dependencies. Add an API and human UI over the same records. Expand component mapping incrementally, add independent remote evidence adapters, and enforce trusted policy at CI/merge boundaries. Do not infer that unregistered obligations or semantic dependencies have been discovered automatically.
