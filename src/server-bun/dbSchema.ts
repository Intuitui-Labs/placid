import type { Database } from 'bun:sqlite';
import type { EditableFacetRole } from './dbTypes.js';
import type { PackWorkItem } from './packLoader.js';

export function fnv1a64Hex(text: string): string {
  let hash = 0xcbf29ce484222325n;
  const prime = 0x100000001b3n;
  const mask = 0xffffffffffffffffn;
  const bytes = new TextEncoder().encode(text);
  for (const b of bytes) {
    hash ^= BigInt(b);
    hash = (hash * prime) & mask;
  }
  return hash.toString(16).padStart(16, '0');
}

export function stableJson(val: unknown): string {
  if (Array.isArray(val)) {
    return `[${val.map(stableJson).join(',')}]`;
  }
  if (val && typeof val === 'object') {
    const entries = Object.entries(val as Record<string, unknown>).sort(([a], [b]) => a.localeCompare(b));
    return `{${entries.map(([k, v]) => `${JSON.stringify(k)}:${stableJson(v)}`).join(',')}}`;
  }
  return JSON.stringify(val);
}

export function defaultFacetsForWorkItem(
  packId: string,
  item: PackWorkItem
): Record<EditableFacetRole, Record<string, unknown>> {
  return {
    pm: {
      goal: `${packId}: ${item.title}`,
      kpis: ['Zero stale dependencies', 'SLA within critical-path budget'],
      budget_cap_usd: 2500,
      scope_approved: true,
    },
    ba: {
      rule_version: 'v1.0.0',
      acceptance_criteria: [`${item.title} satisfies pack SHACL, CUE, and Alloy invariants.`],
      spec_clauses: [`When ${item.id} updates, downstream impact edges propagate.`],
      jdm_decision_model: null,
    },
    projm: {
      owner_role: item.assigned_role ?? 'projm',
      sla_ms: Math.max(1000, item.duration_ms),
      duration_ms: item.duration_ms,
      dependencies: item.dependencies ?? [],
      escalation_target: 'Operations Lead',
    },
    architect: {
      allowed_input_fields: ['pack_id', 'node_id', 'duration_ms', 'dependencies'],
      allowed_tools: ['oxigraph_sparql', 'zen_engine', 'cue_vet', 'alloy_exec', 'pysd_sim'],
      output_fields: ['cpm_schedule', 'staleness_report', 'verification_receipt'],
    },
    ux: {
      initial_screen_id: `${item.id}_overview`,
      screens: [
        {
          screen_id: `${item.id}_overview`,
          route_path: `/packs/${packId}/work/${item.id}`,
          back_target: null,
          error_fallback: `${item.id}_overview`,
          a11y_landmark: 'main',
          transitions: [],
        },
      ],
    },
    router: {
      enabled_tiers: ['tier0_jdm', 'tier2_slm', 'tier3_frontier_hitl'],
      slm_confidence_threshold: 0.85,
      hitl_blast_radius_usd: 5000,
    },
    qa_audit: {
      test_assertions: [`assert ${item.id} conforms to SHACL`],
      receipts: [],
    },
  };
}

export function computeFacetEtags(facets: Record<EditableFacetRole, Record<string, unknown>>): Record<EditableFacetRole, string> {
  const out = {} as Record<EditableFacetRole, string>;
  for (const role of Object.keys(facets) as EditableFacetRole[]) {
    out[role] = `fnv1a64:${fnv1a64Hex(stableJson(facets[role]))}`;
  }
  return out;
}

export function initMetaAtlasSchema(db: Database): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS app_state (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS domain_packs (
      pack_id TEXT PRIMARY KEY,
      version TEXT NOT NULL,
      title TEXT NOT NULL,
      manifest_json TEXT NOT NULL,
      loaded_at_utc TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS holons (
      pack_id TEXT NOT NULL,
      id TEXT NOT NULL,
      label TEXT NOT NULL,
      rung_id TEXT NOT NULL,
      parent_id TEXT,
      category TEXT,
      description TEXT,
      skos_match TEXT,
      PRIMARY KEY (pack_id, id)
    );

    CREATE TABLE IF NOT EXISTS relators (
      pack_id TEXT NOT NULL,
      id TEXT NOT NULL,
      label TEXT NOT NULL,
      relator_kind TEXT NOT NULL,
      participants_json TEXT NOT NULL,
      polarity TEXT,
      state TEXT,
      PRIMARY KEY (pack_id, id)
    );

    CREATE TABLE IF NOT EXISTS stocks (
      pack_id TEXT NOT NULL,
      id TEXT NOT NULL,
      label TEXT NOT NULL,
      bearer_id TEXT NOT NULL,
      unit TEXT NOT NULL,
      initial_value REAL NOT NULL,
      current_value REAL NOT NULL,
      PRIMARY KEY (pack_id, id)
    );

    CREATE TABLE IF NOT EXISTS flows (
      pack_id TEXT NOT NULL,
      id TEXT NOT NULL,
      label TEXT NOT NULL,
      from_stock_id TEXT,
      to_stock_id TEXT,
      rate_formula TEXT NOT NULL,
      PRIMARY KEY (pack_id, id)
    );

    CREATE TABLE IF NOT EXISTS atoms (
      pack_id TEXT NOT NULL,
      id TEXT NOT NULL,
      atom_kind TEXT NOT NULL,
      statement TEXT NOT NULL,
      formal_expr TEXT,
      derived_from_json TEXT NOT NULL,
      ruling_status TEXT NOT NULL,
      version_num INTEGER NOT NULL DEFAULT 1,
      PRIMARY KEY (pack_id, id)
    );

    CREATE TABLE IF NOT EXISTS rulings (
      pack_id TEXT NOT NULL,
      id TEXT NOT NULL,
      title TEXT NOT NULL,
      status TEXT NOT NULL,
      proposer TEXT NOT NULL,
      issued_at TEXT NOT NULL,
      defeats_ruling_id TEXT,
      PRIMARY KEY (pack_id, id)
    );

    CREATE TABLE IF NOT EXISTS work_items (
      pack_id TEXT NOT NULL,
      node_id TEXT NOT NULL,
      parent_node_id TEXT,
      layer_depth INTEGER NOT NULL DEFAULT 0,
      title TEXT NOT NULL,
      status TEXT NOT NULL,
      assigned_role TEXT NOT NULL,
      duration_ms INTEGER NOT NULL DEFAULT 0,
      dependencies_json TEXT NOT NULL,
      facets_json TEXT NOT NULL,
      facet_etags_json TEXT NOT NULL,
      PRIMARY KEY (pack_id, node_id)
    );

    CREATE TABLE IF NOT EXISTS node_versions (
      version_id TEXT PRIMARY KEY,
      pack_id TEXT NOT NULL,
      entity_id TEXT NOT NULL,
      entity_kind TEXT NOT NULL,
      version_num INTEGER NOT NULL,
      content_hash TEXT NOT NULL,
      snapshot_json TEXT NOT NULL,
      created_at_utc TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS impact_edges (
      pack_id TEXT NOT NULL,
      id TEXT NOT NULL,
      source_id TEXT NOT NULL,
      target_id TEXT NOT NULL,
      edge_type TEXT NOT NULL,
      propagation_policy TEXT NOT NULL,
      weight REAL NOT NULL DEFAULT 1.0,
      rationale TEXT,
      PRIMARY KEY (pack_id, id)
    );

    CREATE TABLE IF NOT EXISTS artifact_staleness (
      pack_id TEXT NOT NULL,
      target_id TEXT NOT NULL,
      cause_change_id TEXT NOT NULL,
      cause_node_id TEXT NOT NULL,
      severity TEXT NOT NULL,
      reason TEXT NOT NULL,
      status TEXT NOT NULL,
      required_checks_json TEXT NOT NULL,
      path_json TEXT NOT NULL,
      updated_at_utc TEXT NOT NULL,
      PRIMARY KEY (pack_id, target_id)
    );

    CREATE TABLE IF NOT EXISTS change_events (
      seq_num INTEGER PRIMARY KEY AUTOINCREMENT,
      event_id TEXT UNIQUE NOT NULL,
      pack_id TEXT NOT NULL,
      event_type TEXT NOT NULL,
      source_id TEXT NOT NULL,
      payload_json TEXT NOT NULL,
      created_at_utc TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS verification_receipts (
      receipt_id TEXT PRIMARY KEY,
      pack_id TEXT NOT NULL,
      verifier TEXT NOT NULL,
      passed INTEGER NOT NULL,
      summary TEXT NOT NULL,
      details_json TEXT NOT NULL,
      created_at_utc TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS simulation_runs (
      run_id TEXT PRIMARY KEY,
      pack_id TEXT NOT NULL,
      params_json TEXT NOT NULL,
      result_json TEXT NOT NULL,
      created_at_utc TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS project_baselines (
      baseline_id TEXT PRIMARY KEY,
      pack_id TEXT NOT NULL,
      frozen_at_utc TEXT NOT NULL,
      baseline_duration_ms INTEGER NOT NULL,
      baseline_bac_usd REAL NOT NULL,
      work_item_ids_json TEXT NOT NULL,
      snapshot_hash TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS change_requests (
      cr_id TEXT PRIMARY KEY,
      pack_id TEXT NOT NULL,
      title TEXT NOT NULL,
      reason TEXT NOT NULL,
      requested_by_role TEXT NOT NULL,
      target_node_id TEXT,
      status TEXT NOT NULL,
      schedule_delta_ms INTEGER NOT NULL DEFAULT 0,
      cost_delta_usd REAL NOT NULL DEFAULT 0,
      stale_impact_count INTEGER NOT NULL DEFAULT 0,
      decision_note TEXT,
      created_at_utc TEXT NOT NULL,
      decided_at_utc TEXT
    );
  `);

  const cols = db.query(`PRAGMA table_info(work_items)`).all() as Array<{ name: string }>;
  const existing = new Set(cols.map((c) => c.name));
  const additions: Array<[string, string]> = [
    ['owner_mode', `TEXT NOT NULL DEFAULT 'hybrid'`],
    ['gate_mode', `TEXT NOT NULL DEFAULT 'auto'`],
    ['claimed_by', `TEXT`],
    ['claimed_at_utc', `TEXT`],
    ['artifact_summary', `TEXT`],
    ['optimistic_ms', `INTEGER`],
    ['most_likely_ms', `INTEGER`],
    ['pessimistic_ms', `INTEGER`],
    ['planned_cost_usd', `REAL`],
    ['actual_cost_usd', `REAL`],
  ];
  for (const [col, def] of additions) {
    if (!existing.has(col)) {
      db.exec(`ALTER TABLE work_items ADD COLUMN ${col} ${def}`);
    }
  }
}
