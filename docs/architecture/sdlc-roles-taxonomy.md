---
title: "Maximum SDLC Role Taxonomy & Whole-Lifecycle Interaction Map"
status: "active"
created: 2026-11-27
updated: 2026-11-27
author: "Naveen"
scribe: "Antigravity"
tags: [architecture, sdlc, roles, taxonomy, workspace]
---

# Maximum SDLC Role Taxonomy & Whole-Lifecycle Interaction Map

> **Core Principle:** Placid models roles as **reusable capability contracts and view lenses** over a single canonical system graph (`Assignment(WorkItem, Role, Workspace, Worker)`), not as 20 mandatory serial departments. A small bug fix might activate 2 roles; a regulated payment launch might activate 14+.
>
> **Executable Ontological Source:** Formalized in [`ontology/sdlc-kernel.linkml.yaml`](../../ontology/sdlc-kernel.linkml.yaml), [`ontology/packs/sdlc/sdlc.pack.yaml`](../../ontology/packs/sdlc/sdlc.pack.yaml) (with SHACL, CUE, Alloy, and GoRules JDM `role_router.jdm.json`), and [`src/pipeline/roleProfiles.ts`](../../src/pipeline/roleProfiles.ts).

---

## 1. Complete 20-Role SDLC Taxonomy

This taxonomy covers the full software lifecycle—from product economics and governance, through UX, architecture, data/AI, implementation, quality/security, and production operations back to customer feedback.

| # | Role ID | Role Title | Cluster | Placid Status | Primary Artifact / Output |
| :--- | :--- | :--- | :--- | :--- | :--- |
| 1 | [`pm`](roles/pm.md) | **Product Manager** | Strategy & Governance | **Implemented** (`roles/pm`) | Problem charter, KPIs, budget cap, negative scope |
| 2 | [`projm`](roles/projm.md) | **Project & Delivery Manager** | Strategy & Governance | Referenced (`projm` lens) | WBS/CPM schedule, milestones, dependency/blocker ledger |
| 3 | [`ba`](roles/ba.md) | **Business Analyst** | Strategy & Governance | **Implemented** (`roles/ba`) | EARS requirements, GoRules JDM decision tables, edge-case matrix |
| 4 | [`grc`](roles/grc.md) | **Governance, Risk & Compliance Officer** | Strategy & Governance | Planned extension | Policy obligations, audit evidence map, waiver records |
| 5 | [`ux`](roles/ux.md) | **UX Researcher & Product Designer** | Design & Experience | **Implemented** (`roles/ux`) | User journeys, IA, XState screen flows, usability findings |
| 6 | [`ui_a11y`](roles/ui-a11y.md) | **UI Systems & Accessibility (`a11y`) Engineer** | Design & Experience | Planned extension | Design tokens, WCAG/APCA compliance, keyboard/ARIA specs |
| 7 | [`tech_writer`](roles/tech-writer.md) | **Technical Writer & Docs Engineer** | Design & Experience | Planned extension | Docs-as-code, API references, runbooks, release notes |
| 8 | [`architect`](roles/architect.md) | **Software & Enterprise Architect** | Architecture, Data & AI | **Implemented** (`roles/architect`) | Bounded contexts, C4 maps, LinkML/API contracts, ADRs |
| 9 | [`data_eng`](roles/data-eng.md) | **Data & Analytics Engineer** | Architecture, Data & AI | Planned extension | Event schemas, ETL/ELT pipelines, data lineage & quality tests |
| 10 | [`dba`](roles/dba.md) | **Database & Storage Engineer** | Architecture, Data & AI | Planned extension | Physical schemas, WAL/locking policy, zero-downtime migrations |
| 11 | [`ai_eng`](roles/ai-eng.md) | **AI / ML & Agent Systems Engineer** | Architecture, Data & AI | Planned extension | Model routing tiers, context compilers, RAG & eval suites |
| 12 | [`backend_dev`](roles/backend-dev.md) | **Backend & Platform Engineer** | Core Engineering | **Implemented** (`roles/dev`) | Domain services, APIs, persistence logic, integration tests |
| 13 | [`frontend_dev`](roles/frontend-dev.md) | **Frontend & Web Client Engineer** | Core Engineering | Maps to `roles/dev` | Interactive UI components, client state, E2E/DOM tests |
| 14 | [`mobile_dev`](roles/mobile-dev.md) | **Mobile & Edge Client Engineer** | Core Engineering | Planned extension | Native/RN modules, offline sync, device/store builds |
| 15 | [`qa`](roles/qa.md) | **QA & Test Automation Engineer** | Quality & Security | **Implemented** (`roles/qa`) | Test plans, automated regression/fuzz suites, evidence acceptance |
| 16 | [`sec_eng`](roles/sec-eng.md) | **Application Security Engineer** | Quality & Security | Planned extension | Threat models, SAST/SCA/secret gates, authZ/Cedar policies |
| 17 | [`perf_eng`](roles/perf-eng.md) | **Performance & Chaos Engineer** | Quality & Security | Planned extension | Load/soak benchmarks, flamegraphs, chaos failure reports |
| 18 | [`devops`](roles/devops.md) | **DevOps & Release Engineer** | Delivery & Operations | Planned extension | CI/CD pipelines, IaC, SBOM/signed artifacts, canary rollouts |
| 19 | [`sre`](roles/sre.md) | **Site Reliability Engineer (SRE)** | Delivery & Operations | Planned extension | SLOs/error budgets, OTel alerts, incident command, postmortems |
| 20 | [`support_eng`](roles/support-eng.md) | **Customer Support & Solutions Engineer** | Delivery & Operations | Planned extension | Reproducible bug reports, customer telemetry, field workarounds |

---

## 2. How All 20 Roles Connect Across the Whole SDLC

```mermaid
flowchart LR
    subgraph Gov["Cluster A: Strategy & Governance"]
        PM["PM"]
        PROJM["ProjM"]
        BA["BA"]
        GRC["GRC"]
    end

    subgraph Des["Cluster B: Design & Experience"]
        UX["UX Designer"]
        A11Y["UI & a11y"]
        DOCS["Tech Writer"]
    end

    subgraph Arch["Cluster C: Architecture, Data & AI"]
        ARCH["Architect"]
        DATA["Data Eng"]
        DBA["DBA"]
        AI["AI / ML Eng"]
    end

    subgraph Eng["Cluster D: Core Engineering"]
        BE["Backend (dev)"]
        FE["Frontend"]
        MOB["Mobile"]
    end

    subgraph Ver["Cluster E: Quality & Security"]
        QA["QA"]
        SEC["AppSec"]
        PERF["Perf / Chaos"]
    end

    subgraph Ops["Cluster F: Delivery & Feedback"]
        DEVOPS["DevOps / Release"]
        SRE["SRE"]
        SUP["Support Eng"]
    end

    PM --> BA
    PM --> PROJM
    GRC -.->|"Compliance Rules"| BA
    BA --> ARCH
    BA --> UX
    UX --> A11Y
    ARCH --> DATA
    ARCH --> DBA
    ARCH --> AI
    ARCH --> BE
    UX --> FE
    UX --> MOB
    BE --> QA
    FE --> QA
    MOB --> QA
    DATA --> QA
    AI --> QA
    SEC -.->|"Threat & AuthZ Gates"| ARCH
    SEC -.->|"SAST / SCA Gate"| QA
    PERF -.->|"Load & Latency Gate"| QA
    QA --> DEVOPS
    DOCS -.->|"Docs Sync Gate"| DEVOPS
    DEVOPS --> SRE
    SRE --> SUP
    SUP -.->|"Field Incidents & Signals"| PM
    SUP -.->|"Repros & Hotfixes"| BE
```

---

## 3. Universal Authority & Separation-of-Duties Rules

Across all 20 roles, Placid enforces four structural invariants so AI agents cannot shortcut quality:

1. **No Self-Certification:** Implementation roles (`backend_dev`, `frontend_dev`, `mobile_dev`, `ai_eng`, `data_eng`) cannot mark their own `WorkItem` as `verified` or mutate `qa`/`sec_eng`/`grc` acceptance policies.
2. **Deterministic Gate Ownership:** Business rules (`ba`), compliance rules (`grc`), security policies (`sec_eng`), and structural contracts (`architect`, `dba`) are expressed in executable formats (JDM, SHACL, LinkML, Cedar, SQL migrations, OpenAPI) rather than prose alone.
3. **Dynamic Role Activation (No Unnecessary Ceremony):** A `WorkItem` activates only the roles required by its **blast radius, affected layers, and risk tier** (see [AI-Comfortable SDLC Role Workflow Research](2026-11-27-ai-comfortable-sdlc-role-workflow-research.md)).
4. **Closed-Loop Feedback:** `sre` incidents and `support_eng` escalations link directly back to `L0`/`L2` graph nodes, invalidating stale verification evidence (`STALE_SNAPSHOT`) and feeding new regression cases into `qa` and `ba`.
