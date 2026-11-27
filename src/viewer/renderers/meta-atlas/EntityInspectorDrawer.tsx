import { ShaclEntityForm } from '../../components/ShaclEntityForm';
import type { PlacidTransport } from '../../transport';
import type { AtlasHolon, AtlasWorkItem, FasciaExploreData, ImpactPreviewState, StalenessItem } from './types';

interface SelectedEntityState {
  id: string;
  holon: AtlasHolon | null;
  workItem: AtlasWorkItem | null;
  stale?: StalenessItem;
  incoming: Array<{ id: string; source_id: string; target_id: string; edge_type: string }>;
  outgoing: Array<{ id: string; source_id: string; target_id: string; edge_type: string }>;
}

interface EntityInspectorDrawerProps {
  packId: string;
  selectedEntity: SelectedEntityState;
  fasciaData: FasciaExploreData | null;
  rippleActive: boolean;
  newTaskTitle: string;
  linkTargetId: string;
  linkEdgeType: string;
  previewData: ImpactPreviewState | null;
  transport: PlacidTransport;
  onClose: () => void;
  onSelectEntity: (id: string) => void;
  onOpenRepoFile?: (path: string) => void;
  onToggleRipple: () => void;
  onPatchWorkPolicy: (nodeId: string, patch: { owner_mode?: 'agent' | 'human' | 'hybrid'; gate_mode?: 'auto' | 'human_approval' }) => void;
  onClaimTask: (nodeId: string) => void;
  onCompleteTask: (nodeId: string) => void;
  onHumanDecision: (nodeId: string, decision: 'approve' | 'rework' | 'pause') => void;
  onChangeNewTaskTitle: (val: string) => void;
  onCreateChildTask: (depNodeId: string) => void;
  onChangeLinkTarget: (val: string) => void;
  onChangeLinkEdgeType: (val: string) => void;
  onCreateFasciaLink: (sourceId: string) => void;
  onDeleteFasciaEdge: (edgeId: string) => void;
  onPreviewGeneric: (sourceId: string) => void;
  onShaclApplied: () => void;
}

export function EntityInspectorDrawer({
  packId,
  selectedEntity,
  fasciaData,
  rippleActive,
  newTaskTitle,
  linkTargetId,
  linkEdgeType,
  previewData,
  transport,
  onClose,
  onSelectEntity,
  onOpenRepoFile,
  onToggleRipple,
  onPatchWorkPolicy,
  onClaimTask,
  onCompleteTask,
  onHumanDecision,
  onChangeNewTaskTitle,
  onCreateChildTask,
  onChangeLinkTarget,
  onChangeLinkEdgeType,
  onCreateFasciaLink,
  onDeleteFasciaEdge,
  onPreviewGeneric,
  onShaclApplied,
}: EntityInspectorDrawerProps) {
  return (
    <aside
      style={{
        width: 340,
        flexShrink: 0,
        borderLeft: '1px solid var(--border)',
        background: 'var(--bg-panel)',
        padding: 12,
        overflowY: 'auto',
        fontSize: 12,
        display: 'flex',
        flexDirection: 'column',
        gap: 10,
      }}
    >
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
        <strong style={{ wordBreak: 'break-all' }}>{selectedEntity.id}</strong>
        <div style={{ display: 'flex', gap: 4 }}>
          {onOpenRepoFile && selectedEntity.holon?.rung_id === 'file' && (
            <button
              type="button"
              className="placid-pill-btn"
              style={{ fontSize: 10 }}
              onClick={() => onOpenRepoFile(selectedEntity.holon!.id)}
              title="Open repository file in IDE side pane"
            >
              Open File
            </button>
          )}
          <button type="button" className="badge" style={{ cursor: 'pointer' }} onClick={onClose}>
            ✕
          </button>
        </div>
      </div>

      {selectedEntity.stale && (
        <div style={{ padding: 8, borderRadius: 6, background: '#fef3c7', color: '#92400e', fontSize: 11 }}>
          <strong>STALE ({selectedEntity.stale.severity}):</strong> {selectedEntity.stale.reason}
        </div>
      )}

      {selectedEntity.workItem && (
        <div style={{ border: '1px solid var(--border-subtle)', borderRadius: 10, padding: 10, background: 'var(--surface-subtle)', display: 'flex', flexDirection: 'column', gap: 8 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <strong>Co-Execution Controls</strong>
            <span className="badge">{selectedEntity.workItem.status}</span>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6 }}>
            <label className="placid-form-field">
              <span className="placid-form-label">Owner</span>
              <select
                className="placid-input"
                value={selectedEntity.workItem.owner_mode ?? 'hybrid'}
                onChange={(e) => onPatchWorkPolicy(selectedEntity.id, { owner_mode: e.target.value as 'agent' | 'human' | 'hybrid' })}
              >
                <option value="hybrid">Hybrid (Both)</option>
                <option value="agent">Agent</option>
                <option value="human">Human Only</option>
              </select>
            </label>
            <label className="placid-form-field">
              <span className="placid-form-label">Gate</span>
              <select
                className="placid-input"
                value={selectedEntity.workItem.gate_mode ?? 'auto'}
                onChange={(e) => onPatchWorkPolicy(selectedEntity.id, { gate_mode: e.target.value as 'auto' | 'human_approval' })}
              >
                <option value="auto">Auto-Advance</option>
                <option value="human_approval">Human Sign-Off</option>
              </select>
            </label>
          </div>
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            {selectedEntity.workItem.status !== 'completed' &&
              selectedEntity.workItem.status !== 'running' &&
              selectedEntity.workItem.owner_mode !== 'human' && (
                <button type="button" className="placid-pill-btn" onClick={() => onClaimTask(selectedEntity.id)}>
                  Start Step (Claim)
                </button>
              )}
            {selectedEntity.workItem.status !== 'completed' && (
              <button type="button" className="placid-pill-btn" onClick={() => onCompleteTask(selectedEntity.id)}>
                Complete &amp; Verify
              </button>
            )}
            <button type="button" className="placid-pill-btn placid-pill-btn--primary" onClick={() => onHumanDecision(selectedEntity.id, 'approve')}>
              Approve / Done
            </button>
            <button type="button" className="placid-pill-btn" onClick={() => onHumanDecision(selectedEntity.id, 'rework')}>
              Rework
            </button>
            <button type="button" className="placid-pill-btn" onClick={() => onHumanDecision(selectedEntity.id, 'pause')}>
              Pause
            </button>
          </div>
          <div style={{ display: 'flex', gap: 6, marginTop: 2 }}>
            <input
              className="placid-input"
              placeholder="Add next dependent task..."
              value={newTaskTitle}
              onChange={(e) => onChangeNewTaskTitle(e.target.value)}
            />
            <button type="button" className="placid-pill-btn" onClick={() => onCreateChildTask(selectedEntity.id)}>
              + Add
            </button>
          </div>
        </div>
      )}

      {fasciaData && fasciaData.centerId === selectedEntity.id && (
        <div style={{ border: '1px solid var(--border-subtle)', borderRadius: 10, padding: 10, background: 'var(--surface-elevated)', display: 'flex', flexDirection: 'column', gap: 6 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <strong>Fascia Net &amp; Risk</strong>
            <span
              className="badge"
              style={{
                background: fasciaData.riskTier === 'critical' || fasciaData.riskTier === 'high' ? 'rgba(239, 68, 68, 0.14)' : 'var(--accent-bg)',
                color: fasciaData.riskTier === 'critical' || fasciaData.riskTier === 'high' ? '#ef4444' : 'var(--accent)',
              }}
            >
              {fasciaData.riskScore}/100 ({fasciaData.riskTier.toUpperCase()})
            </span>
          </div>
          {fasciaData.boundaryCrossings.length > 0 && (
            <div style={{ fontSize: 10.5, color: 'var(--text-muted)' }}>
              Layers: <code>{fasciaData.boundaryCrossings.join(', ')}</code>
            </div>
          )}
          <button
            type="button"
            className={`placid-pill-btn ${rippleActive ? 'placid-pill-btn--primary' : ''}`}
            style={{ width: 'fit-content' }}
            onClick={onToggleRipple}
          >
            {rippleActive ? 'Hide Canvas Ripple' : 'Illuminate Canvas Ripple'}
          </button>
          {fasciaData.upstream.length > 0 && (
            <div style={{ fontSize: 11 }}>
              <strong>Upstream Causes ({fasciaData.upstream.length})</strong>
              {fasciaData.upstream.slice(0, 6).map((u) => (
                <div key={`up-${u.targetId}`} style={{ marginTop: 2, cursor: 'pointer', color: '#7c3aed' }} onClick={() => onSelectEntity(u.targetId)}>
                  ← [h{u.hop}] <code>{u.targetId}</code> · {u.edgeType}
                </div>
              ))}
            </div>
          )}
          {fasciaData.downstream.length > 0 && (
            <div style={{ fontSize: 11 }}>
              <strong>Downstream Blast Ripple ({fasciaData.downstream.length})</strong>
              {fasciaData.downstream.slice(0, 8).map((d) => (
                <div key={`dn-${d.targetId}`} style={{ marginTop: 2, cursor: 'pointer', color: d.hop === 1 ? '#ef4444' : '#d97706' }} onClick={() => onSelectEntity(d.targetId)}>
                  → [h{d.hop}] <code>{d.targetId}</code> · {d.edgeType} ({d.severity})
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      <div style={{ border: '1px solid var(--border-subtle)', borderRadius: 10, padding: 8, display: 'flex', flexDirection: 'column', gap: 6 }}>
        <strong style={{ fontSize: 11 }}>Wire Typed Fascia Link</strong>
        <div style={{ display: 'flex', gap: 4 }}>
          <input className="placid-input" placeholder="Target entity id..." value={linkTargetId} onChange={(e) => onChangeLinkTarget(e.target.value)} />
          <select className="placid-input" style={{ width: 110 }} value={linkEdgeType} onChange={(e) => onChangeLinkEdgeType(e.target.value)}>
            <option value="DEPENDS_ON">DEPENDS_ON</option>
            <option value="GOVERNS">GOVERNS</option>
            <option value="IMPLEMENTS">IMPLEMENTS</option>
            <option value="DERIVES">DERIVES</option>
            <option value="SIMULATES">SIMULATES</option>
          </select>
        </div>
        <button type="button" className="placid-pill-btn" style={{ width: 'fit-content' }} onClick={() => onCreateFasciaLink(selectedEntity.id)}>
          Connect Link
        </button>
      </div>

      <ShaclEntityForm packId={packId} entityId={selectedEntity.id} bridge={transport} onApplied={onShaclApplied} />

      <button type="button" className="badge" style={{ cursor: 'pointer', width: 'fit-content' }} onClick={() => onPreviewGeneric(selectedEntity.id)}>
        Preview Impact Radius
      </button>

      {previewData?.sourceId === selectedEntity.id && (
        <div style={{ fontSize: 11, background: 'var(--bg-item)', padding: 8, borderRadius: 6 }}>
          <strong>Blast Radius ({previewData.impacted.length}):</strong>
          {previewData.impacted.map((i) => (
            <div key={i.targetId} style={{ marginTop: 2 }}>
              • <code>{i.targetId}</code> ({i.edgeType})
            </div>
          ))}
        </div>
      )}

      <div>
        <strong>Outgoing Impact ({selectedEntity.outgoing.length})</strong>
        {selectedEntity.outgoing.map((e) => (
          <div key={e.id} style={{ fontSize: 11, marginTop: 2, display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 4 }}>
            <span>
              → <code>{e.target_id}</code> ({e.edge_type})
            </span>
            <button type="button" className="placid-pill-btn" style={{ padding: '1px 5px', fontSize: 10 }} onClick={() => onDeleteFasciaEdge(e.id)} title={`Unwire edge ${e.id}`}>
              ×
            </button>
          </div>
        ))}
      </div>

      <div>
        <strong>Incoming Dependencies ({selectedEntity.incoming.length})</strong>
        {selectedEntity.incoming.map((e) => (
          <div key={e.id} style={{ fontSize: 11, marginTop: 2, display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 4 }}>
            <span>
              ← <code>{e.source_id}</code> ({e.edge_type})
            </span>
            <button type="button" className="placid-pill-btn" style={{ padding: '1px 5px', fontSize: 10 }} onClick={() => onDeleteFasciaEdge(e.id)} title={`Unwire edge ${e.id}`}>
              ×
            </button>
          </div>
        ))}
      </div>
    </aside>
  );
}
