import { useState } from 'react';
import {
  ENGINE_CATALOG,
  type CanvasArrangement,
  type CanvasSkin,
  type EngineBenchmarkMetrics,
  type EngineKind,
} from '../../canvas-core';

interface EngineBenchmarkDrawerProps {
  activeEngine: EngineKind;
  activeSkin: CanvasSkin;
  activeArrangement: CanvasArrangement;
  results: EngineBenchmarkMetrics[];
  onRunBenchmark: (scale: 50 | 500 | 2000) => Promise<void>;
  onSelectWinner: (engine: EngineKind) => void;
  onClose: () => void;
}

export function EngineBenchmarkDrawer({
  activeEngine,
  activeSkin,
  activeArrangement,
  results,
  onRunBenchmark,
  onSelectWinner,
  onClose,
}: EngineBenchmarkDrawerProps) {
  const [scale, setScale] = useState<50 | 500 | 2000>(500);
  const [running, setRunning] = useState(false);
  const [status, setStatus] = useState<string | null>(null);

  const handleRun = async () => {
    setRunning(true);
    setStatus(`Running 3-engine race on ${scale} ${activeSkin} nodes (${activeArrangement}) + 25 burst SSE ticks...`);
    try {
      await onRunBenchmark(scale);
      setStatus(`Completed ${scale}-node 3-engine benchmark.`);
    } catch (err) {
      setStatus(err instanceof Error ? err.message : String(err));
    } finally {
      setRunning(false);
    }
  };

  const fastest =
    results.length > 0
      ? [...results].sort((a, b) => a.p95TickMs - b.p95TickMs || a.mountMs - b.mountMs)[0]
      : null;

  return (
    <aside className="placid-drawer" style={{ width: 'min(560px, calc(100% - 24px))' }} aria-label="Engine Benchmark Race">
      <div style={{ padding: '12px 14px', borderBottom: '1px solid var(--border-subtle)', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <div>
          <strong style={{ fontSize: 13 }}>Svelte 5 vs. Solid 2.0 vs. React 19 Race</strong>
          <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>
            Apples-to-apples over headless <code>@xyflow/system</code> + identical CSS skins
          </div>
        </div>
        <button type="button" className="placid-pill-btn" onClick={onClose}>
          ✕
        </button>
      </div>

      <div style={{ padding: 14, flex: 1, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 12 }}>
        <div style={{ display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap' }}>
          <span style={{ fontSize: 11, color: 'var(--text-muted)', fontWeight: 600 }}>Graph Scale:</span>
          {([50, 500, 2000] as const).map((s) => (
            <button
              key={s}
              type="button"
              className={`placid-pill-btn ${scale === s ? 'active' : ''}`}
              onClick={() => setScale(s)}
              disabled={running}
            >
              {s} nodes
            </button>
          ))}
          <button
            type="button"
            className="placid-pill-btn placid-pill-btn--primary"
            style={{ marginLeft: 'auto' }}
            onClick={() => void handleRun()}
            disabled={running}
          >
            {running ? 'Racing Engines...' : 'Run 3-Engine Race'}
          </button>
        </div>

        {status && (
          <div className="badge" style={{ width: 'fit-content' }}>
            {status}
          </div>
        )}

        {results.length === 0 ? (
          <div style={{ padding: 16, borderRadius: 10, background: 'var(--surface-subtle)', fontSize: 12, color: 'var(--text-muted)' }}>
            Select 50, 500, or 2,000 nodes and run the race. Each engine mounts the exact same ELK layout and executes 25 differential burst mutations simulating Bun SSE propagation ticks.
          </div>
        ) : (
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 11.5 }}>
            <thead>
              <tr style={{ textAlign: 'left', borderBottom: '1px solid var(--border-subtle)', color: 'var(--text-muted)' }}>
                <th style={{ padding: '6px 4px' }}>Engine</th>
                <th style={{ padding: '6px 4px' }}>Mount</th>
                <th style={{ padding: '6px 4px' }}>p50 Tick</th>
                <th style={{ padding: '6px 4px' }}>p95 Tick</th>
                <th style={{ padding: '6px 4px' }}>Est FPS</th>
                <th style={{ padding: '6px 4px' }}>DOM</th>
                <th style={{ padding: '6px 4px' }}>Action</th>
              </tr>
            </thead>
            <tbody>
              {results.map((r) => {
                const meta = ENGINE_CATALOG.find((e) => e.id === r.engine);
                const isWinner = fastest?.engine === r.engine;
                return (
                  <tr
                    key={`${r.engine}-${r.nodeCount}`}
                    style={{
                      borderBottom: '1px solid var(--border-subtle)',
                      background: isWinner ? 'var(--accent-bg)' : undefined,
                    }}
                  >
                    <td style={{ padding: '7px 4px' }}>
                      <strong>{meta?.label ?? r.engine}</strong>
                      {isWinner && (
                        <span className="placid-node-chip" style={{ marginLeft: 6, color: 'var(--accent)' }}>
                          Fastest p95
                        </span>
                      )}
                    </td>
                    <td style={{ padding: '7px 4px' }}>{r.mountMs.toFixed(1)} ms</td>
                    <td style={{ padding: '7px 4px' }}>{r.p50TickMs.toFixed(2)} ms</td>
                    <td style={{ padding: '7px 4px', fontWeight: 700 }}>{r.p95TickMs.toFixed(2)} ms</td>
                    <td style={{ padding: '7px 4px' }}>{r.approxFps}</td>
                    <td style={{ padding: '7px 4px' }}>{r.domNodes}</td>
                    <td style={{ padding: '7px 4px' }}>
                      <button
                        type="button"
                        className={`placid-pill-btn ${activeEngine === r.engine ? 'active' : ''}`}
                        onClick={() => onSelectWinner(r.engine)}
                      >
                        {activeEngine === r.engine ? 'Active' : 'Use'}
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}

        {fastest && (
          <div style={{ padding: 10, borderRadius: 10, border: '1px solid var(--border-subtle)', background: 'var(--surface-elevated)', fontSize: 11.5 }}>
            <strong>Observed Winner ({fastest.nodeCount} nodes):</strong>{' '}
            <code>{fastest.engine}</code> at <strong>{fastest.p95TickMs.toFixed(2)} ms p95</strong> patch time (~{fastest.approxFps} FPS, {fastest.domNodes} DOM nodes).
            <div style={{ marginTop: 4, color: 'var(--text-muted)' }}>
              Active layout cost (shared headless ELK): {fastest.layoutMs.toFixed(1)} ms.
            </div>
          </div>
        )}
      </div>
    </aside>
  );
}
