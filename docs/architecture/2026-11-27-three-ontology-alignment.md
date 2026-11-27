---
title: "Three-Ontology Alignment: Placid Substrate vs. Project Kernel vs. SDLC & CodeGraph"
status: "active"
created: 2026-11-27
updated: 2026-11-27
author: "Naveen"
scribe: "Antigravity"
tags: [architecture, ontology, linkml, placid, project, sdlc, bridge]
---

# Three-Ontology Alignment: Placid Substrate vs. Project Kernel vs. SDLC & CodeGraph

> **Architectural Rule:** Get the ontologies right first, keep them orthogonal, and connect them only through explicit Bridge Relators and clean module boundaries.

---

## 1. The Three Orthogonal Ontologies + Bridge

| Ontology Plane | LinkML Schema | Core Responsibility | Independent Of |
| :--- | :--- | :--- | :--- |
| **Plane 0: Placid Substrate** | [`ontology/meta-kernel.linkml.yaml`](../../ontology/meta-kernel.linkml.yaml) | Domain-agnostic gUFO primitives (`Holon`, `Relator`, `Stock`, `Flow`), Epistemic atoms (`KnowledgeAtom` `D/P/C/N`, `Ruling` `R/T`), Causal graph (`ImpactEdge`, `StalenessRecord`, `ProvenanceRecord`), and generic execution `WorkItem`. | Software code, PMBOK budgets, EVM |
| **Plane 1A: Project Ontology** | [`ontology/project-kernel.linkml.yaml`](../../ontology/project-kernel.linkml.yaml) | Time-, cost-, tolerance-, and risk-bounded undertakings (`ProjectEnvelope`, `StakeholderEntry`, `WorkPackageMetrics` PERT/Cost, `ProjectBaseline`, `ChangeRequest`, `RaidEntry`, `RaciRole`). | Git, SCIP, SAST, EARS, TypeScript |
| **Plane 1B: SDLC + L3 CodeGraph** | [`ontology/sdlc-kernel.linkml.yaml`](../../ontology/sdlc-kernel.linkml.yaml) + [`ontology/code-graph.linkml.yaml`](../../ontology/code-graph.linkml.yaml) | Software lifecycle artifacts (`SdlcArtifact`, `SdlcPhase`, `SdlcValidity`), anti-rigid `AuthorityClass` (`Author != Verifier`), `RoleAuthorityProfile`, `AssignmentBinding`, `VerificationClaim`, `HandoffGate`, `ReworkRoute`, anchored to L3 `CodeGraphDocument`. | Financial ROI/NPV, EVM CPI/SPI, Stakeholder grids |
| **Bridge Layer** | [`ontology/sdlc-project-bridge.linkml.yaml`](../../ontology/sdlc-project-bridge.linkml.yaml) | Explicit relators uniting Placid + Project + SDLC for governed software delivery (`DeliverableRealization`, `WorkAssignmentBridge`, `VerifiedEarnedValueClaim`, `StageAirlockBridge`, `AssumptionRulingBridge`, `ChangeImpactBridge`). | N/A (connective layer) |

---

## 2. How the Codebase Mirrors These Planes

```text
ontology/
├── meta-kernel.linkml.yaml          # Plane 0: Placid Substrate
├── project-kernel.linkml.yaml       # Plane 1A: Project Management (PMBOK / PRINCE2 / EVM / PERT / RAID)
├── sdlc-kernel.linkml.yaml          # Plane 1B: SDLC Artifacts, Authority & Verification
├── code-graph.linkml.yaml           # Plane 1B (L3): Repository AST, Symbols & Dependency Graph
└── sdlc-project-bridge.linkml.yaml  # Bridge: Software Project Relators

src/pipeline/
├── generated/                       # Compiled TS types for all 5 LinkML modules
├── query/cpm.ts & projectMetrics.ts # Plane 1A consumers (CPM, PERT, EVM, RAID, RACI, RTM, Gantt)
├── roleProfiles.ts                  # Plane 1B consumer (20 SDLC role authority projections)
└── cli.ts, adapters/, provenance.ts # Plane 1B (L3) CodeGraph extraction & SHA-256 provenance

src/server-bun/
├── db.ts, rdfStore.ts, propagator.ts, fascia.ts  # Plane 0: Domain-agnostic Placid spine
└── routes/
    ├── coexecRoutes.ts              # Plane 0: Meta-Atlas nodes, impact, agent/human gates, verifiers
    ├── projectRoutes.ts             # Plane 1A + Bridge: /api/engine/project/* (dashboard, baseline, CR, cost)
    ├── sdlcRoutes.ts                # Plane 1B: /api/engine/sdlc-context & /api/engine/role-route
    ├── codeGraphRoutes.ts           # Plane 1B (L3): CodeGraph query & read-only source routes
    └── packRoutes.ts & rdfAndWatchRoutes.ts  # Plane 0: Pack lifecycle, Oxigraph SPARQL & watcher
```

---

## 3. The 6 Bridge Invariants

1. **`DeliverableRealization`:** Every Project deliverable maps to an `SdlcArtifact` (`Intent`, `Spec`, `Contract`, `Implementation`, `Evidence`, `Release`, `Signal`) and optionally to L3 `GraphNode` IDs.
2. **`WorkAssignmentBridge`:** Every Project `WorkPackage` executes via an SDLC `AssignmentBinding` (`Role + Worker + MutationLease`) on a Placid `WorkItem`.
3. **`VerifiedEarnedValueClaim`:** Project Earned Value (`EV`) is credited **only** when an independent `VerificationClaim` (`author_role != verifier_role`, `tests_executed > 0`, `passed == true`) clears the airlock.
4. **`StageAirlockBridge`:** Executive `StageGate`s wrap SDLC deterministic `HandoffGate`s and `atlas_human_decide`.
5. **`AssumptionRulingBridge`:** Tentative Placid `Ruling(status: 'T')` items surface automatically as open Assumptions in the Project RAID register.
6. **`ChangeImpactBridge`:** Post-baseline `ChangeRequest`s invoke Placid `ImpactEdge` traversal + `CPM` delta simulation before CCB approval.
