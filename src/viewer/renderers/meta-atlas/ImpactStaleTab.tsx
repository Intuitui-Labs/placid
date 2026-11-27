import { useState } from 'react';
import type { ChangeRadarFindingView, ChangeRadarReportView } from '../../transport';
import type { StalenessItem } from './types';

interface ImpactStaleTabProps {
  staleness: StalenessItem[];
  radarReport?: ChangeRadarReportView | null;
  busy: boolean;
  onReverifyStale: () => void;
  onScanRadar?: () => void;
}

const VERDICT_STYLE: Record<ChangeRadarFindingView['verdict'], { bg: string; fg: string }> = {
  UPDATE_REQUIRED: { bg: '#fee2e2', fg: '#991b1b' },
  LEGACY_DIVERGENCE: { bg: '#fef3c7', fg: '#92400e' },
  REVERIFY_REQUIRED: { bg: '#dbeafe', fg: '#1e40af' },
  UNMAPPED: { bg: '#f3e8ff', fg: '#6b21a8' },
  NO_CHANGE_NEEDED: { bg: '#dcfce7', fg: '#166534' },
};

export function ImpactStaleTab({
  staleness,
  radarReport,
  busy,
  onReverifyStale,
  onScanRadar,
}: ImpactStaleTabProps) {
  const [verdictFilter, setVerdictFilter] = useState<'ALL' | ChangeRadarFindingView['verdict']>('ALL');

  const findings = radarReport?.findings ?? [];
  const filteredFindings =
    verdictFilter === 'ALL' ? findings : findings.filter((f) => f.verdict === verdictFilter);

  return (
    <div style={{ flex: 1, overflowY: 'auto', padding: 16, display: 'flex', flexDirection: 'column', gap: 14 }}>
      {/* Section 1: Whole-System Change Radar */}
      <section style={{ border: '1px solid var(--border)', borderRadius: 8, padding: 12, display: 'flex', flexDirection: 'column', gap: 10 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
          <div>
            <h3 style={{ margin: 0, fontSize: 14 }}>Whole-System Change Radar &amp; Impact Triage</h3>
            <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>
              Detects what changed, what else is coupled across planes, what happened to existing subsystems, and whether an update is needed.
            </div>
          </div>
          {onScanRadar && (
            <button type="button" className="badge" style={{ cursor: 'pointer', fontWeight: 700, background: '#dbeafe', color: '#1e40af' }} onClick={onScanRadar} disabled={busy}>
              Scan Change Radar
            </button>
          )}
        </div>

        {radarReport ? (
          <>
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
              <button
                type="button"
                className="badge"
                style={{ cursor: 'pointer', fontWeight: verdictFilter === 'ALL' ? 700 : 400 }}
                onClick={() => setVerdictFilter('ALL')}
              >
                ALL ({findings.length})
              </button>
              {(Object.keys(VERDICT_STYLE) as Array<ChangeRadarFindingView['verdict']>).map((v) => (
                <button
                  key={v}
                  type="button"
                  className="badge"
                  style={{
                    cursor: 'pointer',
                    background: VERDICT_STYLE[v].bg,
                    color: VERDICT_STYLE[v].fg,
                    fontWeight: verdictFilter === v ? 700 : 500,
                    outline: verdictFilter === v ? '2px solid currentColor' : 'none',
                  }}
                  onClick={() => setVerdictFilter(v)}
                >
                  {v} ({radarReport.summaryByVerdict[v] ?? 0})
                </button>
              ))}
              <span style={{ fontSize: 11, color: 'var(--text-muted)', marginLeft: 'auto' }}>
                Changed files: {radarReport.changedFiles.length} · L3 Graph Stale: {radarReport.graphSnapshotStale ? 'Yes' : 'No'}
              </span>
            </div>

            {filteredFindings.length === 0 ? (
              <div className="badge" style={{ padding: 8 }}>No findings for filter "{verdictFilter}".</div>
            ) : (
              filteredFindings.map((f) => (
                <div key={f.id} style={{ border: '1px solid var(--border)', borderRadius: 6, padding: 10, fontSize: 12 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                    <span>
                      <code>{f.targetPath}</code> <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>({f.plane})</span>
                    </span>
                    <span className="badge" style={{ background: VERDICT_STYLE[f.verdict].bg, color: VERDICT_STYLE[f.verdict].fg }}>
                      {f.verdict}
                    </span>
                  </div>
                  <div style={{ marginTop: 4 }}>{f.whatHappened}</div>
                  <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 3 }}>
                    Action: {f.recommendedAction}
                  </div>
                  {f.triggeredBy.length > 0 && (
                    <div style={{ fontSize: 10, color: 'var(--text-muted)', marginTop: 2 }}>
                      Triggered by: <code>{f.triggeredBy.join(', ')}</code>
                    </div>
                  )}
                </div>
              ))
            )}
          </>
        ) : (
          <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
            Click <strong>Scan Change Radar</strong> (or run <code>npx tsx src/pipeline/cli.ts radar</code>) to inspect cross-plane drift and triage existing components.
          </div>
        )}
      </section>

      {/* Section 2: Pack Fascia Staleness Queue */}
      <section style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <h3 style={{ margin: 0, fontSize: 14 }}>Active Pack Fascia Staleness Queue</h3>
          <button type="button" className="badge" style={{ cursor: 'pointer' }} onClick={onReverifyStale} disabled={busy}>
            Re-verify All Stale
          </button>
        </div>
        {staleness.length === 0 ? (
          <div className="badge" style={{ padding: 10 }}>All nodes, rules, and simulations are clean.</div>
        ) : (
          staleness.map((s) => (
            <div key={s.target_id} style={{ border: '1px solid #f59e0b', borderRadius: 8, padding: 10, fontSize: 12 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <strong>{s.target_id}</strong>
                <span className="badge">{s.severity.toUpperCase()} · {s.status}</span>
              </div>
              <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 4 }}>
                Path: <code>{s.path.join(' → ')}</code>
              </div>
              <div style={{ fontSize: 11, marginTop: 2 }}>
                {s.reason} · Checks: <code>{s.required_checks.join(', ')}</code>
              </div>
            </div>
          ))
        )}
      </section>
    </div>
  );
}
