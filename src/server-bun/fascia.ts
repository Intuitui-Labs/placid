import type { FasciaNodeRef } from '../pipeline/query/impact.js';
import type { MetaAtlasStore } from './db.js';
import type { PackImpactEdge } from './packLoader.js';

export function buildEntityDirectory(store: MetaAtlasStore, packId: string): Map<string, FasciaNodeRef> {
  const dir = new Map<string, FasciaNodeRef>();
  for (const h of store.listHolons(packId)) {
    dir.set(h.id, {
      id: h.id,
      label: h.label,
      layerKind: h.rung_id === 'file' ? 'file' : 'holon',
    });
  }
  for (const r of store.listRelators(packId)) {
    dir.set(r.id, { id: r.id, label: r.label, layerKind: 'relator' });
  }
  for (const s of store.listStocks(packId)) {
    dir.set(s.id, { id: s.id, label: s.label, layerKind: 'stock' });
  }
  for (const f of store.listFlows(packId)) {
    dir.set(f.id, { id: f.id, label: f.label, layerKind: 'flow' });
  }
  for (const a of store.listAtoms(packId)) {
    dir.set(a.id, { id: a.id, label: `${a.atom_kind}: ${a.statement.slice(0, 42)}`, layerKind: 'atom' });
  }
  for (const w of store.listWorkNodes(packId)) {
    dir.set(w.node_id, { id: w.node_id, label: w.title, layerKind: 'work_item' });
  }
  return dir;
}

/**
 * Synthesizes canonical structural links across holons, relators, stocks, flows, atoms, and work_items
 * into `impact_edges` so zero entities remain disconnected islands during Fascia impact traversal.
 */
export function synthesizeFasciaEdges(store: MetaAtlasStore, packId: string): number {
  const existing = store.listImpactEdges(packId);
  const byId = new Set(existing.map((e) => e.id));
  const dir = buildEntityDirectory(store, packId);

  const upsertIfNew = (edge: PackImpactEdge): number => {
    if (edge.source_id === edge.target_id) return 0;
    if (!dir.has(edge.source_id) || !dir.has(edge.target_id)) return 0;
    if (byId.has(edge.id)) return 0;
    byId.add(edge.id);
    store.upsertImpactEdge(packId, edge);
    return 1;
  };

  let added = 0;
  const holons = store.listHolons(packId);
  for (const h of holons) {
    if (h.parent_id) {
      added += upsertIfNew({
        id: `fascia:part:${h.parent_id}->${h.id}`,
        source_id: h.parent_id,
        target_id: h.id,
        edge_type: 'PART_OF',
        propagation_policy: 'recompute',
        weight: 0.65,
        rationale: `Structural hierarchy: ${h.label} nested under ${h.parent_id}`,
      });
    }
  }

  for (const r of store.listRelators(packId)) {
    for (const pid of r.participant_ids) {
      added += upsertIfNew({
        id: `fascia:med:${r.id}->${pid}`,
        source_id: r.id,
        target_id: pid,
        edge_type: 'MEDIATES',
        propagation_policy: 'invalidate',
        weight: 0.9,
        rationale: `Relator ${r.label} binds participant ${pid}`,
      });
    }
  }

  for (const s of store.listStocks(packId)) {
    added += upsertIfNew({
      id: `fascia:bears:${s.bearer_id}->${s.id}`,
      source_id: s.bearer_id,
      target_id: s.id,
      edge_type: 'BEARS',
      propagation_policy: 'recompute',
      weight: 0.8,
      rationale: `Holon ${s.bearer_id} bears quality stock ${s.label}`,
    });
  }

  for (const f of store.listFlows(packId)) {
    if (f.from_stock_id) {
      added += upsertIfNew({
        id: `fascia:flow_in:${f.from_stock_id}->${f.id}`,
        source_id: f.from_stock_id,
        target_id: f.id,
        edge_type: 'FLOWS_TO',
        propagation_policy: 'recompute',
        weight: 0.85,
        rationale: `Stock ${f.from_stock_id} drains into flow ${f.label}`,
      });
    }
    if (f.to_stock_id) {
      added += upsertIfNew({
        id: `fascia:flow_out:${f.id}->${f.to_stock_id}`,
        source_id: f.id,
        target_id: f.to_stock_id,
        edge_type: 'SIMULATES',
        propagation_policy: 'recompute',
        weight: 0.85,
        rationale: `Flow ${f.label} accumulates stock ${f.to_stock_id}`,
      });
    }
  }

  for (const a of store.listAtoms(packId)) {
    for (const d of a.derived_from ?? []) {
      added += upsertIfNew({
        id: `fascia:der:${d}->${a.id}`,
        source_id: d,
        target_id: a.id,
        edge_type: 'DERIVES',
        propagation_policy: 'invalidate',
        weight: 1.0,
        rationale: `Atom ${a.id} logically derives from ${d}`,
      });
    }
  }

  const workItems = store.listWorkNodes(packId);
  const nonFileEntities = [
    ...holons.filter((h) => h.rung_id !== 'file').map((h) => ({ id: h.id, text: h.label.toLowerCase() })),
    ...store.listRelators(packId).map((r) => ({ id: r.id, text: r.label.toLowerCase() })),
    ...store.listStocks(packId).map((s) => ({ id: s.id, text: s.label.toLowerCase() })),
  ];

  for (const w of workItems) {
    if (w.parent_node_id) {
      added += upsertIfNew({
        id: `fascia:wbs_part:${w.parent_node_id}->${w.node_id}`,
        source_id: w.parent_node_id,
        target_id: w.node_id,
        edge_type: 'PART_OF',
        propagation_policy: 'recompute',
        weight: 0.7,
        rationale: `WBS work breakdown parent ${w.parent_node_id}`,
      });
    }
    for (const dep of w.dependencies) {
      added += upsertIfNew({
        id: `fascia:wbs_dep:${dep}->${w.node_id}`,
        source_id: dep,
        target_id: w.node_id,
        edge_type: 'DEPENDS_ON',
        propagation_policy: 'invalidate',
        weight: 1.0,
        rationale: `CPM dependency: ${dep} must complete before ${w.node_id}`,
      });
    }

    // Bridge domain concepts into the WBS tasks that operationalize them (`concept -> work_item`),
    // keeping forward CPM causal directionality intact while enabling bidirectional Fascia exploration.
    const wTokens = w.title
      .toLowerCase()
      .split(/[^a-z0-9]+/)
      .filter((t) => t.length >= 4);
    for (const ent of nonFileEntities) {
      if (wTokens.some((tok) => ent.text.includes(tok) || ent.id.toLowerCase().includes(tok))) {
        added += upsertIfNew({
          id: `fascia:bridge:${ent.id}->${w.node_id}`,
          source_id: ent.id,
          target_id: w.node_id,
          edge_type: 'GOVERNS',
          propagation_policy: 'recompute',
          weight: 0.75,
          rationale: `Entity ${ent.id} governs execution of "${w.title}"`,
        });
      }
    }
  }

  return added;
}
