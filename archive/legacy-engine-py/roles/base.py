"""
Role Protocol & Factory State Definition
=======================================
Defines the abstract interface for modular roles in Placid, along with
the strongly-typed FactoryWorkflowState used by LangGraph.
"""

from __future__ import annotations

from typing import Any, Protocol, TypedDict, runtime_checkable
from pydantic import BaseModel, Field

from core.models import CanonicalGraphNode, AuditStepRecord
from role_knowledge import RoleKnowledgePack
from action_types import ActionTypeContract


class ReworkContext(BaseModel):
    """Contextual metadata injected when a role routes backward (e.g., QA -> Dev)."""
    source_role: str
    target_role: str
    rework_type: str  # "CODE_DEFECT", "CONTRACT_FLAW", "SCOPE_EXCEEDED"
    error_details: list[str] = Field(default_factory=list)
    loop_count: int = 1
    timestamp_utc: str = ""


class FactoryWorkflowState(TypedDict, total=False):
    """Sovereign LangGraph state representing the node flowing through roles."""
    node_id: str
    active_role: str
    previous_role: str
    node_snapshot: dict[str, Any]
    rework_context: dict[str, Any] | None
    execution_history: list[str]
    tripartite_trail: list[dict[str, Any]]
    gate_passed: bool
    is_completed: bool
    error: str | None


@runtime_checkable
class RoleProtocol(Protocol):
    """Protocol enforced on every modular role package."""

    role_id: str
    role_title: str
    station_id: int

    def get_knowledge_pack(self) -> RoleKnowledgePack:
        """Return the role's first principles, mental models, negative guardrails, and checklists."""
        ...

    def get_action_contracts(self) -> list[ActionTypeContract]:
        """Return the role's allowed Palantir AIP Action Type contracts."""
        ...

    def execute_role_step(
        self,
        node: CanonicalGraphNode,
        state: FactoryWorkflowState,
        store: Any,
        action_engine: Any,
    ) -> tuple[CanonicalGraphNode, AuditStepRecord, bool]:
        """
        Execute authentic work for this role:
        Returns (updated_node, tripartite_audit_record, gate_passed).
        """
        ...

    def route_next_role(self, state: FactoryWorkflowState) -> str:
        """
        Policy-driven router for this role:
        Returns the next role name, or a backward rework target.
        """
        ...
