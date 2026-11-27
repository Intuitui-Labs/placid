import { useMemo, useState } from 'react';

export interface FrontierSummary {
  readyTasks: Array<{
    nodeId: string;
    title: string;
    assignedRole: string;
    ownerMode: string;
    gateMode: string;
    isCritical: boolean;
    totalFloatMs?: number;
    fasciaRiskScore: number;
    constraints?: string[];
  }>;
  runningTasks: Array<{ node_id: string; title: string; claimed_by?: string | null }>;
  awaitingHumanTasks: Array<{ node_id: string; title: string; artifact_summary?: string | null }>;
  pausedTasks: Array<{ node_id: string; title: string }>;
  completedCount: number;
  totalCount: number;
}

interface CoExecutionRailProps {
  frontier: FrontierSummary | null;
  selectedId: string | null;
  rippleActive: boolean;
  rippleSummary: { riskScore: number; riskTier: string; upstreamCount: number; downstreamCount: number } | null;
  onSelectTask: (nodeId: string) => void;
  onApproveGate: (nodeId: string) => void;
  onClaimTask?: (nodeId: string) => void;
  onCompleteTask?: (nodeId: string) => void;
  onToggleRipple: () => void;
}

export function CoExecutionRail({
  frontier,
  selectedId,
  rippleActive,
  rippleSummary,
  onSelectTask,
  onApproveGate,
  onClaimTask,
  onCompleteTask,
  onToggleRipple,
}: CoExecutionRailProps) {
  const [roleFilter, setRoleFilter] = useState<string>('all');
  const [drawerOpen, setDrawerOpen] = useState<boolean>(false);

  const roles = useMemo(() => {
    if (!frontier) return [] as string[];
    const set = new Set<string>(['pm', 'ba', 'architect', 'ux', 'qa_audit']);
    for (const t of frontier.readyTasks) {
      if (t.assignedRole) set.add(t.assignedRole);
    }
    return Array.from(set);
  }, [frontier]);

  const filteredReady = useMemo(() => {
    if (!frontier) return [];
    if (roleFilter === 'all') return frontier.readyTasks;
    return frontier.readyTasks.filter((t) => t.assignedRole === roleFilter);
  }, [frontier, roleFilter]);

  if (!frontier) return null;

  return (
    <div style={{ display: 'flex', flexDirection: 'column' }}>
      <div className="placid-coexec-strip" aria-label="Agent and Human Co-Execution Strip">
        <span style={{ fontWeight: 700, color: 'var(--text-main)', whiteSpace: 'nowrap' }}>
          Co-Exec {frontier.completedCount}/{frontier.totalCount}
        </span>

        <select
          aria-label="Filter frontier by role"
          className="placid-input"
          style={{ width: 92, padding: '2px 6px', fontSize: 10.5 }}
          value={roleFilter}
          onChange={(e) => setRoleFilter(e.target.value)}
        >
          <option value="all">All Roles</option>
          {roles.map((r) => (
            <option key={r} value={r}>
              {r}
            </option>
          ))}
        </select>

        <button
          type="button"
          className={`placid-pill-btn ${drawerOpen ? 'active' : ''}`}
          onClick={() => setDrawerOpen((v) => !v)}
          title="Toggle full unlocked CPM Frontier checklist and constraint clauses"
        >
          Ready: {filteredReady.length} {drawerOpen ? '▾' : '▸'}
        </button>

        {frontier.runningTasks.map((t) => (
          <span key={t.node_id} style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
            <button
              type="button"
              className={`placid-pill-btn ${selectedId === t.node_id ? 'active' : ''}`}
              style={{ borderColor: '#0ea5e9', color: '#0ea5e9' }}
              onClick={() => onSelectTask(t.node_id)}
              title={`Active "${t.claimed_by ?? 'agent'}" executing ${t.title}`}
            >
              🤖 {t.node_id}
            </button>
            {onCompleteTask && (
              <button
                type="button"
                className="placid-pill-btn"
                style={{ padding: '3px 7px', fontSize: 10, borderColor: '#10b981', color: '#10b981' }}
                onClick={() => onCompleteTask(t.node_id)}
                title="Complete step and run governed verifiers"
              >
                Finish &amp; Verify
              </button>
            )}
          </span>
        ))}

        {frontier.awaitingHumanTasks.map((t) => (
          <span key={t.node_id} style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
            <button
              type="button"
              className={`placid-pill-btn ${selectedId === t.node_id ? 'active' : ''}`}
              style={{ borderColor: '#f59e0b', color: '#d97706', fontWeight: 600 }}
              onClick={() => onSelectTask(t.node_id)}
            >
              ⏳ Gate: {t.node_id}
            </button>
            <button
              type="button"
              className="placid-pill-btn placid-pill-btn--primary"
              style={{ padding: '3px 7px', fontSize: 10 }}
              onClick={() => onApproveGate(t.node_id)}
            >
              Approve
            </button>
          </span>
        ))}

        {filteredReady.slice(0, 2).map((t) => (
          <span key={t.nodeId} style={{ display: 'inline-flex', alignItems: 'center', gap: 3 }}>
            <button
              type="button"
              className={`placid-pill-btn ${selectedId === t.nodeId ? 'active' : ''}`}
              onClick={() => onSelectTask(t.nodeId)}
              title={`Unlocked CPM frontier (${t.isCritical ? 'CRITICAL' : 'slack'}) · Risk ${t.fasciaRiskScore}/100`}
            >
              ▶ {t.isCritical ? 'CRIT ' : ''}
              {t.nodeId}
            </button>
            {onClaimTask && t.ownerMode !== 'human' && (
              <button
                type="button"
                className="placid-pill-btn"
                style={{ padding: '2px 6px', fontSize: 10 }}
                onClick={() => onClaimTask(t.nodeId)}
                title="Start / Claim this frontier step"
              >
                Start
              </button>
            )}
          </span>
        ))}

        <div style={{ marginLeft: 'auto', display: 'flex', alignItems: 'center', gap: 6 }}>
          {rippleSummary && (
            <span
              className="badge"
              style={{
                background:
                  rippleSummary.riskTier === 'critical' || rippleSummary.riskTier === 'high'
                    ? 'rgba(239, 68, 68, 0.14)'
                    : 'var(--accent-bg)',
                color:
                  rippleSummary.riskTier === 'critical' || rippleSummary.riskTier === 'high'
                    ? '#ef4444'
                    : 'var(--accent)',
              }}
            >
              Risk {rippleSummary.riskScore}/100 · ↑{rippleSummary.upstreamCount} ↓{rippleSummary.downstreamCount}
            </span>
          )}
          <button
            type="button"
            className={`placid-pill-btn ${rippleActive ? 'placid-pill-btn--primary' : ''}`}
            onClick={onToggleRipple}
            disabled={!selectedId}
            title={selectedId ? 'Toggle Fascia bidirectional Ripple Lens on selected node' : 'Select any node first'}
          >
            {rippleActive ? '◉ Ripple Lens: On' : '◎ Ripple Lens'}
          </button>
        </div>
      </div>

      {drawerOpen && (
        <div
          style={{
            padding: '8px 14px',
            borderBottom: '1px solid var(--border-subtle)',
            background: 'var(--surface-subtle)',
            display: 'flex',
            flexWrap: 'wrap',
            gap: 8,
            maxHeight: 170,
            overflowY: 'auto',
            fontSize: 11,
          }}
        >
          {filteredReady.length === 0 ? (
            <span style={{ color: 'var(--text-muted)' }}>No unlocked tasks match role "{roleFilter}".</span>
          ) : (
            filteredReady.map((t) => (
              <div
                key={`drawer-${t.nodeId}`}
                style={{
                  minWidth: 220,
                  maxWidth: 320,
                  border: '1px solid var(--border-subtle)',
                  borderRadius: 8,
                  padding: '6px 9px',
                  background: 'var(--surface-elevated)',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 4,
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
                  <strong style={{ cursor: 'pointer' }} onClick={() => onSelectTask(t.nodeId)}>
                    {t.title}
                  </strong>
                  <span className="badge" style={{ fontSize: 10 }}>
                    {t.assignedRole}
                  </span>
                </div>
                <div style={{ display: 'flex', gap: 6, color: 'var(--text-muted)', fontSize: 10 }}>
                  <span>{t.isCritical ? 'CRITICAL PATH' : `Slack ${Math.round((t.totalFloatMs ?? 0) / 3600000)}h`}</span>
                  <span>Risk {t.fasciaRiskScore}/100</span>
                  <span>Gate: {t.gateMode}</span>
                </div>
                {t.constraints && t.constraints.length > 0 && (
                  <div style={{ fontSize: 10, color: 'var(--text-muted)' }}>
                    Rule: {t.constraints[0]}
                  </div>
                )}
                <div style={{ display: 'flex', gap: 6, marginTop: 2 }}>
                  <button type="button" className="placid-pill-btn" onClick={() => onSelectTask(t.nodeId)}>
                    Inspect
                  </button>
                  {onClaimTask && t.ownerMode !== 'human' && (
                    <button
                      type="button"
                      className="placid-pill-btn placid-pill-btn--primary"
                      onClick={() => onClaimTask(t.nodeId)}
                    >
                      Start Step
                    </button>
                  )}
                </div>
              </div>
            ))
          )}
        </div>
      )}
    </div>
  );
}
