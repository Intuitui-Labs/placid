"""
SQLite OLTP Spine + Zero-Copy Attached DuckDB 2.0.1 + FastAPI + LangGraph + GoRules zen-engine
===============================================================================================
Implements one canonical relational/JSON graph database with the 5 Anti-Slop primitives:
  1. Bi-Temporal Node & Rule Versioning (`node_versions`)
  2. Facet-Level RBAC & Optimistic Concurrency ETags (`PATCH /api/nodes/{id}/facet/{role}`)
  3. First-Class Typed Graph Edges (`canonical_edges`: PARENT_OF, DEPENDS_ON, ESCALATES_TO, CRYSTALLIZED_FROM)
  4. Zero-Copy Attached DuckDB 2.0.1 (`sqlite_scanner`) Analytical & Crystallization Queries
  5. Design-Time Adversarial JDM Gap Finder (`spec_gaps`) producing 1-line rule diffs instead of prose slop
"""

from __future__ import annotations

import copy
import json
import operator
import re
import sqlite3
import sys
import uuid
from collections import deque
from collections.abc import Callable, Iterator
from contextlib import contextmanager
from datetime import datetime, timezone
import hashlib
from pathlib import Path
import time
from typing import Annotated, Any, Literal, TypedDict, TypeVar

import duckdb
import zen
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import HTMLResponse
from langgraph.checkpoint.memory import InMemorySaver
from langgraph.graph import END, START, StateGraph
from langgraph.types import Command, interrupt
from pydantic import BaseModel, Field, ValidationError

from action_types import (
    ActionExecutionRequest,
    ActionExecutionResult,
    ActionTypeContract,
    ActionTypeEngine,
    PreconditionFailurePolicy,
)
from role_knowledge import get_station_role_pack, STATION_KNOWLEDGE_PACKS, RoleKnowledgePack
from sdd_ears import EARSParser, SDDDocumentBundle, SDDParseRequest
from workflow.factory_graph import SovereignFactoryEngine

DEFAULT_DB_PATH = Path(__file__).resolve().parent / "canonical_graph.db"

RoleLens = Literal["pm", "ba", "projm", "architect", "ux", "qa_audit"]
EditableFacetRole = Literal["pm", "ba", "projm", "architect", "ux", "router", "qa_audit"]
StationName = Literal["pm", "ba", "architect", "ux", "runtime", "verified"]
STATION_ORDER: dict[StationName, StationName | None] = {
    "pm": "ba",
    "ba": "architect",
    "architect": "ux",
    "ux": "runtime",
    "runtime": "verified",
    "verified": None,
}
T = TypeVar("T")

DEFAULT_TECH_STACK: dict[str, str] = {
    "package_manager": "pnpm 12.21.0 (Polyglot JS + Cargo + Python)",
    "frontend_and_lenses": "TypeScript 7.1.0-beta + React 19.3.1 + @xyflow/react 13.0.2",
    "statechart_engine": "XState 6.0.0-beta.4",
    "backend_orchestrator": "Python FastAPI + LangGraph",
    "deterministic_kernel": "Rust core-rust + GoRules zen-engine (JDM)",
    "storage_spine": "SQLite OLTP + Zero-Copy Attached DuckDB 2.0.1",
}

DEFAULT_C4_COMPONENTS: list[str] = [
    "C4-L2: Requirement Intake & Role Lens API (FastAPI)",
    "C4-L2: Deterministic Policy & Back-Stack Verifier (Rust core-rust + zen-engine)",
    "C4-L2: Screen Statechart Compiler (XState 6.0.0-beta.4)",
    "C4-L2: Canonical Graph Store (SQLite OLTP + DuckDB 2.0.1 sqlite_scanner)",
]


# ==============================================================================
# CANONICAL GRAPH MODELS (1 NODE = 6 PERSPECTIVES)
# ==============================================================================


class PMPerspective(BaseModel):
    goal: str
    kpis: list[str]
    budget_cap_usd: float
    scope_approved: bool = True
    raw_requirement: str = ""
    recorded_items: list[str] = Field(default_factory=list)


class BAPerspective(BaseModel):
    rule_version: str
    acceptance_criteria: list[str]
    spec_clauses: list[str] = Field(default_factory=list)
    jdm_decision_model: dict[str, Any] | None = None


class ProjMPerspective(BaseModel):
    owner_role: str
    sla_ms: int
    dependencies: list[str] = Field(default_factory=list)
    escalation_target: str


class ArchitectPerspective(BaseModel):
    allowed_input_fields: list[str]
    allowed_tools: list[str]
    output_fields: list[str]
    tech_stack: dict[str, str] = Field(default_factory=lambda: dict(DEFAULT_TECH_STACK))
    c4_components: list[str] = Field(default_factory=lambda: list(DEFAULT_C4_COMPONENTS))


class ScreenTransition(BaseModel):
    event: str
    target_screen_id: str
    guard_rule_id: str | None = None


class ScreenSpec(BaseModel):
    screen_id: str
    route_path: str
    back_target: str | None = None
    error_fallback: str | None = None
    a11y_landmark: str = "main"
    transitions: list[ScreenTransition] = Field(default_factory=list)


class UXNavigationPerspective(BaseModel):
    initial_screen_id: str = "home"
    screens: list[ScreenSpec] = Field(default_factory=list)


class LayerItemReceipt(BaseModel):
    item_id: str
    title: str
    field_path: str
    is_mandatory: bool
    passed: bool
    message: str | None = None


class LayerEvaluationReceipt(BaseModel):
    layer_id: str
    layer_num: int
    name: str
    passed: bool
    items: list[LayerItemReceipt] = Field(default_factory=list)


class StationGateReceipt(BaseModel):
    station: StationName
    passed: bool
    checked_at_utc: str
    checks: list[str]
    errors: list[str] = Field(default_factory=list)
    layers: list[LayerEvaluationReceipt] = Field(default_factory=list)


class StationStatus(BaseModel):
    current_station: StationName = "pm"
    gate_history: list[StationGateReceipt] = Field(default_factory=list)


ConditionOperator = Literal[
    "not_empty",
    "gte",
    "lte",
    "gt",
    "lt",
    "eq",
    "neq",
    "contains",
    "regex",
    "is_true",
    "is_false",
    "custom_jdm",
]

ConditionSeverity = Literal["blocking", "warning"]


class StationFailureCondition(BaseModel):
    condition_id: str
    station: StationName
    role: str
    name: str
    description: str = ""
    operator: ConditionOperator = "not_empty"
    field_path: str
    expected_value: Any = None
    error_message: str
    severity: ConditionSeverity = "blocking"
    is_enabled: bool = True
    created_at_utc: str = Field(default_factory=lambda: datetime.now(timezone.utc).isoformat())
    updated_at_utc: str = Field(default_factory=lambda: datetime.now(timezone.utc).isoformat())


class CreateFailureConditionRequest(BaseModel):
    condition_id: str | None = None
    station: StationName
    role: str
    name: str
    description: str = ""
    operator: ConditionOperator = "not_empty"
    field_path: str
    expected_value: Any = None
    error_message: str
    severity: ConditionSeverity = "blocking"
    is_enabled: bool = True


class UpdateFailureConditionRequest(BaseModel):
    station: StationName | None = None
    role: str | None = None
    name: str | None = None
    description: str | None = None
    operator: ConditionOperator | None = None
    field_path: str | None = None
    expected_value: Any = None
    error_message: str | None = None
    severity: ConditionSeverity | None = None
    is_enabled: bool | None = None


class StationChecklistItem(BaseModel):
    item_id: str
    station: StationName
    layer_id: str
    order_index: int = 0
    title: str
    description: str = ""
    field_path: str
    operator: ConditionOperator = "not_empty"
    expected_value: Any = None
    is_mandatory: bool = True
    role: str


class StationWorkLayer(BaseModel):
    layer_id: str
    station: StationName
    layer_num: int
    name: str
    description: str = ""
    role: str
    checklists: list[StationChecklistItem] = Field(default_factory=list)


class StationWorkHierarchy(BaseModel):
    station: StationName
    layers: list[StationWorkLayer] = Field(default_factory=list)


class CreateWorkLayerRequest(BaseModel):
    layer_id: str | None = None
    station: StationName
    layer_num: int
    name: str
    description: str = ""
    role: str


class CreateChecklistItemRequest(BaseModel):
    item_id: str | None = None
    station: StationName
    layer_id: str
    order_index: int = 0
    title: str
    description: str = ""
    field_path: str
    operator: ConditionOperator = "not_empty"
    expected_value: Any = None
    is_mandatory: bool = True
    role: str


class UpdateChecklistItemRequest(BaseModel):
    order_index: int | None = None
    title: str | None = None
    description: str | None = None
    field_path: str | None = None
    operator: ConditionOperator | None = None
    expected_value: Any = None
    is_mandatory: bool | None = None
    role: str | None = None


class RouterPolicyPerspective(BaseModel):
    enabled_tiers: list[Literal["tier0_jdm", "tier1_ml", "tier2_slm", "tier3_frontier_hitl"]]
    slm_confidence_threshold: float = 0.85
    hitl_blast_radius_usd: float = 25000.0


class DecisionReceipt(BaseModel):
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
    fnv1a_signature: str
    human_approver: str | None = None
    hitl_note: str | None = None
    raw_trace: dict[str, Any] = Field(default_factory=dict)


class QAAuditPerspective(BaseModel):
    test_assertions: list[str]
    receipts: list[DecisionReceipt] = Field(default_factory=list)


class CanonicalGraphNode(BaseModel):
    node_id: str
    title: str
    parent_node_id: str | None = None
    layer_depth: Literal[0, 1, 2]
    pm: PMPerspective
    ba: BAPerspective
    projm: ProjMPerspective
    architect: ArchitectPerspective
    ux: UXNavigationPerspective = Field(
        default_factory=lambda: UXNavigationPerspective(
            initial_screen_id="home",
            screens=[
                ScreenSpec(
                    screen_id="home",
                    route_path="/",
                    back_target=None,
                    error_fallback="home",
                    a11y_landmark="main",
                )
            ],
        )
    )
    router: RouterPolicyPerspective
    qa_audit: QAAuditPerspective
    station_status: StationStatus = Field(default_factory=StationStatus)


class ScopedSLMOutput(BaseModel):
    extracted_tax_status: Literal["valid_w9", "valid_eu_vat", "missing_or_ambiguous"]
    proposed_decision: Literal["approve_medium_tier", "escalate_frontier"]
    confidence: float = Field(ge=0.0, le=1.0)
    summary: str


FACET_MODEL_MAP: dict[EditableFacetRole, type[BaseModel]] = {
    "pm": PMPerspective,
    "ba": BAPerspective,
    "projm": ProjMPerspective,
    "architect": ArchitectPerspective,
    "ux": UXNavigationPerspective,
    "router": RouterPolicyPerspective,
    "qa_audit": QAAuditPerspective,
}


# ==============================================================================
# DETERMINISTIC KERNELS (PARITY WITH crates/core-rust)
# ==============================================================================


def fnv1a64_digest(text: str) -> str:
    """64-bit FNV-1a digest matching `crates/core-rust`."""
    fnv_offset_basis = 0xCBF29CE484222325
    fnv_prime = 0x0100000001B3
    mask64 = 0xFFFFFFFFFFFFFFFF

    h = fnv_offset_basis
    for byte in text.encode("utf-8"):
        h ^= byte
        h = (h * fnv_prime) & mask64
    return f"fnv1a64:{h:016x}"


def sign_decision_receipt_fnv1a(
    trace_id: str,
    node_id: str,
    rule_version: str,
    router_tier: str,
    decision: str,
) -> str:
    """Receipt signature matching `crates/core-rust::sign_decision_receipt_fnv1a`."""
    return fnv1a64_digest(f"{trace_id}|{node_id}|{rule_version}|{router_tier}|{decision}")


def compute_facet_etags(node: CanonicalGraphNode) -> dict[EditableFacetRole, str]:
    """Compute independent optimistic-concurrency ETags for each role facet."""
    etags: dict[EditableFacetRole, str] = {}
    for role in FACET_MODEL_MAP:
        facet = getattr(node, role)
        payload = (
            {"test_assertions": facet.test_assertions}
            if role == "qa_audit"
            else facet.model_dump()
        )
        canonical_json = json.dumps(payload, sort_keys=True, separators=(",", ":"))
        etags[role] = fnv1a64_digest(canonical_json)
    return etags


def evaluate_tier1_classical_ml(scoped: dict[str, Any]) -> float:
    """Deterministic Tier 1 tabular risk scoring matching `crates/core-rust`."""
    score = 0.12
    if not scoped.get("vendor_verified", False):
        score += 0.38
    if float(scoped.get("amount_usd", 0.0)) > 20000.0:
        score += 0.18
    if int(scoped.get("vendor_tenure_days", 0)) < 90:
        score += 0.15
    score += min(0.25, int(scoped.get("historical_disputes", 0)) * 0.12)
    return round(min(1.0, score), 3)


def verify_ux_navigation(ux: UXNavigationPerspective) -> list[str]:
    """Verify screen reachability, transition targets, and explicit back_target invariants."""
    by_id = {s.screen_id: s for s in ux.screens}
    errors: list[str] = []

    if ux.initial_screen_id not in by_id:
        return [f"initial_screen_id '{ux.initial_screen_id}' missing from screens"]

    for s in ux.screens:
        if not s.a11y_landmark.strip():
            errors.append(f"screen '{s.screen_id}' missing a11y_landmark")
        if s.screen_id != ux.initial_screen_id:
            if not s.back_target:
                errors.append(f"screen '{s.screen_id}' missing explicit back_target")
            elif s.back_target == s.screen_id:
                errors.append(f"screen '{s.screen_id}' cannot set back_target to itself")
            elif s.back_target not in by_id:
                errors.append(f"screen '{s.screen_id}' back_target '{s.back_target}' does not exist")
        if s.error_fallback and s.error_fallback not in by_id:
            errors.append(f"screen '{s.screen_id}' error_fallback '{s.error_fallback}' does not exist")
        for tr in s.transitions:
            if tr.target_screen_id not in by_id:
                errors.append(
                    f"screen '{s.screen_id}' transition target '{tr.target_screen_id}' does not exist"
                )

    visited = {ux.initial_screen_id}
    queue: deque[str] = deque([ux.initial_screen_id])
    while queue:
        curr = queue.popleft()
        spec = by_id.get(curr)
        if spec is None:
            continue
        for tr in spec.transitions:
            if tr.target_screen_id in by_id and tr.target_screen_id not in visited:
                visited.add(tr.target_screen_id)
                queue.append(tr.target_screen_id)
        if spec.error_fallback and spec.error_fallback in by_id and spec.error_fallback not in visited:
            visited.add(spec.error_fallback)
            queue.append(spec.error_fallback)

    for s in ux.screens:
        if s.screen_id not in visited:
            errors.append(f"orphan unreachable screen '{s.screen_id}'")

    return errors


def export_xstate_v6_machine(node: CanonicalGraphNode) -> dict[str, Any]:
    """Compile a node's UXNavigationPerspective into an XState 6.0.0-beta.4 statechart JSON object."""
    states: dict[str, Any] = {}
    for s in node.ux.screens:
        on_map: dict[str, dict[str, str]] = {
            tr.event: {"target": tr.target_screen_id} for tr in s.transitions
        }
        if s.back_target:
            on_map["BACK"] = {"target": s.back_target}
        if s.error_fallback:
            on_map["ERROR_FALLBACK"] = {"target": s.error_fallback}
        states[s.screen_id] = {
            "meta": {"routePath": s.route_path, "a11yLandmark": s.a11y_landmark},
            "on": on_map,
        }
    return {
        "xstate_version": "6.0.0-beta.4",
        "id": node.node_id,
        "initial": node.ux.initial_screen_id,
        "states": states,
    }


export_xstate_v5_machine = export_xstate_v6_machine


def resolve_dot_path(target: Any, path: str) -> Any:
    """Traverse dot-separated field paths on Pydantic models or dicts."""
    if target is None or not path:
        return None
    curr = target
    for part in path.split("."):
        if curr is None:
            return None
        if isinstance(curr, dict):
            curr = curr.get(part)
        elif hasattr(curr, part):
            curr = getattr(curr, part)
        else:
            return None
    return curr


def evaluate_failure_condition(
    node: CanonicalGraphNode,
    cond: StationFailureCondition,
    zen_engine: zen.ZenEngine | None = None,
) -> tuple[bool, str | None]:
    """Evaluate a single failure condition against a canonical node.

    Returns (passed, error_message). If passed is False, error_message describes the failure point.
    """
    if not cond.is_enabled:
        return True, None

    val = resolve_dot_path(node, cond.field_path)
    op = cond.operator

    passed = True
    if op == "not_empty":
        if val is None:
            passed = False
        elif isinstance(val, (str, list, dict, set)):
            passed = len(val) > 0
    elif op == "is_true":
        passed = bool(val) is True
    elif op == "is_false":
        passed = bool(val) is False
    elif op == "gt":
        try:
            num = len(val) if isinstance(val, (list, dict, set)) else float(val)
            passed = num > float(cond.expected_value)
        except (ValueError, TypeError):
            passed = False
    elif op == "lt":
        try:
            num = len(val) if isinstance(val, (list, dict, set)) else float(val)
            passed = num < float(cond.expected_value)
        except (ValueError, TypeError):
            passed = False
    elif op == "gte":
        try:
            num = len(val) if isinstance(val, (list, dict, set)) else float(val)
            passed = num >= float(cond.expected_value)
        except (ValueError, TypeError):
            passed = False
    elif op == "lte":
        try:
            num = len(val) if isinstance(val, (list, dict, set)) else float(val)
            passed = num <= float(cond.expected_value)
        except (ValueError, TypeError):
            passed = False
    elif op == "eq":
        passed = val == cond.expected_value
    elif op == "neq":
        passed = val != cond.expected_value
    elif op == "contains":
        if isinstance(val, (list, set)):
            passed = cond.expected_value in val
        elif isinstance(val, str):
            passed = str(cond.expected_value) in val
        elif isinstance(val, dict):
            passed = str(cond.expected_value) in val
        else:
            passed = False
    elif op == "regex":
        try:
            passed = bool(re.search(str(cond.expected_value), str(val or "")))
        except Exception:
            passed = False
    elif op == "custom_jdm":
        passed = node.ba.jdm_decision_model is not None
        if passed and zen_engine is not None:
            try:
                zen_engine.create_decision(json.dumps(node.ba.jdm_decision_model)).validate()
            except Exception:
                passed = False

    return passed, (None if passed else cond.error_message)


def evaluate_checklist_item(
    node: CanonicalGraphNode,
    item: StationChecklistItem,
    zen_engine: zen.ZenEngine | None = None,
) -> tuple[bool, str | None]:
    """Evaluate a single checklist item against a canonical node.

    Returns (passed, error_message).
    """
    val = resolve_dot_path(node, item.field_path)
    op = item.operator

    passed = True
    if op == "not_empty":
        if val is None:
            passed = False
        elif isinstance(val, (str, list, dict, set)):
            passed = len(val) > 0
    elif op == "is_true":
        passed = bool(val) is True
    elif op == "is_false":
        passed = bool(val) is False
    elif op == "gt":
        try:
            num = len(val) if isinstance(val, (list, dict, set)) else float(val)
            passed = num > float(item.expected_value)
        except (ValueError, TypeError):
            passed = False
    elif op == "lt":
        try:
            num = len(val) if isinstance(val, (list, dict, set)) else float(val)
            passed = num < float(item.expected_value)
        except (ValueError, TypeError):
            passed = False
    elif op == "gte":
        try:
            num = len(val) if isinstance(val, (list, dict, set)) else float(val)
            passed = num >= float(item.expected_value)
        except (ValueError, TypeError):
            passed = False
    elif op == "lte":
        try:
            num = len(val) if isinstance(val, (list, dict, set)) else float(val)
            passed = num <= float(item.expected_value)
        except (ValueError, TypeError):
            passed = False
    elif op == "eq":
        passed = val == item.expected_value
    elif op == "neq":
        passed = val != item.expected_value
    elif op == "contains":
        if isinstance(val, (list, set)):
            passed = item.expected_value in val
        elif isinstance(val, str):
            passed = str(item.expected_value) in val
        elif isinstance(val, dict):
            passed = str(item.expected_value) in val
        else:
            passed = False
    elif op == "regex":
        try:
            passed = bool(re.search(str(item.expected_value), str(val or "")))
        except Exception:
            passed = False
    elif op == "custom_jdm":
        passed = node.ba.jdm_decision_model is not None
        if passed and zen_engine is not None:
            try:
                zen_engine.create_decision(json.dumps(node.ba.jdm_decision_model)).validate()
            except Exception:
                passed = False

    return passed, (None if passed else f"Checklist item '{item.title}' failed on path '{item.field_path}'")


def build_default_station_work_hierarchy() -> list[StationWorkHierarchy]:
    """Opinionated default multi-layer hierarchy and checklists for all 5 stations."""
    return [
        StationWorkHierarchy(
            station="pm",
            layers=[
                StationWorkLayer(
                    layer_id="layer_pm_1",
                    station="pm",
                    layer_num=1,
                    name="Scope & Intent",
                    description="Core requirement and goal definition",
                    role="pm",
                    checklists=[
                        StationChecklistItem(
                            item_id="chk_pm_1_goal",
                            station="pm",
                            layer_id="layer_pm_1",
                            order_index=1,
                            title="Goal definition",
                            description="PM goal cannot be empty",
                            field_path="pm.goal",
                            operator="not_empty",
                            is_mandatory=True,
                            role="pm",
                        ),
                        StationChecklistItem(
                            item_id="chk_pm_1_recorded_items",
                            station="pm",
                            layer_id="layer_pm_1",
                            order_index=2,
                            title="Requirement capture",
                            description="Recorded intake arguments should be present",
                            field_path="pm.recorded_items",
                            operator="not_empty",
                            is_mandatory=False,
                            role="pm",
                        ),
                    ],
                ),
                StationWorkLayer(
                    layer_id="layer_pm_2",
                    station="pm",
                    layer_num=2,
                    name="Budget & SLA Guardrails",
                    description="Budget allocation and operational metrics",
                    role="projm",
                    checklists=[
                        StationChecklistItem(
                            item_id="chk_pm_2_kpis",
                            station="pm",
                            layer_id="layer_pm_2",
                            order_index=1,
                            title="Measurable KPIs defined",
                            description="At least one KPI must be declared",
                            field_path="pm.kpis",
                            operator="gte",
                            expected_value=1,
                            is_mandatory=True,
                            role="pm",
                        ),
                        StationChecklistItem(
                            item_id="chk_pm_2_budget",
                            station="pm",
                            layer_id="layer_pm_2",
                            order_index=2,
                            title="Budget allocation cap",
                            description="Budget cap USD must be positive",
                            field_path="pm.budget_cap_usd",
                            operator="gt",
                            expected_value=0.0,
                            is_mandatory=True,
                            role="pm",
                        ),
                    ],
                ),
                StationWorkLayer(
                    layer_id="layer_pm_3",
                    station="pm",
                    layer_num=3,
                    name="Product Sign-off",
                    description="Formal stakeholder sign-off prior to engineering handover",
                    role="pm",
                    checklists=[
                        StationChecklistItem(
                            item_id="chk_pm_3_approval",
                            station="pm",
                            layer_id="layer_pm_3",
                            order_index=1,
                            title="Scope approval boolean",
                            description="PM must approve scope to pass gate",
                            field_path="pm.scope_approved",
                            operator="is_true",
                            is_mandatory=True,
                            role="pm",
                        ),
                    ],
                ),
            ],
        ),
        StationWorkHierarchy(
            station="ba",
            layers=[
                StationWorkLayer(
                    layer_id="layer_ba_1",
                    station="ba",
                    layer_num=1,
                    name="Functional Criteria",
                    description="Business acceptance and functional expectations",
                    role="ba",
                    checklists=[
                        StationChecklistItem(
                            item_id="chk_ba_1_criteria",
                            station="ba",
                            layer_id="layer_ba_1",
                            order_index=1,
                            title="Acceptance criteria declared",
                            description="At least one acceptance criterion required",
                            field_path="ba.acceptance_criteria",
                            operator="gte",
                            expected_value=1,
                            is_mandatory=True,
                            role="ba",
                        ),
                    ],
                ),
                StationWorkLayer(
                    layer_id="layer_ba_2",
                    station="ba",
                    layer_num=2,
                    name="Specification Detail",
                    description="Detailed business logic and boundary clauses",
                    role="ba",
                    checklists=[
                        StationChecklistItem(
                            item_id="chk_ba_2_specs",
                            station="ba",
                            layer_id="layer_ba_2",
                            order_index=1,
                            title="Spec clauses detailed",
                            description="Structured specification clauses advisory check",
                            field_path="ba.spec_clauses",
                            operator="not_empty",
                            is_mandatory=False,
                            role="ba",
                        ),
                    ],
                ),
                StationWorkLayer(
                    layer_id="layer_ba_3",
                    station="ba",
                    layer_num=3,
                    name="Decision Logic & Invariants",
                    description="Formal GoRules zen-engine JDM decision tables",
                    role="ba",
                    checklists=[
                        StationChecklistItem(
                            item_id="chk_ba_3_jdm",
                            station="ba",
                            layer_id="layer_ba_3",
                            order_index=1,
                            title="JDM Decision model structured",
                            description="Validated GoRules JDM decision table structure",
                            field_path="ba.jdm_decision_model",
                            operator="custom_jdm",
                            is_mandatory=False,
                            role="ba",
                        ),
                    ],
                ),
            ],
        ),
        StationWorkHierarchy(
            station="architect",
            layers=[
                StationWorkLayer(
                    layer_id="layer_arch_1",
                    station="architect",
                    layer_num=1,
                    name="Boundary & Zero-Trust Contracts",
                    description="Input sanitization and output schema enforcement",
                    role="architect",
                    checklists=[
                        StationChecklistItem(
                            item_id="chk_arch_1_inputs",
                            station="architect",
                            layer_id="layer_arch_1",
                            order_index=1,
                            title="Allowed input fields",
                            description="Zero-trust input allowlist required",
                            field_path="architect.allowed_input_fields",
                            operator="gte",
                            expected_value=1,
                            is_mandatory=True,
                            role="architect",
                        ),
                        StationChecklistItem(
                            item_id="chk_arch_1_outputs",
                            station="architect",
                            layer_id="layer_arch_1",
                            order_index=2,
                            title="Output fields contract",
                            description="Explicit output field declarations required",
                            field_path="architect.output_fields",
                            operator="gte",
                            expected_value=1,
                            is_mandatory=True,
                            role="architect",
                        ),
                    ],
                ),
                StationWorkLayer(
                    layer_id="layer_arch_2",
                    station="architect",
                    layer_num=2,
                    name="Tooling & Capabilities",
                    description="Permitted tools and peripheral access rules",
                    role="architect",
                    checklists=[
                        StationChecklistItem(
                            item_id="chk_arch_2_tools",
                            station="architect",
                            layer_id="layer_arch_2",
                            order_index=1,
                            title="Allowed tools declared",
                            description="At least one authorized tool capability required",
                            field_path="architect.allowed_tools",
                            operator="gte",
                            expected_value=1,
                            is_mandatory=True,
                            role="architect",
                        ),
                    ],
                ),
                StationWorkLayer(
                    layer_id="layer_arch_3",
                    station="architect",
                    layer_num=3,
                    name="Tech Stack & Architecture",
                    description="Definitive 2026 tech stack and C4 component topology",
                    role="architect",
                    checklists=[
                        StationChecklistItem(
                            item_id="chk_arch_3_stack",
                            station="architect",
                            layer_id="layer_arch_3",
                            order_index=1,
                            title="Tech stack declared",
                            description="Non-empty tech stack definition required",
                            field_path="architect.tech_stack",
                            operator="not_empty",
                            is_mandatory=True,
                            role="architect",
                        ),
                        StationChecklistItem(
                            item_id="chk_arch_3_c4",
                            station="architect",
                            layer_id="layer_arch_3",
                            order_index=2,
                            title="C4 components declared",
                            description="C4 architectural component catalog",
                            field_path="architect.c4_components",
                            operator="not_empty",
                            is_mandatory=False,
                            role="architect",
                        ),
                    ],
                ),
            ],
        ),
        StationWorkHierarchy(
            station="ux",
            layers=[
                StationWorkLayer(
                    layer_id="layer_ux_1",
                    station="ux",
                    layer_num=1,
                    name="Screen Layouts & Routes",
                    description="Screen definitions, paths and landmark structure",
                    role="ux",
                    checklists=[
                        StationChecklistItem(
                            item_id="chk_ux_1_screens",
                            station="ux",
                            layer_id="layer_ux_1",
                            order_index=1,
                            title="Screens defined",
                            description="At least one screen spec required",
                            field_path="ux.screens",
                            operator="gte",
                            expected_value=1,
                            is_mandatory=True,
                            role="ux",
                        ),
                    ],
                ),
                StationWorkLayer(
                    layer_id="layer_ux_2",
                    station="ux",
                    layer_num=2,
                    name="Interaction & Transitions",
                    description="XState v6 deterministic event transitions and back-stack",
                    role="ux",
                    checklists=[
                        StationChecklistItem(
                            item_id="chk_ux_2_initial",
                            station="ux",
                            layer_id="layer_ux_2",
                            order_index=1,
                            title="Initial screen declared",
                            description="Initial screen must be defined and non-empty",
                            field_path="ux.initial_screen_id",
                            operator="not_empty",
                            is_mandatory=True,
                            role="ux",
                        ),
                    ],
                ),
                StationWorkLayer(
                    layer_id="layer_ux_3",
                    station="ux",
                    layer_num=3,
                    name="Accessibility & Resilience",
                    description="WCAG a11y landmarks and error fallback routes",
                    role="ux",
                    checklists=[
                        StationChecklistItem(
                            item_id="chk_ux_3_a11y",
                            station="ux",
                            layer_id="layer_ux_3",
                            order_index=1,
                            title="Accessibility landmark defined",
                            description="Screen specs contain a11y landmarks",
                            field_path="ux.screens",
                            operator="not_empty",
                            is_mandatory=False,
                            role="ux",
                        ),
                    ],
                ),
            ],
        ),
        StationWorkHierarchy(
            station="runtime",
            layers=[
                StationWorkLayer(
                    layer_id="layer_rt_1",
                    station="runtime",
                    layer_num=1,
                    name="Pre-flight Station Integrity",
                    description="Upstream station receipts and structural soundness",
                    role="runtime",
                    checklists=[
                        StationChecklistItem(
                            item_id="chk_rt_1_upstream",
                            station="runtime",
                            layer_id="layer_rt_1",
                            order_index=1,
                            title="Upstream station passes",
                            description="All 4 upstream station gates must pass before verification",
                            field_path="station_status.gate_history",
                            operator="gte",
                            expected_value=4,
                            is_mandatory=True,
                            role="runtime",
                        ),
                    ],
                ),
                StationWorkLayer(
                    layer_id="layer_rt_2",
                    station="runtime",
                    layer_num=2,
                    name="Audit & Verification Assertions",
                    description="Automated QA assertions and test validation criteria",
                    role="qa_audit",
                    checklists=[
                        StationChecklistItem(
                            item_id="chk_rt_2_assertions",
                            station="runtime",
                            layer_id="layer_rt_2",
                            order_index=1,
                            title="QA test assertions declared",
                            description="At least one test assertion required for QA signoff",
                            field_path="qa_audit.test_assertions",
                            operator="gte",
                            expected_value=1,
                            is_mandatory=True,
                            role="qa_audit",
                        ),
                    ],
                ),
                StationWorkLayer(
                    layer_id="layer_rt_3",
                    station="runtime",
                    layer_num=3,
                    name="Execution Sign-off",
                    description="Deterministic decision receipts and audit trail preservation",
                    role="qa_audit",
                    checklists=[
                        StationChecklistItem(
                            item_id="chk_rt_3_receipts",
                            station="runtime",
                            layer_id="layer_rt_3",
                            order_index=1,
                            title="Decision receipts or audit trail",
                            description="Execution receipts logged in audit trail",
                            field_path="qa_audit.receipts",
                            operator="not_empty",
                            is_mandatory=False,
                            role="qa_audit",
                        ),
                    ],
                ),
            ],
        ),
    ]


def build_default_failure_conditions() -> list[StationFailureCondition]:
    """Default baseline failure conditions seeded across all 5 stations and roles."""
    return [
        StationFailureCondition(
            condition_id="fc_pm_goal_not_empty",
            station="pm",
            role="pm",
            name="goal non-empty",
            description="PM goal cannot be empty",
            operator="not_empty",
            field_path="pm.goal",
            error_message="PM goal cannot be empty",
        ),
        StationFailureCondition(
            condition_id="fc_pm_kpis_gte_1",
            station="pm",
            role="pm",
            name="kpis >= 1",
            description="PM must define at least one measurable KPI",
            operator="gte",
            field_path="pm.kpis",
            expected_value=1,
            error_message="PM must define at least one measurable KPI",
        ),
        StationFailureCondition(
            condition_id="fc_pm_budget_positive",
            station="pm",
            role="pm",
            name="budget_cap_usd > 0",
            description="PM budget_cap_usd must be > 0",
            operator="gt",
            field_path="pm.budget_cap_usd",
            expected_value=0.0,
            error_message="PM budget_cap_usd must be > 0",
        ),
        StationFailureCondition(
            condition_id="fc_pm_scope_approved",
            station="pm",
            role="pm",
            name="scope_approved == true",
            description="PM scope_approved must be true to leave Station 1",
            operator="is_true",
            field_path="pm.scope_approved",
            error_message="PM scope_approved must be true to leave Station 1",
        ),
        StationFailureCondition(
            condition_id="fc_ba_criteria_gte_1",
            station="ba",
            role="ba",
            name="acceptance_criteria >= 1",
            description="BA must declare at least one acceptance criterion",
            operator="gte",
            field_path="ba.acceptance_criteria",
            expected_value=1,
            error_message="BA must declare at least one acceptance criterion",
        ),
        StationFailureCondition(
            condition_id="fc_arch_inputs_gte_1",
            station="architect",
            role="architect",
            name="allowed_input_fields >= 1",
            description="Architect must declare zero-trust allowed_input_fields",
            operator="gte",
            field_path="architect.allowed_input_fields",
            expected_value=1,
            error_message="Architect must declare zero-trust allowed_input_fields",
        ),
        StationFailureCondition(
            condition_id="fc_arch_tools_gte_1",
            station="architect",
            role="architect",
            name="allowed_tools >= 1",
            description="Architect must declare allowed_tools",
            operator="gte",
            field_path="architect.allowed_tools",
            expected_value=1,
            error_message="Architect must declare allowed_tools",
        ),
        StationFailureCondition(
            condition_id="fc_arch_outputs_gte_1",
            station="architect",
            role="architect",
            name="output_fields >= 1",
            description="Architect must declare output_fields",
            operator="gte",
            field_path="architect.output_fields",
            expected_value=1,
            error_message="Architect must declare output_fields",
        ),
        StationFailureCondition(
            condition_id="fc_arch_tech_stack",
            station="architect",
            role="architect",
            name="tech_stack declared",
            description="Architect must declare non-empty tech_stack",
            operator="not_empty",
            field_path="architect.tech_stack",
            error_message="Architect must declare non-empty tech_stack",
        ),
        StationFailureCondition(
            condition_id="fc_runtime_assertions_gte_1",
            station="runtime",
            role="qa_audit",
            name="qa_audit test_assertions >= 1",
            description="QA/Audit must declare at least one verification assertion",
            operator="gte",
            field_path="qa_audit.test_assertions",
            expected_value=1,
            error_message="QA/Audit must declare at least one verification assertion",
        ),
    ]


def evaluate_station_gate(
    node: CanonicalGraphNode,
    zen_engine: zen.ZenEngine,
    failure_conditions: list[StationFailureCondition] | None = None,
    work_hierarchy: StationWorkHierarchy | None = None,
) -> StationGateReceipt:
    """Deterministic Poka-Yoke gate evaluated before a node advances past its active station.

    Evaluates configurable StationFailureCondition rules, hierarchical checklists, and core structural invariants.
    """
    station = node.station_status.current_station
    checks: list[str] = []
    errors: list[str] = []
    layers_receipt: list[LayerEvaluationReceipt] = []

    # 1. Structural runtime upstream checks
    if station == "runtime":
        checks.append("upstream stations passed")
        passed_upstream = {r.station for r in node.station_status.gate_history if r.passed}
        missing = [s for s in ("pm", "ba", "architect", "ux") if s not in passed_upstream]
        if missing:
            errors.append(f"Cannot verify runtime before upstream station gates pass: {missing}")

    # 2. Evaluate failure conditions registered for this station
    if failure_conditions is None:
        station_conds = [
            c for c in build_default_failure_conditions() if c.station == station and c.is_enabled
        ]
    else:
        station_conds = [c for c in failure_conditions if c.station == station and c.is_enabled]

    for cond in station_conds:
        checks.append(cond.name)
        passed, err = evaluate_failure_condition(node, cond, zen_engine)
        if not passed and err:
            if cond.severity == "blocking":
                errors.append(f"[{cond.condition_id}] {err}")

    # 3. Evaluate station work hierarchy layers and checklists
    if work_hierarchy is None:
        default_h = next((h for h in build_default_station_work_hierarchy() if h.station == station), None)
        active_layers = default_h.layers if default_h else []
    else:
        active_layers = work_hierarchy.layers

    for layer in sorted(active_layers, key=lambda l: l.layer_num):
        layer_items_eval: list[LayerItemReceipt] = []
        layer_passed = True
        for item in sorted(layer.checklists, key=lambda c: c.order_index):
            passed, msg = evaluate_checklist_item(node, item, zen_engine)
            checks.append(f"Checklist:{layer.name}:{item.title}")
            layer_items_eval.append(
                LayerItemReceipt(
                    item_id=item.item_id,
                    title=item.title,
                    field_path=item.field_path,
                    is_mandatory=item.is_mandatory,
                    passed=passed,
                    message=msg,
                )
            )
            if not passed and item.is_mandatory:
                layer_passed = False
                errors.append(f"[{layer.name}] Checklist '{item.title}' failed: {msg}")
        layers_receipt.append(
            LayerEvaluationReceipt(
                layer_id=layer.layer_id,
                layer_num=layer.layer_num,
                name=layer.name,
                passed=layer_passed,
                items=layer_items_eval,
            )
        )

    # 4. Structural invariant checks for specific stations
    if station == "ba":
        checks.extend(["JDM validates in Rust zen-engine", "r_fallback_router last"])
        if node.ba.jdm_decision_model is not None:
            try:
                zen_engine.create_decision(json.dumps(node.ba.jdm_decision_model)).validate()
                dt_node = next(
                    (
                        n
                        for n in node.ba.jdm_decision_model.get("nodes", [])
                        if n.get("type") == "decisionTableNode"
                    ),
                    None,
                )
                rules = dt_node["content"]["rules"] if dt_node else []
                if not rules or rules[-1].get("_id") != "r_fallback_router":
                    errors.append("BA JDM decision table must end with r_fallback_router")
            except Exception as exc:  # pragma: no cover - defensive JDM check
                errors.append(f"JDM validation error: {exc}")

    elif station == "ux":
        checks.extend(["screens reachable", "non-initial back_target valid", "a11y_landmark present"])
        errors.extend(verify_ux_navigation(node.ux))

    elif station == "verified":
        checks.append("already verified at final station")
        errors.append("Node is already at terminal station 'verified'")

    return StationGateReceipt(
        station=station,
        passed=len(errors) == 0,
        checked_at_utc=datetime.now(timezone.utc).isoformat(),
        checks=checks,
        errors=errors,
        layers=layers_receipt,
    )


class RequirementIntakeRequest(BaseModel):
    requirement_text: str
    recorded_items: list[str] | None = None
    node_id: str | None = None
    parent_node_id: str | None = "node_l0_vendor_onboarding"
    budget_cap_usd: float = 250.0
    auto_advance: bool = True


def _sanitize_field_slug(raw_item: str, idx: int) -> str:
    slug = re.sub(r"[^a-zA-Z0-9_]+", "_", raw_item).strip("_").lower()
    return slug or f"item_{idx}"


def extract_recorded_items(
    requirement_text: str,
    explicit_items: list[str] | None = None,
) -> list[str]:
    """Extract recorded arguments from `record(a,b,c)` or explicit input items."""
    if explicit_items:
        cleaned = [item.strip() for item in explicit_items if item.strip()]
        if cleaned:
            return cleaned

    match = re.search(r"record\s*\(([^)]+)\)", requirement_text, flags=re.IGNORECASE)
    if match:
        parsed = [part.strip() for part in match.group(1).split(",") if part.strip()]
        if parsed:
            return parsed

    return ["a", "b", "c"]


def compile_requirement_to_node(req: RequirementIntakeRequest) -> CanonicalGraphNode:
    """Understand a raw user requirement and synthesize all role perspectives + XState v6 flow."""
    items = extract_recorded_items(req.requirement_text, req.recorded_items)
    items_label = ", ".join(items)
    node_id = req.node_id or f"node_l1_req_{fnv1a64_digest(req.requirement_text)[-8:]}"
    field_pairs = [(item, _sanitize_field_slug(item, idx)) for idx, item in enumerate(items, start=1)]
    record_fields = [f"record_{slug}" for _, slug in field_pairs]

    jdm_inputs = [
        {
            "id": f"i_{slug}",
            "name": f"Recorded Item {item}",
            "field": f"record_{slug}",
            "type": "expression",
        }
        for item, slug in field_pairs
    ]
    all_present_rule: dict[str, str] = {"_id": "r_all_recorded_items_present"}
    fallback_rule: dict[str, str] = {"_id": "r_fallback_router"}
    for _, slug in field_pairs:
        all_present_rule[f"i_{slug}"] = "!= null"
        fallback_rule[f"i_{slug}"] = ""
    all_present_rule.update(
        {
            "o_dec": "'handover_ready'",
            "o_hit": "true",
            "o_why": f"'All recorded inputs ({items_label}) validated deterministically in Tier-0 JDM'",
        }
    )
    fallback_rule.update(
        {
            "o_dec": "'incomplete_requirement_clarify'",
            "o_hit": "false",
            "o_why": "'Missing required recorded field(s); prompt user before dev handover'",
        }
    )

    jdm_model = {
        "contentType": "application/vnd.gorules.decision",
        "nodes": [
            {
                "id": "in1",
                "type": "inputNode",
                "name": f"Recorded Input ({items_label})",
                "position": {"x": 0, "y": 0},
            },
            {
                "id": "dt1",
                "type": "decisionTableNode",
                "name": "Requirement Intake Completeness Table",
                "position": {"x": 220, "y": 0},
                "content": {
                    "hitPolicy": "first",
                    "inputs": jdm_inputs,
                    "outputs": [
                        {"id": "o_dec", "name": "Decision", "field": "decision", "type": "expression"},
                        {"id": "o_hit", "name": "Matched Tier 0", "field": "matched_tier0", "type": "expression"},
                        {"id": "o_why", "name": "Rule Rationale", "field": "rule_rationale", "type": "expression"},
                    ],
                    "rules": [all_present_rule, fallback_rule],
                },
            },
            {
                "id": "out1",
                "type": "outputNode",
                "name": "Handover Gate Decision",
                "position": {"x": 460, "y": 0},
            },
        ],
        "edges": [
            {"id": "e1", "sourceId": "in1", "targetId": "dt1", "type": "edge"},
            {"id": "e2", "sourceId": "dt1", "targetId": "out1", "type": "edge"},
        ],
    }

    spec_clauses = [
        f"SPEC-01 (Intake): Record structured requirement inputs ({items_label}) from user prompt.",
        "SPEC-02 (Comprehension): Parse intent, acceptance criteria, and policy rules into canonical facets.",
        "SPEC-03 (Architecture & Tech Stack): Pin C4 L2 components and polyglot tech stack versions.",
        "SPEC-04 (UX Statechart): Model Screen A -> B -> C with explicit BACK -> Screen A in XState 6.0.0-beta.4.",
        "SPEC-05 (Dev Handover): Emit signed Dev Handover Bundle after all 5 Poka-Yoke station gates pass.",
    ]

    return CanonicalGraphNode(
        node_id=node_id,
        title=f"Requirement Intake & Dev Handover ({items_label})",
        parent_node_id=req.parent_node_id,
        layer_depth=1,
        pm=PMPerspective(
            goal=(
                f"Capture user requirement inputs ({items_label}), synthesize verified specs, "
                "C4 architecture, tech stack, XState 6.0.0-beta.4 screen transitions, and dev handover."
            ),
            kpis=[
                f"100% capture of recorded inputs ({items_label})",
                "5/5 Poka-Yoke station gates passed prior to dev handover",
                "Zero orphan screens; explicit back-stack verified in XState 6.0.0-beta.4",
            ],
            budget_cap_usd=req.budget_cap_usd,
            scope_approved=True,
            raw_requirement=req.requirement_text,
            recorded_items=items,
        ),
        ba=BAPerspective(
            rule_version="v1.0.0-intake",
            acceptance_criteria=[
                f"All recorded inputs ({items_label}) present and validated by GoRules zen-engine JDM.",
                "Screen A (record) -> Screen B (specs & architecture) -> Screen C (dev handover) -> BACK -> Screen A.",
            ],
            spec_clauses=spec_clauses,
            jdm_decision_model=jdm_model,
        ),
        projm=ProjMPerspective(
            owner_role="Product + Architecture + UX Factory Pipeline",
            sla_ms=5000,
            dependencies=[req.parent_node_id] if req.parent_node_id else [],
            escalation_target="Engineering Lead (Dev Handover)",
        ),
        architect=ArchitectPerspective(
            allowed_input_fields=[*record_fields, "requirement_text", "actor_role"],
            allowed_tools=[
                "requirement_parser",
                "zen_engine_jdm",
                "xstate_v6_compiler",
                "dev_handover_bundler",
            ],
            output_fields=[
                "spec_bundle",
                "architecture_contract",
                "xstate_v6_machine",
                "dev_handover_receipt",
            ],
            tech_stack=dict(DEFAULT_TECH_STACK),
            c4_components=list(DEFAULT_C4_COMPONENTS),
        ),
        ux=UXNavigationPerspective(
            initial_screen_id="screen_a_record",
            screens=[
                ScreenSpec(
                    screen_id="screen_a_record",
                    route_path="/intake/record",
                    back_target=None,
                    error_fallback="screen_a_record",
                    a11y_landmark="main",
                    transitions=[
                        ScreenTransition(
                            event="ANALYZE_AND_SPEC",
                            target_screen_id="screen_b_specs_arch",
                        )
                    ],
                ),
                ScreenSpec(
                    screen_id="screen_b_specs_arch",
                    route_path="/intake/specs-architecture",
                    back_target="screen_a_record",
                    error_fallback="screen_a_record",
                    a11y_landmark="main",
                    transitions=[
                        ScreenTransition(
                            event="GENERATE_HANDOVER",
                            target_screen_id="screen_c_dev_handover",
                        )
                    ],
                ),
                ScreenSpec(
                    screen_id="screen_c_dev_handover",
                    route_path="/intake/dev-handover",
                    back_target="screen_a_record",
                    error_fallback="screen_b_specs_arch",
                    a11y_landmark="region",
                    transitions=[],
                ),
            ],
        ),
        router=RouterPolicyPerspective(
            enabled_tiers=["tier0_jdm", "tier1_ml", "tier2_slm", "tier3_frontier_hitl"],
            slm_confidence_threshold=0.85,
            hitl_blast_radius_usd=25000.0,
        ),
        qa_audit=QAAuditPerspective(
            test_assertions=[
                f"Recorded inputs ({items_label}) validate cleanly in Tier-0 zen-engine JDM.",
                "XState 6.0.0-beta.4 actor traverses screen_a_record -> screen_b_specs_arch -> screen_c_dev_handover -> BACK -> screen_a_record.",
            ],
            receipts=[],
        ),
        station_status=StationStatus(current_station="pm", gate_history=[]),
    )


def build_dev_handover_bundle(
    node: CanonicalGraphNode,
    store: SQLiteCanonicalGraphStore,
) -> dict[str, Any]:
    """Assemble the verified, developer-ready specification, architecture, UX, and signature bundle."""
    ux_errors = verify_ux_navigation(node.ux)
    xstate_machine = export_xstate_v6_machine(node)
    nav_edges = [
        e
        for e in store.list_edges()
        if e["edge_type"] in ("NAVIGATES_TO", "BACK_TARGET")
        and e["metadata"].get("owner_node_id") == node.node_id
    ]
    ready_for_dev = node.station_status.current_station == "verified" and len(ux_errors) == 0
    items_label = ", ".join(node.pm.recorded_items) if node.pm.recorded_items else "n/a"
    checklist = [
        f"1. Implement intake endpoint/form capturing fields ({items_label}) with zero-trust allowlist {node.architect.allowed_input_fields}.",
        f"2. Enforce BA rule table '{node.ba.rule_version}' via Rust GoRules zen-engine before delegating to AI tiers.",
        f"3. Wire UI routes {[s.route_path for s in node.ux.screens]} directly to exported XState 6.0.0-beta.4 machine '{node.node_id}'.",
        f"4. Provision C4 components and pinned stack ({node.architect.tech_stack.get('statechart_engine', 'XState 6.0.0-beta.4')}, {node.architect.tech_stack.get('frontend_and_lenses', 'TypeScript 7.1.0-beta')}).",
        "5. Execute polyglot CI (`pnpm run test:all`) to verify Rust back-stack, FastAPI gates, and XState 6.0.0-beta.4 actor transitions.",
    ]
    sig_payload = json.dumps(
        {
            "node_id": node.node_id,
            "station": node.station_status.current_station,
            "recorded_items": node.pm.recorded_items,
            "rule_version": node.ba.rule_version,
            "tech_stack": node.architect.tech_stack,
            "xstate_machine": xstate_machine,
        },
        sort_keys=True,
        separators=(",", ":"),
    )
    return {
        "node_id": node.node_id,
        "title": node.title,
        "current_station": node.station_status.current_station,
        "ready_for_dev": ready_for_dev,
        "requirement_intake": {
            "raw_requirement": node.pm.raw_requirement or node.pm.goal,
            "recorded_items": node.pm.recorded_items,
            "goal": node.pm.goal,
            "kpis": node.pm.kpis,
        },
        "ba_specs": {
            "rule_version": node.ba.rule_version,
            "spec_clauses": node.ba.spec_clauses,
            "acceptance_criteria": node.ba.acceptance_criteria,
            "jdm_decision_model": node.ba.jdm_decision_model,
        },
        "architecture_and_tech_stack": {
            "tech_stack": node.architect.tech_stack,
            "c4_components": node.architect.c4_components,
            "allowed_input_fields": node.architect.allowed_input_fields,
            "allowed_tools": node.architect.allowed_tools,
            "output_fields": node.architect.output_fields,
        },
        "ux_screen_transitions": {
            "xstate_version": "6.0.0-beta.4",
            "valid": len(ux_errors) == 0,
            "errors": ux_errors,
            "initial_screen_id": node.ux.initial_screen_id,
            "screens": [s.model_dump() for s in node.ux.screens],
            "xstate_v6_machine": xstate_machine,
            "graph_edges": nav_edges,
        },
        "station_gate_receipts": [r.model_dump() for r in node.station_status.gate_history],
        "dev_implementation_checklist": checklist,
        "fnv1a_handover_signature": fnv1a64_digest(sig_payload),
    }


def _advance_node_once(
    store: SQLiteCanonicalGraphStore,
    zen_engine: zen.ZenEngine,
    node_id: str,
) -> dict[str, Any]:
    """Run the active station's deterministic QA gate and advance the node on pass."""
    node = store.get_node(node_id)
    curr_station = node.station_status.current_station
    active_conditions = store.list_failure_conditions(station=curr_station, is_enabled=True)
    station_hierarchy = store.get_station_hierarchy(curr_station)
    receipt = evaluate_station_gate(
        node, zen_engine, failure_conditions=active_conditions, work_hierarchy=station_hierarchy
    )
    updated_history = [*node.station_status.gate_history, receipt]

    if not receipt.passed:
        failed_node = node.model_copy(
            update={
                "station_status": StationStatus(
                    current_station=curr_station,
                    gate_history=updated_history,
                )
            }
        )
        store.upsert_node(failed_node)
        now_iso = datetime.now(timezone.utc).isoformat()
        t_hash = hashlib.sha256(f"{node_id}:{curr_station}:BLOCKED:{now_iso}".encode()).hexdigest()
        store.log_transparency_step(AuditStepRecord(
            step_id=f"step_{int(time.time()*1000)}_{t_hash[:6]}",
            node_id=node_id,
            station=curr_station,
            actor_role=curr_station,
            what_did=f"Evaluated gate at station '{curr_station}'. Advance blocked due to failure conditions.",
            what_didnt="Did not advance node to next station; did not silently bypass gate checks.",
            why_did=f"Violated gate conditions: {'; '.join(receipt.errors)}",
            evidence_hash=t_hash,
            status="BLOCKED",
            timestamp=now_iso,
            diff_summary={"errors": receipt.errors}
        ))
        raise HTTPException(status_code=422, detail=receipt.model_dump())

    next_station = STATION_ORDER[curr_station] or "verified"
    advanced_node = node.model_copy(
        update={
            "station_status": StationStatus(
                current_station=next_station,
                gate_history=updated_history,
            )
        }
    )
    new_etags = store.upsert_node(advanced_node)
    now_iso = datetime.now(timezone.utc).isoformat()
    t_hash = hashlib.sha256(f"{node_id}:{curr_station}:{next_station}:{now_iso}".encode()).hexdigest()
    store.log_transparency_step(AuditStepRecord(
        step_id=f"step_{int(time.time()*1000)}_{t_hash[:6]}",
        node_id=node_id,
        station=curr_station,
        actor_role=curr_station,
        what_did=f"Advanced node from station '{curr_station}' to '{next_station}' after passing gate.",
        what_didnt=f"Did not halt line; did not escalate; avoided {len(active_conditions)} failure conditions.",
        why_did=f"Satisfied all checklist items and failure conditions for station '{curr_station}'.",
        evidence_hash=t_hash,
        status="PASSED",
        timestamp=now_iso,
        diff_summary={"previous_station": curr_station, "current_station": next_station}
    ))
    return {
        "advanced": True,
        "previous_station": curr_station,
        "current_station": next_station,
        "gate_receipt": receipt.model_dump(),
        "facet_etags": new_etags,
        "node": store.get_node(node_id).model_dump(),
    }


# ==============================================================================
# ZERO-COPY DUCKDB 2.0.1 ANALYTICAL ATTACH HELPER
# ==============================================================================


def query_via_attached_duckdb(
    db_path: str | Path,
    fn: Callable[[duckdb.DuckDBPyConnection], T],
) -> T:
    """Attach the live SQLite OLTP spine read-only inside DuckDB (`sqlite_scanner`)."""
    resolved = Path(db_path).resolve().as_posix().replace("'", "''")
    con = duckdb.connect(":memory:")
    try:
        con.execute("LOAD sqlite_scanner;")
        con.execute(f"ATTACH '{resolved}' AS spine (TYPE SQLITE, READ_ONLY);")
        return fn(con)
    finally:
        con.close()


# ==============================================================================
# SQLITE CANONICAL GRAPH STORE (WITH BI-TEMPORAL, ETAGS, EDGES & SPEC GAPS)
# ==============================================================================


class SQLiteCanonicalGraphStore:
    """Persists unified graph nodes, versions, typed edges, receipts, and spec gaps."""

    def __init__(self, db_path: str | Path = DEFAULT_DB_PATH) -> None:
        self.db_path = str(db_path)
        self._init_schema()
        self._seed_if_empty()
        self._seed_failure_conditions_if_empty()
        self._seed_station_hierarchy_if_empty()

    @contextmanager
    def _connect(self) -> Iterator[sqlite3.Connection]:
        conn = sqlite3.connect(self.db_path)
        conn.row_factory = sqlite3.Row
        try:
            if self.db_path != ":memory:":
                conn.execute("PRAGMA journal_mode=WAL;")
            with conn:
                yield conn
        finally:
            conn.close()

    def _init_schema(self) -> None:
        with self._connect() as conn:
            conn.executescript(
                """
                CREATE TABLE IF NOT EXISTS canonical_nodes (
                    node_id TEXT PRIMARY KEY,
                    parent_node_id TEXT,
                    layer_depth INTEGER NOT NULL,
                    title TEXT NOT NULL,
                    pm_json TEXT NOT NULL,
                    ba_json TEXT NOT NULL,
                    projm_json TEXT NOT NULL,
                    architect_json TEXT NOT NULL,
                    ux_json TEXT NOT NULL DEFAULT '{}',
                    router_json TEXT NOT NULL,
                    qa_audit_json TEXT NOT NULL,
                    station_status_json TEXT NOT NULL DEFAULT '{}',
                    facet_etags_json TEXT NOT NULL DEFAULT '{}'
                );

                CREATE TABLE IF NOT EXISTS node_versions (
                    version_id TEXT PRIMARY KEY,
                    node_id TEXT NOT NULL,
                    version_num INTEGER NOT NULL,
                    ba_rule_version TEXT NOT NULL,
                    valid_from_utc TEXT NOT NULL,
                    valid_to_utc TEXT,
                    fnv1a_content_hash TEXT NOT NULL,
                    snapshot_json TEXT NOT NULL
                );

                CREATE TABLE IF NOT EXISTS canonical_edges (
                    edge_id TEXT PRIMARY KEY,
                    source_id TEXT NOT NULL,
                    target_id TEXT NOT NULL,
                    edge_type TEXT NOT NULL,
                    metadata_json TEXT NOT NULL
                );

                CREATE TABLE IF NOT EXISTS decision_receipts (
                    receipt_id TEXT PRIMARY KEY,
                    trace_id TEXT NOT NULL,
                    timestamp_utc TEXT NOT NULL,
                    layer0_node_id TEXT NOT NULL,
                    executed_node_id TEXT NOT NULL,
                    ba_rule_version TEXT NOT NULL,
                    router_tier TEXT NOT NULL,
                    decision TEXT NOT NULL,
                    rationale TEXT NOT NULL,
                    estimated_cost_usd REAL NOT NULL,
                    latency_ms REAL NOT NULL,
                    human_approver TEXT,
                    hitl_note TEXT,
                    fnv1a_signature TEXT NOT NULL,
                    raw_trace_json TEXT NOT NULL
                );

                CREATE TABLE IF NOT EXISTS spec_gaps (
                    gap_id TEXT PRIMARY KEY,
                    node_id TEXT NOT NULL,
                    ba_rule_version TEXT NOT NULL,
                    sample_input_json TEXT NOT NULL,
                    proposed_jdm_row_json TEXT NOT NULL,
                    status TEXT NOT NULL
                );

                CREATE TABLE IF NOT EXISTS station_failure_conditions (
                    condition_id TEXT PRIMARY KEY,
                    station TEXT NOT NULL,
                    role TEXT NOT NULL,
                    name TEXT NOT NULL,
                    description TEXT NOT NULL DEFAULT '',
                    operator TEXT NOT NULL,
                    field_path TEXT NOT NULL,
                    expected_value_json TEXT,
                    error_message TEXT NOT NULL,
                    severity TEXT NOT NULL DEFAULT 'blocking',
                    is_enabled INTEGER NOT NULL DEFAULT 1,
                    created_at_utc TEXT NOT NULL,
                    updated_at_utc TEXT NOT NULL
                );

                CREATE TABLE IF NOT EXISTS station_work_layers (
                    layer_id TEXT PRIMARY KEY,
                    station TEXT NOT NULL,
                    layer_num INTEGER NOT NULL,
                    name TEXT NOT NULL,
                    description TEXT NOT NULL DEFAULT '',
                    role TEXT NOT NULL
                );

                CREATE TABLE IF NOT EXISTS station_work_checklists (
                    item_id TEXT PRIMARY KEY,
                    station TEXT NOT NULL,
                    layer_id TEXT NOT NULL,
                    order_index INTEGER NOT NULL DEFAULT 0,
                    title TEXT NOT NULL,
                    description TEXT NOT NULL DEFAULT '',
                    field_path TEXT NOT NULL,
                    operator TEXT NOT NULL,
                    expected_value_json TEXT,
                    is_mandatory INTEGER NOT NULL DEFAULT 1,
                    role TEXT NOT NULL,
                    FOREIGN KEY(layer_id) REFERENCES station_work_layers(layer_id) ON DELETE CASCADE
                );
                CREATE TABLE IF NOT EXISTS transparency_audit_records (
                    step_id TEXT PRIMARY KEY,
                    node_id TEXT NOT NULL,
                    station TEXT NOT NULL,
                    actor_role TEXT NOT NULL,
                    what_did TEXT NOT NULL,
                    what_didnt TEXT NOT NULL,
                    why_did TEXT NOT NULL,
                    evidence_hash TEXT NOT NULL,
                    status TEXT NOT NULL,
                    timestamp TEXT NOT NULL,
                    diff_summary TEXT,
                    FOREIGN KEY(node_id) REFERENCES canonical_nodes(node_id)
                );
                """
            )
            cols = {
                r["name"]
                for r in conn.execute("PRAGMA table_info(canonical_nodes)").fetchall()
            }
            if "facet_etags_json" not in cols:
                conn.execute(
                    "ALTER TABLE canonical_nodes ADD COLUMN facet_etags_json TEXT NOT NULL DEFAULT '{}'"
                )
            if "ux_json" not in cols:
                conn.execute(
                    "ALTER TABLE canonical_nodes ADD COLUMN ux_json TEXT NOT NULL DEFAULT '{}'"
                )
            if "station_status_json" not in cols:
                conn.execute(
                    "ALTER TABLE canonical_nodes ADD COLUMN station_status_json TEXT NOT NULL DEFAULT '{}'"
                )

    def _seed_if_empty(self) -> None:
        with self._connect() as conn:
            count = conn.execute("SELECT COUNT(*) FROM canonical_nodes").fetchone()[0]
        if count > 0:
            return

        for node in build_seed_nodes():
            self.upsert_node(node)

    def _seed_failure_conditions_if_empty(self) -> None:
        with self._connect() as conn:
            count = conn.execute("SELECT COUNT(*) FROM station_failure_conditions").fetchone()[0]
        if count == 0:
            for cond in build_default_failure_conditions():
                self.create_failure_condition(cond)

    def _seed_station_hierarchy_if_empty(self) -> None:
        with self._connect() as conn:
            count = conn.execute("SELECT COUNT(*) FROM station_work_layers").fetchone()[0]
        if count == 0:
            for hierarchy in build_default_station_work_hierarchy():
                for layer in hierarchy.layers:
                    self.create_work_layer(layer)
                    for item in layer.checklists:
                        self.create_checklist_item(item)

    def _sync_structural_edges(self, conn: sqlite3.Connection, node: CanonicalGraphNode) -> None:
        conn.execute(
            """
            DELETE FROM canonical_edges
            WHERE (edge_type IN ('PARENT_OF', 'DEPENDS_ON') AND target_id = ?)
               OR (edge_type = 'ESCALATES_TO' AND source_id = ?)
               OR (edge_type IN ('NAVIGATES_TO', 'BACK_TARGET')
                   AND json_extract(metadata_json, '$.owner_node_id') = ?)
            """,
            (node.node_id, node.node_id, node.node_id),
        )

        edges: list[tuple[str, str, str, str, dict[str, Any]]] = []
        if node.parent_node_id is not None:
            edges.append(
                (
                    f"e_parent:{node.parent_node_id}->{node.node_id}",
                    node.parent_node_id,
                    node.node_id,
                    "PARENT_OF",
                    {"child_layer_depth": node.layer_depth},
                )
            )
        for dep in node.projm.dependencies:
            edges.append(
                (
                    f"e_dep:{dep}->{node.node_id}",
                    dep,
                    node.node_id,
                    "DEPENDS_ON",
                    {"sla_ms": node.projm.sla_ms},
                )
            )
        edges.append(
            (
                f"e_esc:{node.node_id}->{node.projm.escalation_target}",
                node.node_id,
                node.projm.escalation_target,
                "ESCALATES_TO",
                {"owner_role": node.projm.owner_role},
            )
        )
        for screen in node.ux.screens:
            for tr in screen.transitions:
                edges.append(
                    (
                        f"e_nav:{node.node_id}:{screen.screen_id}->{tr.target_screen_id}:{tr.event}",
                        f"screen:{node.node_id}:{screen.screen_id}",
                        f"screen:{node.node_id}:{tr.target_screen_id}",
                        "NAVIGATES_TO",
                        {
                            "owner_node_id": node.node_id,
                            "event": tr.event,
                            "guard_rule_id": tr.guard_rule_id,
                        },
                    )
                )
            if screen.back_target:
                edges.append(
                    (
                        f"e_back:{node.node_id}:{screen.screen_id}->{screen.back_target}",
                        f"screen:{node.node_id}:{screen.screen_id}",
                        f"screen:{node.node_id}:{screen.back_target}",
                        "BACK_TARGET",
                        {
                            "owner_node_id": node.node_id,
                            "route_path": screen.route_path,
                        },
                    )
                )

        for edge_id, src, dst, etype, meta in edges:
            conn.execute(
                """
                INSERT INTO canonical_edges (edge_id, source_id, target_id, edge_type, metadata_json)
                VALUES (?, ?, ?, ?, ?)
                ON CONFLICT(edge_id) DO UPDATE SET
                    source_id = excluded.source_id,
                    target_id = excluded.target_id,
                    edge_type = excluded.edge_type,
                    metadata_json = excluded.metadata_json
                """,
                (edge_id, src, dst, etype, json.dumps(meta)),
            )

    def _append_bitemporal_version(self, conn: sqlite3.Connection, node: CanonicalGraphNode) -> None:
        now_utc = datetime.now(timezone.utc).isoformat()
        conn.execute(
            """
            UPDATE node_versions
            SET valid_to_utc = ?
            WHERE node_id = ? AND valid_to_utc IS NULL
            """,
            (now_utc, node.node_id),
        )
        max_ver = conn.execute(
            "SELECT COALESCE(MAX(version_num), 0) FROM node_versions WHERE node_id = ?",
            (node.node_id,),
        ).fetchone()[0]
        next_ver = int(max_ver) + 1

        snapshot_node = node.model_copy(
            update={"qa_audit": QAAuditPerspective(test_assertions=node.qa_audit.test_assertions)}
        )
        snapshot_json = snapshot_node.model_dump_json()
        content_hash = fnv1a64_digest(snapshot_json)

        conn.execute(
            """
            INSERT INTO node_versions (
                version_id, node_id, version_num, ba_rule_version,
                valid_from_utc, valid_to_utc, fnv1a_content_hash, snapshot_json
            ) VALUES (?, ?, ?, ?, ?, NULL, ?, ?)
            """,
            (
                f"ver_{node.node_id}_v{next_ver}_{uuid.uuid4().hex[:6]}",
                node.node_id,
                next_ver,
                node.ba.rule_version,
                now_utc,
                content_hash,
                snapshot_json,
            ),
        )

    def upsert_node(self, node: CanonicalGraphNode) -> dict[EditableFacetRole, str]:
        qa_without_receipts = QAAuditPerspective(test_assertions=node.qa_audit.test_assertions)
        etags = compute_facet_etags(node)

        with self._connect() as conn:
            conn.execute(
                """
                INSERT INTO canonical_nodes (
                    node_id, parent_node_id, layer_depth, title,
                    pm_json, ba_json, projm_json, architect_json,
                    ux_json, router_json, qa_audit_json,
                    station_status_json, facet_etags_json
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                ON CONFLICT(node_id) DO UPDATE SET
                    parent_node_id = excluded.parent_node_id,
                    layer_depth = excluded.layer_depth,
                    title = excluded.title,
                    pm_json = excluded.pm_json,
                    ba_json = excluded.ba_json,
                    projm_json = excluded.projm_json,
                    architect_json = excluded.architect_json,
                    ux_json = excluded.ux_json,
                    router_json = excluded.router_json,
                    qa_audit_json = excluded.qa_audit_json,
                    station_status_json = excluded.station_status_json,
                    facet_etags_json = excluded.facet_etags_json
                """,
                (
                    node.node_id,
                    node.parent_node_id,
                    node.layer_depth,
                    node.title,
                    node.pm.model_dump_json(),
                    node.ba.model_dump_json(),
                    node.projm.model_dump_json(),
                    node.architect.model_dump_json(),
                    node.ux.model_dump_json(),
                    node.router.model_dump_json(),
                    qa_without_receipts.model_dump_json(),
                    node.station_status.model_dump_json(),
                    json.dumps(etags),
                ),
            )
            self._sync_structural_edges(conn, node)
            self._append_bitemporal_version(conn, node)

        return etags

    def _row_to_node(self, conn: sqlite3.Connection, row: sqlite3.Row) -> CanonicalGraphNode:
        receipt_rows = conn.execute(
            "SELECT * FROM decision_receipts WHERE executed_node_id = ? ORDER BY timestamp_utc ASC",
            (row["node_id"],),
        ).fetchall()
        receipts = [
            DecisionReceipt(
                receipt_id=r["receipt_id"],
                trace_id=r["trace_id"],
                timestamp_utc=r["timestamp_utc"],
                layer0_node_id=r["layer0_node_id"],
                executed_node_id=r["executed_node_id"],
                ba_rule_version=r["ba_rule_version"],
                router_tier=r["router_tier"],
                decision=r["decision"],
                rationale=r["rationale"],
                estimated_cost_usd=r["estimated_cost_usd"],
                latency_ms=r["latency_ms"],
                human_approver=r["human_approver"],
                hitl_note=r["hitl_note"],
                fnv1a_signature=r["fnv1a_signature"],
                raw_trace=json.loads(r["raw_trace_json"]),
            )
            for r in receipt_rows
        ]
        qa_base = QAAuditPerspective.model_validate_json(row["qa_audit_json"])
        qa_base.receipts = receipts
        raw_ux = row["ux_json"] if "ux_json" in row.keys() else "{}"
        ux_obj = (
            UXNavigationPerspective.model_validate_json(raw_ux)
            if raw_ux and raw_ux != "{}"
            else UXNavigationPerspective()
        )
        raw_station = row["station_status_json"] if "station_status_json" in row.keys() else "{}"
        station_obj = (
            StationStatus.model_validate_json(raw_station)
            if raw_station and raw_station != "{}"
            else StationStatus()
        )
        return CanonicalGraphNode(
            node_id=row["node_id"],
            parent_node_id=row["parent_node_id"],
            layer_depth=row["layer_depth"],
            title=row["title"],
            pm=PMPerspective.model_validate_json(row["pm_json"]),
            ba=BAPerspective.model_validate_json(row["ba_json"]),
            projm=ProjMPerspective.model_validate_json(row["projm_json"]),
            architect=ArchitectPerspective.model_validate_json(row["architect_json"]),
            ux=ux_obj,
            router=RouterPolicyPerspective.model_validate_json(row["router_json"]),
            qa_audit=qa_base,
            station_status=station_obj,
        )

    def list_nodes(self) -> list[CanonicalGraphNode]:
        with self._connect() as conn:
            rows = conn.execute(
                "SELECT * FROM canonical_nodes ORDER BY layer_depth ASC, node_id ASC"
            ).fetchall()
            return [self._row_to_node(conn, r) for r in rows]

    def get_node(self, node_id: str) -> CanonicalGraphNode:
        with self._connect() as conn:
            row = conn.execute(
                "SELECT * FROM canonical_nodes WHERE node_id = ?", (node_id,)
            ).fetchone()
            if row is None:
                raise KeyError(f"Unknown node_id: {node_id}")
            return self._row_to_node(conn, row)

    def get_facet_etags(self, node_id: str) -> dict[str, str]:
        with self._connect() as conn:
            row = conn.execute(
                "SELECT facet_etags_json FROM canonical_nodes WHERE node_id = ?",
                (node_id,),
            ).fetchone()
            if row is None:
                raise KeyError(f"Unknown node_id: {node_id}")
            etags = json.loads(row["facet_etags_json"])
            if not etags:
                etags = compute_facet_etags(self.get_node(node_id))
            return etags

    def list_node_versions(self, node_id: str) -> list[dict[str, Any]]:
        self.get_node(node_id)
        with self._connect() as conn:
            rows = conn.execute(
                """
                SELECT version_id, node_id, version_num, ba_rule_version,
                       valid_from_utc, valid_to_utc, fnv1a_content_hash
                FROM node_versions
                WHERE node_id = ?
                ORDER BY version_num ASC
                """,
                (node_id,),
            ).fetchall()
            return [dict(r) for r in rows]

    def list_edges(self) -> list[dict[str, Any]]:
        with self._connect() as conn:
            rows = conn.execute(
                "SELECT * FROM canonical_edges ORDER BY edge_type ASC, edge_id ASC"
            ).fetchall()
            return [
                {
                    "edge_id": r["edge_id"],
                    "source_id": r["source_id"],
                    "target_id": r["target_id"],
                    "edge_type": r["edge_type"],
                    "metadata": json.loads(r["metadata_json"]),
                }
                for r in rows
            ]

    def add_crystallization_edge(
        self,
        source_id: str,
        target_node_id: str,
        metadata: dict[str, Any],
    ) -> None:
        edge_id = f"e_cryst:{metadata['added_rule_id']}->{target_node_id}"
        with self._connect() as conn:
            conn.execute(
                """
                INSERT INTO canonical_edges (edge_id, source_id, target_id, edge_type, metadata_json)
                VALUES (?, ?, ?, 'CRYSTALLIZED_FROM', ?)
                ON CONFLICT(edge_id) DO UPDATE SET
                    source_id = excluded.source_id,
                    metadata_json = excluded.metadata_json
                """,
                (edge_id, source_id, target_node_id, json.dumps(metadata)),
            )

    def replace_open_spec_gaps(
        self,
        node_id: str,
        ba_rule_version: str,
        gaps: list[dict[str, Any]],
    ) -> list[dict[str, Any]]:
        with self._connect() as conn:
            conn.execute(
                "DELETE FROM spec_gaps WHERE node_id = ? AND ba_rule_version = ?",
                (node_id, ba_rule_version),
            )
            for g in gaps:
                conn.execute(
                    """
                    INSERT INTO spec_gaps (
                        gap_id, node_id, ba_rule_version,
                        sample_input_json, proposed_jdm_row_json, status
                    ) VALUES (?, ?, ?, ?, ?, ?)
                    """,
                    (
                        g["gap_id"],
                        node_id,
                        ba_rule_version,
                        json.dumps(g["sample_input"]),
                        json.dumps(g["proposed_jdm_row"]),
                        g["status"],
                    ),
                )
        return gaps

    def add_receipt(self, receipt: DecisionReceipt) -> None:
        with self._connect() as conn:
            conn.execute(
                """
                INSERT INTO decision_receipts (
                    receipt_id, trace_id, timestamp_utc, layer0_node_id, executed_node_id,
                    ba_rule_version, router_tier, decision, rationale,
                    estimated_cost_usd, latency_ms, human_approver, hitl_note,
                    fnv1a_signature, raw_trace_json
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    receipt.receipt_id,
                    receipt.trace_id,
                    receipt.timestamp_utc,
                    receipt.layer0_node_id,
                    receipt.executed_node_id,
                    receipt.ba_rule_version,
                    receipt.router_tier,
                    receipt.decision,
                    receipt.rationale,
                    receipt.estimated_cost_usd,
                    receipt.latency_ms,
                    receipt.human_approver,
                    receipt.hitl_note,
                    receipt.fnv1a_signature,
                    json.dumps(receipt.raw_trace),
                ),
            )

    def project_role(self, role: RoleLens) -> list[dict[str, Any]]:
        nodes = self.list_nodes()
        projections: list[dict[str, Any]] = []
        for node in nodes:
            facet = getattr(node, role)
            etags = self.get_facet_etags(node.node_id)
            item: dict[str, Any] = {
                "node_id": node.node_id,
                "parent_node_id": node.parent_node_id,
                "layer_depth": node.layer_depth,
                "title": node.title,
                "facet_etag": etags[role],
                f"{role}_lens": facet.model_dump(
                    exclude={"jdm_decision_model"} if role == "ba" else set()
                ),
            }
            if role == "ba" and facet.jdm_decision_model:
                dt = next(
                    n for n in facet.jdm_decision_model["nodes"] if n["type"] == "decisionTableNode"
                )
                item["jdm_rules_count"] = len(dt["content"]["rules"])
                item["jdm_rule_ids"] = [r["_id"] for r in dt["content"]["rules"]]
            projections.append(item)
        return projections

    def project_xyflow(self) -> dict[str, Any]:
        nodes = self.list_nodes()
        flow_nodes: list[dict[str, Any]] = []
        flow_edges: list[dict[str, Any]] = []

        child_index = 0
        for node in nodes:
            if node.parent_node_id is None:
                flow_nodes.append(
                    {
                        "id": node.node_id,
                        "type": "group",
                        "position": {"x": 40, "y": 40},
                        "style": {"width": 640, "height": 260},
                        "data": {
                            "label": node.title,
                            "layerDepth": node.layer_depth,
                            "goal": node.pm.goal,
                            "scopeApproved": node.pm.scope_approved,
                        },
                    }
                )
            else:
                flow_nodes.append(
                    {
                        "id": node.node_id,
                        "parentId": node.parent_node_id,
                        "extent": "parent",
                        "position": {"x": 40 + child_index * 240, "y": 90},
                        "data": {
                            "label": node.title,
                            "layerDepth": node.layer_depth,
                            "ruleVersion": node.ba.rule_version,
                            "ownerRole": node.projm.owner_role,
                            "slaMs": node.projm.sla_ms,
                            "enabledTiers": node.router.enabled_tiers,
                        },
                    }
                )
                child_index += 1

            for dep in node.projm.dependencies:
                flow_edges.append(
                    {
                        "id": f"e_{dep}__{node.node_id}",
                        "source": dep,
                        "target": node.node_id,
                        "animated": True,
                    }
                )

        return {"nodes": flow_nodes, "edges": flow_edges}

    @staticmethod
    def _row_to_failure_condition(row: sqlite3.Row) -> StationFailureCondition:
        raw_exp = row["expected_value_json"]
        exp_val = json.loads(raw_exp) if raw_exp is not None else None
        return StationFailureCondition(
            condition_id=row["condition_id"],
            station=row["station"],
            role=row["role"],
            name=row["name"],
            description=row["description"] or "",
            operator=row["operator"],
            field_path=row["field_path"],
            expected_value=exp_val,
            error_message=row["error_message"],
            severity=row["severity"] or "blocking",
            is_enabled=bool(row["is_enabled"]),
            created_at_utc=row["created_at_utc"],
            updated_at_utc=row["updated_at_utc"],
        )

    def create_failure_condition(self, cond: StationFailureCondition) -> StationFailureCondition:
        now_utc = datetime.now(timezone.utc).isoformat()
        cond_to_save = cond.model_copy(
            update={
                "created_at_utc": cond.created_at_utc or now_utc,
                "updated_at_utc": now_utc,
            }
        )
        exp_json = (
            json.dumps(cond_to_save.expected_value)
            if cond_to_save.expected_value is not None
            else None
        )
        with self._connect() as conn:
            conn.execute(
                """
                INSERT INTO station_failure_conditions (
                    condition_id, station, role, name, description,
                    operator, field_path, expected_value_json, error_message,
                    severity, is_enabled, created_at_utc, updated_at_utc
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                ON CONFLICT(condition_id) DO UPDATE SET
                    station = excluded.station,
                    role = excluded.role,
                    name = excluded.name,
                    description = excluded.description,
                    operator = excluded.operator,
                    field_path = excluded.field_path,
                    expected_value_json = excluded.expected_value_json,
                    error_message = excluded.error_message,
                    severity = excluded.severity,
                    is_enabled = excluded.is_enabled,
                    updated_at_utc = excluded.updated_at_utc
                """,
                (
                    cond_to_save.condition_id,
                    cond_to_save.station,
                    cond_to_save.role,
                    cond_to_save.name,
                    cond_to_save.description,
                    cond_to_save.operator,
                    cond_to_save.field_path,
                    exp_json,
                    cond_to_save.error_message,
                    cond_to_save.severity,
                    1 if cond_to_save.is_enabled else 0,
                    cond_to_save.created_at_utc,
                    cond_to_save.updated_at_utc,
                ),
            )
        return cond_to_save

    def get_failure_condition(self, condition_id: str) -> StationFailureCondition:
        with self._connect() as conn:
            row = conn.execute(
                "SELECT * FROM station_failure_conditions WHERE condition_id = ?",
                (condition_id,),
            ).fetchone()
            if row is None:
                raise KeyError(f"Failure condition '{condition_id}' not found")
            return self._row_to_failure_condition(row)

    def list_failure_conditions(
        self,
        station: str | None = None,
        role: str | None = None,
        is_enabled: bool | None = None,
    ) -> list[StationFailureCondition]:
        clauses: list[str] = []
        params: list[Any] = []
        if station is not None:
            clauses.append("station = ?")
            params.append(station)
        if role is not None:
            clauses.append("role = ?")
            params.append(role)
        if is_enabled is not None:
            clauses.append("is_enabled = ?")
            params.append(1 if is_enabled else 0)

        where_sql = f"WHERE {' AND '.join(clauses)}" if clauses else ""
        query = f"SELECT * FROM station_failure_conditions {where_sql} ORDER BY station ASC, condition_id ASC"

        with self._connect() as conn:
            rows = conn.execute(query, params).fetchall()
            return [self._row_to_failure_condition(r) for r in rows]

    def update_failure_condition(
        self,
        condition_id: str,
        updates: dict[str, Any],
    ) -> StationFailureCondition:
        curr = self.get_failure_condition(condition_id)
        now_utc = datetime.now(timezone.utc).isoformat()
        updated_dict = curr.model_dump()
        for k, v in updates.items():
            if v is not None or k in ("description", "expected_value"):
                updated_dict[k] = v
        updated_dict["updated_at_utc"] = now_utc
        updated_cond = StationFailureCondition.model_validate(updated_dict)
        self.create_failure_condition(updated_cond)
        return updated_cond

    def delete_failure_condition(self, condition_id: str) -> bool:
        self.get_failure_condition(condition_id)
        with self._connect() as conn:
            conn.execute(
                "DELETE FROM station_failure_conditions WHERE condition_id = ?",
                (condition_id,),
            )
        return True

    def _row_to_checklist_item(self, row: sqlite3.Row) -> StationChecklistItem:
        exp_val = json.loads(row["expected_value_json"]) if row["expected_value_json"] else None
        return StationChecklistItem(
            item_id=row["item_id"],
            station=row["station"],
            layer_id=row["layer_id"],
            order_index=row["order_index"],
            title=row["title"],
            description=row["description"],
            field_path=row["field_path"],
            operator=row["operator"],
            expected_value=exp_val,
            is_mandatory=bool(row["is_mandatory"]),
            role=row["role"],
        )

    def _row_to_work_layer(self, conn: sqlite3.Connection, row: sqlite3.Row) -> StationWorkLayer:
        layer_id = row["layer_id"]
        item_rows = conn.execute(
            "SELECT * FROM station_work_checklists WHERE layer_id = ? ORDER BY order_index ASC, item_id ASC",
            (layer_id,),
        ).fetchall()
        checklists = [self._row_to_checklist_item(ir) for ir in item_rows]
        return StationWorkLayer(
            layer_id=layer_id,
            station=row["station"],
            layer_num=row["layer_num"],
            name=row["name"],
            description=row["description"],
            role=row["role"],
            checklists=checklists,
        )

    def create_work_layer(self, layer: StationWorkLayer) -> StationWorkLayer:
        with self._connect() as conn:
            conn.execute(
                """
                INSERT INTO station_work_layers (
                    layer_id, station, layer_num, name, description, role
                ) VALUES (?, ?, ?, ?, ?, ?)
                ON CONFLICT(layer_id) DO UPDATE SET
                    station = excluded.station,
                    layer_num = excluded.layer_num,
                    name = excluded.name,
                    description = excluded.description,
                    role = excluded.role
                """,
                (
                    layer.layer_id,
                    layer.station,
                    layer.layer_num,
                    layer.name,
                    layer.description,
                    layer.role,
                ),
            )
        return layer

    def get_work_layer(self, layer_id: str) -> StationWorkLayer:
        with self._connect() as conn:
            row = conn.execute(
                "SELECT * FROM station_work_layers WHERE layer_id = ?",
                (layer_id,),
            ).fetchone()
            if row is None:
                raise KeyError(f"Work layer '{layer_id}' not found")
            return self._row_to_work_layer(conn, row)

    def delete_work_layer(self, layer_id: str) -> bool:
        self.get_work_layer(layer_id)
        with self._connect() as conn:
            conn.execute("DELETE FROM station_work_checklists WHERE layer_id = ?", (layer_id,))
            conn.execute("DELETE FROM station_work_layers WHERE layer_id = ?", (layer_id,))
        return True

    def create_checklist_item(self, item: StationChecklistItem) -> StationChecklistItem:
        exp_json = (
            json.dumps(item.expected_value)
            if item.expected_value is not None
            else None
        )
        with self._connect() as conn:
            conn.execute(
                """
                INSERT INTO station_work_checklists (
                    item_id, station, layer_id, order_index, title, description,
                    field_path, operator, expected_value_json, is_mandatory, role
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                ON CONFLICT(item_id) DO UPDATE SET
                    station = excluded.station,
                    layer_id = excluded.layer_id,
                    order_index = excluded.order_index,
                    title = excluded.title,
                    description = excluded.description,
                    field_path = excluded.field_path,
                    operator = excluded.operator,
                    expected_value_json = excluded.expected_value_json,
                    is_mandatory = excluded.is_mandatory,
                    role = excluded.role
                """,
                (
                    item.item_id,
                    item.station,
                    item.layer_id,
                    item.order_index,
                    item.title,
                    item.description,
                    item.field_path,
                    item.operator,
                    exp_json,
                    1 if item.is_mandatory else 0,
                    item.role,
                ),
            )
        return item

    def get_checklist_item(self, item_id: str) -> StationChecklistItem:
        with self._connect() as conn:
            row = conn.execute(
                "SELECT * FROM station_work_checklists WHERE item_id = ?",
                (item_id,),
            ).fetchone()
            if row is None:
                raise KeyError(f"Checklist item '{item_id}' not found")
            return self._row_to_checklist_item(row)

    def update_checklist_item(
        self,
        item_id: str,
        updates: dict[str, Any],
    ) -> StationChecklistItem:
        curr = self.get_checklist_item(item_id)
        updated_dict = curr.model_dump()
        for k, v in updates.items():
            if v is not None or k in ("description", "expected_value"):
                updated_dict[k] = v
        updated_item = StationChecklistItem.model_validate(updated_dict)
        self.create_checklist_item(updated_item)
        return updated_item

    def delete_checklist_item(self, item_id: str) -> bool:
        self.get_checklist_item(item_id)
        with self._connect() as conn:
            conn.execute(
                "DELETE FROM station_work_checklists WHERE item_id = ?",
                (item_id,),
            )
        return True

    def get_station_hierarchy(self, station: str) -> StationWorkHierarchy:
        with self._connect() as conn:
            rows = conn.execute(
                "SELECT * FROM station_work_layers WHERE station = ? ORDER BY layer_num ASC, layer_id ASC",
                (station,),
            ).fetchall()
            layers = [self._row_to_work_layer(conn, r) for r in rows]
            return StationWorkHierarchy(station=station, layers=layers)

    def list_all_station_hierarchies(self) -> list[StationWorkHierarchy]:
        stations: list[StationName] = ["pm", "ba", "architect", "ux", "runtime"]
        return [self.get_station_hierarchy(st) for st in stations]

    def log_transparency_step(self, record: AuditStepRecord) -> AuditStepRecord:
        with self._connect() as conn:
            conn.execute("""
                INSERT OR REPLACE INTO transparency_audit_records (
                    step_id, node_id, station, actor_role, what_did, what_didnt,
                    why_did, evidence_hash, status, timestamp, diff_summary
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """, (
                record.step_id, record.node_id, record.station, record.actor_role,
                record.what_did, record.what_didnt, record.why_did,
                record.evidence_hash, record.status, record.timestamp,
                json.dumps(record.diff_summary) if record.diff_summary else None,
            ))
        return record

    def list_transparency_steps(self, node_id: str) -> list[AuditStepRecord]:
        with self._connect() as conn:
            rows = conn.execute(
                "SELECT * FROM transparency_audit_records WHERE node_id = ? ORDER BY timestamp ASC",
                (node_id,)
            ).fetchall()
            records = []
            for r in rows:
                records.append(AuditStepRecord(
                    step_id=r["step_id"],
                    node_id=r["node_id"],
                    station=r["station"],
                    actor_role=r["actor_role"],
                    what_did=r["what_did"],
                    what_didnt=r["what_didnt"],
                    why_did=r["why_did"],
                    evidence_hash=r["evidence_hash"],
                    status=r["status"],
                    timestamp=r["timestamp"],
                    diff_summary=json.loads(r["diff_summary"]) if r["diff_summary"] else None,
                ))
            return records


def build_seed_jdm_model() -> dict[str, Any]:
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


def build_seed_nodes() -> list[CanonicalGraphNode]:
    return [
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
            ux=UXNavigationPerspective(
                initial_screen_id="vendor_overview",
                screens=[
                    ScreenSpec(
                        screen_id="vendor_overview",
                        route_path="/vendors",
                        back_target=None,
                        error_fallback="vendor_overview",
                        a11y_landmark="main",
                        transitions=[
                            ScreenTransition(event="START_ONBOARDING", target_screen_id="vendor_list")
                        ],
                    ),
                    ScreenSpec(
                        screen_id="vendor_list",
                        route_path="/vendors/list",
                        back_target="vendor_overview",
                        error_fallback="vendor_overview",
                        a11y_landmark="main",
                    ),
                ],
            ),
            router=RouterPolicyPerspective(
                enabled_tiers=["tier0_jdm", "tier1_ml", "tier2_slm", "tier3_frontier_hitl"],
                slm_confidence_threshold=0.85,
                hitl_blast_radius_usd=25000.0,
            ),
            qa_audit=QAAuditPerspective(
                test_assertions=["Every Layer 2 decision links back to node_l0_vendor_onboarding"]
            ),
        ),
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
            ux=UXNavigationPerspective(
                initial_screen_id="vendor_list",
                screens=[
                    ScreenSpec(
                        screen_id="vendor_list",
                        route_path="/vendors",
                        back_target=None,
                        error_fallback="vendor_list",
                        a11y_landmark="main",
                        transitions=[
                            ScreenTransition(event="SELECT_VENDOR", target_screen_id="kyc_review")
                        ],
                    ),
                    ScreenSpec(
                        screen_id="kyc_review",
                        route_path="/vendors/:id/kyc",
                        back_target="vendor_list",
                        error_fallback="vendor_list",
                        a11y_landmark="main",
                        transitions=[
                            ScreenTransition(event="SUBMIT_PAYOUT", target_screen_id="payout_confirm")
                        ],
                    ),
                    ScreenSpec(
                        screen_id="payout_confirm",
                        route_path="/vendors/:id/confirm",
                        back_target="vendor_list",
                        error_fallback="kyc_review",
                        a11y_landmark="main",
                    ),
                ],
            ),
            router=RouterPolicyPerspective(
                enabled_tiers=["tier0_jdm", "tier1_ml", "tier2_slm", "tier3_frontier_hitl"],
                slm_confidence_threshold=0.85,
                hitl_blast_radius_usd=25000.0,
            ),
            qa_audit=QAAuditPerspective(
                test_assertions=[
                    "Unlisted input fields stripped before routing",
                    "Tier 0 resolves in < 5ms at $0.00",
                    "SLM confidence < 0.85 or amount >= $25k forces Tier 3 / HITL",
                ]
            ),
        ),
    ]


# ==============================================================================
# LANGGRAPH + ZEN-ENGINE RUNTIME
# ==============================================================================


class SubgraphState(TypedDict):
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
    pm_gate_log: str
    receipt: dict[str, Any]


def invoke_tier2_scoped_slm(scoped: dict[str, Any], ml_risk: float) -> ScopedSLMOutput:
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


def build_langgraph_app(store: SQLiteCanonicalGraphStore, zen_engine: zen.ZenEngine):
    def load_l1() -> CanonicalGraphNode:
        return store.get_node("node_l1_policy_router")

    def scope_filter_node(state: SubgraphState) -> dict[str, Any]:
        node = load_l1()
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
        node = load_l1()
        decision_obj = zen_engine.create_decision(json.dumps(node.ba.jdm_decision_model))
        decision_obj.validate()
        eval_resp = decision_obj.evaluate(state["scoped_payload"], {"trace": True})
        res = eval_resp["result"]
        perf = eval_resp["performance"]

        if res.get("matched_tier0"):
            return {
                "router_tier": "tier0_jdm",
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
        return "done" if state.get("router_tier") == "tier0_jdm" else "tier1_ml"

    def tier1_ml_node(state: SubgraphState) -> dict[str, Any]:
        risk = evaluate_tier1_classical_ml(state["scoped_payload"])
        return {"ml_risk_score": risk, "tier_logs": [f"Tier1-ML RiskScore={risk}"]}

    def tier2_slm_node(state: SubgraphState) -> dict[str, Any]:
        node = load_l1()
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
                "router_tier": "tier2_slm",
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
        return "done" if state.get("router_tier") == "tier2_slm" else "tier3_frontier_hitl"

    def tier3_frontier_hitl_node(state: SubgraphState) -> dict[str, Any]:
        node = load_l1()
        scoped = state["scoped_payload"]
        frontier_brief = (
            f"Frontier LLM Analysis: Vendor category='{scoped.get('category')}', "
            f"amount=${scoped.get('amount_usd')}, ML_risk={state['ml_risk_score']}, "
            f"SLM_summary='{state['slm_result'].get('summary')}'."
        )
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
            "router_tier": "tier3_frontier_hitl",
            "decision": str(human_reply.get("decision", "reject")),
            "human_approver": str(human_reply.get("reviewer", "Unknown")),
            "hitl_note": str(human_reply.get("reason", "")),
            "rationale": f"{frontier_brief} | Human HITL: {human_reply.get('reason')}",
            "estimated_cost_usd": 0.045,
            "latency_ms": 1850.0,
            "tier_logs": [f"Tier3-HITL RESUMED by {human_reply.get('reviewer')}: {human_reply.get('decision')}"],
        }

    sub = StateGraph(SubgraphState)
    sub.add_node("scope_filter", scope_filter_node)
    sub.add_node("tier0_jdm", tier0_jdm_node)
    sub.add_node("tier1_ml", tier1_ml_node)
    sub.add_node("tier2_slm", tier2_slm_node)
    sub.add_node("tier3_frontier_hitl", tier3_frontier_hitl_node)
    sub.add_edge(START, "scope_filter")
    sub.add_edge("scope_filter", "tier0_jdm")
    sub.add_conditional_edges("tier0_jdm", route_after_tier0, {"done": END, "tier1_ml": "tier1_ml"})
    sub.add_edge("tier1_ml", "tier2_slm")
    sub.add_conditional_edges(
        "tier2_slm", route_after_tier2, {"done": END, "tier3_frontier_hitl": "tier3_frontier_hitl"}
    )
    sub.add_edge("tier3_frontier_hitl", END)

    def pm_scope_gate_node(state: WorkflowState) -> dict[str, Any]:
        l0 = store.get_node(state["layer0_node_id"])
        if not l0.pm.scope_approved:
            raise ValueError(f"PM scope gate blocked execution for {l0.node_id}")
        return {"pm_gate_log": f"Layer0-PMGate: scope_approved=True for '{l0.title}'"}

    def audit_receipt_sink_node(state: WorkflowState) -> dict[str, Any]:
        l1 = load_l1()
        sig = sign_decision_receipt_fnv1a(
            state["trace_id"],
            l1.node_id,
            l1.ba.rule_version,
            state["router_tier"],
            state["decision"],
        )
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
            fnv1a_signature=sig,
            human_approver=state.get("human_approver"),
            hitl_note=state.get("hitl_note"),
            raw_trace=state.get("raw_trace", {}),
        )
        store.add_receipt(receipt)
        return {"receipt": receipt.model_dump()}

    parent = StateGraph(WorkflowState)
    parent.add_node("layer0_pm_gate", pm_scope_gate_node)
    parent.add_node("layer1_policy_subgraph", sub.compile())
    parent.add_node("layer0_audit_sink", audit_receipt_sink_node)
    parent.add_edge(START, "layer0_pm_gate")
    parent.add_edge("layer0_pm_gate", "layer1_policy_subgraph")
    parent.add_edge("layer1_policy_subgraph", "layer0_audit_sink")
    parent.add_edge("layer0_audit_sink", END)
    return parent.compile(checkpointer=InMemorySaver())


# ==============================================================================
# FASTAPI HTTP LAYER
# ==============================================================================


class ExecuteRequest(BaseModel):
    trace_id: str
    thread_id: str
    payload: dict[str, Any]


class ResumeHITLRequest(BaseModel):
    thread_id: str
    decision: str
    reviewer: str
    reason: str


class CrystallizeRequest(BaseModel):
    historical_hitl_count: int = 2


class PatchFacetRequest(BaseModel):
    if_match_etag: str
    actor_role: EditableFacetRole
    facet_data: dict[str, Any]


class AdvanceWithActionRequest(BaseModel):
    action_id: str
    caller_role: str
    parameters: dict[str, Any] = Field(default_factory=dict)
    context: dict[str, Any] = Field(default_factory=dict)
    default_failure_policy: str | None = None
    failure_policy_overrides: dict[str, str] = Field(default_factory=dict)
    fallback_parameters: dict[str, Any] | None = None


AdvanceWithActionRequest.model_rebuild()


class AuditStepRecord(BaseModel):
    step_id: str
    node_id: str
    station: str
    actor_role: str
    what_did: str
    what_didnt: str
    why_did: str
    evidence_hash: str
    status: Literal["PASSED", "BLOCKED", "ESCALATED", "SKIPPED", "SUCCESS"] = "PASSED"
    timestamp: str
    diff_summary: dict[str, Any] | None = None


AuditStepRecord.model_rebuild()


class LogAuditStepRequest(BaseModel):
    station: str
    actor_role: str
    what_did: str
    what_didnt: str
    why_did: str
    status: Literal["PASSED", "BLOCKED", "ESCALATED", "SKIPPED", "SUCCESS"] = "PASSED"
    evidence_hash: str | None = None
    diff_summary: dict[str, Any] | None = None


LogAuditStepRequest.model_rebuild()


class SubmitRequirementRequest(BaseModel):
    title: str
    requirement_text: str
    budget_cap_usd: float = 15000.0
    kpis: list[str] | None = None
    recorded_items: list[str] | None = None
    auto_approve_pm_scope: bool = True


SubmitRequirementRequest.model_rebuild()


def _make_initial_state(trace_id: str, payload: dict[str, Any]) -> WorkflowState:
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


def _build_gap_proposals(
    node: CanonicalGraphNode,
    zen_engine: zen.ZenEngine,
) -> list[dict[str, Any]]:
    """Probe boundary vendor combinations against GoRules JDM and emit 1-line diffs."""
    if node.ba.jdm_decision_model is None:
        return []

    decision_obj = zen_engine.create_decision(json.dumps(node.ba.jdm_decision_model))
    decision_obj.validate()

    probes = [
        {"amount_usd": 2500, "vendor_verified": True, "category": "cloud_saas"},
        {"amount_usd": 15000, "vendor_verified": True, "category": "cloud_saas"},
        {"amount_usd": 48000, "vendor_verified": False, "category": "urgent_hardware_supplier"},
        {"amount_usd": 2500, "vendor_verified": False, "category": "professional_services"},
    ]

    proposals: list[dict[str, Any]] = []
    for idx, probe in enumerate(probes, start=1):
        res = decision_obj.evaluate(probe)["result"]
        if res.get("matched_tier0"):
            continue
        amt = probe["amount_usd"]
        ver_str = "true" if probe["vendor_verified"] else "false"
        cat = probe["category"]
        rule_id = f"r_gap_{node.ba.rule_version.replace('.', '_')}_{idx}"
        proposals.append(
            {
                "gap_id": f"gap_{node.node_id}_{rule_id}",
                "sample_input": probe,
                "status": "open",
                "proposed_jdm_row": {
                    "_id": rule_id,
                    "i_amt": f"<= {amt}",
                    "i_ver": ver_str,
                    "i_cat": f"'{cat}'",
                    "o_dec": "'require_slm_or_hitl_review'",
                    "o_hit": "true",
                    "o_why": f"'Gap proposal: explicit policy for verified={ver_str}, cat={cat}, amt<={amt}'",
                },
            }
        )
    return proposals


def create_app(db_path: str | Path = DEFAULT_DB_PATH) -> FastAPI:
    store = SQLiteCanonicalGraphStore(db_path)
    zen_engine = zen.ZenEngine()
    lg_app = build_langgraph_app(store, zen_engine)

    api = FastAPI(title="Unified Multi-Perspective Agentic Graph Engine", version="0.2.0")

    api.add_middleware(
        CORSMiddleware,
        allow_origins=["*"],
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )

    @api.get("/", response_class=HTMLResponse)
    @api.get("/dashboard", response_class=HTMLResponse)
    def serve_visual_dashboard() -> HTMLResponse:
        static_file = Path(__file__).resolve().parent / "static" / "dashboard.html"
        if static_file.exists():
            return HTMLResponse(content=static_file.read_text(encoding="utf-8"))
        return HTMLResponse(content="<h1>Dashboard file missing</h1>", status_code=404)

    @api.get("/strategy", response_class=HTMLResponse)
    @api.get("/competitors", response_class=HTMLResponse)
    @api.get("/strategy-dashboard", response_class=HTMLResponse)
    def serve_strategy_dashboard() -> HTMLResponse:
        static_file = Path(__file__).resolve().parent / "static" / "strategy_dashboard.html"
        if static_file.exists():
            return HTMLResponse(content=static_file.read_text(encoding="utf-8"))
        return HTMLResponse(content="<h1>Strategy Dashboard file missing</h1>", status_code=404)

    @api.get("/api/nodes")
    def get_nodes() -> list[dict[str, Any]]:
        out: list[dict[str, Any]] = []
        for n in store.list_nodes():
            d = n.model_dump()
            d["facet_etags"] = store.get_facet_etags(n.node_id)
            out.append(d)
        return out

    @api.post("/api/nodes", status_code=201)
    def create_node(node: CanonicalGraphNode) -> dict[str, Any]:
        try:
            store.get_node(node.node_id)
            raise HTTPException(
                status_code=409,
                detail=f"Node '{node.node_id}' already exists in canonical store",
            )
        except KeyError:
            pass

        new_etags = store.upsert_node(node)
        return {
            "node": store.get_node(node.node_id).model_dump(),
            "facet_etags": new_etags,
        }

    @api.post("/api/nodes/{node_id}/advance")
    def advance_node_station(node_id: str) -> dict[str, Any]:
        try:
            return _advance_node_once(store, zen_engine, node_id)
        except KeyError as exc:
            raise HTTPException(status_code=404, detail=str(exc)) from exc

    @api.post("/api/requirements/intake", status_code=201)
    def intake_user_requirement(req: RequirementIntakeRequest) -> dict[str, Any]:
        compiled_node = compile_requirement_to_node(req)
        store.upsert_node(compiled_node)
        if req.auto_advance:
            while store.get_node(compiled_node.node_id).station_status.current_station != "verified":
                _advance_node_once(store, zen_engine, compiled_node.node_id)
        final_node = store.get_node(compiled_node.node_id)
        return build_dev_handover_bundle(final_node, store)

    @api.get("/api/nodes/{node_id}/handover")
    def get_node_handover(node_id: str) -> dict[str, Any]:
        try:
            node = store.get_node(node_id)
        except KeyError as exc:
            raise HTTPException(status_code=404, detail=str(exc)) from exc
        return build_dev_handover_bundle(node, store)

    @api.get("/api/nodes/{node_id}/xstate")
    def get_node_xstate(node_id: str) -> dict[str, Any]:
        try:
            node = store.get_node(node_id)
        except KeyError as exc:
            raise HTTPException(status_code=404, detail=str(exc)) from exc

        errors = verify_ux_navigation(node.ux)
        return {
            "node_id": node_id,
            "valid": len(errors) == 0,
            "errors": errors,
            "xstate_machine": export_xstate_v6_machine(node),
        }

    # ==========================================================================
    # STATION & ROLE FAILURE CONDITIONS (CRUD)
    # ==========================================================================

    @api.get("/api/failure-conditions")
    def get_failure_conditions(
        station: StationName | None = None,
        role: str | None = None,
        is_enabled: bool | None = None,
    ) -> list[dict[str, Any]]:
        conds = store.list_failure_conditions(station=station, role=role, is_enabled=is_enabled)
        return [c.model_dump() for c in conds]

    @api.get("/api/failure-conditions/{condition_id}")
    def get_failure_condition_by_id(condition_id: str) -> dict[str, Any]:
        try:
            return store.get_failure_condition(condition_id).model_dump()
        except KeyError as exc:
            raise HTTPException(status_code=404, detail=str(exc)) from exc

    @api.post("/api/failure-conditions", status_code=201)
    def create_failure_condition(req: CreateFailureConditionRequest) -> dict[str, Any]:
        cond_id = req.condition_id or f"fc_{req.station}_{req.role}_{uuid.uuid4().hex[:6]}"
        cond = StationFailureCondition(
            condition_id=cond_id,
            station=req.station,
            role=req.role,
            name=req.name,
            description=req.description,
            operator=req.operator,
            field_path=req.field_path,
            expected_value=req.expected_value,
            error_message=req.error_message,
            severity=req.severity,
            is_enabled=req.is_enabled,
        )
        saved = store.create_failure_condition(cond)
        return saved.model_dump()

    @api.put("/api/failure-conditions/{condition_id}")
    def update_failure_condition(
        condition_id: str,
        req: UpdateFailureConditionRequest,
    ) -> dict[str, Any]:
        try:
            updates = {k: v for k, v in req.model_dump().items() if v is not None}
            updated = store.update_failure_condition(condition_id, updates)
            return updated.model_dump()
        except KeyError as exc:
            raise HTTPException(status_code=404, detail=str(exc)) from exc

    @api.delete("/api/failure-conditions/{condition_id}")
    def delete_failure_condition(condition_id: str) -> dict[str, Any]:
        try:
            store.delete_failure_condition(condition_id)
            return {"deleted": True, "condition_id": condition_id}
        except KeyError as exc:
            raise HTTPException(status_code=404, detail=str(exc)) from exc

    # ==========================================================================
    # STATION WORK HIERARCHY & CHECKLISTS (CONFIGURABLE WITH OPINIONATED DEFAULTS)
    # ==========================================================================

    @api.get("/api/stations/hierarchy")
    def get_all_station_hierarchies() -> list[dict[str, Any]]:
        return [h.model_dump() for h in store.list_all_station_hierarchies()]

    @api.get("/api/stations/{station}/hierarchy")
    def get_station_hierarchy(station: StationName) -> dict[str, Any]:
        return store.get_station_hierarchy(station).model_dump()

    @api.post("/api/stations/{station}/layers", status_code=201)
    def create_station_layer(station: StationName, req: CreateWorkLayerRequest) -> dict[str, Any]:
        layer_id = req.layer_id or f"layer_{station}_{req.layer_num}_{uuid.uuid4().hex[:6]}"
        layer = StationWorkLayer(
            layer_id=layer_id,
            station=station,
            layer_num=req.layer_num,
            name=req.name,
            description=req.description,
            role=req.role,
            checklists=[],
        )
        saved = store.create_work_layer(layer)
        return saved.model_dump()

    @api.delete("/api/stations/layers/{layer_id}")
    def delete_station_layer(layer_id: str) -> dict[str, Any]:
        try:
            store.delete_work_layer(layer_id)
            return {"deleted": True, "layer_id": layer_id}
        except KeyError as exc:
            raise HTTPException(status_code=404, detail=str(exc)) from exc

    @api.post("/api/stations/{station}/checklists", status_code=201)
    def create_station_checklist_item(station: StationName, req: CreateChecklistItemRequest) -> dict[str, Any]:
        try:
            store.get_work_layer(req.layer_id)
        except KeyError as exc:
            raise HTTPException(status_code=404, detail=f"Layer '{req.layer_id}' not found") from exc

        item_id = req.item_id or f"chk_{station}_{uuid.uuid4().hex[:6]}"
        item = StationChecklistItem(
            item_id=item_id,
            station=station,
            layer_id=req.layer_id,
            order_index=req.order_index,
            title=req.title,
            description=req.description,
            field_path=req.field_path,
            operator=req.operator,
            expected_value=req.expected_value,
            is_mandatory=req.is_mandatory,
            role=req.role,
        )
        saved = store.create_checklist_item(item)
        return saved.model_dump()

    @api.put("/api/stations/checklists/{item_id}")
    def update_station_checklist_item(
        item_id: str,
        req: UpdateChecklistItemRequest,
    ) -> dict[str, Any]:
        try:
            updates = {k: v for k, v in req.model_dump().items() if v is not None}
            updated = store.update_checklist_item(item_id, updates)
            return updated.model_dump()
        except KeyError as exc:
            raise HTTPException(status_code=404, detail=str(exc)) from exc

    @api.delete("/api/stations/checklists/{item_id}")
    def delete_station_checklist_item(item_id: str) -> dict[str, Any]:
        try:
            store.delete_checklist_item(item_id)
            return {"deleted": True, "item_id": item_id}
        except KeyError as exc:
            raise HTTPException(status_code=404, detail=str(exc)) from exc

    @api.post("/api/nodes/{node_id}/evaluate-checklist")
    def evaluate_node_checklist(node_id: str) -> dict[str, Any]:
        try:
            node = store.get_node(node_id)
        except KeyError as exc:
            raise HTTPException(status_code=404, detail=str(exc)) from exc

        station = node.station_status.current_station
        active_conditions = store.list_failure_conditions(station=station, is_enabled=True)
        station_hierarchy = store.get_station_hierarchy(station)
        receipt = evaluate_station_gate(
            node, zen_engine, failure_conditions=active_conditions, work_hierarchy=station_hierarchy
        )
        return receipt.model_dump()

    @api.get("/api/nodes/{node_id}/versions")
    def get_node_versions(node_id: str) -> list[dict[str, Any]]:
        try:
            return store.list_node_versions(node_id)
        except KeyError as exc:
            raise HTTPException(status_code=404, detail=str(exc)) from exc

    @api.patch("/api/nodes/{node_id}/facet/{role}")
    def patch_node_facet(
        node_id: str,
        role: EditableFacetRole,
        req: PatchFacetRequest,
    ) -> dict[str, Any]:
        if req.actor_role != role:
            raise HTTPException(
                status_code=403,
                detail=f"RBAC denied: actor_role '{req.actor_role}' cannot mutate '{role}' facet",
            )
        try:
            node = store.get_node(node_id)
            etags = store.get_facet_etags(node_id)
        except KeyError as exc:
            raise HTTPException(status_code=404, detail=str(exc)) from exc

        if req.if_match_etag != etags[role]:
            raise HTTPException(
                status_code=409,
                detail=f"ETag mismatch for '{role}': expected '{etags[role]}', got '{req.if_match_etag}'",
            )

        try:
            model_cls = FACET_MODEL_MAP[role]
            validated_facet = model_cls.model_validate(req.facet_data)
        except ValidationError as exc:
            raise HTTPException(status_code=422, detail=exc.errors()) from exc

        updated_node = node.model_copy(update={role: validated_facet})
        new_etags = store.upsert_node(updated_node)
        return {
            "node_id": node_id,
            "updated_role": role,
            "facet_etags": new_etags,
            "node": store.get_node(node_id).model_dump(),
        }

    @api.get("/api/perspectives/{role}")
    def get_perspective(role: RoleLens) -> list[dict[str, Any]]:
        return store.project_role(role)

    @api.get("/api/graph/edges")
    def get_graph_edges() -> list[dict[str, Any]]:
        return store.list_edges()

    @api.get("/api/canvas/xyflow")
    def get_xyflow_canvas() -> dict[str, Any]:
        return store.project_xyflow()

    @api.get("/api/analytics/duckdb")
    def get_duckdb_analytics() -> dict[str, Any]:
        def _run_queries(con: duckdb.DuckDBPyConnection) -> dict[str, Any]:
            tier_rows = con.execute(
                """
                SELECT
                    router_tier,
                    COUNT(*)::BIGINT AS execution_count,
                    ROUND(SUM(estimated_cost_usd), 6) AS total_cost_usd,
                    ROUND(AVG(latency_ms), 2) AS avg_latency_ms
                FROM spine.decision_receipts
                GROUP BY router_tier
                ORDER BY router_tier
                """
            ).fetchall()
            edge_rows = con.execute(
                """
                SELECT edge_type, COUNT(*)::BIGINT AS edge_count
                FROM spine.canonical_edges
                GROUP BY edge_type
                ORDER BY edge_type
                """
            ).fetchall()
            cryst_rows = con.execute(
                """
                SELECT executed_node_id, decision, COUNT(*)::BIGINT AS hitl_count
                FROM spine.decision_receipts
                WHERE router_tier = 'tier3_frontier_hitl'
                GROUP BY executed_node_id, decision
                ORDER BY hitl_count DESC
                """
            ).fetchall()
            return {
                "engine": f"duckdb-{duckdb.__version__}-sqlite_scanner",
                "tier_breakdown": [
                    {
                        "router_tier": r[0],
                        "execution_count": int(r[1]),
                        "total_cost_usd": float(r[2]),
                        "avg_latency_ms": float(r[3]),
                    }
                    for r in tier_rows
                ],
                "edge_counts_by_type": [
                    {"edge_type": r[0], "edge_count": int(r[1])} for r in edge_rows
                ],
                "crystallization_candidates": [
                    {
                        "executed_node_id": r[0],
                        "decision": r[1],
                        "hitl_count": int(r[2]),
                    }
                    for r in cryst_rows
                ],
            }

        return query_via_attached_duckdb(store.db_path, _run_queries)

    @api.post("/api/nodes/{node_id}/detect-gaps")
    def detect_jdm_gaps(node_id: str) -> dict[str, Any]:
        try:
            node = store.get_node(node_id)
        except KeyError as exc:
            raise HTTPException(status_code=404, detail=str(exc)) from exc

        proposals = _build_gap_proposals(node, zen_engine)
        store.replace_open_spec_gaps(node_id, node.ba.rule_version, proposals)
        return {
            "node_id": node_id,
            "ba_rule_version": node.ba.rule_version,
            "gaps_found": len(proposals),
            "proposals": proposals,
        }

    @api.post("/api/execute")
    def execute_workflow(req: ExecuteRequest) -> dict[str, Any]:
        result = lg_app.invoke(
            _make_initial_state(req.trace_id, req.payload),
            config={"configurable": {"thread_id": req.thread_id}},
        )
        interrupts = result.get("__interrupt__")
        if interrupts:
            return {
                "status": "paused_hitl",
                "thread_id": req.thread_id,
                "interrupt": interrupts[0].value,
            }
        return {
            "status": "completed",
            "thread_id": req.thread_id,
            "stripped_fields": result["stripped_fields"],
            "logs": [result["pm_gate_log"], *result["tier_logs"]],
            "receipt": result["receipt"],
        }

    @api.post("/api/hitl/resume")
    def resume_hitl(req: ResumeHITLRequest) -> dict[str, Any]:
        result = lg_app.invoke(
            Command(
                resume={
                    "decision": req.decision,
                    "reviewer": req.reviewer,
                    "reason": req.reason,
                }
            ),
            config={"configurable": {"thread_id": req.thread_id}},
        )
        return {
            "status": "completed",
            "thread_id": req.thread_id,
            "logs": [result["pm_gate_log"], *result["tier_logs"]],
            "receipt": result["receipt"],
        }

    @api.post("/api/crystallize/{node_id}")
    def crystallize_node(node_id: str, req: CrystallizeRequest) -> dict[str, Any]:
        try:
            node = store.get_node(node_id)
        except KeyError as exc:
            raise HTTPException(status_code=404, detail=str(exc)) from exc

        def _fetch_tier3(con: duckdb.DuckDBPyConnection) -> list[tuple[str, str]]:
            return con.execute(
                """
                SELECT receipt_id, decision
                FROM spine.decision_receipts
                WHERE executed_node_id = ? AND router_tier = 'tier3_frontier_hitl'
                ORDER BY timestamp_utc ASC
                """,
                [node_id],
            ).fetchall()

        duckdb_tier3_rows = query_via_attached_duckdb(store.db_path, _fetch_tier3)
        tier3_receipt_ids = [r[0] for r in duckdb_tier3_rows]
        total_occurrences = req.historical_hitl_count + len(tier3_receipt_ids)

        if total_occurrences < 3 or node.ba.jdm_decision_model is None:
            return {"crystallized": False, "occurrences": total_occurrences}

        updated_jdm = copy.deepcopy(node.ba.jdm_decision_model)
        dt_node = next(n for n in updated_jdm["nodes"] if n["type"] == "decisionTableNode")
        added_rule_id = "r_crystallized_urgent_hardware"
        new_rule = {
            "_id": added_rule_id,
            "i_amt": "<= 50000",
            "i_ver": "false",
            "i_cat": "'urgent_hardware_supplier'",
            "o_dec": "'conditional_approve_14d_tax_cure'",
            "o_hit": "true",
            "o_why": (
                f"'Crystallized from {total_occurrences} identical PM/BA HITL approvals -> "
                "Tier-0 rule (14-day tax cure SLA)'"
            ),
        }
        dt_node["content"]["rules"].insert(-1, new_rule)
        zen_engine.create_decision(json.dumps(updated_jdm)).validate()

        node.ba.jdm_decision_model = updated_jdm
        node.ba.rule_version = "v1.1.0-crystallized"
        store.upsert_node(node)

        source_ref = tier3_receipt_ids[0] if tier3_receipt_ids else f"cluster:{node_id}"
        store.add_crystallization_edge(
            source_id=source_ref,
            target_node_id=node_id,
            metadata={
                "added_rule_id": added_rule_id,
                "new_rule_version": node.ba.rule_version,
                "tier3_receipt_ids": tier3_receipt_ids,
                "pattern_occurrences": total_occurrences,
            },
        )

        return {
            "crystallized": True,
            "node_id": node_id,
            "new_rule_version": node.ba.rule_version,
            "added_rule_id": added_rule_id,
            "pattern_occurrences": total_occurrences,
            "duckdb_tier3_receipt_ids": tier3_receipt_ids,
        }

    # ==========================================================================
    # INDUSTRIAL ACTION TYPE & SDD EARS ENDPOINTS
    # ==========================================================================
    action_engine = ActionTypeEngine(db_path=db_path)

    @api.post("/api/action-types")
    def register_action_type(contract: ActionTypeContract) -> dict[str, Any]:
        action_engine.register_action(contract)
        return {
            "status": "registered",
            "action_id": contract.action_id,
            "station_id": contract.station_id,
            "version": contract.version,
        }

    @api.get("/api/action-types/{action_id}")
    def get_action_type(action_id: str) -> dict[str, Any]:
        contract = action_engine.get_action(action_id)
        if not contract:
            raise HTTPException(status_code=404, detail=f"ActionType '{action_id}' not found.")
        return contract.model_dump()

    @api.post("/api/action-types/{action_id}/execute")
    def execute_action_type(action_id: str, req: ActionExecutionRequest) -> ActionExecutionResult:
        if req.action_id != action_id:
            req.action_id = action_id
        return action_engine.execute_action(req)

    @api.post("/api/sdd/parse-ears")
    def parse_sdd_ears(req: SDDParseRequest) -> dict[str, Any]:
        return EARSParser.compile_sdd_bundle(req.markdown_content).model_dump()

    @api.post("/api/nodes/{node_id}/sdd/ingest-ears")
    def ingest_node_ears(node_id: str, req: SDDParseRequest) -> dict[str, Any]:
        try:
            node = store.get_node(node_id)
        except KeyError as exc:
            raise HTTPException(status_code=404, detail=str(exc)) from exc

        bundle = EARSParser.compile_sdd_bundle(req.markdown_content)
        updated_clauses = [r.raw_text for r in bundle.requirements]
        updated_criteria = [f"[{r.req_id}] {r.system_response}" for r in bundle.requirements]
        updated_node = node.model_copy(
            update={
                "ba": node.ba.model_copy(update={
                    "spec_clauses": updated_clauses,
                    "acceptance_criteria": updated_criteria,
                }),
            }
        )
        store.upsert_node(updated_node)
        return {
            "node_id": node_id,
            "bundle": bundle.model_dump(),
            "updated_node": updated_node.model_dump(),
        }

    @api.post("/api/nodes/{node_id}/station/advance-with-action")
    def advance_node_station_with_action(node_id: str, req: AdvanceWithActionRequest) -> dict[str, Any]:
        try:
            node = store.get_node(node_id)
        except KeyError as exc:
            raise HTTPException(status_code=404, detail=str(exc)) from exc

        exec_req = ActionExecutionRequest(
            action_id=req.action_id,
            caller_role=req.caller_role,
            parameters=req.parameters,
            context={**req.context, "node_id": node_id, "current_station": node.station_status.current_station},
            default_failure_policy=req.default_failure_policy,
            failure_policy_overrides=req.failure_policy_overrides,
            fallback_parameters=req.fallback_parameters,
        )
        action_res = action_engine.execute_action(exec_req)

        if action_res.status == "PRECONDITION_FAILED":
            now_iso = datetime.now(timezone.utc).isoformat()
            store.log_transparency_step(AuditStepRecord(
                step_id=f"step_{int(time.time()*1000)}_{action_res.evidence_hash[:6]}",
                node_id=node_id,
                station=node.station_status.current_station,
                actor_role=req.caller_role,
                what_did=f"Attempted action '{req.action_id}'. Precondition evaluation failed.",
                what_didnt="Did not advance station or mutate persistent node facets.",
                why_did=action_res.error_message or "Precondition failure per policy ABORT.",
                evidence_hash=action_res.evidence_hash,
                status="BLOCKED",
                timestamp=now_iso,
                diff_summary={"action_id": req.action_id, "error": action_res.error_message}
            ))
            raise HTTPException(status_code=422, detail={
                "error": "ActionType Precondition Abort",
                "action_result": action_res.model_dump(),
            })
        elif action_res.status == "ESCALATED_TO_HUMAN":
            now_iso = datetime.now(timezone.utc).isoformat()
            store.log_transparency_step(AuditStepRecord(
                step_id=f"step_{int(time.time()*1000)}_{action_res.evidence_hash[:6]}",
                node_id=node_id,
                station=node.station_status.current_station,
                actor_role=req.caller_role,
                what_did=f"Executed action '{req.action_id}'. Triggered human review escalation ticket.",
                what_didnt="Did not automatically advance station; did not drop the task.",
                why_did=f"Precondition failed and policy ESCALATE_TO_HUMAN routed to role '{action_res.escalation_details.get('required_role', 'LeadArchitect')}'.",
                evidence_hash=action_res.evidence_hash,
                status="ESCALATED",
                timestamp=now_iso,
                diff_summary=action_res.escalation_details
            ))
            return {
                "advanced": False,
                "status": "ESCALATED_TO_HUMAN",
                "escalation": action_res.escalation_details,
                "action_result": action_res.model_dump(),
                "node": node.model_dump(),
            }
        elif action_res.status in ("VALIDATION_FAILED", "GATE_FAILED", "ERROR"):
            raise HTTPException(status_code=422, detail={
                "error": f"Action execution failed: {action_res.status}",
                "action_result": action_res.model_dump(),
            })

        # Log successful action transparency record
        now_iso = datetime.now(timezone.utc).isoformat()
        store.log_transparency_step(AuditStepRecord(
            step_id=f"step_{int(time.time()*1000)}_{action_res.evidence_hash[:6]}",
            node_id=node_id,
            station=node.station_status.current_station,
            actor_role=req.caller_role,
            what_did=f"Executed action '{req.action_id}' successfully with parameters {list(req.parameters.keys())}.",
            what_didnt="Did not violate any role boundaries or verification gates.",
            why_did=f"Satisfied action preconditions and authorization rules for role '{req.caller_role}'.",
            evidence_hash=action_res.evidence_hash,
            status="SUCCESS",
            timestamp=now_iso,
            diff_summary={"output": action_res.output, "action_id": req.action_id}
        ))

        advance_res = _advance_node_once(store, zen_engine, node_id)
        return {
            "advanced": True,
            "status": action_res.status,
            "action_result": action_res.model_dump(),
            "advance_result": advance_res,
        }

    @api.post("/api/nodes/{node_id}/transparency/log-step")
    def log_transparency_step_endpoint(node_id: str, req: LogAuditStepRequest) -> dict[str, Any]:
        try:
            node = store.get_node(node_id)
        except KeyError as exc:
            raise HTTPException(status_code=404, detail=str(exc)) from exc

        now_iso = datetime.now(timezone.utc).isoformat()
        t_hash = req.evidence_hash or hashlib.sha256(f"{node_id}:{req.station}:{req.what_did}:{now_iso}".encode()).hexdigest()
        record = AuditStepRecord(
            step_id=f"step_{int(time.time()*1000)}_{t_hash[:6]}",
            node_id=node_id,
            station=req.station,
            actor_role=req.actor_role,
            what_did=req.what_did,
            what_didnt=req.what_didnt,
            why_did=req.why_did,
            evidence_hash=t_hash,
            status=req.status,
            timestamp=now_iso,
            diff_summary=req.diff_summary,
        )
        saved = store.log_transparency_step(record)
        return saved.model_dump()

    @api.get("/api/nodes/{node_id}/transparency-trail")
    def get_transparency_trail_endpoint(node_id: str) -> dict[str, Any]:
        try:
            store.get_node(node_id)
        except KeyError as exc:
            raise HTTPException(status_code=404, detail=str(exc)) from exc
        records = store.list_transparency_steps(node_id)
        return {
            "node_id": node_id,
            "total_steps": len(records),
            "steps": [r.model_dump() for r in records],
        }

    @api.get("/api/nodes/{node_id}/evidence-receipts")
    def get_node_evidence_receipts(node_id: str) -> dict[str, Any]:
        try:
            node = store.get_node(node_id)
        except KeyError as exc:
            raise HTTPException(status_code=404, detail=str(exc)) from exc

        with sqlite3.connect(db_path) as conn:
            conn.row_factory = sqlite3.Row
            rows = conn.execute(
                "SELECT * FROM action_executions WHERE context LIKE ? ORDER BY timestamp DESC",
                (f"%{node_id}%",)
            ).fetchall()
            action_receipts = [dict(r) for r in rows]

        return {
            "node_id": node_id,
            "current_station": node.station_status.current_station,
            "gate_history": [g.model_dump() for g in node.station_status.gate_history],
            "action_receipts": action_receipts,
            "total_receipts": len(node.station_status.gate_history) + len(action_receipts),
        }

    @api.get("/api/stations/{station}/role-pack")
    def get_station_role_pack_endpoint(station: str) -> dict[str, Any]:
        try:
            pack = get_station_role_pack(station)
            return pack.model_dump()
        except KeyError as exc:
            raise HTTPException(status_code=404, detail=str(exc)) from exc

    @api.get("/api/nodes/{node_id}/audit-view")
    def get_node_audit_view(node_id: str) -> dict[str, Any]:
        try:
            node = store.get_node(node_id)
        except KeyError as exc:
            raise HTTPException(status_code=404, detail=str(exc)) from exc

        curr_station = node.station_status.current_station
        role_pack = get_station_role_pack(curr_station).model_dump()

        with sqlite3.connect(db_path) as conn:
            conn.row_factory = sqlite3.Row
            exec_rows = conn.execute(
                "SELECT * FROM action_executions WHERE context LIKE ? OR request_id LIKE ? ORDER BY timestamp DESC",
                (f"%{node_id}%", f"%{node_id}%")
            ).fetchall()
            action_receipts = [dict(r) for r in exec_rows]

            precond_rows = conn.execute(
                "SELECT * FROM precondition_logs ORDER BY timestamp DESC LIMIT 50"
            ).fetchall()
            precond_logs = [dict(r) for r in precond_rows]

        checklist_evaluations = []
        for req in role_pack.get("checklists", []):
            field_path = req["target_field"]
            val = None
            try:
                parts = field_path.split(".")
                curr_val = node.model_dump()
                for p in parts:
                    if curr_val is not None and isinstance(curr_val, dict):
                        curr_val = curr_val.get(p)
                    else:
                        curr_val = None
                val = curr_val
            except Exception:
                val = None

            passed = False
            comp = req["comparator"]
            if comp == "non_empty":
                passed = bool(val)
            elif comp == "gte":
                if isinstance(val, (int, float)):
                    passed = val >= req["expected_value"]
                elif isinstance(val, (list, dict, str)):
                    passed = len(val) >= req["expected_value"]
            elif comp == "boolean_true":
                passed = (val is True)
            elif comp == "equals":
                passed = (val == req["expected_value"])

            checklist_evaluations.append({
                "item_id": req["item_id"],
                "name": req["name"],
                "description": req["description"],
                "target_field": field_path,
                "current_value": val,
                "comparator": comp,
                "expected_value": req.get("expected_value"),
                "passed": passed,
                "mandatory": req.get("mandatory", True),
            })

        audit_chain = [r["evidence_hash"] for r in action_receipts if r.get("evidence_hash")]
        for g in node.station_status.gate_history:
            if hasattr(g, "receipt_id") and getattr(g, "receipt_id"):
                audit_chain.append(g.receipt_id)

        return {
            "node_id": node.node_id,
            "display_name": getattr(node, "title", node.node_id),
            "current_station": curr_station,
            "station_order": ["pm", "ba", "architect", "ux", "runtime", "verified"],
            "gate_history": [g.model_dump() for g in node.station_status.gate_history],
            "active_role_pack": role_pack,
            "checklist_evaluations": checklist_evaluations,
            "action_receipts": action_receipts,
            "precondition_logs": precond_logs,
            "cryptographic_audit_chain": audit_chain,
            "transparency_trail": [r.model_dump() for r in store.list_transparency_steps(node_id)],
            "sdd_summary": {
                "spec_clauses": getattr(node.ba, "spec_clauses", []),
                "acceptance_criteria": getattr(node.ba, "acceptance_criteria", []),
                "dependencies": getattr(node.projm, "dependencies", []),
            },
            "rework_context": sovereign_engine._active_rework_contexts.get(node_id),
        }

    @api.post("/api/requirements/submit", status_code=201)
    def submit_requirement_endpoint(req: SubmitRequirementRequest) -> dict[str, Any]:
        items = extract_recorded_items(req.requirement_text, req.recorded_items)
        node_id = f"node_req_{fnv1a64_digest(req.title + req.requirement_text)[-8:]}"
        intake_req = RequirementIntakeRequest(
            requirement_text=req.requirement_text,
            recorded_items=items,
            node_id=node_id,
            budget_cap_usd=req.budget_cap_usd,
            auto_advance=False,
        )
        compiled = compile_requirement_to_node(intake_req)
        kpis = req.kpis or [
            "100% EARS syntax compliance",
            "Deterministic Poka-Yoke gate pass rate = 1.0",
            "Complete SHA-256 cryptographic provenance chain",
        ]
        compiled_with_meta = compiled.model_copy(update={
            "title": req.title,
            "pm": compiled.pm.model_copy(update={
                "budget_cap_usd": req.budget_cap_usd,
                "kpis": kpis,
                "scope_approved": req.auto_approve_pm_scope,
                "raw_requirement": req.requirement_text,
            }),
            "station_status": StationStatus(current_station="pm", gate_history=[]),
        })
        store.upsert_node(compiled_with_meta)

        # Pre-register Station 1 action contract
        action_contract_pm = ActionTypeContract(
            action_id="placid.pm.approve_charter",
            station_id=1,
            version="1.0.0",
            allowed_roles=["LeadArchitect", "PMAgent", "pm"],
            description="Validates project budget cap and approves project charter.",
            parameters=[{"name": "charter_title", "type": "string", "required": True}],
            preconditions=[{
                "rule_id": "r_budget_check",
                "expression": "context.get('budget_cap_usd', 0) >= 100.0",
                "failure_behavior": "ABORT"
            }],
        )
        action_engine.register_action(action_contract_pm)

        now_iso = datetime.now(timezone.utc).isoformat()
        t_hash = hashlib.sha256(f"{node_id}:pm:INTAKE:{now_iso}".encode()).hexdigest()
        store.log_transparency_step(AuditStepRecord(
            step_id=f"step_{int(time.time()*1000)}_{t_hash[:6]}",
            node_id=node_id,
            station="pm",
            actor_role="pm",
            what_did=f"Product Manager ingested user requirement '{req.title}' with budget cap ${req.budget_cap_usd:,.2f} USD and {len(kpis)} KPIs.",
            what_didnt="Did not bypass PM charter verification or dispatch directly to development.",
            why_did="PM First Principle: Economic Feasibility and Problem Framing before code generation.",
            evidence_hash=t_hash,
            status="PASSED",
            timestamp=now_iso,
            diff_summary={"title": req.title, "budget_cap_usd": req.budget_cap_usd, "kpis": kpis}
        ))
        return {
            "node_id": node_id,
            "current_station": "pm",
            "node": store.get_node(node_id).model_dump(),
            "status": "INTAKE_SUCCESS"
        }

    sovereign_engine = SovereignFactoryEngine(store, action_engine)

    @api.post("/api/nodes/{node_id}/orchestrate-step")
    def orchestrate_node_station_step(
        node_id: str,
        defect: str | None = None,
        req: dict[str, Any] | None = None,
    ) -> dict[str, Any]:
        try:
            simulated = defect or (req.get("simulated_defect") if req else None)
            return sovereign_engine.execute_role_step(node_id, simulated_defect=simulated)
        except KeyError as exc:
            raise HTTPException(status_code=404, detail=str(exc)) from exc

    @api.post("/api/nodes/{node_id}/conveyor/reset")
    def reset_node_conveyor(node_id: str) -> dict[str, Any]:
        try:
            node = store.get_node(node_id)
        except KeyError as exc:
            raise HTTPException(status_code=404, detail=str(exc)) from exc

        reset_node = node.model_copy(update={
            "station_status": StationStatus(
                current_station="pm",
                gate_history=[]
            )
        })
        store.upsert_node(reset_node)
        now_iso = datetime.now(timezone.utc).isoformat()
        t_hash = hashlib.sha256(f"{node_id}:RESET:{now_iso}".encode()).hexdigest()
        store.log_transparency_step(AuditStepRecord(
            step_id=f"step_{int(time.time()*1000)}_{t_hash[:6]}",
            node_id=node_id,
            station="pm",
            actor_role="pm",
            what_did=f"Reset conveyor state for node '{node_id}' back to Station 1 (PM Intake).",
            what_didnt="Did not delete feature specification or audit history.",
            why_did="Operator initiated conveyor replay / interactive live test.",
            evidence_hash=t_hash,
            status="PASSED",
            timestamp=now_iso,
            diff_summary={"reset_to": "pm"}
        ))
        return {
            "node_id": node_id,
            "current_station": "pm",
            "status": "RESET_SUCCESS"
        }

    @api.get("/audit-workspace", response_class=HTMLResponse)
    def serve_audit_workspace() -> HTMLResponse:
        static_file = Path(__file__).resolve().parent / "static" / "audit_workspace.html"
        if not static_file.exists():
            return HTMLResponse("<h2>Audit Workspace HTML not found</h2>", status_code=404)
        return HTMLResponse(static_file.read_text(encoding="utf-8"))

    return api


app = create_app()
