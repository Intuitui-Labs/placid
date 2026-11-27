import type { GraphEdge, GraphNode, LayeredProjection, WeightedGraphEdge } from '@intuitui-labs/placid/browser';
import type {
  CanvasArrangement,
  CanvasGraphIR,
  CanvasIREdge,
  CanvasIRLane,
  CanvasIRNode,
  CanvasNodeStatus,
  CanvasSkin,
} from './types';

export interface AtlasSnapshotLike {
  pack_id: string;
  manifest?: {
    title?: string;
    rungs?: Array<{ id: string; label: string; rank: number }>;
  };
  holons: Array<{ id: string; label: string; rung_id: string; parent_id?: string | null; category?: string }>;
  relators: Array<{ id: string; label: string; relator_kind: string; participant_ids: string[] }>;
  work_items: Array<{
    node_id: string;
    title: string;
    parent_node_id: string | null;
    status: string;
    assigned_role: string;
    duration_ms: number;
    dependencies: string[];
  }>;
  impact_edges: Array<{ id: string; source_id: string; target_id: string; edge_type: string }>;
  cpm: {
    criticalPathIds: string[];
    tasks: Record<string, { durationMs: number; totalFloatMs: number; isCritical: boolean }>;
  };
  staleness: Array<{ target_id: string; severity: string }>;
}

const ACCENTS = ['#0284c7', '#7c3aed', '#0d9488', '#d97706', '#2563eb', '#db2777'];

function accentFor(key: string): string {
  let hash = 0;
  for (let i = 0; i < key.length; i++) {
    hash = (hash * 31 + key.charCodeAt(i)) | 0;
  }
  return ACCENTS[Math.abs(hash) % ACCENTS.length]!;
}

function archetypeForSkin(skin: CanvasSkin, rawKind: string, index: number, isRoot: boolean): string {
  if (skin === 'bpmn') {
    if (index === 0 || isRoot) return 'start-event';
    if (rawKind === 'relator' || rawKind === 'decision' || rawKind === 'rule') return 'gateway';
    return 'task';
  }
  if (skin === 'workflow') {
    if (index === 0 || isRoot) return 'trigger';
    if (rawKind === 'relator' || rawKind === 'rule') return 'branch';
    return 'action';
  }
  if (skin === 'architecture') {
    if (rawKind === 'stock' || rawKind === 'store' || rawKind === 'db') return 'store';
    return 'component';
  }
  if (skin === 'mindmap') {
    return isRoot ? 'root' : 'branch';
  }
  return rawKind || 'kind';
}

export function atlasSnapshotToIR(
  atlas: AtlasSnapshotLike,
  view: 'conceptual' | 'cpm',
  skin: CanvasSkin,
  includeFiles = false
): CanvasGraphIR {
  const staleSet = new Set(atlas.staleness.map((s) => s.target_id));

  if (view === 'cpm') {
    const critSet = new Set(atlas.cpm.criticalPathIds);
    const nodes: CanvasIRNode[] = atlas.work_items.map((w, idx) => {
      const cpm = atlas.cpm.tasks[w.node_id];
      const isCrit = Boolean(cpm?.isCritical || critSet.has(w.node_id));
      const isStale = staleSet.has(w.node_id);
      const status: CanvasNodeStatus = isStale ? 'stale' : isCrit ? 'critical' : 'ok';
      const hrs = Math.round(((cpm?.durationMs ?? w.duration_ms) / 3600000) * 10) / 10;
      const floatHrs = Math.round(((cpm?.totalFloatMs ?? 0) / 3600000) * 10) / 10;
      return {
        id: w.node_id,
        label: w.title,
        subtitle: w.assigned_role,
        skin,
        archetype: archetypeForSkin(skin, w.dependencies.length === 0 ? 'trigger' : 'task', idx, !w.parent_node_id),
        badge: isCrit ? 'CRITICAL' : w.assigned_role,
        secondaryBadge: `${hrs}h`,
        status,
        accent: isCrit ? '#dc2626' : '#0284c7',
        parentId: w.parent_node_id,
        laneId: w.assigned_role,
        metrics: { durationLabel: `${hrs}h`, floatLabel: `float ${floatHrs}h` },
      };
    });

    const nodeIds = new Set(nodes.map((n) => n.id));
    const edges: CanvasIREdge[] = [];
    for (const w of atlas.work_items) {
      for (const dep of w.dependencies) {
        if (!nodeIds.has(dep)) continue;
        const crit = critSet.has(dep) && critSet.has(w.node_id);
        edges.push({
          id: `dep:${dep}->${w.node_id}`,
          from: dep,
          to: w.node_id,
          label: crit ? 'critical path' : undefined,
          kind: crit ? 'critical' : 'flow',
          critical: crit,
          animated: crit,
          color: crit ? '#dc2626' : '#64748b',
          strokeWidth: crit ? 2.4 : 1.5,
        });
      }
    }

    const roles = Array.from(new Set(atlas.work_items.map((w) => w.assigned_role)));
    const lanes: CanvasIRLane[] = roles.map((r, i) => ({ id: r, label: r, rank: i }));

    return {
      nodes,
      edges,
      lanes,
      defaultSkin: skin,
      defaultArrangement: 'dag-lr',
    };
  }

  // Conceptual mode
  const filteredHolons = includeFiles ? atlas.holons : atlas.holons.filter((h) => h.rung_id !== 'file');
  const holonIds = new Set(filteredHolons.map((h) => h.id));
  const nodes: CanvasIRNode[] = filteredHolons.map((h, idx) => ({
    id: h.id,
    label: h.label,
    subtitle: h.category,
    skin,
    archetype: archetypeForSkin(skin, h.category ?? 'kind', idx, !h.parent_id),
    badge: h.rung_id,
    secondaryBadge: staleSet.has(h.id) ? 'STALE' : undefined,
    status: staleSet.has(h.id) ? 'stale' : 'ok',
    accent: accentFor(h.rung_id),
    parentId: h.parent_id ?? null,
    laneId: h.rung_id,
  }));

  for (const r of atlas.relators) {
    nodes.push({
      id: r.id,
      label: r.label,
      subtitle: 'Relator',
      skin,
      archetype: archetypeForSkin(skin, 'relator', nodes.length, false),
      badge: r.relator_kind,
      status: staleSet.has(r.id) ? 'stale' : 'idle',
      accent: '#7c3aed',
      laneId: 'relator',
    });
    holonIds.add(r.id);
  }

  const validIds = new Set(nodes.map((n) => n.id));
  const edges: CanvasIREdge[] = atlas.impact_edges
    .filter((e) => validIds.has(e.source_id) && validIds.has(e.target_id))
    .slice(0, 280)
    .map((e) => ({
      id: e.id,
      from: e.source_id,
      to: e.target_id,
      label: e.edge_type,
      kind: 'impact',
      animated: staleSet.has(e.source_id),
      color: staleSet.has(e.source_id) ? '#d97706' : '#64748b',
      strokeWidth: 1.5,
    }));

  if (edges.length === 0) {
    for (const r of atlas.relators) {
      for (const pid of r.participant_ids) {
        if (validIds.has(pid)) {
          edges.push({
            id: `rel:${r.id}->${pid}`,
            from: pid,
            to: r.id,
            label: r.relator_kind,
            kind: 'relator',
            color: '#7c3aed',
            strokeWidth: 1.4,
          });
        }
      }
    }
  }

  const rungLanes: CanvasIRLane[] = (atlas.manifest?.rungs ?? []).map((r) => ({
    id: r.id,
    label: r.label,
    rank: r.rank,
  }));

  return {
    nodes,
    edges,
    lanes: rungLanes,
    defaultSkin: skin,
    defaultArrangement: 'dag-lr',
  };
}

export function codeGraphToIR(
  nodes: GraphNode[],
  edges: GraphEdge[],
  highlightedIds: Set<string>,
  skin: CanvasSkin = 'architecture'
): CanvasGraphIR {
  const validIds = new Set(nodes.map((n) => n.id));
  const irNodes: CanvasIRNode[] = nodes.map((n, idx) => ({
    id: n.id,
    label: n.label,
    subtitle: n.kind,
    skin,
    archetype: archetypeForSkin(skin, n.kind, idx, false),
    badge: n.kind,
    highlighted: highlightedIds.has(n.id),
    status: highlightedIds.has(n.id) ? 'running' : 'idle',
    accent: accentFor(n.kind),
    laneId: n.kind,
  }));

  const irEdges: CanvasIREdge[] = edges
    .filter((e) => validIds.has(e.from) && validIds.has(e.to))
    .slice(0, 260)
    .map((e) => ({
      id: e.id,
      from: e.from,
      to: e.to,
      label: e.relation,
      kind: 'dependency',
      animated: highlightedIds.has(e.from) && highlightedIds.has(e.to),
      color: '#64748b',
      strokeWidth: 1.5,
    }));

  return {
    nodes: irNodes,
    edges: irEdges,
    defaultSkin: skin,
    defaultArrangement: 'dag-tb',
  };
}

export function swimlaneProjectionToIR(
  projection: LayeredProjection,
  highlightedIds: Set<string>,
  selectedNodeId: string | null,
  showAllEdges: boolean,
  skin: CanvasSkin = 'architecture'
): { ir: CanvasGraphIR; edgeLookup: Map<string, WeightedGraphEdge> } {
  const lanes: CanvasIRLane[] = projection.lanes.map((l) => ({ id: l.id, label: l.label, rank: l.rank }));
  const nodes: CanvasIRNode[] = projection.lanes.flatMap((lane) =>
    lane.nodes.map((n, idx) => ({
      id: n.id,
      label: n.label,
      subtitle: n.source,
      skin,
      archetype: archetypeForSkin(skin, n.kind, idx, false),
      badge: lane.label,
      laneId: lane.id,
      highlighted: highlightedIds.has(n.id),
      status: (highlightedIds.has(n.id) ? 'running' : 'idle') as CanvasNodeStatus,
      accent: accentFor(lane.id),
    }))
  );

  const validIds = new Set(projection.nodes.map((n) => n.id));
  const allValid = projection.edges.filter((e) => validIds.has(e.from) && validIds.has(e.to));
  const filtered = showAllEdges
    ? allValid
    : selectedNodeId
      ? allValid.filter((e) => e.from === selectedNodeId || e.to === selectedNodeId || Boolean(e.upward || e.circular))
      : [...allValid]
          .sort(
            (a, b) =>
              Number(Boolean(b.upward || b.circular)) - Number(Boolean(a.upward || a.circular)) ||
              (b.weight ?? 1) - (a.weight ?? 1)
          )
          .slice(0, 32);

  const edgeLookup = new Map<string, WeightedGraphEdge>();
  const edges: CanvasIREdge[] = filtered.slice(0, 250).map((e) => {
    edgeLookup.set(e.id, e);
    const w = e.weight ?? 1;
    const bad = Boolean(e.upward || e.circular);
    return {
      id: e.id,
      from: e.from,
      to: e.to,
      label: `${e.upward ? '↑ ' : ''}${w > 1 ? `×${w}` : ''}`.trim() || undefined,
      kind: bad ? 'critical' : 'dependency',
      animated: bad,
      critical: bad,
      upward: Boolean(e.upward),
      color: bad ? '#e11d48' : '#475569',
      strokeWidth: Math.min(6, 1.4 + Math.log2(Math.max(1, w))),
    };
  });

  return {
    ir: { nodes, edges, lanes, defaultSkin: skin, defaultArrangement: 'swimlanes' },
    edgeLookup,
  };
}

/**
 * Generates deterministic 50 / 500 / 2,000-node layered/branched graphs for fair 3-engine benchmarking.
 */
export function generateSyntheticBenchmarkGraph(
  nodeCount: 50 | 500 | 2000 | number,
  skin: CanvasSkin,
  arrangement: CanvasArrangement = 'dag-lr'
): CanvasGraphIR {
  const laneCount = 4;
  const lanes: CanvasIRLane[] = Array.from({ length: laneCount }, (_, i) => ({
    id: `lane-${i}`,
    label: ['Trigger / Ingress', 'Transform / Rules', 'Verify / Gate', 'Commit / Sink'][i]!,
    rank: i,
  }));

  const nodes: CanvasIRNode[] = [];
  const edges: CanvasIREdge[] = [];
  const statuses: CanvasNodeStatus[] = ['idle', 'ok', 'running', 'stale', 'critical'];

  for (let i = 0; i < nodeCount; i++) {
    const laneIdx = i % laneCount;
    const archetype = archetypeForSkin(skin, i % 7 === 0 ? 'relator' : 'task', i, i === 0);
    const status = statuses[i % statuses.length]!;
    nodes.push({
      id: `bench-${i}`,
      label: `${skin.toUpperCase()} Node ${i + 1}`,
      subtitle: `layer:${laneIdx} · seg:${Math.floor(i / laneCount)}`,
      skin,
      archetype,
      badge: `S${laneIdx}`,
      secondaryBadge: `${10 + (i % 45)}ms`,
      status,
      accent: ACCENTS[laneIdx % ACCENTS.length]!,
      laneId: lanes[laneIdx]!.id,
      parentId: i > 0 ? `bench-${Math.floor((i - 1) / 3)}` : null,
      metrics: { durationLabel: `${12 + (i % 60)}ms`, tickCount: 0 },
    });

    if (i > 0) {
      const parent = Math.floor((i - 1) / 2);
      const isCrit = i % 11 === 0;
      edges.push({
        id: `eb-${parent}-${i}`,
        from: `bench-${parent}`,
        to: `bench-${i}`,
        label: nodeCount <= 120 ? (isCrit ? 'crit' : 'next') : undefined,
        kind: isCrit ? 'critical' : 'flow',
        critical: isCrit,
        animated: isCrit && nodeCount <= 500,
        color: isCrit ? '#dc2626' : '#64748b',
        strokeWidth: isCrit ? 2.2 : 1.4,
      });
    }
  }

  return {
    nodes,
    edges,
    lanes,
    defaultSkin: skin,
    defaultArrangement: arrangement,
  };
}

/**
 * Produces an incremental IR patch simulating live Bun SSE change-propagation ticks.
 * Reuses untouched CanvasIRNode object references so fine-grained stores & memo selectors show true differential speed.
 */
export function applyBurstMutation(ir: CanvasGraphIR, tickIndex: number, batchSize = 18): CanvasGraphIR {
  const len = ir.nodes.length;
  if (len === 0) return ir;
  const stride = Math.max(1, Math.floor(len / batchSize));
  const mutatedIndices = new Set<number>();
  for (let k = 0; k < batchSize && k < len; k++) {
    mutatedIndices.add((tickIndex * 7 + k * stride) % len);
  }

  const cycle: CanvasNodeStatus[] = ['running', 'ok', 'stale', 'critical'];
  const nextNodes = ir.nodes.map((node, idx) => {
    if (!mutatedIndices.has(idx)) return node;
    const nextStatus = cycle[(tickIndex + idx) % cycle.length]!;
    return {
      ...node,
      status: nextStatus,
      secondaryBadge: `t${tickIndex}·${nextStatus}`,
      metrics: {
        ...node.metrics,
        tickCount: (node.metrics?.tickCount ?? 0) + 1,
      },
    };
  });

  return {
    ...ir,
    nodes: nextNodes,
  };
}
