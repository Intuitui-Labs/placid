import type { SystemCatalogResponse } from '@intuitui-labs/placid/browser';
import type { FrontierSummary } from './components/CoExecutionRail';
import type { ShaclFormBridge } from './components/ShaclEntityForm';
import type { AtlasSnapshot, FasciaExploreData } from './renderers/MetaAtlasPanel';

export interface PlacidTransport extends ShaclFormBridge {
  /** Whether server push SSE is supported (false in CSP-sandboxed MCP Apps). */
  supportsSse: boolean;
  getAtlasSnapshot: (packId: string) => Promise<AtlasSnapshot>;
  getFrontier: (packId: string, role?: string) => Promise<FrontierSummary>;
  exploreFascia: (packId: string, id: string, hops?: number) => Promise<FasciaExploreData>;
  previewImpact: (
    packId: string,
    body: { sourceId: string; schedulePatch?: { taskId?: string; durationMs?: number; dependencies?: string[] } }
  ) => Promise<{
    impactPlan: { sourceId: string; impacted: Array<{ targetId: string; hop: number; edgeType: string; severity: string; path: string[]; reason: string }> };
    scheduleDelta: { projectDeltaMs: number; newlyCriticalIds: string[] } | null;
  }>;
  patchWorkItem: (
    packId: string,
    nodeId: string,
    patch: Record<string, unknown>
  ) => Promise<unknown>;
  createWorkItem: (packId: string, body: Record<string, unknown>) => Promise<unknown>;
  claimTask: (packId: string, nodeId: string, agentId: string) => Promise<unknown>;
  completeTask: (
    packId: string,
    body: { nodeId: string; agentId: string; summary: string; runVerifiers?: boolean }
  ) => Promise<{ allVerified?: boolean }>;
  decideHumanGate: (
    packId: string,
    body: { nodeId: string; decision: 'approve' | 'rework' | 'pause'; note?: string }
  ) => Promise<unknown>;
  createEdge: (packId: string, body: Record<string, unknown>) => Promise<unknown>;
  deleteEdge: (packId: string, edgeId: string) => Promise<unknown>;
  reverifyStale: (packId: string) => Promise<{ allPassed?: boolean }>;
  verifyAll: (packId: string) => Promise<{ allPassed?: boolean }>;
  simulateDynamics: (packId: string, params: Record<string, number>) => Promise<unknown>;
  evaluateJdm: (packId: string, payload: Record<string, unknown>) => Promise<unknown>;
  getCatalog: (packId: string, refresh: boolean) => Promise<SystemCatalogResponse>;
  initPack: (body: { packId: string; repoPath?: string; targetId?: string; extract?: boolean }) => Promise<{ packId: string }>;
  diffPack: (packId: string) => Promise<{ changed: boolean; addedLines: number; removedLines: number; previewLines: string[]; manifestPath: string }>;
  flushPack: (packId: string, opts?: { dryRun?: boolean; writeTtl?: boolean }) => Promise<{ ok: boolean; manifestPath: string; changed: boolean }>;
  getWatchStatus: () => Promise<{ enabled: boolean }>;
  toggleWatch: (enabled?: boolean) => Promise<{ enabled: boolean }>;
  syncGitDiff: (packId: string) => Promise<{ dirtyFiles: string[]; matchedEntityIds: string[]; staleCount: number }>;
  getProjectDashboard: (packId: string) => Promise<ProjectDashboardPayload>;
  freezeProjectBaseline: (packId: string) => Promise<{ dashboard: ProjectDashboardPayload }>;
  recordProjectCost: (
    packId: string,
    body: { nodeId: string; actualCostUsd: number; plannedCostUsd?: number }
  ) => Promise<{ dashboard: ProjectDashboardPayload }>;
  submitChangeRequest: (
    packId: string,
    body: {
      action?: 'propose' | 'approve' | 'reject';
      crId?: string;
      title?: string;
      reason?: string;
      targetNodeId?: string;
      proposedDurationMs?: number;
      costDeltaUsd?: number;
      note?: string;
    }
  ) => Promise<{ dashboard: ProjectDashboardPayload }>;
  getChangeRadar: (files?: string[]) => Promise<ChangeRadarReportView>;
}

export interface ChangeRadarFindingView {
  id: string;
  targetPath: string;
  plane: string;
  verdict: 'UPDATE_REQUIRED' | 'LEGACY_DIVERGENCE' | 'REVERIFY_REQUIRED' | 'UNMAPPED' | 'NO_CHANGE_NEEDED';
  whatHappened: string;
  recommendedAction: string;
  triggeredBy: string[];
}

export interface ChangeRadarReportView {
  generatedAtUtc: string;
  repoRoot: string;
  changedFiles: string[];
  graphSnapshotStale: boolean;
  summaryByVerdict: Record<ChangeRadarFindingView['verdict'], number>;
  findings: ChangeRadarFindingView[];
}

export interface ProjectDashboardPayload {
  packId: string;
  projectEnvelope: {
    project_id: string;
    title: string;
    business_case_summary: string;
    target_roi_pct?: number;
    budget_at_completion_usd: number;
    schedule_tolerance_pct: number;
    cost_tolerance_pct: number;
    stage_gates?: string[];
  } | null;
  activeBaseline: {
    baseline_id: string;
    frozen_at_utc: string;
    baseline_duration_ms: number;
    baseline_bac_usd: number;
    snapshot_hash: string;
  } | null;
  changeRequests: Array<{
    cr_id: string;
    title: string;
    reason: string;
    requested_by_role: string;
    target_node_id: string | null;
    status: string;
    schedule_delta_ms: number;
    cost_delta_usd: number;
    stale_impact_count: number;
  }>;
  cpm: { projectDurationMs: number; criticalPathIds: string[] };
  pert: {
    expectedDurationMs: number;
    criticalPathStdDevMs: number;
    p50DurationMs: number;
    p80DurationMs: number;
    p90DurationMs: number;
  };
  evm: {
    bacUsd: number;
    pvUsd: number;
    evUsd: number;
    acUsd: number;
    cpi: number;
    spi: number;
    eacUsd: number;
    etcUsd: number;
    vacUsd: number;
    completedTasks: number;
    totalTasks: number;
    toleranceBreaches: string[];
  };
  gantt: Array<{
    id: string;
    title: string;
    assignedRole: string;
    status: string;
    earlyStartMs: number;
    earlyFinishMs: number;
    durationMs: number;
    totalFloatMs: number;
    isCritical: boolean;
    plannedCostUsd: number;
    actualCostUsd: number;
  }>;
  raid: Array<{
    id: string;
    category: 'risk' | 'assumption' | 'issue' | 'dependency';
    title: string;
    severity: string;
    ownerRole: string;
    sourceRef: string;
    status: string;
    mitigation: string;
  }>;
  raci: Array<{
    workItemId: string;
    title: string;
    responsibleRole: string;
    accountableRole: string;
    consultedRoles: string[];
    informedRoles: string[];
    authorityClass: string;
  }>;
  rtm: Array<{
    requirementId: string;
    atomKind: string;
    statement: string;
    rulingStatus: string;
    linkedWorkItems: string[];
    verificationPassed: boolean;
    staleCount: number;
  }>;
}

async function fetchJson<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, init);
  const text = await res.text();
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    parsed = { error: text };
  }
  if (!res.ok) {
    const errMsg =
      typeof parsed === 'object' && parsed && 'error' in parsed
        ? String((parsed as { error: unknown }).error)
        : `HTTP ${res.status}`;
    throw new Error(errMsg);
  }
  return parsed as T;
}

export const httpPlacidTransport: PlacidTransport = {
  supportsSse: true,
  getAtlasSnapshot: (packId) => fetchJson(`/api/engine/atlas?pack=${encodeURIComponent(packId)}`),
  getFrontier: (packId, role) =>
    fetchJson(`/api/engine/agent/frontier?pack=${encodeURIComponent(packId)}${role ? `&role=${encodeURIComponent(role)}` : ''}`),
  exploreFascia: (packId, id, hops = 4) =>
    fetchJson(`/api/engine/impact/explore?pack=${encodeURIComponent(packId)}&id=${encodeURIComponent(id)}&hops=${hops}`),
  previewImpact: (packId, body) =>
    fetchJson(`/api/engine/impact/preview?pack=${encodeURIComponent(packId)}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    }),
  patchWorkItem: (packId, nodeId, patch) =>
    fetchJson(`/api/engine/work-items/${encodeURIComponent(nodeId)}?pack=${encodeURIComponent(packId)}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(patch),
    }),
  createWorkItem: (packId, body) =>
    fetchJson(`/api/engine/work-items?pack=${encodeURIComponent(packId)}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    }),
  claimTask: (packId, nodeId, agentId) =>
    fetchJson(`/api/engine/agent/claim?pack=${encodeURIComponent(packId)}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ nodeId, agentId }),
    }),
  completeTask: (packId, body) =>
    fetchJson(`/api/engine/agent/complete?pack=${encodeURIComponent(packId)}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    }),
  decideHumanGate: (packId, body) =>
    fetchJson(`/api/engine/human/decide?pack=${encodeURIComponent(packId)}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    }),
  createEdge: (packId, body) =>
    fetchJson(`/api/engine/edges?pack=${encodeURIComponent(packId)}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    }),
  deleteEdge: (packId, edgeId) =>
    fetchJson(`/api/engine/edges?pack=${encodeURIComponent(packId)}&id=${encodeURIComponent(edgeId)}`, {
      method: 'DELETE',
    }),
  reverifyStale: (packId) =>
    fetchJson(`/api/engine/staleness/reverify?pack=${encodeURIComponent(packId)}`, { method: 'POST' }),
  verifyAll: (packId) =>
    fetchJson(`/api/engine/verify/all?pack=${encodeURIComponent(packId)}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({}),
    }),
  simulateDynamics: (packId, params) =>
    fetchJson(`/api/engine/simulate?pack=${encodeURIComponent(packId)}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ params }),
    }),
  evaluateJdm: (packId, payload) =>
    fetchJson(`/api/engine/verify/jdm?pack=${encodeURIComponent(packId)}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }),
  getShaclShapes: async () => {
    const res = await fetch('/api/ontology/shacl');
    if (!res.ok) throw new Error(`SHACL shapes HTTP ${res.status}`);
    return res.text();
  },
  getEntityTurtle: (packId, entityId) =>
    fetchJson(`/api/ontology/entity-ttl?pack=${encodeURIComponent(packId)}&id=${encodeURIComponent(entityId)}`),
  applyRdfEdit: (packId, targetId, turtle) =>
    fetchJson(`/api/engine/rdf/apply?pack=${encodeURIComponent(packId)}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ targetId, turtle }),
    }),
  getCatalog: (packId, refresh) =>
    fetchJson(`/api/engine/catalog?pack=${encodeURIComponent(packId)}${refresh ? '&refresh=1' : ''}`),
  initPack: (body) =>
    fetchJson('/api/engine/packs/init', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    }),
  diffPack: (packId) => fetchJson(`/api/engine/packs/${encodeURIComponent(packId)}/diff`),
  flushPack: (packId, opts = {}) =>
    fetchJson(`/api/engine/packs/${encodeURIComponent(packId)}/flush`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(opts),
    }),
  getWatchStatus: () => fetchJson('/api/engine/watch/status'),
  toggleWatch: (enabled) =>
    fetchJson('/api/engine/watch/toggle', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(enabled === undefined ? {} : { enabled }),
    }),
  syncGitDiff: (packId) =>
    fetchJson(`/api/engine/watch/sync-diff?pack=${encodeURIComponent(packId)}`, {
      method: 'POST',
    }),
  getProjectDashboard: (packId) =>
    fetchJson(`/api/engine/project/dashboard?pack=${encodeURIComponent(packId)}`),
  freezeProjectBaseline: (packId) =>
    fetchJson(`/api/engine/project/baseline?pack=${encodeURIComponent(packId)}`, { method: 'POST' }),
  recordProjectCost: (packId, body) =>
    fetchJson(`/api/engine/project/cost?pack=${encodeURIComponent(packId)}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    }),
  submitChangeRequest: (packId, body) =>
    fetchJson(`/api/engine/project/change-request?pack=${encodeURIComponent(packId)}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    }),
  getChangeRadar: (files) =>
    fetchJson(
      `/api/engine/change-radar${files && files.length > 0 ? `?files=${encodeURIComponent(files.join(','))}` : ''}`
    ),
};
