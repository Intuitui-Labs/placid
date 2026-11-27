"""
Placid Station Role Knowledge Engine
====================================
Formalizes the operational doctrine, cognitive constraints, and execution boundaries
for each station on the industrial conveyor line.

Each Station Role Knowledge Pack provides:
  1. Role Title & Core Responsibilities
  2. First Principles & Mental Models
  3. Operational Boundaries, Constraints & Invariants
  4. 'What NOT to do' (Anti-patterns & Negative Guardrails)
  5. Allowed Kinetic Toolset (Action Types)
  6. Standard Station Workflows
  7. Multi-layer Checklists & Poka-Yoke Acceptance Criteria
  8. Work Organization & Ontology Search Facets
"""

from __future__ import annotations

from typing import Any, Dict, List, Literal, Optional
from pydantic import BaseModel, Field

StationName = Literal["pm", "ba", "architect", "ux", "runtime", "verified"]


class ChecklistRequirement(BaseModel):
    item_id: str
    name: str
    description: str
    target_field: str
    comparator: Literal["non_empty", "gte", "lte", "equals", "regex", "boolean_true"]
    expected_value: Any = None
    mandatory: bool = True


class RoleKnowledgePack(BaseModel):
    station: StationName
    role_title: str
    lens_name: str
    first_principles: List[str]
    operational_boundaries: List[str]
    what_not_to_do: List[str]
    allowed_action_types: List[str]
    workflows: List[str]
    checklists: List[ChecklistRequirement]
    search_facets: List[str]
    atomicity_constraint_loc: int = Field(default=100, description="Max LoC per atomic work unit")


# ==============================================================================
# CANONICAL STATION ROLE KNOWLEDGE PACKS
# ==============================================================================

STATION_KNOWLEDGE_PACKS: Dict[StationName, RoleKnowledgePack] = {
    "pm": RoleKnowledgePack(
        station="pm",
        role_title="Product Manager",
        lens_name="pm",
        first_principles=[
            "Economic Feasibility: Value creation must exceed cost of compute and delivery.",
            "Falsifiable Outcomes: Success must be defined by measurable, empirical KPIs, never vague ambitions.",
            "Blast-Radius Containment: Financial and operational commitments must have strict ceilings.",
            "Problem-Space Purity: Define the 'What' and 'Why'; fiercely guard against prescribing the 'How'."
        ],
        operational_boundaries=[
            "Must define a numeric budget_cap_usd strictly greater than 0.",
            "Must declare at least two measurable, empirical KPIs with quantifiable targets.",
            "Must explicitly set scope_approved = True before handing over to Station 2 (BA).",
            "Must identify the primary customer persona and operational stakeholders."
        ],
        what_not_to_do=[
            "DO NOT write pseudocode, database schemas, or API endpoint signatures (Architect domain).",
            "DO NOT create screen mockups, wireframes, or CSS designs (UX domain).",
            "DO NOT accept open-ended scope like 'make the system scalable and intuitive' without metrics.",
            "DO NOT permit scope changes once scope_approved is locked without a formal amendment ticket."
        ],
        allowed_action_types=[
            "placid.pm.create_charter",
            "placid.pm.approve_budget",
            "placid.pm.lock_scope",
            "placid.pm.add_kpi",
            "placid.pm.approve_charter"
        ],
        workflows=[
            "Intake raw problem statement -> Normalize customer pain points",
            "Define business boundaries -> Allocate budget ceiling and target completion timestamp",
            "Establish measurable KPIs -> Formulate explicit negative scope (out-of-scope boundaries)",
            "Execute placid.pm.approve_charter -> Advance conveyor to Station 2"
        ],
        checklists=[
            ChecklistRequirement(
                item_id="chk_pm_goal",
                name="Goal Defined",
                description="PM must declare a clear, non-empty business goal.",
                target_field="pm.goal",
                comparator="non_empty",
                mandatory=True
            ),
            ChecklistRequirement(
                item_id="chk_pm_budget",
                name="Budget Cap Allocated",
                description="PM must set a positive numeric budget cap in USD.",
                target_field="pm.budget_cap_usd",
                comparator="gte",
                expected_value=1.0,
                mandatory=True
            ),
            ChecklistRequirement(
                item_id="chk_pm_kpis",
                name="Empirical KPIs Set",
                description="PM must establish at least one measurable KPI.",
                target_field="pm.kpis",
                comparator="gte",
                expected_value=1,
                mandatory=True
            ),
            ChecklistRequirement(
                item_id="chk_pm_scope",
                name="Scope Formally Approved",
                description="PM must mark scope_approved = True to authorize downstream processing.",
                target_field="pm.scope_approved",
                comparator="boolean_true",
                mandatory=True
            )
        ],
        search_facets=["charter", "budget", "kpi", "scope", "customer_problem"],
        atomicity_constraint_loc=100
    ),

    "ba": RoleKnowledgePack(
        station="ba",
        role_title="Business Analyst",
        lens_name="ba",
        first_principles=[
            "Grammatical Precision: Requirements must follow EARS (Easy Approach to Requirements Syntax).",
            "Deterministic Rule Compilation: Complex business logic must be expressed in GoRules JDM decision tables, not LLM prompts.",
            "Zero Ambiguity: Every conditional must have an explicit trigger, state, feature, or error predicate.",
            "Zero Prose Slop: Eliminate subjective adjectives ('fast', 'easy', 'robust') with measurable thresholds."
        ],
        operational_boundaries=[
            "100% of functional requirements must conform to one of the 5 EARS patterns (Ubiquitous, Event, State, Optional, Unwanted).",
            "Every conditional branching rule must compile into a GoRules JDM JSON schema.",
            "Ambiguity score of all parsed clauses must not exceed 0.15.",
            "Must define at least one acceptance criterion per requirement."
        ],
        what_not_to_do=[
            "DO NOT write free-form narrative user stories that conceal edge cases.",
            "DO NOT prescribe programming languages, database engines, or frameworks (Architect domain).",
            "DO NOT leave error and timeout behaviors undefined ('happy path only' syndrome).",
            "DO NOT use passive voice without identifying the specific system component responsible."
        ],
        allowed_action_types=[
            "placid.ba.ingest_ears",
            "placid.ba.compile_jdm_table",
            "placid.ba.validate_spec_gaps",
            "placid.ba.allocate_analysis_worker"
        ],
        workflows=[
            "Ingest PM Charter -> Parse requirements into 5 EARS patterns",
            "Map state and event triggers to GoRules JDM decision matrix",
            "Execute adversarial spec-gap analysis to identify unhandled edge cases",
            "Attach acceptance criteria and rule version -> Advance conveyor to Station 3"
        ],
        checklists=[
            ChecklistRequirement(
                item_id="chk_ba_criteria",
                name="Acceptance Criteria Defined",
                description="BA must declare at least one verifiable acceptance criterion.",
                target_field="ba.acceptance_criteria",
                comparator="gte",
                expected_value=1,
                mandatory=True
            ),
            ChecklistRequirement(
                item_id="chk_ba_rule_version",
                name="Rule Version Tagged",
                description="BA must stamp the spec with a semantic rule version e.g. v1.0.0.",
                target_field="ba.rule_version",
                comparator="non_empty",
                mandatory=True
            ),
            ChecklistRequirement(
                item_id="chk_ba_spec_clauses",
                name="EARS Spec Clauses Present",
                description="BA must compile EARS requirement clauses into the specification.",
                target_field="ba.spec_clauses",
                comparator="gte",
                expected_value=1,
                mandatory=True
            )
        ],
        search_facets=["ears", "jdm_rule", "acceptance_criteria", "decision_table", "trigger"],
        atomicity_constraint_loc=100
    ),

    "architect": RoleKnowledgePack(
        station="architect",
        role_title="Lead Software Architect",
        lens_name="architect",
        first_principles=[
            "Hexagonal Decoupling: Domain logic must have zero knowledge of databases, networks, or UI frames.",
            "Contract-First Topology: No code is written without a strongly-typed OpenAPI 3.1 or Pydantic contract.",
            "Bounded Action Verbs: Agents are restricted to pre-authorized Action Types with cryptographic audit trails.",
            "Requisite Variety: System interfaces must match the requisite variety of the business state space."
        ],
        operational_boundaries=[
            "Must define allowed_input_fields, output_fields, and allowed_tools.",
            "Must declare C4-L2 components and storage topologies (SQLite OLTP + DuckDB 2.0.1 OLAP).",
            "Must define the security boundary and RBAC matrix for Action Types.",
            "Dependencies between C4 components must form a Directed Acyclic Graph (DAG)."
        ],
        what_not_to_do=[
            "DO NOT write ad-hoc monolithic business scripts that bypass Action Type contracts.",
            "DO NOT permit wildcard schema fields (e.g. Any or unconstrained dicts without schemas).",
            "DO NOT introduce unpinned external dependencies or unsanctioned native binaries.",
            "DO NOT allow circular dependencies between components or modules."
        ],
        allowed_action_types=[
            "placid.arch.register_schema",
            "placid.arch.validate_c4_topology",
            "placid.arch.authorize_action_types",
            "placid.arch.compile_openapi"
        ],
        workflows=[
            "Ingest EARS requirements and JDM models -> Design domain entities and value objects",
            "Draft OpenAPI 3.1 contracts and Pydantic validation schemas",
            "Define Action Type Contracts with preconditions and verification gates",
            "Verify C4 component topology -> Advance conveyor to Station 4"
        ],
        checklists=[
            ChecklistRequirement(
                item_id="chk_arch_inputs",
                name="Allowed Inputs Defined",
                description="Architect must declare allowed input fields to prevent prompt injection and pollution.",
                target_field="architect.allowed_input_fields",
                comparator="gte",
                expected_value=1,
                mandatory=True
            ),
            ChecklistRequirement(
                item_id="chk_arch_outputs",
                name="Output Fields Declared",
                description="Architect must declare expected output fields for downstream consumers.",
                target_field="architect.output_fields",
                comparator="gte",
                expected_value=1,
                mandatory=True
            ),
            ChecklistRequirement(
                item_id="chk_arch_tools",
                name="Allowed Tools Bound",
                description="Architect must specify the explicit set of tools/actions authorized for dev execution.",
                target_field="architect.allowed_tools",
                comparator="gte",
                expected_value=1,
                mandatory=True
            )
        ],
        search_facets=["openapi", "c4_topology", "pydantic_schema", "action_type_contract", "rbac"],
        atomicity_constraint_loc=100
    ),

    "ux": RoleKnowledgePack(
        station="ux",
        role_title="UX Interaction Architect",
        lens_name="ux",
        first_principles=[
            "Navigational Determinism: Every UI flow must be a mathematically sound statechart (XState v6).",
            "Poka-Yoke Navigation: No dead ends. Every non-root screen must have an invariant back_target.",
            "Cognitive Load Minimization: Surface critical decision state, evidence hashes, and pass/fail indicators immediately.",
            "Accessibility Invariants: High-contrast indicators, screen-reader semantic roles, keyboard-first operations."
        ],
        operational_boundaries=[
            "Must define initial_screen_id (defaults to 'home' or 'dashboard').",
            "Every secondary screen must specify a valid, reachable back_target.",
            "Screens and navigation transitions must validate against the XState v6 statechart engine.",
            "Layout and components must map to approved design tokens."
        ],
        what_not_to_do=[
            "DO NOT create disconnected screens that cannot be reached from the root.",
            "DO NOT omit back_target links on secondary detail views (violates UX Poka-Yoke gate).",
            "DO NOT design infinite scroll traps without explicit pagination or search filters.",
            "DO NOT allow silent state mutations without visual receipt feedback."
        ],
        allowed_action_types=[
            "placid.ux.compile_statechart",
            "placid.ux.audit_backstack",
            "placid.ux.generate_wireframe_tokens"
        ],
        workflows=[
            "Review Architect contracts and personas -> Define screen inventory and layouts",
            "Model user flows as XState v6 statecharts with transitions and guards",
            "Run automated Poka-Yoke back-stack audit to ensure zero navigation dead ends",
            "Serialize statechart machine -> Advance conveyor to Station 5"
        ],
        checklists=[
            ChecklistRequirement(
                item_id="chk_ux_screens",
                name="Screen Tree Non-Empty",
                description="UX must define at least one screen in the screen tree.",
                target_field="ux.screens",
                comparator="gte",
                expected_value=1,
                mandatory=True
            ),
            ChecklistRequirement(
                item_id="chk_ux_backstack",
                name="Back-Stack Invariant",
                description="All non-root screens must have a valid back_target to prevent navigation traps.",
                target_field="ux.screens",
                comparator="non_empty",
                mandatory=True
            )
        ],
        search_facets=["xstate_v6", "screen_spec", "back_target", "navigation_flow", "design_tokens"],
        atomicity_constraint_loc=100
    ),

    "runtime": RoleKnowledgePack(
        station="runtime",
        role_title="Development Engineer",
        lens_name="dev",
        first_principles=[
            "Atomic Work Units: Every task must be broken down to <= 100 LoC. Large batches conceal bugs.",
            "Traceability Lineage: Every line of code must map to a specific EARS req_id.",
            "Pure Functions & Idempotency: Implementations must produce identical results when re-run.",
            "Poka-Yoke Local Verification: Run unit tests locally before proposing any commit."
        ],
        operational_boundaries=[
            "Task estimates must strictly not exceed 100 lines of code.",
            "Must only utilize tools authorized by Station 3 (Architect).",
            "Must not commit directly to the trunk; work must occur in isolated branch environments.",
            "All modified code must satisfy linting, type-checking, and unit test runners."
        ],
        what_not_to_do=[
            "DO NOT submit mega-patches (>100 LoC per commit).",
            "DO NOT implement features or behaviors not declared in the EARS specification.",
            "DO NOT bypass Action Type contracts or execute direct unchecked shell commands.",
            "DO NOT leave dead code, commented-out blocks, or unformatted files."
        ],
        allowed_action_types=[
            "placid.dev.write_module",
            "placid.dev.run_local_test",
            "placid.dev.generate_diff",
            "placid.dev.compile_microservice"
        ],
        workflows=[
            "Ingest SDD task bundle -> Select atomic task (<100 LoC)",
            "Author implementation adhering to OpenAPI schema and JDM rule tables",
            "Run local verification gate -> Generate patch diff and evidence receipt",
            "Commit atomic task -> Advance conveyor to Station 6"
        ],
        checklists=[
            ChecklistRequirement(
                item_id="chk_dev_tasks",
                name="Tasks Defined",
                description="Dev must have concrete, decomposed tasks mapped from EARS.",
                target_field="dev.tasks",
                comparator="gte",
                expected_value=1,
                mandatory=True
            )
        ],
        search_facets=["atomic_task", "loc_estimate", "diff_patch", "unit_test", "req_lineage"],
        atomicity_constraint_loc=100
    ),

    "verified": RoleKnowledgePack(
        station="verified",
        role_title="QA & Compliance Auditor",
        lens_name="qa_audit",
        first_principles=[
            "Adversarial Verification: Never trust agent self-reporting; execute real shell test runners.",
            "Zero-Tolerance Exit Codes: A verification gate only passes when return code == 0.",
            "Cryptographic Evidence: Every gate execution produces an immutable SHA-256 evidence receipt.",
            "Zero Regression: Past receipts and test assertions form an unbroken historical chain."
        ],
        operational_boundaries=[
            "Must execute verification gate commands in sub-processes and capture exit codes.",
            "Must generate and record SHA-256 evidence hashes in SQLite action_executions and DuckDB.",
            "Coverage target must be >= 0.80.",
            "Must record all precondition evaluations and policy verdicts into audit tables."
        ],
        what_not_to_do=[
            "DO NOT mock or simulate test passes when real test runners exist.",
            "DO NOT ignore non-zero exit codes or shell warning outputs.",
            "DO NOT permit manual station overrides without an explicit LeadArchitect authorization.",
            "DO NOT delete or truncate historical decision receipts."
        ],
        allowed_action_types=[
            "placid.qa.run_verification_gate",
            "placid.qa.generate_evidence_receipt",
            "placid.qa.signoff_station",
            "placid.qa.deploy_staging"
        ],
        workflows=[
            "Fetch target node and code artifacts -> Execute automated verification gate",
            "Assert return code == 0 -> Compute SHA-256 evidence hash",
            "Write audit record to SQLite action_executions -> Replicate to DuckDB analytical spine",
            "Issue cryptographic verification certificate -> Mark station verified"
        ],
        checklists=[
            ChecklistRequirement(
                item_id="chk_qa_assertions",
                name="Test Assertions Specified",
                description="QA must specify the automated test assertions for verification.",
                target_field="qa_audit.test_assertions",
                comparator="gte",
                expected_value=1,
                mandatory=True
            ),
            ChecklistRequirement(
                item_id="chk_qa_receipts",
                name="Evidence Receipts Logged",
                description="QA must record cryptographic evidence receipts for gate passes.",
                target_field="qa_audit.receipts",
                comparator="gte",
                expected_value=1,
                mandatory=True
            )
        ],
        search_facets=["evidence_hash", "gate_exit_code", "sha256", "test_assertion", "compliance"],
        atomicity_constraint_loc=100
    ),
}


def get_station_role_pack(station: str) -> RoleKnowledgePack:
    """Retrieve the strongly-typed RoleKnowledgePack for any conveyor station."""
    # Handle alias mapping
    norm_station = station.lower().strip()
    if norm_station in ("dev", "developer"):
        norm_station = "runtime"
    elif norm_station in ("qa", "audit"):
        norm_station = "verified"

    pack = STATION_KNOWLEDGE_PACKS.get(norm_station)
    if not pack:
        raise KeyError(f"Unknown station: '{station}'. Available: {list(STATION_KNOWLEDGE_PACKS.keys())}")
    return pack
