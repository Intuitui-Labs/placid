import type {
  AnalyzerSource,
  CodeGraphDocument,
  EdgeConfidence,
  GraphEdge,
  GraphLayer,
  GraphNode,
} from '../generated/ontology.types.js';

export interface ImpactFilter {
  layers?: GraphLayer[];
  sources?: AnalyzerSource[];
  confidences?: EdgeConfidence[];
  maxDepth?: number;
}

export interface ImpactQueryResult {
  rootId: string;
  upstream: GraphNode[];
  downstream: GraphNode[];
  edges: GraphEdge[];
}

function edgeMatchesFilter(edge: GraphEdge, filter: ImpactFilter): boolean {
  if (filter.layers?.length && !filter.layers.includes(edge.layer as GraphLayer)) return false;
  if (filter.sources?.length && !filter.sources.includes(edge.source as AnalyzerSource)) return false;
  if (filter.confidences?.length && !filter.confidences.includes(edge.confidence as EdgeConfidence)) return false;
  return true;
}

/**
 * Pure N-hop upstream/downstream blast-radius traversal over an ontology-validated CodeGraphDocument.
 */
export function queryBlastRadius(
  doc: CodeGraphDocument,
  rootId: string,
  filter: ImpactFilter = {}
): ImpactQueryResult {
  const maxDepth = filter.maxDepth ?? 3;
  const nodeById = new Map((doc.nodes ?? []).map((n) => [n.id, n]));
  const activeEdges = (doc.edges ?? []).filter((e) => edgeMatchesFilter(e, filter));

  const forward = new Map<string, GraphEdge[]>();
  const reverse = new Map<string, GraphEdge[]>();

  for (const edge of activeEdges) {
    const fList = forward.get(edge.from) ?? [];
    fList.push(edge);
    forward.set(edge.from, fList);

    const rList = reverse.get(edge.to) ?? [];
    rList.push(edge);
    reverse.set(edge.to, rList);
  }

  const walk = (adj: Map<string, GraphEdge[]>, getNext: (e: GraphEdge) => string) => {
    const visited = new Set<string>([rootId]);
    const collectedEdges: GraphEdge[] = [];
    let frontier = [rootId];

    for (let depth = 0; depth < maxDepth && frontier.length > 0; depth++) {
      const nextFrontier: string[] = [];
      for (const curr of frontier) {
        for (const edge of adj.get(curr) ?? []) {
          collectedEdges.push(edge);
          const target = getNext(edge);
          if (!visited.has(target)) {
            visited.add(target);
            nextFrontier.push(target);
          }
        }
      }
      frontier = nextFrontier;
    }

    visited.delete(rootId);
    const nodes = Array.from(visited)
      .map((id) => nodeById.get(id))
      .filter((n): n is GraphNode => Boolean(n));
    return { nodes, edges: collectedEdges };
  };

  const down = walk(forward, (e) => e.to);
  const up = walk(reverse, (e) => e.from);

  const edgeById = new Map<string, GraphEdge>();
  for (const e of [...down.edges, ...up.edges]) {
    edgeById.set(e.id, e);
  }

  return {
    rootId,
    upstream: up.nodes,
    downstream: down.nodes,
    edges: Array.from(edgeById.values()),
  };
}

export interface ShortestPathResult {
  found: boolean;
  nodes: GraphNode[];
  edges: GraphEdge[];
}

/**
 * Finds the shortest directed dependency/call path from `fromId` to `toId` using BFS.
 */
export function findShortestPath(
  doc: CodeGraphDocument,
  fromId: string,
  toId: string,
  filter: ImpactFilter = {}
): ShortestPathResult {
  if (fromId === toId) {
    const n = (doc.nodes ?? []).find((x) => x.id === fromId);
    return { found: Boolean(n), nodes: n ? [n] : [], edges: [] };
  }

  const nodeById = new Map((doc.nodes ?? []).map((n) => [n.id, n]));
  const activeEdges = (doc.edges ?? []).filter((e) => edgeMatchesFilter(e, filter));
  const adj = new Map<string, GraphEdge[]>();
  for (const e of activeEdges) {
    const list = adj.get(e.from) ?? [];
    list.push(e);
    adj.set(e.from, list);
  }

  const visited = new Set<string>([fromId]);
  const parentEdge = new Map<string, GraphEdge>();
  const queue: string[] = [fromId];

  while (queue.length > 0) {
    const curr = queue.shift()!;
    for (const edge of adj.get(curr) ?? []) {
      if (visited.has(edge.to)) continue;
      visited.add(edge.to);
      parentEdge.set(edge.to, edge);
      if (edge.to === toId) {
        const pathEdges: GraphEdge[] = [];
        const pathNodes: GraphNode[] = [];
        let cursor = toId;
        while (cursor !== fromId) {
          const pe = parentEdge.get(cursor)!;
          pathEdges.unshift(pe);
          const node = nodeById.get(cursor);
          if (node) pathNodes.unshift(node);
          cursor = pe.from;
        }
        const startNode = nodeById.get(fromId);
        if (startNode) pathNodes.unshift(startNode);
        return { found: true, nodes: pathNodes, edges: pathEdges };
      }
      queue.push(edge.to);
    }
  }

  return { found: false, nodes: [], edges: [] };
}

/**
 * Returns all circular dependencies and architectural rule violations from the graph.
 */
export function getViolationsAndCycles(doc: CodeGraphDocument): {
  cycles: GraphEdge[];
  ruleViolations: GraphEdge[];
} {
  const edges = doc.edges ?? [];
  return {
    cycles: edges.filter((e) => Boolean(e.circular)),
    ruleViolations: edges.filter((e) => Boolean(e.rule_violation)),
  };
}

export type TypedImpactEdgeKind =
  | 'DEFINES'
  | 'CONSTRAINS'
  | 'DERIVES'
  | 'DEPENDS_ON'
  | 'PART_OF'
  | 'MEDIATES'
  | 'BEARS'
  | 'FLOWS_TO'
  | 'IMPLEMENTS'
  | 'COARSE_GRAINS_TO'
  | 'GOVERNS'
  | 'SIMULATES'
  | 'VERIFIED_BY';

export type ImpactPropagationPolicy = 'invalidate' | 'recompute' | 'warn';
export type ImpactSeverity = 'breaking' | 'stale' | 'warning';

export interface TypedImpactEdge {
  id: string;
  source_id: string;
  target_id: string;
  edge_type: TypedImpactEdgeKind | string;
  propagation_policy: ImpactPropagationPolicy;
  weight?: number;
  rationale?: string;
}

export interface PropagatedImpactItem {
  targetId: string;
  hop: number;
  edgeType: string;
  policy: ImpactPropagationPolicy;
  severity: ImpactSeverity;
  path: string[];
  requiredChecks: Array<'shacl' | 'cue' | 'alloy' | 'jdm' | 'cpm' | 'pysd'>;
  reason: string;
}

export interface ImpactPropagationPlan {
  sourceId: string;
  maxHops: number;
  impacted: PropagatedImpactItem[];
  recomputeCpm: boolean;
  recomputeSimulation: boolean;
  requiredVerifiers: Array<'shacl' | 'cue' | 'alloy' | 'jdm' | 'cpm' | 'pysd'>;
}

function classifyEdgeImpact(
  edge: TypedImpactEdge
): { severity: ImpactSeverity; checks: Array<'shacl' | 'cue' | 'alloy' | 'jdm' | 'cpm' | 'pysd'> } {
  if (edge.propagation_policy === 'warn') {
    return { severity: 'warning', checks: ['shacl'] };
  }
  switch (edge.edge_type) {
    case 'DEFINES':
    case 'DERIVES':
      return { severity: 'breaking', checks: ['shacl', 'alloy', 'cue'] };
    case 'CONSTRAINS':
    case 'GOVERNS':
      return { severity: 'breaking', checks: ['cue', 'alloy', 'jdm', 'shacl'] };
    case 'DEPENDS_ON':
      return { severity: 'stale', checks: ['cpm'] };
    case 'SIMULATES':
    case 'COARSE_GRAINS_TO':
      return { severity: 'stale', checks: ['pysd'] };
    default:
      return {
        severity: edge.propagation_policy === 'invalidate' ? 'stale' : 'warning',
        checks: ['shacl'],
      };
  }
}

/**
 * Cycle-safe cross-layer impact propagation planner.
 * Given a changed entity/atom/ruling/task ID, walks typed ImpactEdges downstream
 * to compute every affected artifact, severity, path, and required verification wave.
 */
export function computeImpactPropagationPlan(
  edges: readonly TypedImpactEdge[],
  sourceId: string,
  maxHops = 6
): ImpactPropagationPlan {
  const forward = new Map<string, TypedImpactEdge[]>();
  for (const e of edges) {
    const list = forward.get(e.source_id) ?? [];
    list.push(e);
    forward.set(e.source_id, list);
  }

  const bestByTarget = new Map<string, PropagatedImpactItem>();
  const queue: Array<{ id: string; hop: number; path: string[] }> = [{ id: sourceId, hop: 0, path: [sourceId] }];
  const visitedEdge = new Set<string>();
  const verifierSet = new Set<'shacl' | 'cue' | 'alloy' | 'jdm' | 'cpm' | 'pysd'>();
  let recomputeCpm = false;
  let recomputeSimulation = false;

  const severityRank: Record<ImpactSeverity, number> = { breaking: 3, stale: 2, warning: 1 };

  while (queue.length > 0) {
    const curr = queue.shift()!;
    if (curr.hop >= maxHops) continue;

    for (const edge of forward.get(curr.id) ?? []) {
      const visitKey = `${curr.id}->${edge.target_id}:${edge.edge_type}`;
      if (visitedEdge.has(visitKey) || edge.target_id === sourceId) continue;
      visitedEdge.add(visitKey);

      const { severity, checks } = classifyEdgeImpact(edge);
      for (const c of checks) {
        verifierSet.add(c);
        if (c === 'cpm') recomputeCpm = true;
        if (c === 'pysd') recomputeSimulation = true;
      }

      const nextPath = [...curr.path, edge.target_id];
      const existing = bestByTarget.get(edge.target_id);
      if (!existing || severityRank[severity] > severityRank[existing.severity]) {
        bestByTarget.set(edge.target_id, {
          targetId: edge.target_id,
          hop: curr.hop + 1,
          edgeType: edge.edge_type,
          policy: edge.propagation_policy,
          severity,
          path: nextPath,
          requiredChecks: checks,
          reason: edge.rationale ?? `${edge.edge_type} impact from ${curr.id}`,
        });
      }

      if (!curr.path.includes(edge.target_id)) {
        queue.push({ id: edge.target_id, hop: curr.hop + 1, path: nextPath });
      }
    }
  }

  return {
    sourceId,
    maxHops,
    impacted: Array.from(bestByTarget.values()).sort((a, b) => a.hop - b.hop || a.targetId.localeCompare(b.targetId)),
    recomputeCpm,
    recomputeSimulation,
    requiredVerifiers: Array.from(verifierSet),
  };
}

export type FasciaEntityLayer =
  | 'holon'
  | 'relator'
  | 'stock'
  | 'flow'
  | 'atom'
  | 'work_item'
  | 'file'
  | 'unknown';

export interface FasciaNodeRef {
  id: string;
  label: string;
  layerKind: FasciaEntityLayer;
}

export interface BidirectionalImpactNode extends PropagatedImpactItem {
  label: string;
  layerKind: FasciaEntityLayer;
}

export interface BidirectionalImpactResult {
  centerId: string;
  centerLabel: string;
  centerLayer: FasciaEntityLayer;
  maxHops: number;
  riskScore: number;
  riskTier: 'low' | 'medium' | 'high' | 'critical';
  boundaryCrossings: string[];
  upstream: BidirectionalImpactNode[];
  downstream: BidirectionalImpactNode[];
  involvedEdgeIds: string[];
  requiredVerifiers: Array<'shacl' | 'cue' | 'alloy' | 'jdm' | 'cpm' | 'pysd'>;
}

/**
 * Bidirectional cross-layer Fascia traversal: walks BOTH upstream root causes and
 * downstream blast ripple from any node, calculating cross-layer crossings and risk score (0..100).
 */
export function computeBidirectionalFasciaImpact(
  edges: readonly TypedImpactEdge[],
  directory: ReadonlyMap<string, FasciaNodeRef>,
  centerId: string,
  maxHops = 4
): BidirectionalImpactResult {
  const forward = new Map<string, TypedImpactEdge[]>();
  const reverse = new Map<string, TypedImpactEdge[]>();
  for (const e of edges) {
    const fl = forward.get(e.source_id) ?? [];
    fl.push(e);
    forward.set(e.source_id, fl);

    const rl = reverse.get(e.target_id) ?? [];
    rl.push(e);
    reverse.set(e.target_id, rl);
  }

  const severityRank: Record<ImpactSeverity, number> = { breaking: 3, stale: 2, warning: 1 };
  const involvedEdges = new Set<string>();
  const verifierSet = new Set<'shacl' | 'cue' | 'alloy' | 'jdm' | 'cpm' | 'pysd'>();
  const crossings = new Set<string>();

  const refOf = (id: string): FasciaNodeRef =>
    directory.get(id) ?? { id, label: id, layerKind: 'unknown' };

  const walk = (isForward: boolean): BidirectionalImpactNode[] => {
    const adj = isForward ? forward : reverse;
    const best = new Map<string, BidirectionalImpactNode>();
    const queue: Array<{ id: string; hop: number; path: string[] }> = [
      { id: centerId, hop: 0, path: [centerId] },
    ];
    const visitedEdge = new Set<string>();

    while (queue.length > 0) {
      const curr = queue.shift()!;
      if (curr.hop >= maxHops) continue;

      for (const edge of adj.get(curr.id) ?? []) {
        const nextId = isForward ? edge.target_id : edge.source_id;
        if (nextId === centerId) continue;
        const visitKey = `${curr.id}->${nextId}:${edge.id}`;
        if (visitedEdge.has(visitKey)) continue;
        visitedEdge.add(visitKey);
        involvedEdges.add(edge.id);

        const fromLayer = refOf(edge.source_id).layerKind;
        const toLayer = refOf(edge.target_id).layerKind;
        if (fromLayer !== toLayer && fromLayer !== 'unknown' && toLayer !== 'unknown') {
          crossings.add(`${fromLayer}->${toLayer}`);
        }

        const { severity, checks } = classifyEdgeImpact(edge);
        if (isForward) {
          for (const c of checks) verifierSet.add(c);
        }

        const nextPath = [...curr.path, nextId];
        const info = refOf(nextId);
        const existing = best.get(nextId);
        if (!existing || severityRank[severity] > severityRank[existing.severity]) {
          best.set(nextId, {
            targetId: nextId,
            label: info.label,
            layerKind: info.layerKind,
            hop: curr.hop + 1,
            edgeType: edge.edge_type,
            policy: edge.propagation_policy,
            severity,
            path: nextPath,
            requiredChecks: checks,
            reason: edge.rationale ?? `${edge.edge_type} link with ${curr.id}`,
          });
        }

        if (!curr.path.includes(nextId)) {
          queue.push({ id: nextId, hop: curr.hop + 1, path: nextPath });
        }
      }
    }

    return Array.from(best.values()).sort(
      (a, b) => a.hop - b.hop || severityRank[b.severity] - severityRank[a.severity] || a.targetId.localeCompare(b.targetId)
    );
  };

  const downstream = walk(true);
  const upstream = walk(false);

  const breakingCount = downstream.filter((d) => d.severity === 'breaking').length;
  const staleCount = downstream.filter((d) => d.severity === 'stale').length;
  const warnCount = downstream.filter((d) => d.severity === 'warning').length;
  const rawScore =
    breakingCount * 22 +
    staleCount * 10 +
    warnCount * 4 +
    crossings.size * 8 +
    Math.min(18, upstream.length * 3);
  const riskScore = Math.min(100, Math.round(rawScore));
  const riskTier: BidirectionalImpactResult['riskTier'] =
    riskScore >= 70 ? 'critical' : riskScore >= 40 ? 'high' : riskScore >= 18 ? 'medium' : 'low';

  const center = refOf(centerId);
  return {
    centerId,
    centerLabel: center.label,
    centerLayer: center.layerKind,
    maxHops,
    riskScore,
    riskTier,
    boundaryCrossings: Array.from(crossings).sort(),
    upstream,
    downstream,
    involvedEdgeIds: Array.from(involvedEdges),
    requiredVerifiers: Array.from(verifierSet),
  };
}
