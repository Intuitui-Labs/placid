import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fromBinary } from '@bufbuild/protobuf';
import { IndexSchema, SymbolRole } from '@scip-code/scip';
import type { GraphEdge, GraphNode } from '../generated/ontology.types.js';

function normalizeRelPath(p: string): string {
  return p.replace(/\\/g, '/');
}

function shortSymbolLabel(scipSymbol: string): string {
  // SCIP symbol format: "<scheme> <manager> <pkg> <version> <descriptor>"
  const parts = scipSymbol.split(' ');
  const desc = parts[parts.length - 1] ?? scipSymbol;
  return desc.replace(/[`()#.[\]]+$/g, '').split('/').pop() ?? desc;
}

/**
 * Runs @sourcegraph/scip-typescript on the target slice and decodes the binary
 * index.scip via @scip-code/scip + @bufbuild/protobuf into GraphNode & GraphEdge records.
 */
export function runScipAdapter(opts: {
  repoRoot: string;
  targetPaths: string[];
  tsconfigPath?: string;
  indexOutPath?: string;
}): { nodes: GraphNode[]; edges: GraphEdge[] } {
  const indexOut = opts.indexOutPath ?? path.join(opts.repoRoot, '.tmp', 'index.scip');
  fs.mkdirSync(path.dirname(indexOut), { recursive: true });

  const projectDir = opts.tsconfigPath ? path.dirname(opts.tsconfigPath) : '.';
  const args = [
    '--package=typescript@6.0.3',
    '--package=@sourcegraph/scip-typescript@0.6.2',
    'dlx',
    'scip-typescript',
    'index',
    '--no-progress-bar',
    '--output',
    indexOut,
    projectDir,
  ];

  execFileSync('pnpm', args, {
    cwd: opts.repoRoot,
    encoding: 'utf8',
    shell: true,
    maxBuffer: 50 * 1024 * 1024,
  });

  if (!fs.existsSync(indexOut)) {
    return { nodes: [], edges: [] };
  }

  const bytes = fs.readFileSync(indexOut);
  const index = fromBinary(IndexSchema, bytes);

  const normalizedPrefixes = opts.targetPaths.map((p) => normalizeRelPath(p).replace(/\/$/, ''));
  const inTarget = (relPath: string) =>
    normalizedPrefixes.length === 0 ||
    normalizedPrefixes.some((prefix) => relPath === prefix || relPath.startsWith(`${prefix}/`));

  const nodeMap = new Map<string, GraphNode>();
  const edges: GraphEdge[] = [];
  const edgeSeen = new Set<string>();

  for (const doc of index.documents) {
    const filePath = normalizeRelPath(doc.relativePath);
    if (!inTarget(filePath)) continue;

    if (!nodeMap.has(filePath)) {
      nodeMap.set(filePath, {
        id: filePath,
        label: path.posix.basename(filePath),
        kind: 'file',
        parent_id: path.posix.dirname(filePath),
        path: filePath,
        source: 'scip',
      });
    }

    for (const occ of doc.occurrences) {
      if (!occ.symbol || occ.symbol.startsWith('local ')) continue;
      const isDef = (occ.symbolRoles & SymbolRole.Definition) !== 0;
      const symId = `sym:${occ.symbol}`;

      if (!nodeMap.has(symId)) {
        nodeMap.set(symId, {
          id: symId,
          label: shortSymbolLabel(occ.symbol),
          kind: 'symbol',
          parent_id: isDef ? filePath : undefined,
          path: isDef ? filePath : undefined,
          line: occ.range[0] !== undefined ? occ.range[0] + 1 : undefined,
          source: 'scip',
        });
      }

      const relation = isDef ? 'DEFINES' : 'REFERENCES';
      const edgeId = `scip:${relation}:${filePath}->${symId}`;
      if (!edgeSeen.has(edgeId)) {
        edgeSeen.add(edgeId);
        edges.push({
          id: edgeId,
          from: filePath,
          to: symId,
          relation,
          layer: 'symbol',
          source: 'scip',
          confidence: 'exact',
        });
      }
    }
  }

  return { nodes: Array.from(nodeMap.values()), edges };
}
