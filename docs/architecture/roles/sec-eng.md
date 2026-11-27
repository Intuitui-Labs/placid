---
title: "SDLC Role: Application Security Engineer (sec_eng)"
status: "active"
created: 2026-11-27
updated: 2026-11-27
author: "Naveen"
scribe: "Antigravity"
tags: [role, sdlc, security, appsec, threat-modeling, sast]
---

# Application Security Engineer (`sec_eng`)

> **Placid Mapping:** Governs trust boundaries (e.g., `server/__tests__/apiSecurity.test.ts`, default `readOnly: true`, path/symlink containment), supply-chain checks, and planned Cedar/SAST gates.

## 1. Main Idea
The **Application Security Engineer (`sec_eng`)** owns **threat modeling, attack-surface reduction, authorization/authentication integrity, secret & dependency hygiene, and vulnerability verification** across code, containers, and AI tool boundaries.

---

## 2. First Principles & Negative Guardrails
- **Least Privilege & Deny-by-Default:** Services, users, and AI agents start with minimal permissions (`readOnly: true` until explicitly authorized).
- **Defense in Depth:** Never rely on a single check (e.g., lexical path check without `realpathSync` symlink containment, or frontend validation without backend authZ).
- **Zero Secrets in Code or Context:** Credentials never live in git history, client bundles, or unredacted LLM logs.
- **Mediated Effect Boundaries for Agents:** Assume prompt injection can occur in untrusted repo files or user inputs; enforce security in deterministic runtime layers, not prompt instructions.

**What NOT to do:**
- Do not approve features with unauthenticated admin/mutation routes or unvalidated path/SQL/command inputs.
- Do not allow `eval()`, unsafe deserialization, or arbitrary shell interpolation on untrusted inputs.
- Do not mark vulnerabilities resolved without a verified patch or time-bound compensating control (`grc`).

---

## 3. Domain Knowledge
- **Core Concepts:** STRIDE threat modeling, OWASP Top 10 / ASVS / LLM Top 10, AuthN (OIDC/OAuth2/JWT) vs AuthZ (RBAC/ABAC/ReBAC), SSRF/CSRF/XSS/SQLi/Path Traversal, supply-chain security (SLSA, SBOM, pin/checksum verification), secret rotation, cryptographic signing (Ed25519/SHA-256 vs non-crypto FNV-1a).
- **Primary Artifacts:** Threat models, SAST/DAST/SCA findings, Cedar/OPA authZ policies, security regression test suites, vulnerability triage & SLAs.
- **Key Metrics:** Critical/high open CVEs (`0` in release), mean-time-to-remediate (MTTR), leaked-secret count (`0`), authZ test coverage.
- **Failure Modes:** Symlink/traversal escapes, `eval` injection, confused-deputy AI tool execution, unpinned compromised dependencies, stale JWT/session invalidation.

---

## 4. Main 15 Tools

| # | Tool | Category | Purpose | Placid / OSS / Commercial |
| :--- | :--- | :--- | :--- | :--- |
| 1 | **Semgrep** | SAST | Fast custom & rule-based static security scanning | OSS / Commercial |
| 2 | **CodeQL** | Semantic SAST | Deep inter-procedural taint & vulnerability queries | **OSS (Adapter Ready)** |
| 3 | **Joern** | Code Property Graph | CPG-based vulnerability & dataflow analysis | **OSS (Adapter Ready)** |
| 4 | **Trivy** | Container & IaC Scan | Scanning images, filesystems, & misconfigs for CVEs | OSS |
| 5 | **OSV-Scanner** | Dependency SCA | Checking lockfiles against OSV vulnerability DB | OSS |
| 6 | **Gitleaks / TruffleHog** | Secret Detection | Blocking committed or staged credentials | OSS |
| 7 | **OWASP ZAP / Nuclei** | DAST | Automated dynamic scanning of live HTTP APIs/UI | OSS |
| 8 | **AWS Cedar** (`cedar` CLI) | AuthZ Policy Engine | Formally analyzable RBAC/ABAC permission rules | OSS |
| 9 | **OPA / Conftest** | Policy Gate | Enforcing security invariants across configs & CI | OSS |
| 10 | **Sigstore / Cosign** | Supply Chain Signing | Signing & verifying container/release provenance | OSS |
| 11 | **Syft** | SBOM Generation | Inventorying all runtime/build dependencies | OSS |
| 12 | **Snyk / Socket** | Supply Chain Risk | Detecting malicious packages & transitive exploits | Commercial |
| 13 | **Burp Suite** | Manual AppSec Audit | Deep HTTP/authZ penetration & fuzz testing | Commercial |
| 14 | **HashiCorp Vault / SOPS** | Secrets Management | Encrypted secrets & short-lived dynamic creds | OSS |
| 15 | **Placid API Security Suite (`apiSecurity.test.ts`)** | Boundary Regression | Verifying read-only defaults & symlink/traversal blocks | **Placid Native** |

---

## 5. Relationships to Other Roles & Whole SDLC
- **Upstream:** `architect` (trust boundaries & data flows), `backend_dev` / `frontend_dev` / `ai_eng` (implementations & tool scopes), `devops` (images & CI).
- **Downstream:** `qa` (integrates security regression tests), `devops` (release blocking gates), `grc` (evidence for SOC2/ISO).
- **Lateral / Rework:** Issues `SECURITY_BLOCK` rework directly to developers or `architect`; advises `sre` on runtime WAF/intrusion alerts.
- **Role in Whole SDLC:** Acts as the **adversarial defender**, ensuring agentic speed never ships exploitable trust-boundary failures.

---

## 6. AI Agent Operating Envelope
- **Input Context Packet:** Threat surface diff (new routes, auth changes, file/exec calls, new deps), `architect` trust boundary diagram, SBOM/lockfile diff.
- **Intra-Role Checklist:** Input validation & canonical path checks present, least-privilege authZ enforced, zero secrets in diff, no unsafe `eval`/shell sinks, dependencies audited.
- **Deterministic Exit Gate:** `gitleaks` (`0` secrets) + `osv-scanner`/`trivy` (`0` critical/high unwaived CVEs) + `semgrep`/security tests pass.
- **Escalation Trigger:** Critical vulnerability in prod dependency, authZ bypass discovered, or requested waiver on high-severity finding (requires human `sec_eng` + `grc`).
