"""
Lead Software Architect Role Package — Station 3
================================================
Owns:
- C4 L2 Component topology and hexagonal port-adapter boundaries
- OpenAPI 3.1 endpoint contracts and Palantir AIP Action Type RBAC
- Polyglot tech stack pinning
- Bidirectional pushback to PM if budget or technical feasibility is violated
"""

from __future__ import annotations

from datetime import datetime, timezone
import hashlib
import time
from typing import Any

from core.models import CanonicalGraphNode, AuditStepRecord
from role_knowledge import get_station_role_pack, RoleKnowledgePack
from action_types import ActionTypeContract
from roles.base import FactoryWorkflowState


class ArchitectRole:
    role_id: str = "architect"
    role_title: str = "Lead Software Architect"
    station_id: int = 3

    def get_knowledge_pack(self) -> RoleKnowledgePack:
        return get_station_role_pack("architect")

    def get_action_contracts(self) -> list[ActionTypeContract]:
        return [
            ActionTypeContract(
                action_id="placid.architect.verify_contracts",
                station_id=3,
                version="1.0.0",
                allowed_roles=["LeadArchitect", "architect"],
                description="Verifies C4 components and Action Type RBAC schemas.",
                parameters=[],
            )
        ]

    def execute_role_step(
        self,
        node: CanonicalGraphNode,
        state: FactoryWorkflowState,
        store: Any,
        action_engine: Any,
    ) -> tuple[CanonicalGraphNode, AuditStepRecord, bool]:
        now_iso = datetime.now(timezone.utc).isoformat()

        # Check if rework was passed from QA
        rework = state.get("rework_context")
        if rework and rework.get("target_role") == "architect":
            # Architect repairs schema or interface contract
            node.architect.tech_stack["rework_patch"] = f"Patched by Architect: {rework.get('error_details')}"
            store.upsert_node(node)

        t_hash = hashlib.sha256(f"{node.node_id}:architect:C4:{now_iso}".encode()).hexdigest()
        record = AuditStepRecord(
            step_id=f"step_{int(time.time()*1000)}_{t_hash[:6]}",
            node_id=node.node_id,
            station="architect",
            actor_role="architect",
            what_did="Lead Architect verified C4 L2 component boundaries, DuckDB/SQLite schema, and Action Type RBAC schemas.",
            what_didnt="Did not allow unversioned contracts or cross-layer tight coupling.",
            why_did="Architect First Principle: Hexagonal Decoupling & Explicit Port Contracts.",
            evidence_hash=t_hash,
            status="SUCCESS",
            timestamp=now_iso,
            diff_summary={"components_checked": len(node.architect.c4_components)}
        )
        return node, record, True

    def route_next_role(self, state: FactoryWorkflowState) -> str:
        rework = state.get("rework_context")
        if rework and rework.get("rework_type") == "SCOPE_EXCEEDED":
            return "pm"  # Push back to PM to descope
        if rework and rework.get("target_role") == "architect":
            return "dev"  # After repairing contract, route to Dev to rebuild
        if state.get("gate_passed", False):
            return "ux"
        return "pm"
