import fs from 'node:fs';
import path from 'node:path';
import { McpServer } from '@modelcontextprotocol/server';
import { StdioServerTransport } from '@modelcontextprotocol/server/stdio';
import { z } from 'zod';
import { runExtractionPipeline } from './cli.js';
import {
  PLACID_APP_RESOURCE_URI,
  registerPlacidMcpAppExtension,
} from './mcpAppExtension.js';
import { queryBlastRadius } from './query/impact.js';
import { loadGraphPolicy } from './policy.js';
import { callSpineText } from './spineClient.js';
import { runShaclValidation, toRdfTurtle } from './storage/backends.js';
import type { CodeGraphDocument, GraphLayer } from './generated/ontology.types.js';

function loadTargetGraph(repoRoot: string, targetId?: string): CodeGraphDocument {
  const policy = loadGraphPolicy(repoRoot);
  const id = targetId ?? policy.activeTarget;
  const jsonPath = path.join(repoRoot, '.tmp', 'graph-output', `graph-${id}.json`);
  if (!fs.existsSync(jsonPath)) {
    throw new Error(`No extracted graph at ${jsonPath}. Run placid extract first.`);
  }
  return JSON.parse(fs.readFileSync(jsonPath, 'utf8')) as CodeGraphDocument;
}

function parseJsonRecordSafe(raw: string): Record<string, unknown> {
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

export interface RegisterPlacidMcpOptions {
  /** Enable optional SEP-1865 MCP Apps UI & Antigravity entrypoints (default: true unless PLACID_MCP_DISABLE_UI=1). */
  enableMcpApp?: boolean;
}

/**
 * Registers all decoupled Placid CLI/Spine tools on any standard MCP server.
 * When `enableMcpApp` is true, layers the optional interactive `ui://placid/atlas.html` adapter cleanly on top.
 */
export function registerGraphTools(
  server: McpServer,
  repoRoot: string,
  options: RegisterPlacidMcpOptions = {}
): void {
  const enableMcpApp = options.enableMcpApp ?? process.env.PLACID_MCP_DISABLE_UI !== '1';
  const uiMeta = (view: 'atlas' | 'catalog', subTab?: string): Record<string, unknown> | undefined =>
    enableMcpApp
      ? {
          ui: { resourceUri: PLACID_APP_RESOURCE_URI },
          placidView: view,
          ...(subTab ? { placidSubTab: subTab } : {}),
        }
      : undefined;

  server.registerTool(
    'graph_extract',
    {
      description: 'Run the codebase graph extraction pipeline (depcruise / SCIP / Tree-sitter / LinkML) for a target slice',
      inputSchema: z.object({
        targetId: z.string().optional(),
        repoRoot: z.string().optional(),
        runShacl: z.boolean().optional(),
      }),
    },
    async ({ targetId, repoRoot: overrideRepo, runShacl }) => {
      const targetRoot = path.resolve(overrideRepo ?? repoRoot);
      const { doc, primaryArtifact, provenanceArtifact } = await runExtractionPipeline({
        repoRoot: targetRoot,
        targetId,
        runShacl,
      });
      const summary = {
        target_id: doc.target_id,
        nodeCount: doc.nodes?.length ?? 0,
        edgeCount: doc.edges?.length ?? 0,
        analyzers_used: doc.analyzers_used,
        primaryArtifact,
        provenanceArtifact,
      };
      return {
        content: [{ type: 'text', text: JSON.stringify(summary, null, 2) }],
        structuredContent: summary,
      };
    }
  );

  server.registerTool(
    'graph_blast_radius',
    {
      description: 'Query N-hop upstream/downstream blast radius for a file or symbol in the ontology graph',
      inputSchema: z.object({
        nodeId: z.string(),
        targetId: z.string().optional(),
        maxDepth: z.number().int().min(1).max(6).default(2),
        layers: z.array(z.string()).optional(),
      }),
    },
    async ({ nodeId, targetId, maxDepth, layers }) => {
      const doc = loadTargetGraph(repoRoot, targetId);
      const result = queryBlastRadius(doc, nodeId, {
        maxDepth,
        layers: layers as GraphLayer[] | undefined,
      });
      return {
        content: [{ type: 'text', text: JSON.stringify(result, null, 2) }],
        structuredContent: result as unknown as Record<string, unknown>,
      };
    }
  );

  server.registerTool(
    'graph_search_nodes',
    {
      description: 'Search nodes in the extracted ontology graph by label or path substring',
      inputSchema: z.object({
        query: z.string(),
        targetId: z.string().optional(),
        limit: z.number().int().min(1).max(100).default(25),
      }),
    },
    async ({ query, targetId, limit }) => {
      const doc = loadTargetGraph(repoRoot, targetId);
      const q = query.toLowerCase();
      const matches = (doc.nodes ?? [])
        .filter((n) => n.id.toLowerCase().includes(q) || n.label.toLowerCase().includes(q))
        .slice(0, limit);
      return {
        content: [{ type: 'text', text: JSON.stringify(matches, null, 2) }],
      };
    }
  );

  server.registerTool(
    'graph_layer_summary',
    {
      description: 'Summarize node/edge counts by layer, source, and confidence for a target slice',
      inputSchema: z.object({
        targetId: z.string().optional(),
      }),
    },
    async ({ targetId }) => {
      const doc = loadTargetGraph(repoRoot, targetId);
      const byLayer: Record<string, number> = {};
      const bySource: Record<string, number> = {};
      for (const e of doc.edges ?? []) {
        byLayer[e.layer] = (byLayer[e.layer] ?? 0) + 1;
        bySource[e.source] = (bySource[e.source] ?? 0) + 1;
      }
      const summary = {
        target_id: doc.target_id,
        generated_at: doc.generated_at,
        analyzers_used: doc.analyzers_used,
        nodeCount: doc.nodes?.length ?? 0,
        edgeCount: doc.edges?.length ?? 0,
        byLayer,
        bySource,
      };
      return {
        content: [{ type: 'text', text: JSON.stringify(summary, null, 2) }],
        structuredContent: summary,
      };
    }
  );

  server.registerTool(
    'graph_validate_shacl',
    {
      description: 'Validate the extracted RDF Turtle graph against W3C SHACL provenance constraints via pySHACL',
      inputSchema: z.object({
        targetId: z.string().optional(),
      }),
    },
    async ({ targetId }) => {
      const policy = loadGraphPolicy(repoRoot);
      const id = targetId ?? policy.activeTarget;
      const doc = loadTargetGraph(repoRoot, id);
      const ttlPath = path.join(repoRoot, '.tmp', 'graph-output', `graph-${id}.ttl`);
      fs.mkdirSync(path.dirname(ttlPath), { recursive: true });
      fs.writeFileSync(ttlPath, toRdfTurtle(doc), 'utf8');
      const packageShacl = path.join(path.resolve(import.meta.dirname, '..'), 'ontology', 'constraints.shacl.ttl');
      const consumerShacl = path.join(repoRoot, policy.ontology.shaclConstraints);
      const shaclPath = fs.existsSync(consumerShacl) ? consumerShacl : packageShacl;
      const report = runShaclValidation({ shaclPath, dataTurtlePath: ttlPath });
      return {
        content: [{ type: 'text', text: JSON.stringify(report, null, 2) }],
      };
    }
  );

  const spineFetch = (pathname: string, init?: RequestInit) =>
    callSpineText(pathname, init, { packageRoot: repoRoot });

  server.registerTool(
    'atlas_get_frontier',
    {
      description:
        'Query the live Bun Meta-Atlas spine for CPM-ordered unlocked tasks, paused human gates, and active constraints (zero-rot live state synced with UI)',
      inputSchema: z.object({
        packId: z.string().optional(),
        role: z.string().optional(),
      }),
      _meta: uiMeta('atlas', 'cpm'),
    },
    async ({ packId, role }) => {
      const q = [packId ? `pack=${encodeURIComponent(packId)}` : '', role ? `role=${encodeURIComponent(role)}` : '']
        .filter(Boolean)
        .join('&');
      const raw = await spineFetch(`/api/engine/agent/frontier${q ? `?${q}` : ''}`);
      return {
        content: [{ type: 'text', text: raw }],
        structuredContent: { view: 'atlas', subTab: 'cpm', ...parseJsonRecordSafe(raw) },
      };
    }
  );

  server.registerTool(
    'atlas_claim_task',
    {
      description: 'Claim a ready WBS task on the live Meta-Atlas spine (moves node to running on canvas via SSE)',
      inputSchema: z.object({
        nodeId: z.string(),
        packId: z.string().optional(),
        agentId: z.string().default('mcp-agent'),
      }),
    },
    async ({ nodeId, packId, agentId }) => {
      const q = packId ? `?pack=${encodeURIComponent(packId)}` : '';
      const raw = await spineFetch(`/api/engine/agent/claim${q}`, {
        method: 'POST',
        body: JSON.stringify({ nodeId, agentId }),
      });
      return {
        content: [{ type: 'text', text: raw }],
        structuredContent: parseJsonRecordSafe(raw),
      };
    }
  );

  server.registerTool(
    'atlas_complete_task',
    {
      description:
        'Submit completed work for a WBS node, run required verifiers, propagate staleness across the Fascia net, or hold at awaiting_human if gated',
      inputSchema: z.object({
        nodeId: z.string(),
        summary: z.string(),
        packId: z.string().optional(),
        agentId: z.string().default('mcp-agent'),
        runVerifiers: z.boolean().default(true),
      }),
    },
    async ({ nodeId, summary, packId, agentId, runVerifiers }) => {
      const q = packId ? `?pack=${encodeURIComponent(packId)}` : '';
      const raw = await spineFetch(`/api/engine/agent/complete${q}`, {
        method: 'POST',
        body: JSON.stringify({ nodeId, summary, agentId, runVerifiers }),
      });
      return {
        content: [{ type: 'text', text: raw }],
        structuredContent: parseJsonRecordSafe(raw),
      };
    }
  );

  server.registerTool(
    'atlas_human_decide',
    {
      description: 'Resolve an awaiting_human or paused WBS gate (approve, rework, or pause) on the live spine',
      inputSchema: z.object({
        nodeId: z.string(),
        decision: z.enum(['approve', 'rework', 'pause']),
        note: z.string().optional(),
        packId: z.string().optional(),
      }),
    },
    async ({ nodeId, decision, note, packId }) => {
      const q = packId ? `?pack=${encodeURIComponent(packId)}` : '';
      const raw = await spineFetch(`/api/engine/human/decide${q}`, {
        method: 'POST',
        body: JSON.stringify({ nodeId, decision, note }),
      });
      return {
        content: [{ type: 'text', text: raw }],
        structuredContent: parseJsonRecordSafe(raw),
      };
    }
  );

  server.registerTool(
    'atlas_explore_fascia_impact',
    {
      description:
        'Traverse the connected bidirectional Fascia net from any node (Holon, Atom, WorkItem, Stock, File) to inspect upstream causes, downstream ripple, boundary crossings, and risk score (0-100)',
      inputSchema: z.object({
        entityId: z.string(),
        packId: z.string().optional(),
        hops: z.number().int().min(1).max(8).default(4),
      }),
      _meta: uiMeta('atlas', 'conceptual'),
    },
    async ({ entityId, packId, hops }) => {
      const q = [packId ? `pack=${encodeURIComponent(packId)}` : '', `id=${encodeURIComponent(entityId)}`, `hops=${hops}`]
        .filter(Boolean)
        .join('&');
      const raw = await spineFetch(`/api/engine/impact/explore?${q}`);
      return {
        content: [{ type: 'text', text: raw }],
        structuredContent: {
          view: 'atlas',
          subTab: 'conceptual',
          packId: packId ?? undefined,
          entityId,
          ...parseJsonRecordSafe(raw),
        },
      };
    }
  );

  server.registerTool(
    'atlas_link_entities',
    {
      description: 'Create a typed bidirectional Fascia link between two entities on the live spine and broadcast to the canvas UI',
      inputSchema: z.object({
        sourceId: z.string(),
        targetId: z.string(),
        edgeType: z.string().default('DEPENDS_ON'),
        policy: z.enum(['invalidate', 'recompute', 'warn']).default('invalidate'),
        packId: z.string().optional(),
      }),
    },
    async ({ sourceId, targetId, edgeType, policy, packId }) => {
      const q = packId ? `?pack=${encodeURIComponent(packId)}` : '';
      const raw = await spineFetch(`/api/engine/edges${q}`, {
        method: 'POST',
        body: JSON.stringify({
          source_id: sourceId,
          target_id: targetId,
          edge_type: edgeType,
          propagation_policy: policy,
        }),
      });
      return {
        content: [{ type: 'text', text: raw }],
        structuredContent: parseJsonRecordSafe(raw),
      };
    }
  );

  server.registerTool(
    'atlas_unlink_entities',
    {
      description: 'Remove an explicit Fascia impact edge by ID on the live spine',
      inputSchema: z.object({
        edgeId: z.string(),
        packId: z.string().optional(),
      }),
    },
    async ({ edgeId, packId }) => {
      const q = [packId ? `pack=${encodeURIComponent(packId)}` : '', `id=${encodeURIComponent(edgeId)}`]
        .filter(Boolean)
        .join('&');
      const raw = await spineFetch(`/api/engine/edges?${q}`, { method: 'DELETE' });
      return {
        content: [{ type: 'text', text: raw }],
        structuredContent: parseJsonRecordSafe(raw),
      };
    }
  );

  server.registerTool(
    'atlas_create_work_item',
    {
      description: 'Add a dynamic WBS task node into the live spine and recompute CPM + Fascia edges',
      inputSchema: z.object({
        id: z.string(),
        title: z.string(),
        parentId: z.string().optional(),
        assignedRole: z.string().default('architect'),
        durationMs: z.number().int().nonnegative().default(3600000),
        dependencies: z.array(z.string()).default([]),
        packId: z.string().optional(),
      }),
    },
    async ({ id, title, parentId, assignedRole, durationMs, dependencies, packId }) => {
      const q = packId ? `?pack=${encodeURIComponent(packId)}` : '';
      const raw = await spineFetch(`/api/engine/work-items${q}`, {
        method: 'POST',
        body: JSON.stringify({
          id,
          title,
          parent_id: parentId ?? null,
          assigned_role: assignedRole,
          duration_ms: durationMs,
          dependencies,
        }),
      });
      return {
        content: [{ type: 'text', text: raw }],
        structuredContent: parseJsonRecordSafe(raw),
      };
    }
  );

  server.registerTool(
    'atlas_verify',
    {
      description: 'Run on-demand verification checks (pySHACL, CUE, Alloy 6, GoRules JDM, PySD) on the active pack',
      inputSchema: z.object({
        packId: z.string().optional(),
        verifiers: z.array(z.enum(['shacl', 'cue', 'alloy', 'jdm', 'pysd'])).optional(),
      }),
    },
    async ({ packId, verifiers }) => {
      const q = packId ? `?pack=${encodeURIComponent(packId)}` : '';
      const raw = await spineFetch(`/api/engine/verify/all${q}`, {
        method: 'POST',
        body: JSON.stringify(verifiers ? { verifiers } : {}),
      });
      return {
        content: [{ type: 'text', text: raw }],
        structuredContent: parseJsonRecordSafe(raw),
      };
    }
  );

  server.registerTool(
    'atlas_simulate',
    {
      description: 'Run Layer-8 PySD stock-flow differential simulation and coarse-graining check with parameter overrides',
      inputSchema: z.object({
        packId: z.string().optional(),
        params: z.record(z.string(), z.number()).default({}),
      }),
    },
    async ({ packId, params }) => {
      const q = packId ? `?pack=${encodeURIComponent(packId)}` : '';
      const raw = await spineFetch(`/api/engine/simulate${q}`, {
        method: 'POST',
        body: JSON.stringify({ params }),
      });
      return {
        content: [{ type: 'text', text: raw }],
        structuredContent: parseJsonRecordSafe(raw),
      };
    }
  );

  server.registerTool(
    'atlas_sparql',
    {
      description: 'Execute a live SPARQL 1.1 SELECT/CONSTRUCT query against Oxigraph for the active pack',
      inputSchema: z.object({
        query: z.string(),
        packId: z.string().optional(),
      }),
    },
    async ({ query, packId }) => {
      const q = packId ? `?pack=${encodeURIComponent(packId)}` : '';
      const raw = await spineFetch(`/api/sparql${q}`, {
        method: 'POST',
        body: JSON.stringify({ query }),
      });
      return {
        content: [{ type: 'text', text: raw }],
        structuredContent: parseJsonRecordSafe(raw),
      };
    }
  );

  server.registerTool(
    'atlas_rdf_apply',
    {
      description: 'Validate RDF Turtle entity changes with pySHACL, commit to SQLite + Oxigraph, and propagate staleness',
      inputSchema: z.object({
        entityId: z.string(),
        turtle: z.string(),
        packId: z.string().optional(),
      }),
    },
    async ({ entityId, turtle, packId }) => {
      const q = packId ? `?pack=${encodeURIComponent(packId)}` : '';
      const raw = await spineFetch(`/api/engine/rdf/apply${q}`, {
        method: 'POST',
        body: JSON.stringify({ targetId: entityId, turtle }),
      });
      return {
        content: [{ type: 'text', text: raw }],
        structuredContent: parseJsonRecordSafe(raw),
      };
    }
  );

  server.registerTool(
    'atlas_mermaid',
    {
      description: 'Export live Meta-Atlas workflow or conceptual graph into synchronized Mermaid diagram syntax',
      inputSchema: z.object({
        packId: z.string().optional(),
        skin: z.enum(['workflow', 'ontology', 'mindmap', 'architecture', 'bpmn']).default('workflow'),
      }),
      _meta: uiMeta('atlas', 'cpm'),
    },
    async ({ packId, skin }) => {
      const q = [packId ? `pack=${encodeURIComponent(packId)}` : '', `skin=${encodeURIComponent(skin)}`]
        .filter(Boolean)
        .join('&');
      const raw = await spineFetch(`/api/engine/mermaid?${q}`);
      return {
        content: [{ type: 'text', text: raw }],
        structuredContent: { view: 'atlas', ...parseJsonRecordSafe(raw) },
      };
    }
  );

  server.registerTool(
    'atlas_switch_pack',
    {
      description: 'Activate or reload a domain/codebase pack on the live Meta-Atlas spine',
      inputSchema: z.object({
        packId: z.string(),
        reload: z.boolean().default(false),
      }),
    },
    async ({ packId, reload }) => {
      const raw = await spineFetch(
        `/api/engine/packs/${encodeURIComponent(packId)}/activate${reload ? '?reload=1' : ''}`,
        { method: 'POST' }
      );
      return {
        content: [{ type: 'text', text: raw }],
      };
    }
  );

  server.registerTool(
    'atlas_init_pack',
    {
      description: 'Bootstrap a new codebase Meta-Atlas pack from any repository structure, optionally extract code graph, and activate it on the spine',
      inputSchema: z.object({
        packId: z.string(),
        repoPath: z.string().optional(),
        targetId: z.string().default('full'),
        title: z.string().optional(),
        overwrite: z.boolean().default(false),
        extract: z.boolean().default(false),
        activate: z.boolean().default(true),
      }),
    },
    async (args) => {
      const raw = await spineFetch('/api/engine/packs/init', {
        method: 'POST',
        body: JSON.stringify(args),
      });
      return {
        content: [{ type: 'text', text: raw }],
        structuredContent: parseJsonRecordSafe(raw),
      };
    }
  );

  server.registerTool(
    'atlas_diff_pack',
    {
      description: 'Diff live SQLite mutations against the version-controlled <pack>.pack.yaml file on disk',
      inputSchema: z.object({
        packId: z.string(),
      }),
    },
    async ({ packId }) => {
      const raw = await spineFetch(`/api/engine/packs/${encodeURIComponent(packId)}/diff`);
      return {
        content: [{ type: 'text', text: raw }],
        structuredContent: parseJsonRecordSafe(raw),
      };
    }
  );

  server.registerTool(
    'atlas_flush_pack',
    {
      description: 'Flush authored live SQLite changes (WBS, atoms, relators, explicit Fascia edges) cleanly back to ontology/packs/<packId>/<packId>.pack.yaml',
      inputSchema: z.object({
        packId: z.string(),
        dryRun: z.boolean().default(false),
        writeTtl: z.boolean().default(false),
      }),
    },
    async ({ packId, dryRun, writeTtl }) => {
      const raw = await spineFetch(`/api/engine/packs/${encodeURIComponent(packId)}/flush`, {
        method: 'POST',
        body: JSON.stringify({ dryRun, writeTtl }),
      });
      return {
        content: [{ type: 'text', text: raw }],
        structuredContent: parseJsonRecordSafe(raw),
      };
    }
  );

  server.registerTool(
    'atlas_sync_diff',
    {
      description: 'Scan dirty workspace files via git status and propagate Fascia downstream staleness for matching holons and verifiers',
      inputSchema: z.object({
        packId: z.string().optional(),
      }),
    },
    async ({ packId }) => {
      const q = packId ? `?pack=${encodeURIComponent(packId)}` : '';
      const raw = await spineFetch(`/api/engine/watch/sync-diff${q}`, { method: 'POST' });
      return {
        content: [{ type: 'text', text: raw }],
        structuredContent: parseJsonRecordSafe(raw),
      };
    }
  );

  server.registerTool(
    'atlas_watch_control',
    {
      description: 'Inspect or toggle the live filesystem watcher that maps disk file saves to Fascia staleness events',
      inputSchema: z.object({
        enabled: z.boolean().optional(),
      }),
    },
    async ({ enabled }) => {
      const raw =
        enabled === undefined
          ? await spineFetch('/api/engine/watch/status')
          : await spineFetch('/api/engine/watch/toggle', {
              method: 'POST',
              body: JSON.stringify({ enabled }),
            });
      return {
        content: [{ type: 'text', text: raw }],
        structuredContent: parseJsonRecordSafe(raw),
      };
    }
  );

  server.registerTool(
    'atlas_catalog',
    {
      description:
        'Query the live dynamic System & Capability Catalog across all L0-L5 levels, audiences (human|agent|shared), intents, tool availability probes, and current operational pulse',
      inputSchema: z.object({
        packId: z.string().optional(),
        level: z.enum(['L0_ontology', 'L1_constraints', 'L2_execution', 'L3_code_graph', 'L4_canvas', 'L5_agent_gateway']).optional(),
        audience: z.enum(['human', 'agent', 'shared']).optional(),
        intent: z.enum(['explore_map', 'author_link', 'execute_wbs', 'ripple_risk', 'verify_invariants', 'simulate_dynamics']).optional(),
        query: z.string().optional(),
        refresh: z.boolean().optional(),
      }),
      _meta: uiMeta('catalog'),
    },
    async ({ packId, level, audience, intent, query, refresh }) => {
      const qs = [
        packId ? `pack=${encodeURIComponent(packId)}` : '',
        level ? `level=${encodeURIComponent(level)}` : '',
        audience ? `audience=${encodeURIComponent(audience)}` : '',
        intent ? `intent=${encodeURIComponent(intent)}` : '',
        query ? `q=${encodeURIComponent(query)}` : '',
        refresh ? 'refresh=1' : '',
      ]
        .filter(Boolean)
        .join('&');
      const raw = await spineFetch(`/api/engine/catalog${qs ? `?${qs}` : ''}`);
      return {
        content: [{ type: 'text', text: raw }],
        structuredContent: { view: 'catalog', ...parseJsonRecordSafe(raw) },
      };
    }
  );

  server.registerTool(
    'atlas_sdlc_context',
    {
      description:
        'Project an SDLC role (pm, ba, architect, backend_dev, qa, sec_eng, sre, etc.) onto its owned artifacts, forbidden mutations, <=5 core capability slots, governing axioms, and handoff gates from the live sdlc ontology pack',
      inputSchema: z.object({
        roleId: z.string().optional(),
        packId: z.string().optional(),
      }),
    },
    async ({ roleId, packId }) => {
      const qs = [roleId ? `role=${encodeURIComponent(roleId)}` : '', packId ? `pack=${encodeURIComponent(packId)}` : '']
        .filter(Boolean)
        .join('&');
      const raw = await spineFetch(`/api/engine/sdlc-context${qs ? `?${qs}` : ''}`);
      return {
        content: [{ type: 'text', text: raw }],
        structuredContent: parseJsonRecordSafe(raw),
      };
    }
  );

  server.registerTool(
    'atlas_role_route',
    {
      description:
        'Evaluate the Tier-0 GoRules JDM dynamic role composition router for a change (change_kind, blast_radius, touches_auth_or_schema, severity) to determine minimal active SDLC roles and gates',
      inputSchema: z.object({
        change_kind: z.enum(['docs_only', 'ui_polish', 'feature', 'hotfix', 'incident']).default('feature'),
        blast_radius: z.number().min(0).default(12),
        touches_auth_or_schema: z.boolean().default(false),
        severity: z.enum(['low', 'medium', 'high', 'sev1']).default('medium'),
      }),
    },
    async (args) => {
      const raw = await spineFetch('/api/engine/role-route', {
        method: 'POST',
        body: JSON.stringify(args),
      });
      return {
        content: [{ type: 'text', text: raw }],
        structuredContent: parseJsonRecordSafe(raw),
      };
    }
  );

  server.registerTool(
    'atlas_project_status',
    {
      description:
        'Retrieve Layer 2 PMBOK/PRINCE2 Project Management dashboard for a pack: EVM (BAC, PV, EV, AC, CPI, SPI, EAC), PERT P50/P80/P90 bounds, Gantt timeline, live RAID register, RACI, RTM, baseline, and Change Requests',
      inputSchema: z.object({
        packId: z.string().optional(),
      }),
    },
    async ({ packId }) => {
      const q = packId ? `?pack=${encodeURIComponent(packId)}` : '';
      const raw = await spineFetch(`/api/engine/project/dashboard${q}`);
      return {
        content: [{ type: 'text', text: raw }],
        structuredContent: parseJsonRecordSafe(raw),
      };
    }
  );

  server.registerTool(
    'atlas_project_baseline',
    {
      description: 'Freeze the current WBS scope, CPM duration, and BAC budget as an immutable ProjectBaseline snapshot',
      inputSchema: z.object({
        packId: z.string().optional(),
      }),
    },
    async ({ packId }) => {
      const q = packId ? `?pack=${encodeURIComponent(packId)}` : '';
      const raw = await spineFetch(`/api/engine/project/baseline${q}`, { method: 'POST' });
      return {
        content: [{ type: 'text', text: raw }],
        structuredContent: parseJsonRecordSafe(raw),
      };
    }
  );

  server.registerTool(
    'atlas_project_cost',
    {
      description: 'Record actual (and optional planned) USD cost on a WBS work item and recompute EVM metrics',
      inputSchema: z.object({
        packId: z.string().optional(),
        nodeId: z.string(),
        actualCostUsd: z.number(),
        plannedCostUsd: z.number().optional(),
      }),
    },
    async ({ packId, nodeId, actualCostUsd, plannedCostUsd }) => {
      const q = packId ? `?pack=${encodeURIComponent(packId)}` : '';
      const raw = await spineFetch(`/api/engine/project/cost${q}`, {
        method: 'POST',
        body: JSON.stringify({ nodeId, actualCostUsd, plannedCostUsd }),
      });
      return {
        content: [{ type: 'text', text: raw }],
        structuredContent: parseJsonRecordSafe(raw),
      };
    }
  );

  server.registerTool(
    'atlas_change_request',
    {
      description: 'Propose, approve, or reject a formal ChangeRequest with automated schedule-delta and stale-impact preview',
      inputSchema: z.object({
        packId: z.string().optional(),
        action: z.enum(['propose', 'approve', 'reject']).default('propose'),
        crId: z.string().optional(),
        title: z.string().optional(),
        reason: z.string().optional(),
        requestedByRole: z.string().optional(),
        targetNodeId: z.string().optional(),
        proposedDurationMs: z.number().optional(),
        costDeltaUsd: z.number().optional(),
        note: z.string().optional(),
      }),
    },
    async ({ packId, ...body }) => {
      const q = packId ? `?pack=${encodeURIComponent(packId)}` : '';
      const raw = await spineFetch(`/api/engine/project/change-request${q}`, {
        method: 'POST',
        body: JSON.stringify(body),
      });
      return {
        content: [{ type: 'text', text: raw }],
        structuredContent: parseJsonRecordSafe(raw),
      };
    }
  );

  server.registerTool(
    'atlas_change_radar',
    {
      description:
        'Run Whole-System Change Radar across all repo planes (L3 imports, LinkML compilation, Bun/MCP/Catalog parity, packs, legacy Python) and classify findings into UPDATE_REQUIRED, LEGACY_DIVERGENCE, REVERIFY_REQUIRED, UNMAPPED, or NO_CHANGE_NEEDED',
      inputSchema: z.object({
        files: z.array(z.string()).optional(),
      }),
      _meta: uiMeta('atlas', 'impact'),
    },
    async ({ files }) => {
      const qs = files && files.length > 0 ? `?files=${encodeURIComponent(files.join(','))}` : '';
      const raw = await spineFetch(`/api/engine/change-radar${qs}`);
      return {
        content: [{ type: 'text', text: raw }],
        structuredContent: parseJsonRecordSafe(raw),
      };
    }
  );

  if (enableMcpApp) {
    registerPlacidMcpAppExtension(server, repoRoot, spineFetch);
  }
}

if (import.meta.url === `file://${process.argv[1]?.replace(/\\/g, '/')}` || process.argv[1]?.endsWith('mcp.ts')) {
  const repoRoot = path.resolve(process.env.GRAPH_TARGET_REPO ?? path.resolve(import.meta.dirname, '..', '..'));
  const disableUi = process.argv.includes('--no-ui') || process.env.PLACID_MCP_DISABLE_UI === '1';
  const server = new McpServer({ name: 'polymath-graph-pipeline', version: '0.1.0' });
  registerGraphTools(server, repoRoot, { enableMcpApp: !disableUi });
  const transport = new StdioServerTransport();
  await server.connect(transport);
}
