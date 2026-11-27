import { useEffect, useRef } from 'react';
import { Graph } from '@antv/g6';
import type { GraphEdge, GraphNode } from '@intuitui-labs/placid/browser';
import { computeElkLayout } from '../layout/elkLayout';

interface G6RendererProps {
  nodes: GraphNode[];
  edges: GraphEdge[];
  highlightedIds: Set<string>;
  theme: 'light' | 'dark';
  onSelectNode: (nodeId: string) => void;
}

export function G6Renderer({
  nodes,
  edges,
  highlightedIds,
  theme,
  onSelectNode,
}: G6RendererProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const graphRef = useRef<Graph | null>(null);

  useEffect(() => {
    let cancelled = false;

    async function mount() {
      if (!containerRef.current) return;
      const positions = await computeElkLayout(nodes, edges, 'RIGHT');
      if (cancelled || !containerRef.current) return;

      const nodeIds = new Set(nodes.map((n) => n.id));
      const g6Data = {
        nodes: nodes.map((n) => {
          const pos = positions.get(n.id) ?? { x: 0, y: 0 };
          const isHighlighted = highlightedIds.has(n.id);
          return {
            id: n.id,
            style: {
              x: pos.x,
              y: pos.y,
              labelText: n.label,
              labelFill: theme === 'light' ? '#0f172a' : '#f8fafc',
              fill: isHighlighted
                ? theme === 'light'
                  ? '#ccfbf1'
                  : '#0f766e'
                : theme === 'light'
                  ? '#ffffff'
                  : '#1e293b',
              stroke: n.kind === 'symbol' ? '#7c3aed' : theme === 'light' ? '#0284c7' : '#38bdf8',
              lineWidth: isHighlighted ? 3 : 1.5,
              size: [Math.max(120, n.label.length * 7 + 24), 32] as [number, number],
            },
          };
        }),
        edges: edges
          .filter((e) => nodeIds.has(e.from) && nodeIds.has(e.to))
          .map((e) => ({
            id: e.id,
            source: e.from,
            target: e.to,
            style: {
              stroke: e.circular
                ? '#e11d48'
                : e.layer === 'symbol'
                  ? '#7c3aed'
                  : theme === 'light'
                    ? '#94a3b8'
                    : '#64748b',
              lineWidth: e.circular ? 2.5 : 1.5,
              endArrow: true,
            },
          })),
      };

      graphRef.current?.destroy();
      const graph = new Graph({
        container: containerRef.current,
        autoFit: 'view',
        data: g6Data,
        behaviors: ['drag-canvas', 'zoom-canvas', 'drag-element'],
      });

      graph.on('node:click', (evt) => {
        if ('target' in evt) {
          const target = evt.target as { id?: string } | undefined;
          if (target?.id) onSelectNode(target.id);
        }
      });

      await graph.render();
      graphRef.current = graph;
    }

    void mount();
    return () => {
      cancelled = true;
      graphRef.current?.destroy();
      graphRef.current = null;
    };
  }, [nodes, edges, highlightedIds, theme, onSelectNode]);

  return <div ref={containerRef} className="graph-canvas" />;
}
