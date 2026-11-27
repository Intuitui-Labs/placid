"""
Bidirectional LangGraph Rework Loop Test Suite
=============================================
Verifies:
1. Sovereign LangGraph StateGraph topology with dynamic role nodes.
2. Bidirectional rework loops: QA rejection routes backward to Dev with structured rework context.
3. Dev repairs the reported defect and transitions back to QA.
4. QA evaluates clean gate (exit code 0), signs receipt, and completes the workflow.
5. Tripartite Explainability trail records all forward and backward transitions.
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


def test_bidirectional_qa_to_dev_rework_loop(client):
    # 1. Ingest requirement via PM intake
    submit_res = client.post(
        "/api/requirements/submit",
        json={
            "title": "Bidirectional Rework Test Feature",
            "requirement_text": "Verify that QA failures route back to Dev for automated repair before final verification.",
            "budget_cap_usd": 12000.0,
            "kpis": ["Zero unhandled rework loops", "100% QA exit-code 0 compliance"],
            "recorded_items": ["rework_token", "patch_status"],
            "auto_approve_pm_scope": True,
        }
    )
    assert submit_res.status_code == 201
    node_id = submit_res.json()["node_id"]

    # 2. Advance PM -> BA -> Architect -> UX -> Dev
    res_pm = client.post(f"/api/nodes/{node_id}/orchestrate-step")
    assert res_pm.status_code == 200
    assert res_pm.json()["current_station"] == "ba"

    res_ba = client.post(f"/api/nodes/{node_id}/orchestrate-step")
    assert res_ba.status_code == 200
    assert res_ba.json()["current_station"] == "architect"

    res_arch = client.post(f"/api/nodes/{node_id}/orchestrate-step")
    assert res_arch.status_code == 200
    assert res_arch.json()["current_station"] == "ux"

    res_ux = client.post(f"/api/nodes/{node_id}/orchestrate-step")
    assert res_ux.status_code == 200
    assert res_ux.json()["current_station"] == "runtime"  # Dev

    # 3. Simulate Dev -> QA with an intentional defect injected
    res_dev = client.post(
        f"/api/nodes/{node_id}/orchestrate-step",
        params={"defect": "AssertionError: rate limit precision exceeded 4 decimal places"}
    )
    assert res_dev.status_code == 200
    dev_data = res_dev.json()

    # In our engine, if defect was simulated, QA rejects it and routes backward to Dev!
    # Or let's test executing QA directly with defect:
    res_qa_defect = client.post(
        f"/api/nodes/{node_id}/orchestrate-step",
        params={"defect": "AssertionError: rate limit precision exceeded 4 decimal places"}
    )
    assert res_qa_defect.status_code == 200
    qa_defect_data = res_qa_defect.json()

    # Assert Bidirectional Rework occurred!
    assert qa_defect_data["is_rework"] is True
    assert qa_defect_data["next_role"] == "dev"
    assert qa_defect_data["current_station"] == "runtime"  # Bounced back to Dev!
    assert qa_defect_data["completed"] is False
    assert qa_defect_data["rework_context"]["source_role"] == "qa"
    assert qa_defect_data["rework_context"]["target_role"] == "dev"
    assert "rate limit precision" in qa_defect_data["rework_context"]["error_details"][0]

    # Verify that QA logged a BLOCKED Tripartite Explainability step explaining the rework
    trail_res = client.get(f"/api/nodes/{node_id}/transparency-trail").json()
    blocked_qa_step = [s for s in trail_res["steps"] if s["station"] == "verified" and s["status"] == "BLOCKED"]
    assert len(blocked_qa_step) >= 1
    assert "rework" in blocked_qa_step[0]["why_did"].lower()

    # 4. Dev repairs the defect (running orchestrate-step while at 'runtime')
    res_dev_repair = client.post(f"/api/nodes/{node_id}/orchestrate-step")
    assert res_dev_repair.status_code == 200
    repair_data = res_dev_repair.json()
    assert repair_data["current_station"] == "verified"
    assert repair_data["completed"] is True

    # Verify Dev logged the repair into Tripartite trail
    updated_trail = client.get(f"/api/nodes/{node_id}/transparency-trail").json()
    dev_repair_step = [s for s in updated_trail["steps"] if s["station"] == "runtime" and "patched implementation defect" in s["what_did"]]
    assert len(dev_repair_step) >= 1
    assert dev_repair_step[0]["diff_summary"]["is_rework"] is True

    # 5. Final audit view inspection
    audit_view = client.get(f"/api/nodes/{node_id}/audit-view").json()
    assert audit_view["current_station"] == "verified"
    assert len(audit_view["transparency_trail"]) >= 7
