"""
Canonical Domain Schemas & Models
================================
Defines strongly-typed Pydantic contracts for Placid's canonical graph:
1. 6-Perspective Node Models (PM, BA, ProjM, Architect, UX, QA)
2. Station Status, Receipts, AuditStepRecord
3. Poka-Yoke Failure Conditions & Work Layer Checklists
4. Intake & Orchestration Request Contracts
"""

from __future__ import annotations

from datetime import datetime, timezone
from typing import Annotated, Any, Literal, TypeVar
from pydantic import BaseModel, Field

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


def fnv1a64_digest(text: str) -> str:
    """64-bit FNV-1a digest matching `crates/core-rust`."""
    fnv_offset_basis = 0xCBF29CE484222325
    fnv_prime = 0x100000001B3
    h = fnv_offset_basis
    for byte in text.encode("utf-8"):
        h ^= byte
        h = (h * fnv_prime) & 0xFFFFFFFFFFFFFFFF
    return f"{h:016x}"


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
    layer_depth: Literal[0, 1, 2] = 1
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


class LogAuditStepRequest(BaseModel):
    station: str
    actor_role: str
    what_did: str
    what_didnt: str
    why_did: str
    status: Literal["PASSED", "BLOCKED", "ESCALATED", "SKIPPED", "SUCCESS"] = "PASSED"
    evidence_hash: str | None = None
    diff_summary: dict[str, Any] | None = None


class AdvanceWithActionRequest(BaseModel):
    action_id: str
    caller_role: str
    parameters: dict[str, Any] = Field(default_factory=dict)
    context: dict[str, Any] = Field(default_factory=dict)
    default_failure_policy: str | None = None
    failure_policy_overrides: dict[str, str] = Field(default_factory=dict)
    fallback_parameters: dict[str, Any] | None = None


class RequirementIntakeRequest(BaseModel):
    requirement_text: str
    recorded_items: list[str] | None = None
    node_id: str | None = None
    parent_node_id: str | None = "node_l0_vendor_onboarding"
    budget_cap_usd: float = 250.0
    auto_advance: bool = True


class SubmitRequirementRequest(BaseModel):
    title: str
    requirement_text: str
    budget_cap_usd: float = 15000.0
    kpis: list[str] | None = None
    recorded_items: list[str] | None = None
    auto_approve_pm_scope: bool = True


AuditStepRecord.model_rebuild()
LogAuditStepRequest.model_rebuild()
AdvanceWithActionRequest.model_rebuild()
RequirementIntakeRequest.model_rebuild()
SubmitRequirementRequest.model_rebuild()
CanonicalGraphNode.model_rebuild()
