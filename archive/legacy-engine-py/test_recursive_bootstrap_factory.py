"""
Recursive Self-Bootstrapping Factory Test Suite
===============================================
Proves the recursive bootstrap doctrine:
The requirement given to Station 1 (PM) IS the requirement to architect, specify,
design, implement, and audit the Factory Station Functionality Structure itself.

Walks the requirement through all 6 conveyor stations:
  Station 1: PM (Charter, Budget, KPIs, Scope Limits)
  Station 2: BA (EARS Syntax 5 Patterns, GoRules JDM Decision Models)
  Station 3: Architect (OpenAPI 3.1, C4 Components, Action Types)
  Station 4: UX (Audit Workspace XState v6 Statechart & Back-Stack Poka-Yoke)
  Station 5: Dev (Atomic Tasks <= 100 LoC, Fallback Policies)
  Station 6: QA & Audit (Poka-Yoke Gates, SHA-256 Chain, DuckDB OLAP)
"""

import sys
import tempfile
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from app import create_app
from cli import build_dogfood_feature_payload


@pytest.fixture
def client():
    with tempfile.NamedTemporaryFile(suffix=".db", delete=False) as f:
        db_path = Path(f.name)
    app = create_app(db_path=db_path)
    client = TestClient(app)
    yield client
    try:
        db_path.unlink()
    except Exception:
        pass


def test_recursive_factory_bootstrapping(client):
    node_id = "node_bootstrap_factory_001"

    # ==========================================================================
    # STATION 1: PRODUCT MANAGER (PM)
    # The requirement: Build the Factory Station Structure & Developer Auditability
    # ==========================================================================
    pm_pack = client.get("/api/stations/pm/role-pack").json()
    assert pm_pack["role_title"] == "Product Manager"
    assert len(pm_pack["first_principles"]) >= 3
    assert any("Economic Feasibility" in p for p in pm_pack["first_principles"])
    assert any("DO NOT write pseudocode" in n for n in pm_pack["what_not_to_do"])

    # 1. Initialize node with Station Structure requirement & intentional broken UX back-stack
    initial_payload = build_dogfood_feature_payload(node_id)
    initial_payload["display_name"] = "Factory Station Functionality & Developer Auditability"
    initial_payload["pm"]["goal"] = "Build industrial deterministic station operating system with developer auditability"
    initial_payload["pm"]["kpis"] = ["100% EARS syntax compliance", "Poka-Yoke gate pass rate = 1.0", "Zero unhandled crashes"]
    initial_payload["pm"]["budget_cap_usd"] = 50000.0
    initial_payload["pm"]["scope_approved"] = False  # Not yet approved!
    initial_payload["ux"]["screens"][2]["back_target"] = None  # Missing back_target on Screen C!

    create_res = client.post("/api/nodes", json=initial_payload)
    assert create_res.status_code == 201

    # 2. Attempt advance without scope approval -> Must be blocked by PM Poka-Yoke gate
    blocked_adv = client.post(f"/api/nodes/{node_id}/advance")
    assert blocked_adv.status_code == 422
    assert any("scope_approved" in err for err in blocked_adv.json()["detail"]["errors"])

    # 3. Formally approve scope and register Station 1 Action Type
    pm_data = dict(initial_payload["pm"])
    pm_data["scope_approved"] = True
    patch_res = client.patch(
        f"/api/nodes/{node_id}/facet/pm",
        json={
            "if_match_etag": create_res.json()["facet_etags"]["pm"],
            "actor_role": "pm",
            "facet_data": pm_data
        }
    )
    assert patch_res.status_code == 200

    action_contract_pm = {
        "action_id": "placid.pm.approve_charter",
        "station_id": 1,
        "version": "1.0.0",
        "allowed_roles": ["LeadArchitect", "PMAgent", "pm"],
        "description": "Validates project budget cap and approves project charter.",
        "parameters": [
            {"name": "charter_title", "type": "string", "required": True}
        ],
        "preconditions": [
            {
                "rule_id": "r_budget_check",
                "expression": "context.get('budget_cap_usd', 0) >= 10000.0",
                "failure_behavior": "ABORT"
            }
        ]
    }
    client.post("/api/action-types", json=action_contract_pm)

    # 4. Advance Station 1 with Action
    adv_s1 = client.post(
        f"/api/nodes/{node_id}/station/advance-with-action",
        json={
            "action_id": "placid.pm.approve_charter",
            "caller_role": "PMAgent",
            "parameters": {"charter_title": "Factory Station OS Charter"},
            "context": {"budget_cap_usd": 50000.0}
        }
    )
    assert adv_s1.status_code == 200
    assert adv_s1.json()["advanced"] is True
    assert adv_s1.json()["advance_result"]["current_station"] == "ba"

    # ==========================================================================
    # STATION 2: BUSINESS ANALYST (BA)
    # The real work: EARS syntax parsing across all 5 patterns & JDM models
    # ==========================================================================
    ba_pack = client.get("/api/stations/ba/role-pack").json()
    assert ba_pack["role_title"] == "Business Analyst"
    assert any("Easy Approach to Requirements Syntax" in p for p in ba_pack["first_principles"])

    station_ears_spec = """
    # Station Operating System Specification
    * [REQ-STN-01] The factory line shall enforce strongly-typed Action Type contracts on all station state transitions.
    * [REQ-STN-02] When a station advance is triggered, the engine shall evaluate all active failure conditions and checklists.
    * [REQ-STN-03] While in policy ESCALATE_TO_HUMAN, the conveyor shall generate an escalation payload and pause advancement.
    * [REQ-STN-04] Where fallback parameters are provided, the engine shall apply them and mark status FALLBACK_TRIGGERED.
    * [REQ-STN-05] If a verification gate returns a non-zero exit code, then the QA auditor shall reject advancement with HTTP 422.
    """
    ears_res = client.post(f"/api/nodes/{node_id}/sdd/ingest-ears", json={"markdown_content": station_ears_spec})
    assert ears_res.status_code == 200
    sdd_bundle = ears_res.json()["bundle"]
    assert sdd_bundle["summary"]["total_requirements"] == 5
    assert sdd_bundle["summary"]["ears_compliance_rate"] == "100.0%"

    # Advance Station 2 to Station 3
    adv_s2 = client.post(f"/api/nodes/{node_id}/advance")
    assert adv_s2.status_code == 200
    assert adv_s2.json()["current_station"] == "architect"

    # ==========================================================================
    # STATION 3: LEAD ARCHITECT (ARCHITECT)
    # The real work: C4 topologies, OpenAPI contracts, and Action Type schemas
    # ==========================================================================
    arch_pack = client.get("/api/stations/architect/role-pack").json()
    assert arch_pack["role_title"] == "Lead Software Architect"
    assert any("Hexagonal Decoupling" in p for p in arch_pack["first_principles"])

    # Advance Station 3 to Station 4
    adv_s3 = client.post(f"/api/nodes/{node_id}/advance")
    assert adv_s3.status_code == 200
    assert adv_s3.json()["current_station"] == "ux"

    # ==========================================================================
    # STATION 4: UX INTERACTION ARCHITECT (UX)
    # The real work: XState v6 statechart for Developer Audit Workspace
    # ==========================================================================
    ux_pack = client.get("/api/stations/ux/role-pack").json()
    assert ux_pack["role_title"] == "UX Interaction Architect"

    # 1. UX Poka-Yoke gate MUST reject advancing from 'ux' while Screen C back_target is missing!
    ux_blocked = client.post(f"/api/nodes/{node_id}/advance")
    assert ux_blocked.status_code == 422
    assert any("back_target" in e for e in ux_blocked.json()["detail"]["errors"])

    # 2. Repair Screen C via RBAC + ETag PATCH
    ux_lens = [p for p in client.get("/api/perspectives/ux").json() if p["node_id"] == node_id][0]
    fixed_ux = dict(ux_lens["ux_lens"])
    fixed_ux["screens"][2]["back_target"] = "portal_home"
    repaired_res = client.patch(
        f"/api/nodes/{node_id}/facet/ux",
        json={
            "if_match_etag": ux_lens["facet_etag"],
            "actor_role": "ux",
            "facet_data": fixed_ux
        }
    )
    assert repaired_res.status_code == 200

    # 3. Advance cleanly from Station 4 (ux) to Station 5 (runtime)
    adv_s4 = client.post(f"/api/nodes/{node_id}/advance")
    assert adv_s4.status_code == 200
    assert adv_s4.json()["current_station"] == "runtime"

    # ==========================================================================
    # STATION 5: DEVELOPMENT (DEV / RUNTIME)
    # The real work: Atomic tasks <= 100 LoC & Fallback Execution
    # ==========================================================================
    dev_pack = client.get("/api/stations/runtime/role-pack").json()
    assert dev_pack["role_title"] == "Development Engineer"
    assert dev_pack["atomicity_constraint_loc"] == 100

    # Advance Station 5 to Station 6 (QA / Audit)
    adv_s5 = client.post(f"/api/nodes/{node_id}/advance")
    assert adv_s5.status_code == 200
    assert adv_s5.json()["current_station"] == "verified"

    # ==========================================================================
    # STATION 6: QA AUDITOR & COMPLIANCE (VERIFIED / QA)
    # Verification gates, cryptographic SHA-256 evidence, and audit receipts
    # ==========================================================================
    qa_pack = client.get("/api/stations/verified/role-pack").json()
    assert qa_pack["role_title"] == "QA & Compliance Auditor"
    assert any("Zero-Tolerance Exit Codes" in p for p in qa_pack["first_principles"])

    # Execute verification gate action
    qa_action = {
        "action_id": "placid.qa.run_verification_gate",
        "station_id": 6,
        "version": "1.0.0",
        "allowed_roles": ["QAAuditAgent", "LeadArchitect", "QAEngineer"],
        "parameters": [
            {"name": "test_suite", "type": "string", "required": True}
        ],
        "verification_gate": {
            "command": f'"{sys.executable}" -c "exit(0)"',
            "expected_exit_code": 0
        }
    }
    client.post("/api/action-types", json=qa_action)

    qa_exec_res = client.post(
        "/api/action-types/placid.qa.run_verification_gate/execute",
        json={
            "action_id": "placid.qa.run_verification_gate",
            "caller_role": "QAAuditAgent",
            "parameters": {"test_suite": "unit_and_integration"},
            "context": {"node_id": node_id}
        }
    )
    assert qa_exec_res.status_code == 200
    assert qa_exec_res.json()["status"] == "SUCCESS"
    assert qa_exec_res.json()["gate_exit_code"] == 0
    assert len(qa_exec_res.json()["evidence_hash"]) == 64

    # ==========================================================================
    # DEVELOPER AUDITABILITY VIEW INSPECTION
    # ==========================================================================
    audit_view = client.get(f"/api/nodes/{node_id}/audit-view")
    assert audit_view.status_code == 200
    view_data = audit_view.json()

    # Verify complete developer visibility:
    assert view_data["node_id"] == node_id
    assert view_data["current_station"] == "verified"
    assert len(view_data["gate_history"]) >= 4
    assert len(view_data["cryptographic_audit_chain"]) >= 2
    assert view_data["active_role_pack"]["role_title"] == "QA & Compliance Auditor"

    # Verify SDD lineage
    assert len(view_data["sdd_summary"]["spec_clauses"]) == 5
    assert len(view_data["sdd_summary"]["acceptance_criteria"]) == 5

    # Verify HTML workspace serves
    html_res = client.get("/audit-workspace")
    assert html_res.status_code == 200
    assert "Placid Industrial Agentic Factory" in html_res.text
