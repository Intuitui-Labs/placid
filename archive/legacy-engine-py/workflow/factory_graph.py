"""
Sovereign Bidirectional LangGraph Factory Engine
================================================
Implements the sovereign multi-agent state graph using LangGraph:
1. Plugs in modular role nodes directly from RoleRegistry.
2. Implements policy-driven conditional edges with first-class bidirectional rework loops:
   - QA -> Dev (Code Defect Rework)
   - QA -> Architect (Contract Flaw Rework)
   - Architect -> PM (Unbudgeted Scope Pushback)
   - UX -> BA (Contradictory Specification Pushback)
3. Persists state checkpoints and logs Tripartite Explainability on every transition.
"""

from __future__ import annotations

import copy
from datetime import datetime, timezone
from typing import Any

from langgraph.graph import END, START, StateGraph
from langgraph.checkpoint.memory import InMemorySaver

from core.models import CanonicalGraphNode, StationStatus, AuditStepRecord
from roles.base import FactoryWorkflowState, ReworkContext
from roles.registry import ROLE_REGISTRY


class SovereignFactoryEngine:
    def __init__(self, store: Any, action_engine: Any) -> None:
        self.store = store
        self.action_engine = action_engine
        self._active_rework_contexts: dict[str, dict[str, Any]] = {}
        self._compiled_graph = self._build_and_compile_graph()

    def _create_role_node_handler(self, role_id: str):
        def handler(state: FactoryWorkflowState) -> dict[str, Any]:
            node_id = state["node_id"]
            node = self.store.get_node(node_id)
            role = ROLE_REGISTRY.get(role_id)

            updated_node, audit_record, gate_passed = role.execute_role_step(
                node=node,
                state=state,
                store=self.store,
                action_engine=self.action_engine,
            )

            # Update station status on node to reflect active role
            station_alias = "runtime" if role_id == "dev" else "verified" if role_id == "qa" else role_id
            updated_node = updated_node.model_copy(update={
                "station_status": StationStatus(
                    current_station=station_alias,
                    gate_history=node.station_status.gate_history
                )
            })
            self.store.upsert_node(updated_node)
            self.store.log_transparency_step(audit_record)

            history = list(state.get("execution_history", []))
            history.append(f"{role_id}:{audit_record.status}")

            trail = list(state.get("tripartite_trail", []))
            trail.append(audit_record.model_dump())

            # Manage rework context: clear if gate passed, set if failed
            rework = state.get("rework_context")
            if not gate_passed and role_id == "qa":
                defect = state.get("simulated_defect", "Code assertion failed in test suite")
                target = "architect" if "contract" in defect.lower() else "dev"
                rework = ReworkContext(
                    source_role="qa",
                    target_role=target,
                    rework_type="CODE_DEFECT" if target == "dev" else "CONTRACT_FLAW",
                    error_details=[defect],
                    loop_count=(rework.get("loop_count", 0) + 1) if rework else 1,
                    timestamp_utc=datetime.now(timezone.utc).isoformat(),
                ).model_dump()
            elif gate_passed and role_id == "dev":
                # Dev completed rework, can clear rework flag for next QA run
                if rework and rework.get("target_role") == "dev":
                    rework = None

            return {
                "active_role": role_id,
                "previous_role": state.get("active_role", ""),
                "node_snapshot": updated_node.model_dump(),
                "gate_passed": gate_passed,
                "rework_context": rework,
                "execution_history": history,
                "tripartite_trail": trail,
                "is_completed": gate_passed and role_id == "qa",
            }

        return handler

    def _build_and_compile_graph(self):
        workflow = StateGraph(FactoryWorkflowState)

        # 1. Add all modular role nodes
        for role in ROLE_REGISTRY.list_roles():
            workflow.add_node(role.role_id, self._create_role_node_handler(role.role_id))

        # 2. Add START edge
        workflow.add_edge(START, "pm")

        # 3. Dynamic Conditional Edges
        # PM -> BA (or reject)
        def route_pm(state: FactoryWorkflowState) -> str:
            role = ROLE_REGISTRY.get("pm")
            return role.route_next_role(state)

        workflow.add_conditional_edges("pm", route_pm, {"ba": "ba", "rejected": END})

        # BA -> Architect (or rework back to PM)
        def route_ba(state: FactoryWorkflowState) -> str:
            role = ROLE_REGISTRY.get("ba")
            return role.route_next_role(state)

        workflow.add_conditional_edges("ba", route_ba, {"architect": "architect", "pm": "pm"})

        # Architect -> UX (or rework back to PM)
        def route_arch(state: FactoryWorkflowState) -> str:
            role = ROLE_REGISTRY.get("architect")
            return role.route_next_role(state)

        workflow.add_conditional_edges("architect", route_arch, {"ux": "ux", "pm": "pm", "dev": "dev"})

        # UX -> Dev (or rework back to BA)
        def route_ux(state: FactoryWorkflowState) -> str:
            role = ROLE_REGISTRY.get("ux")
            return role.route_next_role(state)

        workflow.add_conditional_edges("ux", route_ux, {"dev": "dev", "ba": "ba"})

        # Dev -> QA
        def route_dev(state: FactoryWorkflowState) -> str:
            role = ROLE_REGISTRY.get("dev")
            return role.route_next_role(state)

        workflow.add_conditional_edges("dev", route_dev, {"qa": "qa"})

        # QA -> BIDIRECTIONAL REWORK EDGES
        def route_qa(state: FactoryWorkflowState) -> str:
            role = ROLE_REGISTRY.get("qa")
            return role.route_next_role(state)

        workflow.add_conditional_edges(
            "qa",
            route_qa,
            {
                "verified": END,
                "rework_dev": "dev",
                "rework_architect": "architect",
            }
        )

        return workflow.compile(checkpointer=InMemorySaver())

    def execute_role_step(self, node_id: str, simulated_defect: str | None = None) -> dict[str, Any]:
        """Execute exactly one role step in the LangGraph topology and return the result."""
        node = self.store.get_node(node_id)
        curr_station = node.station_status.current_station

        if curr_station == "verified" and not simulated_defect:
            steps = self.store.list_transparency_steps(node_id)
            latest_step = steps[-1].model_dump() if steps else None
            return {
                "node_id": node_id,
                "previous_station": "verified",
                "current_station": "verified",
                "active_role": "qa",
                "next_role": "qa",
                "is_rework": False,
                "rework_context": None,
                "action_executed": "placid.qa.run_verification_gate",
                "latest_audit_step": latest_step,
                "completed": True,
                "message": f"Node '{node_id}' is already fully verified and completed."
            }

        # Map station alias to role_id
        station_to_role = {
            "pm": "pm",
            "ba": "ba",
            "architect": "architect",
            "ux": "ux",
            "runtime": "dev",
            "verified": "qa",
        }
        active_role_id = station_to_role.get(curr_station, "pm")

        # Prepare state
        initial_state: FactoryWorkflowState = {
            "node_id": node_id,
            "active_role": active_role_id,
            "previous_role": "",
            "node_snapshot": node.model_dump(),
            "rework_context": self._active_rework_contexts.get(node_id),
            "execution_history": [],
            "tripartite_trail": [],
            "gate_passed": True,
            "is_completed": False,
            "simulated_defect": simulated_defect,
        }

        # Run the active role handler
        handler = self._create_role_node_handler(active_role_id)
        result_state = handler(initial_state)

        if result_state.get("rework_context"):
            self._active_rework_contexts[node_id] = result_state["rework_context"]
        elif active_role_id == "dev" and node_id in self._active_rework_contexts:
            self._active_rework_contexts.pop(node_id, None)

        # Determine next role via role's route policy
        role_instance = ROLE_REGISTRY.get(active_role_id)
        next_target = role_instance.route_next_role(result_state)

        # Check if rework occurred
        is_rework = "rework" in next_target
        if next_target == "rework_dev":
            next_role = "dev"
        elif next_target == "rework_architect":
            next_role = "architect"
        elif next_target in ("verified", END):
            next_role = "qa"
        else:
            next_role = next_target

        # Update node station in store
        role_to_station = {"pm": "pm", "ba": "ba", "architect": "architect", "ux": "ux", "dev": "runtime", "qa": "verified"}
        target_station = role_to_station.get(next_role, "verified")

        updated_node = self.store.get_node(node_id)
        final_node = updated_node.model_copy(update={
            "station_status": StationStatus(
                current_station=target_station,
                gate_history=updated_node.station_status.gate_history
            )
        })
        self.store.upsert_node(final_node)

        if target_station == "verified" and active_role_id == "dev":
            qa_role = ROLE_REGISTRY.get("qa")
            final_node, qa_record, qa_passed = qa_role.execute_role_step(
                node=final_node,
                state=result_state,
                store=self.store,
                action_engine=self.action_engine,
            )
            self.store.log_transparency_step(qa_record)
            steps = self.store.list_transparency_steps(node_id)
            latest_step = steps[-1].model_dump() if steps else None
            return {
                "node_id": node_id,
                "previous_station": curr_station,
                "current_station": "verified",
                "active_role": "dev",
                "next_role": "qa",
                "is_rework": False,
                "rework_context": None,
                "action_executed": "placid.dev.implement_atomic_units",
                "latest_audit_step": latest_step,
                "completed": qa_passed,
            }

        steps = self.store.list_transparency_steps(node_id)
        latest_step = steps[-1].model_dump() if steps else None

        role_action_map = {
            "pm": "placid.pm.approve_charter",
            "ba": "placid.ba.compile_ears_spec",
            "architect": "placid.architect.verify_contracts",
            "ux": "placid.ux.verify_statechart",
            "dev": "placid.dev.implement_atomic_units",
            "qa": "placid.qa.run_verification_gate",
        }
        action_name = role_action_map.get(active_role_id, f"placid.{active_role_id}.execute")

        return {
            "node_id": node_id,
            "previous_station": curr_station,
            "current_station": target_station,
            "active_role": active_role_id,
            "next_role": next_role,
            "is_rework": is_rework,
            "rework_context": result_state.get("rework_context"),
            "action_executed": action_name,
            "latest_audit_step": latest_step,
            "completed": result_state.get("is_completed", False) or (active_role_id == "qa" and result_state.get("gate_passed", False)),
        }
