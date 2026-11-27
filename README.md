# ◈ Placid

> [!NOTE]
> **Repository Status: Stalled (2026-11-27)**  
> Active development on this repository is paused indefinitely because the primary maintainer is unavailable (bus factor).

> **The Deterministic SDLC Workspace for the Agentic Era**  
> *Probabilistic agent intelligence inside deterministic architectural, semantic, and verification rails — crafted by [Intuitui Labs](https://github.com/Intuitui-Labs).*

[![Intuitui Labs](https://img.shields.io/badge/organization-Intuitui--Labs-059669?style=flat-square)](https://github.com/Intuitui-Labs)
[![Status](https://img.shields.io/badge/status-stalled-lightgrey?style=flat-square)](docs/INDEX.md)
[![Framing](https://img.shields.io/badge/category-Deterministic_SDLC_Workspace-2563eb?style=flat-square)](docs/INDEX.md)
[![Architecture](https://img.shields.io/badge/stack-L0_Ontology_to_L5_Agent_MCP-7c3aed?style=flat-square)](src/pipeline/operationContracts.ts)
[![Polyglot Monorepo](https://img.shields.io/badge/monorepo-pnpm_v12_·_Bun_·_Python-0284c7?style=flat-square)](package.json)

---

## 🧭 Why Placid?

Modern AI coding and workflow agents suffer from the **"agentic black hole"**: open-ended chat loops, forgotten specs, uncalibrated model routing, unbounded edit blast radii, and self-reported "done" states that teams have to manually audit after the fact.

**Placid** reframes the Software Development Life Cycle (SDLC) as a **shared, queryable, deterministic workspace** where humans and AI agents operate over **one canonical system graph** instead of disconnected tools and ephemeral chat transcripts:

- **Probabilistic Inside the Task, Deterministic at the Gate:** Agents stay creative when synthesizing code, plans, or refactors, while scope boundaries, business rules, critical-path dependencies, and verification gates are enforced deterministically.
- **One Live Canonical Graph — Zero Sync Drift:** Product goals, Business Analyst decision tables (GoRules JDM), System Architecture topology, WBS/CPM execution items, and extracted codebase AST/symbol graphs project from one underlying substrate — eliminating traditional spec-to-code drift.
- **Agent-Native & Human-Readable:** Humans work through multi-perspective visual workspaces (**Meta-Atlas**, **Arch Graph**, **Catalog**, **Perspectives**), while agents interact over structured **MCP tools (`placid-atlas`)**, **CLI commands**, and **SPARQL/HTTP** endpoints.

---

## 🧱 The 6-Level Workspace Architecture (L0–L5)

Placid unifies business intent, formal constraints, work execution, codebase topology, UI lenses, and agent tooling across six structured levels (defined in [`src/pipeline/catalog.ts`](src/pipeline/catalog.ts)):

| Level | Layer | Core Capabilities & Primary Artifacts |
| :--- | :--- | :--- |
| **L0** | **Domain Ontology & Rungs** | LinkML meta-kernel ([`ontology/meta-kernel.linkml.yaml`](ontology/meta-kernel.linkml.yaml)) uniting gUFO/BFO primitives (`Holons`, `Relators`, `Stocks`, `Flows`), Knowledge Atoms (`D/P/C/N`), Rulings (`R`/`T`), and domain packs ([`ontology/packs/`](ontology/packs)). |
| **L1** | **Formal Constraints & Verifiers** | SHACL invariant validation (`pyshacl` & [`ontology/constraints.shacl.ttl`](ontology/constraints.shacl.ttl)), GoRules ZEN Engine JDM decision tables (`@gorules/zen-engine`), PySD ODE dynamics simulation ([`services/engine-py/worker.py`](services/engine-py/worker.py)), CUE lattice checks, and Alloy 6 invariants ([`invariants/`](invariants)). |
| **L2** | **WBS, CPM & Co-Execution** | Work Breakdown Structure (`WorkItem`), Critical Path dependency edges (`DEPENDS_ON`), EVM/PERT/RAID/RACI/RTM metrics ([`projectMetrics.ts`](src/pipeline/query/projectMetrics.ts)), agent task claiming/completion, human-in-the-loop approval gates, and fascia ripple-risk propagation. |
| **L3** | **Extracted Code & Dependency Graph** | Codebase extraction pipeline ([`src/pipeline/cli.ts`](src/pipeline/cli.ts)) supporting SCIP (`@sourcegraph/scip-typescript`), `dependency-cruiser`, AST import/contract analysis ([`contractVerifier.ts`](src/pipeline/contractVerifier.ts)), paired with SHA-256 [`SnapshotProvenanceManifest`](src/pipeline/provenance.ts) and Oxigraph RDF/SPARQL indexing. |
| **L4** | **Universal Canvas & Multi-Perspective UI** | Interactive workbench ([`src/viewer/`](src/viewer)) + 20-Role SDLC/PMBOK Perspectives ([`src/perspectives/`](src/perspectives)) + embeddable SEP-1865 **MCP App** ([`src/mcp-app/`](src/mcp-app)) backed by strict compile-time `PlacidTransport` contracts. |
| **L5** | **Agent CLI, MCP & HTTP Spine** | Unified [`operationContracts.ts`](src/pipeline/operationContracts.ts) driving `placid-atlas` MCP server ([`src/pipeline/mcp.ts`](src/pipeline/mcp.ts)), Bun Meta-Atlas runtime ([`src/server-bun/server.ts`](src/server-bun/server.ts)), read-only-by-default Graph API ([`server/apiPlugin.ts`](server/apiPlugin.ts)), and lean Python CLI worker ([`services/engine-py/worker.py`](services/engine-py/worker.py)). |

---

## 🪟 Workspace Modes & Human/Agent Collaboration

1. **Meta-Atlas Workbench (`atlas`)** — Explore conceptual ontology maps, CPM co-execution frontiers, fascia ripple-risk paths, verification receipts, and system dynamics simulations. Available both in the browser workbench and inline inside agent chats via `placid_open_atlas` ([`src/mcp-app/PlacidMcpApp.tsx`](src/mcp-app/PlacidMcpApp.tsx)).
2. **System & Capability Catalog (`catalog`)** — Live registry across `L0`–`L5` filtered by audience (`human`, `agent`, `shared`) and intent (`explore_map`, `author_link`, `execute_wbs`, `ripple_risk`, `verify_invariants`, `simulate_dynamics`), with real-time execution pulse.
3. **Architecture, Code & Health (`architecture`, `code`, `deps`, `health`, `sparql`)** — Drill from package/folder topology down to symbol-level SCIP references, N-hop blast radius, shortest dependency paths, SHACL health checks, and visual SPARQL queries.
4. **Dual-Mode Perspectives (`perspectives`)** — Dedicated **Business Operations (User View)** (mandate hero, GoRules Zen JDM interactive decision sandbox, clickable XState wireframe flows) and **Systems Cockpit (Dev/Arch View)** (compound `@xyflow/react` topology with role lenses).

---

## 🏗️ Monorepo Topology

```text
placid/
├── package.json                 # Root workspace (@intuitui-labs/placid) & pnpm v12 scripts
├── pnpm-workspace.yaml          # Polyglot workspace (TS + services/* + crates/*)
├── mise.toml                    # Toolchain versions (bun, pnpm, java, cue)
├── graph-policy.config.json     # Active extraction targets, analyzers, ontology & storage config
│
├── src/
│   ├── pipeline/                # Graph extraction CLI, adapters (SCIP/depcruise/tree-sitter/etc.),
│   │                            # provenance manifests, blast-radius/path queries, catalog, & MCP server
│   ├── server-bun/              # Bun Meta-Atlas engine (SQLite store, Oxigraph RDF, fascia propagator,
│   │                            # workspace watcher, domain pack loader/exporter, verifiers)
│   ├── viewer/                  # Main multi-workspace UI (Meta-Atlas, Catalog, Arch renderers, Health, SPARQL)
│   ├── perspectives/            # Dual-mode Business Ops (UserView) & Systems Cockpit (FlowCanvas)
│   ├── canvas-core/             # Shared canvas layout, Mermaid export, skin tokens, and renderer adapters
│   └── mcp-app/                 # SEP-1865 embeddable MCP App UI (dist-mcp/)
│
├── server/                      # Vite middleware & standalone Node Graph API server (read-only by default)
├── ontology/                    # LinkML schemas (meta-kernel, sdlc-kernel, project-kernel), SHACL rules, & packs
├── invariants/                  # Formal Alloy / structural invariant models
├── scripts/                     # Ontology compilation scripts (compile-ontology.ps1)
│
├── services/
│   └── engine-py/               # Lean Python worker (LinkML + pySHACL + PySD ODE simulator)
│
├── archive/                     # Archived non-active legacy Rust crate & 6-station Python server
│
└── docs/                        # Architecture specs, ADRs, 21 platform teardowns, & progress reports (docs/INDEX.md)
```

---

## 🚀 Quick Start

### Prerequisites
- **Node.js** `v20+` & **pnpm** `v12.21+`
- **Bun** `1.4+` (for the Meta-Atlas runtime; managed via `mise.toml` or local install)
- **Python** `3.12+` (for `services/engine-py/worker.py` + LinkML CLI)

### 1. Install Dependencies
```powershell
pnpm install
```

### 2. Extract Codebase Graph & Provenance
Run the policy-driven extraction pipeline (outputs `.tmp/graph-output/graph-<target>.json` and `.provenance.json`):
```powershell
pnpm run extract
```

### 3. Launch the SDLC Workspace UI + Meta-Atlas Engine
Start the Bun Meta-Atlas runtime (port `4312`) and the Vite workbench UI (port `4310`):
```powershell
# Terminal 1: Meta-Atlas Bun backend (SQLite + Oxigraph + verifiers)
pnpm run dev:bun

# Terminal 2: Interactive Workbench UI (http://localhost:4310)
pnpm run dev
```

Or run the built production bundle via the standalone Node API server:
```powershell
pnpm run build
pnpm run serve:standalone
```

> **Security Default:** File mutation endpoints (`PUT /api/file`, `POST /api/deps/apply`) are **disabled (`403`, read-only)** by default. Set `GRAPH_ALLOW_MUTATIONS=true` or `GRAPH_ALLOW_FILE_WRITE=true` only when source editing from the UI is intentionally enabled.

### 4. Connect the `placid-atlas` MCP Server
Start the stdio MCP server (exposes `graph_*`, `atlas_*`, and `placid_open_atlas` tools):
```powershell
pnpm run mcp
```

### 5. Build, Type-Check & Test
```powershell
pnpm run check-types   # TypeScript checks (main + Solid engine)
pnpm run build         # Vite UI + MCP App bundle + pipeline library build
pnpm run test:ts       # Vitest suites + perspectives verification
pnpm run test:bun      # Bun Meta-Atlas server tests
pnpm run test:py       # Python worker pytest suite
pnpm run test:all      # Full active suite (Python + TS + Bun)
```

---

## 📚 Documentation

All architecture blueprints, ADRs, competitive intelligence, incident autopsies, and closure reports are indexed in **[docs/INDEX.md](docs/INDEX.md)** under the conventions in [docs/docs-sop.md](docs/docs-sop.md).

---

## 📜 License
Licensed under Apache 2.0. Copyright © 2026 Intuitui Labs.
