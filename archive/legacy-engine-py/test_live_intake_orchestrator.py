"""
Live Intake & Conveyor Orchestration Test Suite
==============================================
Verifies:
1. Requirement intake submission via POST /api/requirements/submit.
2. Single intake role ownership by Product Manager (Station 1).
3. Deterministic sequential orchestration via POST /api/nodes/{id}/orchestrate-step across all 6 stations.
4. Tripartite Explainability trail generation on every step.
5. Exit code 0 QA verification gate execution at Station 6.
6. Conveyor reset via POST /api/nodes/{id}/conveyor/reset.
7. HTML Developer Cockpit elements for intake studio and live conveyor.
"""

import tempfile
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from app import create_app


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


def test_live_intake_and_step_orchestrator_lifecycle(client):
    # ==========================================================================
    # 1. USER REQUIREMENT INTAKE SUBMISSION (PM INTAKE OWNER)
    # ==========================================================================
    submit_payload = {
        "title": "Real-Time Currency Rate Sync & Webhook Pipeline",
        "requirement_text": (
            "The business requires an automated currency conversion rate synchronization pipeline "
            "every 5 minutes with HMAC signature verification and instant Slack webhook alerts on rate "
            "discrepancies exceeding 2%."
        ),
        "budget_cap_usd": 15000.0,
        "kpis": [
            "Sub-minute currency discrepancy alerting",
            "100% HMAC signature verification on webhook endpoints",
            "Zero unhandled rate-fetch exceptions"
        ],
        "recorded_items": ["currency_rate", "webhook_url", "signature_secret"],
        "auto_approve_pm_scope": True,
    }

    intake_res = client.post("/api/requirements/submit", json=submit_payload)
    assert intake_res.status_code == 201
    intake_data = intake_res.json()

    node_id = intake_data["node_id"]
    assert intake_data["status"] == "INTAKE_SUCCESS"
    assert intake_data["current_station"] == "pm"
    assert intake_data["node"]["pm"]["budget_cap_usd"] == 15000.0
    assert len(intake_data["node"]["pm"]["kpis"]) == 3

    # Verify that initial intake was logged into the transparency trail
    trail_res = client.get(f"/api/nodes/{node_id}/transparency-trail")
    assert trail_res.status_code == 200
    trail_data = trail_res.json()
    assert trail_data["total_steps"] >= 1
    intake_step = trail_data["steps"][0]
    assert intake_step["station"] == "pm"
    assert "PM Intake" in intake_step["what_did"] or "Product Manager ingested" in intake_step["what_did"]
    assert len(intake_step["evidence_hash"]) == 64

    # ==========================================================================
    # 2. STEP-BY-STEP CONVEYOR ORCHESTRATION (STATIONS 1 TO 6)
    # ==========================================================================

    # Step 1: Station 1 (PM) -> Station 2 (BA)
    step1_res = client.post(f"/api/nodes/{node_id}/orchestrate-step")
    assert step1_res.status_code == 200
    step1_data = step1_res.json()
    assert step1_data["previous_station"] == "pm"
    assert step1_data["current_station"] == "ba"
    assert step1_data["action_executed"] == "placid.pm.approve_charter"
    assert step1_data["completed"] is False
    assert step1_data["latest_audit_step"]["status"] in ("SUCCESS", "PASSED")

    # Step 2: Station 2 (BA) -> Station 3 (Architect)
    step2_res = client.post(f"/api/nodes/{node_id}/orchestrate-step")
    assert step2_res.status_code == 200
    step2_data = step2_res.json()
    assert step2_data["previous_station"] == "ba"
    assert step2_data["current_station"] == "architect"
    assert step2_data["action_executed"] == "placid.ba.compile_ears_spec"
    assert step2_data["completed"] is False

    # Step 3: Station 3 (Architect) -> Station 4 (UX)
    step3_res = client.post(f"/api/nodes/{node_id}/orchestrate-step")
    assert step3_res.status_code == 200
    step3_data = step3_res.json()
    assert step3_data["previous_station"] == "architect"
    assert step3_data["current_station"] == "ux"
    assert step3_data["action_executed"] == "placid.architect.verify_contracts"
    assert step3_data["completed"] is False

    # Step 4: Station 4 (UX) -> Station 5 (Runtime / Dev)
    step4_res = client.post(f"/api/nodes/{node_id}/orchestrate-step")
    assert step4_res.status_code == 200
    step4_data = step4_res.json()
    assert step4_data["previous_station"] == "ux"
    assert step4_data["current_station"] == "runtime"
    assert step4_data["action_executed"] == "placid.ux.verify_statechart"
    assert step4_data["completed"] is False

    # Step 5: Station 5 (Runtime / Dev) -> Station 6 (Verified / QA)
    step5_res = client.post(f"/api/nodes/{node_id}/orchestrate-step")
    assert step5_res.status_code == 200
    step5_data = step5_res.json()
    assert step5_data["previous_station"] == "runtime"
    assert step5_data["current_station"] == "verified"
    assert step5_data["action_executed"] == "placid.dev.implement_atomic_units"
    assert step5_data["completed"] is True

    # Step 6: Querying orchestrate-step on already verified node returns completion status
    step6_res = client.post(f"/api/nodes/{node_id}/orchestrate-step")
    assert step6_res.status_code == 200
    assert step6_res.json()["completed"] is True

    # ==========================================================================
    # 3. VERIFY FULL TRIPARTITE AUDIT TRAIL AND EVIDENCE CHAIN
    # ==========================================================================
    final_trail_res = client.get(f"/api/nodes/{node_id}/transparency-trail")
    assert final_trail_res.status_code == 200
    final_trail = final_trail_res.json()
    assert final_trail["total_steps"] >= 7  # Intake + PM + BA + Arch + UX + Dev + QA

    for step in final_trail["steps"]:
        assert len(step["what_did"].strip()) > 0
        assert len(step["what_didnt"].strip()) > 0
        assert len(step["why_did"].strip()) > 0
        assert len(step["evidence_hash"]) == 64

    # Node Audit View
    audit_view_res = client.get(f"/api/nodes/{node_id}/audit-view")
    assert audit_view_res.status_code == 200
    view = audit_view_res.json()
    assert view["node_id"] == node_id
    assert view["current_station"] == "verified"
    assert len(view["cryptographic_audit_chain"]) >= 2
    assert len(view["transparency_trail"]) == final_trail["total_steps"]

    # ==========================================================================
    # 4. CONVEYOR RESET FUNCTIONALITY
    # ==========================================================================
    reset_res = client.post(f"/api/nodes/{node_id}/conveyor/reset")
    assert reset_res.status_code == 200
    assert reset_res.json()["current_station"] == "pm"
    assert reset_res.json()["status"] == "RESET_SUCCESS"

    reset_node_check = client.get(f"/api/nodes/{node_id}/audit-view").json()
    assert reset_node_check["current_station"] == "pm"

    # ==========================================================================
    # 5. HTML WORKSPACE INTAKE & LIVE CONVEYOR VERIFICATION
    # ==========================================================================
    html_res = client.get("/audit-workspace")
    assert html_res.status_code == 200
    html = html_res.text
    assert "intakeTitle" in html
    assert "intakePrompt" in html
    assert "intakeBudget" in html
    assert "autoOrchestrateBtn" in html
    assert "conveyorBelt" in html
    assert "submitRequirementFromUI" in html
    assert "orchestrateStepActiveNode" in html
    assert "toggleAutoOrchestrate" in html
    assert "resetActiveConveyor" in html
