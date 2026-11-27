import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  applyDocumentTheme,
  useApp,
  useHostStyles,
} from '@modelcontextprotocol/ext-apps/react';
import { CatalogWorkspace } from '../viewer/components/CatalogWorkspace';
import { MetaAtlasPanel } from '../viewer/renderers/MetaAtlasPanel';
import { createMcpPlacidTransport } from './McpPlacidTransport';

type McpViewMode = 'atlas' | 'catalog';
type AtlasSubTab = 'conceptual' | 'cpm' | 'project' | 'impact' | 'verify' | 'dynamics';

function toFileUri(repoRoot: string, rawPath: string): string {
  const clean = rawPath.replace(/^file:/i, '').replace(/\\/g, '/').replace(/^\/+/, '');
  const isWinAbs = /^[a-zA-Z]:\//.test(clean);
  if (isWinAbs) {
    return `file:///${clean}`;
  }
  const base = repoRoot.replace(/\\/g, '/').replace(/\/$/, '');
  const joined = `${base}/${clean}`;
  return joined.startsWith('/') ? `file://${joined}` : `file:///${joined}`;
}

export function PlacidMcpApp() {
  const [packId, setPackId] = useState<string>('business-erp');
  const [availablePacks, setAvailablePacks] = useState<string[]>(['business-erp', 'sdlc', 'placid']);
  const [view, setView] = useState<McpViewMode>('atlas');
  const [subTab, setSubTab] = useState<AtlasSubTab>('conceptual');
  const [selectedEntityId, setSelectedEntityId] = useState<string | null>(null);
  const [initialSelectedId, setInitialSelectedId] = useState<string | null>(null);
  const [staleCount, setStaleCount] = useState<number>(0);
  const [repoRoot, setRepoRoot] = useState<string>('c:/projects/placid');
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  const applyPayloadHints = useCallback((raw: Record<string, unknown> | undefined | null) => {
    if (!raw) return;
    if (typeof raw.packId === 'string' && raw.packId.trim()) setPackId(raw.packId);
    if (raw.view === 'catalog' || raw.view === 'atlas') setView(raw.view);
    if (
      raw.subTab === 'conceptual' ||
      raw.subTab === 'cpm' ||
      raw.subTab === 'project' ||
      raw.subTab === 'impact' ||
      raw.subTab === 'verify' ||
      raw.subTab === 'dynamics'
    ) {
      setSubTab(raw.subTab);
    }
    if (typeof raw.entityId === 'string' && raw.entityId.trim()) {
      setInitialSelectedId(raw.entityId);
      setSelectedEntityId(raw.entityId);
    }
    if (typeof raw.repoRoot === 'string' && raw.repoRoot.trim()) {
      setRepoRoot(raw.repoRoot);
    }
  }, []);

  const { app, isConnected, error } = useApp({
    appInfo: { name: 'Placid Meta-Atlas Workbench', version: '0.1.0' },
    capabilities: {},
    onAppCreated: (createdApp) => {
      createdApp.ontoolinput = (params) => {
        applyPayloadHints((params.arguments ?? {}) as Record<string, unknown>);
      };
      createdApp.ontoolresult = (result) => {
        applyPayloadHints((result.structuredContent ?? null) as Record<string, unknown> | null);
      };
      createdApp.ontoolcancelled = (params) => {
        setStatusMsg(params.reason ? `Cancelled: ${params.reason}` : 'Tool call cancelled');
      };
      createdApp.onhostcontextchanged = (ctx) => {
        if (ctx.theme) {
          applyDocumentTheme(ctx.theme);
          document.documentElement.setAttribute('data-theme', ctx.theme);
        }
      };
    },
  });

  useHostStyles(app, app?.getHostContext());

  useEffect(() => {
    if (!app || !isConnected) return;
    const ctx = app.getHostContext();
    if (ctx?.theme) {
      applyDocumentTheme(ctx.theme);
      document.documentElement.setAttribute('data-theme', ctx.theme);
    }
  }, [app, isConnected]);

  const transport = useMemo(() => (app ? createMcpPlacidTransport(app) : null), [app]);

  useEffect(() => {
    if (!app || !isConnected) return;
    void app
      .callServerTool({ name: 'atlas_app_packs', arguments: {} })
      .then((res) => {
        const sc = res.structuredContent as { available?: string[]; activePack?: string } | undefined;
        if (sc?.available && sc.available.length > 0) setAvailablePacks(sc.available);
        if (sc?.activePack) setPackId((prev) => prev || sc.activePack!);
      })
      .catch(() => {});
  }, [app, isConnected]);

  const hostCaps = app?.getHostCapabilities() as Record<string, unknown> | undefined;
  const canUpdateContext = Boolean(hostCaps && 'updateModelContext' in hostCaps && hostCaps.updateModelContext);
  const canSendMessage = Boolean(hostCaps && 'message' in hostCaps && hostCaps.message);

  const handlePackChange = async (nextPack: string) => {
    setPackId(nextPack);
    if (!app) return;
    try {
      await app.callServerTool({ name: 'atlas_switch_pack', arguments: { packId: nextPack, reload: false } });
      setStatusMsg(`Switched pack -> ${nextPack}`);
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : String(err));
    }
  };

  const handleSyncContextToChat = async () => {
    if (!app) return;
    try {
      const frontierRes = await app.callServerTool({ name: 'atlas_get_frontier', arguments: { packId } });
      const frontierText = frontierRes.content?.find((c): c is { type: 'text'; text: string } => c.type === 'text')?.text ?? '';
      await app.updateModelContext({
        content: [
          {
            type: 'text',
            text: `Placid Meta-Atlas active pack="${packId}", view="${view}", selectedEntity="${selectedEntityId ?? 'none'}", staleTargets=${staleCount}.\nFrontier Snapshot:\n${frontierText.slice(0, 2500)}`,
          },
        ],
      });
      setStatusMsg('Synced active selection & frontier to model context');
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : String(err));
    }
  };

  const handleAskAgentExecute = async () => {
    if (!app) return;
    try {
      await app.sendMessage({
        role: 'user',
        content: [
          {
            type: 'text',
            text: selectedEntityId
              ? `Inspect Placid pack "${packId}" entity "${selectedEntityId}" using atlas_explore_fascia_impact and work the ready frontier task via atlas_get_frontier / atlas_claim_task.`
              : `Query Placid pack "${packId}" via atlas_get_frontier and execute the next highest-priority unlocked Critical Path task.`,
          },
        ],
      });
      setStatusMsg('Sent frontier prompt to conversation');
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : String(err));
    }
  };

  const handleOpenRepoFile = async (rawPath: string) => {
    if (!app) return;
    const uri = toFileUri(repoRoot, rawPath);
    try {
      await app.request(
        {
          method: 'com.google.antigravity/toggle-aux-pane',
          params: { tabType: 'fileView', uri },
        } as Parameters<typeof app.request>[0],
        {} as Parameters<typeof app.request>[1]
      );
      setStatusMsg(`Opened ${rawPath} in IDE side pane`);
    } catch {
      setStatusMsg(`File URI: ${uri} (IDE file-pane host extension unavailable here)`);
    }
  };

  if (error) {
    return (
      <div style={{ padding: 18, fontFamily: 'var(--font-sans, system-ui)' }}>
        <div className="badge" style={{ background: '#fee2e2', color: '#991b1b', padding: 10 }}>
          MCP App connection error: {error.message}
        </div>
      </div>
    );
  }

  if (!isConnected || !transport) {
    return (
      <div style={{ padding: 20, fontSize: 13, color: 'var(--text-muted, #64748b)' }}>
        Connecting Placid Meta-Atlas to MCP host...
      </div>
    );
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100vh', minHeight: 540, background: 'var(--bg-app)', color: 'var(--text-main)' }}>
      <header
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: 8,
          padding: '8px 12px',
          borderBottom: '1px solid var(--border-subtle)',
          background: 'var(--bg-panel)',
          flexWrap: 'wrap',
        }}
      >
        <strong style={{ fontSize: 13 }}>Placid Meta-Atlas</strong>
        <select
          aria-label="Active Pack"
          className="placid-input"
          style={{ width: 150, padding: '3px 8px', fontSize: 11.5 }}
          value={packId}
          onChange={(e) => void handlePackChange(e.target.value)}
        >
          {availablePacks.map((p) => (
            <option key={p} value={p}>
              {p}
            </option>
          ))}
        </select>

        <div style={{ display: 'inline-flex', gap: 4 }}>
          <button
            type="button"
            className={`placid-pill-btn ${view === 'atlas' ? 'active' : ''}`}
            onClick={() => setView('atlas')}
          >
            Meta-Atlas &amp; Co-Exec
          </button>
          <button
            type="button"
            className={`placid-pill-btn ${view === 'catalog' ? 'active' : ''}`}
            onClick={() => setView('catalog')}
          >
            Catalog &amp; Ops
          </button>
        </div>

        <div style={{ marginLeft: 'auto', display: 'inline-flex', gap: 6, alignItems: 'center' }}>
          {staleCount > 0 && (
            <span className="badge" style={{ background: '#fef3c7', color: '#92400e' }}>
              ⚠ {staleCount} Stale
            </span>
          )}
          {canUpdateContext && (
            <button type="button" className="placid-pill-btn" onClick={() => void handleSyncContextToChat()}>
              Sync Context
            </button>
          )}
          {canSendMessage && (
            <button type="button" className="placid-pill-btn placid-pill-btn--primary" onClick={() => void handleAskAgentExecute()}>
              Run Frontier in Chat
            </button>
          )}
        </div>
      </header>

      {statusMsg && (
        <div
          style={{
            padding: '4px 12px',
            fontSize: 11,
            background: 'var(--surface-subtle)',
            borderBottom: '1px solid var(--border-subtle)',
            color: 'var(--text-muted)',
          }}
        >
          {statusMsg}
        </div>
      )}

      <div style={{ flex: 1, minHeight: 0, overflow: 'hidden' }}>
        {view === 'atlas' ? (
          <MetaAtlasPanel
            packId={packId}
            initialSubTab={subTab}
            initialSelectedId={initialSelectedId}
            onStaleCountChange={setStaleCount}
            onStatus={setStatusMsg}
            onSelectEntityChange={setSelectedEntityId}
            onOpenRepoFile={(fp) => void handleOpenRepoFile(fp)}
            transport={transport}
          />
        ) : (
          <CatalogWorkspace
            packId={packId}
            disableEventStream
            fetchCatalogFn={(pid, refresh) => transport.getCatalog!(pid, refresh)}
            initPackFn={transport.initPack}
            onChangePack={(next) => void handlePackChange(next)}
            onNavigateWorkspace={() => setView('atlas')}
          />
        )}
      </div>
    </div>
  );
}
