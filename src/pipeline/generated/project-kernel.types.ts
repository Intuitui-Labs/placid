export type ProjectEnvelopeProjectId = string;
export type StakeholderEntryId = string;
export type WorkPackageMetricsWorkPackageId = string;
export type ProjectBaselineBaselineId = string;
export type ChangeRequestCrId = string;
export type RaidEntryId = string;

export enum RaidCategory {
    
    risk = "risk",
    assumption = "assumption",
    issue = "issue",
    dependency = "dependency",
};

export enum ChangeRequestStatus {
    
    proposed = "proposed",
    under_review = "under_review",
    approved = "approved",
    rejected = "rejected",
};

export enum RaciRole {
    
    R = "R",
    A = "A",
    C = "C",
    I = "I",
};



export interface ProjectDomainDocument {
    schema_version: string,
    generated_at: string,
    envelope?: ProjectEnvelopeProjectId,
    work_packages?: WorkPackageMetrics[],
    baselines?: ProjectBaseline[],
    change_requests?: ChangeRequest[],
    raid_entries?: RaidEntry[],
}



export interface ProjectEnvelope {
    project_id: string,
    title: string,
    business_case_summary: string,
    target_roi_pct?: number,
    budget_at_completion_usd: number,
    schedule_tolerance_pct: number,
    cost_tolerance_pct: number,
    target_finish_ms?: number,
    stage_gates?: string[],
    stakeholders?: StakeholderEntry[],
}



export interface StakeholderEntry {
    id: string,
    name: string,
    role_id: string,
    power_level: string,
    interest_level: string,
    raci_default: string,
}



export interface WorkPackageMetrics {
    work_package_id: string,
    title: string,
    optimistic_ms?: number,
    most_likely_ms?: number,
    pessimistic_ms?: number,
    planned_cost_usd?: number,
    actual_cost_usd?: number,
}



export interface ProjectBaseline {
    baseline_id: string,
    pack_id: string,
    frozen_at_utc: string,
    baseline_duration_ms: number,
    baseline_bac_usd: number,
    work_item_ids?: string[],
    snapshot_hash: string,
}



export interface ChangeRequest {
    cr_id: string,
    pack_id: string,
    title: string,
    reason: string,
    requested_by_role: string,
    status: string,
    schedule_delta_ms: number,
    cost_delta_usd: number,
    stale_impact_count: number,
    decision_note?: string,
}



export interface RaidEntry {
    id: string,
    category: string,
    title: string,
    severity: string,
    owner_role: string,
    source_ref: string,
    mitigation?: string,
}



