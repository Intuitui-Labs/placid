import { useEffect, useRef } from 'react';
import ForceGraph3D from '3d-force-graph';
import { classifyFileTier, type GraphEdge, type GraphNode } from '@intuitui-labs/placid/browser';

const TIER_Z: Record<string, number> = {
  T0: -180,
  T1: -120,
  T2: -60,
  T3: 0,
  C: 30,
  T4: 60,
  T5: 120,
  F: 150,
  T6: 180,
  UNPLACED: 0,
};

interface ThreeDGraphRendererProps {
  nodes: GraphNode[];
  edges: GraphEdge[];
  highlightedIds: Set<string>;
  theme: 'light' | 'dark';
  onSelectNode: (nodeId: string) => void;
}

export function ThreeDGraphRenderer({
  nodes,
  edges,
  highlightedIds,
  theme,
  onSelectNode,
}: ThreeDGraphRendererProps) {
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!containerRef.current) return;
    const nodeIds = new Set(nodes.map((n) => n.id));

    const graphData = {
      nodes: nodes.map((n) => {
        const tier = classifyFileTier(n.path ?? n.id);
        return {
          id: n.id,
          name: `${n.label} (${tier})`,
          fz: TIER_Z[tier] ?? 0,
          color: highlightedIds.has(n.id)
            ? '#0d9488'
            : n.kind === 'package'
              ? '#0284c7'
              : n.kind === 'symbol'
                ? '#7c3aed'
                : '#475569',
        };
      }),
      links: edges
        .filter((e) => nodeIds.has(e.from) && nodeIds.has(e.to))
        .map((e) => ({
          source: e.from,
          target: e.to,
          color: e.circular ? '#e11d48' : '#94a3b8',
        })),
    };

    const fg = new ForceGraph3D(containerRef.current)
      .width(containerRef.current.clientWidth || 640)
      .height(containerRef.current.clientHeight || 560)
      .backgroundColor(theme === 'light' ? '#f1f5f9' : '#090d16')
      .nodeLabel('name')
      .nodeColor('color')
      .linkColor('color')
      .linkDirectionalArrowLength(3.5)
      .linkDirectionalArrowRelPos(1)
      .onNodeClick((node: { id?: string | number }) => {
        if (node?.id) onSelectNode(String(node.id));
      })
      .graphData(graphData);

    return () => {
      fg._destructor();
    };
  }, [nodes, edges, highlightedIds, theme, onSelectNode]);

  return <div ref={containerRef} style={{ width: '100%', height: '100%', overflow: 'hidden' }} />;
}
