"""
Proof-of-Concept: Unified Multi-Perspective Agentic Workflow Engine
==================================================================
Demonstrates consolidating fragmented SDLC/workflow perspectives into ONE canonical
hierarchical graph database backed by:
  - Pydantic v2 (Typed Canonical Node Contracts & Zero-Trust Scoping)
  - GoRules `zen-engine` (Rust PyO3 deterministic Tier 0 Decision Model / JDM)
  - LangGraph v1.2+ (Hierarchical Layer 0 -> Layer 1/2 Subgraphs & HITL `interrupt`)

Run:
    python poc_unified_graph_engine.py
"""

from __future__ import annotations

import copy
import json
import operator
import sys
import uuid
from datetime import datetime, timezone
from typing import Annotated, Any, Literal, TypedDict

import zen
from langgraph.checkpoint.memory import InMemorySaver
from langgraph.graph import END, START, StateGraph
from langgraph.types import Command, interrupt
from pydantic import BaseModel, Field

if hasattr(sys.stdout, "reconfigure"):
    sys.stdout.reconfigure(encoding="utf-8")


# ==============================================================================
# PART A: CANONICAL MULTI-PERSPECTIVE GRAPH DATABASE (1 NODE = 6 PERSPECTIVES)
# ==============================================================================


class PMPerspective(BaseModel):
    """Layer 0/1 Executive & Product intent facet."""

    goal: str
    kpis: list[str]
    budget_cap_usd: float
    scope_approved: bool = True


class BAPerspective(BaseModel):
    """Business Analyst policy, acceptance criteria, and executable JDM rules."""

    rule_version: str
    acceptance_criteria: list[str]
    jdm_decision_model: dict[str, Any] | None = None


class ProjMPerspective(BaseModel):
    """Project Manager delivery, SLA, dependency, and escalation controls."""

    owner_role: str
    sla_ms: int
    dependencies: list[str] = Field(default_factory=list)
    escalation_target: str


class ArchitectPerspective(BaseModel):
    """Architect zero-trust data scoping & contract specification."""

    allowed_input_fields: list[str]
    allowed_tools: list[str]
    output_fields: list[str]


class RouterPolicyPerspective(BaseModel):
    """4-Tier Hybrid Router thresholds & blast-radius governance."""

    enabled_tiers: list[Literal["tier0_jdm", "tier1_ml", "tier2_slm", "tier3_frontier_hitl"]]
    slm_confidence_threshold: float = 0.85
    hitl_blast_radius_usd: float = 25000.0


class DecisionReceipt(BaseModel):
    """Immutable audit receipt linking runtime trace back to PM/BA governance."""

    receipt_id: str
    trace_id: str
    timestamp_utc: str
    layer0_node_id: str
    executed_node_id: str
    ba_rule_version: str
    router_tier: str
    rationale: str
    estimated_cost_usd: float
    latency_ms: float
    decision: str
    human_approver: str | None = None
    hitl_note: str | None = None
    raw_trace: dict[str, Any] = Field(default_factory=dict)


class QAAuditPerspective(BaseModel):
    """Verification assertions and immutable execution lineage."""

    test_assertions: list[str]
    receipts: list[DecisionReceipt] = Field(default_factory=list)


class CanonicalGraphNode(BaseModel):
    """Single source of truth stored once, projected cleanly per persona."""

    node_id: str
    title: str
    parent_node_id: str | None = None
    layer_depth: Literal[0, 1, 2]
    pm: PMPerspective
    ba: BAPerspective
    projm: ProjMPerspective
    architect: ArchitectPerspective
    router: RouterPolicyPerspective
    qa_audit: QAAuditPerspective


class CanonicalGraphStore:
    """In-memory canonical node store supporting role-filtered projections."""

    def __init__(self) -> None:
        self._nodes: dict[str, CanonicalGraphNode] = {}

    def upsert(self, node: CanonicalGraphNode) -> None:
        self._nodes[node.node_id] = node

    def get(self, node_id: str) -> CanonicalGraphNode:
        return self._nodes[node_id]

    def project(
        self, role: Literal["pm", "ba", "projm", "architect", "qa_audit"]
    ) -> list[dict[str, Any]]:
        """Project the single underlying graph into a role-specific UI lens."""
        projections: list[dict[str, Any]] = []
        for node in self._nodes.values():
            facet = getattr(node, role)
            projections.append(
                {
                    "node_id": node.node_id,
                    "parent_node_id": node.parent_node_id,
                    "layer_depth": node.layer_depth,
                    "title": node.title,
                    f"{role}_lens": facet.model_dump(
                        exclude={"jdm_decision_model"} if role == "ba" else set()
                    ),
                    **(
                        {
                            "jdm_rules_count": len(
                                facet.jdm_decision_model["nodes"][1]["content"]["rules"]
                            )
                        }
                        if role == "ba" and facet.jdm_decision_model
                        else {}
                    ),
                }
            )
        return projections


def build_seed_jdm_model() -> dict[str, Any]:
    """Build a valid GoRules JDM decision table authored under the BA lens."""
    return {
        "contentType": "application/vnd.gorules.decision",
        "nodes": [
            {
                "id": "in1",
                "type": "inputNode",
                "name": "Scoped Vendor Payload",
                "position": {"x": 0, "y": 0},
            },
            {
                "id": "dt1",
                "type": "decisionTableNode",
                "name": "Vendor Onboarding & Invoice Policy",
                "position": {"x": 220, "y": 0},
                "content": {
                    "hitPolicy": "first",
                    "inputs": [
                        {"id": "i_amt", "name": "Amount USD", "field": "amount_usd", "type": "expression"},
                        {"id": "i_ver", "name": "Verified Vendor", "field": "vendor_verified", "type": "expression"},
                        {"id": "i_cat", "name": "Category", "field": "category", "type": "expression"},
                    ],
                    "outputs": [
                        {"id": "o_dec", "name": "Decision", "field": "decision", "type": "expression"},
                        {"id": "o_hit", "name": "Matched Tier 0", "field": "matched_tier0", "type": "expression"},
                        {"id": "o_why", "name": "Rule Rationale", "field": "rule_rationale", "type": "expression"},
                    ],
                    "rules": [
                        {
                            "_id": "r_std_auto_approve",
                            "i_amt": "<= 5000",
                            "i_ver": "true",
                            "i_cat": "",
                            "o_dec": "'auto_approve'",
                            "o_hit": "true",
                            "o_why": "'Matched Tier-0 deterministic rule: verified vendor <= $5,000'",
                        },
                        {
                            "_id": "r_blocked_sanctioned",
                            "i_amt": "",
                            "i_ver": "",
                            "i_cat": "'sanctioned_high_risk'",
                            "o_dec": "'auto_reject'",
                            "o_hit": "true",
                            "o_why": "'Matched Tier-0 compliance block: sanctioned_high_risk category'",
                        },
                        {
                            "_id": "r_fallback_router",
                            "i_amt": "",
                            "i_ver": "",
                            "i_cat": "",
                            "o_dec": "'escalate_to_ai_tiers'",
                            "o_hit": "false",
                            "o_why": "'No deterministic Tier-0 rule matched; pass to Tier 1-3 router'",
                        },
                    ],
                },
            },
            {
                "id": "out1",
                "type": "outputNode",
                "name": "Policy Decision Output",
                "position": {"x": 460, "y": 0},
            },
        ],
        "edges": [
            {"id": "e1", "sourceId": "in1", "targetId": "dt1", "type": "edge"},
            {"id": "e2", "sourceId": "dt1", "targetId": "out1", "type": "edge"},
        ],
    }


def seed_canonical_graph() -> CanonicalGraphStore:
    """Create a 3-layer hierarchical workflow stored in one canonical graph."""
    store = CanonicalGraphStore()

    store.upsert(
        CanonicalGraphNode(
            node_id="node_l0_vendor_onboarding",
            title="Onboard & Pay Enterprise Vendor",
            parent_node_id=None,
            layer_depth=0,
            pm=PMPerspective(
                goal="Automate low-risk vendor payouts while gating high-risk exceptions.",
                kpis=["< 5s median approval latency", "Zero unapproved payouts > $25k"],
                budget_cap_usd=500.0,
                scope_approved=True,
            ),
            ba=BAPerspective(
                rule_version="v1.0.0",
                acceptance_criteria=[
                    "Verified vendors <= $5,000 auto-approve deterministically.",
                    "Unverified or high-value exceptions escalate with human sign-off.",
                ],
            ),
            projm=ProjMPerspective(
                owner_role="VP Operations",
                sla_ms=30000,
                dependencies=[],
                escalation_target="Head of Procurement",
            ),
            architect=ArchitectPerspective(
                allowed_input_fields=["vendor_id", "amount_usd", "vendor_verified", "category", "document_text"],
                allowed_tools=["erp_read_vendor", "audit_sink"],
                output_fields=["final_decision", "audit_receipt"],
            ),
            router=RouterPolicyPerspective(
                enabled_tiers=["tier0_jdm", "tier1_ml", "tier2_slm", "tier3_frontier_hitl"],
                slm_confidence_threshold=0.85,
                hitl_blast_radius_usd=25000.0,
            ),
            qa_audit=QAAuditPerspective(
                test_assertions=["Every Layer 2 decision links back to node_l0_vendor_onboarding"]
            ),
        )
    )

    store.upsert(
        CanonicalGraphNode(
            node_id="node_l1_policy_router",
            title="KYC Policy Check & 4-Tier Hybrid Router",
            parent_node_id="node_l0_vendor_onboarding",
            layer_depth=1,
            pm=PMPerspective(
                goal="Minimize frontier LLM token burn by resolving routine work at Tier 0-2.",
                kpis=[">= 70% deterministic or SLM resolution rate"],
                budget_cap_usd=100.0,
                scope_approved=True,
            ),
            ba=BAPerspective(
                rule_version="v1.0.0",
                acceptance_criteria=[
                    "Run GoRules JDM table first; escalate only on unmatched edge cases.",
                    "Record human cure SLAs whenever conditional exceptions are approved.",
                ],
                jdm_decision_model=build_seed_jdm_model(),
            ),
            projm=ProjMPerspective(
                owner_role="Lead Business Analyst",
                sla_ms=5000,
                dependencies=["node_l0_vendor_onboarding"],
                escalation_target="Product Manager (HITL)",
            ),
            architect=ArchitectPerspective(
                allowed_input_fields=[
                    "amount_usd",
                    "vendor_verified",
                    "category",
                    "vendor_tenure_days",
                    "historical_disputes",
                    "document_text",
                ],
                allowed_tools=["zen_engine_jdm", "tabular_risk_scorer", "scoped_slm", "frontier_hitl"],
                output_fields=["decision", "router_tier", "rationale", "receipt"],
            ),
            router=RouterPolicyPerspective(
                enabled_tiers=["tier0_jdm", "tier1_ml", "tier2_slm", "tier3_frontier_hitl"],
                slm_confidence_threshold=0.85,
                hitl_blast_radius_usd=25000.0,
            ),
            qa_audit=QAAuditPerspective(
                test_assertions=[
                    "Unlisted input fields (e.g. secret_internal_notes) stripped before routing",
                    "Tier 0 resolves in < 5ms at $0.00",
                    "SLM confidence < 0.85 or amount >= $25k forces Tier 3 / HITL",
                ]
            ),
        )
    )

    return store


# ==============================================================================
# PART B: SCOPED CONTRACTS + 4-TIER AUDITABLE HYBRID ROUTER (ZEN + LANGGRAPH)
# ==============================================================================


class ScopedSLMOutput(BaseModel):
    """Contract-first Pydantic schema that Tier 2 SLM output must satisfy."""

    extracted_tax_status: Literal["valid_w9", "valid_eu_vat", "missing_or_ambiguous"]
    proposed_decision: Literal["approve_medium_tier", "escalate_frontier"]
    confidence: float = Field(ge=0.0, le=1.0)
    summary: str


class SubgraphState(TypedDict):
    """Scoped Layer 1/2 subgraph state (keeps parent gate metadata separate)."""

    trace_id: str
    layer0_node_id: str
    execution_node_id: str
    raw_payload: dict[str, Any]
    scoped_payload: dict[str, Any]
    stripped_fields: list[str]
    tier_logs: Annotated[list[str], operator.add]
    ml_risk_score: float
    slm_result: dict[str, Any]
    router_tier: str
    decision: str
    rationale: str
    estimated_cost_usd: float
    latency_ms: float
    human_approver: str | None
    hitl_note: str | None
    raw_trace: dict[str, Any]


class WorkflowState(SubgraphState):
    """Layer 0 parent orchestration state extending Layer 1/2 subgraph state."""

    pm_gate_log: str
    receipt: dict[str, Any]


def evaluate_tier1_classical_ml(scoped: dict[str, Any]) -> float:
    """
    Deterministic Tier 1 tabular risk scoring (simulating an XGBoost/sklearn model).
    Returns risk probability in [0.0, 1.0].
    """
    score = 0.12
    if not scoped.get("vendor_verified", False):
        score += 0.38
    if float(scoped.get("amount_usd", 0.0)) > 20000.0:
        score += 0.18
    if int(scoped.get("vendor_tenure_days", 0)) < 90:
        score += 0.15
    score += min(0.25, int(scoped.get("historical_disputes", 0)) * 0.12)
    return round(min(1.0, score), 3)


def invoke_tier2_scoped_slm(scoped: dict[str, Any], ml_risk: float) -> ScopedSLMOutput:
    """
    Simulated Scoped SLM structured extraction with calibrated confidence.
    Zero-trust: operates ONLY on `scoped` fields, validated via Pydantic.
    """
    doc = str(scoped.get("document_text", "")).lower()
    if "w9 verified" in doc or "vat valid" in doc:
        return ScopedSLMOutput(
            extracted_tax_status="valid_w9" if "w9" in doc else "valid_eu_vat",
            proposed_decision="approve_medium_tier" if ml_risk < 0.45 else "escalate_frontier",
            confidence=0.92,
            summary="Structured tax identifier present; policy alignment high.",
        )

    return ScopedSLMOutput(
        extracted_tax_status="missing_or_ambiguous",
        proposed_decision="escalate_frontier",
        confidence=0.58,
        summary="Tax documentation missing or ambiguous; below confidence threshold.",
    )


def build_unified_langgraph(store: CanonicalGraphStore, zen_engine: zen.ZenEngine):
    """
    Compile a hierarchical LangGraph:
      - Parent Graph = Layer 0 (PM Scope Gate -> Layer 1/2 Subgraph -> Audit Sink)
      - Child Subgraph = Layer 1/2 (Scope Filter -> Tier 0 JDM -> Tier 1 ML -> Tier 2 SLM -> Tier 3 HITL)
    """

    def load_node() -> CanonicalGraphNode:
        return store.get("node_l1_policy_router")

    # ---- Layer 1/2 Subgraph Nodes ----

    def scope_filter_node(state: SubgraphState) -> dict[str, Any]:
        node = load_node()
        allowed = set(node.architect.allowed_input_fields)
        raw = state["raw_payload"]
        scoped = {k: v for k, v in raw.items() if k in allowed}
        stripped = sorted([k for k in raw.keys() if k not in allowed])
        return {
            "scoped_payload": scoped,
            "stripped_fields": stripped,
            "tier_logs": [f"ScopeFilter: kept={sorted(scoped.keys())}, stripped={stripped}"],
        }

    def tier0_jdm_node(state: SubgraphState) -> dict[str, Any]:
        node = load_node()
        jdm_json = json.dumps(node.ba.jdm_decision_model)
        decision_obj = zen_engine.create_decision(jdm_json)
        decision_obj.validate()
        eval_resp = decision_obj.evaluate(state["scoped_payload"], {"trace": True})
        res = eval_resp["result"]
        perf = eval_resp["performance"]

        if res.get("matched_tier0"):
            return {
                "router_tier": "tier0_jdm (GoRules ZEN Rust)",
                "decision": str(res["decision"]),
                "rationale": str(res["rule_rationale"]),
                "estimated_cost_usd": 0.0,
                "latency_ms": 0.5,
                "raw_trace": {"zen_performance": perf, "zen_trace": eval_resp["trace"]},
                "tier_logs": [f"Tier0-JDM HIT ({perf}): {res['decision']}"],
            }

        return {
            "raw_trace": {"tier0_miss_performance": perf},
            "tier_logs": [f"Tier0-JDM MISS ({perf}) -> escalating to Tier 1 ML"],
        }

    def route_after_tier0(state: SubgraphState) -> str:
        if state.get("router_tier", "").startswith("tier0_jdm"):
            return "done"
        return "tier1_ml"

    def tier1_ml_node(state: SubgraphState) -> dict[str, Any]:
        risk = evaluate_tier1_classical_ml(state["scoped_payload"])
        return {
            "ml_risk_score": risk,
            "tier_logs": [f"Tier1-ML RiskScore={risk}"],
        }

    def tier2_slm_node(state: SubgraphState) -> dict[str, Any]:
        node = load_node()
        slm_out = invoke_tier2_scoped_slm(state["scoped_payload"], state["ml_risk_score"])
        threshold = node.router.slm_confidence_threshold
        amount = float(state["scoped_payload"].get("amount_usd", 0.0))
        blast_cap = node.router.hitl_blast_radius_usd

        if (
            slm_out.confidence >= threshold
            and slm_out.proposed_decision == "approve_medium_tier"
            and amount < blast_cap
        ):
            return {
                "slm_result": slm_out.model_dump(),
                "router_tier": "tier2_slm (Scoped SLM + Pydantic)",
                "decision": "approve_medium_tier",
                "rationale": (
                    f"SLM confidence {slm_out.confidence:.2f} >= {threshold:.2f}, "
                    f"ML risk={state['ml_risk_score']}, tax={slm_out.extracted_tax_status}"
                ),
                "estimated_cost_usd": 0.002,
                "latency_ms": 140.0,
                "tier_logs": [f"Tier2-SLM RESOLVED (conf={slm_out.confidence:.2f})"],
            }

        return {
            "slm_result": slm_out.model_dump(),
            "tier_logs": [
                f"Tier2-SLM ESCALATED (conf={slm_out.confidence:.2f} < {threshold:.2f} "
                f"or amount=${amount:,.0f} >= ${blast_cap:,.0f})"
            ],
        }

    def route_after_tier2(state: SubgraphState) -> str:
        if state.get("router_tier", "").startswith("tier2_slm"):
            return "done"
        return "tier3_frontier_hitl"

    def tier3_frontier_hitl_node(state: SubgraphState) -> dict[str, Any]:
        """
        Frontier LLM reasoning + LangGraph `interrupt()` Human-in-the-Loop checkpoint.
        """
        node = load_node()
        scoped = state["scoped_payload"]
        frontier_brief = (
            f"Frontier LLM Analysis: Vendor category='{scoped.get('category')}', "
            f"amount=${scoped.get('amount_usd')}, ML_risk={state['ml_risk_score']}, "
            f"SLM_summary='{state['slm_result'].get('summary')}'. "
            "Recommend conditional approval only with PM/BA sign-off."
        )

        # Pause durable execution cleanly until human PM/BA approves, edits, or rejects.
        human_reply = interrupt(
            {
                "node_id": node.node_id,
                "escalation_target": node.projm.escalation_target,
                "ml_risk_score": state["ml_risk_score"],
                "slm_confidence": state["slm_result"].get("confidence"),
                "frontier_recommendation": frontier_brief,
                "scoped_payload": scoped,
                "allowed_actions": ["approve", "reject", "edit"],
            }
        )

        return {
            "router_tier": "tier3_frontier_hitl (Frontier LLM + LangGraph Interrupt)",
            "decision": str(human_reply.get("decision", "reject")),
            "human_approver": str(human_reply.get("reviewer", "Unknown")),
            "hitl_note": str(human_reply.get("reason", "")),
            "rationale": f"{frontier_brief} | Human HITL: {human_reply.get('reason')}",
            "estimated_cost_usd": 0.045,
            "latency_ms": 1850.0,
            "tier_logs": [f"Tier3-HITL RESUMED by {human_reply.get('reviewer')}: {human_reply.get('decision')}"],
        }

    subgraph_builder = StateGraph(SubgraphState)
    subgraph_builder.add_node("scope_filter", scope_filter_node)
    subgraph_builder.add_node("tier0_jdm", tier0_jdm_node)
    subgraph_builder.add_node("tier1_ml", tier1_ml_node)
    subgraph_builder.add_node("tier2_slm", tier2_slm_node)
    subgraph_builder.add_node("tier3_frontier_hitl", tier3_frontier_hitl_node)

    subgraph_builder.add_edge(START, "scope_filter")
    subgraph_builder.add_edge("scope_filter", "tier0_jdm")
    subgraph_builder.add_conditional_edges(
        "tier0_jdm", route_after_tier0, {"done": END, "tier1_ml": "tier1_ml"}
    )
    subgraph_builder.add_edge("tier1_ml", "tier2_slm")
    subgraph_builder.add_conditional_edges(
        "tier2_slm", route_after_tier2, {"done": END, "tier3_frontier_hitl": "tier3_frontier_hitl"}
    )
    subgraph_builder.add_edge("tier3_frontier_hitl", END)
    layer1_subgraph = subgraph_builder.compile()

    # ---- Layer 0 Parent Graph Nodes ----

    def pm_scope_gate_node(state: WorkflowState) -> dict[str, Any]:
        l0 = store.get(state["layer0_node_id"])
        if not l0.pm.scope_approved:
            raise ValueError(f"PM scope gate blocked execution for {l0.node_id}")
        return {"pm_gate_log": f"Layer0-PMGate: scope_approved=True for '{l0.title}'"}

    def audit_receipt_sink_node(state: WorkflowState) -> dict[str, Any]:
        l1 = load_node()
        receipt = DecisionReceipt(
            receipt_id=f"rcpt_{uuid.uuid4().hex[:8]}",
            trace_id=state["trace_id"],
            timestamp_utc=datetime.now(timezone.utc).isoformat(),
            layer0_node_id=state["layer0_node_id"],
            executed_node_id=l1.node_id,
            ba_rule_version=l1.ba.rule_version,
            router_tier=state["router_tier"],
            rationale=state["rationale"],
            estimated_cost_usd=state["estimated_cost_usd"],
            latency_ms=state["latency_ms"],
            decision=state["decision"],
            human_approver=state.get("human_approver"),
            hitl_note=state.get("hitl_note"),
            raw_trace=state.get("raw_trace", {}),
        )
        l1.qa_audit.receipts.append(receipt)
        return {"receipt": receipt.model_dump()}

    parent_builder = StateGraph(WorkflowState)
    parent_builder.add_node("layer0_pm_gate", pm_scope_gate_node)
    parent_builder.add_node("layer1_policy_subgraph", layer1_subgraph)
    parent_builder.add_node("layer0_audit_sink", audit_receipt_sink_node)

    parent_builder.add_edge(START, "layer0_pm_gate")
    parent_builder.add_edge("layer0_pm_gate", "layer1_policy_subgraph")
    parent_builder.add_edge("layer1_policy_subgraph", "layer0_audit_sink")
    parent_builder.add_edge("layer0_audit_sink", END)

    return parent_builder.compile(checkpointer=InMemorySaver())


# ==============================================================================
# PART C: BA PROGRESSIVE CRYSTALLIZATION LOOP (AGENT/HITL -> TIER 0 JDM RULE)
# ==============================================================================


def ba_propose_crystallization(
    store: CanonicalGraphStore,
    zen_engine: zen.ZenEngine,
    target_node_id: str,
    historical_hitl_count: int,
) -> dict[str, Any]:
    """
    When repeated Tier 3 HITL approvals follow the same pattern, the BA Agent
    crystallizes them into a new Tier 0 GoRules JDM rule and bumps rule_version.
    """
    node = store.get(target_node_id)
    tier3_receipts = [
        r for r in node.qa_audit.receipts if r.router_tier.startswith("tier3_frontier_hitl")
    ]
    total_pattern_count = historical_hitl_count + len(tier3_receipts)

    if total_pattern_count < 3 or node.ba.jdm_decision_model is None:
        return {"crystallized": False, "reason": "Insufficient pattern volume"}

    updated_jdm = copy.deepcopy(node.ba.jdm_decision_model)
    dt_node = next(n for n in updated_jdm["nodes"] if n["type"] == "decisionTableNode")

    # Insert deterministic rule BEFORE the catch-all fallback row
    new_rule = {
        "_id": "r_crystallized_urgent_hardware",
        "i_amt": "<= 50000",
        "i_ver": "false",
        "i_cat": "'urgent_hardware_supplier'",
        "o_dec": "'conditional_approve_14d_tax_cure'",
        "o_hit": "true",
        "o_why": (
            f"'Crystallized from {total_pattern_count} identical PM/BA HITL approvals -> "
            "Tier-0 rule (14-day tax cure SLA)'"
        ),
    }
    rules_list = dt_node["content"]["rules"]
    rules_list.insert(-1, new_rule)

    # Validate the mutated JDM directly inside Rust zen-engine before committing
    zen_engine.create_decision(json.dumps(updated_jdm)).validate()

    node.ba.jdm_decision_model = updated_jdm
    node.ba.rule_version = "v1.1.0-crystallized"
    return {
        "crystallized": True,
        "new_rule_version": node.ba.rule_version,
        "added_rule_id": new_rule["_id"],
        "pattern_occurrences": total_pattern_count,
    }


def make_initial_state(trace_id: str, payload: dict[str, Any]) -> WorkflowState:
    return {
        "trace_id": trace_id,
        "layer0_node_id": "node_l0_vendor_onboarding",
        "execution_node_id": "node_l1_policy_router",
        "raw_payload": payload,
        "scoped_payload": {},
        "stripped_fields": [],
        "tier_logs": [],
        "ml_risk_score": 0.0,
        "slm_result": {},
        "router_tier": "",
        "decision": "",
        "rationale": "",
        "estimated_cost_usd": 0.0,
        "latency_ms": 0.0,
        "human_approver": None,
        "hitl_note": None,
        "raw_trace": {},
        "pm_gate_log": "",
        "receipt": {},
    }


def main() -> None:
    store = seed_canonical_graph()
    zen_engine = zen.ZenEngine()
    app = build_unified_langgraph(store, zen_engine)

    print("=== 1. SINGLE CANONICAL GRAPH -> MULTI-PERSPECTIVE PROJECTIONS ===")
    for role in ("pm", "ba", "projm", "architect"):
        print(f"\n[{role.upper()} LENS]")
        print(json.dumps(store.project(role), indent=2))

    subgraphs = list(app.get_subgraphs(recurse=True))
    print("\n=== 2. LANGGRAPH HIERARCHICAL SUBGRAPH INTROSPECTION ===")
    print(f"Registered nested subgraphs: {[name for name, _ in subgraphs]}")
    assert any(name == "layer1_policy_subgraph" for name, _ in subgraphs)

    print("\n=== 3. EXECUTING 4-TIER HYBRID ROUTER SCENARIOS ===")

    # Scenario 1: Low-risk verified vendor -> Tier 0 GoRules zen-engine
    s1 = app.invoke(
        make_initial_state(
            "trace_001",
            {
                "amount_usd": 1800,
                "vendor_verified": True,
                "category": "cloud_saas",
                "vendor_tenure_days": 400,
                "historical_disputes": 0,
                "document_text": "W9 verified",
                "secret_internal_margin": 0.42,  # Should be stripped by Architect scope!
            },
        ),
        config={"configurable": {"thread_id": "run_s1"}},
    )
    print("\n[Scenario 1 - Tier 0 GoRules JDM]")
    print("Logs:", [s1["pm_gate_log"], *s1["tier_logs"]])
    print("Receipt:", json.dumps(s1["receipt"], indent=2))
    assert s1["receipt"]["router_tier"].startswith("tier0_jdm")
    assert s1["receipt"]["decision"] == "auto_approve"
    assert s1["receipt"]["estimated_cost_usd"] == 0.0
    assert s1["stripped_fields"] == ["secret_internal_margin"]

    # Scenario 2: Medium amount, verified vendor, W9 verified -> Tier 2 Scoped SLM
    s2 = app.invoke(
        make_initial_state(
            "trace_002",
            {
                "amount_usd": 12000,
                "vendor_verified": True,
                "category": "consulting",
                "vendor_tenure_days": 240,
                "historical_disputes": 0,
                "document_text": "Invoice #882 - W9 verified on file",
            },
        ),
        config={"configurable": {"thread_id": "run_s2"}},
    )
    print("\n[Scenario 2 - Tier 2 Scoped SLM]")
    print("Logs:", [s2["pm_gate_log"], *s2["tier_logs"]])
    print("Receipt:", json.dumps(s2["receipt"], indent=2))
    assert s2["receipt"]["router_tier"].startswith("tier2_slm")
    assert s2["receipt"]["decision"] == "approve_medium_tier"

    # Scenario 3: High value + missing tax doc -> Tier 3 Frontier + LangGraph HITL Interrupt
    s3_paused = app.invoke(
        make_initial_state(
            "trace_003",
            {
                "amount_usd": 48000,
                "vendor_verified": False,
                "category": "urgent_hardware_supplier",
                "vendor_tenure_days": 30,
                "historical_disputes": 0,
                "document_text": "Urgent server rack PO; tax certificate pending",
            },
        ),
        config={"configurable": {"thread_id": "run_s3"}},
    )
    interrupts = s3_paused.get("__interrupt__")
    print("\n[Scenario 3 - Paused at LangGraph HITL Checkpoint]")
    print("Interrupt Payload:", interrupts)
    assert interrupts and len(interrupts) == 1

    # Resume execution with Human PM/BA decision
    s3_resumed = app.invoke(
        Command(
            resume={
                "decision": "conditional_approve_14d_tax_cure",
                "reviewer": "Naween (PM/BA)",
                "reason": "Critical hardware supplier; 14-day tax-ID cure SLA attached.",
            }
        ),
        config={"configurable": {"thread_id": "run_s3"}},
    )
    print("\n[Scenario 3 - Resumed after Human Approval]")
    print("Logs:", [s3_resumed["pm_gate_log"], *s3_resumed["tier_logs"]])
    print("Receipt:", json.dumps(s3_resumed["receipt"], indent=2))
    assert s3_resumed["receipt"]["router_tier"].startswith("tier3_frontier_hitl")
    assert s3_resumed["receipt"]["human_approver"] == "Naween (PM/BA)"

    # Part C: BA Progressive Crystallization Loop
    print("\n=== 4. BA PROGRESSIVE CRYSTALLIZATION LOOP ===")
    cryst = ba_propose_crystallization(
        store, zen_engine, "node_l1_policy_router", historical_hitl_count=2
    )
    print("Crystallization Event:", json.dumps(cryst, indent=2))
    assert cryst["crystallized"] is True

    # Re-run the exact same Scenario 3 payload -> now resolves at Tier 0 in <1ms, $0.00!
    s3_graduated = app.invoke(
        make_initial_state(
            "trace_004",
            {
                "amount_usd": 48000,
                "vendor_verified": False,
                "category": "urgent_hardware_supplier",
                "vendor_tenure_days": 30,
                "historical_disputes": 0,
                "document_text": "Urgent server rack PO; tax certificate pending",
            },
        ),
        config={"configurable": {"thread_id": "run_s4"}},
    )
    print("\n[Scenario 4 - Same Edge Case AFTER Crystallization -> Tier 0 JDM]")
    print("Logs:", [s3_graduated["pm_gate_log"], *s3_graduated["tier_logs"]])
    print("Receipt:", json.dumps(s3_graduated["receipt"], indent=2))
    assert s3_graduated["receipt"]["router_tier"].startswith("tier0_jdm")
    assert s3_graduated["receipt"]["ba_rule_version"] == "v1.1.0-crystallized"
    assert s3_graduated["receipt"]["decision"] == "conditional_approve_14d_tax_cure"
    assert s3_graduated["receipt"]["estimated_cost_usd"] == 0.0

    print("\nALL ASSERTIONS PASSED: Unified Graph + ZenEngine JDM + LangGraph Subgraph + HITL + Crystallization verified.")


if __name__ == "__main__":
    main()
