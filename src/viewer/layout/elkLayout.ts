import ELK from 'elkjs/lib/elk.bundled.js';
import type { GraphEdge, GraphNode } from '@intuitui-labs/placid/browser';

const elk = new ELK();

export interface PositionedNode extends GraphNode {
  x: number;
  y: number;
  width: number;
  height: number;
}

/**
 * Computes hierarchical layered positions using Eclipse Layout Kernel (elkjs)
 * so both Cytoscape.js and AntV G6 share identical, deterministic layouts.
 */
export async function computeElkLayout(
  nodes: GraphNode[],
  edges: GraphEdge[],
  direction: 'RIGHT' | 'DOWN' = 'RIGHT'
): Promise<Map<string, { x: number; y: number }>> {
  const nodeIds = new Set(nodes.map((n) => n.id));
  const validEdges = edges.filter((e) => nodeIds.has(e.from) && nodeIds.has(e.to));

  const elkGraph = {
    id: 'root',
    layoutOptions: {
      'elk.algorithm': 'layered',
      'elk.direction': direction,
      'elk.spacing.nodeNode': '28',
      'elk.layered.spacing.nodeNodeBetweenLayers': '56',
    },
    children: nodes.map((n) => ({
      id: n.id,
      width: Math.max(120, Math.min(240, n.label.length * 8 + 32)),
      height: 36,
    })),
    edges: validEdges.map((e) => ({
      id: e.id,
      sources: [e.from],
      targets: [e.to],
    })),
  };

  const laidOut = await elk.layout(elkGraph);
  const positions = new Map<string, { x: number; y: number }>();
  for (const child of laidOut.children ?? []) {
    positions.set(child.id, { x: child.x ?? 0, y: child.y ?? 0 });
  }
  return positions;
}
