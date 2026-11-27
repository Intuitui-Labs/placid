import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';

const tempDirs: string[] = [];
const pkgRoot = path.resolve(import.meta.dirname, '..', '..', '..');
const distDir = path.join(pkgRoot, 'dist');

const NODE_ONLY_SPECIFIERS = new Set([
  'fs',
  'path',
  'os',
  'crypto',
  'child_process',
  'http',
  'https',
  'net',
  'tls',
  'stream',
  'url',
  'util',
  'zlib',
  'sqlite',
  'better-sqlite3',
]);

function collectAllImportsInDistGraph(entryFile: string): string[] {
  const visited = new Set<string>();
  const allSpecs: string[] = [];
  const stack = [path.resolve(entryFile)];
  while (stack.length > 0) {
    const current = stack.pop()!;
    if (visited.has(current) || !fs.existsSync(current)) continue;
    visited.add(current);
    const code = fs.readFileSync(current, 'utf8');
    const importRegex = /(?:from|import)\s*['"]([^'"]+)['"]/g;
    let match: RegExpExecArray | null;
    while ((match = importRegex.exec(code)) !== null) {
      const spec = match[1]!;
      allSpecs.push(spec);
      if (spec.startsWith('./') || spec.startsWith('../')) {
        stack.push(path.resolve(path.dirname(current), spec));
      }
    }
  }
  return allSpecs;
}

afterEach(() => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop()!;
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

describe('Independent Package Distribution Artifact Consumption', () => {
  it('verifies dist exports, .d.ts resolution without monorepo path aliases, browser purity, and runtime execution', () => {
    // Ensure compiled dist library artifacts exist (run tsc -p tsconfig.pipeline.json if needed)
    if (!fs.existsSync(path.join(distDir, 'index.js')) || !fs.existsSync(path.join(distDir, 'browser.js'))) {
      execFileSync('pnpm', ['exec', 'tsc', '-p', 'tsconfig.pipeline.json'], {
        cwd: pkgRoot,
        shell: true,
        stdio: 'pipe',
      });
    }

    expect(fs.existsSync(path.join(distDir, 'index.js'))).toBe(true);
    expect(fs.existsSync(path.join(distDir, 'index.d.ts'))).toBe(true);
    expect(fs.existsSync(path.join(distDir, 'browser.js'))).toBe(true);
    expect(fs.existsSync(path.join(distDir, 'browser.d.ts'))).toBe(true);
    expect(fs.existsSync(path.join(distDir, 'deps', 'index.js'))).toBe(true);
    expect(fs.existsSync(path.join(distDir, 'deps', 'index.d.ts'))).toBe(true);

    // 1. Browser entrypoint must have zero Node-only dependencies across its entire static module graph
    const browserImports = collectAllImportsInDistGraph(path.join(distDir, 'browser.js'));
    expect(browserImports.length).toBeGreaterThan(0);
    for (const spec of browserImports) {
      expect(spec.startsWith('node:')).toBe(false);
      expect(NODE_ONLY_SPECIFIERS.has(spec)).toBe(false);
      expect(spec).not.toContain('viewer');
      expect(spec).not.toContain('rn-terrain');
    }

    // 2. Stage an isolated distribution artifact (ONLY package.json, dist/, ontology/ — ZERO src/, viewer, c:\x, or rn-terrain)
    const tmpBase = fs.mkdtempSync(path.join(os.tmpdir(), 'placid-dist-consumer-'));
    tempDirs.push(tmpBase);

    const stagedPkgDir = path.join(tmpBase, 'staged-placid');
    fs.mkdirSync(stagedPkgDir, { recursive: true });
    fs.copyFileSync(path.join(pkgRoot, 'package.json'), path.join(stagedPkgDir, 'package.json'));
    fs.cpSync(distDir, path.join(stagedPkgDir, 'dist'), { recursive: true });
    fs.cpSync(path.join(pkgRoot, 'ontology'), path.join(stagedPkgDir, 'ontology'), { recursive: true });
    fs.symlinkSync(path.join(pkgRoot, 'node_modules'), path.join(stagedPkgDir, 'node_modules'), 'junction');

    // 3. Create external consumer project using staged artifact via node_modules/@intuitui-labs/placid (no TS path aliases)
    const consumerDir = path.join(tmpBase, 'consumer-app');
    const consumerScopeDir = path.join(consumerDir, 'node_modules', '@intuitui-labs');
    fs.mkdirSync(consumerScopeDir, { recursive: true });
    fs.symlinkSync(stagedPkgDir, path.join(consumerScopeDir, 'placid'), 'junction');

    fs.writeFileSync(
      path.join(consumerDir, 'package.json'),
      JSON.stringify({ name: 'external-consumer', private: true, type: 'module' }, null, 2),
      'utf8'
    );

    // Strict TypeScript config with NO paths aliases
    fs.writeFileSync(
      path.join(consumerDir, 'tsconfig.json'),
      JSON.stringify(
        {
          compilerOptions: {
            target: 'ES2022',
            module: 'NodeNext',
            moduleResolution: 'NodeNext',
            strict: true,
            noEmit: true,
            skipLibCheck: true,
          },
          include: ['check-consumer.ts'],
        },
        null,
        2
      ),
      'utf8'
    );

    const consumerTsSource = `
import {
  findShortestPath,
  GraphLayer,
  NodeKind,
  projectGraphAtLevel,
  queryBlastRadius,
  type CodeGraphDocument,
} from '@intuitui-labs/placid/browser';
import { buildInputProvenanceManifest, DEFAULT_GRAPH_POLICY } from '@intuitui-labs/placid';
import { parseMinimumReleaseAgeConfig } from '@intuitui-labs/placid/deps';

export function verify(): { reached: string[]; pathFound: boolean; minAgeMinutes: number; policyActive: string } {
  const doc: CodeGraphDocument = {
    schema_version: '1.0.0',
    generated_at: '2026-11-25T00:00:00.000Z',
    target_id: 'sample',
    nodes: [
      { id: 'apps/a/index.ts', label: 'index.ts', kind: NodeKind.file, package_name: 'apps/a', source: 'scip' },
      { id: 'src/lib/util.ts', label: 'util.ts', kind: NodeKind.file, package_name: 'src/lib', source: 'scip' },
    ],
    edges: [
      {
        id: 'e1',
        from: 'apps/a/index.ts',
        to: 'src/lib/util.ts',
        relation: 'IMPORTS',
        layer: GraphLayer.import,
        source: 'scip',
        confidence: 'exact',
      },
    ],
  };

  const rolled = projectGraphAtLevel(doc, { level: 'packages' });
  if (rolled.nodes.length !== 2) throw new Error('Expected 2 package nodes');

  const blast = queryBlastRadius(doc, 'apps/a/index.ts', { maxDepth: 2 });
  const shortest = findShortestPath(doc, 'apps/a/index.ts', 'src/lib/util.ts');
  const minAge = parseMinimumReleaseAgeConfig('minimumReleaseAge: 1440\\n').minimumReleaseAgeMinutes;
  void buildInputProvenanceManifest;

  return {
    reached: blast.downstream.map((n) => n.id),
    pathFound: shortest.found,
    minAgeMinutes: minAge,
    policyActive: DEFAULT_GRAPH_POLICY.activeTarget,
  };
}
`;
    fs.writeFileSync(path.join(consumerDir, 'check-consumer.ts'), consumerTsSource.trimStart(), 'utf8');

    // Verify TypeScript declarations resolve without monorepo path aliases
    const tscBin = path.join(pkgRoot, 'node_modules', '.bin', process.platform === 'win32' ? 'tsc.cmd' : 'tsc');
    try {
      execFileSync(tscBin, ['-p', 'tsconfig.json'], {
        cwd: consumerDir,
        encoding: 'utf8',
        shell: true,
        stdio: 'pipe',
      });
    } catch (err: unknown) {
      const e = err as { stdout?: string; stderr?: string; message?: string };
      throw new Error(`Consumer tsc failed:\n${e.stdout ?? ''}\n${e.stderr ?? ''}\n${e.message ?? ''}`);
    }

    // Verify real Node ESM execution against package exports (.) and (./browser) and (./deps)
    const runtimeScript = `
import {
  findShortestPath,
  GraphLayer,
  NodeKind,
  projectGraphAtLevel,
  queryBlastRadius,
} from '@intuitui-labs/placid/browser';
import { buildDependencyCapabilityIndex } from '@intuitui-labs/placid';
import { parseMinimumReleaseAgeConfig } from '@intuitui-labs/placid/deps';

const doc = {
  schema_version: '1.0.0',
  generated_at: new Date().toISOString(),
  target_id: 'sample',
  nodes: [
    { id: 'apps/a/index.ts', label: 'index.ts', kind: NodeKind.file, package_name: 'apps/a', source: 'scip' },
    { id: 'src/lib/util.ts', label: 'util.ts', kind: NodeKind.file, package_name: 'src/lib', source: 'scip' },
  ],
  edges: [
    { id: 'e1', from: 'apps/a/index.ts', to: 'src/lib/util.ts', relation: 'IMPORTS', layer: GraphLayer.import, source: 'scip', confidence: 'exact' },
  ],
};

const blast = queryBlastRadius(doc, 'apps/a/index.ts', { maxDepth: 2 });
const shortest = findShortestPath(doc, 'apps/a/index.ts', 'src/lib/util.ts');
const rolled = projectGraphAtLevel(doc, { level: 'packages' });
const minAgeMinutes = parseMinimumReleaseAgeConfig('minimumReleaseAge: 1440\\n').minimumReleaseAgeMinutes;
if (typeof buildDependencyCapabilityIndex !== 'function') throw new Error('Missing main export');

console.log(JSON.stringify({
  rolledCount: rolled.nodes.length,
  blastDownstream: blast.downstream.map((n) => n.id),
  shortestFound: shortest.found,
  minAgeMinutes,
}));
`;
    fs.writeFileSync(path.join(consumerDir, 'run-consumer.mjs'), runtimeScript.trimStart(), 'utf8');
    const stdout = execFileSync(process.execPath, ['run-consumer.mjs'], {
      cwd: consumerDir,
      encoding: 'utf8',
    });
    const parsed = JSON.parse(stdout) as {
      rolledCount: number;
      blastDownstream: string[];
      shortestFound: boolean;
      minAgeMinutes: number;
    };
    expect(parsed).toEqual({
      rolledCount: 2,
      blastDownstream: ['src/lib/util.ts'],
      shortestFound: true,
      minAgeMinutes: 1440,
    });
  });
});
