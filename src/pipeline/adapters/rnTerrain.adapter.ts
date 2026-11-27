import fs from 'node:fs';
import { DatabaseSync } from 'node:sqlite';

export interface RnTerrainHealthSignal {
  group: string;
  signal: string;
  value: string;
  unit?: string;
}

export interface RnTerrainChangeEntry {
  fromVersion: string;
  toVersion: string;
  releaseDate: string;
  changeKind: string;
  summary: string;
  affectsNaveen: boolean;
}

export interface RnTerrainPackageInfo {
  name: string;
  isRn: boolean;
  npmLatest?: string;
  stackLayer?: string;
  category?: string;
  rankClass?: string;
  score?: number;
  isNative?: boolean;
  deprecated?: boolean;
  healthSignals: RnTerrainHealthSignal[];
  changes: RnTerrainChangeEntry[];
}

/**
 * Loads RN/Expo package intelligence (stack layer, rank class, health signals, Chronos changes)
 * from an explicit rn-terrain SQLite database path (via argument or RN_TERRAIN_DB env var).
 * Returns an empty Map when no database path is configured or present.
 */
export function loadRnTerrainMap(dbPath?: string): Map<string, RnTerrainPackageInfo> {
  const result = new Map<string, RnTerrainPackageInfo>();
  const resolvedPath = dbPath ?? process.env.RN_TERRAIN_DB;
  if (!resolvedPath || !fs.existsSync(resolvedPath)) return result;

  let db: DatabaseSync | null = null;
  try {
    db = new DatabaseSync(resolvedPath, { readOnly: true });
    const pkgRows = db
      .prepare(
        `SELECT p.id, p.name, p.is_rn, p.npm_latest,
                pp.stack_layer, pp.category, pp.is_native, pp.deprecated,
                pr.class AS rank_class, pr.score AS rank_score
         FROM package p
         LEFT JOIN package_profile pp ON pp.package_id = p.id
         LEFT JOIN package_rank pr ON pr.package_id = p.id`
      )
      .all() as Array<Record<string, unknown>>;

    const byId = new Map<string, RnTerrainPackageInfo>();
    for (const r of pkgRows) {
      const id = String(r.id ?? '');
      const name = String(r.name ?? '');
      if (!name) continue;
      const info: RnTerrainPackageInfo = {
        name,
        isRn: Boolean(r.is_rn),
        npmLatest: r.npm_latest ? String(r.npm_latest) : undefined,
        stackLayer: r.stack_layer ? String(r.stack_layer) : undefined,
        category: r.category ? String(r.category) : undefined,
        rankClass: r.rank_class ? String(r.rank_class) : undefined,
        score: typeof r.rank_score === 'number' ? Number(r.rank_score) : undefined,
        isNative: Boolean(r.is_native),
        deprecated: Boolean(r.deprecated),
        healthSignals: [],
        changes: [],
      };
      result.set(name, info);
      if (id) byId.set(id, info);
    }

    const healthRows = db
      .prepare(
        `SELECT package_id, signal_group, signal, value, unit
         FROM package_health`
      )
      .all() as Array<Record<string, unknown>>;
    for (const h of healthRows) {
      const info = byId.get(String(h.package_id ?? ''));
      if (!info || info.healthSignals.length >= 16) continue;
      info.healthSignals.push({
        group: String(h.signal_group ?? ''),
        signal: String(h.signal ?? ''),
        value: String(h.value ?? ''),
        unit: h.unit ? String(h.unit) : undefined,
      });
    }

    const changeRows = db
      .prepare(
        `SELECT npm_name, from_version, to_version, release_date, change_kind, summary, affects_naveen
         FROM package_change
         ORDER BY release_date DESC`
      )
      .all() as Array<Record<string, unknown>>;
    for (const c of changeRows) {
      const info = result.get(String(c.npm_name ?? ''));
      if (!info) continue;
      info.changes.push({
        fromVersion: String(c.from_version ?? ''),
        toVersion: String(c.to_version ?? ''),
        releaseDate: String(c.release_date ?? ''),
        changeKind: String(c.change_kind ?? ''),
        summary: String(c.summary ?? ''),
        affectsNaveen: Boolean(c.affects_naveen),
      });
    }
  } catch {
    // Graceful fallback if DB is locked or schema differs
  } finally {
    try {
      db?.close();
    } catch {
      // Ignore close errors
    }
  }

  return result;
}
