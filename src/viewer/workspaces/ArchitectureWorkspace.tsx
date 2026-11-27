import { lazy } from 'react';
import type {
  GraphEdge,
  GraphNode,
  LayerLens,
  LayeredProjection,
  WeightedGraphEdge,
} from '@intuitui-labs/placid/browser';

export type ArchSubTab = 'swimlanes' | 'dsm' | 'c4' | '3d' | 'cards' | 'cytoscape' | 'g6';

const LayeredSwimlaneRenderer = lazy(() =>
  import('../renderers/LayeredSwimlaneRenderer').then((m) => ({ default: m.LayeredSwimlaneRenderer }))
);
const ReactFlowCardsRenderer = lazy(() =>
  import('../renderers/ReactFlowCardsRenderer').then((m) => ({ default: m.ReactFlowCardsRenderer }))
);
const ThreeDGraphRenderer = lazy(() =>
  import('../renderers/ThreeDGraphRenderer').then((m) => ({ default: m.ThreeDGraphRenderer }))
);
const CytoscapeRenderer = lazy(() =>
  import('../renderers/CytoscapeRenderer').then((m) => ({ default: m.CytoscapeRenderer }))
);
const G6Renderer = lazy(() => import('../renderers/G6Renderer').then((m) => ({ default: m.G6Renderer })));
const DsmMatrixView = lazy(() => import('../renderers/DsmMatrixView').then((m) => ({ default: m.DsmMatrixView })));

interface ArchitectureWorkspaceProps {
  archTab: ArchSubTab;
  showLegacy: boolean;
  layerLens: LayerLens;
  showAllSwimlaneEdges: boolean;
  focusRelations: boolean;
  depth: number;
  theme: 'light' | 'dark';
  swimlaneProjection: LayeredProjection;
  visibleNodes: GraphNode[];
  visibleEdges: GraphEdge[];
  edgeCounts: Record<string, number>;
  c4Graph: { nodes: GraphNode[]; edges: GraphEdge[] };
  highlightedIds: Set<string>;
  activeSwimlaneSelection: string | null;
  summary: { nodeCount: number; edgeCount: number };
  onChangeArchTab: (tab: ArchSubTab) => void;
  onLoadSystemC4: () => void;
  onChangeLayerLens: (lens: LayerLens) => void;
  onToggleAllSwimlaneEdges: (checked: boolean) => void;
  onToggleFocusRelations: (checked: boolean) => void;
  onChangeDepth: (depth: number) => void;
  onSelectNode: (id: string) => void;
  onSelectEdge: (edge: WeightedGraphEdge | null) => void;
}

export function ArchitectureWorkspace({
  archTab,
  showLegacy,
  layerLens,
  showAllSwimlaneEdges,
  focusRelations,
  depth,
  theme,
  swimlaneProjection,
  visibleNodes,
  visibleEdges,
  edgeCounts,
  c4Graph,
  highlightedIds,
  activeSwimlaneSelection,
  summary,
  onChangeArchTab,
  onLoadSystemC4,
  onChangeLayerLens,
  onToggleAllSwimlaneEdges,
  onToggleFocusRelations,
  onChangeDepth,
  onSelectNode,
  onSelectEdge,
}: ArchitectureWorkspaceProps) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100%' }}>
      <div className="subbar">
        {(
          [
            ['swimlanes', 'Swimlanes'],
            ['dsm', 'DSM Matrix'],
            ['c4', 'System C4'],
            ['cards', 'Universal Canvas'],
            ...(showLegacy
              ? ([
                  ['3d', '3D Tiered (Legacy)'],
                  ['cytoscape', 'Cytoscape (Legacy)'],
                  ['g6', 'AntV G6 (Legacy)'],
                ] as Array<[ArchSubTab, string]>)
              : []),
          ] as Array<[ArchSubTab, string]>
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            className={`subtab-btn ${archTab === id ? 'active' : ''}`}
            onClick={() => (id === 'c4' ? onLoadSystemC4() : onChangeArchTab(id))}
          >
            {label}
          </button>
        ))}

        <span style={{ borderLeft: '1px solid var(--border)', height: 18 }} />

        {archTab === 'swimlanes' && (
          <>
            <label style={{ display: 'flex', gap: 5, alignItems: 'center', fontSize: 12, color: 'var(--text-muted)' }}>
              Layers
              <select value={layerLens} onChange={(e) => onChangeLayerLens(e.target.value as LayerLens)}>
                <option value="system">System Stack (UI → API → Domain → DB)</option>
                <option value="tiers">Code Tiers (T6 UI → T0 Contracts)</option>
                <option value="boundary">Monorepo Boundary (Apps → Packages)</option>
              </select>
            </label>
            <label style={{ display: 'flex', gap: 4, alignItems: 'center', fontSize: 12, color: 'var(--text-muted)' }}>
              <input type="checkbox" checked={showAllSwimlaneEdges} onChange={(e) => onToggleAllSwimlaneEdges(e.target.checked)} />
              All edges
            </label>
          </>
        )}

        <label style={{ display: 'flex', gap: 4, alignItems: 'center', fontSize: 12, color: 'var(--text-muted)' }}>
          <input type="checkbox" checked={focusRelations} onChange={(e) => onToggleFocusRelations(e.target.checked)} />
          Focus Drill
        </label>

        <select value={depth} onChange={(e) => onChangeDepth(Number(e.target.value))}>
          <option value={1}>1-hop</option>
          <option value={2}>2-hop</option>
          <option value={3}>3-hop</option>
        </select>

        <span className="badge" style={{ marginLeft: 'auto' }}>
          {archTab === 'swimlanes'
            ? `Lanes: ${swimlaneProjection.lanes.length} · Nodes: ${swimlaneProjection.nodes.length} · Edges: ${swimlaneProjection.edges.length}`
            : `Scope Nodes: ${summary.nodeCount} · Edges: ${summary.edgeCount}`}
        </span>
      </div>

      <div style={{ flex: 1, minHeight: 0 }}>
        {archTab === 'swimlanes' ? (
          <LayeredSwimlaneRenderer
            projection={swimlaneProjection}
            highlightedIds={highlightedIds}
            selectedNodeId={activeSwimlaneSelection}
            showAllEdges={showAllSwimlaneEdges}
            onSelectNode={onSelectNode}
            onSelectEdge={onSelectEdge}
          />
        ) : archTab === 'dsm' ? (
          <DsmMatrixView nodes={visibleNodes} edges={visibleEdges} edgeCounts={edgeCounts} onSelectNode={onSelectNode} />
        ) : archTab === 'c4' ? (
          <ReactFlowCardsRenderer nodes={c4Graph.nodes} edges={c4Graph.edges} highlightedIds={new Set()} onSelectNode={() => {}} />
        ) : archTab === '3d' ? (
          <ThreeDGraphRenderer nodes={visibleNodes} edges={visibleEdges} highlightedIds={highlightedIds} theme={theme} onSelectNode={onSelectNode} />
        ) : archTab === 'cards' ? (
          <ReactFlowCardsRenderer nodes={visibleNodes} edges={visibleEdges} highlightedIds={highlightedIds} onSelectNode={onSelectNode} />
        ) : archTab === 'cytoscape' ? (
          <CytoscapeRenderer nodes={visibleNodes} edges={visibleEdges} highlightedIds={highlightedIds} theme={theme} onSelectNode={onSelectNode} />
        ) : (
          <G6Renderer nodes={visibleNodes} edges={visibleEdges} highlightedIds={highlightedIds} theme={theme} onSelectNode={onSelectNode} />
        )}
      </div>
    </div>
  );
}
