---
title: "Agent Orchestration: Deterministic State Rails vs. 'AI Dancing in a Vacuum' (CrewAI vs. LangGraph vs. Temporal)"
status: "active"
created: 2026-11-24
updated: 2026-11-24
author: "Naveen"
scribe: "Antigravity"
tags: [architecture, agent-work, determinism, crewai, langgraph, temporal, wso2, choreo]
---

# Agent Orchestration: Deterministic State Rails vs. "AI Dancing in a Vacuum"

[Main synthesis](2026-11-24-agent-workflow-platform-comparison.md) · [Developer Sentiment](2026-11-24-developer-reality-and-community-sentiment.md) · [Gartner BOAT Audit](2026-11-24-gartner-boat-critical-capabilities-and-litigation-audit.md) · [Documentation Index](../INDEX.md)

Reviewed **24 November 2026**. Scope: Deep technical autopsy of multi-agent orchestration frameworks (CrewAI, LangGraph, Temporal, Camunda, Placid Factory Line), addressing the core production failure mode of unconstrained agent role-play ("AI dancing in a vacuum"), developer community ground truth (global and Sri Lankan), and the architectural distinction between WSO2 Choreo and Ballerina.

---

## 1. WSO2 Choreo vs. Ballerina: The Clarification

**Is Choreo its own programming language?**
**No. Choreo is NOT a programming language.**

```
┌───────────────────────────────────────────────────────────────────────────┐
│                           THE WSO2 STACK SPLIT                            │
├─────────────────────────────────────┬─────────────────────────────────────┤
│ BALLERINA (The Language)            │ CHOREO (The Cloud Platform / PaaS)  │
│ • Open-source programming language  │ • Kubernetes-native developer PaaS  │
│   engineered by WSO2 in Colombo.    │   (Internal Developer Platform).    │
│ • Integration-as-code: network      │ • Manages CI/CD, environments,     │
│   types, HTTP/gRPC, and endpoints   │   API gateways, observability, and  │
│   are first-class syntax.           │   private/public data planes.       │
│ • AST-based visual 1:1 round-trip:  │ • Can host Ballerina services, but  │
│   code writes diagrams; diagrams    │   also polyglot Docker containers   │
│   write code.                       │   (Python, Go, Node.js, Java).      │
└─────────────────────────────────────┴─────────────────────────────────────┘
```

Choreo uses **Ballerina** as its native integration engine because Ballerina's compiler was designed with an Abstract Syntax Tree (AST) that allows bi-directional visual-to-code synchronization. However, Choreo itself is an enterprise cloud PaaS, not a syntax.

---

## 2. The Core Problem: "AI Dancing in a Vacuum"

The phrase *"making AI dance in a vacuum"* describes the foundational failure mode of unconstrained multi-agent frameworks (CrewAI, AutoGen, raw ReAct loops):

```
                                  [ THE "VACUUM DANCING" TRAP ]
                                  (CrewAI / AutoGen / ReAct)
                                                │
                          ┌─────────────────────┴─────────────────────┐
                          ▼                                           ▼
                 Autonomous Agent A                          Autonomous Agent B
               "Senior Market Researcher"                 "Principal Financial Analyst"
                          │                                           ▲
                          │     "Here is my vague summary..."         │
                          └───────────────────────────────────────────┘
                                "Can you clarify point 3?"
                                                │
                                 [ Infinite Token Burn Loop ]
                                 [ Context Window Overflow ]
                                 [ Hallucinated Completion ]
```

### Why Autonomous Agent Role-Play Fails in Production:
1. **The Probabilistic Black Hole ($p^n$ Decay):**
   If an agent has a 90% chance of making the correct decision at each step, a 6-step autonomous conversation between two agents has a success probability of only $0.9^6 = 53\%$. By step 10, the pipeline is essentially rolling dice ($34\%$).
2. **Context Degradation & Silent Drift:**
   As agents converse, the prompt history accumulates conversational boilerplate ("Thank you for that insightful analysis, colleague!"). Key constraints, schemas, and instructions get pushed out of the model's high-attention zones.
3. **Untestable State Transitions:**
   Because the LLM decides *who* talks to *whom* next, developers cannot write unit tests, verify idempotency, or reproduce customer bug reports.

---

## 3. The Solution: Constrain Intelligence to Nodes, Make the Rails Deterministic

Production-grade engineering mandates that **business logic and state routing must NEVER be delegated to an LLM**.

```
                           [ THE DETERMINISTIC ORCHESTRATION MODEL ]
                                (LangGraph / Temporal / Placid)
                                                │
                        ┌───────────────────────┴───────────────────────┐
                        │        DETERMINISTIC CONTROL PLANE            │
                        │  • Explicit State Schema (Pydantic / Zod)     │
                        │  • Fixed Directed Graph / Finite State Machine │
                        │  • Zero-Token Poka-Yoke Validation Gates      │
                        └───────────────────────┬───────────────────────┘
                                                │
           ┌────────────────────────────────────┼────────────────────────────────────┐
           ▼                                    ▼                                    ▼
     [ Station 1 ]                        [ Station 2 ]                        [ Station 3 ]
Deterministic Intake                Bounded Agent Reasoning              Deterministic Verification
• Schema validation                 • LLM called in single-turn          • AST syntax checks
• Context extraction                  structured sandbox                 • Unit tests run in sandbox
• Zero-token route                  • Outputs strict JSON schema         • Human-in-the-loop gate
```

### Framework Comparison: How Deterministic Are They?

| Feature | CrewAI (Autonomous Teams) | LangGraph (Agent-Native Graph) | Temporal.io (Durable Code) | Placid Factory Line |
|---|---|---|---|---|
| **Routing Mechanism** | LLM-driven / CrewAI Flows | **Explicit Graph Edges** | **Deterministic Code** | **6-Station Conveyor Belt** |
| **State Guarantee** | Memory strings / Pydantic | Typed State Object / Checkpoints | Event-Sourced Replay Log | Canonical SQLite/DuckDB Graph |
| **Infinite Loop Risk** | **High** (ReAct agent loops) | Low (Configurable max steps) | **Zero** (Timeout activities) | **Zero** (Station gate criteria) |
| **Human Approval** | Task callback | Native `interrupt()` | Native `Signal` | Native Station Gate |
| **Production Fit** | Prototyping / Brainstorming | Complex Agent Control Flows | Mission-Critical Backend | Multi-Perspective Engineering |

---

## 4. Grounded Developer Sentiment: What Local & Global Teams Actually Say

Grounded in community discussions across `r/DevLK` (Sri Lanka), `r/LangChain`, and engineering post-mortems:

### A. The Consensus on CrewAI: "The POC Trap"
* **Initial Excitement:** Developers love CrewAI for the first 48 hours because setting up a "researcher" and a "writer" looks magical in terminal demos.
* **Production Rejection:** Once moved to production, developers encounter infinite loops, random tool hallucinations, and unmanageable token bills. CrewAI introduced **CrewAI Flows** precisely because production users demanded deterministic, event-driven `@start` and `@listen` code decorators to constrain the agents.

### B. The Transition to LangGraph & Temporal
* **LangGraph as the Standard for Agentic Logic:** When Sri Lankan AI teams (e.g. at Rootcode AI, Axiata Digital Labs) build multi-step agents, they choose **LangGraph** because it treats agent flows like a **state machine**:
  > *"With LangGraph, I know exactly what state is entering the node and what state is exiting. If the LLM produces garbage, the edge router catches it, runs a Pydantic validation error, and forces a retry or routes to a human before anything touches our database."*
* **Temporal for Distributed Resilience:** Senior enterprise architects treat LangGraph as micro-orchestration, wrapping it inside a **Temporal Activity**. Temporal guarantees that if an AWS server reboots while an agent is thinking, the multi-day workflow does not lose its state.

---

## 5. Architectural Rule for Placid: Why Placid Rejects Autonomous Role-Play

Placid's entire architectural premise ([2026-11-20-anti-slop-control-plane-and-hybrid-db-adr.md](../decisions/2026-11-20-anti-slop-control-plane-and-hybrid-db-adr.md)) is built on eliminating "vacuum dancing":

1. **No Autonomous Chatting:** Agents representing different roles (PM, Architect, Dev, QA) never debate each other in an open LLM prompt chatroom.
2. **The 6-Station Poka-Yoke Conveyor:** Work moves sequentially through physical stations:
   - Station 1: Intake & Context
   - Station 2: Domain Modeling & Rules (GoRules ZEN Engine)
   - Station 3: Architecture & Schema
   - Station 4: Implementation Code
   - Station 5: Automated Verification & Unit Tests
   - Station 6: QA Acceptance & Evidence Signoff
3. **Zero-Token Verification:** Moving from Station 4 to Station 5 does not ask an LLM *"Do you think the code is good?"*. It runs a deterministic compiler, a linter, and unit tests. If tests fail, the conveyor stops.
