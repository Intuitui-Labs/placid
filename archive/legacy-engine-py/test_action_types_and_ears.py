"""
Tests for Placid Industrial Action Type Kinetic Runtime and SDD EARS Parser
===========================================================================
Verifies:
  1. EARS pattern parsing (Ubiquitous, Event-driven, State-driven, Optional, Unwanted).
  2. SDD Task Decomposition (<100 LoC constraint, requirement linkage).
  3. ActionTypeContract registration and retrieval.
  4. Precondition enforcement (ABORT behavior on predicate failure).
  5. Parameter type & regex validation.
  6. Verification gate execution (Poka-Yoke exit code 0).
  7. Cryptographic evidence receipt generation (SHA-256).
"""

import sys
import tempfile
from pathlib import Path

import pytest
from action_types import (
    ActionExecutionRequest,
    ActionTypeContract,
    ActionTypeEngine,
    ActionTypeParameter,
    ActionTypePrecondition,
)
from sdd_ears import EARSParser, EARSRequirement


@pytest.fixture
def temp_engine():
    with tempfile.NamedTemporaryFile(suffix=".db", delete=False) as f:
        db_path = Path(f.name)
    engine = ActionTypeEngine(db_path=db_path)
    yield engine
    try:
        db_path.unlink()
    except Exception:
        pass


# ==============================================================================
# 1. EARS PARSER TESTS
# ==============================================================================

def test_ears_parser_all_five_patterns():
    # 1. Ubiquitous
    req1 = EARSParser.parse_clause(
        "The authentication service shall enforce bcrypt hashing on all passwords.",
        req_id="REQ-001"
    )
    assert req1.pattern == "ubiquitous"
    assert req1.system_name == "authentication service"
    assert "bcrypt hashing" in req1.system_response

    # 2. Event-driven
    req2 = EARSParser.parse_clause(
        "When an invalid password is submitted 5 times, the identity engine shall lock the account for 15 minutes.",
        req_id="REQ-002"
    )
    assert req2.pattern == "event_driven"
    assert req2.trigger == "an invalid password is submitted 5 times"
    assert req2.system_name == "identity engine"
    assert "lock the account" in req2.system_response

    # 3. State-driven
    req3 = EARSParser.parse_clause(
        "While in maintenance mode, the API gateway shall reject incoming non-admin requests with HTTP 503.",
        req_id="REQ-003"
    )
    assert req3.pattern == "state_driven"
    assert req3.state == "in maintenance mode"
    assert req3.system_name == "API gateway"
    assert "reject incoming non-admin requests" in req3.system_response

    # 4. Optional
    req4 = EARSParser.parse_clause(
        "Where multi-factor authentication is enabled, the auth router shall issue a TOTP challenge.",
        req_id="REQ-004"
    )
    assert req4.pattern == "optional"
    assert req4.feature == "multi-factor authentication is enabled"
    assert req4.system_name == "auth router"
    assert "issue a TOTP challenge" in req4.system_response

    # 5. Unwanted / Error
    req5 = EARSParser.parse_clause(
        "If the database connection times out, then the retry handler shall log a critical alert and return a cached response.",
        req_id="REQ-005"
    )
    assert req5.pattern == "unwanted"
    assert req5.error_condition == "the database connection times out"
    assert req5.system_name == "retry handler"
    assert "log a critical alert" in req5.system_response


def test_ears_task_decomposition_atomic_constraint():
    markdown_spec = """
    # Payment Gateway Requirements
    * [REQ-PAY-01] When a customer clicks checkout, the payment orchestrator shall validate basket items against inventory.
    * [REQ-PAY-02] While processing a transaction, the ledger service shall hold an idempotent distributed lock.
    * [REQ-PAY-03] The compliance auditor shall record all transactions exceeding $10,000 into the immutable ledger.
    """
    bundle = EARSParser.compile_sdd_bundle(markdown_spec)
    assert bundle.summary["total_requirements"] == 3
    assert bundle.summary["total_tasks"] == 3
    assert bundle.summary["ears_compliance_rate"] == "100.0%"

    # Check task atomic constraints (<100 LoC)
    for task in bundle.tasks:
        assert task.estimated_loc <= 100
        assert task.req_id.startswith("REQ-PAY")
        assert "Unit test asserting" in task.verification_criteria


# ==============================================================================
# 2. ACTION TYPE KINETIC ENGINE TESTS
# ==============================================================================

def test_action_type_registration_and_retrieval(temp_engine):
    contract = ActionTypeContract(
        action_id="placid.dev.compile_module",
        station_id=4,
        version="1.2.0",
        allowed_roles=["DevAgent", "LeadArchitect"],
        description="Compiles target module and verifies compiler diagnostics.",
        parameters=[
            ActionTypeParameter(name="module_name", type="string", required=True),
            ActionTypeParameter(name="optimization_level", type="int", required=False, default=2),
            ActionTypeParameter(name="commit_sha", type="string", required=True, validation_regex=r"^[0-9a-f]{7,40}$"),
        ],
        preconditions=[
            ActionTypePrecondition(
                rule_id="r_budget_check",
                expression="context.get('budget_remaining_usd', 0) > 10.0",
                failure_behavior="ABORT"
            )
        ],
        verification_gate={"command": "python -c \"exit(0)\"", "expected_exit_code": 0},
        side_effects=["modules_compiled", "build_artifacts"]
    )
    temp_engine.register_action(contract)

    retrieved = temp_engine.get_action("placid.dev.compile_module")
    assert retrieved is not None
    assert retrieved.action_id == "placid.dev.compile_module"
    assert retrieved.station_id == 4
    assert len(retrieved.parameters) == 3
    assert len(retrieved.preconditions) == 1
    assert retrieved.verification_gate["expected_exit_code"] == 0


def test_action_type_precondition_abort_blocks_execution(temp_engine):
    contract = ActionTypeContract(
        action_id="placid.qa.deploy_staging",
        station_id=5,
        allowed_roles=["QAEngineer", "LeadArchitect"],
        parameters=[
            ActionTypeParameter(name="service", type="string", required=True)
        ],
        preconditions=[
            ActionTypePrecondition(
                rule_id="r_risk_gate",
                expression="context.get('risk_score', 1.0) < 0.25",
                failure_behavior="ABORT"
            )
        ]
    )
    temp_engine.register_action(contract)

    # 1. Attempt with High Risk (0.85) -> Must ABORT
    req_fail = ActionExecutionRequest(
        action_id="placid.qa.deploy_staging",
        caller_role="QAEngineer",
        parameters={"service": "auth-service"},
        context={"risk_score": 0.85}
    )
    res_fail = temp_engine.execute_action(req_fail)
    assert res_fail.status == "PRECONDITION_FAILED"
    assert "Precondition failed [r_risk_gate]" in res_fail.error_message
    assert len(res_fail.evidence_hash) == 64

    # 2. Attempt with Safe Risk (0.10) -> Must SUCCEED
    req_pass = ActionExecutionRequest(
        action_id="placid.qa.deploy_staging",
        caller_role="QAEngineer",
        parameters={"service": "auth-service"},
        context={"risk_score": 0.10}
    )
    res_pass = temp_engine.execute_action(req_pass)
    assert res_pass.status == "SUCCESS"
    assert res_pass.error_message is None


def test_action_type_parameter_regex_and_role_security(temp_engine):
    contract = ActionTypeContract(
        action_id="placid.core.database_migrate",
        station_id=4,
        allowed_roles=["LeadArchitect"],
        parameters=[
            ActionTypeParameter(
                name="target_version",
                type="string",
                required=True,
                validation_regex=r"^v\d+\.\d+\.\d+$"
            )
        ]
    )
    temp_engine.register_action(contract)

    # 1. Unauthorized role
    req_unauth = ActionExecutionRequest(
        action_id="placid.core.database_migrate",
        caller_role="DevAgent",  # DevAgent is not allowed
        parameters={"target_version": "v1.0.0"}
    )
    res_unauth = temp_engine.execute_action(req_unauth)
    assert res_unauth.status == "VALIDATION_FAILED"
    assert "not authorized" in res_unauth.error_message

    # 2. Authorized role but Invalid regex ('version-one' doesn't match ^v\d+\.\d+\.\d+$)
    req_bad_param = ActionExecutionRequest(
        action_id="placid.core.database_migrate",
        caller_role="LeadArchitect",
        parameters={"target_version": "version-one"}
    )
    res_bad_param = temp_engine.execute_action(req_bad_param)
    assert res_bad_param.status == "VALIDATION_FAILED"
    assert "failed regex" in res_bad_param.error_message

    # 3. Valid role and valid regex
    req_ok = ActionExecutionRequest(
        action_id="placid.core.database_migrate",
        caller_role="LeadArchitect",
        parameters={"target_version": "v2.4.0"}
    )
    res_ok = temp_engine.execute_action(req_ok)
    assert res_ok.status == "SUCCESS"


def test_action_type_verification_gate_exit_code_enforcement(temp_engine):
    # Setup action with a verification gate that executes python exiting with 1 (simulated test failure)
    contract = ActionTypeContract(
        action_id="placid.ci.run_linter",
        station_id=5,
        allowed_roles=["DevAgent"],
        parameters=[
            ActionTypeParameter(name="path", type="string", required=True)
        ],
        verification_gate={
            "command": f'"{sys.executable}" -c "import sys; sys.exit(1)"',
            "expected_exit_code": 0
        }
    )
    temp_engine.register_action(contract)

    req = ActionExecutionRequest(
        action_id="placid.ci.run_linter",
        caller_role="DevAgent",
        parameters={"path": "src/"}
    )
    res = temp_engine.execute_action(req)
    assert res.status == "GATE_FAILED"
    assert res.gate_exit_code == 1
    assert "Verification gate failed" in res.error_message


def test_action_type_configurable_policy_escalate_to_human(temp_engine):
    contract = ActionTypeContract(
        action_id="placid.governance.deploy_prod",
        station_id=6,
        allowed_roles=["LeadArchitect", "DevOps"],
        parameters=[
            ActionTypeParameter(name="cluster", type="string", required=True)
        ],
        preconditions=[
            ActionTypePrecondition(
                rule_id="r_compliance_audit",
                expression="context.get('audit_clearance', False) is True",
                failure_behavior="ABORT"  # Default is ABORT
            )
        ]
    )
    temp_engine.register_action(contract)

    # 1. Without override: Defaults to ABORT
    req_abort = ActionExecutionRequest(
        action_id="placid.governance.deploy_prod",
        caller_role="LeadArchitect",
        parameters={"cluster": "prod-useast-1"},
        context={"audit_clearance": False}
    )
    res_abort = temp_engine.execute_action(req_abort)
    assert res_abort.status == "PRECONDITION_FAILED"

    # 2. Configurable Policy Override: ESCALATE_TO_HUMAN
    req_escalate = ActionExecutionRequest(
        action_id="placid.governance.deploy_prod",
        caller_role="LeadArchitect",
        parameters={"cluster": "prod-useast-1"},
        context={"audit_clearance": False},
        failure_policy_overrides={"r_compliance_audit": "ESCALATE_TO_HUMAN"}
    )
    res_escalate = temp_engine.execute_action(req_escalate)
    assert res_escalate.status == "ESCALATED_TO_HUMAN"
    assert res_escalate.escalation_details is not None
    assert res_escalate.escalation_details["required_role"] == "LeadArchitect"
    assert res_escalate.escalation_details["rule_id"] == "r_compliance_audit"
    assert len(res_escalate.evidence_hash) == 64


def test_action_type_configurable_policy_fallback(temp_engine):
    contract = ActionTypeContract(
        action_id="placid.compute.allocate_cluster",
        station_id=4,
        allowed_roles=["DevAgent"],
        parameters=[
            ActionTypeParameter(name="instance_type", type="string", required=True),
            ActionTypeParameter(name="node_count", type="int", required=True)
        ],
        preconditions=[
            ActionTypePrecondition(
                rule_id="r_gpu_quota",
                expression="params.get('instance_type') != 'g4dn.xlarge' or context.get('gpu_quota_available', False) is True",
                failure_behavior="ABORT"
            )
        ]
    )
    temp_engine.register_action(contract)

    # Precondition fails (GPU quota not available for g4dn.xlarge), but fallback parameters provided
    req_fallback = ActionExecutionRequest(
        action_id="placid.compute.allocate_cluster",
        caller_role="DevAgent",
        parameters={"instance_type": "g4dn.xlarge", "node_count": 2},
        context={"gpu_quota_available": False},
        default_failure_policy="RETRY_WITH_FALLBACK",
        fallback_parameters={"instance_type": "c5.xlarge", "node_count": 4}
    )
    res = temp_engine.execute_action(req_fallback, handler=lambda p: {"allocated": p["instance_type"]})
    assert res.status == "FALLBACK_TRIGGERED"
    assert res.output["_fallback_applied"] is True
    assert res.output["allocated"] == "c5.xlarge"
    assert len(res.evidence_hash) == 64

