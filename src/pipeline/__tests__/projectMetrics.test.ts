import { describe, expect, it } from 'vitest';
import { computeCriticalPath } from '../query/cpm.js';
import {
  buildGanttBars,
  computeEvmMetrics,
  computePertMetrics,
  deriveRaidRegister,
  deriveRtmAndRaci,
  type ProjectWorkItemInput,
} from '../query/projectMetrics.js';

describe('Layer 2 Project Management Metrics (PERT, EVM, RAID, RACI, RTM)', () => {
  const tasks: ProjectWorkItemInput[] = [
    {
      id: 't_scope',
      title: 'Scope',
      status: 'completed',
      assigned_role: 'pm',
      duration_ms: 1000,
      optimistic_ms: 800,
      most_likely_ms: 1000,
      pessimistic_ms: 1400,
      planned_cost_usd: 1000,
      actual_cost_usd: 900,
      dependencies: [],
    },
    {
      id: 't_impl',
      title: 'Implement',
      status: 'running',
      assigned_role: 'backend_dev',
      duration_ms: 2000,
      optimistic_ms: 1400,
      most_likely_ms: 2000,
      pessimistic_ms: 3800,
      planned_cost_usd: 2000,
      actual_cost_usd: 1500,
      dependencies: ['t_scope'],
    },
    {
      id: 't_qa',
      title: 'Independent QA',
      status: 'pending',
      assigned_role: 'qa',
      duration_ms: 1000,
      planned_cost_usd: 1000,
      actual_cost_usd: 0,
      dependencies: ['t_impl'],
      gate_mode: 'human_approval',
    },
  ];

  it('computes PERT P50/P80/P90 bounds and binary gate-backed EVM', () => {
    const cpm = computeCriticalPath(
      tasks.map((t) => ({ id: t.id, title: t.title, durationMs: t.duration_ms, dependencies: t.dependencies }))
    );
    const pert = computePertMetrics(tasks, cpm);
    expect(pert.p50DurationMs).toBeGreaterThanOrEqual(cpm.projectDurationMs);
    expect(pert.p80DurationMs).toBeGreaterThan(pert.p50DurationMs);
    expect(pert.p90DurationMs).toBeGreaterThan(pert.p80DurationMs);

    const evm = computeEvmMetrics(tasks, {
      project_id: 'p1',
      title: 'Test',
      business_case_summary: 'Test',
      budget_at_completion_usd: 4000,
      schedule_tolerance_pct: 15,
      cost_tolerance_pct: 15,
    });
    expect(evm.bacUsd).toBe(4000);
    // Only t_scope is completed -> EV = 1000; t_scope + t_impl active -> PV = 3000; AC = 2400
    expect(evm.evUsd).toBe(1000);
    expect(evm.pvUsd).toBe(3000);
    expect(evm.acUsd).toBe(2400);
    expect(evm.cpi).toBeCloseTo(0.42, 2);
    expect(evm.spi).toBeCloseTo(0.33, 2);
    expect(evm.toleranceBreaches.length).toBeGreaterThanOrEqual(1);
  });

  it('synthesizes RAID items from Ruling(T), staleness, PERT spread, and derives RACI/RTM/Gantt', () => {
    const cpm = computeCriticalPath(
      tasks.map((t) => ({ id: t.id, title: t.title, durationMs: t.duration_ms, dependencies: t.dependencies }))
    );
    const pert = computePertMetrics(tasks, cpm);
    const raid = deriveRaidRegister({
      tasks,
      pert,
      rulings: [{ id: 'r_assume', title: 'Assume 3s SLA', status: 'T', proposer: 'architect', issued_at: '2026-11-27T00:00:00Z' }],
      staleness: [{ target_id: 't_qa', severity: 'breaking', reason: 'Upstream edited', status: 'stale' }],
      impactEdges: [{ id: 'e1', source_id: 't_scope', target_id: 't_impl', edge_type: 'DEPENDS_ON', propagation_policy: 'invalidate' }],
    });

    expect(raid.some((r) => r.category === 'assumption' && r.sourceRef === 'r_assume')).toBe(true);
    expect(raid.some((r) => r.category === 'issue' && r.sourceRef === 't_qa')).toBe(true);
    expect(raid.some((r) => r.category === 'risk' && r.sourceRef === 't_impl')).toBe(true);
    expect(raid.some((r) => r.category === 'dependency' && r.sourceRef === 'e1')).toBe(true);

    const { raci, rtm } = deriveRtmAndRaci({
      tasks,
      atoms: [{ id: 'a1', atom_kind: 'P', statement: 'No self-cert', ruling_status: 'R' }],
      staleness: [{ target_id: 't_qa' }],
      verifiersPassed: true,
    });
    expect(raci.find((r) => r.workItemId === 't_impl')?.accountableRole).toBe('qa');
    expect(rtm[0]?.verificationPassed).toBe(false);

    const gantt = buildGanttBars(tasks, cpm);
    expect(gantt).toHaveLength(3);
    expect(gantt[2]?.earlyStartMs).toBe(3000);
  });
});
