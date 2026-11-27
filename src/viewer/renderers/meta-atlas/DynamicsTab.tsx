import type { AtlasSimulation } from './types';

function DynamicsChart({ times, series }: { times: number[]; series: Record<string, number[]> }) {
  const keys = Object.keys(series).filter((k) =>
    ['Inventory_On_Hand', 'Backorder_Queue', 'Fulfillment_Rate', 'Replenishment_Rate'].includes(k)
  );
  const activeKeys = keys.length > 0 ? keys : Object.keys(series).slice(0, 3);
  const colors = ['#0284c7', '#dc2626', '#059669', '#d97706'];
  const allVals = activeKeys.flatMap((k) => series[k] ?? []);
  const maxVal = Math.max(1, ...allVals);
  const width = 640;
  const height = 210;
  const pad = 28;

  return (
    <div style={{ border: '1px solid var(--border)', borderRadius: 8, padding: 12, background: 'var(--bg-panel)' }}>
      <div style={{ display: 'flex', gap: 14, flexWrap: 'wrap', marginBottom: 8, fontSize: 11 }}>
        {activeKeys.map((k, idx) => (
          <span key={k} style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
            <span style={{ width: 10, height: 10, borderRadius: 2, background: colors[idx % colors.length] }} />
            <strong>{k}</strong>
          </span>
        ))}
      </div>
      <svg viewBox={`0 0 ${width} ${height}`} style={{ width: '100%', maxHeight: 220, display: 'block' }}>
        <line x1={pad} y1={height - pad} x2={width - pad} y2={height - pad} stroke="var(--border)" />
        <line x1={pad} y1={pad} x2={pad} y2={height - pad} stroke="var(--border)" />
        {activeKeys.map((k, idx) => {
          const vals = series[k] ?? [];
          if (vals.length < 2) return null;
          const pts = vals
            .map((v, i) => {
              const x = pad + (i / Math.max(1, vals.length - 1)) * (width - pad * 2);
              const y = height - pad - (v / maxVal) * (height - pad * 2);
              return `${x.toFixed(1)},${y.toFixed(1)}`;
            })
            .join(' ');
          return <polyline key={k} fill="none" stroke={colors[idx % colors.length]} strokeWidth={2} points={pts} />;
        })}
        <text x={pad} y={16} fontSize="10" fill="var(--text-muted)">
          max={maxVal.toFixed(1)}
        </text>
        <text x={width - pad - 42} y={height - 8} fontSize="10" fill="var(--text-muted)">
          t={times[0] ?? 0}..{times[times.length - 1] ?? 30}
        </text>
      </svg>
    </div>
  );
}

interface DynamicsTabProps {
  latestSimulation: AtlasSimulation | null;
  leadTimeDays: number;
  demandRate: number;
  busy: boolean;
  onChangeLeadTime: (val: number) => void;
  onChangeDemandRate: (val: number) => void;
  onRunSimulation: () => void;
}

export function DynamicsTab({
  latestSimulation,
  leadTimeDays,
  demandRate,
  busy,
  onChangeLeadTime,
  onChangeDemandRate,
  onRunSimulation,
}: DynamicsTabProps) {
  return (
    <div style={{ flex: 1, overflowY: 'auto', padding: 16, display: 'flex', flexDirection: 'column', gap: 12 }}>
      <h3 style={{ margin: 0, fontSize: 14 }}>Layer 8 Stock-Flow Dynamics (PySD) &amp; Coarse-Graining Validity</h3>
      <div style={{ display: 'flex', gap: 12, alignItems: 'center', flexWrap: 'wrap', fontSize: 12 }}>
        <label>
          Supplier Lead Time (days):{' '}
          <input
            type="number"
            min={1}
            max={30}
            value={leadTimeDays}
            onChange={(e) => onChangeLeadTime(Number(e.target.value))}
            style={{ width: 64, padding: 4 }}
          />
        </label>
        <label>
          Demand Rate (units/day):{' '}
          <input
            type="number"
            min={1}
            max={200}
            value={demandRate}
            onChange={(e) => onChangeDemandRate(Number(e.target.value))}
            style={{ width: 64, padding: 4 }}
          />
        </label>
        <button type="button" className="badge" style={{ cursor: 'pointer' }} onClick={onRunSimulation} disabled={busy}>
          Run PySD Simulation
        </button>
      </div>

      {latestSimulation?.result?.series && latestSimulation.result.times ? (
        <>
          <DynamicsChart times={latestSimulation.result.times} series={latestSimulation.result.series} />
          <div style={{ border: '1px solid var(--border)', borderRadius: 8, padding: 12, fontSize: 12 }}>
            <div>
              <strong>Coarse-Graining Check ({latestSimulation.result.coarseGraining?.checkedVariable}):</strong>{' '}
              max relative divergence = <code>{latestSimulation.result.coarseGraining?.maxRelativeDivergence}</code> (
              {latestSimulation.result.coarseGraining?.validWithinTolerance ? 'VALID' : 'DIVERGED'})
            </div>
            <pre style={{ marginTop: 8, fontSize: 11, background: 'var(--bg-item)', padding: 8, borderRadius: 6 }}>
              {JSON.stringify(latestSimulation.result.finalValues, null, 2)}
            </pre>
          </div>
        </>
      ) : (
        <div className="badge" style={{ padding: 10 }}>Click "Run PySD Simulation" to compute stock-flow trajectories.</div>
      )}
    </div>
  );
}
