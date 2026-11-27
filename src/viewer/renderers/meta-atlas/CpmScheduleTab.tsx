import { AtlasCanvas, type AtlasCanvasEdge, type AtlasCanvasNode } from '../../components/AtlasCanvas';
import { fmtDuration, type AtlasSnapshot, type ImpactPreviewState } from './types';

interface CpmScheduleTabProps {
  atlas: AtlasSnapshot;
  nodes: AtlasCanvasNode[];
  edges: AtlasCanvasEdge[];
  selectedId: string | null;
  rippleActive: boolean;
  previewData: ImpactPreviewState | null;
  onToggleRipple: () => void;
  onSelectNode: (id: string) => void;
  onPreviewDelta: (taskId: string, durationMs: number) => void;
  onCommitDuration: (taskId: string, durationMs: number) => void;
}

export function CpmScheduleTab({
  atlas,
  nodes,
  edges,
  selectedId,
  rippleActive,
  previewData,
  onToggleRipple,
  onSelectNode,
  onPreviewDelta,
  onCommitDuration,
}: CpmScheduleTabProps) {
  return (
    <div style={{ flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
      <div style={{ padding: '8px 14px', borderBottom: '1px solid var(--border)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 12 }}>
        <div>
          Total Span: <strong>{fmtDuration(atlas.cpm.projectDurationMs)}</strong> · Critical Path:{' '}
          <code>{atlas.cpm.criticalPathIds.join(' → ')}</code>
        </div>
        {previewData && (
          <div style={{ color: '#b45309', fontWeight: 600 }}>
            Preview ({previewData.sourceId}): Δ {previewData.projectDeltaMs ?? 0}ms · Impacted:{' '}
            {previewData.impacted.map((i) => i.targetId).join(', ') || 'none'}
          </div>
        )}
      </div>

      <div style={{ flex: 1, minHeight: 240 }}>
        <AtlasCanvas
          mode="dag-lr"
          initialSkin="workflow"
          nodes={nodes}
          edges={edges}
          selectedNodeId={selectedId}
          rippleActive={rippleActive}
          onToggleRipple={onToggleRipple}
          onSelectNode={onSelectNode}
        />
      </div>

      <div style={{ maxHeight: 210, overflowY: 'auto', borderTop: '1px solid var(--border)', padding: '6px 14px' }}>
        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12 }}>
          <thead>
            <tr style={{ textAlign: 'left', borderBottom: '1px solid var(--border)' }}>
              <th style={{ padding: 4 }}>Work Item</th>
              <th style={{ padding: 4 }}>Duration</th>
              <th style={{ padding: 4 }}>ES → EF</th>
              <th style={{ padding: 4 }}>Float</th>
              <th style={{ padding: 4 }}>State</th>
              <th style={{ padding: 4 }}>Actions</th>
            </tr>
          </thead>
          <tbody>
            {atlas.work_items.map((w) => {
              const cpm = atlas.cpm.tasks[w.node_id];
              const isCrit = Boolean(cpm?.isCritical);
              return (
                <tr key={w.node_id} style={{ borderBottom: '1px solid var(--border)' }}>
                  <td style={{ padding: 4 }}>
                    <strong>{w.title}</strong> <span style={{ fontSize: 10, color: 'var(--text-muted)' }}>({w.node_id})</span>
                  </td>
                  <td style={{ padding: 4 }}>{fmtDuration(cpm?.durationMs ?? w.duration_ms)}</td>
                  <td style={{ padding: 4 }}>{cpm ? `${fmtDuration(cpm.earlyStartMs)} → ${fmtDuration(cpm.earlyFinishMs)}` : '—'}</td>
                  <td style={{ padding: 4 }}>{cpm ? fmtDuration(cpm.totalFloatMs) : '—'}</td>
                  <td style={{ padding: 4 }}>
                    {isCrit ? (
                      <span className="badge" style={{ background: '#fee2e2', color: '#991b1b' }}>CRITICAL</span>
                    ) : (
                      <span className="badge">Slack</span>
                    )}
                  </td>
                  <td style={{ padding: 4, display: 'flex', gap: 6 }}>
                    {w.duration_ms > 0 && (
                      <>
                        <button
                          type="button"
                          className="badge"
                          style={{ cursor: 'pointer' }}
                          onClick={() => onPreviewDelta(w.node_id, w.duration_ms + 36000000)}
                        >
                          Preview +10h
                        </button>
                        <button
                          type="button"
                          className="badge"
                          style={{ cursor: 'pointer' }}
                          onClick={() => onCommitDuration(w.node_id, w.duration_ms + 36000000)}
                        >
                          Commit +10h
                        </button>
                      </>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
