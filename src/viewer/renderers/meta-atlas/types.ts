export interface AtlasHolon {
  id: string;
  label: string;
  rung_id: string;
  parent_id?: string | null;
  category?: string;
  description?: string;
}

export interface AtlasRelator {
  id: string;
  label: string;
  relator_kind: string;
  participant_ids: string[];
  polarity?: string;
  state?: string;
}

export interface AtlasAtom {
  id: string;
  atom_kind: 'D' | 'P' | 'C' | 'N';
  statement: string;
  formal_expr?: string;
  derived_from?: string[];
  ruling_status: 'R' | 'T';
  version_num: number;
}

export interface AtlasWorkItem {
  node_id: string;
  title: string;
  parent_node_id: string | null;
  status: string;
  assigned_role: string;
  duration_ms: number;
  dependencies: string[];
  owner_mode?: 'agent' | 'human' | 'hybrid';
  gate_mode?: 'auto' | 'human_approval';
  claimed_by?: string | null;
  artifact_summary?: string | null;
}

export interface FasciaExploreData {
  centerId: string;
  centerLabel: string;
  centerLayer: string;
  riskScore: number;
  riskTier: 'low' | 'medium' | 'high' | 'critical';
  boundaryCrossings: string[];
  upstream: Array<{ targetId: string; label: string; layerKind: string; hop: number; edgeType: string; severity: string }>;
  downstream: Array<{ targetId: string; label: string; layerKind: string; hop: number; edgeType: string; severity: string }>;
  involvedEdgeIds: string[];
}

export interface CpmTask {
  id: string;
  title: string;
  durationMs: number;
  earlyStartMs: number;
  earlyFinishMs: number;
  lateStartMs: number;
  lateFinishMs: number;
  totalFloatMs: number;
  isCritical: boolean;
}

export interface StalenessItem {
  target_id: string;
  cause_change_id: string;
  cause_node_id: string;
  severity: 'breaking' | 'stale' | 'warning';
  reason: string;
  status: string;
  required_checks: string[];
  path: string[];
  updated_at_utc: string;
}

export interface VerificationReceipt {
  receipt_id: string;
  verifier: string;
  passed: boolean;
  summary: string;
  created_at_utc: string;
}

export interface AtlasSimulation {
  run_id: string;
  params: Record<string, number>;
  result: {
    times?: number[];
    series?: Record<string, number[]>;
    finalValues?: Record<string, number>;
    coarseGraining?: {
      checkedVariable: string;
      maxRelativeDivergence: number;
      validWithinTolerance: boolean;
    };
  };
}

export interface AtlasSnapshot {
  pack_id: string;
  manifest?: {
    title?: string;
    description?: string;
    pack_kind?: 'domain' | 'codebase';
    rungs?: Array<{ id: string; label: string; rank: number }>;
    verifiers?: {
      cue?: string;
      alloy?: string;
      shacl?: string;
      jdm?: string;
      jdm_default_payload?: Record<string, unknown>;
    };
  };
  holons: AtlasHolon[];
  relators: AtlasRelator[];
  stocks: Array<{ id: string; label: string; bearer_id: string; unit: string; initial_value: number; current_value: number }>;
  flows: Array<{ id: string; label: string; from_stock_id?: string | null; to_stock_id?: string | null; rate_formula: string }>;
  atoms: AtlasAtom[];
  work_items: AtlasWorkItem[];
  impact_edges: Array<{ id: string; source_id: string; target_id: string; edge_type: string; propagation_policy: string; rationale?: string }>;
  cpm: {
    ok: boolean;
    projectDurationMs: number;
    criticalPathIds: string[];
    tasks: Record<string, CpmTask>;
  };
  staleness: StalenessItem[];
  receipts: VerificationReceipt[];
  latest_simulation: AtlasSimulation | null;
}

export interface ImpactPreviewState {
  sourceId: string;
  impacted: Array<{ targetId: string; hop: number; edgeType: string; severity: string; path: string[]; reason: string }>;
  projectDeltaMs?: number;
  newlyCriticalIds?: string[];
}

export function fmtDuration(ms: number): string {
  if (ms >= 3600000) return `${(ms / 3600000).toFixed(1)}h`;
  if (ms >= 60000) return `${(ms / 60000).toFixed(1)}m`;
  return `${(ms / 1000).toFixed(1)}s`;
}
