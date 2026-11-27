---
title: "SDLC Role: Customer Support & Solutions Engineer (support_eng)"
status: "active"
created: 2026-11-27
updated: 2026-11-27
author: "Naveen"
scribe: "Antigravity"
tags: [role, sdlc, support, triage, feedback, solutions]
---

# Customer Support & Solutions Engineer (`support_eng`)

> **Placid Mapping:** Closes the outer SDLC feedback loop by triaging real-world user issues, capturing minimal reproducible evidence, and filing structured L0/L2 `WorkItem`s into Placid.

## 1. Main Idea
The **Customer Support & Solutions Engineer (`support_eng`)** owns the **last-mile interface between shipped software and real customers**. This role translates messy user reports into deterministic reproductions, safe workarounds, customer-specific integration guidance, and prioritized feedback signals for `pm`, `ux`, `ba`, and `backend_dev`.

---

## 2. First Principles & Negative Guardrails
- **Reproduce Before Escalating:** Never throw vague "it doesn't work" tickets over the wall; isolate exact version, tenant context, steps, and trace IDs.
- **Protect Customer Trust & Privacy:** Handle customer data with strict least privilege and redact PII before pasting logs into engineering/AI workspaces.
- **Deflect Through Root Fixes & Docs:** Every recurring support question signals a missing doc (`tech_writer`), confusing UX (`ux`), or unaddressed bug (`qa`/`dev`).
- **Clear Expectation Management:** Communicate verified status and honest workarounds rather than guessing unscheduled release dates.

**What NOT to do:**
- Do not promise unapproved roadmap features or custom SLAs without `pm`/`projm` sign-off.
- Do not run ad-hoc database edits in production without `sre`/`dba` approval and audit logging.
- Do not expose internal stack traces, secrets, or cross-tenant details to external users.

---

## 3. Domain Knowledge
- **Core Concepts:** Tiered support escalation (L1/L2/L3), minimal reproducible example (MRE) isolation, log/trace correlation, customer integration patterns (webhooks, SSO/SAML, API rate limits), SLA/response tiers, Voice of the Customer (VoC) clustering, knowledge-base deflection.
- **Primary Artifacts:** Reproducible bug reports, customer workaround playbooks, integration guides, VoC signal digests, support macros & KB articles.
- **Key Metrics:** First response time, time to resolution (MTTR), escalation-with-repro rate, ticket deflection rate via docs, repeat-issue volume.
- **Failure Modes:** Forwarding un-reproducible tickets to devs, leaking PII in bug attachments, tribal workarounds never fed back to `pm`/`tech_writer`.

---

## 4. Main 15 Tools

| # | Tool | Category | Purpose | Placid / OSS / Commercial |
| :--- | :--- | :--- | :--- | :--- |
| 1 | **Chatwoot** | Customer Support Desk | Open-source omnichannel inbox & ticket triage | OSS |
| 2 | **Zendesk / Intercom** | Enterprise Support | Ticketing, SLAs, help center, & customer messaging | Commercial |
| 3 | **Plane / Linear / Jira** | Engineering Escalation | Filing linked bug/repro tickets into dev backlogs | OSS / Commercial |
| 4 | **Sentry** | Error Correlation | Matching user tickets to exact stack traces & releases | OSS / Commercial |
| 5 | **PostHog (Session Replay)** | Visual Reproduction | Inspecting exact user clicks & console errors | OSS / Commercial |
| 6 | **Grafana / Kibana** | Log & Trace Lookup | Querying tenant correlation IDs for failed requests | OSS |
| 7 | **Dittofeed / Novu** | Customer Comms | Automated status, onboarding, & incident notifications | OSS |
| 8 | **Bruno / Postman / curl** | API Reproduction | Replaying customer webhook & REST integration failures | OSS / Commercial |
| 9 | **Outline / HelpDocs** | Knowledge Base | Publishing searchable troubleshooting & FAQ articles | OSS / Commercial |
| 10 | **Cap / Loom** | Async Walkthroughs | Recording quick visual guidance & bug reproductions | OSS / Commercial |
| 11 | **Metabase** | Ticket & VoC Analytics | Clustering top customer pain drivers by volume/ARR | OSS |
| 12 | **Microsoft Presidio** | PII Redaction | Stripping customer secrets/PII before filing internal logs | OSS |
| 13 | **Chatwoot / Slack Bridge** | Escalation Routing | Real-time L2/L3 engineering escalation threads | OSS / Commercial |
| 14 | **Playwright Trace Viewer** | Repro Capture | Attaching deterministic failing UI traces to bug reports | OSS |
| 15 | **Placid Intake (`atlas_create_work_item`)** | SDLC Feedback Loop | Converting verified field issues into governed `WorkItem`s | **Placid Native** |

---

## 5. Relationships to Other Roles & Whole SDLC
- **Upstream:** End users/customers, `sre` (outage advisories), `tech_writer` (KB & docs), `devops` (release notes).
- **Downstream:** `pm` (VoC feature/pain prioritization), `ux` (usability friction), `qa` & `backend_dev`/`frontend_dev` (reproducible bug intake).
- **Lateral / Rework:** Partners with `sre` during live customer-impacting incidents and `tech_writer` to turn repeat tickets into self-serve docs.
- **Role in Whole SDLC:** Acts as the **sensory nerve ending of the SDLC**, ensuring real customer pain drives the next cycle of work.

---

## 6. AI Agent Operating Envelope
- **Input Context Packet:** Customer ticket thread, redacted logs/trace IDs, release version, existing KB/docs, known `sre` incidents.
- **Intra-Role Checklist:** PII redacted, minimal reproduction steps & environment isolated, duplicate/known incident checked, exact expected vs actual behavior stated.
- **Deterministic Exit Gate:** Structured repro packet passes schema validation (version, trace/repro steps, severity, PII-scrubbed) before creating `WorkItem`.
- **Escalation Trigger:** Active multi-tenant outage (`sre`), suspected security/data leak (`sec_eng`), or contract/SLA breach (`pm` / `projm`).
