import { describe, expect, it } from 'vitest';
import {
  findShortestPath,
  getViolationsAndCycles,
  GraphLayer,
  NodeKind,
  projectGraphAtLevel,
  projectLayeredSwimlanes,
  queryBlastRadius,
  queryWorkspaceSummary,
  type CodeGraphDocument,
} from '../browser.js';
import { loadRnTerrainMap } from '../adapters/rnTerrain.adapter.js';

function buildSyntheticLargeGraph(pkgCount = 20, filesPerPkg = 25): CodeGraphDocument {
  const nodes: NonNullable<CodeGraphDocument['nodes']> = [];
  const edges: NonNullable<CodeGraphDocument['edges']> = [];

  for (let p = 0; p < pkgCount; p++) {
    const pkgName = p < 3 ? `apps/app-${p}` : `packages/pkg-${p}`;
    for (let f = 0; f < filesPerPkg; f++) {
      const id = `${pkgName}/src/mod-${f % 4}/file-${f}.ts`;
      nodes.push({
        id,
        label: `file-${f}.ts`,
        kind: NodeKind.file,
        package_name: pkgName,
        source: 'dependency-cruiser',
      });
    }
  }

  // Create deterministic intra-package and cross-package edges + 2 cycles
  for (let i = 0; i < nodes.length - 1; i++) {
    const from = nodes[i]!.id;
    const to = nodes[i + 1]!.id;
    edges.push({
      id: `e-${i}`,
      from,
      to,
      relation: 'IMPORTS',
      layer: GraphLayer.import,
      source: 'dependency-cruiser',
      confidence: 'exact',
      circular: i === 10 || i === 55,
      rule_violation: i === 10 ? 'no-circular' : undefined,
    });
    if (i + filesPerPkg < nodes.length) {
      edges.push({
        id: `ec-${i}`,
        from,
        to: nodes[i + filesPerPkg]!.id,
        relation: 'IMPORTS',
        layer: GraphLayer.import,
        source: 'dependency-cruiser',
        confidence: 'exact',
      });
    }
  }

  return {
    schema_version: '1.0.0',
    generated_at: '2026-11-25T00:00:00Z',
    target_id: 'large-synthetic',
    analyzers_used: 'dependency-cruiser',
    nodes,
    edges,
  };
}

describe('Graph Intelligence Characterization', () => {
  it('handles representative large graphs (500 nodes, ~1000 edges) across projection and queries', () => {
    const largeDoc = buildSyntheticLargeGraph(20, 25); // 500 nodes, ~974 edges
    expect(largeDoc.nodes).toHaveLength(500);
    expect(largeDoc.edges!.length).toBeGreaterThan(900);

    const summary = queryWorkspaceSummary(largeDoc, 'all');
    expect(summary.nodeCount).toBe(500);

    const pkgProj = projectGraphAtLevel(largeDoc, { level: 'packages' });
    expect(pkgProj.nodes).toHaveLength(20);
    expect(pkgProj.edges.length).toBeGreaterThan(0);

    const swimlanes = projectLayeredSwimlanes(largeDoc, { lens: 'system', appFilter: 'all' });
    expect(swimlanes.nodes.length).toBe(20);
    expect(swimlanes.edges.length).toBeGreaterThan(0);

    const startId = largeDoc.nodes![0]!.id;
    const midId = largeDoc.nodes![25]!.id;
    const blast = queryBlastRadius(largeDoc, startId, { maxDepth: 2 });
    expect(blast.downstream.length).toBeGreaterThan(0);

    const path = findShortestPath(largeDoc, startId, midId);
    expect(path.found).toBe(true);

    const violations = getViolationsAndCycles(largeDoc);
    expect(violations.cycles).toHaveLength(2);
    expect(violations.ruleViolations).toHaveLength(1);
  });

  it('keeps RN Terrain enrichment optional when RN_TERRAIN_DB is unset', () => {
    const prev = process.env.RN_TERRAIN_DB;
    delete process.env.RN_TERRAIN_DB;
    try {
      const map = loadRnTerrainMap();
      expect(map.size).toBe(0);
    } finally {
      if (prev !== undefined) process.env.RN_TERRAIN_DB = prev;
    }
  });
});
