import type { App } from '@modelcontextprotocol/ext-apps';
import type { SystemCatalogResponse } from '@intuitui-labs/placid/browser';
import type { FrontierSummary } from '../viewer/components/CoExecutionRail';
import type { AtlasSnapshot, FasciaExploreData } from '../viewer/renderers/MetaAtlasPanel';
import type {
  ChangeRadarReportView,
  PlacidTransport,
  ProjectDashboardPayload,
} from '../viewer/transport';

async function callToolJson<T>(app: App, name: string, args: Record<string, unknown>): Promise<T> {
  const res = await app.callServerTool({ name, arguments: args });
  if (res.isError) {
    const errText = res.content?.find((c): c is { type: 'text'; text: string } => c.type === 'text')?.text;
    throw new Error(errText ?? `MCP tool "${name}" failed`);
  }
  if (res.structuredContent && typeof res.structuredContent === 'object') {
    return res.structuredContent as T;
  }
  const textPart = res.content?.find((c): c is { type: 'text'; text: string } => c.type === 'text');
  if (!textPart) {
    throw new Error(`MCP tool "${name}" returned empty content`);
  }
  return JSON.parse(textPart.text) as T;
}

export function createMcpPlacidTransport(app: App): PlacidTransport {
  return {
    supportsSse: false,
    getAtlasSnapshot: (packId) => callToolJson<AtlasSnapshot>(app, 'atlas_app_snapshot', { packId }),
    getFrontier: (packId, role) =>
      callToolJson<FrontierSummary>(app, 'atlas_get_frontier', { packId, ...(role ? { role } : {}) }),
    exploreFascia: (packId, entityId, hops = 4) =>
      callToolJson<FasciaExploreData>(app, 'atlas_explore_fascia_impact', { packId, entityId, hops }),
    previewImpact: (packId, body) =>
      callToolJson(app, 'atlas_app_impact_preview', { packId, ...body }),
    patchWorkItem: (packId, nodeId, patch) =>
      callToolJson(app, 'atlas_app_patch_work_item', { packId, nodeId, patch }),
    createWorkItem: (packId, body) =>
      callToolJson(app, 'atlas_create_work_item', {
        packId,
        id: body.id,
        title: body.title,
        parentId: body.parent_id ?? undefined,
        assignedRole: body.assigned_role ?? 'architect',
        durationMs: body.duration_ms ?? 3600000,
        dependencies: body.dependencies ?? [],
      }),
    claimTask: (packId, nodeId, agentId) =>
      callToolJson(app, 'atlas_claim_task', { packId, nodeId, agentId }),
    completeTask: (packId, body) =>
      callToolJson(app, 'atlas_complete_task', { packId, ...body }),
    decideHumanGate: (packId, body) =>
      callToolJson(app, 'atlas_human_decide', { packId, ...body }),
    createEdge: (packId, body) =>
      callToolJson(app, 'atlas_link_entities', {
        packId,
        sourceId: body.source_id,
        targetId: body.target_id,
        edgeType: body.edge_type ?? 'DEPENDS_ON',
        policy: body.propagation_policy ?? 'invalidate',
      }),
    deleteEdge: (packId, edgeId) =>
      callToolJson(app, 'atlas_unlink_entities', { packId, edgeId }),
    reverifyStale: (packId) =>
      callToolJson(app, 'atlas_app_reverify_stale', { packId }),
    verifyAll: (packId) =>
      callToolJson(app, 'atlas_verify', { packId }),
    simulateDynamics: (packId, params) =>
      callToolJson(app, 'atlas_simulate', { packId, params }),
    evaluateJdm: (packId, payload) =>
      callToolJson(app, 'atlas_app_verify_jdm', { packId, payload }),
    getShaclShapes: async () => {
      const data = await callToolJson<{ turtle?: string }>(app, 'atlas_app_shacl_shapes', {});
      return data.turtle ?? '';
    },
    getEntityTurtle: (packId, entityId) =>
      callToolJson(app, 'atlas_app_entity_ttl', { packId, entityId }),
    applyRdfEdit: (packId, targetId, turtle) =>
      callToolJson(app, 'atlas_rdf_apply', { packId, entityId: targetId, turtle }),
    getCatalog: (packId, refresh) =>
      callToolJson<SystemCatalogResponse>(app, 'atlas_app_catalog', { packId, refresh }),
    initPack: (body) =>
      callToolJson(app, 'atlas_init_pack', body as Record<string, unknown>),
    diffPack: (packId) =>
      callToolJson(app, 'atlas_diff_pack', { packId }),
    flushPack: (packId, opts = {}) =>
      callToolJson(app, 'atlas_flush_pack', { packId, ...opts }),
    getWatchStatus: () =>
      callToolJson(app, 'atlas_watch_control', {}),
    toggleWatch: (enabled) =>
      callToolJson(app, 'atlas_watch_control', enabled === undefined ? {} : { enabled }),
    syncGitDiff: (packId) =>
      callToolJson(app, 'atlas_sync_diff', { packId }),
    getProjectDashboard: (packId) =>
      callToolJson<ProjectDashboardPayload>(app, 'atlas_app_project_dashboard', { packId }),
    freezeProjectBaseline: (packId) =>
      callToolJson<{ dashboard: ProjectDashboardPayload }>(app, 'atlas_app_project_baseline', { packId }),
    recordProjectCost: (packId, body) =>
      callToolJson<{ dashboard: ProjectDashboardPayload }>(app, 'atlas_app_project_cost', { packId, ...body }),
    submitChangeRequest: (packId, body) =>
      callToolJson<{ dashboard: ProjectDashboardPayload }>(app, 'atlas_app_project_change_request', {
        packId,
        ...body,
      }),
    getChangeRadar: (files) =>
      callToolJson<ChangeRadarReportView>(app, 'atlas_app_change_radar', files && files.length > 0 ? { files } : {}),
  };
}
