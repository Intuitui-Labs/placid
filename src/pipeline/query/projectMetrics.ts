import type {
  PackAtom,
  PackImpactEdge,
  PackRuling,
  ProjectEnvelopeConfig,
} from '../packTypes.js';
import { RaidCategory } from '../generated/project-kernel.types.js';
import type { CpmScheduleResult } from './cpm.js';
import { resolveRoleProfile, SDLC_ROLE_PROFILES } from '../roleProfiles.js';

export interface ProjectWorkItemInput {
  id: string;
  title: string;
  status: string;
  assigned_role: string;
  duration_ms: number;
  optimistic_ms?: number | null;
  most_likely_ms?: number | null;
  pessimistic_ms?: number | null;
  planned_cost_usd?: number | null;
  actual_cost_usd?: number | null;
  dependencies: string[];
  gate_mode?: string;
}

export interface PertTaskEstimate {
  id: string;
  title: string;
  optimisticMs: number;
  mostLikelyMs: number;
  pessimisticMs: number;
  expectedMs: number;
  stdDevMs: number;
  varianceMs2: number;
  isCritical: boolean;
}

export interface PertSummary {
  expectedDurationMs: number;
  criticalPathStdDevMs: number;
  p50DurationMs: number;
  p80DurationMs: number;
  p90DurationMs: number;
  tasks: PertTaskEstimate[];
}

export interface EvmSummary {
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
  scheduleTolerancePct: number;
  costTolerancePct: number;
  toleranceBreaches: string[];
}

export interface RaidItemView {
  id: string;
  category: RaidCategory | 'risk' | 'assumption' | 'issue' | 'dependency';
  title: string;
  severity: 'low' | 'medium' | 'high' | 'critical';
  ownerRole: string;
  sourceRef: string;
  status: string;
  mitigation: string;
}

export interface RaciRow {
  workItemId: string;
  title: string;
  responsibleRole: string;
  accountableRole: string;
  consultedRoles: string[];
  informedRoles: string[];
  authorityClass: string;
}

export interface RtmRow {
  requirementId: string;
  atomKind: string;
  statement: string;
  rulingStatus: string;
  linkedWorkItems: string[];
  verificationPassed: boolean;
  staleCount: number;
}

export interface GanttBar {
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
  dependencies: string[];
}

export function computePertMetrics(
  tasks: readonly ProjectWorkItemInput[],
  cpm: CpmScheduleResult
): PertSummary {
  const estimates: PertTaskEstimate[] = tasks.map((t) => {
    const m = Math.max(0, t.most_likely_ms ?? t.duration_ms);
    const o = Math.max(0, t.optimistic_ms ?? Math.round(m * 0.75));
    const p = Math.max(m, t.pessimistic_ms ?? Math.round(m * 1.5));
    const expectedMs = Math.round((o + 4 * m + p) / 6);
    const stdDevMs = Math.round((p - o) / 6);
    const varianceMs2 = stdDevMs * stdDevMs;
    const isCritical = Boolean(cpm.tasks[t.id]?.isCritical);
    return {
      id: t.id,
      title: t.title,
      optimisticMs: o,
      mostLikelyMs: m,
      pessimisticMs: p,
      expectedMs,
      stdDevMs,
      varianceMs2,
      isCritical,
    };
  });

  const criticalVariance = estimates
    .filter((e) => e.isCritical)
    .reduce((acc, e) => acc + e.varianceMs2, 0);
  const criticalPathStdDevMs = Math.round(Math.sqrt(criticalVariance));
  const baseExpected = Math.max(
    cpm.projectDurationMs,
    estimates.filter((e) => e.isCritical).reduce((acc, e) => acc + e.expectedMs, 0)
  );

  return {
    expectedDurationMs: baseExpected,
    criticalPathStdDevMs,
    p50DurationMs: baseExpected,
    p80DurationMs: Math.round(baseExpected + 0.842 * criticalPathStdDevMs),
    p90DurationMs: Math.round(baseExpected + 1.282 * criticalPathStdDevMs),
    tasks: estimates,
  };
}

export function computeEvmMetrics(
  tasks: readonly ProjectWorkItemInput[],
  envelope?: ProjectEnvelopeConfig | null,
  baselineBacUsd?: number | null
): EvmSummary {
  const fallbackTotal = Math.max(1000, envelope?.budget_at_completion_usd ?? tasks.length * 1500);
  const totalDuration = tasks.reduce((acc, t) => acc + Math.max(1, t.duration_ms), 0);

  let sumPlanned = 0;
  let evUsd = 0;
  let acUsd = 0;
  let pvUsd = 0;
  let completedTasks = 0;

  const resolvedPlanned = tasks.map((t) => {
    if (typeof t.planned_cost_usd === 'number' && t.planned_cost_usd >= 0) {
      return t.planned_cost_usd;
    }
    const share = totalDuration > 0 ? Math.max(1, t.duration_ms) / totalDuration : 1 / Math.max(1, tasks.length);
    return Math.round(fallbackTotal * share);
  });

  tasks.forEach((t, idx) => {
    const pvTask = resolvedPlanned[idx] ?? 0;
    sumPlanned += pvTask;
    const isCompleted = t.status === 'completed';
    const isActiveOrPast =
      isCompleted || t.status === 'running' || t.status === 'awaiting_human' || t.status === 'blocked' || t.status === 'failed';

    if (isCompleted) {
      completedTasks += 1;
      evUsd += pvTask;
      pvUsd += pvTask;
    } else if (isActiveOrPast) {
      pvUsd += pvTask;
    }

    if (typeof t.actual_cost_usd === 'number' && t.actual_cost_usd >= 0) {
      acUsd += t.actual_cost_usd;
    } else if (isCompleted) {
      acUsd += pvTask;
    }
  });

  // If no tasks have started/completed yet, use minimum non-zero PV for SPI sanity
  if (pvUsd === 0 && sumPlanned > 0) {
    pvUsd = resolvedPlanned[0] ?? 0;
  }

  const bacUsd = Math.round(baselineBacUsd ?? envelope?.budget_at_completion_usd ?? sumPlanned);
  const cpi = acUsd > 0 ? Number((evUsd / acUsd).toFixed(2)) : evUsd > 0 ? 1 : 1;
  const spi = pvUsd > 0 ? Number((evUsd / pvUsd).toFixed(2)) : 1;
  const eacUsd = cpi > 0 ? Math.round(bacUsd / cpi) : bacUsd;
  const etcUsd = Math.max(0, Math.round(eacUsd - acUsd));
  const vacUsd = Math.round(bacUsd - eacUsd);

  const scheduleTolerancePct = envelope?.schedule_tolerance_pct ?? 15;
  const costTolerancePct = envelope?.cost_tolerance_pct ?? 15;
  const toleranceBreaches: string[] = [];

  if (acUsd > 0 && Math.abs(1 - cpi) * 100 > costTolerancePct) {
    toleranceBreaches.push(
      `Cost variance ${((1 - cpi) * 100).toFixed(1)}% exceeds ±${costTolerancePct}% PRINCE2 cost tolerance (CPI=${cpi})`
    );
  }
  if (pvUsd > 0 && Math.abs(1 - spi) * 100 > scheduleTolerancePct && (completedTasks > 0 || acUsd > 0)) {
    toleranceBreaches.push(
      `Schedule variance ${((1 - spi) * 100).toFixed(1)}% exceeds ±${scheduleTolerancePct}% PRINCE2 schedule tolerance (SPI=${spi})`
    );
  }

  return {
    bacUsd,
    pvUsd: Math.round(pvUsd),
    evUsd: Math.round(evUsd),
    acUsd: Math.round(acUsd),
    cpi,
    spi,
    eacUsd,
    etcUsd,
    vacUsd,
    completedTasks,
    totalTasks: tasks.length,
    scheduleTolerancePct,
    costTolerancePct,
    toleranceBreaches,
  };
}

export function deriveRaidRegister(params: {
  tasks: readonly ProjectWorkItemInput[];
  pert: PertSummary;
  rulings: readonly PackRuling[];
  staleness: ReadonlyArray<{ target_id: string; severity: string; reason: string; status: string }>;
  impactEdges: readonly PackImpactEdge[];
  explicitEntries?: readonly RaidItemView[];
}): RaidItemView[] {
  const items: RaidItemView[] = [...(params.explicitEntries ?? [])];

  // Assumptions: every Tentative Ruling (status === 'T')
  for (const r of params.rulings) {
    if (r.status === 'T') {
      items.push({
        id: `raid_assume_${r.id}`,
        category: 'assumption',
        title: r.title,
        severity: 'medium',
        ownerRole: r.proposer || 'architect',
        sourceRef: r.id,
        status: 'open_assumption',
        mitigation: 'Ratify empirical evidence to promote Ruling T -> R or adjust architecture.',
      });
    }
  }

  // Issues: stale targets, blocked/failed/awaiting_human tasks
  for (const s of params.staleness) {
    items.push({
      id: `raid_issue_stale_${s.target_id}`,
      category: 'issue',
      title: `Stale artifact: ${s.target_id}`,
      severity: s.severity === 'breaking' ? 'critical' : 'high',
      ownerRole: 'qa',
      sourceRef: s.target_id,
      status: s.status,
      mitigation: s.reason,
    });
  }

  for (const t of params.tasks) {
    if (t.status === 'blocked' || t.status === 'failed' || t.status === 'awaiting_human') {
      items.push({
        id: `raid_issue_task_${t.id}`,
        category: 'issue',
        title: `${t.title} (${t.status})`,
        severity: t.status === 'failed' ? 'critical' : 'high',
        ownerRole: t.assigned_role,
        sourceRef: t.id,
        status: t.status,
        mitigation:
          t.status === 'awaiting_human'
            ? 'Pending human approval gate (atlas_human_decide).'
            : 'Resolve upstream blocker or defect before resuming critical path.',
      });
    }
  }

  // Risks: critical-path tasks with wide PERT uncertainty (pessimistic - optimistic >= 50% of expected)
  for (const est of params.pert.tasks) {
    if (est.isCritical && est.expectedMs > 0 && est.pessimisticMs - est.optimisticMs >= est.expectedMs * 0.5) {
      items.push({
        id: `raid_risk_pert_${est.id}`,
        category: 'risk',
        title: `Schedule variance risk on critical task "${est.title}"`,
        severity: 'high',
        ownerRole: params.tasks.find((t) => t.id === est.id)?.assigned_role ?? 'projm',
        sourceRef: est.id,
        status: 'monitoring',
        mitigation: `PERT spread ${Math.round((est.pessimisticMs - est.optimisticMs) / 60000)}m on zero-float path.`,
      });
    }
  }

  // Dependencies: explicit CONSTRAINS / DEPENDS_ON ImpactEdges across artifacts/WBS
  for (const e of params.impactEdges.slice(0, 20)) {
    if (e.edge_type === 'DEPENDS_ON' || e.edge_type === 'CONSTRAINS') {
      items.push({
        id: `raid_dep_${e.id}`,
        category: 'dependency',
        title: `${e.source_id} -> ${e.target_id} (${e.edge_type})`,
        severity: e.propagation_policy === 'invalidate' ? 'medium' : 'low',
        ownerRole: 'projm',
        sourceRef: e.id,
        status: e.propagation_policy,
        mitigation: e.rationale ?? `Propagates ${e.propagation_policy} on upstream edit.`,
      });
    }
  }

  return items;
}

export function deriveRtmAndRaci(params: {
  tasks: readonly ProjectWorkItemInput[];
  atoms: readonly PackAtom[];
  staleness: ReadonlyArray<{ target_id: string }>;
  verifiersPassed: boolean;
}): { rtm: RtmRow[]; raci: RaciRow[] } {
  const staleSet = new Set(params.staleness.map((s) => s.target_id));

  const raci: RaciRow[] = params.tasks.map((t) => {
    let authorityClass = 'implementer';
    try {
      authorityClass = resolveRoleProfile(t.assigned_role).authority_class;
    } catch {
      authorityClass = 'hybrid';
    }
    const accountableRole =
      t.gate_mode === 'human_approval'
        ? 'grc'
        : authorityClass === 'implementer'
          ? 'qa'
          : t.assigned_role;

    return {
      workItemId: t.id,
      title: t.title,
      responsibleRole: t.assigned_role,
      accountableRole,
      consultedRoles: authorityClass === 'implementer' ? ['architect', 'sec_eng'] : ['ba'],
      informedRoles: ['pm', 'projm'],
      authorityClass,
    };
  });

  const rtm: RtmRow[] = params.atoms.map((a) => {
    const linkedWorkItems = params.tasks
      .filter((t) => {
        if (a.atom_kind === 'D') return t.assigned_role === 'pm' || t.assigned_role === 'ba' || t.assigned_role === 'architect';
        if (a.atom_kind === 'P') return t.assigned_role === 'qa' || t.assigned_role === 'sec_eng' || t.assigned_role === 'ba';
        return true;
      })
      .map((t) => t.id);

    const staleCount = linkedWorkItems.filter((id) => staleSet.has(id)).length;
    return {
      requirementId: a.id,
      atomKind: a.atom_kind,
      statement: a.statement,
      rulingStatus: a.ruling_status,
      linkedWorkItems,
      verificationPassed: params.verifiersPassed && staleCount === 0,
      staleCount,
    };
  });

  return { rtm, raci };
}

export function buildGanttBars(
  tasks: readonly ProjectWorkItemInput[],
  cpm: CpmScheduleResult,
  envelope?: ProjectEnvelopeConfig | null
): GanttBar[] {
  const fallbackTotal = Math.max(1000, envelope?.budget_at_completion_usd ?? tasks.length * 1500);
  const totalDuration = tasks.reduce((acc, t) => acc + Math.max(1, t.duration_ms), 0);

  return tasks.map((t) => {
    const c = cpm.tasks[t.id];
    const share = totalDuration > 0 ? Math.max(1, t.duration_ms) / totalDuration : 1 / Math.max(1, tasks.length);
    const plannedCostUsd =
      typeof t.planned_cost_usd === 'number' && t.planned_cost_usd >= 0
        ? t.planned_cost_usd
        : Math.round(fallbackTotal * share);
    const actualCostUsd =
      typeof t.actual_cost_usd === 'number' && t.actual_cost_usd >= 0
        ? t.actual_cost_usd
        : t.status === 'completed'
          ? plannedCostUsd
          : 0;

    return {
      id: t.id,
      title: t.title,
      assignedRole: t.assigned_role,
      status: t.status,
      earlyStartMs: c?.earlyStartMs ?? 0,
      earlyFinishMs: c?.earlyFinishMs ?? t.duration_ms,
      durationMs: c?.durationMs ?? t.duration_ms,
      totalFloatMs: c?.totalFloatMs ?? 0,
      isCritical: Boolean(c?.isCritical),
      plannedCostUsd,
      actualCostUsd,
      dependencies: t.dependencies,
    };
  });
}

export function summarizeKnownRoleCount(): number {
  return Object.keys(SDLC_ROLE_PROFILES).length;
}
