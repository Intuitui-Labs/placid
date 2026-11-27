export type SdlcArtifactId = string;
export type RoleAuthorityProfileRoleId = string;
export type AssignmentBindingId = string;
export type VerificationClaimId = string;
export type HandoffGateId = string;
export type ReworkRouteId = string;

export enum SdlcArtifactKind {
    
    /** Business problem, KPIs, budget ceiling, and negative scope */
    intent_charter = "intent_charter",
    /** Verifiable EARS requirements, JDM decision tables, and compliance obligations */
    specification_rule = "specification_rule",
    /** Bounded contexts, API/LinkML/DB schemas, statecharts, and ADRs */
    architecture_contract = "architecture_contract",
    /** Executable source files, UI components, migrations, and IaC */
    implementation_code = "implementation_code",
    /** Independent test results, SAST/SCA scans, SHACL/CUE/Alloy proofs, and provenance */
    verification_evidence = "verification_evidence",
    /** Deployed build, SBOM attestation, and progressive rollout state */
    runtime_release = "runtime_release",
    /** Production SLO alerts, OTel traces, incidents, and customer bug reproductions */
    operational_signal = "operational_signal",
};

export enum SdlcPhase {
    
    proposed = "proposed",
    scoped = "scoped",
    specified = "specified",
    contracted = "contracted",
    implemented = "implemented",
    verified = "verified",
    released = "released",
    observed = "observed",
    degraded = "degraded",
    superseded = "superseded",
};

export enum SdlcValidity {
    
    clean = "clean",
    stale = "stale",
    revalidating = "revalidating",
    failed = "failed",
};

export enum AuthorityClass {
    
    /** Defines problem intent, KPIs, budget, and negative scope */
    scoper = "scoper",
    /** Translates intent and policy into deterministic rules and EARS specs */
    specifier = "specifier",
    /** Owns system boundaries, schemas, statecharts, and structural invariants */
    contractor = "contractor",
    /** Mutates implementation artifacts within a scoped MutationLease */
    implementer = "implementer",
    /** Executes clean-snapshot verification; forbidden from certifying own edits */
    independent_verifier = "independent_verifier",
    /** Human authority granting waivers, release approvals, or HITL decisions */
    risk_approver = "risk_approver",
    /** Operates deployments, SLOs, incident mitigation, and field feedback intake */
    operator = "operator",
};

export enum WorkerKind {
    
    human = "human",
    agent = "agent",
    deterministic_script = "deterministic_script",
};

export enum DefectClass {
    
    SCOPE_EXCEEDED = "SCOPE_EXCEEDED",
    RULE_AMBIGUITY = "RULE_AMBIGUITY",
    CONTRACT_FLAW = "CONTRACT_FLAW",
    CODE_DEFECT = "CODE_DEFECT",
    SECURITY_BLOCK = "SECURITY_BLOCK",
    A11Y_REGRESSION = "A11Y_REGRESSION",
    PERF_REGRESSION = "PERF_REGRESSION",
};



export interface SdlcDomainDocument {
    schema_version: string,
    generated_at: string,
    artifacts?: SdlcArtifact[],
    role_profiles?: RoleAuthorityProfile[],
    assignments?: AssignmentBinding[],
    verification_claims?: VerificationClaim[],
    handoff_gates?: HandoffGate[],
    rework_routes?: ReworkRoute[],
}



export interface SdlcArtifact {
    id: string,
    title: string,
    kind: string,
    phase: string,
    validity: string,
    owner_role: string,
    /** Optional L3 GraphNode IDs realized or governed by this artifact */
    code_node_refs?: string[],
    depends_on_artifact_ids?: string[],
}



export interface RoleAuthorityProfile {
    role_id: string,
    role_title: string,
    cluster_id: string,
    authority_class: string,
    owned_artifact_kinds: string,
    readable_artifact_kinds?: string,
    forbidden_mutations?: string[],
    /** Primary always-mounted capabilities (strictly <= 5) */
    core_capability_slots: string[],
    /** Lazy/CLI capabilities invoked on demand */
    ondemand_capability_slots?: string[],
    exit_gate_checks: string[],
    implemented_in_placid: boolean,
}



export interface AssignmentBinding {
    id: string,
    work_item_id: string,
    role_id: string,
    worker_kind: string,
    worker_id: string,
    mutation_scope_paths?: string[],
    snapshot_sha: string,
}



export interface VerificationClaim {
    id: string,
    subject_artifact_id: string,
    snapshot_sha: string,
    policy_hash: string,
    author_role: string,
    verifier_role: string,
    tests_executed: number,
    passed: boolean,
}



export interface HandoffGate {
    id: string,
    from_role: string,
    to_role: string,
    required_artifact_kinds: string,
    deterministic_checks: string[],
}



export interface ReworkRoute {
    id: string,
    from_role: string,
    to_role: string,
    defect_class: string,
    max_rework_hops: number,
    escalation_role: string,
}



