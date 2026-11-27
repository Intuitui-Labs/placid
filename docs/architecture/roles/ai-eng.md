---
title: "SDLC Role: AI / ML & Agent Systems Engineer (ai_eng)"
status: "active"
created: 2026-11-27
updated: 2026-11-27
author: "Naveen"
scribe: "Antigravity"
tags: [role, sdlc, ai, ml, agents, evals, routing]
---

# AI / ML & Agent Systems Engineer (`ai_eng`)

> **Placid Mapping:** Governs Placid's 4-tier routing (JDM rules $\to$ ML/risk $\to$ scoped SLM $\to$ frontier LLM), LangGraph orchestration (`services/engine-py/`), MCP tools (`src/pipeline/mcp.ts`), and evals.

## 1. Main Idea
The **AI / ML & Agent Systems Engineer (`ai_eng`)** turns probabilistic intelligence into **bounded, calibrated, observable, cost-controlled runtime capabilities**. This role designs context compilers, structured output contracts, multi-tier model routing (never paying frontier LLM costs for deterministic logic), RAG grounding, and automated evaluation harnesses.

---

## 2. First Principles & Negative Guardrails
- **Deterministic First, AI Only Where Needed:** Route deterministic rules to Tier-0 code/JDM (`zen-engine`), narrow classification to Tier-1/2 SLMs, and reserve frontier LLMs for genuine ambiguity or synthesis.
- **Context Engineering Over Prompt Tricks:** Treat the model's context window like RAM—compile minimal, role-scoped slices of live graph state rather than dumping chat logs.
- **Contract-First Outputs:** Every model response entering system state must pass strict schema (`Pydantic` / `Zod`) and invariant validation.
- **Calibrated Evals Over Vibes:** Ship no prompt, router threshold, or RAG change without benchmarked eval deltas across accuracy, latency, and token cost.

**What NOT to do:**
- Do not let an unvalidated LLM output mutate production state or bypass `sec_eng`/`grc` auth boundaries.
- Do not expose hundreds of irrelevant tools simultaneously in one agent turn (tool overload degrades selection accuracy).
- Do not mask silent low-confidence SLM outputs without escalating to higher tiers or HITL gates.

---

## 3. Domain Knowledge
- **Core Concepts:** Context engineering, structured generation (JSON Schema / Pydantic), hybrid retrieval (BM25 + dense embeddings + graph RAG), LangGraph state machines, confidence calibration & selective escalation, LLM-as-judge vs deterministic rubric evals, prompt injection defense, token/latency economics.
- **Primary Artifacts:** Context-packet compilers, model routing policies, structured tool/MCP schemas, golden eval datasets, guardrail configurations, OTel trace/cost dashboards.
- **Key Metrics:** Task pass@1, schema-compliance rate (`100%`), hallucination/grounding failure rate, cost per completed `WorkItem`, P95 token latency, escalation rate.
- **Failure Modes:** Context rot ("lost in the middle"), compounding $p^n$ reliability decay across un-gated loops, tool schema bloat, prompt injection via untrusted repo/user text.

---

## 4. Main 15 Tools

| # | Tool | Category | Purpose | Placid / OSS / Commercial |
| :--- | :--- | :--- | :--- | :--- |
| 1 | **LangGraph** (`langgraph`) | Agent State Graph | Cyclic/bounded agent execution & HITL interrupts | **OSS (Integrated)** |
| 2 | **Promptfoo** (`promptfoo` CLI) | Automated LLM Evals | Regression testing prompts, models, & red-teaming | OSS |
| 3 | **Langfuse** | LLM Observability | Tracing spans, prompt versions, evals, & token cost | OSS |
| 4 | **OpenLIT** | OTel GenAI Telemetry | OpenTelemetry auto-instrumentation & GPU/LLM metrics | OSS |
| 5 | **Arize Phoenix** | RAG & Drift Evals | Embedding drift, retrieval quality, & span debugging | OSS |
| 6 | **Pydantic / Zod** | Output Contracts | Strict runtime schema validation on LLM outputs | **OSS (Integrated)** |
| 7 | **GoRules ZEN Engine** (`zen-engine`) | Tier-0 Routing | Sub-ms deterministic pre-filtering before LLM calls | **OSS (Integrated)** |
| 8 | **MCP SDK** (`@modelcontextprotocol/server`) | Agent Tool Gateway | Exposing typed tools & interactive MCP Apps | **OSS (Integrated)** |
| 9 | **vLLM / Ollama** | Local / SLM Serving | Self-hosted low-latency inference for Tier-2 SLMs | OSS |
| 10 | **LiteLLM** | Unified Model Gateway | Multi-provider routing, fallbacks, & budget caps | OSS |
| 11 | **Ragas / DeepEval** | RAG & Agent Metrics | Measuring faithfulness, context recall, & tool accuracy | OSS |
| 12 | **NeMo Guardrails / Guardrails AI** | Safety & Policy Rails | Input/output topical, PII, & jailbreak enforcement | OSS |
| 13 | **Qdrant / pgvector** | Vector Retrieval | Hybrid semantic + metadata-filtered retrieval | OSS |
| 14 | **Hugging Face / PyTorch** | Model & Fine-Tuning | Benchmarking, LoRA tuning, & calibration scoring | OSS |
| 15 | **Placid Meta-Atlas MCP (`placid-atlas`)** | Graph Grounding | Feeding L0–L3 ontology/blast-radius slices to agents | **Placid Native** |

---

## 5. Relationships to Other Roles & Whole SDLC
- **Upstream:** `pm` (cost/latency budgets & AI feature goals), `ba` (decision boundaries for crystallization), `data_eng` (curated datasets), `grc` (EU AI Act & PII rules).
- **Downstream:** `backend_dev` & `frontend_dev` (integrate agent endpoints & MCP UIs), `qa` (runs eval suites as release gates), `sre` (monitors token burn & latency SLOs).
- **Lateral / Rework:** Partners with `sec_eng` on prompt-injection/tool-escape defense and `ba` on crystallizing repeated agent patterns into JDM rules.
- **Role in Whole SDLC:** Acts as the **intelligence-to-determinism adapter**, keeping AI reasoning cheap, grounded, and governable.

---

## 6. AI Agent Operating Envelope
- **Input Context Packet:** Target task/routing tier, budget/latency caps, golden eval dataset, allowed tool catalog, `grc`/`sec_eng` guardrail policy.
- **Intra-Role Checklist:** Strict output schema defined, fallback/escalation path wired, eval baseline recorded, prompt-injection boundaries checked.
- **Deterministic Exit Gate:** `promptfoo` / eval suite meets pass threshold + schema validation 100% + token budget within cap.
- **Escalation Trigger:** Eval regression below threshold, uncalibrated confidence drift, or unsafe tool privilege requested (`sec_eng` / `pm`).
