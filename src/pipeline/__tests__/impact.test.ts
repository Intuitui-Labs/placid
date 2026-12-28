import { describe, expect, it } from 'vitest';
import path from 'node:path';
import {
  computeBidirectionalFasciaImpact,
  findShortestPath,
  getViolationsAndCycles,
  queryBlastRadius,
  type FasciaNodeRef,
  type TypedImpactEdge,
} from '../query/impact.js';
import { projectGraphAtLevel, resolvePackageName } from '../query/rollup.js';
import { projectLayeredSwimlanes, queryWorkspaceSummary } from '../query/layers.js';
import { buildDependencyCapabilityIndex } from '../adapters/depsCapability.adapter.js';
import { GraphLayer, NodeKind, type CodeGraphDocument } from '../generated/ontology.types.js';

const fixtureDoc: CodeGraphDocument = {
  schema_version: '1.0.0',
  generated_at: '2026-11-25T00:00:00Z',
  target_id: 'test-slice',
  analyzers_used: 'dependency-cruiser, scip',
  nodes: [
    { id: 'a.ts', label: 'a.ts', kind: 'file', source: 'dependency-cruiser' },
    { id: 'b.ts', label: 'b.ts', kind: 'file', source: 'dependency-cruiser' },
    { id: 'c.ts', label: 'c.ts', kind: 'file', source: 'dependency-cruiser' },
    { id: 'sym:fnC', label: 'fnC', kind: 'symbol', source: 'scip' },
  ],
  edges: [
    {
      id: 'e1',
      from: 'a.ts',
      to: 'b.ts',
      relation: 'IMPORTS',
      layer: 'import',
      source: 'dependency-cruiser',
      confidence: 'exact',
    },
    {
      id: 'e2',
      from: 'b.ts',
      to: 'c.ts',
      relation: 'IMPORTS',
      layer: 'import',
      source: 'dependency-cruiser',
      confidence: 'exact',
    },
    {
      id: 'e3',
      from: 'c.ts',
      to: 'sym:fnC',
      relation: 'DEFINES',
      layer: 'symbol',
      source: 'scip',
      confidence: 'exact',
    },
  ],
};

describe('queryBlastRadius', () => {
  it('computes 1-hop and 2-hop upstream/downstream dependencies with layer filtering', () => {
    const oneHop = queryBlastRadius(fixtureDoc, 'b.ts', { maxDepth: 1, layers: [GraphLayer.import] });
    expect(oneHop.upstream.map((n) => n.id)).toEqual(['a.ts']);
    expect(oneHop.downstream.map((n) => n.id)).toEqual(['c.ts']);

    const twoHopAll = queryBlastRadius(fixtureDoc, 'a.ts', { maxDepth: 3 });
    expect(twoHopAll.downstream.map((n) => n.id)).toEqual(['b.ts', 'c.ts', 'sym:fnC']);
  });

  it('finds shortest directed path and extracts cycles/rule violations', () => {
    const pathRes = findShortestPath(fixtureDoc, 'a.ts', 'sym:fnC');
    expect(pathRes.found).toBe(true);
    expect(pathRes.nodes.map((n) => n.id)).toEqual(['a.ts', 'b.ts', 'c.ts', 'sym:fnC']);

    const badDoc: CodeGraphDocument = {
      ...fixtureDoc,
      edges: [
        ...(fixtureDoc.edges ?? []),
        {
          id: 'e-bad',
          from: 'c.ts',
          to: 'a.ts',
          relation: 'IMPORTS',
          layer: 'import',
          source: 'dependency-cruiser',
          confidence: 'exact',
          circular: true,
          rule_violation: 'no-circular',
        },
      ],
    };
    const v = getViolationsAndCycles(badDoc);
    expect(v.cycles).toHaveLength(1);
    expect(v.ruleViolations).toHaveLength(1);
  });
});

describe('projectGraphAtLevel', () => {
  it('rolls up file imports into package and module abstraction levels', () => {
    const monoDoc: CodeGraphDocument = {
      schema_version: '1.0.0',
      generated_at: '2026-11-25T00:00:00Z',
      target_id: 'mono',
      nodes: [
        { id: 'apps/web/src/pages/home.ts', label: 'home.ts', kind: NodeKind.file, package_name: 'apps/web', source: 'dependency-cruiser' },
        { id: 'packages/core/src/auth/login.ts', label: 'login.ts', kind: NodeKind.file, package_name: 'packages/core', source: 'dependency-cruiser' },
        { id: 'packages/core/src/store/session.ts', label: 'session.ts', kind: NodeKind.file, package_name: 'packages/core', source: 'dependency-cruiser' },
      ],
      edges: [
        { id: 'e1', from: 'apps/web/src/pages/home.ts', to: 'packages/core/src/auth/login.ts', relation: 'IMPORTS', layer: 'import', source: 'dependency-cruiser', confidence: 'exact' },
        { id: 'e2', from: 'packages/core/src/auth/login.ts', to: 'packages/core/src/store/session.ts', relation: 'IMPORTS', layer: 'import', source: 'dependency-cruiser', confidence: 'exact' },
      ],
    };

    const pkgView = projectGraphAtLevel(monoDoc, { level: 'packages' });
    expect(pkgView.nodes.map((n) => n.id).sort()).toEqual(['pkg:apps/web', 'pkg:packages/core']);
    expect(pkgView.edges).toHaveLength(1);
    expect(pkgView.edges[0]?.from).toBe('pkg:apps/web');
    expect(pkgView.edges[0]?.to).toBe('pkg:packages/core');

    const modView = projectGraphAtLevel(monoDoc, { level: 'modules', packageName: 'packages/core' });
    expect(modView.nodes.map((n) => n.id)).toContain('mod:packages/core/src/auth');
    expect(modView.nodes.map((n) => n.id)).toContain('mod:packages/core/src/store');
  });
});

describe('buildDependencyCapabilityIndex', () => {
  it('indexes declared versions and imported symbols for workspace dependencies', () => {
    const repoRoot = path.resolve(import.meta.dirname, '..', '..', '..');
    const idx = buildDependencyCapabilityIndex(repoRoot, ['src/pipeline']);
    expect(idx.totalDeps).toBeGreaterThan(0);
    const zod = idx.items.find((i) => i.name === 'zod');
    expect(zod).toBeDefined();
    expect(zod?.usedSymbols).toContain('z');
  });

  it('loads rn-terrain package intelligence when rn_packages.db is present', async () => {
    const { loadRnTerrainMap } = await import('../adapters/rnTerrain.adapter.js');
    const rnMap = loadRnTerrainMap();
    if (rnMap.size > 0) {
      const reanimated = rnMap.get('react-native-reanimated');
      expect(reanimated).toBeDefined();
      expect(reanimated?.stackLayer).toBeTruthy();
      expect(reanimated?.healthSignals.length).toBeGreaterThan(0);
    }
  });
});

describe('projectLayeredSwimlanes', () => {
  it('isolates an app downstream and preserves directed asymmetric weighted edges', () => {
    const doc: CodeGraphDocument = {
      schema_version: '1.0.0',
      generated_at: '2026-11-25T00:00:00Z',
      target_id: 'iso',
      nodes: [
        { id: 'apps/mobile/src/a.ts', label: 'a.ts', kind: NodeKind.file, package_name: 'apps/mobile', source: 'dependency-cruiser' },
        { id: 'apps/other/src/x.ts', label: 'x.ts', kind: NodeKind.file, package_name: 'apps/other', source: 'dependency-cruiser' },
        { id: 'packages/core/src/b.ts', label: 'b.ts', kind: NodeKind.file, package_name: 'packages/core', source: 'dependency-cruiser' },
        { id: 'packages/core/src/c.ts', label: 'c.ts', kind: NodeKind.file, package_name: 'packages/core', source: 'dependency-cruiser' },
        { id: 'packages/schema/src/s.ts', label: 's.ts', kind: NodeKind.file, package_name: 'packages/schema', source: 'dependency-cruiser' },
      ],
      edges: [
        { id: 'e1', from: 'apps/mobile/src/a.ts', to: 'packages/core/src/b.ts', relation: 'IMPORTS', layer: 'import', source: 'dependency-cruiser', confidence: 'exact' },
        { id: 'e2', from: 'apps/mobile/src/a.ts', to: 'packages/core/src/c.ts', relation: 'IMPORTS', layer: 'import', source: 'dependency-cruiser', confidence: 'exact' },
        { id: 'e3', from: 'packages/core/src/b.ts', to: 'packages/schema/src/s.ts', relation: 'IMPORTS', layer: 'import', source: 'dependency-cruiser', confidence: 'exact' },
        // Reverse edge from schema -> core (asymmetric!)
        { id: 'e4', from: 'packages/schema/src/s.ts', to: 'packages/core/src/b.ts', relation: 'IMPORTS', layer: 'import', source: 'dependency-cruiser', confidence: 'exact' },
        // Unrelated app edge should NOT appear when isolating apps/mobile
        { id: 'e5', from: 'apps/other/src/x.ts', to: 'packages/core/src/b.ts', relation: 'IMPORTS', layer: 'import', source: 'dependency-cruiser', confidence: 'exact' },
      ],
    };

    const proj = projectLayeredSwimlanes(doc, { lens: 'system', appFilter: 'apps/mobile' });
    const nodeIds = proj.nodes.map((n) => n.id);
    expect(nodeIds).toContain('pkg:apps/mobile');
    expect(nodeIds).toContain('pkg:packages/core');
    expect(nodeIds).toContain('pkg:packages/schema');
    expect(nodeIds).not.toContain('pkg:apps/other');

    const mobToCore = proj.edges.find((e) => e.from === 'pkg:apps/mobile' && e.to === 'pkg:packages/core');
    expect(mobToCore?.weight).toBe(2);

    const schemaToCore = proj.edges.find((e) => e.from === 'pkg:packages/schema' && e.to === 'pkg:packages/core');
    expect(schemaToCore?.weight).toBe(1);
    expect(schemaToCore?.upward).toBe(true);

    // Empty activeLayers still preserves real edges rather than zeroing out
    const emptyLayerProj = projectLayeredSwimlanes(doc, {
      lens: 'system',
      appFilter: 'apps/mobile',
      activeLayers: new Set(),
    });
    expect(emptyLayerProj.edges.length).toBeGreaterThan(0);

    const summaryMobile = queryWorkspaceSummary(doc, 'apps/mobile');
    expect(summaryMobile.fileCount).toBe(4);
    expect(summaryMobile.edgeCount).toBe(4);
    const summaryAll = queryWorkspaceSummary(doc, 'all');
    expect(summaryAll.fileCount).toBe(5);
    expect(summaryAll.edgeCount).toBe(5);
  });

  it('groups and classifies non-apps/packages repo layouts accurately instead of collapsing to root', () => {
    const doc: CodeGraphDocument = {
      schema_version: '1.0.0',
      generated_at: '2026-12-27T00:00:00Z',
      target_id: 'generic-repo',
      analyzers_used: 'dependency-cruiser',
      nodes: [
        { id: 'src/web/App.tsx', label: 'App.tsx', kind: NodeKind.file, path: 'src/web/App.tsx', source: 'dependency-cruiser' },
        { id: 'src/core/graph.ts', label: 'graph.ts', kind: NodeKind.file, path: 'src/core/graph.ts', source: 'dependency-cruiser' },
        { id: 'services/engine-py/worker.py', label: 'worker.py', kind: NodeKind.file, path: 'services/engine-py/worker.py', source: 'dependency-cruiser' },
        { id: 'ontology/meta/registry.cue', label: 'registry.cue', kind: NodeKind.file, path: 'ontology/meta/registry.cue', source: 'dependency-cruiser' },
        { id: 'vite.config.ts', label: 'vite.config.ts', kind: NodeKind.file, path: 'vite.config.ts', source: 'dependency-cruiser' },
      ],
      edges: [
        { id: 'e1', from: 'src/web/App.tsx', to: 'src/core/graph.ts', relation: 'IMPORTS', layer: 'import', source: 'dependency-cruiser', confidence: 'exact' },
        { id: 'e2', from: 'src/core/graph.ts', to: 'ontology/meta/registry.cue', relation: 'IMPORTS', layer: 'import', source: 'dependency-cruiser', confidence: 'exact' },
      ],
    };

    expect(resolvePackageName(doc.nodes[0]!)).toBe('src/web');
    expect(resolvePackageName(doc.nodes[1]!)).toBe('src/core');
    expect(resolvePackageName(doc.nodes[2]!)).toBe('services/engine-py');
    expect(resolvePackageName(doc.nodes[3]!)).toBe('ontology');
    expect(resolvePackageName(doc.nodes[4]!)).toBe('root');

    const pkgProj = projectGraphAtLevel(doc, { level: 'packages' });
    expect(pkgProj.nodes.map((n) => n.id).sort()).toEqual([
      'pkg:ontology',
      'pkg:root',
      'pkg:services/engine-py',
      'pkg:src/core',
      'pkg:src/web',
    ]);

    const swim = projectLayeredSwimlanes(doc, { lens: 'system', appFilter: 'all' });
    const laneByNode = new Map<string, string>();
    for (const lane of swim.lanes) {
      for (const n of lane.nodes) laneByNode.set(n.id, lane.id);
    }
    expect(laneByNode.get('pkg:src/web')).toBe('sys:apps');
    expect(laneByNode.get('pkg:services/engine-py')).toBe('sys:api');
    expect(laneByNode.get('pkg:src/core')).toBe('sys:domain');
    expect(laneByNode.get('pkg:ontology')).toBe('sys:data');
  });
});

describe('computeBidirectionalFasciaImpact', () => {
  it('computes upstream causes, downstream multi-hop ripple, cross-layer crossings, and risk score', () => {
    const dir = new Map<string, FasciaNodeRef>([
      ['atom_law', { id: 'atom_law', label: 'Non-negative Stock Law', layerKind: 'atom' }],
      ['wbs_checkout', { id: 'wbs_checkout', label: 'Checkout Flow', layerKind: 'work_item' }],
      ['holon_inv', { id: 'holon_inv', label: 'Inventory Hub', layerKind: 'holon' }],
      ['stock_on_hand', { id: 'stock_on_hand', label: 'On-Hand Units', layerKind: 'stock' }],
    ]);

    const edges: TypedImpactEdge[] = [
      { id: 'e1', source_id: 'atom_law', target_id: 'wbs_checkout', edge_type: 'GOVERNS', propagation_policy: 'invalidate' },
      { id: 'e2', source_id: 'wbs_checkout', target_id: 'holon_inv', edge_type: 'IMPLEMENTS', propagation_policy: 'recompute' },
      { id: 'e3', source_id: 'holon_inv', target_id: 'stock_on_hand', edge_type: 'SIMULATES', propagation_policy: 'recompute' },
    ];

    const res = computeBidirectionalFasciaImpact(edges, dir, 'wbs_checkout', 4);
    expect(res.upstream.map((u) => u.targetId)).toEqual(['atom_law']);
    expect(res.downstream.map((d) => d.targetId)).toEqual(['holon_inv', 'stock_on_hand']);
    expect(res.boundaryCrossings).toEqual(['atom->work_item', 'holon->stock', 'work_item->holon']);
    expect(res.requiredVerifiers).toContain('pysd');
    expect(res.riskScore).toBeGreaterThanOrEqual(25);
  });
});
