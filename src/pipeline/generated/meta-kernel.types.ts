export type HolonId = string;
export type RelatorId = string;
export type StockId = string;
export type FlowId = string;
export type KnowledgeAtomId = string;
export type RulingId = string;
export type WorkItemId = string;
export type ImpactEdgeId = string;
export type StalenessRecordTargetId = string;
export type ProvenanceRecordId = string;

export enum AtomKind {
    
    /** Definition atom (classes, kinds, primitives) */
    D = "D",
    /** Proposition atom (rules, invariants, dynamics laws) */
    P = "P",
    /** Corollary atom (entailed from D and P atoms) */
    C = "C",
    /** Note atom (explanatory annotation, not reasoned over) */
    N = "N",
};

export enum RulingStatus {
    
    /** Canonical ruling (binding) */
    R = "R",
    /** Tentative ruling (defeasible default) */
    T = "T",
};

export enum ImpactEdgeType {
    
    /** Conceptual definition dependency */
    DEFINES = "DEFINES",
    /** Rule, SHACL, CUE, or Alloy constraint governing target */
    CONSTRAINS = "CONSTRAINS",
    /** Logical derivation (D/P -> C atom) */
    DERIVES = "DERIVES",
    /** WBS / Critical Path predecessor dependency */
    DEPENDS_ON = "DEPENDS_ON",
    /** Structural / holonic containment */
    PART_OF = "PART_OF",
    /** Micro-rung state maps onto macro-rung unit */
    COARSE_GRAINS_TO = "COARSE_GRAINS_TO",
    /** Policy or ruling governs operational node or rule */
    GOVERNS = "GOVERNS",
    /** Layer 8 stock-flow or statechart simulates node/system */
    SIMULATES = "SIMULATES",
    /** Verification receipt or test evidence attached to target */
    VERIFIED_BY = "VERIFIED_BY",
};

export enum PropagationPolicy {
    
    /** Mark target stale and require re-verification */
    invalidate = "invalidate",
    /** Immediately recompute target (e.g. CPM schedule, rollup) */
    recompute = "recompute",
    /** Emit impact warning without blocking */
    warn = "warn",
};

export enum StalenessState {
    
    clean = "clean",
    stale = "stale",
    revalidating = "revalidating",
    failed = "failed",
};

export enum ImpactSeverity {
    
    breaking = "breaking",
    stale = "stale",
    warning = "warning",
};

export enum WorkStatus {
    
    pending = "pending",
    running = "running",
    blocked = "blocked",
    completed = "completed",
    failed = "failed",
};



export interface AtlasDocument {
    schema_version: string,
    generated_at: string,
    pack_id: string,
    holons?: Holon[],
    relators?: Relator[],
    stocks?: Stock[],
    flows?: Flow[],
    atoms?: KnowledgeAtom[],
    rulings?: Ruling[],
    work_items?: WorkItem[],
    impact_edges?: ImpactEdge[],
}



export interface Holon {
    id: string,
    label: string,
    rung_id: string,
    /** Optional enclosing parent holon ID */
    parent_id?: string,
    description?: string,
    /** Optional SKOS alignment URI */
    skos_match?: string,
}



export interface Relator {
    id: string,
    label: string,
    relator_kind: string,
    participant_ids: string[],
    /** Optional directional or informational polarity */
    polarity?: string,
    state?: string,
}



export interface Stock {
    id: string,
    label: string,
    bearer_id: string,
    unit: string,
    initial_value?: number,
}



export interface Flow {
    id: string,
    label: string,
    from_stock_id?: string,
    to_stock_id?: string,
    rate_formula: string,
}



export interface KnowledgeAtom {
    id: string,
    atom_kind: string,
    statement: string,
    formal_expr?: string,
    derived_from?: string[],
    ruling_status: string,
}



export interface Ruling {
    id: string,
    title: string,
    status: string,
    proposer: string,
    issued_at: string,
    defeats_ruling_id?: string,
}



export interface WorkItem {
    id: string,
    title: string,
    parent_id?: string,
    status: string,
    assigned_role?: string,
    duration_ms?: number,
    early_start_ms?: number,
    early_finish_ms?: number,
    late_start_ms?: number,
    late_finish_ms?: number,
    total_float_ms?: number,
    is_critical?: boolean,
    dependencies?: string[],
}



export interface ImpactEdge {
    id: string,
    source_id: string,
    target_id: string,
    edge_type: string,
    propagation_policy: string,
    weight?: number,
    rationale?: string,
}



export interface StalenessRecord {
    target_id: string,
    cause_change_id: string,
    cause_node_id: string,
    severity: string,
    status: string,
    reason: string,
    updated_at_utc: string,
}



export interface ProvenanceRecord {
    id: string,
    actor: string,
    source_uri: string,
    digest_sha256: string,
    timestamp_utc: string,
}



