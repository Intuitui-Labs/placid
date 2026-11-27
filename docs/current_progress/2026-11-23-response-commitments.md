---
title: "Previous responses and implementation commitments"
status: active
created: 2026-11-23
updated: 2026-11-23
author: Naveen
scribe: Codex
tags: [dogfood, commitments, audit, implementation]
---

# Previous responses and implementation commitments

The following two sections preserve the assistant's two final responses immediately preceding the user's request to implement the commitments. They are historical statements, not a fresh assertion that every proposed capability exists. Citation markers and workspace links are retained as they appeared in the conversation.

## Response 1: researched direction

**Yes. This clarifies Placid’s direction much better: the project needs durable structure outside the agent’s context window, so correct work does not depend on the agent remembering everything.**

My earlier answer put too much emphasis on the factory’s stages. Your central concern is what happens **between changes, across sessions, and underneath features**.

Even an app generated in one shot immediately becomes an existing system. The next change must respect decisions and dependencies established during the first build. Over time, the conversation becomes “token soup”: requirements, discoveries, abandoned ideas and current facts coexist without reliable relationships or status.

Placid would give that accumulated work a persistent structure.

**Your anatomy analogy fits**

| Part | What it represents in Placid |
|---|---|
| **Skeleton** | Contracts, architectural boundaries, invariants and legal workflow transitions |
| **Fascia / connective tissue** | Relationships connecting requirements, shared foundations, features, code, tests and decisions |
| **Muscles** | Agents reasoning, investigating, implementing and repairing |
| **Skin and senses** | Human interfaces, tools, monitoring and feedback from actual use |

The muscles can become stronger as models improve. The structure still matters: it tells them what they are acting on, what connects to it, and what must remain intact.

For example, a feature is a vertical slice through screens, APIs and storage. But authentication, tenancy, navigation, migrations and observability are shared foundations. **A feature inherits obligations from the foundations it touches.** Those obligations should not have to be rediscovered from a conversation.

**The concrete behaviour you’re asking for**

Suppose you say:

> “Add bulk vendor payouts.”

An agent might focus on the upload screen, payout API and success message. But the existing system might require:

- Tenant isolation on every vendor lookup.
- Permission checks for initiating payouts.
- Idempotency to prevent duplicate payments.
- Audit events for financial actions.
- Compatibility with existing individual payouts.

Placid should already know those relationships—or explicitly mark them as unknown. Starting this change should bring the applicable obligations into scope.

The workflow would then behave roughly like this:

1. Record the requested change against a particular repository revision.
2. Identify affected features and shared foundations.
3. Assemble the relevant contracts, decisions, source locations and unresolved questions.
4. Create persistent implementation and verification obligations.
5. Let the agent investigate and implement.
6. Run checks and collect evidence against the resulting revision.
7. Permit completion or promotion only when the applicable obligations are satisfied.

If the conversation ends after step five, a fresh agent should be able to ask:

> “What is this change, what is already done, and what remains required?”

The answer comes from durable project state.

The checklist is therefore **derived from relationships and policy**, with additional tasks discovered during work. It is more than an agent writing itself a to-do list.

**Existing projects already cover substantial parts of this**

I searched current project documentation. These are the most relevant pieces I found; this is a comparison of documented mechanisms, rather than a hands-on evaluation of every tool.

| Project | Relevant mechanism | Where it fits |
|---|---|---|
| [Beads](https://github.com/gastownhall/beads) | Persistent, dependency-aware task graph; CLI commands for ready work, claiming tasks and recording project facts | Work surviving sessions and agent handovers |
| [OpenSpec](https://github.com/Fission-AI/OpenSpec) | Change proposals, scenarios, designs and tasks for existing systems; updates specifications as changes are archived | Keeping intended behaviour and changes explicit |
| [GitHub Spec Kit](https://github.com/github/spec-kit) | Executable YAML workflows combining agent commands, shell steps, control flow and review gates, with persisted resumable runs | A concrete workflow skeleton |
| [LangGraph](https://docs.langchain.com/oss/python/langgraph/persistence) | Checkpoints for workflow state and stores for information shared across threads | Agent execution and continuity |
| [Temporal](https://docs.temporal.io/durable-execution) | Event history and replay to recover workflow progress after failures | Durable orchestration |
| [Nx](https://nx.dev/docs/features/ci-features/affected) | Uses repository changes and dependency information to identify affected tasks | Computing part of the technical impact |
| [GitHub Agentic Workflows](https://github.github.io/gh-aw/introduction/architecture/) | Separates agent execution from privileged jobs that publish changes | Enforcing boundaries around consequential actions |

Beads directly targets the problem of agent memory becoming scattered plans. OpenSpec explicitly targets brownfield development and also documents shared requirements across repositories. These are close neighbours to your idea. genui{"citation":{"refs":["turn807583843view0","turn807583843view1"]}}

Spec Kit is particularly relevant because its current workflow system goes beyond prompt templates: it supports persisted runs, shell execution, control flow and resumable review gates. **Placid should study or reuse that machinery before building another general workflow runner.** genui{"citation":{"ref":"turn559765560view2"}}

LangGraph and Temporal address continuity of execution. They do not automatically know that a change to your tenant resolver creates obligations for every tenant-scoped feature. Nx contributes dependency-based impact analysis, but business obligations need additional relationships. genui{"citation":{"refs":["turn930687181view0","turn930687181view1","turn807583843search1"]}}

My assessment is that **the opportunity lies in connecting these capabilities around persistent obligations**, rather than claiming that structured agent workflows themselves are new.

**“Cannot bypass or forget” needs two different mechanisms**

For forgetting, the answer is durable state and automatic obligation discovery.

For bypassing, the answer is enforcement outside the agent’s discretion.

A CLI saying “please run these checks” still relies on cooperation. Even a CLI refusing to mark work complete is insufficient if the agent can directly merge, deploy, edit the database or rewrite the checks.

A stronger arrangement gives the agent freedom in its working copy while a protected system controls promotion:

```mermaid
flowchart TD
    A["Requested change"] --> B["Resolve impact and obligations"]
    B --> C["Agent implements in workspace"]
    C --> D["Protected verification"]
    D -->|Missing or failed evidence| C
    D -->|Current evidence passes| E["Permit merge or release"]
    F["Shared contracts and dependencies"] --> B
    F --> D
```

GitHub Agentic Workflows demonstrates a relevant pattern: agents produce outputs, while separate jobs hold the permissions needed to change external repository state. Its documentation also distinguishes strict blocking from warning modes, so configuration matters. genui{"citation":{"ref":"turn807583843view2"}}

Placid can enforce **registered obligations at protected boundaries**. It cannot guarantee that nobody omitted an important requirement in the first place. Unknowns, exceptions and policy changes therefore need explicit records too.

**The relational core needs a few precise concepts**

I would start with these:

| Record | Example |
|---|---|
| **Contract / invariant** | Every payout requires tenant isolation |
| **Component / capability** | Tenant resolver; bulk payouts |
| **Change** | Add bulk vendor payouts |
| **Obligation** | Verify isolation for this change |
| **Evidence** | Test command, result, revision and relevant inputs |
| **Decision** | Why the existing payout service was reused |
| **Relationship** | Bulk payouts depends on tenant resolver |
| **Event** | Implementation changed; previous evidence became stale |

The especially important behaviour is **invalidation**.

A test passing yesterday should not clear today’s modified implementation. A shared contract changing should flag dependent work for reassessment. Two agents changing a shared foundation should cause the integration checks to run against their combined result.

A relational database can represent this using ordinary tables and typed relationship tables. A specialised graph database is an implementation choice; the relationships and their rules are the essential part.

**Agents could operate through a small CLI**

For illustration—these commands do not exist yet:

```sh
placid change start "Add bulk vendor payouts"
placid change context CH-42
placid change obligations CH-42
placid verify CH-42
placid change finish CH-42
```

`finish` would compute readiness from persisted evidence. It would not accept “all done” as sufficient.

The audit trail should contain source references, explicit assumptions, decision summaries, tool actions, diffs, verification results and remaining uncertainties. A transcript of internal reasoning is neither necessary nor sufficient: **a recorded explanation needs supporting evidence.**

Humans could inspect the same records through a UI, pull request checks or existing project tools.

**The direction I would choose for Placid**

Build around **brownfield change continuity**:

> Given a requested change, determine what existing knowledge and obligations apply, guide execution, preserve progress, and require current evidence before completion.

Keep the business, architecture and UX perspectives, but make them views over that working core. Let workflows vary by change; retain firm rules about evidence, dependencies and authority.

The first convincing experiment would be to register one shared foundation, build two features that depend on it, then change that foundation. Start a fresh agent with no conversation history. Placid should surface the affected features, the relevant decisions and the checks that must run. An attempted premature completion should fail with a precise explanation.

**If that works, Placid has addressed the pain you described: the project retains its structure even when the agent’s memory does not.**

## Response 2: implementation report

Implemented the first working foundation **inside Placid, using this actual change to verify itself**.

It now has:

- **Persistent SQLite records:** changes, component relationships, obligations, evidence and audit events.
- **Dependency-based obligations:** changes bring declared dependent components into scope.
- **Executable checks:** command adapters can invoke existing test suites or external tool CLIs.
- **Completion gates:** missing, failed or stale evidence blocks completion.
- **A CLI and PR workflow:** agents can resume work across processes; humans can inspect the audit.

The actual self-check demonstrated:

| Action | Result |
|---|---|
| Finish before verification | Blocked |
| Run required checks | Passed |
| Finish from another CLI process | Accepted |
| Edit the repository afterward | Blocked: stale evidence |
| Restore identical verified inputs | Accepted |

**10 tests passed**, plus Python syntax checks.

You can inspect the [implementation](sandbox:/workspace/scratch/1abb92a3ddaf/placid/services/engine-py/change_control.py), [audit evidence](sandbox:/workspace/scratch/1abb92a3ddaf/placid/.placid/artifacts/self-change-audit.json), and [usage and limitations](sandbox:/workspace/scratch/1abb92a3ddaf/placid/docs/current_progress/2026-11-23-self-governed-change-control.md).

This is an initial modular core. SaaS integrations currently plug in through executable commands; native connectors and the existing UI/API integration remain unfinished. The local gate is working, but preventing bypass requires protected remote policy and required CI checks. Changes are local, not pushed.

## Implementation plan derived from those responses

This table records the state at the beginning of the follow-up implementation. Subsequent implementation and verification must update it or link a current report; historical prose above must remain unchanged.

| Commitment | Existing implementation | Gap / implementation work |
|---|---|---|
| Revision-bound durable changes | `services/engine-py/change_control.py`: changes, base commit, SQLite | Preserve existing behaviour and add lifecycle/context operations |
| Components and dependency relationships | `.placid/project.json`; SQLite components/dependencies | Validate graph and policies; make relationships inspectable |
| Derived required verification | `Control.status` derives checks from affected components | Record meaningful reasons and connect explicit contracts/invariants |
| Persistent implementation tasks | Not present in initial CLI | Add tasks with prerequisites and blocked/completed states |
| Contracts and decisions | Not present as first-class records | Add attributable project knowledge with sources and status |
| Context for a fresh agent | `status` exposes only impact and check states | Add context package containing relevant knowledge, work and unresolved questions |
| Executable adapters | Local subprocess argv adapter only | Formalise adapter contract; enable declared existing tools without inventing SaaS results |
| Current evidence and invalidation | Repository SHA-256 fingerprint; failed/stale/missing states | Test new operations and retain conservative invalidation |
| Audit evidence and actions | SQLite events/evidence; JSON audit CLI | Include decisions, tasks and workflow transitions in same trail |
| Human-readable interface | JSON CLI; existing React UI still separate | Expose auditable change state through an interface backed by the same records |
| Existing API integration | Initial change module separate from demo API | Connect without making stdlib CLI depend on legacy demo toolchains |
| Shared foundation affects multiple consumers | Unit dependency test; real CLI/docs consumers | Exercise actual Placid components and record resulting obligations |
| Protected promotion boundary | `.github/workflows/placid-change.yml` supplied | Requires trusted policy and repository required-check configuration; local files cannot claim this enabled |
| Pluggable existing team tools | Commands can call installed CLIs | Define inputs/outputs, failure rules and trust limits; no unsupported claim of native integrations |

The follow-up acceptance criterion is executable evidence against real Placid files, with every unresolved commitment named. A passing local suite does not prove remote branch protection, comprehensive semantic discovery or production readiness.
