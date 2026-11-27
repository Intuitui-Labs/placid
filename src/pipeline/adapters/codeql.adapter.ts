import fs from 'node:fs';
import { AnalyzerSource, EdgeConfidence, GraphLayer, NodeKind, RelationKind, type GraphEdge, type GraphNode } from '../generated/ontology.types.js';

interface SarifResult {
  ruleId?: string;
  codeFlows?: Array<{
    threadFlows?: Array<{
      locations?: Array<{
        location?: {
          physicalLocation?: {
            artifactLocation?: { uri?: string };
            region?: { startLine?: number };
          };
        };
      }>;
    }>;
  }>;
}

interface SarifLog {
  runs?: Array<{ results?: SarifResult[] }>;
}

/**
 * Ingests CodeQL SARIF output (from `codeql database analyze --format=sarif-latest`)
 * into Layer 3 data-flow paths (FLOWS_DATA_TO, confidence: 'static-inferred').
 */
export function runCodeqlSarifAdapter(opts: { sarifPath?: string }): {
  nodes: GraphNode[];
  edges: GraphEdge[];
} {
  if (!opts.sarifPath || !fs.existsSync(opts.sarifPath)) {
    return { nodes: [], edges: [] };
  }

  const sarif = JSON.parse(fs.readFileSync(opts.sarifPath, 'utf8')) as SarifLog;
  const nodeMap = new Map<string, GraphNode>();
  const edges: GraphEdge[] = [];

  for (const run of sarif.runs ?? []) {
    for (const res of run.results ?? []) {
      for (const cf of res.codeFlows ?? []) {
        for (const tf of cf.threadFlows ?? []) {
          const locs = tf.locations ?? [];
          for (let i = 0; i < locs.length - 1; i++) {
            const a = locs[i]?.location?.physicalLocation;
            const b = locs[i + 1]?.location?.physicalLocation;
            const uriA = a?.artifactLocation?.uri;
            const uriB = b?.artifactLocation?.uri;
            if (!uriA || !uriB) continue;

            const idA = `codeql:${uriA}:${a?.region?.startLine ?? 0}`;
            const idB = `codeql:${uriB}:${b?.region?.startLine ?? 0}`;

            if (!nodeMap.has(idA)) {
              nodeMap.set(idA, {
                id: idA,
                label: `${uriA.split('/').pop()}:${a?.region?.startLine ?? 0}`,
                kind: NodeKind.symbol,
                path: uriA,
                line: a?.region?.startLine,
                source: AnalyzerSource.codeql,
              });
            }
            if (!nodeMap.has(idB)) {
              nodeMap.set(idB, {
                id: idB,
                label: `${uriB.split('/').pop()}:${b?.region?.startLine ?? 0}`,
                kind: NodeKind.symbol,
                path: uriB,
                line: b?.region?.startLine,
                source: AnalyzerSource.codeql,
              });
            }

            edges.push({
              id: `codeql:${idA}->${idB}`,
              from: idA,
              to: idB,
              relation: RelationKind.FLOWS_DATA_TO,
              layer: GraphLayer.dataflow,
              source: AnalyzerSource.codeql,
              confidence: EdgeConfidence.static_inferred,
              rule_violation: res.ruleId,
            });
          }
        }
      }
    }
  }

  return { nodes: Array.from(nodeMap.values()), edges };
}
