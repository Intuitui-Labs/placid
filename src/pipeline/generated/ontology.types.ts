export type GraphNodeId = string;
export type GraphEdgeId = string;

export enum NodeKind {
    
    /** Root monorepo or repository */
    repository = "repository",
    /** Workspace package or app boundary */
    package = "package",
    /** Folder or module group */
    directory = "directory",
    /** Source file */
    file = "file",
    /** Function, class, interface, hook, component, or variable */
    symbol = "symbol",
    /** Database table or certified domain entity (e.g. from NVIDIA Auto Ontology) */
    database_table = "database_table",
    /** API procedure or route */
    endpoint = "endpoint",
};

export enum GraphLayer {
    
    /** Layer 1 — File and module import dependencies */
    import = "import",
    /** Layer 2 — Symbol definitions, references, and call relationships */
    symbol = "symbol",
    /** Layer 3 — Value/data propagation paths */
    dataflow = "dataflow",
    /** Layer 4 — Conditional execution paths */
    controlflow = "controlflow",
    /** Domain/DB semantic bindings (e.g. NVIDIA Auto Ontology) */
    semantic = "semantic",
};

export enum AnalyzerSource {
    
    /** Static module dependency graph via dependency-cruiser */
    dependency_cruiser = "dependency-cruiser",
    /** Compiler-accurate symbol index via SCIP */
    scip = "scip",
    /** Incremental AST parsing via Tree-sitter */
    tree_sitter = "tree-sitter",
    /** Code Property Graph via Joern */
    joern = "joern",
    /** Queryable code database via CodeQL */
    codeql = "codeql",
    /** Certified enterprise/database semantics via NVIDIA Auto Ontology */
    nvidia_auto_ontology = "nvidia-auto-ontology",
};

export enum EdgeConfidence {
    
    /** Deterministic compiler/module-resolution fact */
    exact = "exact",
    /** Static heuristic or control/data-flow approximation */
    static_inferred = "static-inferred",
    /** Human-validated semantic link (e.g. NVIDIA Auto Ontology) */
    certified = "certified",
};

export enum RelationKind {
    
    /** Structural containment (package -> file -> symbol) */
    CONTAINS = "CONTAINS",
    /** File-to-file or module import dependency */
    IMPORTS = "IMPORTS",
    /** File defines a symbol */
    DEFINES = "DEFINES",
    /** File or symbol references another symbol */
    REFERENCES = "REFERENCES",
    /** Function/method invocation */
    CALLS = "CALLS",
    /** Data-flow propagation */
    FLOWS_DATA_TO = "FLOWS_DATA_TO",
    /** Control-flow branch */
    BRANCHES_TO = "BRANCHES_TO",
    /** Reads from a database table / domain entity */
    READS_TABLE = "READS_TABLE",
    /** Mutates a database table / domain entity */
    WRITES_TABLE = "WRITES_TABLE",
    /** Maps code entity to certified domain concept */
    MAPS_TO_CONCEPT = "MAPS_TO_CONCEPT",
};



export interface CodeGraphDocument {
    schema_version: string,
    generated_at: string,
    target_id: string,
    analyzers_used?: string,
    nodes?: GraphNode[],
    edges?: GraphEdge[],
}



export interface GraphNode {
    id: string,
    label: string,
    kind: string,
    /** Optional parent node ID for hierarchical grouping (ELK / G6 combos / Cytoscape compound nodes) */
    parent_id?: string,
    /** Workspace-relative file path */
    path?: string,
    /** Owning workspace package or app */
    package_name?: string,
    line?: number,
    source: string,
    /** Optional URI linking to NVIDIA Auto Ontology certified entity */
    semantic_uri?: string,
}



export interface GraphEdge {
    id: string,
    from: string,
    to: string,
    relation: string,
    layer: string,
    source: string,
    confidence: string,
    circular?: boolean,
    /** Optional architectural rule name (e.g. from dependency-cruiser) */
    rule_violation?: string,
}



