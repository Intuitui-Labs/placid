import fs from 'node:fs';
import path from 'node:path';
import type { McpServer } from '@modelcontextprotocol/server';
import {
  RESOURCE_MIME_TYPE,
  registerAppResource,
  registerAppTool,
} from '@modelcontextprotocol/ext-apps/server';
import { z } from 'zod';

export const PLACID_APP_RESOURCE_URI = 'ui://placid/atlas.html';

export type SpineFetchFn = (pathname: string, init?: RequestInit) => Promise<string>;

function parseJsonRecord(raw: string): Record<string, unknown> {
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      return parsed as Record<string, unknown>;
    }
    return { items: parsed };
  } catch {
    return { raw };
  }
}

export function resolveMcpAppHtmlPath(repoRoot: string): string {
  const envPath = process.env.PLACID_MCP_APP_HTML;
  if (envPath && fs.existsSync(envPath)) return envPath;
  const candidates = [
    path.resolve(import.meta.dirname, '..', '..', 'dist-mcp', 'index.mcp.html'),
    path.resolve(import.meta.dirname, '..', '..', 'dist-mcp', 'index.html'),
    path.resolve(repoRoot, 'dist-mcp', 'index.mcp.html'),
    path.resolve(repoRoot, 'dist-mcp', 'index.html'),
  ];
  for (const c of candidates) {
    if (fs.existsSync(c)) return c;
  }
  return candidates[0]!;
}

/**
 * Optional SEP-1865 MCP Apps + Antigravity Host UI Adapter layered cleanly on top of Placid's
 * decoupled CLI and standard MCP tools. Non-UI MCP hosts can disable or ignore this layer safely.
 */
export function registerPlacidMcpAppExtension(
  server: McpServer,
  repoRoot: string,
  spineFetch: SpineFetchFn
): void {
  registerAppResource(
    server,
    'Placid Meta-Atlas Workbench',
    PLACID_APP_RESOURCE_URI,
    {
      description: 'Interactive Meta-Atlas canvas, CPM Co-Execution strip, Fascia Ripple Lens, SHACL inspector, and Dynamic Catalog.',
      mimeType: RESOURCE_MIME_TYPE,
      _meta: {
        ui: {
          prefersBorder: false,
        },
      },
    },
    async (uri) => {
      const htmlPath = resolveMcpAppHtmlPath(repoRoot);
      const html = fs.existsSync(htmlPath)
        ? fs.readFileSync(htmlPath, 'utf8')
        : '<!doctype html><html><body><h3>Placid MCP App bundle missing</h3><p>Run <code>pnpm run build:mcp-app</code> inside <code>c:\\projects\\placid</code>.</p></body></html>';
      return {
        contents: [
          {
            uri: uri.href,
            mimeType: RESOURCE_MIME_TYPE,
            text: html,
            _meta: {
              ui: {
                prefersBorder: false,
                csp: {
                  connectDomains: [],
                  resourceDomains: [],
                },
              },
            },
          },
        ],
      };
    }
  );

  // Entrypoint tool (also registered for Antigravity aux_pane & global sidebar navigation).
  registerAppTool(
    server,
    'placid_open_atlas',
    {
      title: 'Placid Meta-Atlas Workbench',
      description:
        'Open the interactive Placid Meta-Atlas UI (canvas, CPM Co-Execution, Fascia Ripple Risk, or Dynamic Catalog) inside chat, side pane, or global workbench.',
      inputSchema: z.object({
        packId: z.string().optional(),
        view: z.enum(['atlas', 'catalog']).optional(),
        subTab: z.enum(['conceptual', 'cpm', 'project', 'impact', 'verify', 'dynamics']).optional(),
        entityId: z.string().optional(),
      }),
      _meta: {
        ui: { resourceUri: PLACID_APP_RESOURCE_URI },
        'com.google.antigravity/ui': {
          entrypoints: [
            { type: 'aux_pane', title: 'Placid Meta-Atlas' },
            { type: 'global', title: 'Placid Workbench' },
          ],
        },
      },
    },
    async ({ packId, view, subTab, entityId }) => {
      const q = packId ? `?pack=${encodeURIComponent(packId)}` : '';
      let frontierText = '';
      let frontierSummary: Record<string, unknown> = {};
      try {
        frontierText = await spineFetch(`/api/engine/agent/frontier${q}`);
        frontierSummary = parseJsonRecord(frontierText);
      } catch (err) {
        frontierSummary = {
          offline: true,
          error: err instanceof Error ? err.message : String(err),
        };
      }

      const structured: Record<string, unknown> = {
        mode: 'placid_workbench',
        packId: packId ?? (typeof frontierSummary.packId === 'string' ? frontierSummary.packId : 'business-erp'),
        view: view ?? 'atlas',
        subTab: subTab ?? 'conceptual',
        entityId: entityId ?? null,
        repoRoot,
        frontier: frontierSummary,
      };

      return {
        content: [
          {
            type: 'text',
            text: JSON.stringify(structured),
          },
        ],
        structuredContent: structured,
      };
    }
  );

  // App-only high-payload & interactive UI tools (hidden from model context so 1 MiB trajectory cap stays clean).
  const appOnlyMeta = {
    ui: {
      resourceUri: PLACID_APP_RESOURCE_URI,
      visibility: ['app' as const],
    },
  };

  registerAppTool(
    server,
    'atlas_app_snapshot',
    {
      title: 'Fetch Full Meta-Atlas UI Snapshot (App Only)',
      description: 'App-only tool fetching complete AtlasSnapshot JSON (holons, relators, stocks, atoms, WBS, Fascia, CPM, staleness).',
      inputSchema: z.object({ packId: z.string().optional() }),
      _meta: appOnlyMeta,
    },
    async ({ packId }) => {
      const q = packId ? `?pack=${encodeURIComponent(packId)}` : '';
      const raw = await spineFetch(`/api/engine/atlas${q}`);
      return {
        content: [{ type: 'text', text: raw }],
        structuredContent: parseJsonRecord(raw),
      };
    }
  );

  registerAppTool(
    server,
    'atlas_app_catalog',
    {
      title: 'Fetch Live System Catalog (App Only)',
      description: 'App-only tool fetching full L0-L5 SystemCatalogResponse with live pulse and optional tool re-probing.',
      inputSchema: z.object({
        packId: z.string().optional(),
        refresh: z.boolean().optional(),
      }),
      _meta: appOnlyMeta,
    },
    async ({ packId, refresh }) => {
      const qs = [packId ? `pack=${encodeURIComponent(packId)}` : '', refresh ? 'refresh=1' : '']
        .filter(Boolean)
        .join('&');
      const raw = await spineFetch(`/api/engine/catalog${qs ? `?${qs}` : ''}`);
      return {
        content: [{ type: 'text', text: raw }],
        structuredContent: parseJsonRecord(raw),
      };
    }
  );

  registerAppTool(
    server,
    'atlas_app_packs',
    {
      title: 'List Loaded Packs (App Only)',
      description: 'App-only tool listing active and available Meta-Atlas domain/code packs.',
      inputSchema: z.object({}),
      _meta: appOnlyMeta,
    },
    async () => {
      const raw = await spineFetch('/api/engine/packs');
      return {
        content: [{ type: 'text', text: raw }],
        structuredContent: parseJsonRecord(raw),
      };
    }
  );

  registerAppTool(
    server,
    'atlas_app_impact_preview',
    {
      title: 'Preview Schedule or Entity Impact (App Only)',
      description: 'App-only tool previewing Fascia blast radius and CPM schedule delta before commit.',
      inputSchema: z.object({
        packId: z.string().optional(),
        sourceId: z.string(),
        schedulePatch: z
          .object({
            taskId: z.string().optional(),
            durationMs: z.number().optional(),
            dependencies: z.array(z.string()).optional(),
          })
          .optional(),
      }),
      _meta: appOnlyMeta,
    },
    async ({ packId, sourceId, schedulePatch }) => {
      const q = packId ? `?pack=${encodeURIComponent(packId)}` : '';
      const raw = await spineFetch(`/api/engine/impact/preview${q}`, {
        method: 'POST',
        body: JSON.stringify({ sourceId, schedulePatch }),
      });
      return {
        content: [{ type: 'text', text: raw }],
        structuredContent: parseJsonRecord(raw),
      };
    }
  );

  registerAppTool(
    server,
    'atlas_app_patch_work_item',
    {
      title: 'Patch WBS Work Item (App Only)',
      description: 'App-only tool updating WBS duration, dependencies, owner_mode, or gate_mode from the UI.',
      inputSchema: z.object({
        packId: z.string().optional(),
        nodeId: z.string(),
        patch: z.record(z.string(), z.unknown()),
      }),
      _meta: appOnlyMeta,
    },
    async ({ packId, nodeId, patch }) => {
      const q = packId ? `?pack=${encodeURIComponent(packId)}` : '';
      const raw = await spineFetch(`/api/engine/work-items/${encodeURIComponent(nodeId)}${q}`, {
        method: 'PATCH',
        body: JSON.stringify(patch),
      });
      return {
        content: [{ type: 'text', text: raw }],
        structuredContent: parseJsonRecord(raw),
      };
    }
  );

  registerAppTool(
    server,
    'atlas_app_verify_jdm',
    {
      title: 'Evaluate GoRules JDM Table (App Only)',
      description: 'App-only tool evaluating a GoRules zen-engine JDM payload from the interactive UI.',
      inputSchema: z.object({
        packId: z.string().optional(),
        payload: z.record(z.string(), z.unknown()),
      }),
      _meta: appOnlyMeta,
    },
    async ({ packId, payload }) => {
      const q = packId ? `?pack=${encodeURIComponent(packId)}` : '';
      const raw = await spineFetch(`/api/engine/verify/jdm${q}`, {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      return {
        content: [{ type: 'text', text: raw }],
        structuredContent: parseJsonRecord(raw),
      };
    }
  );

  registerAppTool(
    server,
    'atlas_app_reverify_stale',
    {
      title: 'Re-verify Stale Targets (App Only)',
      description: 'App-only tool running verifiers on all stale Fascia targets.',
      inputSchema: z.object({ packId: z.string().optional() }),
      _meta: appOnlyMeta,
    },
    async ({ packId }) => {
      const q = packId ? `?pack=${encodeURIComponent(packId)}` : '';
      const raw = await spineFetch(`/api/engine/staleness/reverify${q}`, { method: 'POST' });
      return {
        content: [{ type: 'text', text: raw }],
        structuredContent: parseJsonRecord(raw),
      };
    }
  );

  registerAppTool(
    server,
    'atlas_app_shacl_shapes',
    {
      title: 'Fetch SHACL Shapes Turtle (App Only)',
      description: 'App-only tool loading ontology/meta-constraints.shacl.ttl for SHACL entity forms.',
      inputSchema: z.object({}),
      _meta: appOnlyMeta,
    },
    async () => {
      const turtle = await spineFetch('/api/ontology/shacl');
      return {
        content: [{ type: 'text', text: turtle }],
        structuredContent: { turtle },
      };
    }
  );

  registerAppTool(
    server,
    'atlas_app_entity_ttl',
    {
      title: 'Fetch Entity RDF Turtle (App Only)',
      description: 'App-only tool loading serialized entity Turtle + shapeUri for the SHACL inspector.',
      inputSchema: z.object({
        packId: z.string().optional(),
        entityId: z.string(),
      }),
      _meta: appOnlyMeta,
    },
    async ({ packId, entityId }) => {
      const qs = [
        packId ? `pack=${encodeURIComponent(packId)}` : '',
        `id=${encodeURIComponent(entityId)}`,
      ]
        .filter(Boolean)
        .join('&');
      const raw = await spineFetch(`/api/ontology/entity-ttl?${qs}`);
      return {
        content: [{ type: 'text', text: raw }],
        structuredContent: parseJsonRecord(raw),
      };
    }
  );

  registerAppTool(
    server,
    'atlas_app_project_dashboard',
    {
      title: 'Fetch Project Ops Dashboard (App Only)',
      description: 'App-only tool fetching EVM, PERT, Gantt, RAID, RACI, RTM, Baseline, and Change Requests.',
      inputSchema: z.object({ packId: z.string().optional() }),
      _meta: appOnlyMeta,
    },
    async ({ packId }) => {
      const q = packId ? `?pack=${encodeURIComponent(packId)}` : '';
      const raw = await spineFetch(`/api/engine/project/dashboard${q}`);
      return {
        content: [{ type: 'text', text: raw }],
        structuredContent: parseJsonRecord(raw),
      };
    }
  );

  registerAppTool(
    server,
    'atlas_app_project_baseline',
    {
      title: 'Freeze Project Baseline (App Only)',
      description: 'App-only tool freezing an immutable WBS/CPM/BAC baseline snapshot from the interactive UI.',
      inputSchema: z.object({ packId: z.string().optional() }),
      _meta: appOnlyMeta,
    },
    async ({ packId }) => {
      const q = packId ? `?pack=${encodeURIComponent(packId)}` : '';
      const raw = await spineFetch(`/api/engine/project/baseline${q}`, { method: 'POST' });
      return {
        content: [{ type: 'text', text: raw }],
        structuredContent: parseJsonRecord(raw),
      };
    }
  );

  registerAppTool(
    server,
    'atlas_app_project_cost',
    {
      title: 'Record Task Cost (App Only)',
      description: 'App-only tool updating actual/planned USD cost on a WBS node and refreshing EVM dashboard.',
      inputSchema: z.object({
        packId: z.string().optional(),
        nodeId: z.string(),
        actualCostUsd: z.number(),
        plannedCostUsd: z.number().optional(),
      }),
      _meta: appOnlyMeta,
    },
    async ({ packId, ...body }) => {
      const q = packId ? `?pack=${encodeURIComponent(packId)}` : '';
      const raw = await spineFetch(`/api/engine/project/cost${q}`, {
        method: 'POST',
        body: JSON.stringify(body),
      });
      return {
        content: [{ type: 'text', text: raw }],
        structuredContent: parseJsonRecord(raw),
      };
    }
  );

  registerAppTool(
    server,
    'atlas_app_project_change_request',
    {
      title: 'Propose or Decide Change Request (App Only)',
      description: 'App-only tool managing Change Requests and recalculating project schedule & cost deltas.',
      inputSchema: z.object({
        packId: z.string().optional(),
        action: z.enum(['propose', 'approve', 'reject']).optional(),
        crId: z.string().optional(),
        title: z.string().optional(),
        reason: z.string().optional(),
        targetNodeId: z.string().optional(),
        proposedDurationMs: z.number().optional(),
        costDeltaUsd: z.number().optional(),
        note: z.string().optional(),
      }),
      _meta: appOnlyMeta,
    },
    async ({ packId, ...body }) => {
      const q = packId ? `?pack=${encodeURIComponent(packId)}` : '';
      const raw = await spineFetch(`/api/engine/project/change-request${q}`, {
        method: 'POST',
        body: JSON.stringify(body),
      });
      return {
        content: [{ type: 'text', text: raw }],
        structuredContent: parseJsonRecord(raw),
      };
    }
  );

  registerAppTool(
    server,
    'atlas_app_change_radar',
    {
      title: 'Scan Whole-System Change Radar (App Only)',
      description: 'App-only tool scanning cross-plane drift, parity, and stale code-graph status for the Impact UI tab.',
      inputSchema: z.object({ files: z.array(z.string()).optional() }),
      _meta: appOnlyMeta,
    },
    async ({ files }) => {
      const qs = files && files.length > 0 ? `?files=${encodeURIComponent(files.join(','))}` : '';
      const raw = await spineFetch(`/api/engine/change-radar${qs}`);
      return {
        content: [{ type: 'text', text: raw }],
        structuredContent: parseJsonRecord(raw),
      };
    }
  );
}
