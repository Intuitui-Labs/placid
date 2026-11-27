/**
 * Shared declarative Domain / Codebase Pack manifest types used cleanly across Node CLI,
 * Bun Meta-Atlas spine, and build pipelines.
 */

export interface PackRungDef {
  id: string;
  label: string;
  rank: number;
}

export interface PackLaneRule {
  id: string;
  label: string;
  rank: number;
  match_rungs?: string[];
  match_prefixes?: string[];
  match_kinds?: string[];
}

export interface PackLaneLens {
  id: string;
  label: string;
  lanes: PackLaneRule[];
}

export interface PackHolon {
  id: string;
  label: string;
  rung_id: string;
  parent_id?: string | null;
  category?: string;
  description?: string;
  skos_match?: string;
}

export interface PackRelator {
  id: string;
  label: string;
  relator_kind: string;
  participant_ids: string[];
  polarity?: string;
  state?: string;
}

export interface PackStock {
  id: string;
  label: string;
  bearer_id: string;
  unit: string;
  initial_value: number;
}

export interface PackFlow {
  id: string;
  label: string;
  from_stock_id?: string | null;
  to_stock_id?: string | null;
  rate_formula: string;
}

export interface PackAtom {
  id: string;
  atom_kind: 'D' | 'P' | 'C' | 'N';
  statement: string;
  formal_expr?: string;
  derived_from?: string[];
  ruling_status: 'R' | 'T';
}

export interface PackRuling {
  id: string;
  title: string;
  status: 'R' | 'T';
  proposer: string;
  issued_at: string;
  defeats_ruling_id?: string;
}

export interface PackWorkItem {
  id: string;
  title: string;
  parent_id?: string | null;
  status: string;
  assigned_role?: string;
  duration_ms: number;
  optimistic_ms?: number;
  most_likely_ms?: number;
  pessimistic_ms?: number;
  planned_cost_usd?: number;
  actual_cost_usd?: number;
  dependencies?: string[];
  owner_mode?: 'agent' | 'human' | 'hybrid';
  gate_mode?: 'auto' | 'human_approval';
}

export interface ProjectStakeholderConfig {
  id: string;
  name: string;
  role_id: string;
  power_level: 'low' | 'high';
  interest_level: 'low' | 'high';
  raci_default: 'R' | 'A' | 'C' | 'I';
}

export interface ProjectEnvelopeConfig {
  project_id: string;
  title: string;
  business_case_summary: string;
  target_roi_pct?: number;
  budget_at_completion_usd: number;
  schedule_tolerance_pct: number;
  cost_tolerance_pct: number;
  target_finish_ms?: number;
  stage_gates?: string[];
  stakeholders?: ProjectStakeholderConfig[];
}

export interface PackImpactEdge {
  id: string;
  source_id: string;
  target_id: string;
  edge_type: string;
  propagation_policy: 'invalidate' | 'recompute' | 'warn';
  weight?: number;
  rationale?: string;
}

export interface PackSourceGraphConfig {
  target_id?: string;
  graph_path?: string;
  package_roots?: Record<string, string>;
}

export interface DomainPackManifest {
  pack_id: string;
  pack_kind?: 'domain' | 'codebase';
  version: string;
  title: string;
  description?: string;
  source_graph?: PackSourceGraphConfig;
  rungs: PackRungDef[];
  lane_lenses?: PackLaneLens[];
  holons: PackHolon[];
  relators?: PackRelator[];
  stocks?: PackStock[];
  flows?: PackFlow[];
  atoms?: PackAtom[];
  rulings?: PackRuling[];
  work_items?: PackWorkItem[];
  impact_edges?: PackImpactEdge[];
  project_envelope?: ProjectEnvelopeConfig;
  verifiers?: {
    cue?: string;
    alloy?: string;
    shacl?: string;
    jdm?: string;
    jdm_default_payload?: Record<string, unknown>;
  };
  dynamics?: {
    engine: string;
    model_file: string;
    stop_time?: number;
    time_step?: number;
  };
}
