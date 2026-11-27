import { lazy, Suspense, useState } from 'react';
import {
  classifyFileTier,
  type CodeGraphDocument,
  type GraphEdge,
  type GraphNode,
  type ImpactQueryResult,
  type ShortestPathResult,
  type WeightedGraphEdge,
} from '@intuitui-labs/placid/browser';

const SourceViewer = lazy(() => import('./SourceViewer').then((m) => ({ default: m.SourceViewer })));

type InspectorTab = 'code' | 'relations' | 'path';

interface FolderSummary {
  folderPath: string;
  files: GraphNode[];
  incomingPackages: Array<{ pkg: string; count: number }>;
  outgoingPackages: Array<{ pkg: string; count: number }>;
}

interface InspectorPanelProps {
  doc: CodeGraphDocument;
  filteredEdgeCount: number;
  selectedNodeId: string | null;
  selectedNode: GraphNode | null;
  selectedFolderPath: string | null;
  folderSummary: FolderSummary | null;
  selectedEdge: WeightedGraphEdge | null;
  targetSymbol?: string;
  theme: 'light' | 'dark';
  allNodeIds: string[];
  navHistory: string[];
  impact: ImpactQueryResult | null;
  directRelations: { incoming: GraphEdge[]; outgoing: GraphEdge[] };
  pathFrom: string;
  pathTo: string;
  pathResult: ShortestPathResult | null;
  showSourceInInspector: boolean;
  onSetPathFrom: (id: string) => void;
  onSetPathTo: (id: string) => void;
  onSelectNode: (id: string, sym?: string) => void;
  onBack: () => void;
  onClear: () => void;
  onClearFolder: () => void;
  onClearEdge: () => void;
  onExpandCode: () => void;
  onInspectDependency: (pkgName: string) => void;
  onSavedSync: () => void;
}

export function InspectorPanel(props: InspectorPanelProps) {
  const [tab, setTab] = useState<InspectorTab>('code');

  return (
    <aside className="inspector" style={{ width: '100%', height: '100%' }}>
      <div>
        <span className="badge">Target: {props.doc.target_id}</span>{' '}
        <span className="badge">Nodes: {props.doc.nodes?.length ?? 0}</span>{' '}
        <span className="badge">Edges: {props.filteredEdgeCount}</span>
      </div>

      {props.selectedEdge && (
        <div style={{ border: '1px solid var(--accent)', borderRadius: 6, padding: 8, fontSize: 12, background: 'var(--accent-bg)' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <strong>Directed Edge Properties</strong>
            <button type="button" className="badge" style={{ cursor: 'pointer' }} onClick={props.onClearEdge}>
              ×
            </button>
          </div>
          <div style={{ marginTop: 4 }}>
            <strong>{props.selectedEdge.from}</strong> → <strong>{props.selectedEdge.to}</strong>
          </div>
          <div style={{ marginTop: 4, display: 'flex', gap: 4, flexWrap: 'wrap' }}>
            <span className="badge">weight: ×{props.selectedEdge.weight}</span>
            <span className="badge">{props.selectedEdge.relation}</span>
            <span className="badge">{props.selectedEdge.layer}</span>
            <span className="badge">{props.selectedEdge.source}</span>
            <span className="badge">{props.selectedEdge.confidence}</span>
            {props.selectedEdge.upward && <span className="badge" style={{ color: '#e11d48' }}>upward</span>}
            {props.selectedEdge.circular && <span className="badge" style={{ color: '#e11d48' }}>circular</span>}
            {props.selectedEdge.rule_violation && (
              <span className="badge" style={{ color: '#e11d48' }}>rule: {props.selectedEdge.rule_violation}</span>
            )}
          </div>
          {props.selectedEdge.underlyingEdges && props.selectedEdge.underlyingEdges.length > 0 && (
            <ul className="list" style={{ marginTop: 6, maxHeight: 140, overflowY: 'auto' }}>
              {props.selectedEdge.underlyingEdges.map((ue) => (
                <li key={ue.id} className="clickable" onClick={() => props.onSelectNode(ue.from)}>
                  {ue.from} → {ue.to}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      <div style={{ display: 'flex', gap: 6, borderBottom: '1px solid var(--border)', paddingBottom: 8 }}>
        {(['code', 'relations', 'path'] as InspectorTab[]).map((t) => (
          <button
            key={t}
            type="button"
            className="badge"
            style={{
              cursor: 'pointer',
              fontWeight: tab === t ? 700 : 400,
              borderColor: tab === t ? 'var(--accent)' : 'var(--border)',
            }}
            onClick={() => setTab(t)}
          >
            {t === 'code'
              ? 'Code'
              : t === 'relations'
                ? `Relations (${props.directRelations.incoming.length + props.directRelations.outgoing.length})`
                : 'Path Finder'}
          </button>
        ))}
        {props.navHistory.length > 0 && (
          <button type="button" className="badge" style={{ cursor: 'pointer', marginLeft: 'auto' }} onClick={props.onBack}>
            ← Back
          </button>
        )}
        {props.selectedNodeId && (
          <button type="button" className="badge" style={{ cursor: 'pointer' }} onClick={props.onClear}>
            Clear
          </button>
        )}
      </div>

      {tab === 'path' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8, fontSize: 12 }}>
          <strong>Path Finder (A → B)</strong>
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            <button
              type="button"
              className="badge"
              style={{ cursor: 'pointer' }}
              disabled={!props.selectedNodeId}
              onClick={() => props.selectedNodeId && props.onSetPathFrom(props.selectedNodeId)}
            >
              Set From
            </button>
            <button
              type="button"
              className="badge"
              style={{ cursor: 'pointer' }}
              disabled={!props.selectedNodeId}
              onClick={() => props.selectedNodeId && props.onSetPathTo(props.selectedNodeId)}
            >
              Set To
            </button>
            {(props.pathFrom || props.pathTo) && (
              <button
                type="button"
                className="badge"
                style={{ cursor: 'pointer' }}
                onClick={() => {
                  props.onSetPathFrom('');
                  props.onSetPathTo('');
                }}
              >
                Clear Path
              </button>
            )}
          </div>
          {props.pathFrom && <div>From: {props.pathFrom}</div>}
          {props.pathTo && <div>To: {props.pathTo}</div>}
          {props.pathResult &&
            (props.pathResult.found ? (
              <>
                <span className="badge">Path: {props.pathResult.edges.length} hops</span>
                <ul className="list">
                  {props.pathResult.nodes.map((n) => (
                    <li key={n.id} className="clickable" onClick={() => props.onSelectNode(n.id)}>
                      {n.id}
                    </li>
                  ))}
                </ul>
              </>
            ) : (
              <span style={{ color: '#e11d48' }}>No directed path found.</span>
            ))}
        </div>
      )}

      {tab === 'code' &&
        (props.selectedNodeId ? (
          <>
            <div style={{ fontSize: 12, display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap' }}>
              <span>
                <strong>Selected:</strong> {props.selectedNodeId}
              </span>
              <span className="badge">
                Tier: {classifyFileTier(props.selectedNode?.path ?? props.selectedNodeId)}
              </span>
              <button
                type="button"
                className="badge"
                style={{ cursor: 'pointer' }}
                onClick={() => void navigator.clipboard?.writeText(props.selectedNode?.path ?? props.selectedNodeId!)}
              >
                Copy Path
              </button>
            </div>
            {props.showSourceInInspector && (props.selectedNode?.path || props.selectedNode?.kind === 'file') && (
              <Suspense fallback={<div style={{ fontSize: 12 }}>Loading editor...</div>}>
                <SourceViewer
                  filePath={props.selectedNode?.path ?? props.selectedNodeId}
                  highlightLine={props.selectedNode?.line}
                  targetSymbol={props.targetSymbol}
                  theme={props.theme}
                  allNodeIds={props.allNodeIds}
                  onToggleExpand={props.onExpandCode}
                  onNavigateFile={(targetFileId, sym) => props.onSelectNode(targetFileId, sym)}
                  onInspectDependency={props.onInspectDependency}
                  onSavedSync={props.onSavedSync}
                />
              </Suspense>
            )}
          </>
        ) : props.folderSummary ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10, fontSize: 12 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
              <strong>📁 {props.folderSummary.folderPath}</strong>
              <div style={{ display: 'flex', gap: 4 }}>
                <button
                  type="button"
                  className="badge"
                  style={{ cursor: 'pointer' }}
                  onClick={() => void navigator.clipboard?.writeText(props.folderSummary!.folderPath)}
                >
                  Copy Path
                </button>
                <button type="button" className="badge" style={{ cursor: 'pointer' }} onClick={props.onClearFolder}>
                  ×
                </button>
              </div>
            </div>
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
              <span className="badge">{props.folderSummary.files.length} files</span>
              <span className="badge">In: {props.folderSummary.incomingPackages.length} pkgs</span>
              <span className="badge">Out: {props.folderSummary.outgoingPackages.length} pkgs</span>
            </div>
            {props.folderSummary.outgoingPackages.length > 0 && (
              <div>
                <strong>Outgoing Package Imports</strong>
                <ul className="list" style={{ marginTop: 4, maxHeight: 140, overflowY: 'auto' }}>
                  {props.folderSummary.outgoingPackages.map((p) => (
                    <li key={p.pkg}>
                      → {p.pkg} <span className="badge">×{p.count}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
            {props.folderSummary.incomingPackages.length > 0 && (
              <div>
                <strong>Incoming Package Dependents</strong>
                <ul className="list" style={{ marginTop: 4, maxHeight: 140, overflowY: 'auto' }}>
                  {props.folderSummary.incomingPackages.map((p) => (
                    <li key={p.pkg}>
                      ← {p.pkg} <span className="badge">×{p.count}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
            <div>
              <strong>Files in Folder (click to open code)</strong>
              <ul className="list" style={{ marginTop: 4, maxHeight: 240, overflowY: 'auto' }}>
                {props.folderSummary.files.slice(0, 60).map((f) => (
                  <li key={f.id} className="clickable" onClick={() => props.onSelectNode(f.id)}>
                    📄 {f.path ?? f.id}
                  </li>
                ))}
              </ul>
            </div>
          </div>
        ) : (
          <p style={{ fontSize: 12, color: 'var(--text-muted)' }}>
            Use <strong>Ctrl+K</strong> to search, click <strong>Package / Module</strong> nodes to sync folders &amp;
            inspect relations, or select any file in <strong>Codebase Folders</strong>.
          </p>
        ))}

      {tab === 'relations' &&
        (props.selectedNodeId && props.impact ? (
          <>
            <div>
              <strong>Direct Incoming ({props.directRelations.incoming.length})</strong>
              <ul className="list" style={{ marginTop: 6 }}>
                {props.directRelations.incoming.slice(0, 25).map((e) => (
                  <li key={e.id} className="clickable" onClick={() => props.onSelectNode(e.from)}>
                    <div>{e.from}</div>
                    <span className="badge">{e.relation}</span> <span className="badge">{e.source}</span>{' '}
                    <span className="badge">{e.confidence}</span>
                  </li>
                ))}
              </ul>
            </div>
            <div>
              <strong>Direct Outgoing ({props.directRelations.outgoing.length})</strong>
              <ul className="list" style={{ marginTop: 6 }}>
                {props.directRelations.outgoing.slice(0, 25).map((e) => (
                  <li key={e.id} className="clickable" onClick={() => props.onSelectNode(e.to)}>
                    <div>{e.to}</div>
                    <span className="badge">{e.relation}</span> <span className="badge">{e.source}</span>{' '}
                    <span className="badge">{e.confidence}</span>
                  </li>
                ))}
              </ul>
            </div>
          </>
        ) : (
          <p style={{ fontSize: 12, color: 'var(--text-muted)' }}>Select a node to inspect its incoming &amp; outgoing relations.</p>
        ))}
    </aside>
  );
}
