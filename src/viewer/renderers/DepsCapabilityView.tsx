import { useCallback, useEffect, useMemo, useState } from 'react';
import { Group, Panel, Separator } from 'react-resizable-panels';
import type { DependencyCapabilityIndex, DependencyCapabilityItem } from '@intuitui-labs/placid/browser';
import type { DependencyScanReport, UpgradeCandidate, UpgradeDryRunPlan } from '@intuitui-labs/placid/deps';

interface DepsCapabilityViewProps {
  initialFilter?: string;
  onSelectConsumerFile: (fileId: string) => void;
}

type DepsSubTab = 'capabilities' | 'upgrades';

const BUCKETS = [
  'ALL',
  'SAFE_PATCH_MINOR',
  'COHORT_SYNC',
  'BLOCKED_24H',
  'MAJOR_REVIEW',
  'HELD_OR_SACRED',
  'UNTRUSTED_PROVENANCE',
  'PRERELEASE_RADAR',
] as const;

export function DepsCapabilityView({ initialFilter = '', onSelectConsumerFile }: DepsCapabilityViewProps) {
  const [subTab, setSubTab] = useState<DepsSubTab>('capabilities');
  const [runtime, setRuntime] = useState<{ repoRoot: string; readOnly: boolean }>({ repoRoot: '', readOnly: true });

  // Installed Capabilities state
  const [index, setIndex] = useState<DependencyCapabilityIndex | null>(null);
  const [query, setQuery] = useState(initialFilter);
  const [selected, setSelected] = useState<DependencyCapabilityItem | null>(null);

  // Upgrades & Radar state
  const [scan, setScan] = useState<DependencyScanReport | null>(null);
  const [scanLoading, setScanLoading] = useState(false);
  const [scanError, setScanError] = useState<string | null>(null);
  const [bucketFilter, setBucketFilter] = useState<string>('ALL');
  const [pickedNames, setPickedNames] = useState<Set<string>>(new Set());
  const [exclude24h, setExclude24h] = useState<Set<string>>(new Set());
  const [dryRunPlan, setDryRunPlan] = useState<UpgradeDryRunPlan | null>(null);
  const [jobLog, setJobLog] = useState<string>('');
  const [jobStatus, setJobStatus] = useState<'idle' | 'running' | 'passed' | 'failed'>('idle');

  useEffect(() => {
    setQuery(initialFilter);
  }, [initialFilter]);

  useEffect(() => {
    void (async () => {
      const [capRes, rtRes] = await Promise.all([fetch('/api/deps-capabilities'), fetch('/api/runtime')]);
      if (rtRes.ok) {
        setRuntime((await rtRes.json()) as { repoRoot: string; readOnly: boolean });
      }
      if (capRes.ok) {
        const data = (await capRes.json()) as DependencyCapabilityIndex;
        setIndex(data);
        if (initialFilter) {
          const hit = data.items.find((i) => i.name === initialFilter);
          if (hit) setSelected(hit);
        } else if (data.items[0]) {
          setSelected(data.items[0]);
        }
      }
    })();
  }, [initialFilter]);

  const loadScan = useCallback(async (forceRefresh = false) => {
    setScanLoading(true);
    setScanError(null);
    setDryRunPlan(null);
    try {
      const res = await fetch(`/api/deps/scan${forceRefresh ? '?refresh=1' : ''}`);
      const data = (await res.json()) as DependencyScanReport & { error?: string };
      if (!res.ok || data.error) throw new Error(data.error ?? `HTTP ${res.status}`);
      setScan(data);
      setPickedNames(new Set(data.candidates.filter((c) => c.safeToAutoApply).map((c) => c.name)));
      setExclude24h(new Set());
    } catch (err) {
      setScanError(err instanceof Error ? err.message : String(err));
    } finally {
      setScanLoading(false);
    }
  }, []);

  useEffect(() => {
    if (subTab === 'upgrades' && !scan && !scanLoading && !scanError) {
      void loadScan(false);
    }
  }, [subTab, scan, scanLoading, scanError, loadScan]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = index?.items ?? [];
    if (!q) return list.slice(0, 50);
    return list
      .filter(
        (i) =>
          i.name.toLowerCase().includes(q) ||
          i.usedSymbols.some((s) => s.toLowerCase().includes(q)) ||
          (i.rnTerrain?.stackLayer?.toLowerCase().includes(q) ?? false) ||
          (i.rnTerrain?.rankClass?.toLowerCase().includes(q) ?? false)
      )
      .slice(0, 50);
  }, [index, query]);

  const visibleCandidates: UpgradeCandidate[] = useMemo(() => {
    if (!scan || bucketFilter === 'PRERELEASE_RADAR') return [];
    return scan.candidates.filter((c) => bucketFilter === 'ALL' || c.bucket === bucketFilter);
  }, [scan, bucketFilter]);

  const selectedPicks = useMemo(
    () => (scan?.candidates ?? []).filter((c) => pickedNames.has(c.name)),
    [scan, pickedNames]
  );

  const handlePreviewPlan = async () => {
    const res = await fetch('/api/deps/plan', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ selections: selectedPicks, exclude24h: Array.from(exclude24h) }),
    });
    if (res.ok) {
      setDryRunPlan((await res.json()) as UpgradeDryRunPlan);
    }
  };

  const handleApply = async () => {
    if (runtime.readOnly || selectedPicks.length === 0) return;
    setJobStatus('running');
    setJobLog(`Starting apply job for ${selectedPicks.length} package(s)...\n`);
    const res = await fetch('/api/deps/apply', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ selections: selectedPicks, exclude24h: Array.from(exclude24h) }),
    });
    const data = (await res.json()) as { jobId?: string; error?: string };
    if (!res.ok || !data.jobId) {
      setJobStatus('failed');
      setJobLog((prev) => prev + (data.error ?? 'Failed to start job'));
      return;
    }

    const timer = setInterval(async () => {
      const jr = (await (await fetch(`/api/deps/job?id=${encodeURIComponent(data.jobId!)}`)).json()) as {
        status: 'running' | 'passed' | 'failed';
        currentStep: string;
        logs: string;
      };
      setJobLog(`[${jr.status.toUpperCase()}] ${jr.currentStep}\n\n${jr.logs}`);
      if (jr.status !== 'running') {
        clearInterval(timer);
        setJobStatus(jr.status);
        if (jr.status === 'passed') {
          void loadScan(true);
        }
      }
    }, 1500);
  };

  return (
    <div style={{ height: '100%', width: '100%', display: 'flex', flexDirection: 'column', minHeight: 0 }}>
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          padding: '8px 12px',
          borderBottom: '1px solid var(--border)',
          background: 'var(--bg-panel)',
          gap: 12,
          flexWrap: 'wrap',
        }}
      >
        <div style={{ display: 'flex', gap: 8 }}>
          <button
            className={subTab === 'capabilities' ? 'active' : ''}
            onClick={() => setSubTab('capabilities')}
            style={{ padding: '5px 10px', fontSize: 12 }}
          >
            📦 Installed Capabilities ({index?.totalDeps ?? '...'})
          </button>
          <button
            className={subTab === 'upgrades' ? 'active' : ''}
            onClick={() => setSubTab('upgrades')}
            style={{ padding: '5px 10px', fontSize: 12 }}
          >
            🚀 Upgrades &amp; Radar {scan ? `(${scan.summary.totalUpdates})` : ''}
          </button>
        </div>
        <div style={{ fontSize: 11, color: 'var(--text-muted)', display: 'flex', gap: 8, alignItems: 'center' }}>
          <span>Repo: <code>{runtime.repoRoot || '...'}</code></span>
          <span className="badge" style={{ color: runtime.readOnly ? '#d97706' : '#16a34a' }}>
            {runtime.readOnly ? 'Read-Only Mode' : 'Mutations Enabled'}
          </span>
        </div>
      </div>

      {subTab === 'capabilities' ? (
        <Group orientation="horizontal" style={{ flex: 1, width: '100%', minHeight: 0 }}>
          <Panel id="deps-list" defaultSize="32%" minSize="20%" maxSize="50%">
            <div style={{ height: '100%', display: 'flex', flexDirection: 'column', minHeight: 0, background: 'var(--bg-panel)' }}>
              <div style={{ padding: 12, borderBottom: '1px solid var(--border)', display: 'flex', flexDirection: 'column', gap: 8 }}>
                <strong>Dependency &amp; Capability Index ({index?.totalDeps ?? '...'})</strong>
                <input
                  type="text"
                  placeholder="Filter package, symbol, or RN layer..."
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  style={{
                    padding: '6px 8px',
                    borderRadius: 6,
                    border: '1px solid var(--border)',
                    background: 'var(--bg-item)',
                    color: 'var(--text-main)',
                    fontSize: 12,
                  }}
                />
              </div>
              <div style={{ flex: 1, overflowY: 'auto', padding: 8 }}>
                <ul className="list">
                  {filtered.map((item) => (
                    <li
                      key={item.name}
                      className="clickable"
                      onClick={() => setSelected(item)}
                      style={{
                        fontWeight: selected?.name === item.name ? 700 : 400,
                        background: selected?.name === item.name ? 'var(--accent-soft)' : undefined,
                      }}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', gap: 6 }}>
                        <span>{item.name}</span>
                        <span className="badge">{item.versions[0] ?? 'unknown'}</span>
                      </div>
                      <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 2 }}>
                        {item.usedSymbols.length} symbols · {item.consumerFiles.length} files
                        {item.rnTerrain?.stackLayer ? ` · ${item.rnTerrain.stackLayer}` : ''}
                      </div>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </Panel>
          <Separator className="resize-handle" />
          <Panel id="deps-detail" defaultSize="68%">
            <div style={{ height: '100%', overflowY: 'auto', padding: 16 }}>
              {selected ? (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                  <div>
                    <h3 style={{ margin: 0 }}>{selected.name}</h3>
                    <div style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 4 }}>
                      Declared versions: {selected.versions.join(', ')} · Packages: {selected.declaredIn.join(', ')}
                    </div>
                  </div>

                  {selected.rnTerrain && (
                    <div style={{ padding: 12, borderRadius: 8, border: '1px solid var(--border)', background: 'var(--bg-item)', display: 'flex', flexDirection: 'column', gap: 8 }}>
                      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
                        <strong>RN Terrain Intelligence</strong>
                        {selected.rnTerrain.stackLayer && <span className="badge">{selected.rnTerrain.stackLayer}</span>}
                        {selected.rnTerrain.rankClass && <span className="badge">Rank: {selected.rnTerrain.rankClass}</span>}
                        {selected.rnTerrain.npmLatest && <span className="badge">npm latest: {selected.rnTerrain.npmLatest}</span>}
                        {selected.rnTerrain.isNative && <span className="badge">Native Module</span>}
                        {selected.rnTerrain.deprecated && (
                          <span className="badge" style={{ color: '#e11d48' }}>Deprecated</span>
                        )}
                      </div>

                      {selected.rnTerrain.healthSignals.length > 0 && (
                        <div>
                          <div style={{ fontSize: 12, fontWeight: 600, marginBottom: 4 }}>
                            Health Signals ({selected.rnTerrain.healthSignals.length})
                          </div>
                          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                            {selected.rnTerrain.healthSignals.map((hs, idx) => (
                              <span key={`${hs.group}-${hs.signal}-${idx}`} className="badge">
                                {hs.group}.{hs.signal}: {hs.value}{hs.unit ? ` ${hs.unit}` : ''}
                              </span>
                            ))}
                          </div>
                        </div>
                      )}

                      {selected.rnTerrain.changes.length > 0 && (
                        <div>
                          <div style={{ fontSize: 12, fontWeight: 600, marginBottom: 4 }}>
                            Chronos Changes ({selected.rnTerrain.changes.length})
                          </div>
                          <ul className="list">
                            {selected.rnTerrain.changes.slice(0, 6).map((ch, idx) => (
                              <li key={idx}>
                                <strong>{ch.fromVersion} → {ch.toVersion}</strong>{' '}
                                <span className="badge">{ch.changeKind}</span>{' '}
                                <span style={{ color: 'var(--text-muted)' }}>({ch.releaseDate})</span>
                                <div style={{ marginTop: 3 }}>{ch.summary}</div>
                              </li>
                            ))}
                          </ul>
                        </div>
                      )}
                    </div>
                  )}

                  <div>
                    <strong>Capabilities / Symbols Actually Used ({selected.usedSymbols.length})</strong>
                    <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 6 }}>
                      {selected.usedSymbols.length > 0 ? (
                        selected.usedSymbols.slice(0, 40).map((sym) => (
                          <span key={sym} className="badge">{sym}</span>
                        ))
                      ) : (
                        <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                          No direct named ES imports found (may be CLI, side-effect, or config-only).
                        </span>
                      )}
                    </div>
                  </div>

                  <div>
                    <strong>Consumer Files ({selected.consumerFiles.length}) — click to open code</strong>
                    <ul className="list" style={{ marginTop: 6 }}>
                      {selected.consumerFiles.slice(0, 30).map((file) => (
                        <li key={file} className="clickable" onClick={() => onSelectConsumerFile(file)}>
                          📄 {file}
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>
              ) : (
                <p>Loading dependency capability index...</p>
              )}
            </div>
          </Panel>
        </Group>
      ) : (
        <div style={{ flex: 1, overflowY: 'auto', padding: 16, display: 'flex', flexDirection: 'column', gap: 12 }}>
          {scanLoading && <div>Scanning repository dependencies, 24h release-age policy, and prerelease radar...</div>}
          {scanError && <div style={{ color: '#e11d48' }}>Scan error: {scanError}</div>}

          {scan && (
            <>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
                <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                  Toolchain: <strong>Node {scan.toolchain.node ?? 'n/a'}</strong> · <strong>{scan.toolchain.pnpm ?? 'n/a'}</strong> ·
                  Safe: <strong>{scan.summary.safeCount}</strong> · &lt;24h: <strong>{scan.summary.blocked24hCount}</strong> ·
                  Major: <strong>{scan.summary.majorCount}</strong> · Radar: <strong>{scan.summary.prereleaseCount}</strong>
                </div>
                <div style={{ display: 'flex', gap: 8 }}>
                  <button onClick={() => void loadScan(true)} style={{ padding: '5px 10px', fontSize: 12 }}>
                    🔄 Rescan
                  </button>
                  <button
                    onClick={() => setPickedNames(new Set(scan.candidates.filter((c) => c.safeToAutoApply).map((c) => c.name)))}
                    style={{ padding: '5px 10px', fontSize: 12 }}
                  >
                    ✅ Select Safe
                  </button>
                  <button onClick={() => void handlePreviewPlan()} disabled={selectedPicks.length === 0} style={{ padding: '5px 10px', fontSize: 12 }}>
                    📋 Preview Plan ({selectedPicks.length})
                  </button>
                  <button
                    onClick={() => void handleApply()}
                    disabled={runtime.readOnly || selectedPicks.length === 0 || jobStatus === 'running'}
                    title={runtime.readOnly ? 'Set GRAPH_ALLOW_MUTATIONS=true to apply upgrades' : 'Apply selected upgrades'}
                    style={{ padding: '5px 10px', fontSize: 12 }}
                  >
                    ⚡ Apply ({selectedPicks.length})
                  </button>
                </div>
              </div>

              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                {BUCKETS.map((b) => (
                  <button
                    key={b}
                    className={bucketFilter === b ? 'active' : ''}
                    onClick={() => setBucketFilter(b)}
                    style={{ padding: '4px 8px', fontSize: 11 }}
                  >
                    {b}
                  </button>
                ))}
              </div>

              {dryRunPlan && (
                <div style={{ padding: 12, borderRadius: 8, border: '1px solid var(--border)', background: 'var(--bg-item)', fontSize: 12 }}>
                  <strong>Dry-Run Upgrade Plan ({dryRunPlan.changes.length} file changes)</strong>
                  <ul className="list" style={{ marginTop: 6 }}>
                    {dryRunPlan.changes.map((ch, idx) => (
                      <li key={idx}>
                        <code>{ch.file}</code> — <span className="badge">{ch.action}</span> {ch.detail}
                      </li>
                    ))}
                  </ul>
                  {dryRunPlan.commands.length > 0 && (
                    <div style={{ marginTop: 6, color: 'var(--text-muted)' }}>
                      Commands: <code>{dryRunPlan.commands.join(' && ')}</code>
                    </div>
                  )}
                </div>
              )}

              {jobLog && (
                <pre style={{ padding: 10, borderRadius: 6, background: '#0f172a', color: '#e2e8f0', fontSize: 11, maxHeight: 200, overflow: 'auto' }}>
                  {jobLog}
                </pre>
              )}

              {bucketFilter === 'PRERELEASE_RADAR' ? (
                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12 }}>
                  <thead>
                    <tr style={{ textAlign: 'left', borderBottom: '1px solid var(--border)' }}>
                      <th style={{ padding: 6 }}>Package</th>
                      <th>Current</th>
                      <th>Latest</th>
                      <th>Preview Tag</th>
                    </tr>
                  </thead>
                  <tbody>
                    {scan.prereleases.map((p) => (
                      <tr key={p.name} style={{ borderBottom: '1px solid var(--border)' }}>
                        <td style={{ padding: 6 }}><code>{p.name}</code></td>
                        <td>{p.current}</td>
                        <td>{p.latest}</td>
                        <td><span className="badge">{p.previewTag}: {p.preview}</span></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              ) : (
                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12 }}>
                  <thead>
                    <tr style={{ textAlign: 'left', borderBottom: '1px solid var(--border)' }}>
                      <th style={{ padding: 6 }}>Pick</th>
                      <th>Package</th>
                      <th>Current → Target</th>
                      <th>Bucket</th>
                      <th>Reason</th>
                      <th>24h Exclude</th>
                    </tr>
                  </thead>
                  <tbody>
                    {visibleCandidates.map((c) => (
                      <tr key={c.name} style={{ borderBottom: '1px solid var(--border)' }}>
                        <td style={{ padding: 6 }}>
                          <input
                            type="checkbox"
                            checked={pickedNames.has(c.name)}
                            onChange={(e) => {
                              const next = new Set(pickedNames);
                              if (e.target.checked) next.add(c.name);
                              else next.delete(c.name);
                              setPickedNames(next);
                            }}
                          />
                        </td>
                        <td><code>{c.name}</code></td>
                        <td><code>{c.current}</code> → <strong>{c.target}</strong></td>
                        <td><span className="badge">{c.bucket}</span></td>
                        <td style={{ color: 'var(--text-muted)' }}>{c.reason}</td>
                        <td>
                          {c.bucket === 'BLOCKED_24H' ? (
                            <input
                              type="checkbox"
                              checked={exclude24h.has(c.name)}
                              onChange={(e) => {
                                const nextEx = new Set(exclude24h);
                                const nextPick = new Set(pickedNames);
                                if (e.target.checked) {
                                  nextEx.add(c.name);
                                  nextPick.add(c.name);
                                } else {
                                  nextEx.delete(c.name);
                                }
                                setExclude24h(nextEx);
                                setPickedNames(nextPick);
                              }}
                            />
                          ) : '-'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </>
          )}
        </div>
      )}
    </div>
  );
}
