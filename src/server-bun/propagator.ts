import { computeCriticalPath, simulateScheduleDelta, type CpmScheduleResult, type CpmTaskInput } from '../pipeline/query/cpm.js';
import {
  computeBidirectionalFasciaImpact,
  computeImpactPropagationPlan,
  type BidirectionalImpactResult,
  type ImpactPropagationPlan,
  type TypedImpactEdge,
} from '../pipeline/query/impact.js';
import type { ChangeEventRow, MetaAtlasStore, StalenessRow, StoredWorkNode, VerificationReceiptRow } from './db.js';
import { buildEntityDirectory } from './fascia.js';
import type { OxigraphRdfService } from './rdfStore.js';
import { runAlloyCheck, runCueCheck, runPySdSimulation, runPyShaclCheck, runZenJdmCheck } from './verifiers.js';

export type SseSubscriber = (evt: ChangeEventRow) => void;

export class ChangePropagator {
  private subscribers = new Set<SseSubscriber>();

  constructor(
    private readonly repoRoot: string,
    private readonly store: MetaAtlasStore,
    private readonly rdf: OxigraphRdfService
  ) {}

  subscribe(fn: SseSubscriber): () => void {
    this.subscribers.add(fn);
    return () => this.subscribers.delete(fn);
  }

  private emit(packId: string, eventType: string, sourceId: string, payload: Record<string, unknown>): ChangeEventRow {
    const row = this.store.appendChangeEvent(packId, eventType, sourceId, payload);
    for (const sub of this.subscribers) {
      try {
        sub(row);
      } catch {
        // Ignore disconnected subscriber
      }
    }
    return row;
  }

  emitPublic(packId: string, eventType: string, sourceId: string, payload: Record<string, unknown>): ChangeEventRow {
    return this.emit(packId, eventType, sourceId, payload);
  }

  exploreFascia(packId: string, centerId: string, maxHops = 4): BidirectionalImpactResult {
    const edges = this.store.listImpactEdges(packId) as TypedImpactEdge[];
    const dir = buildEntityDirectory(this.store, packId);
    return computeBidirectionalFasciaImpact(edges, dir, centerId, maxHops);
  }

  getAgentFrontier(packId: string, roleFilter?: string): {
    packId: string;
    projectDurationMs: number;
    criticalPathIds: string[];
    readyTasks: Array<{
      nodeId: string;
      title: string;
      assignedRole: string;
      ownerMode: string;
      gateMode: string;
      durationMs: number;
      isCritical: boolean;
      totalFloatMs: number;
      dependencies: string[];
      constraints: string[];
      fasciaRiskScore: number;
      downstreamCount: number;
    }>;
    runningTasks: StoredWorkNode[];
    awaitingHumanTasks: StoredWorkNode[];
    pausedTasks: StoredWorkNode[];
    completedCount: number;
    totalCount: number;
    staleTargets: StalenessRow[];
  } {
    const nodes = this.store.listWorkNodes(packId);
    const byId = new Map(nodes.map((n) => [n.node_id, n]));
    const parentIds = new Set(nodes.map((n) => n.parent_node_id).filter(Boolean) as string[]);
    const cpm = this.getCpmSchedule(packId);

    const readyTasks: Array<{
      nodeId: string;
      title: string;
      assignedRole: string;
      ownerMode: string;
      gateMode: string;
      durationMs: number;
      isCritical: boolean;
      totalFloatMs: number;
      dependencies: string[];
      constraints: string[];
      fasciaRiskScore: number;
      downstreamCount: number;
    }> = [];

    for (const w of nodes) {
      if (parentIds.has(w.node_id) && w.duration_ms === 0) continue;
      if (roleFilter && w.assigned_role !== roleFilter) continue;
      if (w.status === 'completed' || w.status === 'running' || w.status === 'awaiting_human' || w.status === 'paused') {
        continue;
      }
      if (w.owner_mode === 'human') continue;
      const depsReady = w.dependencies.every((d) => byId.get(d)?.status === 'completed');
      if (!depsReady) continue;

      const cpmInfo = cpm.tasks[w.node_id];
      const fascia = this.exploreFascia(packId, w.node_id, 3);
      const specClauses = Array.isArray(w.facets?.ba?.spec_clauses) ? (w.facets.ba.spec_clauses as string[]) : [];
      const acceptance = Array.isArray(w.facets?.ba?.acceptance_criteria) ? (w.facets.ba.acceptance_criteria as string[]) : [];

      readyTasks.push({
        nodeId: w.node_id,
        title: w.title,
        assignedRole: w.assigned_role,
        ownerMode: w.owner_mode,
        gateMode: w.gate_mode,
        durationMs: w.duration_ms,
        isCritical: Boolean(cpmInfo?.isCritical),
        totalFloatMs: cpmInfo?.totalFloatMs ?? 0,
        dependencies: w.dependencies,
        constraints: [...acceptance, ...specClauses].slice(0, 5),
        fasciaRiskScore: fascia.riskScore,
        downstreamCount: fascia.downstream.length,
      });
    }

    readyTasks.sort((a, b) => Number(b.isCritical) - Number(a.isCritical) || a.totalFloatMs - b.totalFloatMs || a.nodeId.localeCompare(b.nodeId));

    return {
      packId,
      projectDurationMs: cpm.projectDurationMs,
      criticalPathIds: cpm.criticalPathIds,
      readyTasks,
      runningTasks: nodes.filter((n) => n.status === 'running' && !(parentIds.has(n.node_id) && n.duration_ms === 0)),
      awaitingHumanTasks: nodes.filter((n) => n.status === 'awaiting_human'),
      pausedTasks: nodes.filter((n) => n.status === 'paused'),
      completedCount: nodes.filter((n) => n.status === 'completed').length,
      totalCount: nodes.length,
      staleTargets: this.store.listStaleness(packId),
    };
  }

  claimTask(packId: string, nodeId: string, agentId: string): {
    node: StoredWorkNode;
    fascia: BidirectionalImpactResult;
  } {
    const node = this.store.getWorkNode(packId, nodeId);
    if (!node) throw new Error(`WorkItem "${nodeId}" not found in pack "${packId}"`);
    if (node.owner_mode === 'human') {
      throw new Error(`WorkItem "${nodeId}" is owned exclusively by human ("owner_mode=human").`);
    }
    if (node.status === 'paused') {
      throw new Error(`WorkItem "${nodeId}" is paused by human control on the canvas.`);
    }
    if (node.status === 'awaiting_human') {
      throw new Error(`WorkItem "${nodeId}" is awaiting human gate sign-off.`);
    }
    const allNodes = new Map(this.store.listWorkNodes(packId).map((n) => [n.node_id, n]));
    const blocking = node.dependencies.filter((d) => allNodes.get(d)?.status !== 'completed');
    if (blocking.length > 0) {
      throw new Error(`WorkItem "${nodeId}" blocked by incomplete dependencies: ${blocking.join(', ')}`);
    }

    const updated = this.store.updateWorkItemSchedule(packId, nodeId, {
      status: 'running',
      claimed_by: agentId,
    });
    const fascia = this.exploreFascia(packId, nodeId, 3);
    this.emit(packId, 'agent_claimed', nodeId, {
      agentId,
      title: updated.title,
      riskScore: fascia.riskScore,
      downstreamCount: fascia.downstream.length,
    });
    return { node: updated, fascia };
  }

  async completeTask(
    packId: string,
    opts: { nodeId: string; agentId: string; summary: string; runVerifiers?: boolean }
  ): Promise<{
    node: StoredWorkNode;
    allVerified: boolean;
    receipts: VerificationReceiptRow[];
    propagation: ReturnType<ChangePropagator['propagateChange']>;
  }> {
    const existing = this.store.getWorkNode(packId, opts.nodeId);
    if (!existing) throw new Error(`WorkItem "${opts.nodeId}" not found in pack "${packId}"`);

    const fascia = this.exploreFascia(packId, opts.nodeId, 3);
    let receipts: VerificationReceiptRow[] = [];
    let allVerified = true;

    if (opts.runVerifiers !== false) {
      const checks = fascia.requiredVerifiers.filter(
        (v): v is 'shacl' | 'cue' | 'alloy' | 'jdm' | 'pysd' =>
          v === 'shacl' || v === 'cue' || v === 'alloy' || v === 'jdm' || v === 'pysd'
      );
      const res = await this.runVerifiers(packId, {
        verifiers: checks.length > 0 ? checks : ['shacl', 'cue'],
      });
      receipts = res.receipts;
      allVerified = res.allPassed;
    }

    const nextStatus = !allVerified
      ? 'blocked'
      : existing.gate_mode === 'human_approval'
        ? 'awaiting_human'
        : 'completed';

    const updated = this.store.updateWorkItemSchedule(packId, opts.nodeId, {
      status: nextStatus,
      claimed_by: nextStatus === 'completed' ? null : opts.agentId,
      artifact_summary: opts.summary,
    });

    const propagation = this.propagateChange(packId, {
      sourceId: opts.nodeId,
      changeType: nextStatus === 'awaiting_human' ? 'human_gate_waiting' : 'work_item_updated',
      summary: `${opts.agentId} submitted "${opts.nodeId}" -> ${nextStatus}: ${opts.summary}`,
    });

    return { node: updated, allVerified, receipts, propagation };
  }

  decideHumanGate(
    packId: string,
    opts: { nodeId: string; decision: 'approve' | 'rework' | 'pause'; note?: string }
  ): {
    node: StoredWorkNode;
    propagation: ReturnType<ChangePropagator['propagateChange']>;
  } {
    const existing = this.store.getWorkNode(packId, opts.nodeId);
    if (!existing) throw new Error(`WorkItem "${opts.nodeId}" not found in pack "${packId}"`);

    const statusMap = {
      approve: 'completed',
      rework: 'pending',
      pause: 'paused',
    } as const;

    const updated = this.store.updateWorkItemSchedule(packId, opts.nodeId, {
      status: statusMap[opts.decision],
      claimed_by: opts.decision === 'approve' ? null : existing.claimed_by,
      artifact_summary: opts.note ? `[human:${opts.decision}] ${opts.note}` : existing.artifact_summary,
    });

    const propagation = this.propagateChange(packId, {
      sourceId: opts.nodeId,
      changeType: 'human_gate_resolved',
      summary: `Human ${opts.decision} on "${opts.nodeId}"${opts.note ? `: ${opts.note}` : ''}`,
    });

    return { node: updated, propagation };
  }

  getCpmSchedule(packId: string): CpmScheduleResult {
    const workNodes = this.store.listWorkNodes(packId);
    const inputs: CpmTaskInput[] = workNodes.map((w) => ({
      id: w.node_id,
      title: w.title,
      parentId: w.parent_node_id,
      durationMs: w.duration_ms,
      dependencies: w.dependencies,
    }));
    return computeCriticalPath(inputs);
  }

  previewImpact(
    packId: string,
    sourceId: string,
    schedulePatch?: { taskId?: string; durationMs?: number; dependencies?: string[] }
  ): {
    impactPlan: ImpactPropagationPlan;
    scheduleDelta: ReturnType<typeof simulateScheduleDelta> | null;
  } {
    const edges = this.store.listImpactEdges(packId) as TypedImpactEdge[];
    const impactPlan = computeImpactPropagationPlan(edges, sourceId, 6);

    let scheduleDelta: ReturnType<typeof simulateScheduleDelta> | null = null;
    if (schedulePatch && (schedulePatch.taskId || sourceId)) {
      const workNodes = this.store.listWorkNodes(packId);
      const targetTaskId = schedulePatch.taskId ?? sourceId;
      if (workNodes.some((w) => w.node_id === targetTaskId)) {
        const inputs: CpmTaskInput[] = workNodes.map((w) => ({
          id: w.node_id,
          title: w.title,
          parentId: w.parent_node_id,
          durationMs: w.duration_ms,
          dependencies: w.dependencies,
        }));
        scheduleDelta = simulateScheduleDelta(inputs, targetTaskId, {
          durationMs: schedulePatch.durationMs,
          dependencies: schedulePatch.dependencies,
        });
      }
    }

    return { impactPlan, scheduleDelta };
  }

  propagateChange(
    packId: string,
    opts: { sourceId: string; changeType: string; summary: string }
  ): {
    changeEvent: ChangeEventRow;
    impactPlan: ImpactPropagationPlan;
    cpm: CpmScheduleResult;
    staleness: StalenessRow[];
  } {
    const changeEvent = this.emit(packId, opts.changeType, opts.sourceId, { summary: opts.summary });
    const edges = this.store.listImpactEdges(packId) as TypedImpactEdge[];
    const impactPlan = computeImpactPropagationPlan(edges, opts.sourceId, 6);
    const now = new Date().toISOString();

    for (const item of impactPlan.impacted) {
      this.store.upsertStaleness({
        pack_id: packId,
        target_id: item.targetId,
        cause_change_id: changeEvent.event_id,
        cause_node_id: opts.sourceId,
        severity: item.severity,
        reason: item.reason,
        status: 'stale',
        required_checks: item.requiredChecks,
        path: item.path,
        updated_at_utc: now,
      });
    }

    // Recompute CPM & refresh Oxigraph RDF triples immediately
    const cpm = this.getCpmSchedule(packId);
    this.rdf.syncPack(this.store, packId);

    const staleness = this.store.listStaleness(packId);
    this.emit(packId, 'staleness_updated', opts.sourceId, {
      staleCount: staleness.length,
      impactedIds: impactPlan.impacted.map((i) => i.targetId),
      requiredVerifiers: impactPlan.requiredVerifiers,
      projectDurationMs: cpm.projectDurationMs,
      criticalPathIds: cpm.criticalPathIds,
    });

    return { changeEvent, impactPlan, cpm, staleness };
  }

  async runVerifiers(
    packId: string,
    opts: {
      verifiers?: Array<'shacl' | 'cue' | 'alloy' | 'jdm' | 'pysd'>;
      jdmPayload?: Record<string, unknown>;
      simParams?: Record<string, number>;
      cueOverride?: string;
    } = {}
  ): Promise<{
    allPassed: boolean;
    receipts: VerificationReceiptRow[];
    simulation?: Record<string, unknown>;
  }> {
    const manifest = this.store.getPackManifest(packId);
    if (!manifest) {
      throw new Error(`Unknown pack "${packId}"`);
    }

    const requested = new Set(opts.verifiers ?? ['shacl', 'cue', 'alloy', 'jdm', 'pysd']);
    const receipts: VerificationReceiptRow[] = [];
    let simulation: Record<string, unknown> | undefined;

    if (requested.has('shacl') && manifest.verifiers?.shacl) {
      const ttl = this.rdf.syncPack(this.store, packId);
      const res = await runPyShaclCheck(this.repoRoot, ttl, manifest.verifiers.shacl);
      receipts.push(
        this.store.saveVerificationReceipt({
          pack_id: packId,
          verifier: 'shacl',
          passed: res.passed,
          summary: res.summary,
          details: res.details,
        })
      );
    }

    if (requested.has('cue') && manifest.verifiers?.cue) {
      const res = await runCueCheck(this.repoRoot, manifest.verifiers.cue, opts.cueOverride);
      receipts.push(
        this.store.saveVerificationReceipt({
          pack_id: packId,
          verifier: 'cue',
          passed: res.passed,
          summary: res.summary,
          details: res.details,
        })
      );
    }

    if (requested.has('alloy') && manifest.verifiers?.alloy) {
      const res = await runAlloyCheck(this.repoRoot, manifest.verifiers.alloy);
      receipts.push(
        this.store.saveVerificationReceipt({
          pack_id: packId,
          verifier: 'alloy',
          passed: res.passed,
          summary: res.summary,
          details: res.details,
        })
      );
    }

    if (requested.has('jdm') && manifest.verifiers?.jdm) {
      const defaultPayload =
        opts.jdmPayload ??
        manifest.verifiers.jdm_default_payload ?? {
          order_total_usd: 1800,
          combined_discount: 0.25,
          available_stock: 250,
          qty: 10,
        };
      const res = await runZenJdmCheck(this.repoRoot, manifest.verifiers.jdm, defaultPayload);
      receipts.push(
        this.store.saveVerificationReceipt({
          pack_id: packId,
          verifier: 'jdm',
          passed: res.passed,
          summary: res.summary,
          details: res.details,
        })
      );
    }

    if (requested.has('pysd') && manifest.dynamics?.model_file) {
      const simParams = opts.simParams ?? this.deriveSimulationParamsFromPack(packId);
      const res = await runPySdSimulation(this.repoRoot, manifest.dynamics.model_file, simParams);
      if (res.simulation) {
        simulation = res.simulation;
        this.store.saveSimulationRun(packId, simParams, res.simulation);
      }
      receipts.push(
        this.store.saveVerificationReceipt({
          pack_id: packId,
          verifier: 'pysd',
          passed: res.passed,
          summary: res.summary,
          details: res.details,
        })
      );
    }

    const allPassed = receipts.every((r) => r.passed);
    return { allPassed, receipts, simulation };
  }

  private deriveSimulationParamsFromPack(packId: string): Record<string, number> {
    const params: Record<string, number> = {};
    if (packId === 'business-erp') {
      const rel = this.store.listRelators(packId).find((r) => r.id === 'rel_supplier_contract');
      const match = rel?.state?.match(/lead_time_days\s*=\s*(\d+(?:\.\d+)?)/i);
      if (match) {
        params.Supplier_Lead_Time = Number(match[1]);
      }
      const stock = this.store.listStocks(packId).find((s) => s.id === 'stk_inventory_on_hand');
      if (stock) {
        params.Inventory_On_Hand = stock.current_value;
      }
    }
    return params;
  }

  async reverifyStale(packId: string): Promise<{
    allPassed: boolean;
    receipts: VerificationReceiptRow[];
    remainingStale: StalenessRow[];
    simulation?: Record<string, unknown>;
  }> {
    const staleRows = this.store.listStaleness(packId);
    const needed = new Set<'shacl' | 'cue' | 'alloy' | 'jdm' | 'pysd'>();
    for (const row of staleRows) {
      for (const chk of row.required_checks) {
        if (chk === 'shacl' || chk === 'cue' || chk === 'alloy' || chk === 'jdm' || chk === 'pysd') {
          needed.add(chk);
        }
      }
    }
    if (needed.size === 0) needed.add('shacl');

    const { allPassed, receipts, simulation } = await this.runVerifiers(packId, {
      verifiers: Array.from(needed),
    });

    const targetIds = staleRows.map((r) => r.target_id);
    this.store.clearStalenessForTargets(packId, targetIds, allPassed ? 'clean' : 'failed');
    const remainingStale = this.store.listStaleness(packId);

    this.emit(packId, 'verification_completed', packId, {
      allPassed,
      clearedCount: allPassed ? targetIds.length : 0,
      remainingStaleCount: remainingStale.length,
      verifiersRun: receipts.map((r) => ({ verifier: r.verifier, passed: r.passed, summary: r.summary })),
    });

    return { allPassed, receipts, remainingStale, simulation };
  }
}
