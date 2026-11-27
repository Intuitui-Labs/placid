---
title: "SDLC Role: Performance & Chaos Reliability Engineer (perf_eng)"
status: "active"
created: 2026-11-27
updated: 2026-11-27
author: "Naveen"
scribe: "Antigravity"
tags: [role, sdlc, performance, chaos, benchmarking, profiling]
---

# Performance & Chaos Reliability Engineer (`perf_eng`)

> **Placid Mapping:** Planned specialized role supporting Placid's scale benchmarks (e.g., 4,641-node renderer FPS/DOM limits, 183 ms DuckDB attach profiling in Phase 1.1, load/fault testing).

## 1. Main Idea
The **Performance & Chaos Reliability Engineer (`perf_eng`)** proves **how the system behaves under real scale, resource limits, latency spikes, and partial failures** *before* customers experience them in production.

---

## 2. First Principles & Negative Guardrails
- **Measure Before Optimizing:** Never guess bottlenecks; profile real wall-clock latency, memory allocations, SQL plans, and frame times first.
- **Test Realistic Shapes & Tails (P95/P99):** Averages lie; tail latency, concurrency contention, and cold-start spikes define real user experience.
- **Controlled Fault Injection (Chaos):** Verify timeouts, retries, circuit breakers, and crash recovery by injecting real faults in isolated environments.
- **Scale Thresholds Trigger Architectural Shifts:** When empirical node/row counts cross threshold (e.g. DOM rendering at >300 nodes), enforce renderer/engine tiering.

**What NOT to do:**
- Do not benchmark toy 5-row datasets and extrapolate linear scaling to production.
- Do not run destructive chaos experiments against production without explicit blast-radius containment and `sre` sign-off.
- Do not micro-optimize cold paths while ignoring systemic N+1 queries or IPC/attach penalties.

---

## 3. Domain Knowledge
- **Core Concepts:** Load vs stress vs soak vs spike testing, Little's Law & queueing theory, flamegraphs & CPU/heap profiling, Core Web Vitals (LCP/INP/CLS), garbage collection pauses, lock contention, chaos engineering (steady-state hypothesis, fault injection), capacity planning.
- **Primary Artifacts:** Load/soak test scripts, latency/throughput/memory benchmark baselines, flamegraphs, chaos experiment reports, capacity models.
- **Key Metrics:** P50/P95/P99 latency, RPS/throughput, peak RSS / heap growth (leak detection), FPS on large canvases, recovery time under fault.
- **Failure Modes:** Unbounded memory growth in long-running workers, lock contention under concurrent requests, silent cascading retry storms, UI freezes at realistic data sizes.

---

## 4. Main 15 Tools

| # | Tool | Category | Purpose | Placid / OSS / Commercial |
| :--- | :--- | :--- | :--- | :--- |
| 1 | **k6 (Grafana k6)** | Load & Stress Testing | Scriptable HTTP/WebSocket/gRPC load tests with SLO thresholds | OSS |
| 2 | **Locust** | Python Load Testing | Distributed user-behavior load testing in Python | OSS |
| 3 | **Vegeta / wrk / hey** | HTTP Benchmarking | High-concurrency raw endpoint latency/throughput probes | OSS |
| 4 | **Hyperfine** | CLI Benchmarking | Statistically rigorous CLI/build command timing | OSS |
| 5 | **py-spy / Scalene** | Python Profiling | Low-overhead sampling CPU, GIL, & memory flamegraphs | OSS |
| 6 | **cargo-flamegraph / Criterion** | Rust Profiling | Micro-benchmarking & CPU flamegraphs for `core-rust` | OSS |
| 7 | **Chrome DevTools / Trace** | Browser Perf & Heap | Diagnosing LCP, long tasks, & JS heap memory leaks | Built-in |
| 8 | **Lighthouse CI** | Web Perf Regression | Enforcing automated Web Vitals & bundle budgets | OSS |
| 9 | **Vitest Bench / Mitata** | JS/Bun Microbench | Measuring hot-path algorithm & traversal latency | OSS |
| 10 | **Chaos Mesh / LitmusChaos** | Kubernetes Chaos | Pod kill, network latency, & disk fault injection | OSS |
| 11 | **Toxiproxy** | Network Chaos | Simulating packet loss, timeouts, & bandwidth limits locally | OSS |
| 12 | **pprof / Pyroscope** | Continuous Profiling | Always-on CPU/memory profile diffs across releases | OSS |
| 13 | **SQLite/PG `EXPLAIN ANALYZE`** | Storage Benchmarking | Measuring real query latency & index selectivity | Built-in |
| 14 | **Grafana + Prometheus** | Benchmark Telemetry | Correlating load tests with resource saturation | OSS |
| 15 | **Placid Graph Scale Fixtures** | Scale Verification | Benchmarking renderers & queries on 1k–10k+ node graphs | **Placid Native** |

---

## 5. Relationships to Other Roles & Whole SDLC
- **Upstream:** `architect` (NFR latency/scale targets), `backend_dev` / `frontend_dev` / `dba` (hot paths & large-data views).
- **Downstream:** `sre` (capacity baselines & SLO alerts), `devops` (CI benchmark regression gates), `qa` (non-functional release readiness).
- **Lateral / Rework:** Feeds empirical bottleneck traces back to `architect`, `dba`, and `frontend_dev` when budgets are exceeded.
- **Role in Whole SDLC:** Prevents **scale surprises** by turning NFR targets into repeatable empirical experiments.

---

## 6. AI Agent Operating Envelope
- **Input Context Packet:** Target endpoints/views, NFR latency/memory/FPS budgets, realistic scale fixtures, baseline benchmark metrics.
- **Intra-Role Checklist:** Warmup separated from measurement, realistic payload sizes used, baseline compared before/after, memory leak/soak behavior checked.
- **Deterministic Exit Gate:** `k6` / `Criterion` / Lighthouse CI thresholds pass with zero SLO/regression breaches.
- **Escalation Trigger:** >15% P95 regression, unbounded heap growth, or architectural bottleneck exceeding optimization budget (`architect` / `sre`).
