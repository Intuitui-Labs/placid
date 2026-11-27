import fs from 'node:fs';
import path from 'node:path';
import { toCleanYaml } from '../pipeline/yamlSerializer.js';
import type { MetaAtlasStore } from './db.js';
import type {
  DomainPackManifest,
  PackAtom,
  PackFlow,
  PackHolon,
  PackImpactEdge,
  PackRelator,
  PackRuling,
  PackStock,
  PackWorkItem,
} from './packLoader.js';
import type { ChangePropagator } from './propagator.js';
import type { OxigraphRdfService } from './rdfStore.js';

function cleanOpt<T>(val: T | null | undefined): T | undefined {
  return val === null || val === undefined ? undefined : val;
}

/**
 * Reconstructs an authored DomainPackManifest from live SQLite tables while stripping
 * runtime-synthesized Fascia / code-graph edges so disk manifests stay compact and VCS-friendly.
 */
export function exportPackManifestFromStore(store: MetaAtlasStore, packId: string): DomainPackManifest {
  const base = store.getPackManifest(packId);
  if (!base) {
    throw new Error(`Pack "${packId}" is not loaded in MetaAtlasStore.`);
  }

  const isCodePack = base.pack_kind === 'codebase' || packId === 'placid';

  const holons: PackHolon[] = store
    .listHolons(packId)
    .filter((h) => {
      if (!isCodePack) return true;
      return h.category !== 'source_file' && !h.id.startsWith('mod:');
    })
    .map((h) => ({
      id: h.id,
      label: h.label,
      rung_id: h.rung_id,
      parent_id: h.parent_id ?? null,
      ...(cleanOpt(h.category) ? { category: h.category } : {}),
      ...(cleanOpt(h.description) ? { description: h.description } : {}),
      ...(cleanOpt(h.skos_match) ? { skos_match: h.skos_match } : {}),
    }));

  const relators: PackRelator[] = store.listRelators(packId).map((r) => ({
    id: r.id,
    label: r.label,
    relator_kind: r.relator_kind,
    participant_ids: r.participant_ids,
    ...(cleanOpt(r.polarity) ? { polarity: r.polarity } : {}),
    ...(cleanOpt(r.state) ? { state: r.state } : {}),
  }));

  const stocks: PackStock[] = store.listStocks(packId).map((s) => ({
    id: s.id,
    label: s.label,
    bearer_id: s.bearer_id,
    unit: s.unit,
    initial_value: s.initial_value,
  }));

  const flows: PackFlow[] = store.listFlows(packId).map((f) => ({
    id: f.id,
    label: f.label,
    from_stock_id: f.from_stock_id ?? null,
    to_stock_id: f.to_stock_id ?? null,
    rate_formula: f.rate_formula,
  }));

  const atoms: PackAtom[] = store.listAtoms(packId).map((a) => ({
    id: a.id,
    atom_kind: a.atom_kind,
    statement: a.statement,
    ...(cleanOpt(a.formal_expr) ? { formal_expr: a.formal_expr } : {}),
    ...(a.derived_from && a.derived_from.length > 0 ? { derived_from: a.derived_from } : {}),
    ruling_status: a.ruling_status,
  }));

  const rulings: PackRuling[] = store.listRulings(packId).map((r) => ({
    id: r.id,
    title: r.title,
    status: r.status,
    proposer: r.proposer,
    issued_at: r.issued_at,
    ...(cleanOpt(r.defeats_ruling_id) ? { defeats_ruling_id: r.defeats_ruling_id } : {}),
  }));

  const work_items: PackWorkItem[] = store.listWorkNodes(packId).map((w) => ({
    id: w.node_id,
    title: w.title,
    parent_id: w.parent_node_id ?? null,
    status: w.status,
    assigned_role: w.assigned_role,
    duration_ms: w.duration_ms,
    dependencies: w.dependencies ?? [],
    ...(w.owner_mode && w.owner_mode !== 'hybrid' ? { owner_mode: w.owner_mode } : {}),
    ...(w.gate_mode && w.gate_mode !== 'auto' ? { gate_mode: w.gate_mode } : {}),
  }));

  const impact_edges: PackImpactEdge[] = store
    .listImpactEdges(packId)
    .filter(
      (e) =>
        !e.id.startsWith('fascia:') &&
        !e.id.startsWith('ref:') &&
        !e.id.startsWith('mod-impact:')
    )
    .map((e) => ({
      id: e.id,
      source_id: e.source_id,
      target_id: e.target_id,
      edge_type: e.edge_type,
      propagation_policy: e.propagation_policy,
      ...(typeof e.weight === 'number' ? { weight: e.weight } : {}),
      ...(cleanOpt(e.rationale) ? { rationale: e.rationale } : {}),
    }));

  return {
    pack_id: base.pack_id,
    ...(cleanOpt(base.pack_kind) ? { pack_kind: base.pack_kind } : {}),
    version: base.version,
    title: base.title,
    ...(cleanOpt(base.description) ? { description: base.description } : {}),
    ...(cleanOpt(base.source_graph) ? { source_graph: base.source_graph } : {}),
    rungs: base.rungs,
    ...(cleanOpt(base.lane_lenses) ? { lane_lenses: base.lane_lenses } : {}),
    holons,
    ...(relators.length > 0 ? { relators } : {}),
    ...(stocks.length > 0 ? { stocks } : {}),
    ...(flows.length > 0 ? { flows } : {}),
    ...(atoms.length > 0 ? { atoms } : {}),
    ...(rulings.length > 0 ? { rulings } : {}),
    ...(work_items.length > 0 ? { work_items } : {}),
    ...(impact_edges.length > 0 ? { impact_edges } : {}),
    ...(cleanOpt(base.verifiers) ? { verifiers: base.verifiers } : {}),
    ...(cleanOpt(base.dynamics) ? { dynamics: base.dynamics } : {}),
  };
}

export interface PackDiskDiffResult {
  packId: string;
  manifestPath: string;
  exists: boolean;
  changed: boolean;
  addedLines: number;
  removedLines: number;
  previewLines: string[];
  candidateYaml: string;
}

export function diffPackVsDisk(
  repoRoot: string,
  store: MetaAtlasStore,
  packId: string
): PackDiskDiffResult {
  if (!/^[a-zA-Z0-9_-]+$/.test(packId)) {
    throw new Error(`Invalid packId "${packId}"`);
  }
  const manifestPath = path.join(repoRoot, 'ontology', 'packs', packId, `${packId}.pack.yaml`);
  const exported = exportPackManifestFromStore(store, packId);
  const candidateYaml = toCleanYaml(exported);
  const exists = fs.existsSync(manifestPath);
  const currentText = exists ? fs.readFileSync(manifestPath, 'utf8') : '';

  const curLines = currentText.replace(/\r\n/g, '\n').split('\n');
  const nextLines = candidateYaml.replace(/\r\n/g, '\n').split('\n');
  const curSet = new Set(curLines);
  const nextSet = new Set(nextLines);

  const removed = curLines.filter((l) => l.trim().length > 0 && !nextSet.has(l));
  const added = nextLines.filter((l) => l.trim().length > 0 && !curSet.has(l));
  const changed = !exists || currentText.replace(/\r\n/g, '\n') !== candidateYaml.replace(/\r\n/g, '\n');

  const previewLines = [
    ...removed.slice(0, 20).map((l) => `- ${l}`),
    ...added.slice(0, 30).map((l) => `+ ${l}`),
  ];

  return {
    packId,
    manifestPath,
    exists,
    changed,
    addedLines: added.length,
    removedLines: removed.length,
    previewLines,
    candidateYaml,
  };
}

export function flushPackToDisk(
  repoRoot: string,
  store: MetaAtlasStore,
  rdf: OxigraphRdfService,
  propagator: ChangePropagator,
  packId: string,
  opts: { dryRun?: boolean; writeTtl?: boolean } = {}
): {
  ok: boolean;
  dryRun: boolean;
  packId: string;
  manifestPath: string;
  ttlPath?: string;
  changed: boolean;
  addedLines: number;
  removedLines: number;
  previewLines: string[];
} {
  const diff = diffPackVsDisk(repoRoot, store, packId);
  const ttlPath = opts.writeTtl
    ? path.join(repoRoot, 'ontology', 'packs', packId, `${packId}.snapshot.ttl`)
    : undefined;

  if (!opts.dryRun) {
    fs.mkdirSync(path.dirname(diff.manifestPath), { recursive: true });
    fs.writeFileSync(diff.manifestPath, diff.candidateYaml, 'utf8');
    if (ttlPath) {
      fs.writeFileSync(ttlPath, rdf.getTurtle(store, packId), 'utf8');
    }
    const updatedManifest = exportPackManifestFromStore(store, packId);
    store.db.run(
      `UPDATE domain_packs SET manifest_json = ?, loaded_at_utc = ? WHERE pack_id = ?`,
      [JSON.stringify(updatedManifest), new Date().toISOString(), packId]
    );
    propagator.emitPublic(packId, 'pack_flushed', packId, {
      manifestPath: diff.manifestPath,
      addedLines: diff.addedLines,
      removedLines: diff.removedLines,
      writeTtl: Boolean(opts.writeTtl),
    });
  }

  return {
    ok: true,
    dryRun: Boolean(opts.dryRun),
    packId,
    manifestPath: diff.manifestPath,
    ...(ttlPath ? { ttlPath } : {}),
    changed: diff.changed,
    addedLines: diff.addedLines,
    removedLines: diff.removedLines,
    previewLines: diff.previewLines,
  };
}
