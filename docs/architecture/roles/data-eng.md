---
title: "SDLC Role: Data & Analytics Engineer (data_eng)"
status: "active"
created: 2026-11-27
updated: 2026-11-27
author: "Naveen"
scribe: "Antigravity"
tags: [role, sdlc, data, analytics, etl, lineage]
---

# Data & Analytics Engineer (`data_eng`)

> **Placid Mapping:** Planned specialized role covering telemetry/event schemas, DuckDB analytical snapshots (ADR-001), data lineage, and BI metrics.

## 1. Main Idea
The **Data & Analytics Engineer (`data_eng`)** owns **data contracts, event instrumentation, analytical pipelines (ETL/ELT), lineage, and trustworthy metrics**. This role ensures product telemetry, operational events, and analytical datasets remain accurate, idempotent, privacy-safe, and aligned with domain definitions.

---

## 2. First Principles & Negative Guardrails
- **Data Contracts at the Producer Boundary:** Never consume undocumented internal OLTP tables without an explicit contract; breaking schema changes must fail at CI.
- **Idempotent & Backfillable Pipelines:** Re-running a pipeline over any historical window must yield identical results without duplicates.
- **Separate OLTP from OLAP:** Heavy analytical scans belong on columnar snapshots/warehouses (e.g., DuckDB/ClickHouse/Warehouse), never blocking live transactional SQLite/Postgres paths.
- **Lineage & Metric Determinism:** Every dashboard metric must trace cleanly back to raw events and canonical transformation code.

**What NOT to do:**
- Do not ingest raw PII into analytics warehouses without masking/classification (`grc`).
- Do not couple live API request latency to heavy OLAP attachments (as caught in Placid ADR-001).
- Do not define duplicate "revenue" or "active user" SQL definitions across dashboards.

---

## 3. Domain Knowledge
- **Core Concepts:** Dimensional modeling (Kimball star schemas), medallion architecture (Bronze/Silver/Gold), CDC (Change Data Capture), slowly changing dimensions (SCD Type 2), idempotent partitioning, data contracts, semantic layers, event-driven telemetry.
- **Primary Artifacts:** Event tracking plans, dbt models & tests, pipeline DAGs, data quality assertions, semantic metric definitions, lineage graphs.
- **Key Metrics:** Pipeline freshness/SLA, data quality test pass rate, schema drift incidents (`0`), query cost/latency, backfill duration.
- **Failure Modes:** Silent null spikes after app deploys, non-idempotent double-counting on retries, schema evolution breaking downstream BI, PII leakage.

---

## 4. Main 15 Tools

| # | Tool | Category | Purpose | Placid / OSS / Commercial |
| :--- | :--- | :--- | :--- | :--- |
| 1 | **dbt-core** (`dbt` CLI) | SQL Transformations | Versioned, tested analytical models & lineage | OSS |
| 2 | **DuckDB** (`duckdb` CLI / Py) | Embedded OLAP | Fast local/analytical columnar SQL & Parquet queries | **OSS (Integrated)** |
| 3 | **Apache Airflow / Dagster** | Pipeline Orchestration | Asset-aware, retryable data pipeline DAGs | OSS |
| 4 | **SQLMesh** | Semantic & Data Ops | Plan/apply virtual data environments & audits | OSS |
| 5 | **Great Expectations / Soda** | Data Quality | Declarative row/schema/distribution assertions | OSS |
| 6 | **Apache Iceberg / Delta Lake** | Lakehouse Tables | ACID snapshots, time-travel, and schema evolution | OSS |
| 7 | **Apache Kafka / Redpanda** | Event Streaming | Durable high-throughput event ingestion backbone | OSS |
| 8 | **Debezium** | CDC | Streaming row-level changes from OLTP databases | OSS |
| 9 | **Polars** | High-Speed DataFrames | Rust-backed vectorized data processing in Python | OSS |
| 10 | **ClickHouse** | Real-Time OLAP | Sub-second analytical queries & trace storage | OSS |
| 11 | **Apache Superset / Metabase** | BI & Visualization | Self-hosted analytical dashboards & SQL exploration | OSS |
| 12 | **OpenLineage / Marquez** | Data Lineage | Tracking dataset-to-job provenance end-to-end | OSS |
| 13 | **PostHog / RudderStack** | Product Telemetry | Event capture & warehouse routing | OSS |
| 14 | **SQLFluff** | SQL Linting | Enforcing consistent SQL style and safety | OSS |
| 15 | **Placid RDF/Oxigraph Provenance** | Graph Lineage | Querying entity-to-metric provenance across L0–L3 | **Placid Native** |

---

## 5. Relationships to Other Roles & Whole SDLC
- **Upstream:** `pm` (KPI definitions), `ba` (metric rules), `architect` & `dba` (event & source schemas), `backend_dev`/`frontend_dev` (event emission).
- **Downstream:** `pm` (KPI dashboards), `ai_eng` (clean training/eval datasets), `grc` (audit/retention reporting), `sre` (telemetry volume/cost).
- **Lateral / Rework:** Coordinates breaking event schema changes with `backend_dev`/`frontend_dev` and privacy tagging with `grc`.
- **Role in Whole SDLC:** Closes the **empirical measurement loop**, proving whether shipped software actually moved `pm` KPIs.

---

## 6. AI Agent Operating Envelope
- **Input Context Packet:** Event/table schemas, metric definitions from `pm`/`ba`, target SLA/freshness, PII classification rules.
- **Intra-Role Checklist:** Idempotency verified, `not_null`/`unique`/`accepted_values` tests defined, PII masked, OLTP isolation preserved.
- **Deterministic Exit Gate:** `dbt test` / Great Expectations / `sqlfluff` / schema-contract diff checks pass cleanly.
- **Escalation Trigger:** Upstream breaking schema change with no migration window (`backend_dev` / `dba`) or unclassified PII discovered (`grc`).
