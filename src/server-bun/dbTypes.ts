export type EditableFacetRole = 'pm' | 'ba' | 'projm' | 'architect' | 'ux' | 'router' | 'qa_audit';

export type WorkOwnerMode = 'agent' | 'human' | 'hybrid';
export type WorkGateMode = 'auto' | 'human_approval';

export interface StoredWorkNode {
  node_id: string;
  pack_id: string;
  parent_node_id: string | null;
  layer_depth: number;
  title: string;
  status: string;
  assigned_role: string;
  duration_ms: number;
  optimistic_ms: number | null;
  most_likely_ms: number | null;
  pessimistic_ms: number | null;
  planned_cost_usd: number | null;
  actual_cost_usd: number | null;
  dependencies: string[];
  owner_mode: WorkOwnerMode;
  gate_mode: WorkGateMode;
  claimed_by: string | null;
  claimed_at_utc: string | null;
  artifact_summary: string | null;
  facets: Record<EditableFacetRole, Record<string, unknown>>;
  facet_etags: Record<EditableFacetRole, string>;
}

export interface ProjectBaselineRow {
  baseline_id: string;
  pack_id: string;
  frozen_at_utc: string;
  baseline_duration_ms: number;
  baseline_bac_usd: number;
  work_item_ids: string[];
  snapshot_hash: string;
}

export interface ChangeRequestRow {
  cr_id: string;
  pack_id: string;
  title: string;
  reason: string;
  requested_by_role: string;
  target_node_id: string | null;
  status: 'proposed' | 'under_review' | 'approved' | 'rejected';
  schedule_delta_ms: number;
  cost_delta_usd: number;
  stale_impact_count: number;
  decision_note: string | null;
  created_at_utc: string;
  decided_at_utc: string | null;
}

export interface StalenessRow {
  target_id: string;
  pack_id: string;
  cause_change_id: string;
  cause_node_id: string;
  severity: 'breaking' | 'stale' | 'warning';
  reason: string;
  status: 'stale' | 'revalidating' | 'clean' | 'failed';
  required_checks: string[];
  path: string[];
  updated_at_utc: string;
}

export interface ChangeEventRow {
  seq_num: number;
  event_id: string;
  pack_id: string;
  event_type: string;
  source_id: string;
  payload: Record<string, unknown>;
  created_at_utc: string;
}

export interface VerificationReceiptRow {
  receipt_id: string;
  pack_id: string;
  verifier: string;
  passed: boolean;
  summary: string;
  details: Record<string, unknown>;
  created_at_utc: string;
}
