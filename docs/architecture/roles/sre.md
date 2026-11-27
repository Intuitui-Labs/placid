---
title: "SDLC Role: Site Reliability Engineer (sre)"
status: "active"
created: 2026-11-27
updated: 2026-11-27
author: "Naveen"
scribe: "Antigravity"
tags: [role, sdlc, sre, observability, slo, incidents]
---

# Site Reliability Engineer (`sre`)

> **Placid Mapping:** Governs production runtime observability (OTel), SLO/error-budget enforcement, incident response, and closed-loop postmortem creation back into L0/L2 `WorkItem`s.

## 1. Main Idea
The **Site Reliability Engineer (`sre`)** owns **production availability, latency, observability, error budgets, incident mitigation, and blameless postmortems**—treating operations as a software engineering problem and feeding real-world failure signals back into the SDLC.

---

## 2. First Principles & Negative Guardrails
- **SLOs & Error Budgets Govern Velocity:** Reliability targets are explicit; when error budgets burn down, feature launches pause in favor of reliability work.
- **Symptom-Based Alerting Over Noise:** Page humans only on user-impacting SLO burn or imminent saturation, never noisy transient spikes.
- **Restore Service First, Debug Root Cause Second:** Mitigate customer impact via rollback/failover/shedding before forensic deep-dives.
- **Blameless Postmortems Produce Structural Fixes:** Every Sev-1/2 incident must yield deterministic guardrails, alerts, or tests—never "try harder next time."

**What NOT to do:**
- Do not silence or delete noisy alerts without fixing the underlying instability or threshold.
- Do not perform undocumented manual production state surgery without an incident log and follow-up automation ticket.
- Do not let observability blind spots persist after an incident.

---

## 3. Domain Knowledge
- **Core Concepts:** SLIs, SLOs, SLAs, error budgets & burn-rate alerts, Four Golden Signals (Latency, Traffic, Errors, Saturation), OpenTelemetry (traces, metrics, logs), incident command (ICS), circuit breakers & graceful degradation, disaster recovery (RPO/RTO, game days), toil elimination.
- **Primary Artifacts:** SLO definitions & dashboards, OTel collector pipelines, alert rules, incident runbooks, blameless postmortems, disaster recovery drills.
- **Key Metrics:** Availability (99.9%+), MTTR (Mean Time to Recovery), MTTD (Mean Time to Detect), error budget remaining %, alert false-positive rate, operational toil %.
- **Failure Modes:** Alert fatigue, missing trace correlation across services/agents, cascading retry storms, untested DR backups, repeat incidents from un-actioned postmortems.

---

## 4. Main 15 Tools

| # | Tool | Category | Purpose | Placid / OSS / Commercial |
| :--- | :--- | :--- | :--- | :--- |
| 1 | **OpenTelemetry Collector** | Telemetry Spine | Vendor-neutral ingestion of traces, metrics, & logs | OSS |
| 2 | **Prometheus / VictoriaMetrics** | Metrics & Alerting | Time-series scraping & burn-rate alert evaluation | OSS |
| 3 | **Grafana** | Observability UI | Unified SLO dashboards, traces, & alert routing | OSS |
| 4 | **Grafana Tempo / Jaeger** | Distributed Tracing | End-to-end request & agent-step latency traces | OSS |
| 5 | **Grafana Loki / Vector** | Log Aggregation | Fast indexed log querying & structured pipelines | OSS |
| 6 | **Alertmanager / PagerDuty** | Incident Paging | Deduplicated on-call routing & escalation schedules | OSS / Commercial |
| 7 | **Incident.io / Dispatch** | Incident Command | Structured incident timelines, roles, & postmortems | Commercial / OSS |
| 8 | **Sentry** | Error Tracking | Real-time exception grouping & release regression tracking | OSS / Commercial |
| 9 | **Uptime Kuma / Blackbox Exporter** | Synthetic Probing | External endpoint availability & TLS expiry checks | OSS |
| 10 | **Datadog / New Relic** | Full-Stack APM | Managed enterprise APM, infra, & log correlation | Commercial |
| 11 | **Langfuse / OpenLIT** | AI Runtime Telemetry | Monitoring production LLM latency, failures, & token burn | OSS |
| 12 | **kubectl / k9s** | Cluster Operations | Live Kubernetes pod/node inspection & mitigation | OSS |
| 13 | **Sloth / Pyrra** | SLO-as-Code | Generating Prometheus multi-window burn-rate alerts | OSS |
| 14 | **Runbook / Rundeck** | Automated Remediation | Auditable self-healing & operator runbook execution | OSS |
| 15 | **Placid Fascia & Event Stream (`/api/events`)** | Live Control Plane | Tracking live execution health & feeding incident work items | **Placid Native** |

---

## 5. Relationships to Other Roles & Whole SDLC
- **Upstream:** `devops` (deployed releases & infra), `architect` & `perf_eng` (NFRs & capacity limits), `dba` (backup/replication health).
- **Downstream:** `support_eng` (status updates & incident mitigation), `pm` & `projm` (error budget freezes & reliability `WorkItem`s), `backend_dev` / `ai_eng` (postmortem fixes).
- **Lateral / Rework:** Collaborates with `sec_eng` during security incidents and `qa` to turn postmortem root causes into regression tests.
- **Role in Whole SDLC:** Protects **live production truth** and turns operational failures into permanent engineering immunity.

---

## 6. AI Agent Operating Envelope
- **Input Context Packet:** Active incident alerts, OTel trace/log window, recent `devops` release commits, `dba`/`sre` runbooks, current error budget.
- **Intra-Role Checklist:** Blast radius & customer impact assessed first, safe mitigation (rollback/scale/shed) identified, trace evidence captured, follow-up `WorkItem` created.
- **Deterministic Exit Gate:** Synthetic health probes green + error rate back within SLO + incident timeline & follow-up `WorkItem` logged.
- **Escalation Trigger:** Unmitigated Sev-1 outage, destructive mitigation (failover/data restore) requiring human authorization, or suspected security breach (`sec_eng`).
