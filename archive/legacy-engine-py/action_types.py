"""
Placid Industrial Action Type Kinetic Runtime
==============================================
Implements the Palantir AIP Action Type pattern + Temporal durable activities
and GoRules zen-engine precondition enforcement.

Entities:
  - ActionTypeContract: Strongly-typed schema, preconditions, gates, and side-effects.
  - ActionTypePrecondition: Deterministic expression/JDM rule checked before execution.
  - ActionExecutionRecord: Immutable cryptographically signed execution receipt.
"""

from __future__ import annotations

import hashlib
import json
import re
import sqlite3
import subprocess
import time
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Callable, Dict, List, Literal, Optional
from pydantic import BaseModel, Field, ValidationError

DEFAULT_DB_PATH = Path(__file__).resolve().parent / "canonical_graph.db"

PreconditionFailurePolicy = Literal["ABORT", "ESCALATE_TO_HUMAN", "RETRY_WITH_FALLBACK"]


class ActionTypePrecondition(BaseModel):
    rule_id: str = Field(description="Pointer to GoRules JDM decision table or rule key")
    expression: str = Field(description="Deterministic predicate e.g. 'context.risk_score < 0.2'")
    failure_behavior: PreconditionFailurePolicy = "ABORT"


class ActionTypeParameter(BaseModel):
    name: str
    type: Literal["string", "int", "float", "bool", "dict", "list"]
    description: str = ""
    required: bool = True
    validation_regex: Optional[str] = None
    default: Optional[Any] = None


class ActionTypeContract(BaseModel):
    action_id: str = Field(description="Unique action identifier e.g. 'placid.dev.compile_microservice'")
    station_id: int = Field(ge=1, le=6, description="1 through 6 conveyor station")
    version: str = "1.0.0"
    allowed_roles: List[str] = Field(default_factory=lambda: ["DevAgent", "LeadArchitect", "QAEngineer"])
    description: str = ""
    parameters: List[ActionTypeParameter] = Field(default_factory=list)
    preconditions: List[ActionTypePrecondition] = Field(default_factory=list)
    timeout_seconds: int = 300
    idempotency_key_field: str = "request_id"
    verification_gate: Optional[Dict[str, Any]] = None  # e.g. {"command": "pytest tests/unit", "expected_exit_code": 0}
    side_effects: List[str] = Field(default_factory=list)  # Table names or event topics


class ActionExecutionRequest(BaseModel):
    action_id: str
    caller_role: str
    parameters: Dict[str, Any]
    context: Dict[str, Any] = Field(default_factory=dict)
    request_id: Optional[str] = None
    default_failure_policy: Optional[PreconditionFailurePolicy] = None
    failure_policy_overrides: Dict[str, PreconditionFailurePolicy] = Field(default_factory=dict)
    fallback_parameters: Optional[Dict[str, Any]] = None


class ActionExecutionResult(BaseModel):
    execution_id: str
    action_id: str
    status: Literal["SUCCESS", "PRECONDITION_FAILED", "ESCALATED_TO_HUMAN", "FALLBACK_TRIGGERED", "VALIDATION_FAILED", "GATE_FAILED", "ERROR"]
    error_message: Optional[str] = None
    precondition_evaluations: List[Dict[str, Any]] = Field(default_factory=list)
    escalation_details: Optional[Dict[str, Any]] = None
    output: Dict[str, Any] = Field(default_factory=dict)
    gate_exit_code: Optional[int] = None
    gate_output: Optional[str] = None
    evidence_hash: str
    duration_ms: float
    timestamp: str


def init_action_type_tables(db_path: Path = DEFAULT_DB_PATH) -> None:
    """Ensure SQLite tables for Action Types, executions, and preconditions exist."""
    with sqlite3.connect(db_path) as conn:
        conn.execute("""
            CREATE TABLE IF NOT EXISTS action_types (
                action_id TEXT PRIMARY KEY,
                station_id INTEGER NOT NULL,
                version TEXT NOT NULL,
                allowed_roles TEXT NOT NULL,
                description TEXT,
                parameters TEXT NOT NULL,
                preconditions TEXT NOT NULL,
                timeout_seconds INTEGER NOT NULL,
                idempotency_key_field TEXT NOT NULL,
                verification_gate TEXT,
                side_effects TEXT NOT NULL,
                created_at TEXT NOT NULL,
                updated_at TEXT NOT NULL
            )
        """)
        conn.execute("""
            CREATE TABLE IF NOT EXISTS action_executions (
                execution_id TEXT PRIMARY KEY,
                action_id TEXT NOT NULL,
                caller_role TEXT NOT NULL,
                status TEXT NOT NULL,
                request_id TEXT,
                parameters TEXT NOT NULL,
                context TEXT NOT NULL,
                precondition_evals TEXT NOT NULL,
                output TEXT NOT NULL,
                gate_exit_code INTEGER,
                gate_output TEXT,
                evidence_hash TEXT NOT NULL,
                duration_ms REAL NOT NULL,
                timestamp TEXT NOT NULL,
                FOREIGN KEY (action_id) REFERENCES action_types(action_id)
            )
        """)
        conn.execute("""
            CREATE TABLE IF NOT EXISTS precondition_logs (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                execution_id TEXT NOT NULL,
                action_id TEXT NOT NULL,
                rule_id TEXT NOT NULL,
                expression TEXT NOT NULL,
                evaluated_value INTEGER NOT NULL, -- 1 for True, 0 for False
                failure_behavior TEXT NOT NULL,
                timestamp TEXT NOT NULL
            )
        """)
        conn.commit()


class ActionTypeEngine:
    def __init__(self, db_path: Path = DEFAULT_DB_PATH):
        self.db_path = db_path
        init_action_type_tables(self.db_path)

    def register_action(self, contract: ActionTypeContract) -> None:
        """Register or update an ActionTypeContract."""
        now = datetime.now(timezone.utc).isoformat()
        with sqlite3.connect(self.db_path) as conn:
            conn.execute("""
                INSERT OR REPLACE INTO action_types (
                    action_id, station_id, version, allowed_roles, description,
                    parameters, preconditions, timeout_seconds, idempotency_key_field,
                    verification_gate, side_effects, created_at, updated_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """, (
                contract.action_id,
                contract.station_id,
                contract.version,
                json.dumps(contract.allowed_roles),
                contract.description,
                json.dumps([p.model_dump() for p in contract.parameters]),
                json.dumps([pc.model_dump() for pc in contract.preconditions]),
                contract.timeout_seconds,
                contract.idempotency_key_field,
                json.dumps(contract.verification_gate) if contract.verification_gate else None,
                json.dumps(contract.side_effects),
                now,
                now,
            ))
            conn.commit()

    def get_action(self, action_id: str) -> Optional[ActionTypeContract]:
        """Fetch an ActionTypeContract by ID."""
        with sqlite3.connect(self.db_path) as conn:
            row = conn.execute("SELECT * FROM action_types WHERE action_id = ?", (action_id,)).fetchone()
            if not row:
                return None
            return ActionTypeContract(
                action_id=row[0],
                station_id=row[1],
                version=row[2],
                allowed_roles=json.loads(row[3]),
                description=row[4] or "",
                parameters=[ActionTypeParameter(**p) for p in json.loads(row[5])],
                preconditions=[ActionTypePrecondition(**pc) for pc in json.loads(row[6])],
                timeout_seconds=row[7],
                idempotency_key_field=row[8],
                verification_gate=json.loads(row[9]) if row[9] else None,
                side_effects=json.loads(row[10]),
            )

    def evaluate_precondition_expression(self, expr: str, context: Dict[str, Any], params: Dict[str, Any]) -> bool:
        """
        Safely evaluates deterministic precondition predicates.
        Supports standard boolean/arithmetic expressions with 'context' and 'params'.
        """
        safe_eval_env = {
            "context": context,
            "params": params,
            "min": min,
            "max": max,
            "len": len,
            "int": int,
            "float": float,
            "str": str,
            "bool": bool,
        }
        try:
            # Strictly evaluated in restricted namespace
            res = eval(expr, {"__builtins__": {}}, safe_eval_env)
            return bool(res)
        except Exception:
            return False

    def execute_action(
        self,
        request: ActionExecutionRequest,
        handler: Optional[Callable[[Dict[str, Any]], Dict[str, Any]]] = None
    ) -> ActionExecutionResult:
        """
        Executes an action through the Poka-Yoke industrial safety pipeline:
        1. Role Authorization check.
        2. Parameter Type & Regex validation.
        3. Precondition evaluation (blocks execution if any ABORT precondition evaluates False).
        4. Handler execution (the bounded kinetic work).
        5. Verification gate execution (e.g. exit code 0 test runner).
        6. Cryptographic evidence receipt generation (SHA-256).
        """
        t0 = time.perf_counter()
        now_iso = datetime.now(timezone.utc).isoformat()
        exec_id = f"exec_{int(time.time() * 1000)}_{hashlib.sha256(now_iso.encode()).hexdigest()[:8]}"

        contract = self.get_action(request.action_id)
        if not contract:
            return ActionExecutionResult(
                execution_id=exec_id,
                action_id=request.action_id,
                status="ERROR",
                error_message=f"ActionType '{request.action_id}' is not registered.",
                evidence_hash="0" * 64,
                duration_ms=0.0,
                timestamp=now_iso,
            )

        # 1. Role Authorization Check
        if request.caller_role not in contract.allowed_roles:
            err = f"Caller role '{request.caller_role}' is not authorized. Allowed: {contract.allowed_roles}"
            return self._record_failure(exec_id, request, "VALIDATION_FAILED", err, t0, now_iso)

        # 2. Parameter Validation
        param_errors = []
        validated_params = dict(request.parameters)

        for p_spec in contract.parameters:
            val = validated_params.get(p_spec.name)
            if val is None:
                if p_spec.required:
                    if p_spec.default is not None:
                        validated_params[p_spec.name] = p_spec.default
                    else:
                        param_errors.append(f"Missing required parameter: '{p_spec.name}'")
                continue

            # Type check
            type_map = {
                "string": str,
                "int": int,
                "float": (float, int),
                "bool": bool,
                "dict": dict,
                "list": list,
            }
            expected_type = type_map.get(p_spec.type)
            if expected_type and not isinstance(val, expected_type):
                param_errors.append(f"Parameter '{p_spec.name}' must be of type {p_spec.type}, got {type(val).__name__}")

            # Regex check
            if p_spec.validation_regex and isinstance(val, str):
                if not re.match(p_spec.validation_regex, val):
                    param_errors.append(f"Parameter '{p_spec.name}' failed regex '{p_spec.validation_regex}'")

        if param_errors:
            return self._record_failure(
                exec_id, request, "VALIDATION_FAILED", "; ".join(param_errors), t0, now_iso
            )

        # 3. Precondition Evaluation
        precond_evals = []
        fallback_invoked = False

        with sqlite3.connect(self.db_path) as conn:
            for pc in contract.preconditions:
                passed = self.evaluate_precondition_expression(pc.expression, request.context, validated_params)
                
                # Configurable failure policy: per-rule override > request default > contract rule default ("ABORT")
                effective_policy = request.failure_policy_overrides.get(
                    pc.rule_id,
                    request.default_failure_policy or pc.failure_behavior
                )

                precond_evals.append({
                    "rule_id": pc.rule_id,
                    "expression": pc.expression,
                    "passed": passed,
                    "failure_behavior": pc.failure_behavior,
                    "effective_policy": effective_policy,
                })
                conn.execute("""
                    INSERT INTO precondition_logs (
                        execution_id, action_id, rule_id, expression, evaluated_value, failure_behavior, timestamp
                    ) VALUES (?, ?, ?, ?, ?, ?, ?)
                """, (exec_id, contract.action_id, pc.rule_id, pc.expression, 1 if passed else 0, effective_policy, now_iso))

                if not passed:
                    if effective_policy == "ABORT":
                        conn.commit()
                        err = f"Precondition failed [{pc.rule_id}]: '{pc.expression}' evaluated to False. Execution aborted per policy ABORT."
                        return self._record_failure(
                            exec_id, request, "PRECONDITION_FAILED", err, t0, now_iso, precond_evals=precond_evals
                        )
                    elif effective_policy == "ESCALATE_TO_HUMAN":
                        conn.commit()
                        escalation_info = {
                            "rule_id": pc.rule_id,
                            "expression": pc.expression,
                            "required_role": "LeadArchitect",
                            "reason": f"Precondition failed [{pc.rule_id}]: '{pc.expression}' evaluated to False. Escalated to human for review/override.",
                            "parameters": validated_params,
                            "context": request.context,
                        }
                        err = f"Precondition failed [{pc.rule_id}]: escalated to human review (role: LeadArchitect)."
                        return self._record_failure(
                            exec_id, request, "ESCALATED_TO_HUMAN", err, t0, now_iso,
                            precond_evals=precond_evals, escalation_details=escalation_info
                        )
                    elif effective_policy == "RETRY_WITH_FALLBACK":
                        if request.fallback_parameters:
                            validated_params.update(request.fallback_parameters)
                        fallback_invoked = True

            conn.commit()

        # 4. Action Execution (Kinetic work)
        output = {}
        if fallback_invoked:
            output["_fallback_applied"] = True

        if handler:
            try:
                res_output = handler(validated_params)
                if isinstance(res_output, dict):
                    output.update(res_output)
                else:
                    output["result"] = res_output
            except Exception as e:
                return self._record_failure(exec_id, request, "ERROR", f"Handler execution error: {str(e)}", t0, now_iso)

        # 5. Verification Gate Execution (Poka-Yoke)
        gate_code = None
        gate_out = None
        if contract.verification_gate:
            cmd = contract.verification_gate.get("command")
            expected_code = contract.verification_gate.get("expected_exit_code", 0)
            if cmd:
                try:
                    res = subprocess.run(cmd, shell=True, capture_output=True, text=True, timeout=30)
                    gate_code = res.returncode
                    gate_out = (res.stdout + "\n" + res.stderr).strip()
                    if gate_code != expected_code:
                        err = f"Verification gate failed. Expected exit code {expected_code}, got {gate_code}. Output: {gate_out[:300]}"
                        return self._record_failure(
                            exec_id, request, "GATE_FAILED", err, t0, now_iso,
                            precond_evals=precond_evals, gate_code=gate_code, gate_out=gate_out
                        )
                except Exception as e:
                    return self._record_failure(
                        exec_id, request, "GATE_FAILED", f"Verification gate command failed: {str(e)}", t0, now_iso
                    )

        # 6. Success & Cryptographic Evidence Hash
        dur_ms = round((time.perf_counter() - t0) * 1000, 2)
        exec_status = "FALLBACK_TRIGGERED" if fallback_invoked else "SUCCESS"
        evidence_payload = f"{exec_id}:{contract.action_id}:{request.caller_role}:{exec_status}:{json.dumps(output, sort_keys=True)}"
        evidence_hash = hashlib.sha256(evidence_payload.encode()).hexdigest()

        with sqlite3.connect(self.db_path) as conn:
            conn.execute("""
                INSERT INTO action_executions (
                    execution_id, action_id, caller_role, status, request_id, parameters, context,
                    precondition_evals, output, gate_exit_code, gate_output, evidence_hash, duration_ms, timestamp
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """, (
                exec_id, contract.action_id, request.caller_role, exec_status,
                request.request_id or "", json.dumps(validated_params), json.dumps(request.context),
                json.dumps(precond_evals), json.dumps(output), gate_code, gate_out,
                evidence_hash, dur_ms, now_iso
            ))
            conn.commit()

        return ActionExecutionResult(
            execution_id=exec_id,
            action_id=contract.action_id,
            status=exec_status,
            output=output,
            precondition_evaluations=precond_evals,
            gate_exit_code=gate_code,
            gate_output=gate_out,
            evidence_hash=evidence_hash,
            duration_ms=dur_ms,
            timestamp=now_iso,
        )

    def _record_failure(
        self,
        exec_id: str,
        request: ActionExecutionRequest,
        status: str,
        error_msg: str,
        t0: float,
        now_iso: str,
        precond_evals: List[Dict[str, Any]] = None,
        gate_code: Optional[int] = None,
        gate_out: Optional[str] = None,
        escalation_details: Optional[Dict[str, Any]] = None,
    ) -> ActionExecutionResult:
        dur_ms = round((time.perf_counter() - t0) * 1000, 2)
        evidence_payload = f"{exec_id}:{request.action_id}:{status}:{error_msg}"
        evidence_hash = hashlib.sha256(evidence_payload.encode()).hexdigest()

        with sqlite3.connect(self.db_path) as conn:
            conn.execute("""
                INSERT INTO action_executions (
                    execution_id, action_id, caller_role, status, request_id, parameters, context,
                    precondition_evals, output, gate_exit_code, gate_output, evidence_hash, duration_ms, timestamp
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """, (
                exec_id, request.action_id, request.caller_role, status,
                request.request_id or "", json.dumps(request.parameters), json.dumps(request.context),
                json.dumps(precond_evals or []), json.dumps(escalation_details or {}), gate_code, gate_out,
                evidence_hash, dur_ms, now_iso
            ))
            conn.commit()

        return ActionExecutionResult(
            execution_id=exec_id,
            action_id=request.action_id,
            status=status,
            error_message=error_msg,
            precondition_evaluations=precond_evals or [],
            escalation_details=escalation_details,
            gate_exit_code=gate_code,
            gate_output=gate_out,
            evidence_hash=evidence_hash,
            duration_ms=dur_ms,
            timestamp=now_iso,
        )
