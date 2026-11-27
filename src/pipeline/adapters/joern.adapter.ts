import fs from 'node:fs';
import { AnalyzerSource, EdgeConfidence, GraphLayer, NodeKind, RelationKind, type GraphEdge, type GraphNode } from '../generated/ontology.types.js';

export interface JoernFlowExportRow {
  fromId: string;
  fromLabel: string;
  toId: string;
  toLabel: string;
  kind: 'dataflow' | 'controlflow' | 'reads_table' | 'writes_table';
}

/**
 * Ingests Joern CPG exported JSON flows (generated via joern-export / script)
 * into LinkML-conformant Layer 3/4 GraphEdge records with confidence: 'static-inferred'.
 */
export function runJoernAdapter(opts: { exportJsonPath?: string }): {
  nodes: GraphNode[];
  edges: GraphEdge[];
} {
  if (!opts.exportJsonPath || !fs.existsSync(opts.exportJsonPath)) {
    return { nodes: [], edges: [] };
  }

  const rows = JSON.parse(fs.readFileSync(opts.exportJsonPath, 'utf8')) as JoernFlowExportRow[];
  const nodeMap = new Map<string, GraphNode>();
  const edges: GraphEdge[] = [];

  for (const row of rows) {
    const isTableTarget = row.kind === 'reads_table' || row.kind === 'writes_table';
    if (!nodeMap.has(row.fromId)) {
      nodeMap.set(row.fromId, {
        id: row.fromId,
        label: row.fromLabel,
        kind: NodeKind.symbol,
        source: AnalyzerSource.joern,
      });
    }
    if (!nodeMap.has(row.toId)) {
      nodeMap.set(row.toId, {
        id: row.toId,
        label: row.toLabel,
        kind: isTableTarget ? NodeKind.database_table : NodeKind.symbol,
        source: AnalyzerSource.joern,
      });
    }

    const relation =
      row.kind === 'reads_table'
        ? RelationKind.READS_TABLE
        : row.kind === 'writes_table'
          ? RelationKind.WRITES_TABLE
          : row.kind === 'controlflow'
            ? RelationKind.BRANCHES_TO
            : RelationKind.FLOWS_DATA_TO;

    const layer = row.kind === 'controlflow' ? GraphLayer.controlflow : GraphLayer.dataflow;

    edges.push({
      id: `joern:${relation}:${row.fromId}->${row.toId}`,
      from: row.fromId,
      to: row.toId,
      relation,
      layer,
      source: AnalyzerSource.joern,
      confidence: EdgeConfidence.static_inferred,
    });
  }

  return { nodes: Array.from(nodeMap.values()), edges };
}
