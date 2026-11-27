import type { MetaAtlasStore } from '../db.js';
import { getPackOrActive, jsonResponse } from '../httpHelpers.js';
import type { ChangePropagator } from '../propagator.js';
import {
  buildGanttBars,
  computeEvmMetrics,
  computePertMetrics,
  deriveRaidRegister,
  deriveRtmAndRaci,
  type ProjectWorkItemInput,
} from '../../pipeline/query/projectMetrics.js';

export async function handleProjectRoutes(
  req: Request,
  url: URL,
  ctx: {
    store: MetaAtlasStore;
    propagator: ChangePropagator;
  }
): Promise<Response | null> {
  const { pathname } = url;
  const { store, propagator } = ctx;

  if (!pathname.startsWith('/api/engine/project/')) {
    return null;
  }

  const buildDashboard = (packId: string) => {
    const manifest = store.getPackManifest(packId);
    const workNodes = store.listWorkNodes(packId);
    const cpm = propagator.getCpmSchedule(packId);
    const rulings = store.listRulings(packId);
    const atoms = store.listAtoms(packId);
    const staleness = store.listStaleness(packId);
    const impactEdges = store.listImpactEdges(packId);
    const receipts = store.listVerificationReceipts(packId, 20);
    const activeBaseline = store.getLatestBaseline(packId);
    const changeRequests = store.listChangeRequests(packId);

    const projectInputs: ProjectWorkItemInput[] = workNodes.map((w) => ({
      id: w.node_id,
      title: w.title,
      status: w.status,
      assigned_role: w.assigned_role,
      duration_ms: w.duration_ms,
      optimistic_ms: w.optimistic_ms,
      most_likely_ms: w.most_likely_ms,
      pessimistic_ms: w.pessimistic_ms,
      planned_cost_usd: w.planned_cost_usd,
      actual_cost_usd: w.actual_cost_usd,
      dependencies: w.dependencies,
      gate_mode: w.gate_mode,
    }));

    const pert = computePertMetrics(projectInputs, cpm);
    const evm = computeEvmMetrics(projectInputs, manifest?.project_envelope, activeBaseline?.baseline_bac_usd);
    const raid = deriveRaidRegister({
      tasks: projectInputs,
      pert,
      rulings,
      staleness,
      impactEdges,
    });
    const verifiersPassed = receipts.length > 0 && receipts.slice(0, 4).every((r) => r.passed);
    const { rtm, raci } = deriveRtmAndRaci({
      tasks: projectInputs,
      atoms,
      staleness,
      verifiersPassed,
    });
    const gantt = buildGanttBars(projectInputs, cpm, manifest?.project_envelope);

    return {
      packId,
      projectEnvelope: manifest?.project_envelope ?? null,
      activeBaseline,
      changeRequests,
      cpm,
      pert,
      evm,
      gantt,
      raid,
      raci,
      rtm,
    };
  };

  if (pathname === '/api/engine/project/dashboard' && req.method === 'GET') {
    const packId = getPackOrActive(store, url);
    return jsonResponse(buildDashboard(packId));
  }

  if (pathname === '/api/engine/project/baseline' && req.method === 'POST') {
    const packId = getPackOrActive(store, url);
    const dash = buildDashboard(packId);
    const baseline = store.saveProjectBaseline({
      pack_id: packId,
      baseline_duration_ms: dash.cpm.projectDurationMs,
      baseline_bac_usd: dash.evm.bacUsd,
      work_item_ids: dash.gantt.map((g) => g.id),
    });
    store.appendChangeEvent(
      packId,
      'project_baseline_frozen',
      baseline.baseline_id,
      baseline as unknown as Record<string, unknown>
    );
    return jsonResponse({ baseline, dashboard: buildDashboard(packId) });
  }

  if (pathname === '/api/engine/project/cost' && req.method === 'POST') {
    const packId = getPackOrActive(store, url);
    const body = (await req.json()) as { nodeId: string; actualCostUsd: number; plannedCostUsd?: number };
    const updated = store.updateWorkItemCost(packId, body.nodeId, body.actualCostUsd, body.plannedCostUsd);
    return jsonResponse({ node: updated, dashboard: buildDashboard(packId) });
  }

  if (pathname === '/api/engine/project/change-request' && req.method === 'POST') {
    const packId = getPackOrActive(store, url);
    const body = (await req.json()) as {
      action?: 'propose' | 'approve' | 'reject';
      crId?: string;
      title?: string;
      reason?: string;
      requestedByRole?: string;
      targetNodeId?: string;
      proposedDurationMs?: number;
      costDeltaUsd?: number;
      note?: string;
    };
    const action = body.action ?? 'propose';

    if (action === 'approve' || action === 'reject') {
      if (!body.crId) {
        return jsonResponse({ error: 'crId is required to approve or reject a ChangeRequest' }, 400);
      }
      const decided = store.decideChangeRequest(
        packId,
        body.crId,
        action === 'approve' ? 'approved' : 'rejected',
        body.note
      );
      store.appendChangeEvent(
        packId,
        `change_request_${decided.status}`,
        decided.cr_id,
        decided as unknown as Record<string, unknown>
      );
      return jsonResponse({ changeRequest: decided, dashboard: buildDashboard(packId) });
    }

    let scheduleDeltaMs = 0;
    let staleImpactCount = 0;
    if (body.targetNodeId) {
      const preview = propagator.previewImpact(
        packId,
        body.targetNodeId,
        body.proposedDurationMs !== undefined
          ? { taskId: body.targetNodeId, durationMs: body.proposedDurationMs }
          : undefined
      );
      scheduleDeltaMs = preview.scheduleDelta?.projectDeltaMs ?? 0;
      staleImpactCount = preview.impactPlan.impacted.length;
    }

    const cr = store.createChangeRequest({
      pack_id: packId,
      title: body.title ?? `Change Request on ${body.targetNodeId ?? packId}`,
      reason: body.reason ?? 'Scope or schedule adjustment',
      requested_by_role: body.requestedByRole ?? 'pm',
      target_node_id: body.targetNodeId ?? null,
      schedule_delta_ms: scheduleDeltaMs,
      cost_delta_usd: body.costDeltaUsd ?? 0,
      stale_impact_count: staleImpactCount,
    });
    store.appendChangeEvent(
      packId,
      'change_request_proposed',
      cr.cr_id,
      cr as unknown as Record<string, unknown>
    );
    return jsonResponse({ changeRequest: cr, dashboard: buildDashboard(packId) });
  }

  return null;
}
