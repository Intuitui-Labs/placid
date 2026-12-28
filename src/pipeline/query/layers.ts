import { classifyFileTier } from '../adapters/tier.adapter.js';
import type { CodeGraphDocument, GraphEdge, GraphLayer, GraphNode } from '../generated/ontology.types.js';
import { queryBlastRadius } from './impact.js';
import { resolvePackageName } from './rollup.js';

export type LayerLens = 'system' | 'tiers' | 'boundary';

export interface LayerLane {
  id: string;
  label: string;
  rank: number;
  nodes: GraphNode[];
}

export interface WeightedGraphEdge extends GraphEdge {
  weight: number;
  upward?: boolean;
  underlyingEdges?: Array<{ id: string; from: string; to: string; relation: string; source: string }>;
}

export interface LayeredProjection {
  lens: LayerLens;
  lanes: LayerLane[];
  nodes: GraphNode[];
  edges: WeightedGraphEdge[];
  nodeLaneRank: Record<string, number>;
}

const SYSTEM_LANES: Array<{ id: string; label: string; rank: number }> = [
  { id: 'sys:apps', label: 'Layer 1 · Apps & Product Surfaces', rank: 0 },
  { id: 'sys:api', label: 'Layer 2 · API, Server & MCP Transport', rank: 1 },
  { id: 'sys:features', label: 'Layer 3 · UI, Cartridges & Feature Modules', rank: 2 },
  { id: 'sys:domain', label: 'Layer 4 · Core Domain, Pipeline & Tooling', rank: 3 },
  { id: 'sys:data', label: 'Layer 5 · Data, Storage, Ontology & Schemas', rank: 4 },
];

const TIER_LANES: Array<{ id: string; label: string; rank: number }> = [
  { id: 'tier:T6', label: 'T6 · Presentation (UI / Screens / Pages)', rank: 0 },
  { id: 'tier:T5', label: 'T5 / F · Hooks & Flow Coordinators', rank: 1 },
  { id: 'tier:T4', label: 'T4 · State & Stores', rank: 2 },
  { id: 'tier:T3', label: 'T3 / C · Adapters & Composition', rank: 3 },
  { id: 'tier:T2', label: 'T2 · Pure Domain Logic', rank: 4 },
  { id: 'tier:T1', label: 'T1 · Ports (Interfaces)', rank: 5 },
  { id: 'tier:T0', label: 'T0 · Contracts, Schemas & Tokens', rank: 6 },
  { id: 'tier:UNPLACED', label: 'Unplaced / Config', rank: 7 },
];

const BOUNDARY_LANES: Array<{ id: string; label: string; rank: number }> = [
  { id: 'bnd:apps', label: 'Apps & Product Surfaces', rank: 0 },
  { id: 'bnd:domain-pkgs', label: 'Domain, UI & Feature Modules', rank: 1 },
  { id: 'bnd:bedrock-pkgs', label: 'Bedrock, Schema & Tooling', rank: 2 },
];

function getPkg(node: GraphNode): string {
  return resolvePackageName(node);
}

function classifyNodeLane(node: GraphNode, lens: LayerLens): { id: string; label: string; rank: number } {
  const p = (node.path ?? node.id).replace(/\\/g, '/').toLowerCase();

  if (lens === 'system') {
    if (
      p.includes('/api/') ||
      p.startsWith('server') ||
      p.startsWith('services/') ||
      p.includes('src/server') ||
      p.includes('platform-mcp') ||
      p.includes('/mcp') ||
      p.includes('sanctuary-api')
    ) {
      return SYSTEM_LANES[1]!;
    }
    if (
      p.includes('packages/database') ||
      p.includes('packages/schema') ||
      p.startsWith('ontology') ||
      p.includes('/schema') ||
      p.includes('/storage') ||
      p.includes('supabase') ||
      p.includes('powersync') ||
      p.includes('drizzle') ||
      node.kind === 'database_table'
    ) {
      return SYSTEM_LANES[4]!;
    }
    if (p.startsWith('apps/') || p.startsWith('src/web') || p.startsWith('src/viewer') || p.startsWith('src/mcp-app')) {
      return SYSTEM_LANES[0]!;
    }
    if (
      p.includes('packages/core') ||
      p.includes('packages/verger-') ||
      p.includes('packages/policies') ||
      p.includes('packages/eslint-config') ||
      p.includes('packages/typescript-config') ||
      p.includes('packages/types-shim') ||
      p.includes('packages/graph-pipeline') ||
      p.includes('packages/scripts') ||
      p.startsWith('src/core') ||
      p.startsWith('src/ports') ||
      p.startsWith('src/pipeline') ||
      p.startsWith('scripts') ||
      p === 'root'
    ) {
      return SYSTEM_LANES[3]!;
    }
    return SYSTEM_LANES[2]!;
  }

  if (lens === 'tiers') {
    const t = classifyFileTier(p);
    const norm = t === 'F' ? 'T5' : t === 'C' ? 'T3' : t;
    return TIER_LANES.find((l) => l.id === `tier:${norm}`) ?? TIER_LANES[TIER_LANES.length - 1]!;
  }

  if (p.startsWith('apps/') || p.startsWith('src/web') || p.startsWith('src/viewer') || p.startsWith('src/mcp-app')) {
    return BOUNDARY_LANES[0]!;
  }
  if (
    p.startsWith('packages/database') ||
    p.startsWith('packages/schema') ||
    p.startsWith('packages/policies') ||
    p.startsWith('packages/typescript-config') ||
    p.startsWith('packages/eslint-config') ||
    p.startsWith('ontology') ||
    p.startsWith('scripts') ||
    p.startsWith('src/ports')
  ) {
    return BOUNDARY_LANES[2]!;
  }
  return BOUNDARY_LANES[1]!;
}

export interface WorkspaceSummary {
  scope: string;
  nodeCount: number;
  fileCount: number;
  edgeCount: number;
  cycleCount: number;
  violationCount: number;
}

/**
 * Computes deterministic node, edge, cycle, and rule-violation counts for the active App Scope.
 */
export function queryWorkspaceSummary(doc: CodeGraphDocument, appFilter?: string): WorkspaceSummary {
  const allNodes = doc.nodes ?? [];
  const allEdges = doc.edges ?? [];
  const scope = appFilter && appFilter !== 'all' ? appFilter : 'all';

  if (scope === 'all') {
    const fileCount = allNodes.filter((n) => n.kind === 'file').length;
    const cycleCount = allEdges.filter((e) => e.circular).length;
    const violationCount = allEdges.filter((e) => Boolean(e.rule_violation)).length;
    return {
      scope,
      nodeCount: allNodes.length,
      fileCount,
      edgeCount: allEdges.length,
      cycleCount,
      violationCount,
    };
  }

  const nodeById = new Map(allNodes.map((n) => [n.id, n]));
  const adj = new Map<string, GraphEdge[]>();
  for (const e of allEdges) {
    const list = adj.get(e.from) ?? [];
    list.push(e);
    adj.set(e.from, list);
  }

  const reachable = new Set<string>();
  const queue: string[] = [];
  for (const n of allNodes) {
    const p = (n.path ?? n.id).replace(/\\/g, '/');
    if (p.startsWith(`${scope}/`)) {
      reachable.add(n.id);
      queue.push(n.id);
    }
  }
  while (queue.length > 0) {
    const curr = queue.shift()!;
    for (const e of adj.get(curr) ?? []) {
      const targetNode = nodeById.get(e.to);
      const targetPkg = targetNode ? getPkg(targetNode) : '';
      if (targetPkg.startsWith('apps/') && targetPkg !== scope) continue;
      if (!reachable.has(e.to)) {
        reachable.add(e.to);
        queue.push(e.to);
      }
    }
  }

  let fileCount = 0;
  for (const id of reachable) {
    if (nodeById.get(id)?.kind === 'file') fileCount += 1;
  }
  const scopedEdges = allEdges.filter((e) => reachable.has(e.from) && reachable.has(e.to));
  return {
    scope,
    nodeCount: reachable.size,
    fileCount,
    edgeCount: scopedEdges.length,
    cycleCount: scopedEdges.filter((e) => e.circular).length,
    violationCount: scopedEdges.filter((e) => Boolean(e.rule_violation)).length,
  };
}

/**
 * Projects nodes and directed asymmetric weighted edges into architectural layer swimlanes.
 * When `appFilter` is set, isolates that app and walks ONLY its downstream transitive usage
 * (app -> packages it depends on -> transitive packages), never pulling in unrelated apps.
 */
export function projectLayeredSwimlanes(
  doc: CodeGraphDocument,
  opts: {
    lens: LayerLens;
    appFilter?: string;
    focusNodeId?: string | null;
    maxDepth?: number;
    activeLayers?: Set<GraphLayer>;
  }
): LayeredProjection {
  const allNodes = doc.nodes ?? [];
  const allEdges =
    opts.activeLayers && opts.activeLayers.size > 0
      ? (doc.edges ?? []).filter((e) => opts.activeLayers!.has(e.layer as GraphLayer))
      : (doc.edges ?? []);
  const nodeById = new Map(allNodes.map((n) => [n.id, n]));

  let scopedNodes: GraphNode[] = [];
  let scopedEdges: WeightedGraphEdge[] = [];

  if (opts.focusNodeId) {
    const impact = queryBlastRadius(doc, opts.focusNodeId, {
      maxDepth: opts.maxDepth ?? 2,
      layers: opts.activeLayers ? Array.from(opts.activeLayers) : undefined,
    });
    const keepIds = new Set<string>([
      opts.focusNodeId,
      ...impact.upstream.map((n) => n.id),
      ...impact.downstream.map((n) => n.id),
    ]);
    scopedNodes = allNodes.filter((n) => keepIds.has(n.id)).slice(0, 120);
    const nodeSet = new Set(scopedNodes.map((n) => n.id));
    scopedEdges = impact.edges
      .filter((e) => nodeSet.has(e.from) && nodeSet.has(e.to))
      .map((e) => ({ ...e, weight: 1 }));
  } else {
    // Package-level rollup (with downstream transitive BFS when isolating a single App)
    const adj = new Map<string, GraphEdge[]>();
    for (const e of allEdges) {
      const list = adj.get(e.from) ?? [];
      list.push(e);
      adj.set(e.from, list);
    }

    let reachableFileIds: Set<string>;
    if (opts.appFilter && opts.appFilter !== 'all') {
      // Strictly downstream BFS starting from files belonging to the selected app
      reachableFileIds = new Set<string>();
      const queue: string[] = [];
      for (const n of allNodes) {
        const p = (n.path ?? n.id).replace(/\\/g, '/');
        if (p.startsWith(`${opts.appFilter}/`)) {
          reachableFileIds.add(n.id);
          queue.push(n.id);
        }
      }
      while (queue.length > 0) {
        const curr = queue.shift()!;
        for (const e of adj.get(curr) ?? []) {
          const targetNode = nodeById.get(e.to);
          const targetPkg = targetNode ? getPkg(targetNode) : '';
          // Isolate app: do not cross into other apps/*
          if (targetPkg.startsWith('apps/') && targetPkg !== opts.appFilter) continue;
          if (!reachableFileIds.has(e.to)) {
            reachableFileIds.add(e.to);
            queue.push(e.to);
          }
        }
      }
    } else {
      reachableFileIds = new Set(allNodes.filter((n) => n.kind === 'file').map((n) => n.id));
    }

    const byPkg = new Map<string, GraphNode>();
    for (const id of reachableFileIds) {
      const n = nodeById.get(id);
      if (!n || n.kind !== 'file') continue;
      const pkg = getPkg(n);
      if (!byPkg.has(pkg)) {
        byPkg.set(pkg, {
          id: `pkg:${pkg}`,
          label: pkg,
          kind: n.kind,
          path: pkg,
          package_name: pkg,
          source: n.source,
        });
      }
    }

    // Directed asymmetric weighted edge aggregation (A->B is distinct from B->A)
    const dirEdgeMap = new Map<string, WeightedGraphEdge>();
    for (const e of allEdges) {
      if (!reachableFileIds.has(e.from) || !reachableFileIds.has(e.to)) continue;
      const fn = nodeById.get(e.from);
      const tn = nodeById.get(e.to);
      if (!fn || !tn) continue;
      const fp = getPkg(fn);
      const tp = getPkg(tn);
      if (fp === tp) continue;

      const eid = `pkg-edge:${fp}->${tp}`;
      const existing = dirEdgeMap.get(eid);
      if (existing) {
        existing.weight += 1;
        existing.circular = Boolean(existing.circular || e.circular);
        existing.rule_violation = existing.rule_violation ?? e.rule_violation;
        if ((existing.underlyingEdges?.length ?? 0) < 25) {
          existing.underlyingEdges?.push({
            id: e.id,
            from: e.from,
            to: e.to,
            relation: e.relation,
            source: e.source,
          });
        }
      } else {
        dirEdgeMap.set(eid, {
          ...e,
          id: eid,
          from: `pkg:${fp}`,
          to: `pkg:${tp}`,
          weight: 1,
          underlyingEdges: [{ id: e.id, from: e.from, to: e.to, relation: e.relation, source: e.source }],
        });
      }
    }

    scopedNodes = Array.from(byPkg.values());
    scopedEdges = Array.from(dirEdgeMap.values());
  }

  const laneMap = new Map<string, LayerLane>();
  const nodeLaneRank: Record<string, number> = {};

  for (const n of scopedNodes) {
    const laneMeta = classifyNodeLane(n, opts.lens);
    nodeLaneRank[n.id] = laneMeta.rank;
    let lane = laneMap.get(laneMeta.id);
    if (!lane) {
      lane = { ...laneMeta, nodes: [] };
      laneMap.set(laneMeta.id, lane);
    }
    lane.nodes.push(n);
  }

  const lanes = Array.from(laneMap.values()).sort((a, b) => a.rank - b.rank);
  const edges: WeightedGraphEdge[] = scopedEdges.map((e) => ({
    ...e,
    upward: (nodeLaneRank[e.from] ?? 0) > (nodeLaneRank[e.to] ?? 0),
  }));

  return { lens: opts.lens, lanes, nodes: scopedNodes, edges, nodeLaneRank };
}

export interface PackLaneRule {
  id: string;
  label: string;
  rank: number;
  match_rungs?: string[];
  match_prefixes?: string[];
  match_kinds?: string[];
}

export interface PackSwimlaneNode {
  id: string;
  label: string;
  kind: string;
  rung_id?: string;
  path?: string;
}

export interface PackSwimlaneEdge {
  id: string;
  from: string;
  to: string;
  relation: string;
  weight?: number;
}

export function projectPackSwimlanes(
  nodes: readonly PackSwimlaneNode[],
  edges: readonly PackSwimlaneEdge[],
  rules: readonly PackLaneRule[]
): {
  lanes: Array<{ id: string; label: string; rank: number; nodes: PackSwimlaneNode[] }>;
  edges: Array<PackSwimlaneEdge & { upward: boolean }>;
  nodeLaneRank: Record<string, number>;
} {
  const sortedRules = [...rules].sort((a, b) => a.rank - b.rank);
  const fallbackRank = sortedRules.length;
  const laneBuckets = new Map<string, { id: string; label: string; rank: number; nodes: PackSwimlaneNode[] }>();
  const nodeLaneRank: Record<string, number> = {};

  for (const n of nodes) {
    const p = (n.path ?? n.id).toLowerCase();
    const matched =
      sortedRules.find(
        (r) =>
          (r.match_rungs?.length && n.rung_id && r.match_rungs.includes(n.rung_id)) ||
          (r.match_kinds?.length && r.match_kinds.includes(n.kind)) ||
          (r.match_prefixes?.length && r.match_prefixes.some((pre) => p.startsWith(pre.toLowerCase())))
      ) ?? { id: 'unplaced', label: 'Other / Unplaced', rank: fallbackRank };

    nodeLaneRank[n.id] = matched.rank;
    let bucket = laneBuckets.get(matched.id);
    if (!bucket) {
      bucket = { id: matched.id, label: matched.label, rank: matched.rank, nodes: [] };
      laneBuckets.set(matched.id, bucket);
    }
    bucket.nodes.push(n);
  }

  return {
    lanes: Array.from(laneBuckets.values()).sort((a, b) => a.rank - b.rank),
    edges: edges.map((e) => ({
      ...e,
      upward: (nodeLaneRank[e.from] ?? 0) > (nodeLaneRank[e.to] ?? 0),
    })),
    nodeLaneRank,
  };
}
