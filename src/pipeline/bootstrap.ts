import fs from 'node:fs';
import path from 'node:path';
import type { DomainPackManifest, PackHolon, PackImpactEdge, PackLaneRule, PackWorkItem } from './packTypes.js';
import { toCleanYaml } from './yamlSerializer.js';

export interface DiscoveredPackageRoot {
  holonId: string;
  label: string;
  prefix: string;
}

function sanitizeId(raw: string): string {
  const cleaned = raw.replace(/[^a-zA-Z0-9_-]+/g, '_').replace(/^_+|_+$/g, '');
  return cleaned || 'pkg';
}

export function discoverRepoPackageRoots(targetRepoRoot: string): DiscoveredPackageRoot[] {
  const roots: DiscoveredPackageRoot[] = [];
  const seenPrefixes = new Set<string>();

  const candidateBases = ['src', 'packages', 'apps', 'services', 'crates', 'libs'];
  for (const base of candidateBases) {
    const absBase = path.join(targetRepoRoot, base);
    if (!fs.existsSync(absBase) || !fs.statSync(absBase).isDirectory()) continue;
    const children = fs.readdirSync(absBase, { withFileTypes: true }).filter((d) => d.isDirectory() && !d.name.startsWith('.'));
    if (children.length > 0 && base !== 'src') {
      for (const child of children) {
        const prefix = `${base}/${child.name}`;
        if (seenPrefixes.has(prefix)) continue;
        seenPrefixes.add(prefix);
        roots.push({
          holonId: `pkg_${sanitizeId(`${base}_${child.name}`)}`,
          label: prefix,
          prefix,
        });
      }
    } else if (children.length > 0 && base === 'src') {
      for (const child of children.slice(0, 8)) {
        const prefix = `${base}/${child.name}`;
        if (seenPrefixes.has(prefix)) continue;
        seenPrefixes.add(prefix);
        roots.push({
          holonId: `pkg_${sanitizeId(child.name)}`,
          label: prefix,
          prefix,
        });
      }
    } else {
      seenPrefixes.add(base);
      roots.push({
        holonId: `pkg_${sanitizeId(base)}`,
        label: base,
        prefix: base,
      });
    }
  }

  return roots.slice(0, 20);
}

export interface BootstrapCodebasePackOptions {
  packId: string;
  targetRepoRoot: string;
  packsOutputRoot?: string;
  targetId?: string;
  title?: string;
  overwrite?: boolean;
  graphPath?: string;
}

export interface BootstrapCodebasePackResult {
  packId: string;
  packDir: string;
  manifestPath: string;
  manifest: DomainPackManifest;
  discoveredPackages: number;
}

/**
 * Generates a Meta-Atlas codebase pack manifest from any repository structure without hardcoded repo assumptions.
 */
export function bootstrapCodebasePack(opts: BootstrapCodebasePackOptions): BootstrapCodebasePackResult {
  if (!/^[a-zA-Z0-9_-]+$/.test(opts.packId)) {
    throw new Error(`Invalid packId "${opts.packId}". Use alphanumeric, '-' or '_' only.`);
  }

  const targetRoot = path.resolve(opts.targetRepoRoot);
  if (!fs.existsSync(targetRoot)) {
    throw new Error(`Target repository does not exist: ${targetRoot}`);
  }

  const outputBase = path.resolve(opts.packsOutputRoot ?? targetRoot);
  const packDir = path.join(outputBase, 'ontology', 'packs', opts.packId);
  const manifestPath = path.join(packDir, `${opts.packId}.pack.yaml`);

  if (fs.existsSync(manifestPath) && !opts.overwrite) {
    throw new Error(`Pack already exists at ${manifestPath}. Pass overwrite=true / --overwrite to regenerate.`);
  }

  let pkgJsonName: string | undefined;
  const pkgPath = path.join(targetRoot, 'package.json');
  if (fs.existsSync(pkgPath)) {
    try {
      const parsed = JSON.parse(fs.readFileSync(pkgPath, 'utf8')) as { name?: string };
      pkgJsonName = parsed.name;
    } catch {
      pkgJsonName = undefined;
    }
  }

  const targetId = opts.targetId ?? 'full';
  const repoHolonId = `repo_${sanitizeId(opts.packId)}`;
  const discovered = discoverRepoPackageRoots(targetRoot);

  const packageRoots: Record<string, string> = {};
  const holons: PackHolon[] = [
    {
      id: repoHolonId,
      label: pkgJsonName ?? path.basename(targetRoot),
      rung_id: 'repository',
      category: 'repository',
      description: targetRoot.replace(/\\/g, '/'),
    },
  ];

  const lanes: PackLaneRule[] = [];
  discovered.forEach((d, idx) => {
    packageRoots[d.prefix] = d.holonId;
    holons.push({
      id: d.holonId,
      label: d.label,
      rung_id: 'package',
      parent_id: repoHolonId,
      category: 'package',
    });
    lanes.push({
      id: `lane:${sanitizeId(d.prefix)}`,
      label: d.label,
      rank: idx,
      match_prefixes: [d.prefix],
    });
  });

  if (lanes.length === 0) {
    lanes.push({
      id: 'lane:root',
      label: 'Repository Core',
      rank: 0,
      match_rungs: ['repository', 'package', 'directory', 'file'],
    });
  }

  const relGraphPath =
    opts.graphPath ??
    (targetRoot === outputBase
      ? `.tmp/graph-output/graph-${targetId}.json`
      : path.join(targetRoot, '.tmp', 'graph-output', `graph-${targetId}.json`).replace(/\\/g, '/'));

  const rootTaskId = `wbs_${sanitizeId(opts.packId)}_pipeline`;
  const extractTaskId = `wbs_${sanitizeId(opts.packId)}_extract`;
  const verifyTaskId = `wbs_${sanitizeId(opts.packId)}_verify`;
  const releaseTaskId = `wbs_${sanitizeId(opts.packId)}_release`;

  const workItems: PackWorkItem[] = [
    {
      id: rootTaskId,
      title: `${pkgJsonName ?? opts.packId} Governance Pipeline`,
      parent_id: null,
      status: 'pending',
      assigned_role: 'projm',
      duration_ms: 0,
      dependencies: [],
    },
    {
      id: extractTaskId,
      title: '1. Extract Codebase Dependency & Symbol Graph',
      parent_id: rootTaskId,
      status: 'pending',
      assigned_role: 'architect',
      duration_ms: 3600000,
      dependencies: [],
    },
    {
      id: verifyTaskId,
      title: '2. Verify Contracts & Architectural Boundaries',
      parent_id: rootTaskId,
      status: 'pending',
      assigned_role: 'qa_audit',
      duration_ms: 3600000,
      dependencies: [extractTaskId],
    },
    {
      id: releaseTaskId,
      title: '3. Sign Off Release Baseline',
      parent_id: rootTaskId,
      status: 'pending',
      assigned_role: 'pm',
      duration_ms: 1800000,
      dependencies: [verifyTaskId],
      owner_mode: 'hybrid',
      gate_mode: 'human_approval',
    },
  ];

  const impactEdges: PackImpactEdge[] = [
    {
      id: `imp_${extractTaskId}_to_${verifyTaskId}`,
      source_id: extractTaskId,
      target_id: verifyTaskId,
      edge_type: 'DEPENDS_ON',
      propagation_policy: 'recompute',
      weight: 1.0,
    },
    {
      id: `imp_${verifyTaskId}_to_${releaseTaskId}`,
      source_id: verifyTaskId,
      target_id: releaseTaskId,
      edge_type: 'DEPENDS_ON',
      propagation_policy: 'recompute',
      weight: 1.0,
    },
  ];

  const manifest: DomainPackManifest = {
    pack_id: opts.packId,
    pack_kind: 'codebase',
    version: '1.0.0',
    title: opts.title ?? `${pkgJsonName ?? opts.packId} Codebase Ontology`,
    description: `Bootstrapped codebase ontology and co-execution governance pack for ${targetRoot.replace(/\\/g, '/')}.`,
    source_graph: {
      target_id: targetId,
      graph_path: relGraphPath,
      package_roots: packageRoots,
    },
    rungs: [
      { id: 'repository', label: 'Repository Root', rank: 0 },
      { id: 'package', label: 'Package / Service', rank: 1 },
      { id: 'directory', label: 'Module / Directory', rank: 2 },
      { id: 'file', label: 'Source File', rank: 3 },
      { id: 'symbol', label: 'Symbol / Contract', rank: 4 },
    ],
    lane_lenses: [
      {
        id: 'system',
        label: 'System Layers',
        lanes,
      },
    ],
    holons,
    atoms: [
      {
        id: `atom_c_${sanitizeId(opts.packId)}_clean_build`,
        atom_kind: 'C',
        statement: 'All consumer modules affected by upstream source edits must re-verify before sign-off.',
        ruling_status: 'R',
      },
    ],
    work_items: workItems,
    impact_edges: impactEdges,
    verifiers: {
      shacl: 'ontology/meta-constraints.shacl.ttl',
    },
  };

  fs.mkdirSync(packDir, { recursive: true });
  fs.writeFileSync(manifestPath, toCleanYaml(manifest), 'utf8');

  return {
    packId: opts.packId,
    packDir,
    manifestPath,
    manifest,
    discoveredPackages: discovered.length,
  };
}
