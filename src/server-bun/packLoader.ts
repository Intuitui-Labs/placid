import fs from 'node:fs';
import path from 'node:path';
import type {
  DomainPackManifest,
  PackAtom,
  PackFlow,
  PackHolon,
  PackImpactEdge,
  PackLaneLens,
  PackLaneRule,
  PackRelator,
  PackRuling,
  PackRungDef,
  PackSourceGraphConfig,
  PackStock,
  PackWorkItem,
} from '../pipeline/packTypes.js';

export type {
  DomainPackManifest,
  PackAtom,
  PackFlow,
  PackHolon,
  PackImpactEdge,
  PackLaneLens,
  PackLaneRule,
  PackRelator,
  PackRuling,
  PackRungDef,
  PackSourceGraphConfig,
  PackStock,
  PackWorkItem,
};

export function listAvailablePacks(repoRoot: string): string[] {
  const packsRoot = path.join(repoRoot, 'ontology', 'packs');
  if (!fs.existsSync(packsRoot)) return [];
  const entries = fs.readdirSync(packsRoot, { withFileTypes: true });
  return entries
    .filter((e) => e.isDirectory() && fs.existsSync(path.join(packsRoot, e.name, `${e.name}.pack.yaml`)))
    .map((e) => e.name)
    .sort();
}

export function loadDomainPack(repoRoot: string, packId: string): DomainPackManifest {
  if (!/^[a-zA-Z0-9_-]+$/.test(packId)) {
    throw new Error(`Invalid packId "${packId}"`);
  }
  const packPath = path.join(repoRoot, 'ontology', 'packs', packId, `${packId}.pack.yaml`);
  if (!fs.existsSync(packPath)) {
    throw new Error(`Domain pack not found: ${packPath}`);
  }
  const raw = fs.readFileSync(packPath, 'utf8');
  const parsed = Bun.YAML.parse(raw) as DomainPackManifest;
  if (!parsed || !parsed.pack_id || !Array.isArray(parsed.rungs)) {
    throw new Error(`Invalid domain pack manifest at ${packPath}`);
  }
  if (parsed.pack_kind === 'codebase' || packId === 'placid') {
    enrichCodebasePackFromGraph(repoRoot, parsed);
  }
  return parsed;
}

const DEFAULT_PLACID_PACKAGE_ROOTS: Record<string, string> = {
  'src/pipeline': 'pkg_pipeline',
  'src/server-bun': 'pkg_bun_spine',
  'src/viewer': 'pkg_viewer',
  'src/perspectives': 'pkg_viewer',
  'services/engine-py': 'pkg_engine_py',
  /** @deprecated Archived under archive/legacy-rust/ */
  'crates/core-rust': 'pkg_pipeline',
};

/**
 * Dynamically ingests extracted code-graph files and cross-file symbol dependencies into any
 * `pack_kind: codebase` Meta-Atlas manifest.
 */
export function enrichCodebasePackFromGraph(repoRoot: string, manifest: DomainPackManifest): void {
  const targetId = manifest.source_graph?.target_id ?? 'full';
  const configuredPath = manifest.source_graph?.graph_path;
  const graphPath = configuredPath
    ? path.isAbsolute(configuredPath)
      ? configuredPath
      : path.join(repoRoot, configuredPath)
    : path.join(repoRoot, '.tmp', 'graph-output', `graph-${targetId}.json`);
  if (!fs.existsSync(graphPath)) return;

  try {
    const rawGraph = JSON.parse(fs.readFileSync(graphPath, 'utf8')) as {
      nodes?: Array<{ id: string; label: string; kind: string; parent_id?: string; path?: string }>;
      edges?: Array<{ id: string; from: string; to: string; relation: string; layer: string }>;
    };

    const fileNodes = (rawGraph.nodes ?? []).filter((n) => n.kind === 'file');
    if (fileNodes.length === 0) return;

    const holonMap = new Map<string, PackHolon>((manifest.holons ?? []).map((h) => [h.id, h]));
    const rootHolonId =
      manifest.holons.find((h) => h.rung_id === 'repository')?.id ??
      manifest.holons[0]?.id ??
      null;

    const packageRoots: Array<[string, string]> = Object.entries(
      manifest.source_graph?.package_roots ??
        (manifest.pack_id === 'placid' ? DEFAULT_PLACID_PACKAGE_ROOTS : {})
    ).sort((a, b) => b[0].length - a[0].length);

    const moduleForPath = (p: string): string => {
      const norm = p.replace(/\\/g, '/').replace(/^\.\//, '');
      const parts = norm.split('/').filter(Boolean);
      return parts.length >= 2 ? `${parts[0]}/${parts[1]}` : parts[0] ?? 'root';
    };

    const moduleToPkg = (mod: string): string | null => {
      for (const [prefix, pkgId] of packageRoots) {
        if (mod === prefix || mod.startsWith(`${prefix}/`) || prefix.startsWith(`${mod}/`)) {
          if (holonMap.has(pkgId)) return pkgId;
        }
      }
      return rootHolonId;
    };

    const symbolToFile = new Map<string, string>();
    for (const e of rawGraph.edges ?? []) {
      if (e.relation === 'DEFINES' && e.from && e.to) {
        symbolToFile.set(e.to, e.from);
      }
    }

    const fileIdSet = new Set(fileNodes.map((f) => f.id));
    for (const f of fileNodes) {
      const p = (f.path ?? f.id).replace(/\\/g, '/');
      const mod = moduleForPath(p);
      const modId = `mod:${mod}`;
      if (!holonMap.has(modId)) {
        holonMap.set(modId, {
          id: modId,
          label: mod,
          rung_id: 'directory',
          parent_id: moduleToPkg(mod),
          category: 'module',
        });
      }
      holonMap.set(f.id, {
        id: f.id,
        label: f.label,
        rung_id: 'file',
        parent_id: modId,
        category: 'source_file',
        description: p,
      });
    }

    const edgeMap = new Map<string, PackImpactEdge>((manifest.impact_edges ?? []).map((e) => [e.id, e]));
    const modWeights = new Map<string, number>();

    for (const e of rawGraph.edges ?? []) {
      if (e.relation !== 'REFERENCES') continue;
      const srcFile = fileIdSet.has(e.from) ? e.from : symbolToFile.get(e.from);
      const dstFile = fileIdSet.has(e.to) ? e.to : symbolToFile.get(e.to);
      if (!srcFile || !dstFile || srcFile === dstFile) continue;

      const fileEdgeId = `ref:${dstFile}->${srcFile}`;
      if (!edgeMap.has(fileEdgeId)) {
        edgeMap.set(fileEdgeId, {
          id: fileEdgeId,
          source_id: dstFile,
          target_id: srcFile,
          edge_type: 'DEPENDS_ON',
          propagation_policy: 'invalidate',
          weight: 1,
          rationale: `${srcFile} references symbols defined in ${dstFile}`,
        });
      }

      const srcMod = `mod:${moduleForPath(srcFile)}`;
      const dstMod = `mod:${moduleForPath(dstFile)}`;
      if (srcMod !== dstMod) {
        const key = `${dstMod}->${srcMod}`;
        modWeights.set(key, (modWeights.get(key) ?? 0) + 1);
      }
    }

    for (const [key, w] of modWeights.entries()) {
      const [srcMod, dstMod] = key.split('->');
      if (!srcMod || !dstMod) continue;
      const id = `mod-impact:${srcMod}->${dstMod}`;
      edgeMap.set(id, {
        id,
        source_id: srcMod,
        target_id: dstMod,
        edge_type: 'DEPENDS_ON',
        propagation_policy: 'invalidate',
        weight: w,
        rationale: `${w} cross-module symbol references`,
      });
    }

    manifest.holons = Array.from(holonMap.values());
    manifest.impact_edges = Array.from(edgeMap.values());
  } catch {
    // Keep base manifest if extracted graph is malformed
  }
}
