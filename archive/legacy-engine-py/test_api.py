"""
End-to-end tests for SQLite OLTP Spine + Zero-Copy DuckDB 2.0.1 + 5 DB Primitives
+ FastAPI + LangGraph + GoRules zen-engine.
"""

from __future__ import annotations

from pathlib import Path

from fastapi.testclient import TestClient

from app import create_app, sign_decision_receipt_fnv1a
from cli import build_dogfood_feature_payload, run_dogfood_feature, run_requirement_intake


def test_full_unified_lifecycle_and_five_primitives(tmp_path: Path) -> None:
    db_file = tmp_path / "test_canonical.db"
    client = TestClient(create_app(db_file))

    # 1. Verify single canonical graph projects across PM, BA, ProjM, Architect, and xyflow
    pm_view = client.get("/api/perspectives/pm").json()
    ba_view = client.get("/api/perspectives/ba").json()
    assert len(pm_view) == 2
    assert ba_view[1]["jdm_rules_count"] == 3
    assert pm_view[0]["facet_etag"].startswith("fnv1a64:")

    xyflow = client.get("/api/canvas/xyflow").json()
    assert len(xyflow["nodes"]) == 2
    assert xyflow["nodes"][0]["type"] == "group"
    assert xyflow["nodes"][1]["parentId"] == "node_l0_vendor_onboarding"
    assert xyflow["nodes"][1]["extent"] == "parent"
    assert len(xyflow["edges"]) == 1

    # 2. Primitive 5: Design-time Adversarial JDM Gap Finder before crystallization
    gaps_before = client.post("/api/nodes/node_l1_policy_router/detect-gaps").json()
    assert gaps_before["ba_rule_version"] == "v1.0.0"
    assert gaps_before["gaps_found"] == 3
    assert all("proposed_jdm_row" in p for p in gaps_before["proposals"])

    # 3. Primitive 2: Facet-level RBAC + Optimistic Concurrency ETags
    l0_node = client.get("/api/nodes").json()[0]
    pm_etag = l0_node["facet_etags"]["pm"]

    # Wrong actor role -> 403 Forbidden
    rbac_fail = client.patch(
        "/api/nodes/node_l0_vendor_onboarding/facet/architect",
        json={
            "if_match_etag": l0_node["facet_etags"]["architect"],
            "actor_role": "pm",
            "facet_data": l0_node["architect"],
        },
    )
    assert rbac_fail.status_code == 403

    # Stale ETag -> 409 Conflict
    stale_fail = client.patch(
        "/api/nodes/node_l0_vendor_onboarding/facet/pm",
        json={
            "if_match_etag": "fnv1a64:0000000000000000",
            "actor_role": "pm",
            "facet_data": l0_node["pm"],
        },
    )
    assert stale_fail.status_code == 409

    # Valid RBAC + matching ETag -> 200 OK & rotates PM ETag + creates v2 snapshot
    updated_pm = dict(l0_node["pm"])
    updated_pm["budget_cap_usd"] = 750.0
    pm_patch_ok = client.patch(
        "/api/nodes/node_l0_vendor_onboarding/facet/pm",
        json={
            "if_match_etag": pm_etag,
            "actor_role": "pm",
            "facet_data": updated_pm,
        },
    )
    assert pm_patch_ok.status_code == 200
    assert pm_patch_ok.json()["facet_etags"]["pm"] != pm_etag
    assert pm_patch_ok.json()["node"]["pm"]["budget_cap_usd"] == 750.0

    # 4. Tier 0 GoRules zen-engine resolution + zero-trust scope stripping + FNV-1a parity
    r1 = client.post(
        "/api/execute",
        json={
            "trace_id": "trace_001",
            "thread_id": "thr_1",
            "payload": {
                "amount_usd": 1800,
                "vendor_verified": True,
                "category": "cloud_saas",
                "vendor_tenure_days": 400,
                "historical_disputes": 0,
                "document_text": "W9 verified",
                "secret_internal_margin": 0.42,
            },
        },
    ).json()
    assert r1["status"] == "completed"
    assert r1["stripped_fields"] == ["secret_internal_margin"]
    assert r1["receipt"]["router_tier"] == "tier0_jdm"
    assert r1["receipt"]["decision"] == "auto_approve"
    assert r1["receipt"]["estimated_cost_usd"] == 0.0
    assert r1["receipt"]["fnv1a_signature"] == sign_decision_receipt_fnv1a(
        "trace_001", "node_l1_policy_router", "v1.0.0", "tier0_jdm", "auto_approve"
    )

    # 5. Tier 2 Scoped SLM resolution
    r2 = client.post(
        "/api/execute",
        json={
            "trace_id": "trace_002",
            "thread_id": "thr_2",
            "payload": {
                "amount_usd": 12000,
                "vendor_verified": True,
                "category": "consulting",
                "vendor_tenure_days": 240,
                "historical_disputes": 0,
                "document_text": "Invoice #882 - W9 verified on file",
            },
        },
    ).json()
    assert r2["status"] == "completed"
    assert r2["receipt"]["router_tier"] == "tier2_slm"
    assert r2["receipt"]["decision"] == "approve_medium_tier"

    # 6. Tier 3 HITL Pause + Resume
    r3_paused = client.post(
        "/api/execute",
        json={
            "trace_id": "trace_003",
            "thread_id": "thr_3",
            "payload": {
                "amount_usd": 48000,
                "vendor_verified": False,
                "category": "urgent_hardware_supplier",
                "vendor_tenure_days": 30,
                "historical_disputes": 0,
                "document_text": "Urgent server rack PO; tax certificate pending",
            },
        },
    ).json()
    assert r3_paused["status"] == "paused_hitl"
    assert r3_paused["interrupt"]["ml_risk_score"] == 0.83

    r3_resumed = client.post(
        "/api/hitl/resume",
        json={
            "thread_id": "thr_3",
            "decision": "conditional_approve_14d_tax_cure",
            "reviewer": "Naween (PM/BA)",
            "reason": "Critical hardware supplier; 14-day tax-ID cure SLA attached.",
        },
    ).json()
    assert r3_resumed["status"] == "completed"
    assert r3_resumed["receipt"]["router_tier"] == "tier3_frontier_hitl"
    assert r3_resumed["receipt"]["human_approver"] == "Naween (PM/BA)"
    tier3_receipt_id = r3_resumed["receipt"]["receipt_id"]

    # 7. Primitive 4: Zero-Copy Attached DuckDB 2.0.1 analytics before crystallization
    analytics = client.get("/api/analytics/duckdb").json()
    assert analytics["engine"].startswith("duckdb-2.0.")
    tiers = {row["router_tier"]: row for row in analytics["tier_breakdown"]}
    assert tiers["tier0_jdm"]["execution_count"] == 1
    assert tiers["tier2_slm"]["execution_count"] == 1
    assert tiers["tier3_frontier_hitl"]["execution_count"] == 1
    assert analytics["crystallization_candidates"][0]["hitl_count"] == 1

    # 8. DuckDB-backed BA Progressive Crystallization + CRYSTALLIZED_FROM edge
    cryst = client.post(
        "/api/crystallize/node_l1_policy_router",
        json={"historical_hitl_count": 2},
    ).json()
    assert cryst["crystallized"] is True
    assert cryst["new_rule_version"] == "v1.1.0-crystallized"
    assert tier3_receipt_id in cryst["duckdb_tier3_receipt_ids"]

    # Primitive 1: Verify Bi-Temporal Node Versions (v1 closed, v2 active head)
    l1_versions = client.get("/api/nodes/node_l1_policy_router/versions").json()
    assert len(l1_versions) == 2
    assert l1_versions[0]["ba_rule_version"] == "v1.0.0"
    assert l1_versions[0]["valid_to_utc"] is not None
    assert l1_versions[1]["ba_rule_version"] == "v1.1.0-crystallized"
    assert l1_versions[1]["valid_to_utc"] is None

    # Primitive 3: Verify First-Class Typed Graph Edges include PARENT_OF, DEPENDS_ON, ESCALATES_TO, CRYSTALLIZED_FROM
    edges = client.get("/api/graph/edges").json()
    edge_types = {e["edge_type"] for e in edges}
    assert {"PARENT_OF", "DEPENDS_ON", "ESCALATES_TO", "CRYSTALLIZED_FROM"} <= edge_types

    # Re-open a fresh FastAPI/SQLite client to prove persistence across restarts
    client2 = TestClient(create_app(db_file))
    r4 = client2.post(
        "/api/execute",
        json={
            "trace_id": "trace_004",
            "thread_id": "thr_4",
            "payload": {
                "amount_usd": 48000,
                "vendor_verified": False,
                "category": "urgent_hardware_supplier",
                "vendor_tenure_days": 30,
                "historical_disputes": 0,
                "document_text": "Urgent server rack PO; tax certificate pending",
            },
        },
    ).json()
    assert r4["status"] == "completed"
    assert r4["receipt"]["router_tier"] == "tier0_jdm"
    assert r4["receipt"]["ba_rule_version"] == "v1.1.0-crystallized"
    assert r4["receipt"]["decision"] == "conditional_approve_14d_tax_cure"
    assert r4["receipt"]["estimated_cost_usd"] == 0.0

    # Verify gaps reduced after crystallization (urgent_hardware_supplier now covered!)
    gaps_after = client2.post("/api/nodes/node_l1_policy_router/detect-gaps").json()
    assert gaps_after["gaps_found"] == 2

    # Verify all 4 receipts are stored in the QA/Audit lens
    qa_view = client2.get("/api/perspectives/qa_audit").json()
    assert len(qa_view[1]["qa_audit_lens"]["receipts"]) == 4


def test_dogfood_factory_line_and_ux_navigation_statechart(tmp_path: Path) -> None:
    db_file = tmp_path / "test_dogfood.db"
    client = TestClient(create_app(db_file))

    # 1. Drop a brand-new feature node onto Station 1 (pm) with a broken UX back-stack
    broken_payload = build_dogfood_feature_payload("node_l1_dogfood_portal")
    broken_payload["ux"]["screens"][2]["back_target"] = None  # Missing back_target on Screen C!

    created = client.post("/api/nodes", json=broken_payload)
    assert created.status_code == 201
    assert created.json()["node"]["station_status"]["current_station"] == "pm"

    # 2. Advance cleanly through pm -> ba -> architect -> ux
    for expected_next in ("ba", "architect", "ux"):
        adv = client.post("/api/nodes/node_l1_dogfood_portal/advance")
        assert adv.status_code == 200
        assert adv.json()["current_station"] == expected_next

    # 3. UX Poka-Yoke gate MUST reject advancing from 'ux' while back_target is missing!
    ux_blocked = client.post("/api/nodes/node_l1_dogfood_portal/advance")
    assert ux_blocked.status_code == 422
    assert any("back_target" in e for e in ux_blocked.json()["detail"]["errors"])

    # 4. Repair ONLY the 'ux' facet via RBAC + ETag PATCH (Screen C -> BACK -> Screen A)
    ux_lens = [
        item for item in client.get("/api/perspectives/ux").json()
        if item["node_id"] == "node_l1_dogfood_portal"
    ][0]
    fixed_ux = dict(ux_lens["ux_lens"])
    fixed_ux["screens"][2]["back_target"] = "portal_home"

    repaired = client.patch(
        "/api/nodes/node_l1_dogfood_portal/facet/ux",
        json={
            "if_match_etag": ux_lens["facet_etag"],
            "actor_role": "ux",
            "facet_data": fixed_ux,
        },
    )
    assert repaired.status_code == 200

    # 5. Now advance cleanly through ux -> runtime -> verified
    assert client.post("/api/nodes/node_l1_dogfood_portal/advance").json()["current_station"] == "runtime"
    final_adv = client.post("/api/nodes/node_l1_dogfood_portal/advance")
    assert final_adv.status_code == 200
    assert final_adv.json()["current_station"] == "verified"

    # 6. Verify NAVIGATES_TO and BACK_TARGET edges in canonical_edges and XState v5 export
    edges = client.get("/api/graph/edges").json()
    edge_types = {e["edge_type"] for e in edges}
    assert {"NAVIGATES_TO", "BACK_TARGET"} <= edge_types

    xstate = client.get("/api/nodes/node_l1_dogfood_portal/xstate").json()
    assert xstate["valid"] is True
    assert xstate["xstate_machine"]["xstate_version"] == "6.0.0-beta.4"
    assert xstate["xstate_machine"]["initial"] == "portal_home"
    assert xstate["xstate_machine"]["states"]["submit_receipt"]["on"]["BACK"] == {
        "target": "portal_home"
    }

    # 7. Verify the CLI dogfood-feature runner end-to-end against its own SQLite file
    cli_report = run_dogfood_feature(tmp_path / "cli_dogfood.db")
    assert cli_report["final_station"] == "verified"
    assert cli_report["nav_and_back_edges_count"] == 4
    assert cli_report["xstate_export"]["valid"] is True


def test_requirement_intake_record_abc_to_xstate_v6_and_dev_handover(tmp_path: Path) -> None:
    prompt_text = (
        "this app should be able to record(a,b,c) a requirement give n by a user "
        "and then undertsand its content and then do the spects, arhcitecture, "
        "scrrens transtions etc all and tech stack and spects and handover to dev"
    )
    db_file = tmp_path / "test_intake.db"
    with TestClient(create_app(db_file)) as client:
        resp = client.post(
            "/api/requirements/intake",
            json={"requirement_text": prompt_text, "auto_advance": True},
        )
        assert resp.status_code == 201
        handover = resp.json()

        assert handover["requirement_intake"]["recorded_items"] == ["a", "b", "c"]
        assert handover["current_station"] == "verified"
        assert handover["ready_for_dev"] is True
        assert (
            handover["architecture_and_tech_stack"]["tech_stack"]["statechart_engine"]
            == "XState 6.0.0-beta.4"
        )
        assert handover["ux_screen_transitions"]["xstate_version"] == "6.0.0-beta.4"
        assert handover["ux_screen_transitions"]["xstate_v6_machine"]["states"][
            "screen_c_dev_handover"
        ]["on"]["BACK"] == {"target": "screen_a_record"}
        assert len(handover["station_gate_receipts"]) == 5
        assert handover["fnv1a_handover_signature"].startswith("fnv1a64:")

        node_id = handover["node_id"]
        fetched = client.get(f"/api/nodes/{node_id}/handover")
        assert fetched.status_code == 200
        assert fetched.json()["fnv1a_handover_signature"] == handover["fnv1a_handover_signature"]

    cli_handover = run_requirement_intake(
        prompt_text, db_path=tmp_path / "test_intake_cli.db"
    )
    assert cli_handover["ready_for_dev"] is True
    assert cli_handover["requirement_intake"]["recorded_items"] == ["a", "b", "c"]


def test_station_role_failure_conditions_crud_and_enforcement(tmp_path: Path) -> None:
    db_file = tmp_path / "test_fc.db"
    with TestClient(create_app(db_file)) as client:
        # 1. READ: List default seeded failure conditions
        all_fc = client.get("/api/failure-conditions").json()
        assert len(all_fc) >= 10
        stations = {fc["station"] for fc in all_fc}
        assert {"pm", "ba", "architect", "runtime"} <= stations

        # Filter by station
        pm_fc = client.get("/api/failure-conditions", params={"station": "pm"}).json()
        assert all(fc["station"] == "pm" for fc in pm_fc)
        assert len(pm_fc) >= 4

        # Filter by role
        arch_fc = client.get("/api/failure-conditions", params={"role": "architect"}).json()
        assert all(fc["role"] == "architect" for fc in arch_fc)

        # GET by ID
        budget_cond = client.get("/api/failure-conditions/fc_pm_budget_positive").json()
        assert budget_cond["condition_id"] == "fc_pm_budget_positive"
        assert budget_cond["operator"] == "gt"

        # 2. CREATE: Add custom failure condition for PM station
        created_fc = client.post(
            "/api/failure-conditions",
            json={
                "condition_id": "fc_pm_max_budget_100",
                "station": "pm",
                "role": "pm",
                "name": "Budget ceiling <= $100",
                "description": "Reject high budget nodes during PM station gate",
                "operator": "lte",
                "field_path": "pm.budget_cap_usd",
                "expected_value": 100.0,
                "error_message": "Budget cap exceeds maximum permitted limit of $100",
                "severity": "blocking",
                "is_enabled": True,
            },
        )
        assert created_fc.status_code == 201
        assert created_fc.json()["condition_id"] == "fc_pm_max_budget_100"

        # Register a test node with budget $250 (> $100)
        node_payload = build_dogfood_feature_payload("node_l1_fc_test")
        node_payload["pm"]["budget_cap_usd"] = 250.0
        client.post("/api/nodes", json=node_payload)

        # 3. ENFORCE: PM station gate must trigger failure condition and return 422!
        blocked = client.post("/api/nodes/node_l1_fc_test/advance")
        assert blocked.status_code == 422
        receipt = blocked.json()["detail"]
        assert receipt["station"] == "pm"
        assert any("maximum permitted limit of $100" in err for err in receipt["errors"])

        # 4. UPDATE: Modify failure condition threshold to $500
        updated_fc = client.put(
            "/api/failure-conditions/fc_pm_max_budget_100",
            json={"expected_value": 500.0, "name": "Budget ceiling <= $500"},
        )
        assert updated_fc.status_code == 200
        assert updated_fc.json()["expected_value"] == 500.0

        # Now PM station gate passes with budget $250 <= $500!
        advanced = client.post("/api/nodes/node_l1_fc_test/advance")
        assert advanced.status_code == 200
        assert advanced.json()["current_station"] == "ba"

        # 5. UPDATE: Disable failure condition and verify is_enabled=False
        disabled_fc = client.put(
            "/api/failure-conditions/fc_pm_max_budget_100",
            json={"is_enabled": False},
        )
        assert disabled_fc.status_code == 200
        assert disabled_fc.json()["is_enabled"] is False

        # 6. DELETE: Remove custom failure condition
        deleted = client.delete("/api/failure-conditions/fc_pm_max_budget_100")
        assert deleted.status_code == 200
        assert deleted.json()["deleted"] is True

        # Confirmed 404 on subsequent get
        not_found = client.get("/api/failure-conditions/fc_pm_max_budget_100")
        assert not_found.status_code == 404


def test_station_work_layers_and_checklists_hierarchy_and_evaluation(tmp_path: Path):
    """Verify opinionated default hierarchies, multi-layer work order, and checklist CRUD."""
    db_file = tmp_path / "test_hierarchy.db"
    app = create_app(db_file)
    with TestClient(app) as client:
        # 1. READ ALL: Default hierarchies seeded for all 5 stations
        all_hierarchies = client.get("/api/stations/hierarchy")
        assert all_hierarchies.status_code == 200
        stations = {h["station"] for h in all_hierarchies.json()}
        assert stations == {"pm", "ba", "architect", "ux", "runtime"}

        # 2. READ SPECIFIC: PM station has 3 opinionated default layers
        pm_h = client.get("/api/stations/pm/hierarchy")
        assert pm_h.status_code == 200
        pm_data = pm_h.json()
        assert pm_data["station"] == "pm"
        assert len(pm_data["layers"]) == 3
        layer_names = [layer["name"] for layer in pm_data["layers"]]
        assert "Scope & Intent" in layer_names
        assert "Budget & SLA Guardrails" in layer_names
        assert "Product Sign-off" in layer_names

        # 3. EVALUATE CHECKLIST: node_l0_vendor_onboarding against default PM hierarchy
        eval_resp = client.post("/api/nodes/node_l0_vendor_onboarding/evaluate-checklist")
        assert eval_resp.status_code == 200
        receipt = eval_resp.json()
        assert receipt["station"] == "pm"
        assert receipt["passed"] is True
        assert len(receipt["layers"]) == 3
        assert all(layer["passed"] is True for layer in receipt["layers"])

        # 4. CRUD: Add layer 4 to PM station
        layer_resp = client.post(
            "/api/stations/pm/layers",
            json={
                "layer_id": "layer_pm_4_security",
                "station": "pm",
                "layer_num": 4,
                "name": "Security & Strict Cap",
                "description": "Zero trust micro-budget review",
                "role": "pm",
            },
        )
        assert layer_resp.status_code == 201
        assert layer_resp.json()["layer_id"] == "layer_pm_4_security"

        # 5. CRUD: Add mandatory checklist item to layer 4 that fails (budget <= $10)
        item_resp = client.post(
            "/api/stations/pm/checklists",
            json={
                "item_id": "chk_pm_micro_budget",
                "station": "pm",
                "layer_id": "layer_pm_4_security",
                "order_index": 1,
                "title": "Strict budget ceiling <= $10",
                "field_path": "pm.budget_cap_usd",
                "operator": "lte",
                "expected_value": 10.0,
                "is_mandatory": True,
                "role": "pm",
            },
        )
        assert item_resp.status_code == 201
        assert item_resp.json()["item_id"] == "chk_pm_micro_budget"

        # Now evaluate checklist or try advance: fails because $50,000 > $10
        eval_fail = client.post("/api/nodes/node_l0_vendor_onboarding/evaluate-checklist")
        assert eval_fail.status_code == 200
        fail_receipt = eval_fail.json()
        assert fail_receipt["passed"] is False
        assert any("chk_pm_micro_budget" in str(err) or "Strict budget ceiling" in str(err) for err in fail_receipt["errors"])

        # Layer 4 has passed=False
        layer4_eval = next(l for l in fail_receipt["layers"] if l["layer_id"] == "layer_pm_4_security")
        assert layer4_eval["passed"] is False

        # Advancing is blocked with 422 Poka-Yoke
        adv_blocked = client.post("/api/nodes/node_l0_vendor_onboarding/advance")
        assert adv_blocked.status_code == 422

        # 6. UPDATE: Change checklist item to advisory (is_mandatory=False)
        updated_item = client.put(
            "/api/stations/checklists/chk_pm_micro_budget",
            json={"is_mandatory": False, "title": "Advisory budget check <= $10"},
        )
        assert updated_item.status_code == 200
        assert updated_item.json()["is_mandatory"] is False

        # Now evaluation passes because the failing check is advisory
        eval_pass = client.post("/api/nodes/node_l0_vendor_onboarding/evaluate-checklist")
        assert eval_pass.status_code == 200
        pass_receipt = eval_pass.json()
        assert pass_receipt["passed"] is True

        # 7. DELETE: Delete checklist item and layer
        del_item = client.delete("/api/stations/checklists/chk_pm_micro_budget")
        assert del_item.status_code == 200
        assert del_item.json()["deleted"] is True

        del_layer = client.delete("/api/stations/layers/layer_pm_4_security")
        assert del_layer.status_code == 200
        assert del_layer.json()["deleted"] is True


def test_action_type_and_sdd_api_endpoints(tmp_path: Path):
    """Verify live REST API endpoints for Action Types and SDD EARS requirements parsing."""
    db_file = tmp_path / "test_action_api.db"
    app = create_app(db_file)
    with TestClient(app) as client:
        # 1. Register ActionTypeContract
        contract_payload = {
            "action_id": "placid.eng.compile_task",
            "station_id": 4,
            "version": "1.0.0",
            "allowed_roles": ["DevAgent", "LeadArchitect"],
            "description": "Bounded coding execution unit.",
            "parameters": [
                {"name": "task_id", "type": "string", "required": True},
                {"name": "branch_name", "type": "string", "required": True, "validation_regex": "^feat/[a-z0-9_-]+$"}
            ],
            "preconditions": [
                {
                    "rule_id": "r_risk_gate",
                    "expression": "context.get('risk_score', 1.0) < 0.3",
                    "failure_behavior": "ABORT"
                }
            ],
            "verification_gate": {"command": "python -c \"exit(0)\"", "expected_exit_code": 0},
            "side_effects": ["git_worktree", "build_cache"]
        }
        reg_resp = client.post("/api/action-types", json=contract_payload)
        assert reg_resp.status_code == 200
        assert reg_resp.json()["status"] == "registered"

        # 2. Get registered contract
        get_resp = client.get("/api/action-types/placid.eng.compile_task")
        assert get_resp.status_code == 200
        assert get_resp.json()["action_id"] == "placid.eng.compile_task"

        # 3. Execute with high risk (0.8) -> Precondition blocks execution
        exec_fail_resp = client.post(
            "/api/action-types/placid.eng.compile_task/execute",
            json={
                "action_id": "placid.eng.compile_task",
                "caller_role": "DevAgent",
                "parameters": {"task_id": "TASK-101", "branch_name": "feat/payment-gateway"},
                "context": {"risk_score": 0.8}
            }
        )
        assert exec_fail_resp.status_code == 200
        fail_data = exec_fail_resp.json()
        assert fail_data["status"] == "PRECONDITION_FAILED"
        assert len(fail_data["evidence_hash"]) == 64

        # 4. Execute with low risk (0.1) -> Execution succeeds with exit code 0
        exec_ok_resp = client.post(
            "/api/action-types/placid.eng.compile_task/execute",
            json={
                "action_id": "placid.eng.compile_task",
                "caller_role": "DevAgent",
                "parameters": {"task_id": "TASK-101", "branch_name": "feat/payment-gateway"},
                "context": {"risk_score": 0.1}
            }
        )
        assert exec_ok_resp.status_code == 200
        ok_data = exec_ok_resp.json()
        assert ok_data["status"] == "SUCCESS"
        assert ok_data["gate_exit_code"] == 0

        # 5. Parse SDD EARS requirements
        sdd_resp = client.post(
            "/api/sdd/parse-ears",
            json={
                "markdown_content": (
                    "# Core Requirements\n"
                    "* [REQ-AUTH-01] When credentials are submitted, the auth provider shall issue an RS256 JWT.\n"
                    "* [REQ-AUTH-02] The token issuer shall sign payloads using SHA-256.\n"
                )
            }
        )
        assert sdd_resp.status_code == 200
        sdd_data = sdd_resp.json()
        assert len(sdd_data["requirements"]) == 2
        assert len(sdd_data["tasks"]) == 2
        assert sdd_data["summary"]["ears_compliance_rate"] == "100.0%"
