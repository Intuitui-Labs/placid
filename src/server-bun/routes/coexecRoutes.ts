import type { EditableFacetRole, MetaAtlasStore, WorkGateMode, WorkOwnerMode } from '../db.js';
import { synthesizeFasciaEdges } from '../fascia.js';
import { getPackOrActive, jsonResponse } from '../httpHelpers.js';
import type { ChangePropagator } from '../propagator.js';
import { runPySdSimulation, runZenJdmCheck } from '../verifiers.js';

export async function handleCoexecRoutes(
  req: Request,
  url: URL,
  ctx: {
    repoRoot: string;
    store: MetaAtlasStore;
    propagator: ChangePropagator;
  }
): Promise<Response | null> {
  const { pathname } = url;
  const { repoRoot, store, propagator } = ctx;

  if (pathname === '/api/engine/nodes' && req.method === 'GET') {
    return jsonResponse(store.listWorkNodes(getPackOrActive(store, url)));
  }

  const verMatch = pathname.match(/^\/api\/engine\/nodes\/([^/]+)\/versions$/);
  if (verMatch && req.method === 'GET') {
    return jsonResponse(store.listEntityVersions(getPackOrActive(store, url), decodeURIComponent(verMatch[1]!)));
  }

  const facetMatch = pathname.match(/^\/api\/engine\/nodes\/([^/]+)\/facet\/([a-z_]+)$/);
  if (facetMatch && req.method === 'PATCH') {
    const packId = getPackOrActive(store, url);
    const nodeId = decodeURIComponent(facetMatch[1]!);
    const role = facetMatch[2]! as EditableFacetRole;
    const body = (await req.json()) as { actor_role: string; if_match_etag: string; facet_data: Record<string, unknown> };
    const result = store.patchWorkNodeFacet(packId, nodeId, role, body.actor_role, body.if_match_etag, body.facet_data);
    if (!result.ok) return jsonResponse({ error: result.error }, result.status);
    const prop = propagator.propagateChange(packId, {
      sourceId: nodeId,
      changeType: 'facet_updated',
      summary: `Updated facet "${role}" on "${nodeId}"`,
    });
    return jsonResponse({ node: result.node, impact: prop.impactPlan, cpm: prop.cpm, staleness: prop.staleness });
  }

  if (pathname === '/api/engine/work-items' && req.method === 'POST') {
    const packId = getPackOrActive(store, url);
    try {
      const body = (await req.json()) as {
        id: string;
        title: string;
        parent_id?: string | null;
        assigned_role?: string;
        duration_ms?: number;
        dependencies?: string[];
        owner_mode?: WorkOwnerMode;
        gate_mode?: WorkGateMode;
      };
      const created = store.createWorkItem(packId, body);
      synthesizeFasciaEdges(store, packId);
      const prop = propagator.propagateChange(packId, {
        sourceId: created.node_id,
        changeType: 'work_item_updated',
        summary: `Created work item "${created.title}" (${created.node_id})`,
      });
      return jsonResponse({ node: created, impact: prop.impactPlan, cpm: prop.cpm, staleness: prop.staleness }, 201);
    } catch (err) {
      return jsonResponse({ error: err instanceof Error ? err.message : String(err) }, 400);
    }
  }

  const workItemMatch = pathname.match(/^\/api\/engine\/work-items\/([^/]+)$/);
  if (workItemMatch && req.method === 'PATCH') {
    const packId = getPackOrActive(store, url);
    const nodeId = decodeURIComponent(workItemMatch[1]!);
    try {
      const body = (await req.json()) as {
        duration_ms?: number;
        status?: string;
        dependencies?: string[];
        title?: string;
        owner_mode?: WorkOwnerMode;
        gate_mode?: WorkGateMode;
      };
      const updated = store.updateWorkItemSchedule(packId, nodeId, body);
      synthesizeFasciaEdges(store, packId);
      const prop = propagator.propagateChange(packId, {
        sourceId: nodeId,
        changeType: 'work_item_updated',
        summary: `Updated work item "${nodeId}" (${JSON.stringify(body)})`,
      });
      return jsonResponse({ node: updated, impact: prop.impactPlan, cpm: prop.cpm, staleness: prop.staleness });
    } catch (err) {
      return jsonResponse({ error: err instanceof Error ? err.message : String(err) }, 404);
    }
  }

  if (pathname === '/api/engine/edges' && req.method === 'POST') {
    const packId = getPackOrActive(store, url);
    const body = (await req.json()) as {
      id?: string;
      source_id: string;
      target_id: string;
      edge_type: string;
      propagation_policy?: 'invalidate' | 'recompute' | 'warn';
      weight?: number;
      rationale?: string;
    };
    const edge = {
      id: body.id ?? `user:${body.source_id}->${body.target_id}:${Date.now()}`,
      source_id: body.source_id,
      target_id: body.target_id,
      edge_type: body.edge_type,
      propagation_policy: body.propagation_policy ?? 'invalidate',
      weight: body.weight ?? 1.0,
      rationale: body.rationale ?? `Human/Agent link (${body.edge_type})`,
    };
    store.upsertImpactEdge(packId, edge);
    const prop = propagator.propagateChange(packId, {
      sourceId: edge.source_id,
      changeType: 'graph_mutated',
      summary: `Linked ${edge.source_id} -[${edge.edge_type}]-> ${edge.target_id}`,
    });
    return jsonResponse({ edge, cpm: prop.cpm, staleness: prop.staleness }, 201);
  }

  if (pathname === '/api/engine/edges' && req.method === 'DELETE') {
    const packId = getPackOrActive(store, url);
    const edgeId = url.searchParams.get('id') ?? '';
    const deleted = store.deleteImpactEdge(packId, edgeId);
    if (deleted) propagator.emitPublic(packId, 'graph_mutated', edgeId, { deletedEdgeId: edgeId });
    return jsonResponse({ deleted, edgeId }, deleted ? 200 : 404);
  }

  if (pathname === '/api/engine/impact/explore' && req.method === 'GET') {
    const packId = getPackOrActive(store, url);
    const centerId = url.searchParams.get('id') ?? '';
    const hops = Math.max(1, Math.min(8, Number(url.searchParams.get('hops') ?? 4)));
    if (!centerId) return jsonResponse({ error: 'Query param "id" is required' }, 400);
    return jsonResponse(propagator.exploreFascia(packId, centerId, hops));
  }

  if (pathname === '/api/engine/agent/frontier' && req.method === 'GET') {
    return jsonResponse(propagator.getAgentFrontier(getPackOrActive(store, url), url.searchParams.get('role') ?? undefined));
  }

  if (pathname === '/api/engine/agent/claim' && req.method === 'POST') {
    const packId = getPackOrActive(store, url);
    try {
      const body = (await req.json()) as { nodeId: string; agentId?: string };
      return jsonResponse(propagator.claimTask(packId, body.nodeId, body.agentId ?? 'agent-cli'));
    } catch (err) {
      return jsonResponse({ error: err instanceof Error ? err.message : String(err) }, 409);
    }
  }

  if (pathname === '/api/engine/agent/complete' && req.method === 'POST') {
    const packId = getPackOrActive(store, url);
    try {
      const body = (await req.json()) as { nodeId: string; agentId?: string; summary?: string; runVerifiers?: boolean };
      return jsonResponse(
        await propagator.completeTask(packId, {
          nodeId: body.nodeId,
          agentId: body.agentId ?? 'agent-cli',
          summary: body.summary ?? 'Completed via agent spine',
          runVerifiers: body.runVerifiers,
        })
      );
    } catch (err) {
      return jsonResponse({ error: err instanceof Error ? err.message : String(err) }, 400);
    }
  }

  if (pathname === '/api/engine/human/decide' && req.method === 'POST') {
    const packId = getPackOrActive(store, url);
    try {
      const body = (await req.json()) as { nodeId: string; decision: 'approve' | 'rework' | 'pause'; note?: string };
      return jsonResponse(propagator.decideHumanGate(packId, body));
    } catch (err) {
      return jsonResponse({ error: err instanceof Error ? err.message : String(err) }, 404);
    }
  }

  const atomMatch = pathname.match(/^\/api\/engine\/atoms\/([^/]+)$/);
  if (atomMatch && req.method === 'PATCH') {
    const packId = getPackOrActive(store, url);
    const atomId = decodeURIComponent(atomMatch[1]!);
    try {
      const body = (await req.json()) as { statement?: string; formal_expr?: string; ruling_status?: 'R' | 'T' };
      const updated = store.updateAtom(packId, atomId, body);
      const prop = propagator.propagateChange(packId, {
        sourceId: atomId,
        changeType: 'atom_updated',
        summary: `Updated atom "${atomId}" (v${updated.version_num})`,
      });
      return jsonResponse({ atom: updated, impact: prop.impactPlan, cpm: prop.cpm, staleness: prop.staleness });
    } catch (err) {
      return jsonResponse({ error: err instanceof Error ? err.message : String(err) }, 404);
    }
  }

  const relatorMatch = pathname.match(/^\/api\/engine\/relators\/([^/]+)$/);
  if (relatorMatch && req.method === 'PATCH') {
    const packId = getPackOrActive(store, url);
    const relatorId = decodeURIComponent(relatorMatch[1]!);
    try {
      const body = (await req.json()) as { state?: string; polarity?: string };
      const updated = store.updateRelator(packId, relatorId, body);
      const prop = propagator.propagateChange(packId, {
        sourceId: relatorId,
        changeType: 'relator_updated',
        summary: `Updated relator "${relatorId}" state="${updated.state ?? ''}"`,
      });
      return jsonResponse({ relator: updated, impact: prop.impactPlan, cpm: prop.cpm, staleness: prop.staleness });
    } catch (err) {
      return jsonResponse({ error: err instanceof Error ? err.message : String(err) }, 404);
    }
  }

  if (pathname === '/api/engine/impact/preview' && req.method === 'POST') {
    const packId = getPackOrActive(store, url);
    const body = (await req.json()) as {
      sourceId: string;
      schedulePatch?: { taskId?: string; durationMs?: number; dependencies?: string[] };
    };
    return jsonResponse(propagator.previewImpact(packId, body.sourceId, body.schedulePatch));
  }

  if (pathname === '/api/engine/staleness' && req.method === 'GET') {
    return jsonResponse(store.listStaleness(getPackOrActive(store, url)));
  }

  if (pathname === '/api/engine/staleness/reverify' && req.method === 'POST') {
    return jsonResponse(await propagator.reverifyStale(getPackOrActive(store, url)));
  }

  if (pathname === '/api/engine/cpm' && req.method === 'GET') {
    return jsonResponse(propagator.getCpmSchedule(getPackOrActive(store, url)));
  }

  if (pathname === '/api/engine/verify/all' && req.method === 'POST') {
    const packId = getPackOrActive(store, url);
    const body = (await req.json().catch(() => ({}))) as {
      verifiers?: Array<'shacl' | 'cue' | 'alloy' | 'jdm' | 'pysd'>;
      cueOverride?: string;
      jdmPayload?: Record<string, unknown>;
      simParams?: Record<string, number>;
    };
    return jsonResponse(await propagator.runVerifiers(packId, body));
  }

  if (pathname === '/api/engine/verify/jdm' && req.method === 'POST') {
    const packId = getPackOrActive(store, url);
    const manifest = store.getPackManifest(packId);
    if (!manifest?.verifiers?.jdm) {
      return jsonResponse({ error: `Pack "${packId}" has no JDM table configured` }, 400);
    }
    const payload = (await req.json()) as Record<string, unknown>;
    return jsonResponse(await runZenJdmCheck(repoRoot, manifest.verifiers.jdm, payload));
  }

  if (pathname === '/api/engine/simulate' && req.method === 'POST') {
    const packId = getPackOrActive(store, url);
    const manifest = store.getPackManifest(packId);
    if (!manifest?.dynamics?.model_file) {
      return jsonResponse({ error: `Pack "${packId}" has no Layer 8 dynamics model configured` }, 400);
    }
    const body = (await req.json().catch(() => ({}))) as { params?: Record<string, number> };
    const params = body.params ?? {};
    const res = await runPySdSimulation(repoRoot, manifest.dynamics.model_file, params);
    if (res.simulation) store.saveSimulationRun(packId, params, res.simulation);
    return jsonResponse(res);
  }

  return null;
}
