---
title: "SDLC Role: Database & Storage Engineer (dba)"
status: "active"
created: 2026-11-27
updated: 2026-11-27
author: "Naveen"
scribe: "Antigravity"
tags: [role, sdlc, dba, database, sqlite, postgres, migrations]
---

# Database & Storage Engineer (`dba`)

> **Placid Mapping:** Governs Placid's unified SQLite WAL DAL (`placid_meta.sqlite`), Alembic migrations (ADR-001), Oxigraph triple persistence, and future Postgres scaling.

## 1. Main Idea
The **Database & Storage Engineer (`dba`)** owns **data durability, transactional integrity, schema evolution, query latency, concurrency/locking safety, and backup/recovery**. This role prevents data corruption, lock contention (`SQLITE_BUSY`), table-locking migrations, and unrecoverable state loss.

---

## 2. First Principles & Negative Guardrails
- **Single Authoritative DAL & Connection Policy:** All writers share uniform pragmas/isolation (`WAL`, `busy_timeout`, `foreign_keys=ON`) and migration discipline.
- **Expand-and-Contract Migrations:** Schema changes must be backward-compatible with rolling deployments; never drop/rename live columns in one step.
- **Index for Real Access Paths:** Every hot query must be backed by `EXPLAIN QUERY PLAN` / `EXPLAIN ANALYZE` evidence, not guesswork.
- **Tested Recovery Over Assumes Backups:** A backup is only real after a verified Point-in-Time Recovery (PITR) restore drill.

**What NOT to do:**
- Do not open ad-hoc database connections bypassing transaction/locking policies.
- Do not execute destructive `DROP`/`TRUNCATE`/unbounded `UPDATE` migrations without reversible plans and snapshots.
- Do not store unbounded blobs or analytical scans inside latency-critical OLTP locks.

---

## 3. Domain Knowledge
- **Core Concepts:** ACID, MVCC vs SQLite WAL locking, B-Tree / GIN / GiST / HNSW indexing, query planning, normalization vs controlled denormalization, optimistic locking (`ETag`/version), sharding/partitioning, replication lag, PITR, vacuum/checkpoint tuning.
- **Primary Artifacts:** DDL schemas, forward/rollback migration scripts, `EXPLAIN` benchmarks, backup/restore runbooks, connection-pool & lock-timeout configs.
- **Key Metrics:** P95/P99 query latency, lock-wait / `BUSY` error rate (`0`), migration duration, RPO/RTO recovery targets, index bloat.
- **Failure Modes:** Missing foreign keys or indexes causing full-table scans, dual-connection WAL contention, non-reversible migrations, unmonitored disk/WAL growth.

---

## 4. Main 15 Tools

| # | Tool | Category | Purpose | Placid / OSS / Commercial |
| :--- | :--- | :--- | :--- | :--- |
| 1 | **PostgreSQL** (`psql`) | Primary OLTP RDBMS | Production ACID relational + JSONB storage | OSS |
| 2 | **SQLite** (`sqlite3`) | Embedded OLTP | Local/single-node transactional WAL storage | **OSS (Integrated)** |
| 3 | **Alembic** | Python Migrations | Versioned, reversible SQLAlchemy/SQLite/PG migrations | OSS |
| 4 | **Atlas / Flyway / Liquibase** | Declarative Migrations | Schema diffing, linting, and CI migration safety | OSS / Commercial |
| 5 | **pgAdmin / DBeaver** | DB Workbench | Schema inspection, ERDs, and query execution | OSS |
| 6 | **EXPLAIN (`dalibo/pev2`)** | Query Plan Visualizer | Visualizing Postgres execution plans & bottlenecks | OSS |
| 7 | **Litestream / pgBackRest** | Streaming Backup/PITR | Continuous WAL replication and point-in-time recovery | OSS |
| 8 | **PgBouncer** | Connection Pooling | Controlling Postgres connection overhead under load | OSS |
| 9 | **Oxigraph** (`oxigraph`) | RDF / SPARQL Store | Rust-backed semantic triple persistence & SPARQL | **OSS (Integrated)** |
| 10 | **Redis / Valkey** | In-Memory Store | Ephemeral caches, locks, and rate-limiting state | OSS |
| 11 | **pg_stat_statements / pganalyze** | Query Telemetry | Tracking slow/high-I/O query regressions | OSS / Commercial |
| 12 | **Squawk** | Migration Linter | Catching lock-heavy Postgres DDL changes in CI | OSS |
| 13 | **sqlc / Prisma / SQLAlchemy** | Typed Data Access | Type-safe query/model bindings preventing SQL drift | OSS |
| 14 | **LinkML SQL Generator (`gen-sqlddl`)** | Schema Generation | Deriving base DDL from LinkML ontology models | **OSS (Integrated)** |
| 15 | **Placid MetaAtlasStore (`db.ts`)** | Canonical Storage DAL | Unified SQLite WAL ledger for nodes, edges, & events | **Placid Native** |

---

## 5. Relationships to Other Roles & Whole SDLC
- **Upstream:** `architect` (system boundaries & durability NFRs), `ba` (domain cardinality & integrity rules), `grc` (retention & encryption).
- **Downstream:** `backend_dev` (consumes typed DAL & migrations), `data_eng` (CDC/analytical snapshots), `sre` (backup, replication, & storage alerts).
- **Lateral / Rework:** Reviews every schema-changing PR from `backend_dev`; coordinates load bottlenecks with `perf_eng`.
- **Role in Whole SDLC:** Protects the **persistent state spine**, ensuring fast, consistent, recoverable truth across releases.

---

## 6. AI Agent Operating Envelope
- **Input Context Packet:** Target entity/schema diff, expected row volume & read/write ratio, existing migrations, current DAL connection rules.
- **Intra-Role Checklist:** Migration reversible (or expand-contract), indexes match new queries, foreign keys & constraints explicit, WAL/`busy_timeout` respected.
- **Deterministic Exit Gate:** Migration up/down test passes against seeded fixture DB + `Squawk`/schema lint clean + query plan verified.
- **Escalation Trigger:** Table rewrite locking hot tables in prod, unindexed full-table scan on large datasets, or RPO/RTO violation (`architect` / `sre`).
