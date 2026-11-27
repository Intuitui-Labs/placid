import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import {
  AnalyzerSource,
  EdgeConfidence,
  GraphLayer,
  NodeKind,
  RelationKind,
  type GraphEdge,
  type GraphNode,
} from '../generated/ontology.types.js';

interface LikeC4Element {
  id: string;
  kind?: string;
  title?: string;
  technology?: string;
  tags?: string[];
}

interface LikeC4Relation {
  id?: string;
  source: string;
  target: string;
  title?: string;
  tags?: string[];
}

/**
 * Exports the LikeC4 system model (`docs/architecture/model`) via `pnpm exec likec4 export json`
 * and maps system elements + hops (including frozen/broken/held tags) into LinkML nodes & edges.
 */
export function runLikeC4Adapter(repoRoot: string): {
  nodes: GraphNode[];
  edges: GraphEdge[];
} {
  const outFile = path.join(repoRoot, '.tmp', 'likec4-export.json');
  fs.mkdirSync(path.dirname(outFile), { recursive: true });
  execFileSync(
    'pnpm',
    ['exec', 'likec4', 'export', 'json', 'docs/architecture/model', '-o', outFile],
    {
      cwd: repoRoot,
      encoding: 'utf8',
      shell: true,
      maxBuffer: 20 * 1024 * 1024,
    }
  );

  const parsed = JSON.parse(fs.readFileSync(outFile, 'utf8')) as {
    elements?: Record<string, LikeC4Element>;
    relations?: Record<string, LikeC4Relation>;
  };

  const nodes: GraphNode[] = [];
  for (const [id, el] of Object.entries(parsed.elements ?? {})) {
    const kind =
      el.kind === 'store'
        ? NodeKind.database_table
        : el.kind === 'service'
          ? NodeKind.endpoint
          : NodeKind.package;

    const parts = id.split('.');
    const parent_id = parts.length > 1 ? `c4:${parts.slice(0, -1).join('.')}` : undefined;

    nodes.push({
      id: `c4:${id}`,
      label: el.title ? `${el.title}${el.technology ? ` (${el.technology})` : ''}` : id,
      kind,
      parent_id,
      source: AnalyzerSource.nvidia_auto_ontology, // System/semantic architecture layer
      semantic_uri: `likec4://${id}`,
    });
  }

  const edges: GraphEdge[] = [];
  for (const [id, rel] of Object.entries(parsed.relations ?? {})) {
    edges.push({
      id: `c4-rel:${id}`,
      from: `c4:${rel.source}`,
      to: `c4:${rel.target}`,
      relation: RelationKind.MAPS_TO_CONCEPT,
      layer: GraphLayer.semantic,
      source: AnalyzerSource.nvidia_auto_ontology,
      confidence: EdgeConfidence.certified,
      rule_violation: rel.tags?.length ? rel.tags.join(', ') : rel.title,
    });
  }

  return { nodes, edges };
}
