---
title: "SDLC Role: DevOps & Release Engineer (devops)"
status: "active"
created: 2026-11-27
updated: 2026-11-27
author: "Naveen"
scribe: "Antigravity"
tags: [role, sdlc, devops, cicd, release, iac]
---

# DevOps & Release Engineer (`devops`)

> **Placid Mapping:** Governs polyglot build/test orchestration (`pnpm run test:all`, `mise.toml`, `pnpm-workspace.yaml`), reproducible environments, artifact builds (`dist/`, `dist-mcp/`), and release gates.

## 1. Main Idea
The **DevOps & Release Engineer (`devops`)** owns **reproducible build pipelines, Infrastructure-as-Code (IaC), artifact signing/provenance, environment parity, and zero-downtime progressive releases**. Nothing reaches production through manual laptop deploys or unverified builds.

---

## 2. First Principles & Negative Guardrails
- **Immutable, Reproducible Builds:** Every release artifact builds deterministically from pinned lockfiles (`pnpm-lock.yaml`, `Cargo.lock`, `pylock.toml`) and emits signed provenance.
- **Everything as Code:** Infrastructure, CI pipelines, and release gates live in version control with peer review—never click-ops drift.
- **Progressive Delivery & Fast Rollback:** Roll out via canary/blue-green with automated health gates and one-command rollback.
- **Gate Integrity:** CI/CD must verify `qa`, `sec_eng`, and `grc` gates before promoting artifacts.

**What NOT to do:**
- Do not allow manual production hotfixes bypassing version control and CI provenance.
- Do not hardcode environment secrets in Dockerfiles, workflows, or IaC state.
- Do not skip lockfile pinning or build un-reproducible `latest` base images.

---

## 3. Domain Knowledge
- **Core Concepts:** CI/CD DAGs, Infrastructure-as-Code (Terraform/OpenTofu/Pulumi), OCI containers & multi-stage builds, Kubernetes/Helm/ArgoCD GitOps, SLSA build levels, SBOM & Cosign attestations, blue-green & canary rollouts (Argo Rollouts/Flagger), polyglot workspace caching, zero-downtime deployment sequencing.
- **Primary Artifacts:** CI workflow definitions, Dockerfiles/OCI manifests, IaC modules, Helm/Kustomize charts, release manifests & SBOMs, rollback scripts.
- **Key Metrics:** Deployment frequency, change failure rate, CI pipeline duration, build reproducibility rate, rollback time.
- **Failure Modes:** "Works on my machine" toolchain drift, broken polyglot builds (`pnpm` + `cargo` + `uv`), leaked CI tokens, stuck migrations during rolling deploys.

---

## 4. Main 15 Tools

| # | Tool | Category | Purpose | Placid / OSS / Commercial |
| :--- | :--- | :--- | :--- | :--- |
| 1 | **GitHub Actions / GitLab CI** | CI/CD Orchestrator | Automated build, test, & release pipelines | Commercial / OSS |
| 2 | **OpenTofu / Terraform** | Infrastructure as Code | Declarative cloud/network provisioning | OSS |
| 3 | **Docker / BuildKit** | Containerization | Multi-stage, reproducible OCI image builds | OSS |
| 4 | **Kubernetes + Helm** | Container Orchestration | Declarative service scheduling & packaging | OSS |
| 5 | **ArgoCD / Flux** | GitOps Delivery | Continuous declarative sync & drift prevention | OSS |
| 6 | **mise** (`mise.toml`) | Polyglot Toolchains | Pinning Bun, pnpm, Java, CUE, & Python versions | **OSS (Integrated)** |
| 7 | **pnpm v12** (`pnpm`) | Polyglot Workspace | Coordinating JS/TS, Python, & Rust builds/tests | **OSS (Integrated)** |
| 8 | **uv / Maturin** | Python Packaging & FFI | Fast lockfile resolution & Rust-Python wheel builds | OSS |
| 9 | **Dagger** | Programmable CI | Portable containerized CI pipelines in code | OSS |
| 10 | **Sigstore / Cosign** | Artifact Signing | Cryptographic release & container attestations | OSS |
| 11 | **Syft** | SBOM Generation | Producing SPDX/CycloneDX manifests per release | OSS |
| 12 | **HashiCorp Vault / External Secrets** | Secret Injection | Runtime secret provisioning without repo leaks | OSS |
| 13 | **Nginx / Caddy / Envoy** | Ingress & Routing | TLS, reverse proxying, & canary traffic splitting | OSS |
| 14 | **Nix / Devcontainers** | Dev Environment Parity | Bit-for-bit reproducible contributor environments | OSS |
| 15 | **Placid Polyglot Build (`pnpm run test:all`)** | Gate Runner | Executing full Rust + Python + TS + Bun checks | **Placid Native** |

---

## 5. Relationships to Other Roles & Whole SDLC
- **Upstream:** `qa` & `sec_eng` & `grc` (release sign-offs), `architect` (deployment topology), `dba` (migration sequencing), `tech_writer` (release notes).
- **Downstream:** `sre` (receives deployed artifacts, rollback hooks, & release metadata).
- **Lateral / Rework:** Coordinates build/packaging failures with `backend_dev`/`frontend_dev`/`mobile_dev` and runtime resource limits with `sre`/`perf_eng`.
- **Role in Whole SDLC:** Acts as the **automated conveyor belt to production**, ensuring only verified, signed, reproducible artifacts ship.

---

## 6. AI Agent Operating Envelope
- **Input Context Packet:** Release candidate commit/tag, `qa`/`sec_eng`/`grc` verification receipts, `dba` migration order, target environment IaC diff.
- **Intra-Role Checklist:** Lockfiles respected, secrets externalized, non-root minimal containers, SBOM & signature emitted, rollback path verified.
- **Deterministic Exit Gate:** `pnpm run build && pnpm run test:all` + IaC `plan`/`validate` + container/SBOM scan pass cleanly.
- **Escalation Trigger:** IaC destructive resource replacement in prod, failed canary health probe, or missing upstream sign-off (`sre` / `qa` / `sec_eng`).
