# ◈ Placid

> **Deterministic Multi-Perspective Software Assembly Line**  
> *Crafted under [Intuitui Labs](https://github.com/Intuitui-Labs)*

[![Intuitui Labs](https://img.shields.io/badge/organization-Intuitui--Labs-059669?style=flat-square)](https://github.com/Intuitui-Labs)
[![Architecture](https://img.shields.io/badge/architecture-5--Station_Conveyor-2563eb?style=flat-square)](https://github.com/Intuitui-Labs/placid)
[![Polyglot Monorepo](https://img.shields.io/badge/monorepo-pnpm_v12_·_Rust_·_Python-purple?style=flat-square)](https://github.com/Intuitui-Labs/placid)
[![Dual-Mode UI](https://img.shields.io/badge/ui-Business_Ops_|_Systems_Cockpit-0284c7?style=flat-square)](http://localhost:8000)

---

## 🧭 Why Placid?

Modern agentic engineering suffers from the **"agentic black hole"** — open-ended chat loops, non-deterministic hallucinations, unbounded tool blast radii, and opaque reasoning steps that neither business stakeholders nor system architects can reliably govern.

**Placid** replaces conversational ambiguity with an industrial, deterministic assembly line:
- **Calm, Deterministic Assembly:** Software is forged across five immutable stations where every transition requires a verified certificate.
- **Dual-Perspective Interaction:** A unified system offering dedicated lenses for both business owners and systems architects without context fragmentation.
- **Polyglot Foundation:** Rust for tamper-evident cryptographic security, Python for state-graph orchestration, and TypeScript/React for high-fidelity interactive topology.

---

## 🪟 Dual-Mode UI Experience

Placid features an instant header toggle switching seamlessly between business operations and engineering observability:

### 1. 👤 Business Operations (User View)
Designed for Product Managers, Business Analysts, and Executive Stakeholders:
- **Plain-English Mandate Hero:** High-level project objectives, live pipeline health indicators, and station status badges.
- **Interactive Decision Sandbox (GoRules Zen JDM):** Live parameter tuning (e.g. KYC tiers, risk scores, transfer limits) with real-time rule evaluation and green-path highlighting.
- **Clickable Screen Wireframe Mockup Runner:** High-fidelity interactive UI simulator (e.g. `/vendors` $\to$ `/vendors/:id/kyc` $\to$ `/vendors/:id/payout`) powered by XState 6 back-stack navigation.
- **Cryptographic Audit Certificate:** Exportable, tamper-evident FNV-1a compliance tokens verifying end-to-end station gate passage.

### 2. 🕹️ Systems Cockpit (Dev / Architecture View)
Designed for Lead Engineers, Cloud Architects, and Systems Operators:
- **Compound Topology Canvas (`@xyflow/react`):** Visualizes Layer 0 group boundaries containing Layer 1/2 microservice execution nodes.
- **Dynamic Persona Lens Filter:** Real-time visual filtering highlighting PM (User Stories), BA (Rules), Architect (APIs & ERDs), UX (Screens), and Runtime (Docker/K8s) node sub-graphs.
- **5-Station Conveyor & 3-Layer Work Hierarchy:** Interactive inspection across `Station 1: Intent & Scope`, `Station 2: Business Logic`, `Station 3: Architecture & Schema`, `Station 4: Screen Wireframes`, and `Station 5: Runtime Deployment`.
- **Subsystem ERD Explorer:** Interactive database entity-relationship explorer and schema viewer.
- **106-Screen Reachability Matrix:** Complete visual audit of application route reachability, orphaned screen detection, and screen journey paths.
- **Poka-Yoke Failure Conditions CRUD:** Active failure injection and guardrail verification (e.g. unauthenticated KYC bypass prevention, cycle locks).

---

## 🏗️ Monorepo Topology

Placid is structured as a polyglot workspace powered by `pnpm v12`, cargo workspaces, and Python virtual environments:

```
placid/
├── Cargo.toml                       # Root Rust workspace resolver
├── package.json                     # Root monorepo configuration (@intuitui-labs/placid)
├── pnpm-workspace.yaml              # pnpm workspace definition
│
├── crates/
│   └── core-rust/                   # placid-core: Pure Rust zero-trust kernel
│       ├── Cargo.toml               # Cryptographic FNV-1a signing & scope enforcement
│       └── src/lib.rs               # Deterministic risk engine & gate validators
│
├── services/
│   └── engine-py/                   # @intuitui-labs/engine-py: LangGraph state machine
│       ├── pyproject.toml           # Zen JDM decision table runner & SQLite graph store
│       ├── test_api.py              # Pytest verification suite
│       └── static/                  # Production-compiled UI distribution
│
└── packages/
    └── ui-perspectives/             # @intuitui-labs/ui-perspectives: React 19 Cockpit & User View
        ├── package.json             # Vite 8.3.8 (Rolldown engine) + @xyflow/react
        ├── src/App.tsx              # Persistent dual-mode header & station conveyor
        ├── src/UserView.tsx         # Business Operations sandbox & interactive wireframe runner
        ├── src/FlowCanvas.tsx       # Compound canvas with Persona Lens projector
        └── src/verify_perspectives.ts # Comprehensive TypeScript verification script
```

---

## 🚀 Quick Start

### Prerequisites
- **Node.js**: `v20+` & **pnpm**: `v12+`
- **Rust**: `1.85+` (with `cargo` in your `PATH`)
- **Python**: `3.11+`

### 1. Installation
Clone the repository and install all monorepo dependencies:
```powershell
git clone https://github.com/Intuitui-Labs/placid.git
cd placid
pnpm install
```

### 2. Run Monorepo Test Suite
Verify Rust cryptographic checks, Python pytest decision tables, and TypeScript UI perspectives:
```powershell
pnpm run test:all
```

### 3. Launch the User & Cockpit UI
Run the Vite development server:
```powershell
pnpm --filter @intuitui-labs/ui-perspectives dev
```
Or view the production bundle served via the Python engine backend:
```powershell
pnpm --filter @intuitui-labs/engine-py dev
# Open http://localhost:8000 in your browser
```

---

## 🛡️ The 5-Station Factory Conveyor

| Station | Focus Lens | Invariant Gate |
| :--- | :--- | :--- |
| **1. Intent & Scope** | Product Manager (PM) | Unambiguous bounded context; blast-radius risk score $\le 30$. |
| **2. Business Logic** | Business Analyst (BA) | Zero unhandled decision table paths in GoRules JDM matrix. |
| **3. Architecture** | System Architect | Strict Layer 0 group containment; acyclic dependency validation. |
| **4. Screen Flows** | UX Engineer | 100% reachability across route graph; zero orphaned UI states. |
| **5. Runtime Gate** | SRE / DevOps | FNV-1a cryptographic receipt signed; container vulnerability scan clear. |

---

## 📜 License
Licensed under Apache 2.0. Copyright © 2026 Intuitui Labs.
