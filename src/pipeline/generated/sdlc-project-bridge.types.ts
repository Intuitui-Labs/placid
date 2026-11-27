export type DeliverableRealizationId = string;
export type WorkAssignmentBridgeId = string;
export type VerifiedEarnedValueClaimId = string;
export type StageAirlockBridgeId = string;
export type AssumptionRulingBridgeId = string;
export type ChangeImpactBridgeId = string;



export interface SoftwareProjectBridgeDocument {
    schema_version: string,
    generated_at: string,
    deliverable_realizations?: DeliverableRealization[],
    work_assignment_bridges?: WorkAssignmentBridge[],
    verified_ev_claims?: VerifiedEarnedValueClaim[],
    stage_airlock_bridges?: StageAirlockBridge[],
    assumption_ruling_bridges?: AssumptionRulingBridge[],
    change_impact_bridges?: ChangeImpactBridge[],
}



export interface DeliverableRealization {
    id: string,
    project_deliverable_id: string,
    sdlc_artifact_id: string,
    code_node_refs?: string[],
}



export interface WorkAssignmentBridge {
    id: string,
    work_package_id: string,
    assignment_binding_id: string,
    placid_work_item_id: string,
}



export interface VerifiedEarnedValueClaim {
    id: string,
    work_package_id: string,
    verification_claim_id: string,
    provenance_id: string,
    earned_value_usd: number,
    author_neq_verifier: boolean,
}



export interface StageAirlockBridge {
    id: string,
    stage_gate_id: string,
    handoff_gate_id: string,
}



export interface AssumptionRulingBridge {
    id: string,
    raid_entry_id: string,
    ruling_id: string,
}



export interface ChangeImpactBridge {
    id: string,
    cr_id: string,
    impact_edge_ids?: string[],
    staleness_target_ids?: string[],
    schedule_delta_ms: number,
}



