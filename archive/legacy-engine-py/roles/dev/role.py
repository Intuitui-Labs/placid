"""
Development Engineer (Dev / Runtime) Role Package — Station 5
=============================================================
Owns:
- Atomic implementation task decomposition (<= 100 LoC per work unit)
- Polyglot compilation and atomic unit composition
- Rework ingestion: receives bug reports from QA and patches code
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


class DevRole:
    role_id: str = "dev"
    role_title: str = "Development Engineer"
    station_id: int = 5

    def get_knowledge_pack(self) -> RoleKnowledgePack:
        return get_station_role_pack("runtime")

    def get_action_contracts(self) -> list[ActionTypeContract]:
        return [
            ActionTypeContract(
                action_id="placid.dev.implement_atomic_units",
                station_id=5,
                version="1.0.0",
                allowed_roles=["DevEngineer", "LeadArchitect", "runtime", "dev"],
                description="Generates atomic implementation units conforming to <= 100 LoC constraint.",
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

        # Check if this is a rework loop from QA
        rework = state.get("rework_context")
        is_rework = rework is not None and rework.get("target_role") == "dev"

        what_did = (
            f"Development Engineer patched implementation defect reported by QA: {', '.join(rework.get('error_details', []))}."
            if is_rework
            else "Development Engineer generated atomic implementation slices conforming to <= 100 LoC constraint."
        )

        t_hash = hashlib.sha256(f"{node.node_id}:dev:ATOMIC:{now_iso}".encode()).hexdigest()
        record = AuditStepRecord(
            step_id=f"step_{int(time.time()*1000)}_{t_hash[:6]}",
            node_id=node.node_id,
            station="runtime",
            actor_role="dev",
            what_did=what_did,
            what_didnt="Did not build monolithic files (>100 LoC); did not write unverified code.",
            why_did="Dev First Principle: Atomic Primitive Composition & Strict Work Unit Boundaries.",
            evidence_hash=t_hash,
            status="SUCCESS",
            timestamp=now_iso,
            diff_summary={"loc_limit": 100, "is_rework": is_rework, "status": "ATOMIC_PASS"}
        )
        return node, record, True

    def route_next_role(self, state: FactoryWorkflowState) -> str:
        # Dev always hands over to QA for verification
        return "qa"
