import { Database } from 'bun:sqlite';
import crypto from 'node:crypto';
import {
  computeFacetEtags,
  defaultFacetsForWorkItem,
  fnv1a64Hex,
  initMetaAtlasSchema,
  stableJson,
} from './dbSchema.js';
import type {
  ChangeEventRow,
  ChangeRequestRow,
  EditableFacetRole,
  ProjectBaselineRow,
  StalenessRow,
  StoredWorkNode,
  VerificationReceiptRow,
  WorkGateMode,
  WorkOwnerMode,
} from './dbTypes.js';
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

export type {
  ChangeEventRow,
  ChangeRequestRow,
  EditableFacetRole,
  ProjectBaselineRow,
  StalenessRow,
  StoredWorkNode,
  VerificationReceiptRow,
  WorkGateMode,
  WorkOwnerMode,
};
export { fnv1a64Hex };

export class MetaAtlasStore {
  readonly db: Database;

  constructor(dbPath = ':memory:') {
    this.db = new Database(dbPath, { create: true });
    this.db.exec('PRAGMA journal_mode = WAL; PRAGMA synchronous = NORMAL;');
    initMetaAtlasSchema(this.db);
  }

  getActivePackId(): string | null {
    const row = this.db.query(`SELECT value FROM app_state WHERE key = 'active_pack_id'`).get() as { value: string } | null;
    return row?.value ?? null;
  }

  setActivePackId(packId: string): void {
    this.db.run(`INSERT OR REPLACE INTO app_state (key, value) VALUES ('active_pack_id', ?)`, [packId]);
  }

  seedPack(manifest: DomainPackManifest, setActive = true): void {
    const now = new Date().toISOString();
    const packId = manifest.pack_id;

    const tx = this.db.transaction(() => {
      this.db.run(
        `INSERT OR REPLACE INTO domain_packs (pack_id, version, title, manifest_json, loaded_at_utc) VALUES (?, ?, ?, ?, ?)`,
        [packId, manifest.version, manifest.title, JSON.stringify(manifest), now]
      );

      for (const tbl of ['holons', 'relators', 'stocks', 'flows', 'atoms', 'rulings', 'work_items', 'impact_edges', 'artifact_staleness']) {
        this.db.run(`DELETE FROM ${tbl} WHERE pack_id = ?`, [packId]);
      }

      for (const h of manifest.holons ?? []) {
        this.db.run(
          `INSERT INTO holons (pack_id, id, label, rung_id, parent_id, category, description, skos_match) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
          [packId, h.id, h.label, h.rung_id, h.parent_id ?? null, h.category ?? null, h.description ?? null, h.skos_match ?? null]
        );
      }

      for (const r of manifest.relators ?? []) {
        this.db.run(
          `INSERT INTO relators (pack_id, id, label, relator_kind, participants_json, polarity, state) VALUES (?, ?, ?, ?, ?, ?, ?)`,
          [packId, r.id, r.label, r.relator_kind, JSON.stringify(r.participant_ids ?? []), r.polarity ?? null, r.state ?? null]
        );
      }

      for (const s of manifest.stocks ?? []) {
        this.db.run(
          `INSERT INTO stocks (pack_id, id, label, bearer_id, unit, initial_value, current_value) VALUES (?, ?, ?, ?, ?, ?, ?)`,
          [packId, s.id, s.label, s.bearer_id, s.unit, s.initial_value ?? 0, s.initial_value ?? 0]
        );
      }

      for (const f of manifest.flows ?? []) {
        this.db.run(
          `INSERT INTO flows (pack_id, id, label, from_stock_id, to_stock_id, rate_formula) VALUES (?, ?, ?, ?, ?, ?)`,
          [packId, f.id, f.label, f.from_stock_id ?? null, f.to_stock_id ?? null, f.rate_formula]
        );
      }

      for (const a of manifest.atoms ?? []) {
        this.db.run(
          `INSERT INTO atoms (pack_id, id, atom_kind, statement, formal_expr, derived_from_json, ruling_status, version_num) VALUES (?, ?, ?, ?, ?, ?, ?, 1)`,
          [packId, a.id, a.atom_kind, a.statement, a.formal_expr ?? null, JSON.stringify(a.derived_from ?? []), a.ruling_status]
        );
      }

      for (const rul of manifest.rulings ?? []) {
        this.db.run(
          `INSERT INTO rulings (pack_id, id, title, status, proposer, issued_at, defeats_ruling_id) VALUES (?, ?, ?, ?, ?, ?, ?)`,
          [packId, rul.id, rul.title, rul.status, rul.proposer, rul.issued_at, rul.defeats_ruling_id ?? null]
        );
      }

      const workItems = manifest.work_items ?? [];
      const depthOf = (w: PackWorkItem): number => {
        let d = 0;
        let p = w.parent_id;
        const seen = new Set<string>();
        while (p && !seen.has(p)) {
          seen.add(p);
          d += 1;
          p = workItems.find((x) => x.id === p)?.parent_id ?? null;
        }
        return d;
      };

      for (const w of workItems) {
        const facets = defaultFacetsForWorkItem(packId, w);
        const etags = computeFacetEtags(facets);
        const role = w.assigned_role ?? 'projm';
        const defaultGate: WorkGateMode =
          w.gate_mode ?? (role === 'pm' || role === 'projm' || role === 'qa_audit' ? 'human_approval' : 'auto');
        const defaultOwner: WorkOwnerMode = w.owner_mode ?? 'hybrid';
        this.db.run(
          `INSERT INTO work_items (pack_id, node_id, parent_node_id, layer_depth, title, status, assigned_role, duration_ms, optimistic_ms, most_likely_ms, pessimistic_ms, planned_cost_usd, actual_cost_usd, dependencies_json, owner_mode, gate_mode, claimed_by, claimed_at_utc, artifact_summary, facets_json, facet_etags_json)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            packId,
            w.id,
            w.parent_id ?? null,
            depthOf(w),
            w.title,
            w.status,
            role,
            w.duration_ms ?? 0,
            w.optimistic_ms ?? null,
            w.most_likely_ms ?? null,
            w.pessimistic_ms ?? null,
            w.planned_cost_usd ?? null,
            w.actual_cost_usd ?? null,
            JSON.stringify(w.dependencies ?? []),
            defaultOwner,
            defaultGate,
            null,
            null,
            null,
            JSON.stringify(facets),
            JSON.stringify(etags),
          ]
        );
        this.recordVersion(packId, w.id, 'work_item', { ...w, facets });
      }

      for (const e of manifest.impact_edges ?? []) {
        this.db.run(
          `INSERT INTO impact_edges (pack_id, id, source_id, target_id, edge_type, propagation_policy, weight, rationale)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
          [packId, e.id, e.source_id, e.target_id, e.edge_type, e.propagation_policy, e.weight ?? 1.0, e.rationale ?? null]
        );
      }

      if (setActive) {
        this.setActivePackId(packId);
      }
    });
    tx();
  }

  getPackManifest(packId: string): DomainPackManifest | null {
    const row = this.db.query(`SELECT manifest_json FROM domain_packs WHERE pack_id = ?`).get(packId) as { manifest_json: string } | null;
    return row ? (JSON.parse(row.manifest_json) as DomainPackManifest) : null;
  }

  listPacks(): Array<{ pack_id: string; version: string; title: string; loaded_at_utc: string }> {
    return this.db.query(`SELECT pack_id, version, title, loaded_at_utc FROM domain_packs ORDER BY pack_id`).all() as Array<{
      pack_id: string;
      version: string;
      title: string;
      loaded_at_utc: string;
    }>;
  }

  listHolons(packId: string): PackHolon[] {
    return this.db
      .query(`SELECT id, label, rung_id, parent_id, category, description, skos_match FROM holons WHERE pack_id = ?`)
      .all(packId) as PackHolon[];
  }

  updateHolon(packId: string, id: string, patch: { label?: string; description?: string; rung_id?: string }): PackHolon {
    const existing = this.listHolons(packId).find((h) => h.id === id);
    if (!existing) throw new Error(`Holon "${id}" not found in pack "${packId}"`);
    const nextLabel = patch.label ?? existing.label;
    const nextDesc = patch.description !== undefined ? patch.description : existing.description ?? null;
    const nextRung = patch.rung_id ?? existing.rung_id;
    this.db.run(
      `UPDATE holons SET label = ?, description = ?, rung_id = ? WHERE pack_id = ? AND id = ?`,
      [nextLabel, nextDesc, nextRung, packId, id]
    );
    const updated = { ...existing, label: nextLabel, description: nextDesc ?? undefined, rung_id: nextRung };
    this.recordVersion(packId, id, 'holon', updated);
    return updated;
  }

  listRelators(packId: string): PackRelator[] {
    const rows = this.db
      .query(`SELECT id, label, relator_kind, participants_json, polarity, state FROM relators WHERE pack_id = ?`)
      .all(packId) as Array<{
      id: string;
      label: string;
      relator_kind: string;
      participants_json: string;
      polarity: string | null;
      state: string | null;
    }>;
    return rows.map((r) => ({
      id: r.id,
      label: r.label,
      relator_kind: r.relator_kind,
      participant_ids: JSON.parse(r.participants_json) as string[],
      polarity: r.polarity ?? undefined,
      state: r.state ?? undefined,
    }));
  }

  updateRelator(packId: string, id: string, patch: { state?: string; polarity?: string }): PackRelator {
    const existing = this.listRelators(packId).find((r) => r.id === id);
    if (!existing) throw new Error(`Relator "${id}" not found in pack "${packId}"`);
    const nextState = patch.state ?? existing.state ?? null;
    const nextPol = patch.polarity ?? existing.polarity ?? null;
    this.db.run(`UPDATE relators SET state = ?, polarity = ? WHERE pack_id = ? AND id = ?`, [nextState, nextPol, packId, id]);
    const updated = { ...existing, state: nextState ?? undefined, polarity: nextPol ?? undefined };
    this.recordVersion(packId, id, 'relator', updated);
    return updated;
  }

  listStocks(packId: string): Array<PackStock & { current_value: number }> {
    return this.db
      .query(`SELECT id, label, bearer_id, unit, initial_value, current_value FROM stocks WHERE pack_id = ?`)
      .all(packId) as Array<PackStock & { current_value: number }>;
  }

  listFlows(packId: string): PackFlow[] {
    return this.db
      .query(`SELECT id, label, from_stock_id, to_stock_id, rate_formula FROM flows WHERE pack_id = ?`)
      .all(packId) as PackFlow[];
  }

  listAtoms(packId: string): Array<PackAtom & { version_num: number }> {
    const rows = this.db
      .query(`SELECT id, atom_kind, statement, formal_expr, derived_from_json, ruling_status, version_num FROM atoms WHERE pack_id = ?`)
      .all(packId) as Array<{
      id: string;
      atom_kind: 'D' | 'P' | 'C' | 'N';
      statement: string;
      formal_expr: string | null;
      derived_from_json: string;
      ruling_status: 'R' | 'T';
      version_num: number;
    }>;
    return rows.map((r) => ({
      id: r.id,
      atom_kind: r.atom_kind,
      statement: r.statement,
      formal_expr: r.formal_expr ?? undefined,
      derived_from: JSON.parse(r.derived_from_json) as string[],
      ruling_status: r.ruling_status,
      version_num: r.version_num,
    }));
  }

  updateAtom(
    packId: string,
    id: string,
    patch: { statement?: string; formal_expr?: string; ruling_status?: 'R' | 'T' }
  ): PackAtom & { version_num: number } {
    const existing = this.listAtoms(packId).find((a) => a.id === id);
    if (!existing) throw new Error(`Atom "${id}" not found in pack "${packId}"`);
    const nextStatement = patch.statement ?? existing.statement;
    const nextFormal = patch.formal_expr !== undefined ? patch.formal_expr : existing.formal_expr ?? null;
    const nextRuling = patch.ruling_status ?? existing.ruling_status;
    const nextVer = existing.version_num + 1;
    this.db.run(
      `UPDATE atoms SET statement = ?, formal_expr = ?, ruling_status = ?, version_num = ? WHERE pack_id = ? AND id = ?`,
      [nextStatement, nextFormal, nextRuling, nextVer, packId, id]
    );
    const updated = { ...existing, statement: nextStatement, formal_expr: nextFormal ?? undefined, ruling_status: nextRuling, version_num: nextVer };
    this.recordVersion(packId, id, 'atom', updated);
    return updated;
  }

  listRulings(packId: string): PackRuling[] {
    return this.db
      .query(`SELECT id, title, status, proposer, issued_at, defeats_ruling_id FROM rulings WHERE pack_id = ?`)
      .all(packId) as PackRuling[];
  }

  listWorkNodes(packId: string): StoredWorkNode[] {
    const rows = this.db
      .query(
        `SELECT pack_id, node_id, parent_node_id, layer_depth, title, status, assigned_role, duration_ms, optimistic_ms, most_likely_ms, pessimistic_ms, planned_cost_usd, actual_cost_usd, dependencies_json, owner_mode, gate_mode, claimed_by, claimed_at_utc, artifact_summary, facets_json, facet_etags_json
         FROM work_items WHERE pack_id = ? ORDER BY layer_depth ASC, node_id ASC`
      )
      .all(packId) as Array<{
      pack_id: string;
      node_id: string;
      parent_node_id: string | null;
      layer_depth: number;
      title: string;
      status: string;
      assigned_role: string;
      duration_ms: number;
      optimistic_ms: number | null;
      most_likely_ms: number | null;
      pessimistic_ms: number | null;
      planned_cost_usd: number | null;
      actual_cost_usd: number | null;
      dependencies_json: string;
      owner_mode: WorkOwnerMode;
      gate_mode: WorkGateMode;
      claimed_by: string | null;
      claimed_at_utc: string | null;
      artifact_summary: string | null;
      facets_json: string;
      facet_etags_json: string;
    }>;
    return rows.map((r) => ({
      node_id: r.node_id,
      pack_id: r.pack_id,
      parent_node_id: r.parent_node_id,
      layer_depth: r.layer_depth,
      title: r.title,
      status: r.status,
      assigned_role: r.assigned_role,
      duration_ms: r.duration_ms,
      optimistic_ms: r.optimistic_ms ?? null,
      most_likely_ms: r.most_likely_ms ?? null,
      pessimistic_ms: r.pessimistic_ms ?? null,
      planned_cost_usd: r.planned_cost_usd ?? null,
      actual_cost_usd: r.actual_cost_usd ?? null,
      dependencies: JSON.parse(r.dependencies_json) as string[],
      owner_mode: r.owner_mode ?? 'hybrid',
      gate_mode: r.gate_mode ?? 'auto',
      claimed_by: r.claimed_by ?? null,
      claimed_at_utc: r.claimed_at_utc ?? null,
      artifact_summary: r.artifact_summary ?? null,
      facets: JSON.parse(r.facets_json) as Record<EditableFacetRole, Record<string, unknown>>,
      facet_etags: JSON.parse(r.facet_etags_json) as Record<EditableFacetRole, string>,
    }));
  }

  getWorkNode(packId: string, nodeId: string): StoredWorkNode | null {
    return this.listWorkNodes(packId).find((n) => n.node_id === nodeId) ?? null;
  }

  patchWorkNodeFacet(
    packId: string,
    nodeId: string,
    role: EditableFacetRole,
    actorRole: string,
    ifMatchEtag: string,
    facetData: Record<string, unknown>
  ): { ok: true; node: StoredWorkNode } | { ok: false; status: 403 | 404 | 409; error: string } {
    if (actorRole !== role) {
      return { ok: false, status: 403, error: `RBAC denied: actor_role "${actorRole}" cannot mutate "${role}" facet` };
    }
    const existing = this.getWorkNode(packId, nodeId);
    if (!existing) {
      return { ok: false, status: 404, error: `WorkNode "${nodeId}" not found` };
    }
    if (ifMatchEtag !== existing.facet_etags[role]) {
      return {
        ok: false,
        status: 409,
        error: `ETag mismatch for "${role}": expected "${existing.facet_etags[role]}", got "${ifMatchEtag}"`,
      };
    }

    const nextFacets = { ...existing.facets, [role]: facetData };
    const nextEtags = computeFacetEtags(nextFacets);
    let nextDuration = existing.duration_ms;
    let nextDeps = existing.dependencies;
    if (role === 'projm') {
      if (typeof facetData.duration_ms === 'number') nextDuration = Math.max(0, Math.round(facetData.duration_ms));
      else if (typeof facetData.sla_ms === 'number') nextDuration = Math.max(0, Math.round(facetData.sla_ms));
      if (Array.isArray(facetData.dependencies)) {
        nextDeps = facetData.dependencies.map((d) => String(d));
      }
    }

    this.db.run(
      `UPDATE work_items SET duration_ms = ?, dependencies_json = ?, facets_json = ?, facet_etags_json = ? WHERE pack_id = ? AND node_id = ?`,
      [nextDuration, JSON.stringify(nextDeps), JSON.stringify(nextFacets), JSON.stringify(nextEtags), packId, nodeId]
    );
    const updated = this.getWorkNode(packId, nodeId)!;
    this.recordVersion(packId, nodeId, 'work_item', updated);
    return { ok: true, node: updated };
  }

  updateWorkItemSchedule(
    packId: string,
    nodeId: string,
    patch: {
      duration_ms?: number;
      status?: string;
      dependencies?: string[];
      title?: string;
      owner_mode?: WorkOwnerMode;
      gate_mode?: WorkGateMode;
      claimed_by?: string | null;
      artifact_summary?: string | null;
    }
  ): StoredWorkNode {
    const existing = this.getWorkNode(packId, nodeId);
    if (!existing) throw new Error(`WorkItem "${nodeId}" not found in pack "${packId}"`);
    const nextDuration = patch.duration_ms !== undefined ? Math.max(0, Math.round(patch.duration_ms)) : existing.duration_ms;
    const nextStatus = patch.status ?? existing.status;
    const nextDeps = patch.dependencies ?? existing.dependencies;
    const nextTitle = patch.title ?? existing.title;
    const nextOwner = patch.owner_mode ?? existing.owner_mode;
    const nextGate = patch.gate_mode ?? existing.gate_mode;
    const nextClaimedBy = patch.claimed_by !== undefined ? patch.claimed_by : existing.claimed_by;
    const nextClaimedAt = patch.claimed_by !== undefined ? (patch.claimed_by ? new Date().toISOString() : null) : existing.claimed_at_utc;
    const nextSummary = patch.artifact_summary !== undefined ? patch.artifact_summary : existing.artifact_summary;
    const nextFacets = {
      ...existing.facets,
      projm: {
        ...existing.facets.projm,
        duration_ms: nextDuration,
        sla_ms: nextDuration,
        dependencies: nextDeps,
      },
    };
    const nextEtags = computeFacetEtags(nextFacets);

    this.db.run(
      `UPDATE work_items SET title = ?, status = ?, duration_ms = ?, dependencies_json = ?, owner_mode = ?, gate_mode = ?, claimed_by = ?, claimed_at_utc = ?, artifact_summary = ?, facets_json = ?, facet_etags_json = ? WHERE pack_id = ? AND node_id = ?`,
      [
        nextTitle,
        nextStatus,
        nextDuration,
        JSON.stringify(nextDeps),
        nextOwner,
        nextGate,
        nextClaimedBy,
        nextClaimedAt,
        nextSummary,
        JSON.stringify(nextFacets),
        JSON.stringify(nextEtags),
        packId,
        nodeId,
      ]
    );
    const updated = this.getWorkNode(packId, nodeId)!;
    this.recordVersion(packId, nodeId, 'work_item', updated);
    return updated;
  }

  createWorkItem(
    packId: string,
    input: {
      id: string;
      title: string;
      parent_id?: string | null;
      assigned_role?: string;
      duration_ms?: number;
      dependencies?: string[];
      owner_mode?: WorkOwnerMode;
      gate_mode?: WorkGateMode;
    }
  ): StoredWorkNode {
    if (this.getWorkNode(packId, input.id)) {
      throw new Error(`WorkItem "${input.id}" already exists in pack "${packId}"`);
    }
    const existingAll = this.listWorkNodes(packId);
    const parent = input.parent_id ? existingAll.find((n) => n.node_id === input.parent_id) : null;
    const depth = parent ? parent.layer_depth + 1 : 0;
    const item: PackWorkItem = {
      id: input.id,
      title: input.title,
      parent_id: input.parent_id ?? null,
      status: 'pending',
      assigned_role: input.assigned_role ?? 'architect',
      duration_ms: input.duration_ms ?? 3600000,
      dependencies: input.dependencies ?? [],
    };
    const facets = defaultFacetsForWorkItem(packId, item);
    const etags = computeFacetEtags(facets);
    const ownerMode = input.owner_mode ?? 'hybrid';
    const gateMode = input.gate_mode ?? (item.assigned_role === 'projm' || item.assigned_role === 'pm' ? 'human_approval' : 'auto');
    this.db.run(
      `INSERT INTO work_items (pack_id, node_id, parent_node_id, layer_depth, title, status, assigned_role, duration_ms, dependencies_json, owner_mode, gate_mode, claimed_by, claimed_at_utc, artifact_summary, facets_json, facet_etags_json)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        packId,
        item.id,
        item.parent_id ?? null,
        depth,
        item.title,
        item.status,
        item.assigned_role ?? 'architect',
        item.duration_ms,
        JSON.stringify(item.dependencies ?? []),
        ownerMode,
        gateMode,
        null,
        null,
        null,
        JSON.stringify(facets),
        JSON.stringify(etags),
      ]
    );
    const created = this.getWorkNode(packId, item.id)!;
    this.recordVersion(packId, item.id, 'work_item', created);
    return created;
  }

  deleteImpactEdge(packId: string, edgeId: string): boolean {
    const res = this.db.run(`DELETE FROM impact_edges WHERE pack_id = ? AND id = ?`, [packId, edgeId]);
    return res.changes > 0;
  }

  listImpactEdges(packId: string): PackImpactEdge[] {
    const rows = this.db
      .query(`SELECT id, source_id, target_id, edge_type, propagation_policy, weight, rationale FROM impact_edges WHERE pack_id = ?`)
      .all(packId) as Array<{
      id: string;
      source_id: string;
      target_id: string;
      edge_type: string;
      propagation_policy: 'invalidate' | 'recompute' | 'warn';
      weight: number;
      rationale: string | null;
    }>;
    return rows.map((r) => ({
      ...r,
      rationale: r.rationale ?? undefined,
    }));
  }

  upsertImpactEdge(packId: string, edge: PackImpactEdge): void {
    this.db.run(
      `INSERT OR REPLACE INTO impact_edges (pack_id, id, source_id, target_id, edge_type, propagation_policy, weight, rationale)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [packId, edge.id, edge.source_id, edge.target_id, edge.edge_type, edge.propagation_policy, edge.weight ?? 1.0, edge.rationale ?? null]
    );
  }

  upsertStaleness(row: StalenessRow): void {
    this.db.run(
      `INSERT OR REPLACE INTO artifact_staleness (pack_id, target_id, cause_change_id, cause_node_id, severity, reason, status, required_checks_json, path_json, updated_at_utc)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        row.pack_id,
        row.target_id,
        row.cause_change_id,
        row.cause_node_id,
        row.severity,
        row.reason,
        row.status,
        JSON.stringify(row.required_checks),
        JSON.stringify(row.path),
        row.updated_at_utc,
      ]
    );
  }

  listStaleness(packId: string): StalenessRow[] {
    const rows = this.db
      .query(`SELECT target_id, pack_id, cause_change_id, cause_node_id, severity, reason, status, required_checks_json, path_json, updated_at_utc FROM artifact_staleness WHERE pack_id = ? ORDER BY updated_at_utc DESC`)
      .all(packId) as Array<{
      target_id: string;
      pack_id: string;
      cause_change_id: string;
      cause_node_id: string;
      severity: 'breaking' | 'stale' | 'warning';
      reason: string;
      status: 'stale' | 'revalidating' | 'clean' | 'failed';
      required_checks_json: string;
      path_json: string;
      updated_at_utc: string;
    }>;
    return rows.map((r) => ({
      target_id: r.target_id,
      pack_id: r.pack_id,
      cause_change_id: r.cause_change_id,
      cause_node_id: r.cause_node_id,
      severity: r.severity,
      reason: r.reason,
      status: r.status,
      required_checks: JSON.parse(r.required_checks_json) as string[],
      path: JSON.parse(r.path_json) as string[],
      updated_at_utc: r.updated_at_utc,
    }));
  }

  clearStalenessForTargets(packId: string, targetIds: string[], status: 'clean' | 'failed' = 'clean'): void {
    const now = new Date().toISOString();
    for (const tid of targetIds) {
      if (status === 'clean') {
        this.db.run(`DELETE FROM artifact_staleness WHERE pack_id = ? AND target_id = ?`, [packId, tid]);
      } else {
        this.db.run(`UPDATE artifact_staleness SET status = 'failed', updated_at_utc = ? WHERE pack_id = ? AND target_id = ?`, [
          now,
          packId,
          tid,
        ]);
      }
    }
  }

  recordVersion(packId: string, entityId: string, entityKind: string, snapshot: unknown): number {
    const row = this.db
      .query(`SELECT COALESCE(MAX(version_num), 0) AS max_ver FROM node_versions WHERE pack_id = ? AND entity_id = ?`)
      .get(packId, entityId) as { max_ver: number };
    const nextVer = (row?.max_ver ?? 0) + 1;
    const raw = stableJson(snapshot);
    this.db.run(
      `INSERT INTO node_versions (version_id, pack_id, entity_id, entity_kind, version_num, content_hash, snapshot_json, created_at_utc)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        crypto.randomUUID(),
        packId,
        entityId,
        entityKind,
        nextVer,
        `fnv1a64:${fnv1a64Hex(raw)}`,
        JSON.stringify(snapshot),
        new Date().toISOString(),
      ]
    );
    return nextVer;
  }

  listEntityVersions(packId: string, entityId: string): Array<{
    version_id: string;
    version_num: number;
    entity_kind: string;
    content_hash: string;
    created_at_utc: string;
  }> {
    return this.db
      .query(
        `SELECT version_id, version_num, entity_kind, content_hash, created_at_utc
         FROM node_versions WHERE pack_id = ? AND entity_id = ? ORDER BY version_num DESC`
      )
      .all(packId, entityId) as Array<{
      version_id: string;
      version_num: number;
      entity_kind: string;
      content_hash: string;
      created_at_utc: string;
    }>;
  }

  appendChangeEvent(packId: string, eventType: string, sourceId: string, payload: Record<string, unknown>): ChangeEventRow {
    const eventId = `evt_${crypto.randomUUID()}`;
    const now = new Date().toISOString();
    const res = this.db.run(
      `INSERT INTO change_events (event_id, pack_id, event_type, source_id, payload_json, created_at_utc) VALUES (?, ?, ?, ?, ?, ?)`,
      [eventId, packId, eventType, sourceId, JSON.stringify(payload), now]
    );
    return {
      seq_num: Number(res.lastInsertRowid),
      event_id: eventId,
      pack_id: packId,
      event_type: eventType,
      source_id: sourceId,
      payload,
      created_at_utc: now,
    };
  }

  listChangeEventsSince(sinceSeq: number, packId?: string): ChangeEventRow[] {
    const rows = (packId
      ? this.db
          .query(`SELECT seq_num, event_id, pack_id, event_type, source_id, payload_json, created_at_utc FROM change_events WHERE seq_num > ? AND pack_id = ? ORDER BY seq_num ASC`)
          .all(sinceSeq, packId)
      : this.db
          .query(`SELECT seq_num, event_id, pack_id, event_type, source_id, payload_json, created_at_utc FROM change_events WHERE seq_num > ? ORDER BY seq_num ASC`)
          .all(sinceSeq)) as Array<{
      seq_num: number;
      event_id: string;
      pack_id: string;
      event_type: string;
      source_id: string;
      payload_json: string;
      created_at_utc: string;
    }>;

    return rows.map((r) => ({
      seq_num: r.seq_num,
      event_id: r.event_id,
      pack_id: r.pack_id,
      event_type: r.event_type,
      source_id: r.source_id,
      payload: JSON.parse(r.payload_json) as Record<string, unknown>,
      created_at_utc: r.created_at_utc,
    }));
  }

  saveVerificationReceipt(receipt: Omit<VerificationReceiptRow, 'receipt_id' | 'created_at_utc'>): VerificationReceiptRow {
    const row: VerificationReceiptRow = {
      ...receipt,
      receipt_id: `rcpt_${crypto.randomUUID()}`,
      created_at_utc: new Date().toISOString(),
    };
    this.db.run(
      `INSERT INTO verification_receipts (receipt_id, pack_id, verifier, passed, summary, details_json, created_at_utc)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [row.receipt_id, row.pack_id, row.verifier, row.passed ? 1 : 0, row.summary, JSON.stringify(row.details), row.created_at_utc]
    );
    return row;
  }

  listVerificationReceipts(packId: string, limit = 25): VerificationReceiptRow[] {
    const rows = this.db
      .query(
        `SELECT receipt_id, pack_id, verifier, passed, summary, details_json, created_at_utc
         FROM verification_receipts WHERE pack_id = ? ORDER BY created_at_utc DESC LIMIT ?`
      )
      .all(packId, limit) as Array<{
      receipt_id: string;
      pack_id: string;
      verifier: string;
      passed: number;
      summary: string;
      details_json: string;
      created_at_utc: string;
    }>;
    return rows.map((r) => ({
      receipt_id: r.receipt_id,
      pack_id: r.pack_id,
      verifier: r.verifier,
      passed: r.passed === 1,
      summary: r.summary,
      details: JSON.parse(r.details_json) as Record<string, unknown>,
      created_at_utc: r.created_at_utc,
    }));
  }

  saveSimulationRun(packId: string, params: Record<string, unknown>, result: Record<string, unknown>): string {
    const runId = `sim_${crypto.randomUUID()}`;
    this.db.run(
      `INSERT INTO simulation_runs (run_id, pack_id, params_json, result_json, created_at_utc) VALUES (?, ?, ?, ?, ?)`,
      [runId, packId, JSON.stringify(params), JSON.stringify(result), new Date().toISOString()]
    );
    return runId;
  }

  getLatestSimulation(packId: string): { run_id: string; params: Record<string, unknown>; result: Record<string, unknown>; created_at_utc: string } | null {
    const row = this.db
      .query(`SELECT run_id, params_json, result_json, created_at_utc FROM simulation_runs WHERE pack_id = ? ORDER BY created_at_utc DESC LIMIT 1`)
      .get(packId) as { run_id: string; params_json: string; result_json: string; created_at_utc: string } | null;
    if (!row) return null;
    return {
      run_id: row.run_id,
      params: JSON.parse(row.params_json) as Record<string, unknown>,
      result: JSON.parse(row.result_json) as Record<string, unknown>,
      created_at_utc: row.created_at_utc,
    };
  }

  updateWorkItemCost(packId: string, nodeId: string, actualCostUsd: number, plannedCostUsd?: number): StoredWorkNode {
    const existing = this.getWorkNode(packId, nodeId);
    if (!existing) throw new Error(`WorkItem "${nodeId}" not found in pack "${packId}"`);
    const nextPlanned = plannedCostUsd !== undefined ? Math.max(0, plannedCostUsd) : existing.planned_cost_usd;
    const nextActual = Math.max(0, actualCostUsd);
    this.db.run(
      `UPDATE work_items SET planned_cost_usd = ?, actual_cost_usd = ? WHERE pack_id = ? AND node_id = ?`,
      [nextPlanned, nextActual, packId, nodeId]
    );
    return this.getWorkNode(packId, nodeId)!;
  }

  saveProjectBaseline(input: {
    pack_id: string;
    baseline_duration_ms: number;
    baseline_bac_usd: number;
    work_item_ids: string[];
  }): ProjectBaselineRow {
    const frozen_at_utc = new Date().toISOString();
    const baseline_id = `base_${crypto.randomUUID().slice(0, 8)}`;
    const snapshot_hash = crypto
      .createHash('sha256')
      .update(JSON.stringify({ ...input, frozen_at_utc }))
      .digest('hex');
    this.db.run(
      `INSERT INTO project_baselines (baseline_id, pack_id, frozen_at_utc, baseline_duration_ms, baseline_bac_usd, work_item_ids_json, snapshot_hash)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [
        baseline_id,
        input.pack_id,
        frozen_at_utc,
        Math.round(input.baseline_duration_ms),
        input.baseline_bac_usd,
        JSON.stringify(input.work_item_ids),
        snapshot_hash,
      ]
    );
    return {
      baseline_id,
      pack_id: input.pack_id,
      frozen_at_utc,
      baseline_duration_ms: Math.round(input.baseline_duration_ms),
      baseline_bac_usd: input.baseline_bac_usd,
      work_item_ids: input.work_item_ids,
      snapshot_hash,
    };
  }

  getLatestBaseline(packId: string): ProjectBaselineRow | null {
    const row = this.db
      .query(
        `SELECT baseline_id, pack_id, frozen_at_utc, baseline_duration_ms, baseline_bac_usd, work_item_ids_json, snapshot_hash
         FROM project_baselines WHERE pack_id = ? ORDER BY frozen_at_utc DESC LIMIT 1`
      )
      .get(packId) as {
      baseline_id: string;
      pack_id: string;
      frozen_at_utc: string;
      baseline_duration_ms: number;
      baseline_bac_usd: number;
      work_item_ids_json: string;
      snapshot_hash: string;
    } | null;
    if (!row) return null;
    return {
      baseline_id: row.baseline_id,
      pack_id: row.pack_id,
      frozen_at_utc: row.frozen_at_utc,
      baseline_duration_ms: row.baseline_duration_ms,
      baseline_bac_usd: row.baseline_bac_usd,
      work_item_ids: JSON.parse(row.work_item_ids_json) as string[],
      snapshot_hash: row.snapshot_hash,
    };
  }

  createChangeRequest(input: {
    pack_id: string;
    title: string;
    reason: string;
    requested_by_role: string;
    target_node_id?: string | null;
    schedule_delta_ms: number;
    cost_delta_usd: number;
    stale_impact_count: number;
  }): ChangeRequestRow {
    const row: ChangeRequestRow = {
      cr_id: `cr_${crypto.randomUUID().slice(0, 8)}`,
      pack_id: input.pack_id,
      title: input.title,
      reason: input.reason,
      requested_by_role: input.requested_by_role,
      target_node_id: input.target_node_id ?? null,
      status: 'under_review',
      schedule_delta_ms: Math.round(input.schedule_delta_ms),
      cost_delta_usd: input.cost_delta_usd,
      stale_impact_count: input.stale_impact_count,
      decision_note: null,
      created_at_utc: new Date().toISOString(),
      decided_at_utc: null,
    };
    this.db.run(
      `INSERT INTO change_requests (cr_id, pack_id, title, reason, requested_by_role, target_node_id, status, schedule_delta_ms, cost_delta_usd, stale_impact_count, decision_note, created_at_utc, decided_at_utc)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        row.cr_id,
        row.pack_id,
        row.title,
        row.reason,
        row.requested_by_role,
        row.target_node_id,
        row.status,
        row.schedule_delta_ms,
        row.cost_delta_usd,
        row.stale_impact_count,
        row.decision_note,
        row.created_at_utc,
        row.decided_at_utc,
      ]
    );
    return row;
  }

  decideChangeRequest(packId: string, crId: string, decision: 'approved' | 'rejected', note?: string): ChangeRequestRow {
    const existing = this.listChangeRequests(packId).find((c) => c.cr_id === crId);
    if (!existing) throw new Error(`ChangeRequest "${crId}" not found in pack "${packId}"`);
    const decidedAt = new Date().toISOString();
    const decisionNote = note ?? null;
    this.db.run(
      `UPDATE change_requests SET status = ?, decision_note = ?, decided_at_utc = ? WHERE pack_id = ? AND cr_id = ?`,
      [decision, decisionNote, decidedAt, packId, crId]
    );
    return { ...existing, status: decision, decision_note: decisionNote, decided_at_utc: decidedAt };
  }

  listChangeRequests(packId: string): ChangeRequestRow[] {
    return this.db
      .query(
        `SELECT cr_id, pack_id, title, reason, requested_by_role, target_node_id, status, schedule_delta_ms, cost_delta_usd, stale_impact_count, decision_note, created_at_utc, decided_at_utc
         FROM change_requests WHERE pack_id = ? ORDER BY created_at_utc DESC`
      )
      .all(packId) as ChangeRequestRow[];
  }
}
