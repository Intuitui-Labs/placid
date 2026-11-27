export interface CpmTaskInput {
  id: string;
  title: string;
  parentId?: string | null;
  durationMs: number;
  dependencies: string[];
}

export interface CpmTaskResult {
  id: string;
  title: string;
  parentId: string | null;
  durationMs: number;
  earlyStartMs: number;
  earlyFinishMs: number;
  lateStartMs: number;
  lateFinishMs: number;
  totalFloatMs: number;
  freeFloatMs: number;
  isCritical: boolean;
  dependencies: string[];
}

export interface CpmScheduleResult {
  ok: boolean;
  cyclePath?: string[];
  projectDurationMs: number;
  criticalPathIds: string[];
  tasks: Record<string, CpmTaskResult>;
}

export interface CpmDeltaResult {
  taskId: string;
  beforeDurationMs: number;
  afterDurationMs: number;
  projectDeltaMs: number;
  newlyCriticalIds: string[];
  noLongerCriticalIds: string[];
  affectedTaskIds: string[];
  after: CpmScheduleResult;
}

/**
 * Deterministic Critical Path Method (CPM) over an arbitrary WBS / dependency DAG.
 * Supports parent container tasks (which roll up min ES -> max EF of their children)
 * as well as leaf tasks with explicit predecessor `dependencies`.
 */
export function computeCriticalPath(inputs: readonly CpmTaskInput[]): CpmScheduleResult {
  const byId = new Map<string, CpmTaskInput>();
  for (const t of inputs) {
    byId.set(t.id, t);
  }

  const childrenByParent = new Map<string, string[]>();
  for (const t of inputs) {
    if (t.parentId && byId.has(t.parentId)) {
      const list = childrenByParent.get(t.parentId) ?? [];
      list.push(t.id);
      childrenByParent.set(t.parentId, list);
    }
  }

  const leafIds = inputs
    .filter((t) => (childrenByParent.get(t.id)?.length ?? 0) === 0)
    .map((t) => t.id);
  const leafSet = new Set(leafIds);

  // Normalize dependencies to existing leaf tasks (ignoring missing IDs)
  const preds = new Map<string, string[]>();
  const succs = new Map<string, string[]>();
  const inDegree = new Map<string, number>();

  for (const id of leafIds) {
    preds.set(id, []);
    succs.set(id, []);
    inDegree.set(id, 0);
  }

  for (const id of leafIds) {
    const task = byId.get(id)!;
    const validPreds = Array.from(new Set(task.dependencies.filter((d) => leafSet.has(d) && d !== id)));
    preds.set(id, validPreds);
    inDegree.set(id, validPreds.length);
    for (const p of validPreds) {
      succs.get(p)!.push(id);
    }
  }

  // Kahn's topological sort with cycle detection
  const queue: string[] = [];
  for (const [id, deg] of inDegree.entries()) {
    if (deg === 0) queue.push(id);
  }
  queue.sort();

  const topo: string[] = [];
  while (queue.length > 0) {
    const curr = queue.shift()!;
    topo.push(curr);
    for (const nxt of succs.get(curr) ?? []) {
      const nextDeg = (inDegree.get(nxt) ?? 0) - 1;
      inDegree.set(nxt, nextDeg);
      if (nextDeg === 0) {
        queue.push(nxt);
        queue.sort();
      }
    }
  }

  if (topo.length !== leafIds.length) {
    const remaining = leafIds.filter((id) => !topo.includes(id));
    return {
      ok: false,
      cyclePath: remaining,
      projectDurationMs: 0,
      criticalPathIds: [],
      tasks: {},
    };
  }

  // Forward pass
  const es = new Map<string, number>();
  const ef = new Map<string, number>();
  for (const id of topo) {
    const task = byId.get(id)!;
    const dur = Math.max(0, Math.round(task.durationMs));
    let start = 0;
    for (const p of preds.get(id) ?? []) {
      start = Math.max(start, ef.get(p) ?? 0);
    }
    es.set(id, start);
    ef.set(id, start + dur);
  }

  let projectDurationMs = 0;
  for (const val of ef.values()) {
    projectDurationMs = Math.max(projectDurationMs, val);
  }

  // Backward pass
  const ls = new Map<string, number>();
  const lf = new Map<string, number>();
  for (let i = topo.length - 1; i >= 0; i--) {
    const id = topo[i]!;
    const task = byId.get(id)!;
    const dur = Math.max(0, Math.round(task.durationMs));
    const outgoing = succs.get(id) ?? [];
    let finish = projectDurationMs;
    if (outgoing.length > 0) {
      finish = Math.min(...outgoing.map((s) => ls.get(s) ?? projectDurationMs));
    }
    lf.set(id, finish);
    ls.set(id, finish - dur);
  }

  const results: Record<string, CpmTaskResult> = {};
  const criticalPathIds: string[] = [];

  for (const id of topo) {
    const task = byId.get(id)!;
    const dur = Math.max(0, Math.round(task.durationMs));
    const earlyStart = es.get(id) ?? 0;
    const earlyFinish = ef.get(id) ?? 0;
    const lateStart = ls.get(id) ?? 0;
    const lateFinish = lf.get(id) ?? 0;
    const totalFloat = lateStart - earlyStart;
    const outgoing = succs.get(id) ?? [];
    const freeFloat =
      outgoing.length === 0
        ? projectDurationMs - earlyFinish
        : Math.min(...outgoing.map((s) => (es.get(s) ?? earlyFinish) - earlyFinish));
    const isCritical = totalFloat === 0 && projectDurationMs > 0;
    if (isCritical) criticalPathIds.push(id);

    results[id] = {
      id,
      title: task.title,
      parentId: task.parentId ?? null,
      durationMs: dur,
      earlyStartMs: earlyStart,
      earlyFinishMs: earlyFinish,
      lateStartMs: lateStart,
      lateFinishMs: lateFinish,
      totalFloatMs: totalFloat,
      freeFloatMs: freeFloat,
      isCritical,
      dependencies: preds.get(id) ?? [],
    };
  }

  // Roll up parent WBS container spans bottom-up
  const computeContainer = (id: string): CpmTaskResult => {
    if (results[id]) return results[id]!;
    const task = byId.get(id)!;
    const kids = (childrenByParent.get(id) ?? []).map(computeContainer);
    if (kids.length === 0) {
      results[id] = {
        id,
        title: task.title,
        parentId: task.parentId ?? null,
        durationMs: Math.max(0, Math.round(task.durationMs)),
        earlyStartMs: 0,
        earlyFinishMs: 0,
        lateStartMs: 0,
        lateFinishMs: 0,
        totalFloatMs: 0,
        freeFloatMs: 0,
        isCritical: false,
        dependencies: task.dependencies,
      };
      return results[id]!;
    }
    const minEs = Math.min(...kids.map((k) => k.earlyStartMs));
    const maxEf = Math.max(...kids.map((k) => k.earlyFinishMs));
    const minLs = Math.min(...kids.map((k) => k.lateStartMs));
    const maxLf = Math.max(...kids.map((k) => k.lateFinishMs));
    const totalFloat = minLs - minEs;
    const isCritical = kids.some((k) => k.isCritical);
    results[id] = {
      id,
      title: task.title,
      parentId: task.parentId ?? null,
      durationMs: maxEf - minEs,
      earlyStartMs: minEs,
      earlyFinishMs: maxEf,
      lateStartMs: minLs,
      lateFinishMs: maxLf,
      totalFloatMs: totalFloat,
      freeFloatMs: totalFloat,
      isCritical,
      dependencies: task.dependencies,
    };
    return results[id]!;
  };

  for (const t of inputs) {
    computeContainer(t.id);
  }

  return {
    ok: true,
    projectDurationMs,
    criticalPathIds,
    tasks: results,
  };
}

/**
 * Simulates a duration or dependency change on one task and reports schedule & critical-path impact.
 */
export function simulateScheduleDelta(
  inputs: readonly CpmTaskInput[],
  taskId: string,
  patch: { durationMs?: number; dependencies?: string[] }
): CpmDeltaResult {
  const before = computeCriticalPath(inputs);
  const mutated = inputs.map((t) =>
    t.id === taskId
      ? {
          ...t,
          durationMs: patch.durationMs ?? t.durationMs,
          dependencies: patch.dependencies ?? t.dependencies,
        }
      : t
  );
  const after = computeCriticalPath(mutated);
  const beforeCrit = new Set(before.criticalPathIds);
  const afterCrit = new Set(after.criticalPathIds);

  const newlyCriticalIds = after.criticalPathIds.filter((id) => !beforeCrit.has(id));
  const noLongerCriticalIds = before.criticalPathIds.filter((id) => !afterCrit.has(id));
  const affectedTaskIds = Object.keys(after.tasks).filter((id) => {
    const b = before.tasks[id];
    const a = after.tasks[id];
    if (!b || !a) return true;
    return (
      b.earlyStartMs !== a.earlyStartMs ||
      b.earlyFinishMs !== a.earlyFinishMs ||
      b.totalFloatMs !== a.totalFloatMs ||
      b.isCritical !== a.isCritical
    );
  });

  return {
    taskId,
    beforeDurationMs: before.projectDurationMs,
    afterDurationMs: after.projectDurationMs,
    projectDeltaMs: after.projectDurationMs - before.projectDurationMs,
    newlyCriticalIds,
    noLongerCriticalIds,
    affectedTaskIds,
    after,
  };
}
