import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import {
  findShortestPath,
  GraphLayer,
  NodeKind,
  projectGraphAtLevel,
  projectLayeredSwimlanes,
  queryBlastRadius,
  type CodeGraphDocument,
} from '../browser.js';
import { buildDependencyCapabilityIndex } from '../adapters/depsCapability.adapter.js';

const tempDirs: string[] = [];

afterEach(() => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop()!;
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

describe('Independent Consumer (Temp Fixture Repo)', () => {
  it('consumes @intuitui-labs/graph-pipeline/browser and depsCapability without c:/x or rn-terrain', () => {
    const tmpRepo = fs.mkdtempSync(path.join(os.tmpdir(), 'placid-consumer-'));
    tempDirs.push(tmpRepo);

    // Minimal fixture repo with packages/alpha and apps/web
    fs.mkdirSync(path.join(tmpRepo, 'packages', 'alpha', 'src'), { recursive: true });
    fs.mkdirSync(path.join(tmpRepo, 'apps', 'web', 'src'), { recursive: true });
    fs.writeFileSync(
      path.join(tmpRepo, 'package.json'),
      JSON.stringify({ name: 'fixture-repo', private: true }, null, 2)
    );
    fs.writeFileSync(
      path.join(tmpRepo, 'packages', 'alpha', 'package.json'),
      JSON.stringify({ name: '@fixture/alpha', dependencies: { zod: '^4.0.0' } }, null, 2)
    );
    fs.writeFileSync(
      path.join(tmpRepo, 'packages', 'alpha', 'src', 'index.ts'),
      "import { z } from 'zod';\nexport const schema = z.string();\n"
    );

    const fixtureGraph: CodeGraphDocument = {
      schema_version: '1.0.0',
      generated_at: new Date().toISOString(),
      target_id: 'fixture',
      nodes: [
        { id: 'apps/web/src/main.ts', label: 'main.ts', kind: NodeKind.file, package_name: 'apps/web', source: 'dependency-cruiser' },
        { id: 'packages/alpha/src/index.ts', label: 'index.ts', kind: NodeKind.file, package_name: 'packages/alpha', source: 'dependency-cruiser' },
      ],
      edges: [
        {
          id: 'e1',
          from: 'apps/web/src/main.ts',
          to: 'packages/alpha/src/index.ts',
          relation: 'IMPORTS',
          layer: GraphLayer.import,
          source: 'dependency-cruiser',
          confidence: 'exact',
        },
      ],
    };

    const pkgProj = projectGraphAtLevel(fixtureGraph, { level: 'packages' });
    expect(pkgProj.nodes.map((n) => n.id).sort()).toEqual(['pkg:apps/web', 'pkg:packages/alpha']);
    expect(pkgProj.edges).toHaveLength(1);

    const swim = projectLayeredSwimlanes(fixtureGraph, { lens: 'system', appFilter: 'apps/web' });
    expect(swim.nodes.map((n) => n.id)).toContain('pkg:packages/alpha');

    const blast = queryBlastRadius(fixtureGraph, 'apps/web/src/main.ts', { maxDepth: 2 });
    expect(blast.downstream.map((n) => n.id)).toEqual(['packages/alpha/src/index.ts']);

    const shortest = findShortestPath(fixtureGraph, 'apps/web/src/main.ts', 'packages/alpha/src/index.ts');
    expect(shortest.found).toBe(true);

    // Dependency capability scan on isolated temp repo (no rn-terrain required)
    const prevRn = process.env.RN_TERRAIN_DB;
    delete process.env.RN_TERRAIN_DB;
    try {
      const idx = buildDependencyCapabilityIndex(tmpRepo, ['packages', 'apps']);
      expect(idx.totalDeps).toBe(1);
      const zodItem = idx.items.find((i) => i.name === 'zod');
      expect(zodItem?.usedSymbols).toContain('z');
      expect(zodItem?.rnTerrain).toBeUndefined();
    } finally {
      if (prevRn !== undefined) process.env.RN_TERRAIN_DB = prevRn;
    }
  });
});
