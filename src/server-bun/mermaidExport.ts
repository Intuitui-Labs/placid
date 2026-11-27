import { toMermaid } from '../canvas-core/mermaid.js';
import type { CanvasGraphIR, CanvasIREdge, CanvasIRNode, CanvasSkin } from '../canvas-core/types.js';
import type { MetaAtlasStore } from './db.js';
import type { ChangePropagator } from './propagator.js';

/**
 * Generates deterministic Mermaid text from live Meta-Atlas pack state so CLI, MCP, and Canvas stay synchronized.
 */
export function buildPackMermaid(
  store: MetaAtlasStore,
  propagator: ChangePropagator,
  packId: string,
  skin: CanvasSkin = 'workflow'
): { packId: string; skin: CanvasSkin; mermaid: string } {
  const staleSet = new Set(store.listStaleness(packId).map((s) => s.target_id));

  if (skin === 'workflow' || skin === 'bpmn') {
    const workItems = store.listWorkNodes(packId);
    const parentIds = new Set(workItems.map((w) => w.parent_node_id).filter((p): p is string => Boolean(p)));
    const leaves = workItems.filter((w) => !parentIds.has(w.node_id) || workItems.length <= 1);
    const cpm = propagator.getCpmSchedule(packId);

    const nodes: CanvasIRNode[] = leaves.map((w, idx) => ({
      id: w.node_id,
      label: `${w.title} [${w.status}]`,
      skin,
      archetype: idx === 0 ? 'trigger' : w.gate_mode === 'human_approval' ? 'gateway' : 'task',
      accent: w.status === 'completed' ? '#10b981' : '#0284c7',
      status: staleSet.has(w.node_id)
        ? 'stale'
        : cpm.tasks[w.node_id]?.isCritical
          ? 'critical'
          : w.status === 'running'
            ? 'running'
            : 'ok',
    }));

    const idSet = new Set(nodes.map((n) => n.id));
    const edges: CanvasIREdge[] = [];
    for (const w of leaves) {
      for (const dep of w.dependencies) {
        if (!idSet.has(dep)) continue;
        const crit = Boolean(cpm.tasks[dep]?.isCritical && cpm.tasks[w.node_id]?.isCritical);
        edges.push({
          id: `cpm:${dep}->${w.node_id}`,
          from: dep,
          to: w.node_id,
          critical: crit,
          animated: crit || w.status === 'running',
        });
      }
    }

    const ir: CanvasGraphIR = {
      nodes,
      edges,
      defaultSkin: skin,
      defaultArrangement: 'dag-lr',
    };
    return { packId, skin, mermaid: toMermaid(ir, skin) };
  }

  const holons = store.listHolons(packId).filter((h) => h.rung_id !== 'file').slice(0, 60);
  const relators = store.listRelators(packId);
  const stocks = store.listStocks(packId);
  const atoms = store.listAtoms(packId).slice(0, 30);

  const nodes: CanvasIRNode[] = [
    ...holons.map((h) => ({
      id: h.id,
      label: h.label,
      skin,
      archetype: 'holon',
      accent: '#0284c7',
      parentId: h.parent_id ?? null,
      status: staleSet.has(h.id) ? ('stale' as const) : ('ok' as const),
    })),
    ...relators.map((r) => ({
      id: r.id,
      label: r.label,
      skin,
      archetype: 'relator',
      accent: '#4f46e5',
      status: staleSet.has(r.id) ? ('stale' as const) : ('ok' as const),
    })),
    ...stocks.map((s) => ({
      id: s.id,
      label: `${s.label} (${s.current_value} ${s.unit})`,
      skin,
      archetype: 'store',
      accent: '#0d9488',
      status: staleSet.has(s.id) ? ('stale' as const) : ('ok' as const),
    })),
    ...atoms.map((a) => ({
      id: a.id,
      label: `${a.id}: ${a.statement.slice(0, 42)}`,
      skin,
      archetype: 'atom',
      accent: '#2563eb',
      status: staleSet.has(a.id) ? ('stale' as const) : ('ok' as const),
    })),
  ];

  const idSet = new Set(nodes.map((n) => n.id));
  const edges: CanvasIREdge[] = [];
  for (const h of holons) {
    if (h.parent_id && idSet.has(h.parent_id) && idSet.has(h.id)) {
      edges.push({ id: `part:${h.parent_id}->${h.id}`, from: h.parent_id, to: h.id, label: 'PART_OF' });
    }
  }
  for (const r of relators) {
    for (const p of r.participant_ids) {
      if (idSet.has(r.id) && idSet.has(p)) {
        edges.push({ id: `rel:${r.id}->${p}`, from: r.id, to: p, label: 'MEDIATES' });
      }
    }
  }
  for (const e of store.listImpactEdges(packId)) {
    if (idSet.has(e.source_id) && idSet.has(e.target_id)) {
      edges.push({ id: e.id, from: e.source_id, to: e.target_id, label: e.edge_type });
    }
  }

  const ir: CanvasGraphIR = {
    nodes,
    edges,
    defaultSkin: skin,
    defaultArrangement: skin === 'mindmap' ? 'radial-tree' : 'dag-lr',
  };
  return { packId, skin, mermaid: toMermaid(ir, skin) };
}
