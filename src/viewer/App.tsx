import { lazy, Suspense, useCallback, useEffect, useMemo, useState } from 'react';
import { Group, Panel, Separator } from 'react-resizable-panels';
import {
  findShortestPath,
  GraphLayer,
  projectGraphAtLevel,
  projectLayeredSwimlanes,
  queryBlastRadius,
  queryWorkspaceSummary,
  type CodeGraphDocument,
  type DrillScope,
  type GraphEdge,
  type GraphNode,
  type LayerLens,
  type WeightedGraphEdge,
} from '@intuitui-labs/placid/browser';
import { FolderTree } from './components/FolderTree';
import { InspectorPanel } from './components/InspectorPanel';
import { Toolbar } from './components/Toolbar';
import { WorkspaceRail, type WorkspaceId } from './components/WorkspaceRail';
import { ArchitectureWorkspace, type ArchSubTab } from './workspaces/ArchitectureWorkspace';
import type { HealthSubTab } from './workspaces/HealthWorkspace';

const SourceViewer = lazy(() => import('./components/SourceViewer').then((m) => ({ default: m.SourceViewer })));
const DepsCapabilityView = lazy(() =>
  import('./renderers/DepsCapabilityView').then((m) => ({ default: m.DepsCapabilityView }))
);
const SparnaturalPanel = lazy(() =>
  import('./renderers/SparnaturalPanel').then((m) => ({ default: m.SparnaturalPanel }))
);
const MetaAtlasPanel = lazy(() =>
  import('./renderers/MetaAtlasPanel').then((m) => ({ default: m.MetaAtlasPanel }))
);
const CatalogWorkspace = lazy(() =>
  import('./components/CatalogWorkspace').then((m) => ({ default: m.CatalogWorkspace }))
);
const HealthWorkspace = lazy(() =>
  import('./workspaces/HealthWorkspace').then((m) => ({ default: m.HealthWorkspace }))
);
const PerspectivesApp = lazy(() =>
  import('../perspectives/App').then((m) => ({ default: m.App }))
);

const ALL_LAYERS = new Set<GraphLayer>([
  GraphLayer.import,
  GraphLayer.symbol,
  GraphLayer.dataflow,
  GraphLayer.controlflow,
  GraphLayer.semantic,
]);

const EMPTY_DOC: CodeGraphDocument = {
  schema_version: '1.0.0',
  generated_at: new Date().toISOString(),
  target_id: 'full',
  nodes: [],
  edges: [],
};

function pkgOf(id: string): string {
  const parts = id.replace(/\\/g, '/').split('/').filter(Boolean);
  return (parts[0] === 'packages' || parts[0] === 'apps') && parts[1] ? `${parts[0]}/${parts[1]}` : 'root';
}

export function App() {
  const [theme, setTheme] = useState<'light' | 'dark'>('light');
  const [showLegacy, setShowLegacy] = useState<boolean>(false);
  const [doc, setDoc] = useState<CodeGraphDocument>(EMPTY_DOC);
  const [c4Graph, setC4Graph] = useState<{ nodes: GraphNode[]; edges: GraphEdge[] }>({ nodes: [], edges: [] });
  const [workspace, setWorkspace] = useState<WorkspaceId>('atlas');
  const [activePack, setActivePack] = useState<string>('business-erp');
  const [availablePacks, setAvailablePacks] = useState<string[]>(['business-erp', 'sdlc', 'placid']);
  const [codePacks, setCodePacks] = useState<Set<string>>(() => new Set(['placid']));
  const [staleCount, setStaleCount] = useState<number>(0);
  const [archTab, setArchTab] = useState<ArchSubTab>('swimlanes');
  const [healthTab, setHealthTab] = useState<HealthSubTab>('violations');
  const [layerLens, setLayerLens] = useState<LayerLens>('system');
  const [appFilter, setAppFilter] = useState<string>('all');
  const [drillScope, setDrillScope] = useState<DrillScope>({ level: 'packages' });
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);
  const [selectedFolderPath, setSelectedFolderPath] = useState<string | null>(null);
  const [selectedEdge, setSelectedEdge] = useState<WeightedGraphEdge | null>(null);
  const [focusRelations, setFocusRelations] = useState<boolean>(true);
  const [depth, setDepth] = useState<number>(2);
  const [statusMsg, setStatusMsg] = useState<string>('Ready');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [shaclResult, setShaclResult] = useState<{ conforms: boolean; rawOutput: string } | null>(null);
  const [depsFilter, setDepsFilter] = useState<string>('');
  const [navHistory, setNavHistory] = useState<string[]>([]);
  const [targetSymbol, setTargetSymbol] = useState<string | undefined>(undefined);
  const [pathFrom, setPathFrom] = useState<string>('');
  const [pathTo, setPathTo] = useState<string>('');
  const [showLeft, setShowLeft] = useState<boolean>(true);
  const [showRight, setShowRight] = useState<boolean>(true);
  const [showAllSwimlaneEdges, setShowAllSwimlaneEdges] = useState<boolean>(false);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
  }, [theme]);

  const loadGraph = useCallback(async () => {
    setIsLoading(true);
    setErrorMsg(null);
    setStatusMsg('Loading monorepo graph...');
    try {
      const res = await fetch('/api/graph/full');
      if (res.ok) {
        const data = (await res.json()) as CodeGraphDocument;
        setDoc(data);
        setSelectedNodeId(null);
        setSelectedFolderPath(null);
        setDrillScope({ level: 'packages' });
        setStatusMsg(`${data.nodes?.length ?? 0} nodes · ${data.edges?.length ?? 0} edges`);
      } else {
        let detail = `HTTP ${res.status}`;
        try {
          const errBody = (await res.json()) as { error?: string };
          if (errBody.error) detail = errBody.error;
        } catch {
          // ignore
        }
        setDoc(EMPTY_DOC);
        setErrorMsg(detail);
        setStatusMsg('No cached graph. Click Re-Extract.');
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      setDoc(EMPTY_DOC);
      setErrorMsg(`Failed to load graph: ${msg}`);
      setStatusMsg(`Load error: ${msg}`);
    } finally {
      setIsLoading(false);
    }
  }, []);

  const isCodePack = codePacks.has(activePack) || activePack === 'placid';
  const isCodeWorkspace =
    workspace === 'architecture' || workspace === 'code' || workspace === 'deps' || workspace === 'health';

  useEffect(() => {
    if (isCodePack && isCodeWorkspace && (doc.nodes?.length ?? 0) === 0) {
      void loadGraph();
    } else if (!isCodePack) {
      setIsLoading(false);
    }
  }, [isCodePack, isCodeWorkspace, doc.nodes?.length, loadGraph]);

  const refreshPackList = useCallback(async () => {
    try {
      const res = await fetch('/api/engine/packs');
      if (res.ok) {
        const data = (await res.json()) as { activePack?: string; available?: string[]; codePacks?: string[] };
        if (data.available?.length) setAvailablePacks(data.available);
        if (data.codePacks?.length) setCodePacks(new Set(data.codePacks));
        if (data.activePack) setActivePack(data.activePack);
      }
    } catch {
      // Engine offline in standalone Vite preview
    }
  }, []);

  useEffect(() => {
    void refreshPackList();
  }, [refreshPackList]);

  const handleChangePack = useCallback(
    async (packId: string) => {
      setActivePack(packId);
      setStatusMsg(`Activating domain pack "${packId}"...`);
      try {
        const res = await fetch(`/api/engine/packs/${encodeURIComponent(packId)}/activate`, { method: 'POST' });
        if (res.ok) {
          const snap = (await res.json()) as { staleness?: unknown[]; manifest?: { pack_kind?: string } };
          setStaleCount(snap.staleness?.length ?? 0);
          if (snap.manifest?.pack_kind === 'codebase') {
            setCodePacks((prev) => new Set(prev).add(packId));
          } else if (isCodeWorkspace && packId !== 'placid') {
            setWorkspace('atlas');
          }
          setStatusMsg(`Active Pack: ${packId}`);
        }
        void refreshPackList();
      } catch {
        setStatusMsg(`Switched pack selection to ${packId} (engine offline)`);
      }
    },
    [isCodeWorkspace, refreshPackList]
  );

  const loadSystemC4 = useCallback(async () => {
    setArchTab('c4');
    if (c4Graph.nodes.length > 0) return;
    setStatusMsg('Exporting LikeC4 system model...');
    const res = await fetch('/api/system-c4');
    if (res.ok) {
      const data = (await res.json()) as { nodes: GraphNode[]; edges: GraphEdge[] };
      setC4Graph(data);
      setStatusMsg(`LikeC4 C4: ${data.nodes.length} elements · ${data.edges.length} hops`);
    }
  }, [c4Graph.nodes.length]);

  const handleExtract = async () => {
    setIsLoading(true);
    setErrorMsg(null);
    setStatusMsg('Re-extracting full monorepo...');
    try {
      const res = await fetch('/api/extract?target=full', { method: 'POST' });
      const data = (await res.json()) as { doc?: CodeGraphDocument; error?: string };
      if (res.ok && data.doc) {
        setDoc(data.doc);
        setSelectedNodeId(null);
        setSelectedFolderPath(null);
        setDrillScope({ level: 'packages' });
        setStatusMsg(`Extracted ${data.doc.nodes?.length ?? 0} nodes · ${data.doc.edges?.length ?? 0} edges`);
      } else {
        const msg = data.error ?? `HTTP ${res.status}`;
        setErrorMsg(`Extraction error: ${msg}`);
        setStatusMsg(`Extraction error: ${msg}`);
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      setErrorMsg(`Extraction error: ${msg}`);
      setStatusMsg(`Extraction error: ${msg}`);
    } finally {
      setIsLoading(false);
    }
  };

  const handleValidateShacl = async () => {
    setWorkspace('health');
    setHealthTab('shacl');
    setStatusMsg('Running pySHACL validation...');
    const res = await fetch('/api/validate-shacl/full', { method: 'POST' });
    const data = (await res.json()) as { conforms: boolean; rawOutput: string };
    setShaclResult(data);
    setStatusMsg(data.conforms ? 'SHACL Conforms: True' : 'SHACL Validation reported issues');
  };

  const selectNodeWithHistory = useCallback(
    (nextId: string, sym?: string) => {
      if (selectedNodeId && selectedNodeId !== nextId) {
        setNavHistory((prev) => [...prev.slice(-19), selectedNodeId]);
      }
      setTargetSymbol(sym);
      setSelectedNodeId(nextId);
      setSelectedFolderPath(null);
    },
    [selectedNodeId]
  );

  const allNodeIds = useMemo(() => (doc.nodes ?? []).map((n) => n.id), [doc.nodes]);
  const summary = useMemo(() => queryWorkspaceSummary(doc, appFilter), [doc, appFilter]);
  const impact = useMemo(() => (selectedNodeId ? queryBlastRadius(doc, selectedNodeId, { maxDepth: depth }) : null), [doc, selectedNodeId, depth]);
  const pathResult = useMemo(() => (pathFrom && pathTo ? findShortestPath(doc, pathFrom, pathTo) : null), [doc, pathFrom, pathTo]);

  const highlightedIds = useMemo(() => {
    const ids = new Set<string>();
    if (pathResult?.found) {
      for (const n of pathResult.nodes) ids.add(n.id);
      return ids;
    }
    if (selectedFolderPath) {
      ids.add(`pkg:${selectedFolderPath}`);
      ids.add(`mod:${selectedFolderPath}`);
    }
    if (!selectedNodeId || !impact) return ids;
    ids.add(selectedNodeId);
    for (const n of impact.upstream) ids.add(n.id);
    for (const n of impact.downstream) ids.add(n.id);
    return ids;
  }, [selectedNodeId, selectedFolderPath, impact, pathResult]);

  const rollup = useMemo(() => projectGraphAtLevel(doc, drillScope, ALL_LAYERS), [doc, drillScope]);
  const availableApps = useMemo(() => {
    const apps = new Set<string>();
    const fallbackGroups = new Set<string>();
    for (const n of doc.nodes ?? []) {
      const p = (n.path ?? n.id).replace(/\\/g, '/').replace(/^\.\//, '');
      if (p.startsWith('apps/')) {
        const seg = p.split('/').slice(0, 2).join('/');
        if (seg) apps.add(seg);
      } else if (n.kind === 'file') {
        const parts = p.split('/').filter(Boolean);
        if (parts[0] === 'src' && parts.length >= 3) {
          fallbackGroups.add(`src/${parts[1]}`);
        } else if (parts.length >= 2) {
          fallbackGroups.add(parts[0]!);
        }
      }
    }
    return Array.from(apps.size > 0 ? apps : fallbackGroups).sort();
  }, [doc.nodes]);

  const swimlaneProjection = useMemo(
    () => projectLayeredSwimlanes(doc, { lens: layerLens, appFilter, focusNodeId: focusRelations ? selectedNodeId : null, maxDepth: depth, activeLayers: ALL_LAYERS }),
    [doc, layerLens, appFilter, focusRelations, selectedNodeId, depth]
  );

  const visibleNodes = useMemo(() => {
    if (pathResult?.found) return pathResult.nodes;
    if (focusRelations && selectedNodeId && impact) return (doc.nodes ?? []).filter((n) => highlightedIds.has(n.id)).slice(0, 200);
    return rollup.nodes;
  }, [doc.nodes, focusRelations, selectedNodeId, impact, highlightedIds, rollup.nodes, pathResult]);

  const visibleEdges = useMemo(() => {
    if (pathResult?.found) return pathResult.edges;
    if (focusRelations && selectedNodeId && impact) return impact.edges;
    return rollup.edges;
  }, [focusRelations, selectedNodeId, impact, rollup.edges, pathResult]);

  const handleGraphNodeSelect = useCallback(
    (nodeId: string) => {
      if (nodeId.startsWith('pkg:')) {
        const folder = nodeId.slice(4);
        setSelectedNodeId(null);
        setSelectedFolderPath(folder);
        setDrillScope({ level: 'modules', packageName: folder });
        if (folder !== 'root') setShowLeft(true);
        return;
      }
      if (nodeId.startsWith('mod:')) {
        const modPath = nodeId.slice(4);
        setSelectedNodeId(null);
        setSelectedFolderPath(modPath);
        setDrillScope((prev) => ({ level: 'files', packageName: prev.packageName, modulePath: modPath }));
        setShowLeft(true);
        return;
      }
      selectNodeWithHistory(nodeId);
    },
    [selectNodeWithHistory]
  );

  const folderSummary = useMemo(() => {
    if (!selectedFolderPath) return null;
    const prefix = `${selectedFolderPath}/`;
    const files = (doc.nodes ?? []).filter((n) => n.kind === 'file' && (n.path ?? n.id).replace(/\\/g, '/').startsWith(prefix));
    const inMap = new Map<string, number>();
    const outMap = new Map<string, number>();
    for (const e of doc.edges ?? []) {
      const fromIn = e.from.startsWith(prefix);
      const toIn = e.to.startsWith(prefix);
      if (fromIn && !toIn) outMap.set(pkgOf(e.to), (outMap.get(pkgOf(e.to)) ?? 0) + 1);
      else if (!fromIn && toIn) inMap.set(pkgOf(e.from), (inMap.get(pkgOf(e.from)) ?? 0) + 1);
    }
    return {
      folderPath: selectedFolderPath,
      files,
      incomingPackages: Array.from(inMap.entries()).map(([pkg, count]) => ({ pkg, count })).sort((a, b) => b.count - a.count),
      outgoingPackages: Array.from(outMap.entries()).map(([pkg, count]) => ({ pkg, count })).sort((a, b) => b.count - a.count),
    };
  }, [selectedFolderPath, doc.nodes, doc.edges]);

  const directRelations = useMemo(
    () =>
      selectedNodeId
        ? { incoming: (doc.edges ?? []).filter((e) => e.to === selectedNodeId), outgoing: (doc.edges ?? []).filter((e) => e.from === selectedNodeId) }
        : { incoming: [], outgoing: [] },
    [selectedNodeId, doc.edges]
  );

  const selectedNode = useMemo(() => (doc.nodes ?? []).find((n) => n.id === selectedNodeId) ?? null, [doc.nodes, selectedNodeId]);
  const activeSwimlaneSelection = selectedNodeId ?? (selectedFolderPath ? `pkg:${selectedFolderPath}` : null);

  return (
    <div className="layout">
      <Toolbar
        theme={theme}
        onToggleTheme={() => setTheme((t) => (t === 'light' ? 'dark' : 'light'))}
        showLegacy={showLegacy}
        onToggleLegacy={() =>
          setShowLegacy((v) => {
            const next = !v;
            if (!next && (archTab === '3d' || archTab === 'cytoscape' || archTab === 'g6')) setArchTab('swimlanes');
            return next;
          })
        }
        isCodePack={isCodePack}
        showCodeControls={isCodeWorkspace}
        showLeft={showLeft}
        onToggleLeft={() => setShowLeft((v) => !v)}
        showRight={showRight}
        onToggleRight={() => setShowRight((v) => !v)}
        nodes={doc.nodes ?? []}
        onSearchSelect={(id) => selectNodeWithHistory(id)}
        appFilter={appFilter}
        onChangeAppFilter={(app) => {
          setAppFilter(app);
          setSelectedNodeId(null);
          setSelectedFolderPath(null);
          setSelectedEdge(null);
        }}
        availableApps={availableApps}
        activePack={activePack}
        availablePacks={availablePacks}
        onChangePack={(p) => void handleChangePack(p)}
        staleCount={staleCount}
        onExtract={() => void handleExtract()}
        statusMsg={statusMsg}
      />

      {isLoading && (
        <div role="status" style={{ padding: '4px 12px', fontSize: 12, background: 'var(--surface-2)', borderBottom: '1px solid var(--border)', color: 'var(--text-muted)' }}>
          {statusMsg}
        </div>
      )}
      {errorMsg && (
        <div role="alert" style={{ padding: '6px 12px', fontSize: 12, background: '#fee2e2', color: '#991b1b', borderBottom: '1px solid #fecaca', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <span>{errorMsg}</span>
          <button type="button" onClick={() => setErrorMsg(null)} style={{ background: 'transparent', border: 'none', color: '#991b1b', cursor: 'pointer', fontWeight: 600 }}>
            Dismiss
          </button>
        </div>
      )}

      <main className="workspace">
        <WorkspaceRail active={workspace} onChange={setWorkspace} isCodePack={isCodePack} healthAlertCount={summary.cycleCount + summary.violationCount} staleCount={staleCount} />

        <Group orientation="horizontal" style={{ flex: 1, minWidth: 0, height: '100%' }}>
          {isCodePack && isCodeWorkspace && showLeft && (
            <>
              <Panel id="folders-pane" defaultSize="18%" minSize="12%" maxSize="36%" collapsible>
                <FolderTree
                  nodes={doc.nodes ?? []}
                  selectedNodeId={selectedNodeId}
                  selectedFolderPath={selectedFolderPath}
                  onSelectNode={(id) => selectNodeWithHistory(id)}
                  onSelectFolder={(fp) => {
                    setSelectedNodeId(null);
                    setSelectedFolderPath(fp);
                  }}
                />
              </Panel>
              <Separator className="resizer" />
            </>
          )}

          <Panel id="main-pane" minSize="30%">
            <div style={{ flex: 1, height: '100%', minHeight: 0, minWidth: 0, overflow: 'hidden', display: 'flex', flexDirection: 'column' }}>
              <Suspense fallback={<div style={{ padding: 20, fontSize: 13 }}>Loading workspace...</div>}>
                {workspace === 'atlas' && (
                  <MetaAtlasPanel packId={activePack} showLegacy={showLegacy} onStaleCountChange={setStaleCount} onStatus={setStatusMsg} />
                )}

                {workspace === 'catalog' && (
                  <CatalogWorkspace packId={activePack} onNavigateWorkspace={(ws) => setWorkspace(ws)} onChangePack={(p) => void handleChangePack(p)} />
                )}

                {workspace === 'architecture' && (
                  <ArchitectureWorkspace
                    archTab={archTab}
                    showLegacy={showLegacy}
                    layerLens={layerLens}
                    showAllSwimlaneEdges={showAllSwimlaneEdges}
                    focusRelations={focusRelations}
                    depth={depth}
                    theme={theme}
                    swimlaneProjection={swimlaneProjection}
                    visibleNodes={visibleNodes}
                    visibleEdges={visibleEdges}
                    edgeCounts={rollup.edgeCounts}
                    c4Graph={c4Graph}
                    highlightedIds={highlightedIds}
                    activeSwimlaneSelection={activeSwimlaneSelection}
                    summary={summary}
                    onChangeArchTab={setArchTab}
                    onLoadSystemC4={() => void loadSystemC4()}
                    onChangeLayerLens={setLayerLens}
                    onToggleAllSwimlaneEdges={setShowAllSwimlaneEdges}
                    onToggleFocusRelations={setFocusRelations}
                    onChangeDepth={setDepth}
                    onSelectNode={handleGraphNodeSelect}
                    onSelectEdge={setSelectedEdge}
                  />
                )}

                {workspace === 'code' &&
                  (selectedNodeId ? (
                    <div style={{ padding: 12, height: '100%' }}>
                      <SourceViewer
                        filePath={selectedNode?.path ?? selectedNodeId}
                        highlightLine={selectedNode?.line}
                        targetSymbol={targetSymbol}
                        theme={theme}
                        isExpanded
                        allNodeIds={allNodeIds}
                        onToggleExpand={() => setWorkspace('architecture')}
                        onNavigateFile={(id, sym) => selectNodeWithHistory(id, sym)}
                        onInspectDependency={(pkg) => {
                          setDepsFilter(pkg);
                          setWorkspace('deps');
                        }}
                        onSavedSync={() => void handleExtract()}
                      />
                    </div>
                  ) : (
                    <p style={{ padding: 16, color: 'var(--text-muted)' }}>
                      Select any file in Codebase Folders or press Ctrl+K to open it in the Code Workspace.
                    </p>
                  ))}

                {workspace === 'deps' && (
                  <DepsCapabilityView
                    initialFilter={depsFilter}
                    onSelectConsumerFile={(id) => {
                      selectNodeWithHistory(id);
                      setWorkspace('code');
                    }}
                  />
                )}

                {workspace === 'sparql' && <SparnaturalPanel />}

                {workspace === 'perspectives' && (
                  <div style={{ height: '100%', overflow: 'auto' }}>
                    <PerspectivesApp embedded />
                  </div>
                )}

                {workspace === 'health' && (
                  <HealthWorkspace
                    doc={doc}
                    healthTab={healthTab}
                    shaclResult={shaclResult}
                    onChangeHealthTab={setHealthTab}
                    onRunShacl={() => void handleValidateShacl()}
                    onSelectFile={(id) => {
                      selectNodeWithHistory(id);
                      setWorkspace('code');
                    }}
                  />
                )}
              </Suspense>
            </div>
          </Panel>

          {isCodePack && isCodeWorkspace && showRight && (
            <>
              <Separator className="resizer" />
              <Panel id="inspector-pane" defaultSize="30%" minSize="18%" maxSize="55%" collapsible>
                <InspectorPanel
                  doc={doc}
                  filteredEdgeCount={summary.edgeCount}
                  selectedNodeId={selectedNodeId}
                  selectedNode={selectedNode}
                  selectedFolderPath={selectedFolderPath}
                  folderSummary={folderSummary}
                  selectedEdge={selectedEdge}
                  targetSymbol={targetSymbol}
                  theme={theme}
                  allNodeIds={allNodeIds}
                  navHistory={navHistory}
                  impact={impact}
                  directRelations={directRelations}
                  pathFrom={pathFrom}
                  pathTo={pathTo}
                  pathResult={pathResult}
                  showSourceInInspector={workspace !== 'code'}
                  onSetPathFrom={setPathFrom}
                  onSetPathTo={setPathTo}
                  onSelectNode={selectNodeWithHistory}
                  onBack={() => {
                    const prevId = navHistory[navHistory.length - 1];
                    setNavHistory((h) => h.slice(0, -1));
                    if (prevId) setSelectedNodeId(prevId);
                  }}
                  onClear={() => setSelectedNodeId(null)}
                  onClearFolder={() => setSelectedFolderPath(null)}
                  onClearEdge={() => setSelectedEdge(null)}
                  onExpandCode={() => setWorkspace('code')}
                  onInspectDependency={(pkg) => {
                    setDepsFilter(pkg);
                    setWorkspace('deps');
                  }}
                  onSavedSync={() => void handleExtract()}
                />
              </Panel>
            </>
          )}
        </Group>
      </main>
    </div>
  );
}
