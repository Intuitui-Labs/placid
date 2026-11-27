import {
  OPERATION_CONTRACTS,
  type CatalogAudience,
  type CatalogIntent,
  type CatalogLevel,
} from './operationContracts.js';

export type { CatalogLevel, CatalogAudience, CatalogIntent };

export type CatalogEntryKind =
  | 'workspace'
  | 'canvas_engine'
  | 'canvas_skin'
  | 'arrangement'
  | 'verifier'
  | 'pack'
  | 'analyzer'
  | 'mcp_tool'
  | 'cli_command'
  | 'api_endpoint';

export type CatalogStatus = 'ready' | 'active' | 'degraded' | 'unavailable';

export interface CatalogEntry {
  id: string;
  label: string;
  kind: CatalogEntryKind;
  level: CatalogLevel;
  audience: CatalogAudience;
  intents: CatalogIntent[];
  status: CatalogStatus;
  description: string;
  invocation?: {
    uiWorkspace?: string;
    cli?: string;
    mcp?: string;
    http?: string;
  };
  metrics?: Record<string, string | number | boolean>;
  tags?: string[];
}

export interface LiveActivityPulse {
  packId: string;
  packTitle: string;
  readyCount: number;
  runningCount: number;
  awaitingHumanCount: number;
  pausedCount: number;
  completedCount: number;
  totalWorkCount: number;
  staleCount: number;
  receiptsPassed: number;
  receiptsFailed: number;
  activeClaims: Array<{ nodeId: string; title: string; claimedBy: string | null }>;
  waitingGates: Array<{ nodeId: string; title: string }>;
  recentEvents: Array<{
    seqNum: number;
    eventType: string;
    sourceId: string;
    summary: string;
    createdAtUtc: string;
  }>;
}

export interface SystemCatalogResponse {
  generatedAtUtc: string;
  activePackId: string;
  availablePacks: string[];
  summaryByLevel: Record<CatalogLevel, number>;
  summaryByAudience: Record<CatalogAudience, number>;
  summaryByIntent: Record<CatalogIntent, number>;
  pulse: LiveActivityPulse;
  entries: CatalogEntry[];
}

export const CATALOG_LEVEL_META: Array<{ id: CatalogLevel; shortLabel: string; label: string }> = [
  { id: 'L0_ontology', shortLabel: 'L0 Ontology', label: 'L0 · Domain Ontology & Rungs' },
  { id: 'L1_constraints', shortLabel: 'L1 Rules/Verify', label: 'L1 · Formal Constraints & Verifiers' },
  { id: 'L2_execution', shortLabel: 'L2 WBS/Co-Exec', label: 'L2 · WBS, CPM & Co-Execution' },
  { id: 'L3_code_graph', shortLabel: 'L3 Code Graph', label: 'L3 · Extracted Code & Dependency Graph' },
  { id: 'L4_canvas', shortLabel: 'L4 Canvas UI', label: 'L4 · Universal Canvas, Skins & Drawers' },
  { id: 'L5_agent_gateway', shortLabel: 'L5 CLI/MCP', label: 'L5 · Agent CLI, MCP & HTTP Spine' },
];

export const CATALOG_INTENT_META: Array<{ id: CatalogIntent; label: string }> = [
  { id: 'explore_map', label: 'Explore & Map' },
  { id: 'author_link', label: 'Author & Link' },
  { id: 'execute_wbs', label: 'Execute WBS' },
  { id: 'ripple_risk', label: 'Ripple & Risk' },
  { id: 'verify_invariants', label: 'Verify Invariants' },
  { id: 'simulate_dynamics', label: 'Simulate Dynamics' },
];

export interface AgentOperationSpec {
  id: string;
  label: string;
  level: CatalogLevel;
  audience: CatalogAudience;
  intents: CatalogIntent[];
  description: string;
  cli?: string;
  mcp?: string;
  http?: string;
  uiWorkspace?: string;
  tags?: string[];
}

/**
 * Single declarative registry shared across CLI dispatch, MCP tool documentation, and the live System Catalog,
 * derived directly from `OPERATION_CONTRACTS` so route/tool metadata never duplicates.
 */
export const AGENT_OPERATION_SPECS: AgentOperationSpec[] = OPERATION_CONTRACTS.map((c) => ({
  id: c.id,
  label: c.label,
  level: c.level,
  audience: c.audience,
  intents: c.intents,
  description: c.description,
  ...(c.cli ? { cli: c.cli } : {}),
  ...(c.mcp ? { mcp: c.mcp } : {}),
  ...(c.http ? { http: c.http } : {}),
  ...(c.uiWorkspace ? { uiWorkspace: c.uiWorkspace } : {}),
  ...(c.tags ? { tags: c.tags } : {}),
}));

export interface UiWorkspaceSpec {
  id: string;
  label: string;
  level: CatalogLevel;
  audience: CatalogAudience;
  intents: CatalogIntent[];
  description: string;
  codePackOnly?: boolean;
}

export const UI_WORKSPACE_SPECS: UiWorkspaceSpec[] = [
  {
    id: 'atlas',
    label: 'Meta-Atlas & Co-Exec Canvas',
    level: 'L4_canvas',
    audience: 'shared',
    intents: ['explore_map', 'author_link', 'execute_wbs', 'ripple_risk', 'simulate_dynamics'],
    description: 'Unified multi-engine canvas (React 19 / Svelte 5 / Solid 2.0), 5 skins, Co-Exec Strip, Ripple Lens, and SHACL inspector.',
  },
  {
    id: 'catalog',
    label: 'Dynamic Catalog & Live Ops',
    level: 'L5_agent_gateway',
    audience: 'shared',
    intents: ['explore_map', 'execute_wbs'],
    description: 'Live system directory grouped by L0-L5 level, Human/Agent/Shared audience, intent, and live SSE activity pulse.',
  },
  {
    id: 'sparql',
    label: 'Visual & Raw SPARQL Studio',
    level: 'L0_ontology',
    audience: 'human',
    intents: ['explore_map'],
    description: 'Interactive query builder and SPARQL console backed by Oxigraph RDF store.',
  },
  {
    id: 'perspectives',
    label: 'Station Perspectives Matrix',
    level: 'L2_execution',
    audience: 'human',
    intents: ['explore_map', 'execute_wbs'],
    description: 'Role-sliced PM / BA / Architect / QA views over WBS state and constraints.',
  },
  {
    id: 'architecture',
    label: 'Codebase Architecture Swimlanes',
    level: 'L3_code_graph',
    audience: 'human',
    intents: ['explore_map', 'ripple_risk'],
    description: 'Layered system stack, DSM coupling matrix, and C4 views over extracted repository graphs.',
    codePackOnly: true,
  },
  {
    id: 'code',
    label: 'Source & Symbol Inspector',
    level: 'L3_code_graph',
    audience: 'human',
    intents: ['explore_map'],
    description: 'Read repository files with highlighted symbol links and incoming/outgoing edges.',
    codePackOnly: true,
  },
  {
    id: 'deps',
    label: 'Dependency Capabilities Index',
    level: 'L3_code_graph',
    audience: 'shared',
    intents: ['explore_map', 'verify_invariants'],
    description: 'Inspect declared package capabilities, native signals, and consumer files.',
    codePackOnly: true,
  },
  {
    id: 'health',
    label: 'Architecture Health & Violations',
    level: 'L1_constraints',
    audience: 'shared',
    intents: ['verify_invariants', 'ripple_risk'],
    description: 'Inspect circular dependencies, pySHACL validation reports, and pyLODE ontology docs.',
    codePackOnly: true,
  },
];

export interface CatalogFilter {
  level?: CatalogLevel | 'all';
  audience?: CatalogAudience | 'all';
  intent?: CatalogIntent | 'all';
  kind?: CatalogEntryKind | 'all';
  query?: string;
}

export function filterCatalogEntries(entries: readonly CatalogEntry[], filter: CatalogFilter): CatalogEntry[] {
  const q = (filter.query ?? '').trim().toLowerCase();
  return entries.filter((entry) => {
    if (filter.level && filter.level !== 'all' && entry.level !== filter.level) return false;
    if (filter.audience && filter.audience !== 'all' && entry.audience !== filter.audience) return false;
    if (filter.intent && filter.intent !== 'all' && !entry.intents.includes(filter.intent)) return false;
    if (filter.kind && filter.kind !== 'all' && entry.kind !== filter.kind) return false;
    if (q) {
      const hay = `${entry.id} ${entry.label} ${entry.description} ${(entry.tags ?? []).join(' ')}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });
}

export function summarizeCatalogEntries(entries: readonly CatalogEntry[]): {
  summaryByLevel: Record<CatalogLevel, number>;
  summaryByAudience: Record<CatalogAudience, number>;
  summaryByIntent: Record<CatalogIntent, number>;
} {
  const summaryByLevel: Record<CatalogLevel, number> = {
    L0_ontology: 0,
    L1_constraints: 0,
    L2_execution: 0,
    L3_code_graph: 0,
    L4_canvas: 0,
    L5_agent_gateway: 0,
  };
  const summaryByAudience: Record<CatalogAudience, number> = {
    human: 0,
    agent: 0,
    shared: 0,
  };
  const summaryByIntent: Record<CatalogIntent, number> = {
    explore_map: 0,
    author_link: 0,
    execute_wbs: 0,
    ripple_risk: 0,
    verify_invariants: 0,
    simulate_dynamics: 0,
  };

  for (const e of entries) {
    summaryByLevel[e.level] += 1;
    summaryByAudience[e.audience] += 1;
    for (const intent of e.intents) {
      summaryByIntent[intent] += 1;
    }
  }

  return { summaryByLevel, summaryByAudience, summaryByIntent };
}
