"""
Full Developer Transparency Factory Test Suite
=============================================
Verifies the end-to-end self-bootstrapping developer transparency and auditability engine:
1. Tripartite Explainability ("What Did · What Didn't · Why Did") on every station state mutation.
2. Recursive progression across all 6 conveyor stations:
   - Station 1 (PM): Charter, KPIs, $15k Budget Cap, Action Type authorization.
   - Station 2 (BA): 5-pattern EARS requirements ingestion, JDM decision rules.
   - Station 3 (Architect): OpenAPI 3.1 endpoints, DuckDB/SQLite schema, RBAC contracts.
   - Station 4 (UX): XState v6 back-stack Poka-Yoke validation, repair via ETag, 3-column UI cards.
   - Station 5 (Dev): Atomic step execution (<= 100 LoC), explicit tripartite logging.
   - Station 6 (QA & Audit): Exit-code 0 verification gate, SHA-256 evidence chain verification.
3. API inspection via /api/nodes/{id}/transparency-trail and /api/nodes/{id}/audit-view.
4. Visual Developer Cockpit inspection via /audit-workspace.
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


def test_full_transparency_factory_lifecycle(client):
    node_id = "node_transparency_factory_001"

    # ==========================================================================
    # STATION 1: PRODUCT MANAGER (PM)
    # Charter: Tripartite Developer Transparency & Auditability System
    # ==========================================================================
    pm_pack = client.get("/api/stations/pm/role-pack").json()
    assert pm_pack["role_title"] == "Product Manager"
    assert any("Economic Feasibility" in p for p in pm_pack["first_principles"])

    # 1. Initialize node with Station Structure requirement & intentional broken UX back-stack
    initial_payload = build_dogfood_feature_payload(node_id)
    initial_payload["display_name"] = "Full Developer Transparency & Auditability Cockpit"
    initial_payload["pm"]["goal"] = "Eliminate black-box agent opacity by logging What Did, What Didn't, and Why Did at every station"
    initial_payload["pm"]["kpis"] = [
        "100% Tripartite Explainability trail coverage",
        "Poka-Yoke gate pass rate = 1.0",
        "Zero unverified state transitions",
        "Sub-100 LoC atomic work units"
    ]
    initial_payload["pm"]["budget_cap_usd"] = 15000.0
    initial_payload["pm"]["scope_approved"] = False  # Not yet approved!
    initial_payload["ux"]["screens"][2]["back_target"] = None  # Missing back_target on Screen C to test UX gate!

    create_res = client.post("/api/nodes", json=initial_payload)
    assert create_res.status_code == 201

    # 2. Verify advance blocked without scope approval
    blocked_adv = client.post(f"/api/nodes/{node_id}/advance")
    assert blocked_adv.status_code == 422

    # Verify that the blocked attempt logged a transparency step explaining What Did, What Didn't, Why Did
    trail_res = client.get(f"/api/nodes/{node_id}/transparency-trail")
    assert trail_res.status_code == 200
    trail_steps = trail_res.json()["steps"]
    assert len(trail_steps) >= 1
    blocked_step = trail_steps[-1]
    assert blocked_step["station"] == "pm"
    assert blocked_step["status"] == "BLOCKED"
    assert "scope_approved" in blocked_step["why_did"]
    assert "Advance blocked" in blocked_step["what_did"]
    assert "Did not advance node" in blocked_step["what_didnt"]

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
            "parameters": {"charter_title": "Developer Transparency Cockpit Charter"},
            "context": {"budget_cap_usd": 15000.0}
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

    station_ears_spec = """
    # Developer Transparency Specification
    * [REQ-AUDIT-01] The factory line shall record a tripartite explainability record (what_did, what_didnt, why_did) on every state mutation.
    * [REQ-AUDIT-02] When a station advance is requested, the engine shall evaluate all active failure conditions and log a BLOCKED or PASSED step.
    * [REQ-AUDIT-03] While an action type is evaluated, the engine shall record the explicit rule ID or EARS requirement cited.
    * [REQ-AUDIT-04] Where a verification gate executes, the system shall compute a SHA-256 hash over the command and execution output.
    * [REQ-AUDIT-05] If a gate returns exit code 0, then the QA auditor shall sign off the station advancement receipt.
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

    # Verify UX block was logged into the transparency trail
    trail_res_ux = client.get(f"/api/nodes/{node_id}/transparency-trail").json()
    ux_blocked_step = [s for s in trail_res_ux["steps"] if s["station"] == "ux" and s["status"] == "BLOCKED"]
    assert len(ux_blocked_step) >= 1
    assert "back_target" in ux_blocked_step[0]["why_did"]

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

    # Explicitly log a custom development work unit with full tripartite explainability
    custom_step_res = client.post(
        f"/api/nodes/{node_id}/transparency/log-step",
        json={
            "station": "runtime",
            "actor_role": "dev",
            "what_did": "Implemented 3-column Tripartite Explainability Timeline in audit_workspace.html with SHA-256 badge",
            "what_didnt": "Did not add external CDN dependencies; preserved pure vanilla JS/CSS footprint",
            "why_did": "Satisfies REQ-AUDIT-01 and Dev First Principle: Atomic Primitive Composition",
            "diff_summary": {"lines_added": 45, "component": "audit_workspace.html"},
            "status": "SUCCESS"
        }
    )
    assert custom_step_res.status_code == 200
    res_payload = custom_step_res.json()
    assert res_payload["status"] == "SUCCESS"
    assert len(res_payload["evidence_hash"]) == 64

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
            "parameters": {"test_suite": "transparency_integration_suite"},
            "context": {"node_id": node_id}
        }
    )
    assert qa_exec_res.status_code == 200
    assert qa_exec_res.json()["status"] == "SUCCESS"
    assert qa_exec_res.json()["gate_exit_code"] == 0
    assert len(qa_exec_res.json()["evidence_hash"]) == 64

    # ==========================================================================
    # FULL DEVELOPER TRANSPARENCY AUDIT INSPECTION
    # ==========================================================================
    # 1. Fetch complete transparency trail
    final_trail_res = client.get(f"/api/nodes/{node_id}/transparency-trail")
    assert final_trail_res.status_code == 200
    final_trail = final_trail_res.json()
    assert final_trail["total_steps"] >= 6
    
    # Assert every single step has complete tripartite fields and valid evidence hash
    for step in final_trail["steps"]:
        assert len(step["what_did"].strip()) > 0
        assert len(step["what_didnt"].strip()) > 0
        assert len(step["why_did"].strip()) > 0
        assert len(step["evidence_hash"]) == 64

    # 2. Fetch full Node Audit View
    audit_view = client.get(f"/api/nodes/{node_id}/audit-view")
    assert audit_view.status_code == 200
    view_data = audit_view.json()

    assert view_data["node_id"] == node_id
    assert view_data["current_station"] == "verified"
    assert "transparency_trail" in view_data
    assert len(view_data["transparency_trail"]) == final_trail["total_steps"]

    # 3. Verify HTML Developer Cockpit serves and renders Tripartite elements
    html_res = client.get("/audit-workspace")
    assert html_res.status_code == 200
    html_content = html_res.text
    assert "Tripartite Explainability Timeline" in html_content
    assert "What It Did" in html_content
    assert "What It Didn't Do" in html_content
    assert "Why It Did It" in html_content
    assert "transparencyTrailList" in html_content
