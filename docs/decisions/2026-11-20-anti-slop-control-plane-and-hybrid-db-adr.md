---
title: "ADR: Anti-Slop Control Plane Thesis & Hybrid Graph-Relational Database Architecture"
status: "active"
created: 2026-11-20
updated: 2026-11-20
author: "Naveen"
scribe: "Antigravity"
tags: [decisions, adr, sqlite, duckdb, postgres, surrealdb, anti-slop]
---
# 05. The Anti-Slop Control Plane Thesis & Graph-Relational Database Matrix

> **Grounded Baseline (November 20, 2026):** Combines architectural synthesis on avoiding the probabilistic agent blackhole with `/temporal-grounded-search` database evaluations across **PostgreSQL (`Apache AGE`, `JSONB`, `ltree`)**, **DuckDB (`2.0.0` + `DuckPGQ`)**, **SurrealDB (`v3.0`)**, and **SQLite**.

---

## Part 1: The Strategic Pivot — "Anti-Slop Deterministic Control Plane" vs. Hype Agent Swarms

The evidence in Docs 01–03 leads to a decisive architectural conclusion: **do not build an autonomous multi-agent role-play simulator** where an AI PM chats with an AI BA and AI Architect to generate bloated specs and sprawling agent loops. That approach compounds errors ($p^n$) and multiplies human review fatigue ("the Senior Tax").

Instead, the real gap in 2026 is the **exact inverse**: an **Anti-Slop Deterministic Control Plane** designed to **constrain, shrink, and systematically eliminate probabilistic LLM calls over time**.

| Dimension | Autonomous Agent Swarm (Avoid) | Anti-Slop Control Plane (Build) |
| :--- | :--- | :--- |
| **Foundation** | Probabilistic LLMs conversing in free-form loops | **100% Deterministic Canonical Graph** (SQLite/Postgres + Rust `zen-engine` JDM tables + Pydantic zero-trust schemas) |
| **Role Views** | AI generates 15-page PRDs and tickets per tool | **Humans own 1 shared, low-noise contract** projected cleanly through role lenses (`PM`, `BA`, `ProjM`, `Architect`, `QA/Audit`) |
| **LLM at Design Time** | "Write me a full spec and workflow" *(creates slop)* | **Adversarial Gap Finder:** *"Your BA JDM table leaves `amount > \$25k` + `unverified` unhandled. Approve one of these 3 rule rows."* *(cuts review load)* |
| **LLM at Runtime** | Runs every single request forever | **Temporary Exception Handler (Tier 2/3):** Handles rare anomalies with LangGraph `interrupt()` HITL, then **Progressive Crystallization graduates them into Tier-0 Rust JDM rules** |
| **Trajectory** | More agents $\rightarrow$ higher cost, drift & entanglement | **Day 1: 80% AI + HITL $\rightarrow$ Day 60: 95% Deterministic Rust (`\$0.00`, `<1ms`)** |

---

## Part 2: Graph-Relational Database Comparison Matrix (2026 Reality Check)

Your canonical data model is fundamentally a **typed hierarchical graph** (`node_id`, `parent_node_id`, explicit dependency/escalation edges) carrying **structured relational metadata + JSON facets** (`pm`, `ba`, `projm`, `architect`, `router`, `qa_audit`) plus **time-series audit receipts**.

Here is how the leading graph-relational and multi-model databases compare based on 2025–2026 benchmarks and production reports:

| Database Stack | Core Paradigm | What It Nails for This Architecture | Documented Limitations & Pain Points (2025–2026) | Verdict for Our Stack |
| :--- | :--- | :--- | :--- | :--- |
| **PostgreSQL** (`JSONB` + Recursive CTEs / `ltree` + optional `Apache AGE`) | Relational OLTP + Document + Graph Extension | Battle-tested ACID transactions; GIN-indexed `JSONB` for the 6 role perspectives; native recursive CTEs/`ltree` for 1–5 hop node hierarchies; official `langgraph-checkpoint-postgres` lives in the exact same DB; Row-Level Security (RLS). | **Apache AGE** (openCypher over Postgres tables) degrades on deep multi-hop traversals (6+ hops), requires manual index tuning to avoid sequential scans, and embeds Cypher strings inside SQL. *(Note: standard Postgres adjacency + recursive CTEs handle 1–5 hop workflow hierarchies cleanly without needing AGE unless deep openCypher is required.)* | **#1 Production OLTP Spine** (single database for nodes, edges, receipts, and LangGraph checkpoints). |
| **DuckDB (`2.0.0`)** + **`DuckPGQ`** | In-Process Columnar OLAP + SQL/PGQ Property Graphs | Vectorized analytical speed for scanning thousands/millions of `DecisionReceipt` rows, computing router cost/confidence drift, and running **Progressive Crystallization clustering** + SQL/PGQ `MATCH` lineage queries with zero external server overhead. | **DuckPGQ** creates ephemeral, connection-scoped CSR topology indexes (incurring setup cost per connection); graph path-finding relies on tuple-driven morsel-parallelism; single-writer embedded OLAP model is **not** built for high-concurrency multi-worker OLTP writes. | **#1 Analytical & Crystallization Engine** paired alongside SQLite/Postgres. |
| **SurrealDB (`v3.0`, Feb 2026)** | Native Rust Multi-Model (Doc + Graph + Vector + KV) | Expressive `RELATE` graph edges + inter-record links + vector search + WASM (*Surrealism*) in one engine; v3.0 delivered **8–22x faster graph queries** and **6.5x faster table scans** vs. v2.x, eliminating multi-DB stitching for startups. | Production users report **memory leaks / OOM crashes under heavy continuous ingestion**, friction with major-version upgrades (1.x $\rightarrow$ 2.x $\rightarrow$ 3.x), feature creep outpacing storage hardening, SDK edge-case bugs, and lack of native bi-temporal versioning out of the box. | **Strong Rapid-Prototype Multi-Model Option**, but wait for longer v3.x stability track record before trusting it for mission-critical enterprise compliance ledgers. |
| **SQLite** (current `services/engine-py`) | Embedded Local-First Relational + JSON | Zero setup, single-file portability, ACID guarantees, fast local reads/writes, and native LangGraph SQLite checkpointer compatibility. | Single-writer lock contention under heavy distributed multi-node server concurrency. | **#1 Local-First / Single-Team Spine** with a clean migration path to PostgreSQL. |

---

## Part 3: Recommended Hybrid Architecture — "OLTP Spine + OLAP Crystallizer"

Do not force one engine to be both a high-concurrency transactional state store and a vectorized analytical warehouse. Instead, pair two proven strengths:

```
┌─────────────────────────────────────────────────────────────────────────┐
│  1. TRANSACTIONAL SPINE (SQLite locally -> PostgreSQL in production)    │
│     • canonical_nodes (node_id, parent_node_id, layer_depth, *_json)    │
│     • canonical_edges (edge_id, source_id, target_id, edge_type)        │
│     • node_versions   (bi-temporal snapshots + rule content hashes)     │
│     • decision_receipts (immutable FNV-1a signed execution receipts)    │
│     • langgraph_checkpoints (co-located durable HITL thread state)      │
└───────────────────────────────────┬─────────────────────────────────────┘
                                    │ Zero-ETL attach / read-only scan
                                    ▼
┌─────────────────────────────────────────────────────────────────────────┐
│  2. ANALYTICAL CRYSTALLIZER (DuckDB 2.0 + DuckPGQ SQL/PGQ)              │
│     • Mines repeated Tier-3 HITL receipts -> proposes Tier-0 JDM rules  │
│     • Audits confidence-score calibration drift across SLM vs. Frontier │
│     • Traverses SQL/PGQ lineage graphs (`MATCH`) for compliance exports │
└─────────────────────────────────────────────────────────────────────────┘
```

---

## Part 4: "What Else?" — 5 Essential Primitives Beyond Choosing the Database

Simply picking PostgreSQL or SurrealDB does not solve the architecture alone. Five domain primitives around the database are what keep the line unbroken:

1. **Bi-Temporal Node & Rule Versioning (`node_versions`):**
   * Store `(node_id, version_id, valid_from, valid_to, content_hash)` alongside the mutable working head.
   * When an auditor inspects a `DecisionReceipt` from six months ago, the system reconstructs the **exact** GoRules JDM table and Architect field scope active at that microsecond—never the mutated latest version.
2. **Facet-Level RBAC & Optimistic Concurrency (ETags):**
   * Even though all 6 perspectives sit on one `CanonicalGraphNode`, edits must be **facet-isolated**: a Business Analyst updating `ba_json` (`jdm_decision_model`) must never accidentally clobber an Architect editing `architect_json` (`allowed_input_fields`), and each facet carries its own version counter / ETag and role permission check.
3. **First-Class Typed Edge Table (`canonical_edges`):**
   * Storing only `parent_node_id` handles Layer 0 $\rightarrow$ Layer 1 zoom trees, but adding an explicit edge table (`PARENT_OF`, `DEPENDS_ON`, `ESCALATES_TO`, `CRYSTALLIZED_FROM`) turns cross-workflow blast-radius analysis and cycle detection into simple indexed queries (for both Postgres CTEs and DuckPGQ `MATCH`).
4. **Co-Located Durable Checkpointing:**
   * In `services/engine-py/app.py`, LangGraph currently uses `InMemorySaver` while nodes/receipts live in `SQLite`. Moving checkpoints into the **exact same SQLite/PostgreSQL transaction store** ensures a multi-day HITL pause survives server restarts and maintains a single backup/restore boundary.
5. **Design-Time Ambiguity / Gap Queue (`spec_gaps`):**
   * An adversarial validator table recording **uncovered input combinations** in GoRules JDM tables (or contract mismatches between Layer 0 and Layer 1) as compact, diff-only action items for human BAs—keeping LLM assistance strictly in the **gap-finding** lane instead of prose generation.

---

## Recommended Next Practical Moves
1. **Upgrade Storage Spine in `services/engine-py`:** Add `canonical_edges`, `node_versions` (bi-temporal), facet-level ETags, and persistent SQLite LangGraph checkpointing.
2. **Plug in Local `DuckDB 2.0` (`duckdb==2.0.0` already installed locally):** Replace the stubbed `historical_hitl_count` heuristic in `POST /api/crystallize/{node_id}` with a real DuckDB SQL query grouping historical Tier-3 receipts in `canonical_graph.db` to auto-draft candidate JDM rows.
3. **Build the Thin Adversarial Gap Finder:** Analyze a node's JDM decision table + Architect schema to highlight unhandled input combinations without generating prose slop.
