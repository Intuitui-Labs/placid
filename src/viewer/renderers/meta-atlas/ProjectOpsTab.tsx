import { useState } from 'react';
import type { ProjectDashboardPayload } from '../../transport';
import { fmtDuration } from './types';

interface ProjectOpsTabProps {
  dashboard: ProjectDashboardPayload | null;
  busy: boolean;
  onFreezeBaseline: () => void;
  onProposeCr: (body: { title: string; reason: string; targetNodeId?: string; costDeltaUsd?: number }) => void;
  onDecideCr: (crId: string, action: 'approve' | 'reject') => void;
}

export function ProjectOpsTab({
  dashboard,
  busy,
  onFreezeBaseline,
  onProposeCr,
  onDecideCr,
}: ProjectOpsTabProps) {
  const [raidFilter, setRaidFilter] = useState<'all' | 'risk' | 'assumption' | 'issue' | 'dependency'>('all');
  const [crTitle, setCrTitle] = useState('');
  const [crReason, setCrReason] = useState('');
  const [crTarget, setCrTarget] = useState('');
  const [crCostDelta, setCrCostDelta] = useState('500');

  if (!dashboard) {
    return <div style={{ padding: 20, fontSize: 13 }}>Loading Project Ops (EVM · Gantt · RAID)...</div>;
  }

  const { evm, pert, gantt, raid, raci, rtm, projectEnvelope, activeBaseline, changeRequests, cpm } = dashboard;
  const span = Math.max(1, cpm.projectDurationMs);
  const filteredRaid = raidFilter === 'all' ? raid : raid.filter((r) => r.category === raidFilter);

  return (
    <div style={{ flex: 1, minHeight: 0, overflowY: 'auto', padding: 14, display: 'flex', flexDirection: 'column', gap: 14 }}>
      {/* Header & Charter Summary */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
        <div>
          <strong style={{ fontSize: 14 }}>
            {projectEnvelope ? projectEnvelope.title : `${dashboard.packId} Project Envelope`}
          </strong>
          <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
            {projectEnvelope?.business_case_summary ?? 'Governed SDLC delivery envelope with verified-only Earned Value.'}
          </div>
        </div>
        <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
          {activeBaseline ? (
            <span className="badge" style={{ background: '#dcfce7', color: '#166534' }}>
              Baseline {activeBaseline.baseline_id} · {fmtDuration(activeBaseline.baseline_duration_ms)} · \${activeBaseline.baseline_bac_usd}
            </span>
          ) : (
            <span className="badge" style={{ background: '#fef3c7', color: '#92400e' }}>No Baseline Frozen</span>
          )}
          <button
            type="button"
            className="badge"
            style={{ cursor: 'pointer', fontWeight: 700, background: '#dbeafe', color: '#1e40af' }}
            disabled={busy}
            onClick={onFreezeBaseline}
          >
            Freeze Baseline
          </button>
        </div>
      </div>

      {/* Tolerance Breaches */}
      {evm.toleranceBreaches.length > 0 && (
        <div className="badge" style={{ background: '#fee2e2', color: '#991b1b', padding: '8px 12px', display: 'block' }}>
          {evm.toleranceBreaches.map((b) => (
            <div key={b}>PRINCE2 Exception Alert: {b}</div>
          ))}
        </div>
      )}

      {/* EVM & PERT Scorecard */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: 8 }}>
        {[
          ['BAC (Budget)', `\$${evm.bacUsd}`],
          ['PV / EV / AC', `\$${evm.pvUsd} / \$${evm.evUsd} / \$${evm.acUsd}`],
          ['CPI / SPI', `${evm.cpi} / ${evm.spi}`],
          ['EAC / VAC', `\$${evm.eacUsd} / \$${evm.vacUsd}`],
          ['Completed WBS', `${evm.completedTasks} / ${evm.totalTasks}`],
          ['PERT P50 / P80 / P90', `${fmtDuration(pert.p50DurationMs)} / ${fmtDuration(pert.p80DurationMs)} / ${fmtDuration(pert.p90DurationMs)}`],
        ].map(([label, value]) => (
          <div
            key={label}
            style={{
              border: '1px solid var(--border)',
              borderRadius: 6,
              padding: '8px 10px',
              background: 'var(--bg-elevated, transparent)',
            }}
          >
            <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>{label}</div>
            <div style={{ fontSize: 13, fontWeight: 700, marginTop: 2 }}>{value}</div>
          </div>
        ))}
      </div>

      {/* Interactive Gantt Timeline */}
      <section style={{ border: '1px solid var(--border)', borderRadius: 6, padding: 10 }}>
        <div style={{ fontSize: 12, fontWeight: 700, marginBottom: 8 }}>
          Gantt & Critical Path Timeline (Total Span: {fmtDuration(span)})
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
          {gantt.map((g) => {
            const leftPct = Math.min(95, (g.earlyStartMs / span) * 100);
            const widthPct = Math.max(3, (g.durationMs / span) * 100);
            return (
              <div key={g.id} style={{ display: 'grid', gridTemplateColumns: '220px 1fr 120px', gap: 8, alignItems: 'center', fontSize: 11 }}>
                <div style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} title={`${g.title} (${g.assignedRole})`}>
                  <strong>{g.title}</strong> <span style={{ color: 'var(--text-muted)' }}>({g.assignedRole})</span>
                </div>
                <div style={{ position: 'relative', height: 16, background: 'rgba(148,163,184,0.16)', borderRadius: 4 }}>
                  <div
                    style={{
                      position: 'absolute',
                      left: `${leftPct}%`,
                      width: `${Math.min(100 - leftPct, widthPct)}%`,
                      height: '100%',
                      borderRadius: 4,
                      background: g.status === 'completed' ? '#10b981' : g.isCritical ? '#ef4444' : '#0ea5e9',
                    }}
                    title={`${fmtDuration(g.earlyStartMs)} -> ${fmtDuration(g.earlyFinishMs)} | Float: ${fmtDuration(g.totalFloatMs)}`}
                  />
                </div>
                <div style={{ textAlign: 'right', color: 'var(--text-muted)' }}>
                  {g.status} · {fmtDuration(g.totalFloatMs)} float
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Live RAID Register */}
      <section style={{ border: '1px solid var(--border)', borderRadius: 6, padding: 10 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8, flexWrap: 'wrap', gap: 6 }}>
          <strong style={{ fontSize: 12 }}>Live RAID Register ({filteredRaid.length})</strong>
          <div style={{ display: 'flex', gap: 4 }}>
            {(['all', 'risk', 'assumption', 'issue', 'dependency'] as const).map((cat) => (
              <button
                key={cat}
                type="button"
                className={`badge ${raidFilter === cat ? 'active' : ''}`}
                style={{ cursor: 'pointer', fontWeight: raidFilter === cat ? 700 : 400 }}
                onClick={() => setRaidFilter(cat)}
              >
                {cat.toUpperCase()}
              </button>
            ))}
          </div>
        </div>
        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 11 }}>
          <thead>
            <tr style={{ textAlign: 'left', borderBottom: '1px solid var(--border)' }}>
              <th style={{ padding: 4 }}>Type</th>
              <th style={{ padding: 4 }}>Severity</th>
              <th style={{ padding: 4 }}>Item</th>
              <th style={{ padding: 4 }}>Owner</th>
              <th style={{ padding: 4 }}>Mitigation / Basis</th>
            </tr>
          </thead>
          <tbody>
            {filteredRaid.slice(0, 20).map((r) => (
              <tr key={r.id} style={{ borderBottom: '1px solid var(--border)' }}>
                <td style={{ padding: 4 }}><code>{r.category}</code></td>
                <td style={{ padding: 4 }}>{r.severity}</td>
                <td style={{ padding: 4 }}>{r.title}</td>
                <td style={{ padding: 4 }}>{r.ownerRole}</td>
                <td style={{ padding: 4, color: 'var(--text-muted)' }}>{r.mitigation}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      {/* Change Control Board (CCB) */}
      <section style={{ border: '1px solid var(--border)', borderRadius: 6, padding: 10 }}>
        <strong style={{ fontSize: 12 }}>Change Control Board (CCB) ({changeRequests.length})</strong>
        <div style={{ display: 'flex', gap: 6, marginTop: 8, flexWrap: 'wrap' }}>
          <input
            type="text"
            placeholder="CR title..."
            value={crTitle}
            onChange={(e) => setCrTitle(e.target.value)}
            style={{ padding: '4px 8px', fontSize: 12, minWidth: 160 }}
          />
          <input
            type="text"
            placeholder="Reason..."
            value={crReason}
            onChange={(e) => setCrReason(e.target.value)}
            style={{ padding: '4px 8px', fontSize: 12, minWidth: 180 }}
          />
          <select value={crTarget} onChange={(e) => setCrTarget(e.target.value)} style={{ padding: '4px 8px', fontSize: 12 }}>
            <option value="">(Optional target WBS node)</option>
            {gantt.map((g) => (
              <option key={g.id} value={g.id}>{g.id}</option>
            ))}
          </select>
          <input
            type="number"
            placeholder="Cost Δ USD"
            value={crCostDelta}
            onChange={(e) => setCrCostDelta(e.target.value)}
            style={{ padding: '4px 8px', fontSize: 12, width: 90 }}
          />
          <button
            type="button"
            className="badge"
            style={{ cursor: 'pointer', fontWeight: 700 }}
            disabled={busy || !crTitle.trim()}
            onClick={() => {
              onProposeCr({
                title: crTitle.trim(),
                reason: crReason.trim() || 'Scope/schedule adjustment',
                targetNodeId: crTarget || undefined,
                costDeltaUsd: Number(crCostDelta) || 0,
              });
              setCrTitle('');
              setCrReason('');
            }}
          >
            Propose CR
          </button>
        </div>

        {changeRequests.length > 0 && (
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 11, marginTop: 8 }}>
            <thead>
              <tr style={{ textAlign: 'left', borderBottom: '1px solid var(--border)' }}>
                <th style={{ padding: 4 }}>CR</th>
                <th style={{ padding: 4 }}>Target</th>
                <th style={{ padding: 4 }}>Schedule Δ</th>
                <th style={{ padding: 4 }}>Cost Δ</th>
                <th style={{ padding: 4 }}>Stale Impact</th>
                <th style={{ padding: 4 }}>Status</th>
                <th style={{ padding: 4 }}>Action</th>
              </tr>
            </thead>
            <tbody>
              {changeRequests.map((cr) => (
                <tr key={cr.cr_id} style={{ borderBottom: '1px solid var(--border)' }}>
                  <td style={{ padding: 4 }}><strong>{cr.title}</strong></td>
                  <td style={{ padding: 4 }}><code>{cr.target_node_id ?? 'pack'}</code></td>
                  <td style={{ padding: 4 }}>{fmtDuration(cr.schedule_delta_ms)}</td>
                  <td style={{ padding: 4 }}>\${cr.cost_delta_usd}</td>
                  <td style={{ padding: 4 }}>{cr.stale_impact_count}</td>
                  <td style={{ padding: 4 }}>{cr.status}</td>
                  <td style={{ padding: 4, display: 'flex', gap: 4 }}>
                    {cr.status === 'under_review' && (
                      <>
                        <button type="button" className="badge" style={{ cursor: 'pointer' }} onClick={() => onDecideCr(cr.cr_id, 'approve')}>
                          Approve
                        </button>
                        <button type="button" className="badge" style={{ cursor: 'pointer' }} onClick={() => onDecideCr(cr.cr_id, 'reject')}>
                          Reject
                        </button>
                      </>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>

      {/* RACI & RTM */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: 10 }}>
        <section style={{ border: '1px solid var(--border)', borderRadius: 6, padding: 10 }}>
          <strong style={{ fontSize: 12 }}>RACI Accountability Matrix ({raci.length})</strong>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 11, marginTop: 6 }}>
            <thead>
              <tr style={{ textAlign: 'left', borderBottom: '1px solid var(--border)' }}>
                <th style={{ padding: 4 }}>Task</th>
                <th style={{ padding: 4 }}>R</th>
                <th style={{ padding: 4 }}>A</th>
                <th style={{ padding: 4 }}>C</th>
              </tr>
            </thead>
            <tbody>
              {raci.map((row) => (
                <tr key={row.workItemId} style={{ borderBottom: '1px solid var(--border)' }}>
                  <td style={{ padding: 4 }}>{row.workItemId}</td>
                  <td style={{ padding: 4 }}><code>{row.responsibleRole}</code></td>
                  <td style={{ padding: 4 }}><code>{row.accountableRole}</code></td>
                  <td style={{ padding: 4 }}>{row.consultedRoles.join(', ')}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>

        <section style={{ border: '1px solid var(--border)', borderRadius: 6, padding: 10 }}>
          <strong style={{ fontSize: 12 }}>Requirements Traceability Matrix (RTM) ({rtm.length})</strong>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 11, marginTop: 6 }}>
            <thead>
              <tr style={{ textAlign: 'left', borderBottom: '1px solid var(--border)' }}>
                <th style={{ padding: 4 }}>Atom</th>
                <th style={{ padding: 4 }}>Ruling</th>
                <th style={{ padding: 4 }}>Linked WBS</th>
                <th style={{ padding: 4 }}>Verified</th>
              </tr>
            </thead>
            <tbody>
              {rtm.map((row) => (
                <tr key={row.requirementId} style={{ borderBottom: '1px solid var(--border)' }}>
                  <td style={{ padding: 4 }}><code>{row.requirementId}</code></td>
                  <td style={{ padding: 4 }}>{row.atomKind}/{row.rulingStatus}</td>
                  <td style={{ padding: 4 }}>{row.linkedWorkItems.length}</td>
                  <td style={{ padding: 4 }}>{row.verificationPassed ? 'Clean' : `Pending (${row.staleCount} stale)`}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      </div>
    </div>
  );
}
