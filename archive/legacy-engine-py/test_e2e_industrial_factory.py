"""
End-to-End Industrial Agentic Factory Test Suite
================================================
Validates the complete industrial lifecycle:
  1. Intake EARS Markdown Specification -> SDD Task Decomposition (<100 LoC).
  2. Action Type registration with typed parameters and GoRules preconditions.
  3. Precondition failure policy enforcement:
     - ABORT -> HTTP 422 blocking.
     - ESCALATE_TO_HUMAN -> Non-blocking escalation ticket with human reviewer role.
     - RETRY_WITH_FALLBACK -> Graceful fallback execution.
  4. Poka-Yoke verification gate execution (exit code 0).
  5. Station progression across the conveyor line.
  6. Cryptographic evidence receipt audit trail (SHA-256).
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


def test_e2e_industrial_agentic_factory(client):
    node_id = "node_factory_e2e_001"

    # Step 1: Create initial Canonical Node using valid schema
    init_payload = build_dogfood_feature_payload(node_id)
    create_res = client.post("/api/nodes", json=init_payload)
    assert create_res.status_code == 201

    # Step 2: Ingest EARS Requirements Specification
    ears_markdown = """
    # Settlement Engine Functional Specification
    * [REQ-SETTLE-01] When a transaction is submitted, the ledger service shall calculate fees and post double-entry balances.
    * [REQ-SETTLE-02] While processing a batch settlement, the queue consumer shall acquire a distributed lease.
    * [REQ-SETTLE-03] Where audit logging is enabled, the compliance agent shall record cryptographic hash receipts.
    * [REQ-SETTLE-04] If the database primary fails, then the failover manager shall switch to the hot replica in under 5 seconds.
    * [REQ-SETTLE-05] The ledger engine shall maintain ACID guarantees across all balance updates.
    """
    ears_res = client.post(f"/api/nodes/{node_id}/sdd/ingest-ears", json={"markdown_content": ears_markdown})
    assert ears_res.status_code == 200
    bundle = ears_res.json()["bundle"]
    assert bundle["summary"]["total_requirements"] == 5
    assert bundle["summary"]["ears_compliance_rate"] == "100.0%"
    assert len(bundle["tasks"]) == 5
    for task in bundle["tasks"]:
        assert task["estimated_loc"] <= 100

    # Step 3: Register Station 1 Action Type Contract with Precondition & Verification Gate
    action_contract = {
        "action_id": "placid.pm.approve_charter",
        "station_id": 1,
        "version": "1.0.0",
        "allowed_roles": ["LeadArchitect", "PMAgent"],
        "description": "Validates project budget cap and approves project charter.",
        "parameters": [
            {"name": "charter_title", "type": "string", "required": True},
            {"name": "approved_loc_estimate", "type": "int", "required": False, "default": 500}
        ],
        "preconditions": [
            {
                "rule_id": "r_budget_floor",
                "expression": "context.get('budget_cap_usd', 0) >= 20000.0",
                "failure_behavior": "ABORT"
            }
        ],
        "verification_gate": {
            "command": f'"{sys.executable}" -c "exit(0)"',
            "expected_exit_code": 0
        },
        "side_effects": ["project_charters_approved"]
    }
    reg_res = client.post("/api/action-types", json=action_contract)
    assert reg_res.status_code == 200

    # Step 4: Advance Station 1 with Action - Test ABORT failure policy
    fail_req = {
        "action_id": "placid.pm.approve_charter",
        "caller_role": "PMAgent",
        "parameters": {"charter_title": "Settlement Microservice"},
        "context": {"budget_cap_usd": 10000.0},  # Under the 20,000 threshold
        "default_failure_policy": "ABORT"
    }
    abort_res = client.post(f"/api/nodes/{node_id}/station/advance-with-action", json=fail_req)
    print("ABORT_RES JSON:", abort_res.json())
    assert abort_res.status_code == 422
    assert "ActionType Precondition Abort" in abort_res.text

    # Step 5: Advance Station 1 with Action - Test Configurable ESCALATE_TO_HUMAN policy
    escalate_req = {
        "action_id": "placid.pm.approve_charter",
        "caller_role": "PMAgent",
        "parameters": {"charter_title": "Settlement Microservice"},
        "context": {"budget_cap_usd": 10000.0},  # Under the 20,000 threshold
        "failure_policy_overrides": {"r_budget_floor": "ESCALATE_TO_HUMAN"}
    }
    esc_res = client.post(f"/api/nodes/{node_id}/station/advance-with-action", json=escalate_req)
    assert esc_res.status_code == 200
    esc_body = esc_res.json()
    assert esc_body["advanced"] is False
    assert esc_body["status"] == "ESCALATED_TO_HUMAN"
    assert esc_body["escalation"]["required_role"] == "LeadArchitect"
    assert esc_body["escalation"]["rule_id"] == "r_budget_floor"

    # Step 6: Advance Station 1 with Action - Successful execution
    pass_req = {
        "action_id": "placid.pm.approve_charter",
        "caller_role": "PMAgent",
        "parameters": {"charter_title": "Settlement Microservice", "approved_loc_estimate": 450},
        "context": {"budget_cap_usd": 50000.0}  # Meets the 20,000 threshold
    }
    pass_res = client.post(f"/api/nodes/{node_id}/station/advance-with-action", json=pass_req)
    assert pass_res.status_code == 200
    pass_body = pass_res.json()
    assert pass_body["advanced"] is True
    assert pass_body["status"] == "SUCCESS"
    assert pass_body["action_result"]["gate_exit_code"] == 0
    assert len(pass_body["action_result"]["evidence_hash"]) == 64

    # Verify node advanced to 'ba'
    assert pass_body["advance_result"]["current_station"] == "ba"

    # Step 7: Test Fallback Policy on next station Action Type
    fallback_contract = {
        "action_id": "placid.ba.allocate_analysis_worker",
        "station_id": 2,
        "version": "1.0.0",
        "allowed_roles": ["BAAgent", "LeadArchitect"],
        "parameters": [
            {"name": "worker_tier", "type": "string", "required": True}
        ],
        "preconditions": [
            {
                "rule_id": "r_tier_check",
                "expression": "params.get('worker_tier') == 'enterprise_dedicated'",
                "failure_behavior": "ABORT"
            }
        ]
    }
    client.post("/api/action-types", json=fallback_contract)

    # Request with RETRY_WITH_FALLBACK
    fallback_req = {
        "action_id": "placid.ba.allocate_analysis_worker",
        "caller_role": "BAAgent",
        "parameters": {"worker_tier": "standard_shared"},
        "default_failure_policy": "RETRY_WITH_FALLBACK",
        "fallback_parameters": {"worker_tier": "enterprise_dedicated"}
    }
    fb_res = client.post(f"/api/nodes/{node_id}/station/advance-with-action", json=fallback_req)
    assert fb_res.status_code == 200
    fb_body = fb_res.json()
    assert fb_body["advanced"] is True
    assert fb_body["status"] == "FALLBACK_TRIGGERED"
    assert fb_body["action_result"]["output"]["_fallback_applied"] is True

    # Step 8: Query Evidence Receipts Audit Trail
    receipts_res = client.get(f"/api/nodes/{node_id}/evidence-receipts")
    assert receipts_res.status_code == 200
    receipts_data = receipts_res.json()
    assert receipts_data["node_id"] == node_id
    assert receipts_data["total_receipts"] >= 4
    assert len(receipts_data["action_receipts"]) >= 3

    # Verify cryptographic integrity of receipts
    for receipt in receipts_data["action_receipts"]:
        assert len(receipt["evidence_hash"]) == 64
        assert receipt["action_id"].startswith("placid.")
