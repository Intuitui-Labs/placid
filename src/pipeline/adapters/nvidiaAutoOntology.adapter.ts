import type { GraphEdge, GraphNode } from '../generated/ontology.types.js';

export interface NvidiaConceptMatch {
  tableName: string;
  semanticUri: string;
  certifiedDefinition?: string;
}

/**
 * Optional bridge to NVIDIA Auto Ontology (Apache 2.0) REST/MCP service.
 * Enriches database_table nodes with human-certified semantic URIs and
 * emits MAPS_TO_CONCEPT edges with confidence: 'certified'.
 */
export async function enrichWithNvidiaAutoOntology(opts: {
  enabled: boolean;
  endpoint: string;
  nodes: GraphNode[];
}): Promise<{ nodes: GraphNode[]; edges: GraphEdge[] }> {
  if (!opts.enabled) {
    return { nodes: opts.nodes, edges: [] };
  }

  const dbNodes = opts.nodes.filter((n) => n.kind === 'database_table');
  if (dbNodes.length === 0) {
    return { nodes: opts.nodes, edges: [] };
  }

  const edges: GraphEdge[] = [];
  try {
    const res = await fetch(`${opts.endpoint.replace(/\/$/, '')}/api/v1/ontology/lookup`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ entities: dbNodes.map((n) => n.label) }),
    });

    if (!res.ok) {
      return { nodes: opts.nodes, edges: [] };
    }

    const data = (await res.json()) as { matches?: NvidiaConceptMatch[] };
    const byName = new Map((data.matches ?? []).map((m) => [m.tableName, m]));

    const enrichedNodes = opts.nodes.map((node) => {
      const match = byName.get(node.label);
      if (!match) return node;
      edges.push({
        id: `nv:${node.id}->${match.semanticUri}`,
        from: node.id,
        to: match.semanticUri,
        relation: 'MAPS_TO_CONCEPT',
        layer: 'semantic',
        source: 'nvidia-auto-ontology',
        confidence: 'certified',
      });
      return { ...node, semantic_uri: match.semanticUri };
    });

    return { nodes: enrichedNodes, edges };
  } catch {
    // Service offline: degrade gracefully without inventing semantic edges
    return { nodes: opts.nodes, edges: [] };
  }
}
