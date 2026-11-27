"""
Product Manager (PM) Role Package — Station 1
=============================================
Owns:
- Human requirement intake & problem framing
- Economic feasibility, budget ceiling allocation ($ USD), and KPI definitions
- Scope boundaries and charter approval action (placid.pm.approve_charter)
"""

from __future__ import annotations

from datetime import datetime, timezone
import hashlib
import time
from typing import Any

from core.models import CanonicalGraphNode, AuditStepRecord
from role_knowledge import get_station_role_pack, RoleKnowledgePack
from action_types import ActionTypeContract, ActionExecutionRequest, PreconditionFailurePolicy
from roles.base import FactoryWorkflowState


class PMRole:
    role_id: str = "pm"
    role_title: str = "Product Manager"
    station_id: int = 1

    def get_knowledge_pack(self) -> RoleKnowledgePack:
        return get_station_role_pack("pm")

    def get_action_contracts(self) -> list[ActionTypeContract]:
        return [
            ActionTypeContract(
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
        ]

    def execute_role_step(
        self,
        node: CanonicalGraphNode,
        state: FactoryWorkflowState,
        store: Any,
        action_engine: Any,
    ) -> tuple[CanonicalGraphNode, AuditStepRecord, bool]:
        # Ensure PM action contract registered
        for contract in self.get_action_contracts():
            action_engine.register_action(contract)

        # 1. Poka-Yoke check: budget cap >= 100
        budget_ok = node.pm.budget_cap_usd >= 100.0
        now_iso = datetime.now(timezone.utc).isoformat()

        if not budget_ok:
            t_hash = hashlib.sha256(f"{node.node_id}:pm:BUDGET_REJECT:{now_iso}".encode()).hexdigest()
            record = AuditStepRecord(
                step_id=f"step_{int(time.time()*1000)}_{t_hash[:6]}",
                node_id=node.node_id,
                station="pm",
                actor_role="pm",
                what_did=f"Product Manager evaluated budget cap (${node.pm.budget_cap_usd}). Rejected advance.",
                what_didnt="Did not approve unbudgeted charter or dispatch to downstream engineering.",
                why_did="PM First Principle: Economic Feasibility requires budget_cap_usd >= $100.0.",
                evidence_hash=t_hash,
                status="BLOCKED",
                timestamp=now_iso,
                diff_summary={"budget_cap_usd": node.pm.budget_cap_usd, "min_required": 100.0}
            )
            return node, record, False

        # 2. Formally approve charter
        updated_pm = node.pm.model_copy(update={"scope_approved": True})
        updated_node = node.model_copy(update={"pm": updated_pm})
        store.upsert_node(updated_node)

        action_res = action_engine.execute_action(
            ActionExecutionRequest(
                action_id="placid.pm.approve_charter",
                caller_role="PMAgent",
                parameters={"charter_title": f"Charter: {node.title}"},
                context={"budget_cap_usd": node.pm.budget_cap_usd, "node_id": node.node_id, "current_station": "pm"},
            )
        )

        t_hash = action_res.evidence_hash
        record = AuditStepRecord(
            step_id=f"step_{int(time.time()*1000)}_{t_hash[:6]}",
            node_id=node.node_id,
            station="pm",
            actor_role="pm",
            what_did=f"Product Manager approved project charter for '{node.title}' (Budget: ${node.pm.budget_cap_usd:,.2f} USD, KPIs: {len(node.pm.kpis)} metrics).",
            what_didnt="Did not allocate unbudgeted scope; did not generate technical pseudocode.",
            why_did="PM First Principle: Economic Feasibility and Problem Framing before code generation.",
            evidence_hash=t_hash,
            status="SUCCESS",
            timestamp=now_iso,
            diff_summary={"charter_title": f"Charter: {node.title}", "budget_cap_usd": node.pm.budget_cap_usd}
        )
        return updated_node, record, True

    def route_next_role(self, state: FactoryWorkflowState) -> str:
        # If gate passed, advance to BA; otherwise stop
        if state.get("gate_passed", False):
            return "ba"
        return "rejected"
