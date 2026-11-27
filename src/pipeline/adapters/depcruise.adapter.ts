import { execFileSync } from 'node:child_process';
import path from 'node:path';
import type { GraphEdge, GraphNode } from '../generated/ontology.types.js';

interface DepCruiseDependency {
  resolved: string;
  coreModule?: boolean;
  couldNotResolve?: boolean;
  dependencyTypes?: string[];
  circular?: boolean;
  valid?: boolean;
  rules?: Array<{ name: string; severity: string }>;
}

interface DepCruiseModule {
  source: string;
  dependencies: DepCruiseDependency[];
  orphan?: boolean;
}

interface DepCruiseJsonOutput {
  modules: DepCruiseModule[];
}

function normalizeRelPath(p: string): string {
  return p.replace(/\\/g, '/');
}

function inferPackageName(relPath: string): string | undefined {
  const parts = normalizeRelPath(relPath).split('/');
  if ((parts[0] === 'packages' || parts[0] === 'apps' || parts[0] === 'src' || parts[0] === 'services') && parts[1]) {
    return `${parts[0]}/${parts[1]}`;
  }
  if (parts[0] === 'server') {
    return 'server';
  }
  return undefined;
}

/**
 * Runs dependency-cruiser (--output-type json) and maps its module graph
 * into LinkML-conformant GraphNode and GraphEdge records.
 */
export function runDependencyCruiserAdapter(opts: {
  repoRoot: string;
  targetPaths: string[];
  configPath: string;
}): { nodes: GraphNode[]; edges: GraphEdge[] } {
  const args = [
    'exec',
    'depcruise',
    ...opts.targetPaths,
    '--config',
    opts.configPath,
    '--exclude',
    '"(^|/)(\\.git|node_modules|dist|build|\\.next|\\.turbo|\\.expo|android|ios|coverage|runtime-fixtures|output)(/|$)"',
    '--output-type',
    'json',
  ];

  const stdout = execFileSync('pnpm', args, {
    cwd: opts.repoRoot,
    encoding: 'utf8',
    shell: true,
    env: { ...process.env, NODE_OPTIONS: '--max-old-space-size=6144' },
    maxBuffer: 100 * 1024 * 1024,
  });

  const parsed = JSON.parse(stdout) as DepCruiseJsonOutput;
  const nodeMap = new Map<string, GraphNode>();
  const edges: GraphEdge[] = [];

  for (const mod of parsed.modules) {
    const fromPath = normalizeRelPath(mod.source);
    if (!nodeMap.has(fromPath)) {
      nodeMap.set(fromPath, {
        id: fromPath,
        label: path.posix.basename(fromPath),
        kind: 'file',
        parent_id: path.posix.dirname(fromPath),
        path: fromPath,
        package_name: inferPackageName(fromPath),
        source: 'dependency-cruiser',
      });
    }

    for (const dep of mod.dependencies) {
      if (dep.coreModule || dep.couldNotResolve || !dep.resolved || dep.resolved.includes('node_modules')) {
        continue;
      }
      const toPath = normalizeRelPath(dep.resolved);
      if (
        !toPath.startsWith('packages/') &&
        !toPath.startsWith('apps/') &&
        !toPath.startsWith('src/') &&
        !toPath.startsWith('server/') &&
        !toPath.startsWith('services/')
      ) {
        continue;
      }
      if (!nodeMap.has(toPath)) {
        nodeMap.set(toPath, {
          id: toPath,
          label: path.posix.basename(toPath),
          kind: 'file',
          parent_id: path.posix.dirname(toPath),
          path: toPath,
          package_name: inferPackageName(toPath),
          source: 'dependency-cruiser',
        });
      }

      const violation = dep.rules?.[0]?.name;
      edges.push({
        id: `dc:${fromPath}->${toPath}`,
        from: fromPath,
        to: toPath,
        relation: 'IMPORTS',
        layer: 'import',
        source: 'dependency-cruiser',
        confidence: 'exact',
        circular: Boolean(dep.circular),
        rule_violation: violation,
      });
    }
  }

  return { nodes: Array.from(nodeMap.values()), edges };
}
