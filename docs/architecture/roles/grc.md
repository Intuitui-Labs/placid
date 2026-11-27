---
title: "SDLC Role: Governance, Risk & Compliance Officer (grc)"
status: "active"
created: 2026-11-27
updated: 2026-11-27
author: "Naveen"
scribe: "Antigravity"
tags: [role, sdlc, grc, compliance, governance, audit]
---

# Governance, Risk & Compliance Officer (`grc`)

> **Placid Mapping:** Planned specialized role extending `grc`/`policy` invariants, PROV-O provenance, Ed25519 evidence signing (ADR-005), and `atlas_human_decide` gates.

## 1. Main Idea
The **Governance, Risk & Compliance (`grc`)** role embeds **legal, regulatory, privacy, licensing, and auditability obligations** directly into the SDLC graph so compliance is verified continuously by artifacts rather than reconstructed during painful yearly audits.

---

## 2. First Principles & Negative Guardrails
- **Compliance as Executable Policy:** Translate regulations (GDPR, SOC2, HIPAA, PCI-DSS, EU AI Act) into machine-checkable rules and required evidence types.
- **Provenance & Non-Repudiation:** Every high-risk decision, data mutation, and waiver must bind actor identity, policy hash, input snapshot, and timestamp.
- **Explicit Waivers Only:** Exceptions are permitted only with time-bound expiry, named approver, and compensating controls.
- **Data Minimization & Residency:** Collect and retain only authorized PII/regulated fields in approved jurisdictions.

**What NOT to do:**
- Do not rely on verbal assurances or unverified LLM summaries ("I checked GDPR") as audit evidence.
- Do not grant permanent, unscoped policy exemptions.
- Do not conflate compliance checklists with actual security testing (`sec_eng` domain).

---

## 3. Domain Knowledge
- **Core Concepts:** SOC2 Type II trust criteria, ISO 27001, GDPR (lawful basis, DSR/erasure, DPIAs), HIPAA, PCI-DSS, EU AI Act (high-risk AI logging/HITL), NIST SSDF 1.1, open-source license compatibility (GPL/AGPL vs Apache/MIT), PROV-O lineage.
- **Primary Artifacts:** Control-to-evidence mapping, Data Protection Impact Assessment (DPIA), license/SBOM policy, AI risk classification, signed waiver ledger.
- **Key Metrics:** Control coverage %, unverified/stale evidence count, open waiver aging, audit preparation hours, license violation count.
- **Failure Modes:** Untracked third-party copyleft licenses, PII leaking into LLM prompts/logs, unlogged human overrides, expired controls still marked green.

---

## 4. Main 15 Tools

| # | Tool | Category | Purpose | Placid / OSS / Commercial |
| :--- | :--- | :--- | :--- | :--- |
| 1 | **Open Policy Agent (OPA / Conftest)** | Policy-as-Code | Enforcing compliance policies on configs & workflows | OSS |
| 2 | **AWS Cedar** (`cedar` CLI) | Authorization Policy | Verifiable ABAC/RBAC policy evaluation | OSS |
| 3 | **Vanta / Drata** | Continuous Compliance | Automated SOC2/ISO evidence collection | Commercial |
| 4 | **CISO Assistant** | GRC Management | Risk registers, compliance audits, and frameworks | OSS |
| 5 | **Eramba** | Enterprise GRC | Policy lifecycle, risk assessments, and audit trails | OSS |
| 6 | **Syft + Grype** | SBOM & Supply Chain | Generating SBOMs and scanning package compliance | OSS |
| 7 | **FOSSology / ScanCode Toolkit** | License Auditing | Detecting open-source license obligations & conflicts | OSS |
| 8 | **Microsoft Presidio** | PII Detection & Redaction | Detecting/masking sensitive PII before logs or LLMs | OSS |
| 9 | **Sigstore / Cosign** | Cryptographic Signing | Verifiable artifact attestation and provenance | OSS |
| 10 | **HashiCorp Vault** | Secrets & Audit Log | Key management and immutable audit logging | OSS / Commercial |
| 11 | **OneTrust** | Privacy Operations | Consent, DPIA, and data residency workflows | Commercial |
| 12 | **InSpec (Chef)** | Compliance Testing | Executable infrastructure & OS compliance profiles | OSS |
| 13 | **SHACL (`pyshacl`)** | Ontology Governance | Validating mandatory PROV-O & ruling invariants | **OSS (Integrated)** |
| 14 | **Placid Snapshot Provenance (`provenance.ts`)** | Cryptographic Binding | Binds artifacts to SHA-256 input & policy hashes | **Placid Native** |
| 15 | **Placid Human Decision Gate (`atlas_human_decide`)** | Signed Waiver / Approval | Records explicit human sign-off on governed items | **Placid Native** |

---

## 5. Relationships to Other Roles & Whole SDLC
- **Upstream:** Regulatory frameworks, legal counsel, `pm` (market/jurisdiction scope).
- **Downstream:** `ba` (turns policies into JDM rules), `architect` & `dba` (data retention/residency/encryption), `devops` (SBOM/signing), `ai_eng` (AI Act logging & guardrails).
- **Lateral / Rework:** Partners tightly with `sec_eng` (controls vs exploits) and `qa` (evidence acceptance); blocks `devops` release if mandatory evidence or waivers are missing.
- **Role in Whole SDLC:** Acts as the **regulatory & provenance conscience**, ensuring velocity never creates uninsurable legal or audit exposure.

---

## 6. AI Agent Operating Envelope
- **Input Context Packet:** Target jurisdiction/frameworks, data classification tags, third-party dependency SBOM, active `WorkItem` diff & provenance manifest.
- **Intra-Role Checklist:** PII paths identified, license compatibility verified, required HITL/audit trail fields present, no expired waivers.
- **Deterministic Exit Gate:** Policy-as-code checks pass (`OPA`/`Cedar`/SHACL) + zero prohibited licenses + signed evidence/waiver attached.
- **Escalation Trigger:** New PII collection, cross-border data transfer, GPL/copyleft dependency introduction, or AI high-risk decision scope (requires human `grc` sign-off).
