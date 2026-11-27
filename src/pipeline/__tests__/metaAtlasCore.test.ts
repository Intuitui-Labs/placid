import { describe, expect, it } from 'vitest';
import {
  computeCriticalPath,
  computeImpactPropagationPlan,
  projectHolonsAtRung,
  projectPackSwimlanes,
  simulateScheduleDelta,
} from '../browser.js';

describe('Meta-Atlas Generic CPM, Rollup, Swimlanes, and Impact Propagation', () => {
  it('computes forward/backward CPM, critical path, float, and what-if schedule shift', () => {
    const tasks = [
      { id: 'wbs_root', title: 'Order to Cash', parentId: null, durationMs: 0, dependencies: [] },
      { id: 't_intake', title: 'Intake', parentId: 'wbs_root', durationMs: 10, dependencies: [] },
      { id: 't_pick', title: 'Pick/Pack', parentId: 'wbs_root', durationMs: 20, dependencies: ['t_intake'] },
      { id: 't_replenish', title: 'Replenish', parentId: 'wbs_root', durationMs: 50, dependencies: ['t_intake'] },
      { id: 't_ship', title: 'Ship', parentId: 'wbs_root', durationMs: 15, dependencies: ['t_pick', 't_replenish'] },
    ];

    const cpm = computeCriticalPath(tasks);
    expect(cpm.ok).toBe(true);
    expect(cpm.projectDurationMs).toBe(75); // 10 + 50 + 15
    expect(cpm.criticalPathIds).toEqual(['t_intake', 't_replenish', 't_ship']);
    expect(cpm.tasks['t_pick']?.totalFloatMs).toBe(30);
    expect(cpm.tasks['t_pick']?.isCritical).toBe(false);
    expect(cpm.tasks['wbs_root']?.earlyStartMs).toBe(0);
    expect(cpm.tasks['wbs_root']?.earlyFinishMs).toBe(75);

    // Increase t_pick from 20 to 65 -> overtakes t_replenish and shifts critical path
    const delta = simulateScheduleDelta(tasks, 't_pick', { durationMs: 65 });
    expect(delta.projectDeltaMs).toBe(15); // 75 -> 90
    expect(delta.newlyCriticalIds).toContain('t_pick');
    expect(delta.noLongerCriticalIds).toContain('t_replenish');
  });

  it('detects dependency cycles cleanly in CPM', () => {
    const cyclic = [
      { id: 'a', title: 'A', durationMs: 10, dependencies: ['b'] },
      { id: 'b', title: 'B', durationMs: 10, dependencies: ['a'] },
    ];
    const res = computeCriticalPath(cyclic);
    expect(res.ok).toBe(false);
    expect(res.cyclePath).toEqual(['a', 'b']);
  });

  it('rolls up domain-agnostic holons and classifies declarative swimlanes', () => {
    const rungs = ['enterprise', 'store_channel', 'order_workflow'];
    const holons = [
      { id: 'ent', label: 'Acme', rung_id: 'enterprise', parent_id: null },
      { id: 'ch', label: 'Web Store', rung_id: 'store_channel', parent_id: 'ent' },
      { id: 'wf', label: 'O2C', rung_id: 'order_workflow', parent_id: 'ch' },
      { id: 'wh', label: 'Warehouse', rung_id: 'store_channel', parent_id: 'ent' },
    ];
    const edges = [{ id: 'e1', from: 'wf', to: 'wh', relation: 'FULFILLS_FROM' }];

    const rolled = projectHolonsAtRung(holons, edges, 'store_channel', rungs);
    expect(rolled.edges).toHaveLength(1);
    expect(rolled.edges[0]?.from).toBe('ch');
    expect(rolled.edges[0]?.to).toBe('wh');

    const lanes = projectPackSwimlanes(
      holons.map((h) => ({ id: h.id, label: h.label, kind: 'Holon', rung_id: h.rung_id })),
      edges,
      [
        { id: 'l0', label: 'Enterprise & Channel', rank: 0, match_rungs: ['enterprise', 'store_channel'] },
        { id: 'l1', label: 'Workflow', rank: 1, match_rungs: ['order_workflow'] },
      ]
    );
    expect(lanes.lanes).toHaveLength(2);
    expect(lanes.edges[0]?.upward).toBe(true); // l1 (rank 1) -> l0 (rank 0)
  });

  it('computes cross-layer impact propagation plan with severity and verifiers', () => {
    const edges = [
      { id: '1', source_id: 'atom_d', target_id: 'atom_p', edge_type: 'DERIVES', propagation_policy: 'invalidate' as const },
      { id: '2', source_id: 'atom_p', target_id: 'wbs_gate', edge_type: 'CONSTRAINS', propagation_policy: 'invalidate' as const },
      { id: '3', source_id: 'wbs_gate', target_id: 'wbs_ship', edge_type: 'DEPENDS_ON', propagation_policy: 'recompute' as const },
    ];
    const plan = computeImpactPropagationPlan(edges, 'atom_d', 5);
    expect(plan.impacted.map((i) => i.targetId)).toEqual(['atom_p', 'wbs_gate', 'wbs_ship']);
    expect(plan.impacted[0]?.severity).toBe('breaking');
    expect(plan.recomputeCpm).toBe(true);
    expect(plan.requiredVerifiers).toContain('alloy');
    expect(plan.requiredVerifiers).toContain('cpm');
  });
});
