import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  CATALOG_INTENT_META,
  CATALOG_LEVEL_META,
  filterCatalogEntries,
  type CatalogAudience,
  type CatalogIntent,
  type CatalogLevel,
  type SystemCatalogResponse,
} from '@intuitui-labs/placid/browser';
import type { WorkspaceId } from './WorkspaceRail';
import { httpPlacidTransport } from '../transport';

interface CatalogWorkspaceProps {
  packId: string;
  onNavigateWorkspace: (ws: WorkspaceId) => void;
  onChangePack?: (packId: string) => void;
  fetchCatalogFn?: (packId: string, refresh: boolean) => Promise<SystemCatalogResponse>;
  initPackFn?: (body: { packId: string; repoPath?: string; targetId?: string; extract?: boolean }) => Promise<{ packId: string }>;
  disableEventStream?: boolean;
}

const AUDIENCE_LABEL: Record<CatalogAudience, string> = {
  human: '👤 Human',
  agent: '🤖 Agent',
  shared: '⚡ Shared',
};

function statusDotColor(status: string): string {
  if (status === 'active') return '#0ea5e9';
  if (status === 'ready') return '#10b981';
  if (status === 'degraded') return '#f59e0b';
  return '#ef4444';
}

export function CatalogWorkspace({
  packId,
  onNavigateWorkspace,
  onChangePack,
  fetchCatalogFn,
  initPackFn,
  disableEventStream = false,
}: CatalogWorkspaceProps) {
  const [catalog, setCatalog] = useState<SystemCatalogResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [levelFilter, setLevelFilter] = useState<CatalogLevel | 'all'>('all');
  const [audienceFilter, setAudienceFilter] = useState<CatalogAudience | 'all'>('all');
  const [intentFilter, setIntentFilter] = useState<CatalogIntent | 'all'>('all');
  const [query, setQuery] = useState<string>('');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [showInitForm, setShowInitForm] = useState<boolean>(false);
  const [newPackId, setNewPackId] = useState<string>('');
  const [newRepoPath, setNewRepoPath] = useState<string>('');
  const [initBusy, setInitBusy] = useState<boolean>(false);
  const [initStatus, setInitStatus] = useState<string | null>(null);

  const loadCatalog = useCallback(
    async (refresh = false) => {
      try {
        setError(null);
        if (fetchCatalogFn) {
          setCatalog(await fetchCatalogFn(packId, refresh));
          return;
        }
        const q = `pack=${encodeURIComponent(packId)}${refresh ? '&refresh=1' : ''}`;
        const res = await fetch(`/api/engine/catalog?${q}`);
        if (!res.ok) throw new Error(`Catalog HTTP ${res.status}`);
        setCatalog((await res.json()) as SystemCatalogResponse);
      } catch (err) {
        setError(err instanceof Error ? err.message : String(err));
      }
    },
    [packId, fetchCatalogFn]
  );

  useEffect(() => {
    void loadCatalog(false);
  }, [loadCatalog]);

  useEffect(() => {
    if (disableEventStream || typeof EventSource === 'undefined') return;
    const es = new EventSource(`/api/events/stream?pack=${encodeURIComponent(packId)}`);
    const refresh = () => void loadCatalog(false);
    es.addEventListener('staleness_updated', refresh);
    es.addEventListener('verification_completed', refresh);
    es.addEventListener('work_item_updated', refresh);
    es.addEventListener('agent_claimed', refresh);
    es.addEventListener('human_gate_waiting', refresh);
    es.addEventListener('human_gate_resolved', refresh);
    es.addEventListener('graph_mutated', refresh);
    es.addEventListener('rdf_entity_updated', refresh);
    return () => es.close();
  }, [packId, loadCatalog]);

  const filteredEntries = useMemo(() => {
    if (!catalog) return [];
    return filterCatalogEntries(catalog.entries, {
      level: levelFilter,
      audience: audienceFilter,
      intent: intentFilter,
      query,
    });
  }, [catalog, levelFilter, audienceFilter, intentFilter, query]);

  const copyCommand = async (id: string, cmd: string) => {
    try {
      await navigator.clipboard.writeText(cmd);
      setCopiedId(id);
      setTimeout(() => setCopiedId((prev) => (prev === id ? null : prev)), 1500);
    } catch {
      // Ignore clipboard failure
    }
  };

  const handleBootstrapPack = async () => {
    const cleanId = newPackId.trim();
    if (!cleanId) return;
    setInitBusy(true);
    setInitStatus(null);
    try {
      const fn = initPackFn ?? httpPlacidTransport.initPack!;
      await fn({
        packId: cleanId,
        ...(newRepoPath.trim() ? { repoPath: newRepoPath.trim() } : {}),
        extract: false,
      });
      setNewPackId('');
      setNewRepoPath('');
      setShowInitForm(false);
      await loadCatalog(true);
      onChangePack?.(cleanId);
      setInitStatus(`Bootstrapped & activated "${cleanId}"`);
    } catch (err) {
      setInitStatus(err instanceof Error ? err.message : String(err));
    } finally {
      setInitBusy(false);
    }
  };

  if (error) {
    return (
      <div style={{ padding: 24 }}>
        <div className="badge" style={{ background: '#fee2e2', color: '#991b1b', padding: 12 }}>
          Live Catalog offline ({error}). Ensure Bun spine is running (<code>pnpm run dev:bun</code>).
        </div>
      </div>
    );
  }

  if (!catalog) {
    return <div style={{ padding: 24, fontSize: 13 }}>Introspecting live system capabilities...</div>;
  }

  const { pulse } = catalog;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100%', overflow: 'hidden' }}>
      {/* What's Going On Now — Live Operational Pulse */}
      <div
        style={{
          padding: '12px 16px',
          borderBottom: '1px solid var(--border-subtle)',
          background: 'var(--surface-subtle)',
          display: 'flex',
          flexDirection: 'column',
          gap: 8,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}>
          <div>
            <strong style={{ fontSize: 14 }}>Dynamic System Catalog &amp; Live Operational Pulse</strong>
            <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>
              Introspected live across {catalog.entries.length} capabilities · Pack: <strong>{pulse.packTitle}</strong> ({pulse.packId})
            </div>
          </div>
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
            <span className="badge">
              WBS {pulse.completedCount}/{pulse.totalWorkCount} Done
            </span>
            <span className="badge" style={{ borderColor: '#10b981', color: '#10b981' }}>
              Ready: {pulse.readyCount}
            </span>
            <span className="badge" style={{ borderColor: '#0ea5e9', color: '#0ea5e9' }}>
              Agents Active: {pulse.runningCount}
            </span>
            <span className="badge" style={{ borderColor: '#d97706', color: '#d97706' }}>
              Gates: {pulse.awaitingHumanCount}
            </span>
            {pulse.staleCount > 0 && (
              <span className="badge" style={{ background: 'rgba(245,158,11,0.16)', color: '#d97706' }}>
                ⚠ Stale: {pulse.staleCount}
              </span>
            )}
            <button
              type="button"
              className="placid-pill-btn"
              onClick={() => void loadCatalog(true)}
              title="Re-probe local verifier binaries, packs, and live state"
            >
              ↻ Re-probe Tools
            </button>
            <button
              type="button"
              className={`placid-pill-btn ${showInitForm ? 'active' : ''}`}
              onClick={() => setShowInitForm((v) => !v)}
              title="Bootstrap a new Meta-Atlas codebase pack from any repository path"
            >
              + Bootstrap Repo Pack
            </button>
          </div>
        </div>

        {(showInitForm || initStatus) && (
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center', fontSize: 11.5 }}>
            {showInitForm && (
              <>
                <input
                  className="placid-input"
                  style={{ width: 150, padding: '4px 8px' }}
                  placeholder="pack-id (e.g. my-app)"
                  value={newPackId}
                  onChange={(e) => setNewPackId(e.target.value)}
                />
                <input
                  className="placid-input"
                  style={{ width: 250, padding: '4px 8px' }}
                  placeholder="Optional repo path (default: current)"
                  value={newRepoPath}
                  onChange={(e) => setNewRepoPath(e.target.value)}
                />
                <button
                  type="button"
                  className="placid-pill-btn placid-pill-btn--primary"
                  disabled={initBusy || !newPackId.trim()}
                  onClick={() => void handleBootstrapPack()}
                >
                  {initBusy ? 'Scaffolding...' : 'Create & Activate Pack'}
                </button>
              </>
            )}
            {initStatus && <span style={{ color: 'var(--text-muted)' }}>{initStatus}</span>}
          </div>
        )}

        {(pulse.activeClaims.length > 0 || pulse.waitingGates.length > 0 || pulse.recentEvents.length > 0) && (
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', fontSize: 11 }}>
            {pulse.activeClaims.map((c) => (
              <span key={c.nodeId} className="placid-node-chip" style={{ borderColor: '#0ea5e9', color: '#0ea5e9' }}>
                🤖 {c.claimedBy ?? 'agent'} → {c.nodeId}
              </span>
            ))}
            {pulse.waitingGates.map((g) => (
              <span key={g.nodeId} className="placid-node-chip" style={{ borderColor: '#f59e0b', color: '#d97706' }}>
                ⏳ Awaiting Human: {g.nodeId}
              </span>
            ))}
            {pulse.recentEvents.slice(0, 2).map((ev) => (
              <span key={ev.seqNum} className="placid-node-chip">
                #{ev.seqNum} {ev.eventType}: {ev.sourceId}
              </span>
            ))}
          </div>
        )}
      </div>

      {/* 4-Axis Dynamic Filter Matrix */}
      <div
        style={{
          padding: '10px 16px',
          borderBottom: '1px solid var(--border-subtle)',
          background: 'var(--bg-panel)',
          display: 'flex',
          flexDirection: 'column',
          gap: 8,
        }}
      >
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
          <button
            type="button"
            className={`placid-pill-btn ${levelFilter === 'all' ? 'active' : ''}`}
            onClick={() => setLevelFilter('all')}
          >
            All Levels ({catalog.entries.length})
          </button>
          {CATALOG_LEVEL_META.map((lvl) => (
            <button
              key={lvl.id}
              type="button"
              className={`placid-pill-btn ${levelFilter === lvl.id ? 'active' : ''}`}
              onClick={() => setLevelFilter(lvl.id)}
            >
              {lvl.shortLabel} ({catalog.summaryByLevel[lvl.id]})
            </button>
          ))}
        </div>

        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
          <div style={{ display: 'inline-flex', gap: 4, alignItems: 'center' }}>
            <span style={{ fontSize: 11, fontWeight: 600, color: 'var(--text-muted)' }}>Actor:</span>
            {(['all', 'human', 'agent', 'shared'] as const).map((aud) => (
              <button
                key={aud}
                type="button"
                className={`placid-pill-btn ${audienceFilter === aud ? 'active' : ''}`}
                onClick={() => setAudienceFilter(aud)}
              >
                {aud === 'all' ? 'All' : `${AUDIENCE_LABEL[aud]} (${catalog.summaryByAudience[aud]})`}
              </button>
            ))}
          </div>

          <select
            aria-label="Filter by Intent"
            className="placid-input"
            style={{ width: 175, padding: '4px 8px' }}
            value={intentFilter}
            onChange={(e) => setIntentFilter(e.target.value as CatalogIntent | 'all')}
          >
            <option value="all">All Intents</option>
            {CATALOG_INTENT_META.map((it) => (
              <option key={it.id} value={it.id}>
                {it.label} ({catalog.summaryByIntent[it.id]})
              </option>
            ))}
          </select>

          <input
            type="search"
            className="placid-input"
            style={{ width: 220, padding: '4px 10px', marginLeft: 'auto' }}
            placeholder="Filter tools, packs, intents..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>
      </div>

      {/* Capability Cards + Live Recent Events Split */}
      <div style={{ flex: 1, minHeight: 0, display: 'flex', overflow: 'hidden' }}>
        <div
          style={{
            flex: 1,
            overflowY: 'auto',
            padding: 16,
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fill, minmax(300px, 1fr))',
            gap: 12,
            alignContent: 'start',
          }}
        >
          {filteredEntries.map((entry) => {
            const cmdSnippet = entry.invocation?.cli ?? entry.invocation?.mcp ?? entry.invocation?.http;
            return (
              <div
                key={entry.id}
                style={{
                  border: '1px solid var(--border-subtle)',
                  borderRadius: 12,
                  padding: 12,
                  background: 'var(--surface-elevated)',
                  boxShadow: 'var(--shadow-card)',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 6,
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
                  <strong style={{ fontSize: 12.5 }}>{entry.label}</strong>
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, fontSize: 10, color: 'var(--text-muted)' }}>
                    <span className="placid-status-dot" style={{ background: statusDotColor(entry.status) }} />
                    {entry.status}
                  </span>
                </div>

                <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
                  <span className="placid-node-chip">{entry.level}</span>
                  <span className="placid-node-chip">{AUDIENCE_LABEL[entry.audience]}</span>
                  <span className="placid-node-chip">{entry.kind}</span>
                </div>

                <div style={{ fontSize: 11.5, color: 'var(--text-muted)', lineHeight: 1.4 }}>{entry.description}</div>

                {entry.metrics && (
                  <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', fontSize: 10.5 }}>
                    {Object.entries(entry.metrics).map(([k, v]) => (
                      <code key={k} style={{ background: 'var(--surface-subtle)', padding: '1px 5px', borderRadius: 4 }}>
                        {k}={String(v)}
                      </code>
                    ))}
                  </div>
                )}

                <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap', marginTop: 2 }}>
                  {entry.intents.map((it) => (
                    <span key={it} className="placid-node-chip" style={{ opacity: 0.85 }}>
                      #{it}
                    </span>
                  ))}
                </div>

                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 'auto', paddingTop: 4 }}>
                  {entry.kind === 'pack' && onChangePack && entry.id.startsWith('pack:') && (
                    <button
                      type="button"
                      className="placid-pill-btn placid-pill-btn--primary"
                      onClick={() => {
                        const targetPack = entry.id.slice('pack:'.length);
                        onChangePack(targetPack);
                        onNavigateWorkspace('atlas');
                      }}
                    >
                      Activate &amp; Open
                    </button>
                  )}
                  {entry.invocation?.uiWorkspace && entry.kind !== 'pack' && (
                    <button
                      type="button"
                      className="placid-pill-btn active"
                      onClick={() => onNavigateWorkspace(entry.invocation!.uiWorkspace as WorkspaceId)}
                    >
                      Open in UI
                    </button>
                  )}
                  {cmdSnippet && (
                    <button
                      type="button"
                      className="placid-pill-btn"
                      onClick={() => void copyCommand(entry.id, cmdSnippet)}
                      title={cmdSnippet}
                    >
                      {copiedId === entry.id ? 'Copied!' : entry.invocation?.mcp ? `MCP: ${entry.invocation.mcp}` : 'Copy Cmd'}
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        {/* Right Live Event Feed ("What's Happening") */}
        <aside
          style={{
            width: 300,
            flexShrink: 0,
            borderLeft: '1px solid var(--border-subtle)',
            background: 'var(--bg-panel)',
            padding: 12,
            overflowY: 'auto',
            display: 'flex',
            flexDirection: 'column',
            gap: 8,
            fontSize: 11.5,
          }}
        >
          <strong>Live Spine Activity (SSE)</strong>
          {pulse.recentEvents.length === 0 ? (
            <div style={{ color: 'var(--text-muted)' }}>No events recorded yet for "{pulse.packId}".</div>
          ) : (
            pulse.recentEvents.map((ev) => (
              <div
                key={ev.seqNum}
                style={{
                  border: '1px solid var(--border-subtle)',
                  borderRadius: 8,
                  padding: 8,
                  background: 'var(--surface-subtle)',
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', fontWeight: 600 }}>
                  <span>{ev.eventType}</span>
                  <span style={{ opacity: 0.65 }}>#{ev.seqNum}</span>
                </div>
                <div style={{ marginTop: 2, color: 'var(--text-muted)', wordBreak: 'break-word' }}>{ev.summary}</div>
              </div>
            ))
          )}
        </aside>
      </div>
    </div>
  );
}
