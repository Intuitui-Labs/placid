import { lazy, Suspense, useCallback, useEffect, useMemo, useState } from 'react';
import { AtlasCanvas, type AtlasCanvasEdge, type AtlasCanvasNode } from '../components/AtlasCanvas';
import { CoExecutionRail, type FrontierSummary } from '../components/CoExecutionRail';
import {
  httpPlacidTransport,
  type ChangeRadarReportView,
  type PlacidTransport,
  type ProjectDashboardPayload,
} from '../transport';
import type { CanvasRippleRole } from '../../canvas-core';
import { CpmScheduleTab } from './meta-atlas/CpmScheduleTab';
import { DynamicsTab } from './meta-atlas/DynamicsTab';
import { EntityInspectorDrawer } from './meta-atlas/EntityInspectorDrawer';
import { ImpactStaleTab } from './meta-atlas/ImpactStaleTab';
import { ProjectOpsTab } from './meta-atlas/ProjectOpsTab';
import { VerifiersTab } from './meta-atlas/VerifiersTab';
import { fmtDuration, type AtlasSnapshot, type FasciaExploreData, type ImpactPreviewState } from './meta-atlas/types';

export type {
  AtlasAtom,
  AtlasHolon,
  AtlasRelator,
  AtlasSimulation,
  AtlasSnapshot,
  AtlasWorkItem,
  CpmTask,
  FasciaExploreData,
  StalenessItem,
  VerificationReceipt,
} from './meta-atlas/types';

const ReactodiaExplorer = lazy(() =>
  import('./ReactodiaExplorer').then((m) => ({ default: m.ReactodiaExplorer }))
);

interface MetaAtlasPanelProps {
  packId: string;
  showLegacy?: boolean;
  onStaleCountChange?: (count: number) => void;
  onStatus?: (msg: string) => void;
  onSelectEntityChange?: (entityId: string | null) => void;
  onOpenRepoFile?: (filePath: string) => void;
  initialSubTab?: 'conceptual' | 'cpm' | 'project' | 'impact' | 'verify' | 'dynamics';
  initialSelectedId?: string | null;
  transport?: PlacidTransport;
}

export function MetaAtlasPanel({
  packId,
  showLegacy = false,
  onStaleCountChange,
  onStatus,
  onSelectEntityChange,
  onOpenRepoFile,
  initialSubTab = 'conceptual',
  initialSelectedId = null,
  transport = httpPlacidTransport,
}: MetaAtlasPanelProps) {
  const [atlas, setAtlas] = useState<AtlasSnapshot | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [subTab, setSubTab] = useState<'conceptual' | 'cpm' | 'project' | 'impact' | 'verify' | 'dynamics'>(initialSubTab);
  const [projectDashboard, setProjectDashboard] = useState<ProjectDashboardPayload | null>(null);
  const [radarReport, setRadarReport] = useState<ChangeRadarReportView | null>(null);
  const [conceptualRenderer, setConceptualRenderer] = useState<'atlas' | 'reactodia'>('atlas');
  const [selectedId, setSelectedId] = useState<string | null>(initialSelectedId);
  const [includeFiles, setIncludeFiles] = useState<boolean>(false);
  const [revision, setRevision] = useState<number>(0);
  const [leadTimeDays, setLeadTimeDays] = useState<number>(5);
  const [demandRate, setDemandRate] = useState<number>(35);
  const [frontier, setFrontier] = useState<FrontierSummary | null>(null);
  const [rippleActive, setRippleActive] = useState<boolean>(false);
  const [fasciaData, setFasciaData] = useState<FasciaExploreData | null>(null);
  const [newTaskTitle, setNewTaskTitle] = useState<string>('');
  const [linkTargetId, setLinkTargetId] = useState<string>('');
  const [linkEdgeType, setLinkEdgeType] = useState<string>('DEPENDS_ON');
  const [watchEnabled, setWatchEnabled] = useState<boolean>(true);
  const [packDiff, setPackDiff] = useState<{
    changed: boolean;
    addedLines: number;
    removedLines: number;
    previewLines: string[];
    manifestPath: string;
  } | null>(null);
  const [previewData, setPreviewData] = useState<ImpactPreviewState | null>(null);
  const [jdmPayload, setJdmPayload] = useState<string>(
    JSON.stringify({ order_total_usd: 1800, combined_discount: 0.25, available_stock: 250, qty: 10 }, null, 2)
  );
  const [jdmResult, setJdmResult] = useState<string | null>(null);

  useEffect(() => {
    if (!showLegacy && conceptualRenderer === 'reactodia') {
      setConceptualRenderer('atlas');
    }
  }, [showLegacy, conceptualRenderer]);

  const loadAtlas = useCallback(async () => {
    try {
      setError(null);
      const [data, fr, proj] = await Promise.all([
        transport.getAtlasSnapshot(packId),
        transport.getFrontier(packId).catch(() => null),
        transport.getProjectDashboard ? transport.getProjectDashboard(packId).catch(() => null) : Promise.resolve(null),
      ]);
      setAtlas(data);
      setProjectDashboard(proj);
      const defaultJdm = data.manifest?.verifiers?.jdm_default_payload;
      if (defaultJdm) {
        setJdmPayload(JSON.stringify(defaultJdm, null, 2));
      }
      onStaleCountChange?.(data.staleness.length);
      if (fr) setFrontier(fr);
      if (transport.getWatchStatus) {
        void transport.getWatchStatus().then((ws) => setWatchEnabled(ws.enabled)).catch(() => {});
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
  }, [packId, onStaleCountChange, transport]);

  useEffect(() => {
    onSelectEntityChange?.(selectedId);
  }, [selectedId, onSelectEntityChange]);

  useEffect(() => {
    setSelectedId(initialSelectedId ?? null);
    setPreviewData(null);
    setFasciaData(null);
    setRippleActive(false);
    setJdmResult(null);
    void loadAtlas();
  }, [loadAtlas, initialSelectedId]);

  useEffect(() => {
    if (!selectedId) {
      setFasciaData(null);
      return;
    }
    let cancelled = false;
    void transport
      .exploreFascia(packId, selectedId, 4)
      .then((data) => {
        if (!cancelled && data) setFasciaData(data);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [packId, selectedId, atlas?.impact_edges.length, transport]);

  useEffect(() => {
    if (!transport.supportsSse || typeof EventSource === 'undefined') return;
    const es = new EventSource(`/api/events/stream?pack=${encodeURIComponent(packId)}`);
    const refresh = () => void loadAtlas();
    for (const evt of [
      'staleness_updated',
      'verification_completed',
      'work_item_updated',
      'agent_claimed',
      'human_gate_waiting',
      'human_gate_resolved',
      'graph_mutated',
      'atom_updated',
      'relator_updated',
      'facet_updated',
      'pack_flushed',
      'pack_bootstrapped',
    ]) {
      es.addEventListener(evt, refresh);
    }
    es.addEventListener('rdf_entity_updated', () => {
      setRevision((r) => r + 1);
      void loadAtlas();
    });
    return () => es.close();
  }, [packId, loadAtlas, transport.supportsSse]);

  const staleMap = useMemo(() => new Map((atlas?.staleness ?? []).map((s) => [s.target_id, s])), [atlas?.staleness]);
  const staleSet = useMemo(() => new Set(staleMap.keys()), [staleMap]);

  const rippleRoles = useMemo(() => {
    const nodeRoles = new Map<string, CanvasRippleRole>();
    if (!rippleActive || !fasciaData) return nodeRoles;
    nodeRoles.set(fasciaData.centerId, 'center');
    for (const u of fasciaData.upstream) nodeRoles.set(u.targetId, 'upstream');
    for (const d of fasciaData.downstream) {
      nodeRoles.set(d.targetId, d.hop === 1 ? 'downstream-h1' : d.hop === 2 ? 'downstream-h2' : 'downstream-h3');
    }
    return nodeRoles;
  }, [rippleActive, fasciaData]);

  const applyRippleToCanvas = useCallback(
    (rawNodes: AtlasCanvasNode[], rawEdges: AtlasCanvasEdge[]) => {
      if (!rippleActive || !fasciaData) return { nodes: rawNodes, edges: rawEdges };
      const nodes = rawNodes.map((n) => ({
        ...n,
        rippleRole: rippleRoles.get(n.id) ?? ('dimmed' as CanvasRippleRole),
      }));
      const edges = rawEdges.map((e) => {
        const upOrDown =
          rippleRoles.has(e.from) && rippleRoles.has(e.to)
            ? rippleRoles.get(e.to) === 'upstream' || rippleRoles.get(e.from) === 'upstream'
              ? ('upstream' as const)
              : ('downstream' as const)
            : ('dimmed' as const);
        return { ...e, rippleHighlight: upOrDown };
      });
      return { nodes, edges };
    },
    [rippleActive, fasciaData, rippleRoles]
  );

  const conceptualCanvas = useMemo(() => {
    if (!atlas) return { nodes: [] as AtlasCanvasNode[], edges: [] as AtlasCanvasEdge[] };
    const visibleHolons = atlas.holons.filter((h) => includeFiles || h.rung_id !== 'file');
    const nodes: AtlasCanvasNode[] = [
      ...visibleHolons.map((h) => ({
        id: h.id,
        label: h.label,
        subtitle: `${h.rung_id}${h.parent_id ? ` · ${h.parent_id}` : ''}`,
        badge: h.category ?? h.rung_id,
        accent: h.category === 'role' ? '#7c3aed' : h.category === 'phase' ? '#0891b2' : '#0284c7',
        stale: staleMap.has(h.id),
      })),
      ...atlas.relators.map((r) => ({
        id: r.id,
        label: r.label,
        subtitle: r.state ?? r.relator_kind,
        badge: 'Relator',
        accent: '#4f46e5',
        stale: staleMap.has(r.id),
      })),
      ...atlas.stocks.map((s) => ({
        id: s.id,
        label: s.label,
        subtitle: `${s.current_value} ${s.unit}`,
        badge: 'Stock',
        accent: '#0d9488',
        stale: staleMap.has(s.id),
      })),
      ...atlas.atoms.map((a) => ({
        id: a.id,
        label: a.id,
        subtitle: a.statement.slice(0, 68),
        badge: `${a.atom_kind} · ${a.ruling_status}`,
        accent: a.atom_kind === 'D' ? '#2563eb' : a.atom_kind === 'P' ? '#9333ea' : '#059669',
        stale: staleMap.has(a.id),
      })),
    ].slice(0, 90);

    const idSet = new Set(nodes.map((n) => n.id));
    const edges: AtlasCanvasEdge[] = [];
    for (const h of visibleHolons) {
      if (h.parent_id && idSet.has(h.parent_id) && idSet.has(h.id)) {
        edges.push({ id: `part:${h.parent_id}->${h.id}`, from: h.parent_id, to: h.id, label: 'PART_OF', color: '#94a3b8' });
      }
    }
    for (const r of atlas.relators) {
      for (const p of r.participant_ids) {
        if (idSet.has(r.id) && idSet.has(p)) {
          edges.push({ id: `rel:${r.id}->${p}`, from: r.id, to: p, label: 'MEDIATES', color: '#6366f1' });
        }
      }
    }
    for (const s of atlas.stocks) {
      if (idSet.has(s.bearer_id) && idSet.has(s.id)) {
        edges.push({ id: `stk:${s.bearer_id}->${s.id}`, from: s.bearer_id, to: s.id, label: 'BEARS', color: '#0d9488' });
      }
    }
    for (const e of atlas.impact_edges) {
      if (idSet.has(e.source_id) && idSet.has(e.target_id)) {
        edges.push({ id: e.id, from: e.source_id, to: e.target_id, label: e.edge_type, color: '#475569' });
      }
    }
    return applyRippleToCanvas(nodes, edges);
  }, [atlas, includeFiles, staleMap, applyRippleToCanvas]);

  const cpmCanvas = useMemo(() => {
    if (!atlas) return { nodes: [] as AtlasCanvasNode[], edges: [] as AtlasCanvasEdge[] };
    const parentIdSet = new Set(atlas.work_items.map((w) => w.parent_node_id).filter((p): p is string => Boolean(p)));
    const leaves = atlas.work_items.filter((w) => !parentIdSet.has(w.node_id) || atlas.work_items.length <= 1);
    const idSet = new Set(leaves.map((w) => w.node_id));
    const nodes: AtlasCanvasNode[] = leaves.map((w) => {
      const cpm = atlas.cpm.tasks[w.node_id];
      return {
        id: w.node_id,
        label: w.title,
        subtitle: cpm ? `${w.status} · ${fmtDuration(cpm.durationMs)} · Float ${fmtDuration(cpm.totalFloatMs)}` : `${w.status} · ${fmtDuration(w.duration_ms)}`,
        badge: w.assigned_role,
        secondaryBadge: w.status === 'awaiting_human' ? 'GATE' : w.status === 'completed' ? 'DONE' : undefined,
        accent: w.status === 'completed' ? '#10b981' : '#0284c7',
        critical: Boolean(cpm?.isCritical),
        stale: staleMap.has(w.node_id),
        running: w.status === 'running',
        ownerMode: w.owner_mode,
        gateMode: w.gate_mode,
        claimedBy: w.claimed_by,
      };
    });
    const edges: AtlasCanvasEdge[] = [];
    for (const w of leaves) {
      for (const dep of w.dependencies) {
        if (idSet.has(dep)) {
          const bothCrit = Boolean(atlas.cpm.tasks[dep]?.isCritical && atlas.cpm.tasks[w.node_id]?.isCritical);
          edges.push({ id: `cpm:${dep}->${w.node_id}`, from: dep, to: w.node_id, critical: bothCrit, animated: bothCrit || w.status === 'running' });
        }
      }
    }
    return applyRippleToCanvas(nodes, edges);
  }, [atlas, staleMap, applyRippleToCanvas]);

  const runBusy = async (label: string, fn: () => Promise<void>) => {
    setBusy(label);
    try {
      await fn();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(null);
    }
  };

  const selectedEntity = useMemo(() => {
    if (!atlas || !selectedId) return null;
    return {
      id: selectedId,
      holon: atlas.holons.find((h) => h.id === selectedId) ?? null,
      workItem: atlas.work_items.find((w) => w.node_id === selectedId) ?? null,
      stale: staleMap.get(selectedId),
      incoming: atlas.impact_edges.filter((e) => e.target_id === selectedId),
      outgoing: atlas.impact_edges.filter((e) => e.source_id === selectedId),
    };
  }, [atlas, selectedId, staleMap]);

  if (error) {
    return (
      <div style={{ padding: 24 }}>
        <div className="badge" style={{ background: '#fee2e2', color: '#991b1b', padding: 12 }}>
          Meta-Atlas spine error ({error}). Ensure Bun server is running (<code>pnpm run dev:bun</code> or <code>pnpm run start</code>).
        </div>
      </div>
    );
  }
  if (!atlas) return <div style={{ padding: 24, fontSize: 13 }}>Loading Meta-Atlas pack "{packId}"...</div>;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100%', overflow: 'hidden' }}>
      <div className="subbar" style={{ gap: 8 }}>
        {(
          [
            ['conceptual', 'Conceptual Graph'],
            ['cpm', `WBS & Critical Path (${atlas.cpm.criticalPathIds.length})`],
            ['project', 'Project Ops (EVM · Gantt · RAID)'],
            ['impact', `Impact & Stale (${atlas.staleness.length})`],
            ['verify', `Verifiers (${atlas.receipts.length})`],
            ['dynamics', 'Layer 8 Dynamics'],
          ] as Array<[typeof subTab, string]>
        ).map(([id, label]) => (
          <button key={id} type="button" className={`subtab-btn ${subTab === id ? 'active' : ''}`} onClick={() => setSubTab(id)}>
            {label}
          </button>
        ))}

        {subTab === 'conceptual' && (
          <>
            {showLegacy && (
              <select value={conceptualRenderer} onChange={(e) => setConceptualRenderer(e.target.value as 'reactodia' | 'atlas')} aria-label="Conceptual Renderer">
                <option value="atlas">Universal Canvas (2026)</option>
                <option value="reactodia">Legacy Explorer (Reactodia)</option>
              </select>
            )}
            {conceptualRenderer === 'atlas' && (atlas.manifest?.pack_kind === 'codebase' || packId === 'placid') && (
              <label style={{ display: 'flex', alignItems: 'center', gap: 5, fontSize: 12, color: 'var(--text-muted)' }}>
                <input type="checkbox" checked={includeFiles} onChange={(e) => setIncludeFiles(e.target.checked)} />
                Include Real Files ({atlas.holons.filter((h) => h.rung_id === 'file').length})
              </label>
            )}
          </>
        )}

        <div style={{ marginLeft: 'auto', display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap' }}>
          {atlas.staleness.length > 0 && (
            <button
              type="button"
              className="badge"
              style={{ background: '#fef3c7', color: '#92400e', cursor: 'pointer', fontWeight: 700 }}
              disabled={Boolean(busy)}
              onClick={() =>
                void runBusy('Re-verifying stale targets...', async () => {
                  const res = await transport.reverifyStale(packId);
                  await loadAtlas();
                  onStatus?.(res.allPassed ? 'All stale targets cleared' : 'Re-verification reported failures');
                })
              }
            >
              ⚡ Re-verify {atlas.staleness.length} Stale
            </button>
          )}
          {transport.toggleWatch && (
            <button
              type="button"
              className="badge"
              style={{ cursor: 'pointer', opacity: watchEnabled ? 1 : 0.7 }}
              onClick={() =>
                void transport.toggleWatch!(!watchEnabled).then((ws) => {
                  setWatchEnabled(ws.enabled);
                  onStatus?.(ws.enabled ? 'Workspace file watcher enabled' : 'Workspace file watcher paused');
                })
              }
            >
              {watchEnabled ? '👁 Watch: On' : '👁 Watch: Off'}
            </button>
          )}
          {transport.syncGitDiff && (
            <button
              type="button"
              className="badge"
              style={{ cursor: 'pointer' }}
              disabled={Boolean(busy)}
              onClick={() =>
                void runBusy('Scanning dirty git files...', async () => {
                  const res = await transport.syncGitDiff!(packId);
                  await loadAtlas();
                  onStatus?.(`Synced ${res.dirtyFiles.length} dirty file(s) -> ${res.matchedEntityIds.length} match(es), ${res.staleCount} stale`);
                })
              }
            >
              ⇄ Sync Git Diff
            </button>
          )}
          {transport.diffPack && (
            <button
              type="button"
              className="badge"
              style={{ cursor: 'pointer' }}
              disabled={Boolean(busy)}
              onClick={() => void runBusy(`Diffing ${packId} vs YAML...`, async () => setPackDiff(await transport.diffPack!(packId)))}
            >
              💾 Save Pack
            </button>
          )}
          <button
            type="button"
            className="badge"
            style={{ cursor: 'pointer' }}
            disabled={Boolean(busy)}
            onClick={() =>
              void runBusy('Running SHACL + CUE + Alloy + JDM + PySD...', async () => {
                const res = await transport.verifyAll(packId);
                await loadAtlas();
                onStatus?.(res.allPassed ? 'All verifiers passed' : 'One or more verifiers failed');
              })
            }
          >
            🛡 Verify All
          </button>
        </div>
      </div>

      {packDiff && (
        <div style={{ padding: '8px 14px', background: 'var(--surface-subtle)', borderBottom: '1px solid var(--border-subtle)', fontSize: 11.5, display: 'flex', flexDirection: 'column', gap: 6 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            <strong>Disk Diff ({packId}): {packDiff.changed ? `+${packDiff.addedLines} / -${packDiff.removedLines} lines` : 'Up to date with disk YAML'}</strong>
            <span style={{ color: 'var(--text-muted)' }}>{packDiff.manifestPath}</span>
            <div style={{ marginLeft: 'auto', display: 'flex', gap: 6 }}>
              {packDiff.changed && transport.flushPack && (
                <button
                  type="button"
                  className="placid-pill-btn placid-pill-btn--primary"
                  onClick={() =>
                    void runBusy(`Writing ${packId}.pack.yaml...`, async () => {
                      const res = await transport.flushPack!(packId, { writeTtl: true });
                      setPackDiff(null);
                      await loadAtlas();
                      onStatus?.(`Saved pack YAML to ${res.manifestPath}`);
                    })
                  }
                >
                  Flush YAML + TTL to Disk
                </button>
              )}
              <button type="button" className="placid-pill-btn" onClick={() => setPackDiff(null)}>
                Close
              </button>
            </div>
          </div>
          {packDiff.previewLines.length > 0 && (
            <pre style={{ margin: 0, maxHeight: 110, overflowY: 'auto', fontSize: 10.5, background: 'var(--bg-panel)', padding: 6, borderRadius: 6 }}>
              {packDiff.previewLines.join('\n')}
            </pre>
          )}
        </div>
      )}

      {busy && (
        <div style={{ padding: '4px 14px', fontSize: 12, background: 'var(--accent-bg)', borderBottom: '1px solid var(--border)' }}>
          {busy}
        </div>
      )}

      <CoExecutionRail
        frontier={frontier}
        selectedId={selectedId}
        rippleActive={rippleActive}
        rippleSummary={
          fasciaData
            ? { riskScore: fasciaData.riskScore, riskTier: fasciaData.riskTier, upstreamCount: fasciaData.upstream.length, downstreamCount: fasciaData.downstream.length }
            : null
        }
        onSelectTask={(id) => {
          setSelectedId(id);
          setSubTab('cpm');
        }}
        onApproveGate={(id) =>
          void runBusy(`Approving gate ${id}...`, async () => {
            await transport.decideHumanGate(packId, { nodeId: id, decision: 'approve' });
            await loadAtlas();
          })
        }
        onClaimTask={(id) =>
          void runBusy(`Claiming ${id}...`, async () => {
            await transport.claimTask(packId, id, 'human-ui');
            await loadAtlas();
          })
        }
        onCompleteTask={(id) =>
          void runBusy(`Verifying ${id}...`, async () => {
            await transport.completeTask(packId, { nodeId: id, agentId: 'human-ui', summary: 'Completed & verified on UI', runVerifiers: true });
            await loadAtlas();
          })
        }
        onToggleRipple={() => setRippleActive((v) => !v)}
      />

      <div style={{ flex: 1, minHeight: 0, display: 'flex', overflow: 'hidden' }}>
        <div style={{ flex: 1, minWidth: 0, minHeight: 0, display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
          {subTab === 'conceptual' &&
            (conceptualRenderer === 'reactodia' ? (
              <Suspense fallback={<div style={{ padding: 20, fontSize: 13 }}>Loading Reactodia Semantic Workspace...</div>}>
                <ReactodiaExplorer packId={packId} revision={revision} staleIds={staleSet} onSelectEntity={setSelectedId} />
              </Suspense>
            ) : (
              <AtlasCanvas
                mode="dag-lr"
                initialSkin="ontology"
                nodes={conceptualCanvas.nodes}
                edges={conceptualCanvas.edges}
                selectedNodeId={selectedId}
                rippleActive={rippleActive}
                onToggleRipple={() => setRippleActive((v) => !v)}
                onSelectNode={setSelectedId}
              />
            ))}

          {subTab === 'cpm' && (
            <CpmScheduleTab
              atlas={atlas}
              nodes={cpmCanvas.nodes}
              edges={cpmCanvas.edges}
              selectedId={selectedId}
              rippleActive={rippleActive}
              previewData={previewData}
              onToggleRipple={() => setRippleActive((v) => !v)}
              onSelectNode={setSelectedId}
              onPreviewDelta={(taskId, durationMs) =>
                void transport.previewImpact(packId, { sourceId: taskId, schedulePatch: { taskId, durationMs } }).then((d) =>
                  setPreviewData({
                    sourceId: d.impactPlan.sourceId,
                    impacted: d.impactPlan.impacted,
                    projectDeltaMs: d.scheduleDelta?.projectDeltaMs,
                    newlyCriticalIds: d.scheduleDelta?.newlyCriticalIds,
                  })
                )
              }
              onCommitDuration={(taskId, durationMs) =>
                void runBusy(`Updating ${taskId}...`, async () => {
                  await transport.patchWorkItem(packId, taskId, { duration_ms: durationMs });
                  setPreviewData(null);
                  await loadAtlas();
                })
              }
            />
          )}

          {subTab === 'project' && (
            <ProjectOpsTab
              dashboard={projectDashboard}
              busy={Boolean(busy)}
              onFreezeBaseline={() =>
                void runBusy('Freezing project baseline...', async () => {
                  if (!transport.freezeProjectBaseline) return;
                  const res = await transport.freezeProjectBaseline(packId);
                  setProjectDashboard(res.dashboard);
                  await loadAtlas();
                })
              }
              onProposeCr={(body) =>
                void runBusy('Proposing Change Request...', async () => {
                  if (!transport.submitChangeRequest) return;
                  const res = await transport.submitChangeRequest(packId, { action: 'propose', ...body });
                  setProjectDashboard(res.dashboard);
                  await loadAtlas();
                })
              }
              onDecideCr={(crId, action) =>
                void runBusy(`Updating CR ${crId}...`, async () => {
                  if (!transport.submitChangeRequest) return;
                  const res = await transport.submitChangeRequest(packId, { action, crId });
                  setProjectDashboard(res.dashboard);
                  await loadAtlas();
                })
              }
            />
          )}

          {subTab === 'impact' && (
            <ImpactStaleTab
              staleness={atlas.staleness}
              radarReport={radarReport}
              busy={Boolean(busy)}
              onReverifyStale={() =>
                void runBusy('Re-verifying stale targets...', async () => {
                  await transport.reverifyStale(packId);
                  await loadAtlas();
                })
              }
              onScanRadar={() =>
                void runBusy('Scanning whole-system Change Radar...', async () => {
                  if (!transport.getChangeRadar) return;
                  const report = await transport.getChangeRadar();
                  setRadarReport(report);
                  onStatus?.(
                    `Radar: ${report.summaryByVerdict.UPDATE_REQUIRED} update(s), ${report.summaryByVerdict.LEGACY_DIVERGENCE} legacy, ${report.summaryByVerdict.REVERIFY_REQUIRED} reverify`
                  );
                })
              }
            />
          )}

          {subTab === 'verify' && (
            <VerifiersTab
              packId={packId}
              jdmEnabled={Boolean(atlas.manifest?.verifiers?.jdm)}
              jdmTablePath={atlas.manifest?.verifiers?.jdm}
              receipts={atlas.receipts}
              busy={Boolean(busy)}
              jdmPayload={jdmPayload}
              jdmResult={jdmResult}
              onChangeJdmPayload={setJdmPayload}
              onRunAllVerifiers={() =>
                void runBusy('Running all verifiers...', async () => {
                  await transport.verifyAll(packId);
                  await loadAtlas();
                })
              }
              onEvaluateJdm={() =>
                void runBusy('Evaluating JDM...', async () => {
                  const parsed = JSON.parse(jdmPayload) as Record<string, unknown>;
                  setJdmResult(JSON.stringify(await transport.evaluateJdm(packId, parsed), null, 2));
                })
              }
            />
          )}

          {subTab === 'dynamics' && (
            <DynamicsTab
              latestSimulation={atlas.latest_simulation}
              leadTimeDays={leadTimeDays}
              demandRate={demandRate}
              busy={Boolean(busy)}
              onChangeLeadTime={setLeadTimeDays}
              onChangeDemandRate={setDemandRate}
              onRunSimulation={() =>
                void runBusy('Running PySD simulation...', async () => {
                  await transport.simulateDynamics(packId, { Supplier_Lead_Time: leadTimeDays, Demand_Rate: demandRate });
                  await loadAtlas();
                })
              }
            />
          )}
        </div>

        {selectedEntity && (
          <EntityInspectorDrawer
            packId={packId}
            selectedEntity={selectedEntity}
            fasciaData={fasciaData}
            rippleActive={rippleActive}
            newTaskTitle={newTaskTitle}
            linkTargetId={linkTargetId}
            linkEdgeType={linkEdgeType}
            previewData={previewData}
            transport={transport}
            onClose={() => setSelectedId(null)}
            onSelectEntity={setSelectedId}
            onOpenRepoFile={onOpenRepoFile}
            onToggleRipple={() => setRippleActive((v) => !v)}
            onPatchWorkPolicy={(nodeId, patch) =>
              void transport.patchWorkItem(packId, nodeId, patch).then(() => loadAtlas())
            }
            onClaimTask={(nodeId) =>
              void runBusy(`Claiming ${nodeId}...`, async () => {
                await transport.claimTask(packId, nodeId, 'human-ui');
                await loadAtlas();
              })
            }
            onCompleteTask={(nodeId) =>
              void runBusy(`Completing & verifying ${nodeId}...`, async () => {
                await transport.completeTask(packId, { nodeId, agentId: 'human-ui', summary: 'Completed & verified on Canvas UI', runVerifiers: true });
                await loadAtlas();
              })
            }
            onHumanDecision={(nodeId, decision) =>
              void runBusy(`Applying ${decision}...`, async () => {
                await transport.decideHumanGate(packId, { nodeId, decision });
                await loadAtlas();
              })
            }
            onChangeNewTaskTitle={setNewTaskTitle}
            onCreateChildTask={(depNodeId) => {
              const title = newTaskTitle.trim();
              if (!title) return;
              const safeId = `wbs_${title.toLowerCase().replace(/[^a-z0-9]+/g, '_').slice(0, 20)}_${Date.now().toString().slice(-4)}`;
              const parentOfDep = atlas.work_items.find((w) => w.node_id === depNodeId)?.parent_node_id ?? depNodeId;
              void runBusy('Adding WBS task...', async () => {
                await transport.createWorkItem(packId, { id: safeId, title, parent_id: parentOfDep, assigned_role: 'architect', duration_ms: 3600000, dependencies: [depNodeId] });
                setNewTaskTitle('');
                await loadAtlas();
                setSelectedId(safeId);
              });
            }}
            onChangeLinkTarget={setLinkTargetId}
            onChangeLinkEdgeType={setLinkEdgeType}
            onCreateFasciaLink={(sourceId) => {
              const target = linkTargetId.trim();
              if (!target || target === sourceId) return;
              void runBusy(`Wiring ${sourceId} -> ${target}...`, async () => {
                await transport.createEdge(packId, { source_id: sourceId, target_id: target, edge_type: linkEdgeType, propagation_policy: 'invalidate' });
                setLinkTargetId('');
                await loadAtlas();
              });
            }}
            onDeleteFasciaEdge={(edgeId) =>
              void runBusy(`Unwiring ${edgeId}...`, async () => {
                await transport.deleteEdge(packId, edgeId);
                await loadAtlas();
              })
            }
            onPreviewGeneric={(sourceId) =>
              void transport.previewImpact(packId, { sourceId }).then((d) => setPreviewData({ sourceId: d.impactPlan.sourceId, impacted: d.impactPlan.impacted }))
            }
            onShaclApplied={() => {
              setRevision((r) => r + 1);
              void loadAtlas();
            }}
          />
        )}
      </div>
    </div>
  );
}
