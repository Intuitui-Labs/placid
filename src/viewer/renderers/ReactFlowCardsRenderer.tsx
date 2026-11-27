import { useMemo } from 'react';
import { classifyFileTier, type GraphEdge, type GraphNode } from '@intuitui-labs/placid/browser';
import { AtlasCanvas } from '../components/AtlasCanvas';

interface ReactFlowCardsRendererProps {
  nodes: GraphNode[];
  edges: GraphEdge[];
  highlightedIds: Set<string>;
  onSelectNode: (nodeId: string) => void;
}

export function ReactFlowCardsRenderer({
  nodes,
  edges,
  highlightedIds,
  onSelectNode,
}: ReactFlowCardsRendererProps) {
  const canvasNodes = useMemo(
    () =>
      nodes.map((n) => {
        const tier = classifyFileTier(n.path ?? n.id);
        return {
          id: n.id,
          label: n.label,
          subtitle: n.source,
          badge: n.kind,
          secondaryBadge: tier !== 'UNPLACED' ? tier : undefined,
          highlighted: highlightedIds.has(n.id),
        };
      }),
    [nodes, highlightedIds]
  );

  const canvasEdges = useMemo(
    () =>
      edges.map((e) => ({
        id: e.id,
        from: e.from,
        to: e.to,
        label: e.relation,
        animated: Boolean(e.circular),
        critical: Boolean(e.circular),
      })),
    [edges]
  );

  return <AtlasCanvas mode="dag-lr" nodes={canvasNodes} edges={canvasEdges} onSelectNode={onSelectNode} />;
}
