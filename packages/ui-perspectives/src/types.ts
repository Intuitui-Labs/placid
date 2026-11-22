export type RoleLens = "pm" | "ba" | "projm" | "architect" | "ux" | "qa_audit";

export type StationName =
  | "pm"
  | "ba"
  | "architect"
  | "ux"
  | "runtime"
  | "verified";

export interface ScreenTransition {
  event: string;
  target_screen_id: string;
  guard_rule_id?: string | null;
}

export interface ScreenSpec {
  screen_id: string;
  route_path: string;
  back_target?: string | null;
  error_fallback?: string | null;
  a11y_landmark: string;
  transitions: ScreenTransition[];
}

export interface UXNavigationPerspective {
  initial_screen_id: string;
  screens: ScreenSpec[];
}

export interface LayerItemReceipt {
  item_id: string;
  title: string;
  is_mandatory: boolean;
  passed: boolean;
  evidence?: string | null;
}

export interface LayerEvaluationReceipt {
  layer_id: string;
  title: string;
  layer_depth: number;
  all_mandatory_passed: boolean;
  items: LayerItemReceipt[];
}

export interface StationGateReceipt {
  station: StationName;
  passed: boolean;
  checked_at_utc: string;
  checks: string[];
  errors: string[];
  layers?: LayerEvaluationReceipt[];
}

export interface StationChecklistItem {
  item_id: string;
  layer_id: string;
  station: StationName;
  title: string;
  description?: string;
  is_mandatory: boolean;
  order_index: number;
  auto_condition_id?: string | null;
  field_path?: string | null;
  expected_operator?: string | null;
  expected_value?: any;
  created_at_utc?: string;
  updated_at_utc?: string;
}

export interface StationWorkLayer {
  layer_id: string;
  station: StationName;
  layer_depth: number;
  title: string;
  description?: string;
  order_index: number;
  checklist?: StationChecklistItem[];
  created_at_utc?: string;
}

export interface StationWorkHierarchy {
  station: StationName;
  layers: StationWorkLayer[];
}

export interface StationStatus {
  current_station: StationName;
  gate_history: StationGateReceipt[];
}

export type ConditionOperator =
  | "not_empty"
  | "gte"
  | "lte"
  | "eq"
  | "neq"
  | "contains"
  | "regex"
  | "is_true"
  | "is_false"
  | "custom_jdm";

export type ConditionSeverity = "blocking" | "warning";

export interface StationFailureCondition {
  condition_id: string;
  station: StationName;
  role: string;
  name: string;
  description?: string;
  operator: ConditionOperator;
  field_path: string;
  expected_value?: any;
  error_message: string;
  severity: ConditionSeverity;
  is_enabled: boolean;
  created_at_utc?: string;
  updated_at_utc?: string;
}

export type RouterTier =
  | "tier0_jdm"
  | "tier1_ml"
  | "tier2_slm"
  | "tier3_frontier_hitl";

export interface PMPerspective {
  goal: string;
  kpis: string[];
  budget_cap_usd: number;
  scope_approved: boolean;
  raw_requirement?: string;
  recorded_items?: string[];
}

export interface JdmRuleRow {
  _id: string;
  [columnId: string]: string;
}

export interface JdmDecisionTableNode {
  id: string;
  type: "decisionTableNode";
  name: string;
  content: {
    hitPolicy: "first" | "collect";
    inputs: Array<{ id: string; name: string; field: string; type: string }>;
    outputs: Array<{ id: string; name: string; field: string; type: string }>;
    rules: JdmRuleRow[];
  };
}

export interface JdmGraphModel {
  contentType: "application/vnd.gorules.decision";
  nodes: Array<
    | JdmDecisionTableNode
    | { id: string; type: "inputNode" | "outputNode"; name: string }
  >;
  edges: Array<{ id: string; sourceId: string; targetId: string; type: string }>;
}

export interface BAPerspective {
  rule_version: string;
  acceptance_criteria: string[];
  spec_clauses?: string[];
  jdm_decision_model?: JdmGraphModel | null;
}

export interface ProjMPerspective {
  owner_role: string;
  sla_ms: number;
  dependencies: string[];
  escalation_target: string;
}

export interface ArchitectPerspective {
  allowed_input_fields: string[];
  allowed_tools: string[];
  output_fields: string[];
  tech_stack?: Record<string, string>;
  c4_components?: string[];
}

export interface RouterPolicyPerspective {
  enabled_tiers: RouterTier[];
  slm_confidence_threshold: number;
  hitl_blast_radius_usd: number;
}

export interface DecisionReceipt {
  receipt_id: string;
  trace_id: string;
  timestamp_utc: string;
  layer0_node_id: string;
  executed_node_id: string;
  ba_rule_version: string;
  router_tier: string;
  rationale: string;
  estimated_cost_usd: number;
  latency_ms: number;
  decision: string;
  fnv1a_signature: string;
  human_approver?: string | null;
  hitl_note?: string | null;
}

export interface QAAuditPerspective {
  test_assertions: string[];
  receipts: DecisionReceipt[];
}

export interface CanonicalGraphNode {
  node_id: string;
  title: string;
  parent_node_id: string | null;
  layer_depth: 0 | 1 | 2;
  pm: PMPerspective;
  ba: BAPerspective;
  projm: ProjMPerspective;
  architect: ArchitectPerspective;
  ux: UXNavigationPerspective;
  router: RouterPolicyPerspective;
  qa_audit: QAAuditPerspective;
  station_status?: StationStatus;
}
