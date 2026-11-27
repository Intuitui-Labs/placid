import { useMemo } from 'react';
import type { LayeredProjection, WeightedGraphEdge } from '@intuitui-labs/placid/browser';
import { AtlasCanvas } from '../components/AtlasCanvas';

interface LayeredSwimlaneRendererProps {
  projection: LayeredProjection;
  highlightedIds: Set<string>;
  selectedNodeId?: string | null;
  showAllEdges?: boolean;
  onSelectNode: (nodeId: string) => void;
  onSelectEdge?: (edge: WeightedGraphEdge) => void;
}

export function LayeredSwimlaneRenderer({
  projection,
  highlightedIds,
  selectedNodeId = null,
  showAllEdges = false,
  onSelectNode,
  onSelectEdge,
}: LayeredSwimlaneRendererProps) {
  const { canvasNodes, canvasEdges, canvasLanes, edgeLookup } = useMemo(() => {
    const lanes = projection.lanes.map((l) => ({ id: l.id, label: l.label, rank: l.rank }));
    const nodes = projection.lanes.flatMap((lane) =>
      lane.nodes.map((n) => ({
        id: n.id,
        label: n.label,
        subtitle: n.source,
        laneId: lane.id,
        highlighted: highlightedIds.has(n.id),
      }))
    );

    const validIds = new Set(projection.nodes.map((n) => n.id));
    const allValid = projection.edges.filter((e) => validIds.has(e.from) && validIds.has(e.to));
    const filtered = showAllEdges
      ? allValid
      : selectedNodeId
        ? allValid.filter((e) => e.from === selectedNodeId || e.to === selectedNodeId || Boolean(e.upward || e.circular))
        : [...allValid]
            .sort((a, b) => Number(Boolean(b.upward || b.circular)) - Number(Boolean(a.upward || a.circular)) || (b.weight ?? 1) - (a.weight ?? 1))
            .slice(0, 32);

    const lookup = new Map<string, WeightedGraphEdge>();
    const edges = filtered.slice(0, 250).map((e) => {
      lookup.set(e.id, e);
      const w = e.weight ?? 1;
      const bad = Boolean(e.upward || e.circular);
      return {
        id: e.id,
        from: e.from,
        to: e.to,
        label: `${e.upward ? '↑ ' : ''}${w > 1 ? `×${w}` : ''}`.trim() || undefined,
        animated: bad,
        critical: bad,
        upward: Boolean(e.upward),
        color: bad ? '#e11d48' : '#475569',
        strokeWidth: Math.min(6, 1.4 + Math.log2(Math.max(1, w))),
      };
    });

    return { canvasNodes: nodes, canvasEdges: edges, canvasLanes: lanes, edgeLookup: lookup };
  }, [projection, highlightedIds, selectedNodeId, showAllEdges]);

  return (
    <AtlasCanvas
      mode="swimlanes"
      nodes={canvasNodes}
      edges={canvasEdges}
      lanes={canvasLanes}
      selectedNodeId={selectedNodeId}
      overlayNote={`Showing ${canvasEdges.length} of ${projection.edges.length} edges`}
      onSelectNode={onSelectNode}
      onSelectEdge={(edgeId) => {
        const found = edgeLookup.get(edgeId);
        if (found && onSelectEdge) onSelectEdge(found);
      }}
    />
  );
}
