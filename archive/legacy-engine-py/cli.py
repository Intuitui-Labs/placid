"""
Unified Agentic Graph CLI (`uag`)
=================================
Terminal interface to inspect the canonical SQLite+DuckDB graph, export verified
XState 6.0.0-beta.4 navigation statecharts, intake user requirements end-to-end
into specs/architecture/tech-stack/UX transitions, and dogfood new features
through the 5-station Poka-Yoke Factory Line (`pm -> ba -> architect -> ux -> runtime -> verified`).
"""

from __future__ import annotations

import argparse
import json
import sys
import tempfile
from collections.abc import Callable
from pathlib import Path
from typing import Any

from fastapi.testclient import TestClient

if str(Path(__file__).resolve().parent) not in sys.path:
    sys.path.insert(0, str(Path(__file__).resolve().parent))

from app import DEFAULT_DB_PATH, create_app  # noqa: E402

if hasattr(sys.stdout, "reconfigure"):
    sys.stdout.reconfigure(encoding="utf-8")


def build_dogfood_feature_payload(node_id: str = "node_l1_vendor_portal_ux") -> dict[str, Any]:
    """Construct a complete feature node showcasing Screen A -> B -> C -> Back -> A."""
    return {
        "node_id": node_id,
        "title": "Vendor Self-Service Portal & Back-Stack Flow",
        "parent_node_id": "node_l0_vendor_onboarding",
        "layer_depth": 1,
        "pm": {
            "goal": "Let verified suppliers submit invoices with predictable back-navigation.",
            "kpis": ["Zero orphan screens", "100% deterministic back-stack accuracy"],
            "budget_cap_usd": 200.0,
            "scope_approved": True,
        },
        "ba": {
            "rule_version": "v1.0.0",
            "acceptance_criteria": [
                "Screen A (portal_home) -> Screen B (invoice_upload) -> Screen C (submit_receipt).",
                "Pressing Back from Screen C returns directly to Screen A (portal_home).",
            ],
            "jdm_decision_model": None,
        },
        "projm": {
            "owner_role": "UX Lead & Frontend Engineer",
            "sla_ms": 3000,
            "dependencies": ["node_l0_vendor_onboarding"],
            "escalation_target": "Product Manager (HITL)",
        },
        "architect": {
            "allowed_input_fields": ["vendor_id", "invoice_id", "amount_usd"],
            "allowed_tools": ["zen_engine_jdm", "xstate_exporter"],
            "output_fields": ["submission_status", "receipt"],
        },
        "ux": {
            "initial_screen_id": "portal_home",
            "screens": [
                {
                    "screen_id": "portal_home",
                    "route_path": "/portal",
                    "back_target": None,
                    "error_fallback": "portal_home",
                    "a11y_landmark": "main",
                    "transitions": [
                        {"event": "OPEN_UPLOAD", "target_screen_id": "invoice_upload"}
                    ],
                },
                {
                    "screen_id": "invoice_upload",
                    "route_path": "/portal/upload",
                    "back_target": "portal_home",
                    "error_fallback": "portal_home",
                    "a11y_landmark": "main",
                    "transitions": [
                        {"event": "CONFIRM_SUBMIT", "target_screen_id": "submit_receipt"}
                    ],
                },
                {
                    "screen_id": "submit_receipt",
                    "route_path": "/portal/receipt",
                    "back_target": "portal_home",
                    "error_fallback": "invoice_upload",
                    "a11y_landmark": "region",
                    "transitions": [],
                },
            ],
        },
        "router": {
            "enabled_tiers": ["tier0_jdm", "tier2_slm", "tier3_frontier_hitl"],
            "slm_confidence_threshold": 0.85,
            "hitl_blast_radius_usd": 25000.0,
        },
        "qa_audit": {
            "test_assertions": [
                "Playwright verifies portal_home -> invoice_upload -> submit_receipt -> BACK -> portal_home"
            ],
            "receipts": [],
        },
    }


def _run_with_client(
    db_path: Path | None,
    default_db_name: str,
    fn: Callable[[TestClient], dict[str, Any]],
) -> dict[str, Any]:
    if db_path is None:
        with tempfile.TemporaryDirectory() as tmp_dir:
            with TestClient(create_app(Path(tmp_dir) / default_db_name)) as client:
                return fn(client)
    with TestClient(create_app(db_path)) as client:
        return fn(client)


def run_dogfood_feature(db_path: Path | None = None) -> dict[str, Any]:
    """Drive a new feature through all 5 Factory Line QA gates and export XState 6.0.0-beta.4."""
    return _run_with_client(db_path, "dogfood_factory.db", _execute_dogfood)


def run_requirement_intake(
    requirement_text: str,
    recorded_items: list[str] | None = None,
    db_path: Path | None = None,
) -> dict[str, Any]:
    """Capture `record(a,b,c)`, synthesize specs/arch/tech-stack/UX, advance gates, and return Dev Handover."""

    def _execute_intake(client: TestClient) -> dict[str, Any]:
        resp = client.post(
            "/api/requirements/intake",
            json={
                "requirement_text": requirement_text,
                "recorded_items": recorded_items,
                "auto_advance": True,
            },
        )
        if resp.status_code != 201:
            raise RuntimeError(f"POST /api/requirements/intake failed ({resp.status_code}): {resp.text}")
        return resp.json()

    return _run_with_client(db_path, "intake_factory.db", _execute_intake)


def _execute_dogfood(client: TestClient) -> dict[str, Any]:
    node_payload = build_dogfood_feature_payload()
    node_id = node_payload["node_id"]

    created = client.post("/api/nodes", json=node_payload)
    if created.status_code != 201:
        raise RuntimeError(f"POST /api/nodes failed ({created.status_code}): {created.text}")

    gate_steps: list[dict[str, Any]] = []
    for _ in range(5):
        resp = client.post(f"/api/nodes/{node_id}/advance")
        if resp.status_code != 200:
            raise RuntimeError(f"Station gate failed ({resp.status_code}): {resp.text}")
        data = resp.json()
        gate_steps.append(
            {
                "from": data["previous_station"],
                "to": data["current_station"],
                "checks": data["gate_receipt"]["checks"],
            }
        )

    xstate_resp = client.get(f"/api/nodes/{node_id}/xstate").json()
    edges_resp = client.get("/api/graph/edges").json()
    nav_edges = [
        e
        for e in edges_resp
        if e["edge_type"] in ("NAVIGATES_TO", "BACK_TARGET")
        and e["metadata"].get("owner_node_id") == node_id
    ]
    return {
        "node_id": node_id,
        "final_station": gate_steps[-1]["to"],
        "gate_steps": gate_steps,
        "nav_and_back_edges_count": len(nav_edges),
        "xstate_export": xstate_resp,
    }


def main() -> None:
    parser = argparse.ArgumentParser(prog="uag", description="Unified Agentic Graph CLI")
    sub = parser.add_subparsers(dest="command", required=True)

    p_status = sub.add_parser("status", help="Inspect canonical nodes and current stations")
    p_status.add_argument("--db", type=Path, default=DEFAULT_DB_PATH)

    p_xstate = sub.add_parser("export-xstate", help="Export verified XState 6.0.0-beta.4 machine for a node")
    p_xstate.add_argument("node_id")
    p_xstate.add_argument("--db", type=Path, default=DEFAULT_DB_PATH)

    p_dogfood = sub.add_parser(
        "dogfood-feature",
        help="Dogfood registering and gating a new ux_navigation feature through all 5 stations",
    )
    p_dogfood.add_argument("--db", type=Path, default=None)

    p_intake = sub.add_parser(
        "intake",
        help="Record(a,b,c) requirement -> understand -> specs/arch/tech-stack/UX -> verified Dev Handover",
    )
    p_intake.add_argument("requirement_text")
    p_intake.add_argument("--items", nargs="+", default=None)
    p_intake.add_argument("--db", type=Path, default=None)

    p_fc = sub.add_parser(
        "failure-conditions",
        help="CRUD failure points and conditions for each station and role",
    )
    p_fc.add_argument("action", choices=["list", "get", "add", "update", "delete"])
    p_fc.add_argument("--id", dest="condition_id", default=None)
    p_fc.add_argument("--station", default=None)
    p_fc.add_argument("--role", default=None)
    p_fc.add_argument("--name", default=None)
    p_fc.add_argument("--field-path", default=None)
    p_fc.add_argument("--operator", default="not_empty")
    p_fc.add_argument("--expected", default=None)
    p_fc.add_argument("--error-message", default=None)
    p_fc.add_argument("--severity", choices=["blocking", "warning"], default="blocking")
    p_fc.add_argument("--disable", action="store_true", default=False)
    p_fc.add_argument("--enable", action="store_true", default=False)
    p_fc.add_argument("--db", type=Path, default=DEFAULT_DB_PATH)

    p_hier = sub.add_parser(
        "hierarchy",
        help="Inspect and manage station work layers and hierarchical checklists",
    )
    p_hier.add_argument("action", choices=["list", "add-layer", "add-item", "check"])
    p_hier.add_argument("--station", default=None)
    p_hier.add_argument("--node-id", default=None)
    p_hier.add_argument("--layer-id", default=None)
    p_hier.add_argument("--layer-num", type=int, default=1)
    p_hier.add_argument("--role", default="pm")
    p_hier.add_argument("--name", default=None)
    p_hier.add_argument("--title", default=None)
    p_hier.add_argument("--item-id", default=None)
    p_hier.add_argument("--field-path", default=None)
    p_hier.add_argument("--operator", default="not_empty")
    p_hier.add_argument("--expected", default=None)
    p_hier.add_argument("--advisory", action="store_true", default=False)
    p_hier.add_argument("--db", type=Path, default=DEFAULT_DB_PATH)

    args = parser.parse_args()

    if args.command == "status":
        with TestClient(create_app(args.db)) as client:
            nodes = client.get("/api/nodes").json()
            edges = client.get("/api/graph/edges").json()
        summary = [
            {
                "node_id": n["node_id"],
                "layer_depth": n["layer_depth"],
                "current_station": n["station_status"]["current_station"],
                "screens": len(n["ux"]["screens"]),
            }
            for n in nodes
        ]
        print(json.dumps({"nodes": summary, "total_edges": len(edges)}, indent=2))

    elif args.command == "export-xstate":
        with TestClient(create_app(args.db)) as client:
            resp = client.get(f"/api/nodes/{args.node_id}/xstate")
            if resp.status_code != 200:
                raise SystemExit(f"Error {resp.status_code}: {resp.text}")
            print(json.dumps(resp.json(), indent=2))

    elif args.command == "dogfood-feature":
        report = run_dogfood_feature(args.db)
        print(json.dumps(report, indent=2))

    elif args.command == "intake":
        handover = run_requirement_intake(args.requirement_text, args.items, args.db)
        print(json.dumps(handover, indent=2))

    elif args.command == "failure-conditions":
        with TestClient(create_app(args.db)) as client:
            if args.action == "list":
                params: dict[str, Any] = {}
                if args.station:
                    params["station"] = args.station
                if args.role:
                    params["role"] = args.role
                resp = client.get("/api/failure-conditions", params=params)
                print(json.dumps(resp.json(), indent=2))

            elif args.action == "get":
                if not args.condition_id:
                    raise SystemExit("Error: --id <condition_id> required for 'get'")
                resp = client.get(f"/api/failure-conditions/{args.condition_id}")
                if resp.status_code != 200:
                    raise SystemExit(f"Error {resp.status_code}: {resp.text}")
                print(json.dumps(resp.json(), indent=2))

            elif args.action == "add":
                if not (args.station and args.role and args.name and args.field_path and args.error_message):
                    raise SystemExit(
                        "Error: --station, --role, --name, --field-path, and --error-message required for 'add'"
                    )
                exp_val = None
                if args.expected is not None:
                    try:
                        exp_val = json.loads(args.expected)
                    except Exception:
                        exp_val = args.expected
                payload = {
                    "condition_id": args.condition_id,
                    "station": args.station,
                    "role": args.role,
                    "name": args.name,
                    "field_path": args.field_path,
                    "operator": args.operator,
                    "expected_value": exp_val,
                    "error_message": args.error_message,
                    "severity": args.severity,
                    "is_enabled": not args.disable,
                }
                resp = client.post("/api/failure-conditions", json=payload)
                if resp.status_code != 201:
                    raise SystemExit(f"Error {resp.status_code}: {resp.text}")
                print(json.dumps(resp.json(), indent=2))

            elif args.action == "update":
                if not args.condition_id:
                    raise SystemExit("Error: --id <condition_id> required for 'update'")
                updates: dict[str, Any] = {}
                if args.name is not None:
                    updates["name"] = args.name
                if args.field_path is not None:
                    updates["field_path"] = args.field_path
                if args.operator is not None:
                    updates["operator"] = args.operator
                if args.expected is not None:
                    try:
                        updates["expected_value"] = json.loads(args.expected)
                    except Exception:
                        updates["expected_value"] = args.expected
                if args.error_message is not None:
                    updates["error_message"] = args.error_message
                if args.disable:
                    updates["is_enabled"] = False
                elif args.enable:
                    updates["is_enabled"] = True
                resp = client.put(f"/api/failure-conditions/{args.condition_id}", json=updates)
                if resp.status_code != 200:
                    raise SystemExit(f"Error {resp.status_code}: {resp.text}")
                print(json.dumps(resp.json(), indent=2))

            elif args.action == "delete":
                if not args.condition_id:
                    raise SystemExit("Error: --id <condition_id> required for 'delete'")
                resp = client.delete(f"/api/failure-conditions/{args.condition_id}")
                if resp.status_code != 200:
                    raise SystemExit(f"Error {resp.status_code}: {resp.text}")
                print(json.dumps(resp.json(), indent=2))

    elif args.command == "hierarchy":
        with TestClient(create_app(args.db)) as client:
            if args.action == "list":
                if args.station:
                    resp = client.get(f"/api/stations/{args.station}/hierarchy")
                else:
                    resp = client.get("/api/stations/hierarchy")
                if resp.status_code != 200:
                    raise SystemExit(f"Error {resp.status_code}: {resp.text}")
                print(json.dumps(resp.json(), indent=2))

            elif args.action == "add-layer":
                if not (args.station and args.name):
                    raise SystemExit("Error: --station and --name required for 'add-layer'")
                payload = {
                    "layer_id": args.layer_id,
                    "station": args.station,
                    "layer_num": args.layer_num,
                    "name": args.name,
                    "role": args.role,
                }
                resp = client.post(f"/api/stations/{args.station}/layers", json=payload)
                if resp.status_code != 201:
                    raise SystemExit(f"Error {resp.status_code}: {resp.text}")
                print(json.dumps(resp.json(), indent=2))

            elif args.action == "add-item":
                if not (args.station and args.layer_id and args.title and args.field_path):
                    raise SystemExit(
                        "Error: --station, --layer-id, --title, and --field-path required for 'add-item'"
                    )
                exp_val = None
                if args.expected is not None:
                    try:
                        exp_val = json.loads(args.expected)
                    except Exception:
                        exp_val = args.expected
                payload = {
                    "item_id": args.item_id,
                    "station": args.station,
                    "layer_id": args.layer_id,
                    "title": args.title,
                    "field_path": args.field_path,
                    "operator": args.operator,
                    "expected_value": exp_val,
                    "is_mandatory": not args.advisory,
                    "role": args.role,
                }
                resp = client.post(f"/api/stations/{args.station}/checklists", json=payload)
                if resp.status_code != 201:
                    raise SystemExit(f"Error {resp.status_code}: {resp.text}")
                print(json.dumps(resp.json(), indent=2))

            elif args.action == "check":
                if not args.node_id:
                    raise SystemExit("Error: --node-id required for 'check'")
                resp = client.post(f"/api/nodes/{args.node_id}/evaluate-checklist")
                if resp.status_code != 200:
                    raise SystemExit(f"Error {resp.status_code}: {resp.text}")
                print(json.dumps(resp.json(), indent=2))


if __name__ == "__main__":
    main()
