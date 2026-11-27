import type { Edge, Node } from "@xyflow/react";
import { createActor, createMachine } from "xstate";
import type {
  CanonicalGraphNode,
  JdmDecisionTableNode,
  LayerEvaluationReceipt,
  RoleLens,
  ScreenSpec,
  StationFailureCondition,
  StationWorkHierarchy,
  StationWorkLayer,
  UXNavigationPerspective,
} from "./types.ts";

export interface RoleProjectionItem<R extends RoleLens> {
  node_id: string;
  parent_node_id: string | null;
  layer_depth: 0 | 1 | 2;
  title: string;
  lens: CanonicalGraphNode[R];
  jdm_rules_count?: number;
  jdm_rule_ids?: string[];
}

function findDecisionTable(node: CanonicalGraphNode): JdmDecisionTableNode | undefined {
  const jdm = node.ba.jdm_decision_model;
  if (!jdm) return undefined;
  return jdm.nodes.find(
    (n): n is JdmDecisionTableNode => n.type === "decisionTableNode"
  );
}

/**
 * Projects the canonical database nodes through a strict single-persona UI lens
 * so no role sees the "500-button monster" of unrelated layers.
 */
export function projectRoleLens<R extends RoleLens>(
  nodes: readonly CanonicalGraphNode[],
  role: R
): RoleProjectionItem<R>[] {
  return nodes.map((node) => {
    const item: RoleProjectionItem<R> = {
      node_id: node.node_id,
      parent_node_id: node.parent_node_id,
      layer_depth: node.layer_depth,
      title: node.title,
      lens: node[role],
    };

    if (role === "ba") {
      const dt = findDecisionTable(node);
      if (dt) {
        item.jdm_rules_count = dt.content.rules.length;
        item.jdm_rule_ids = dt.content.rules.map((r) => r._id);
      }
    }

    return item;
  });
}

export interface CanvasProjection {
  nodes: Node[];
  edges: Edge[];
}

/**
 * Transforms hierarchical canonical nodes into `@xyflow/react` compound parent/child
 * sub-flow nodes so Layer 0 containers expand cleanly into Layer 1/2 routers.
 */
export function toReactFlowCompoundGraph(
  canonicalNodes: readonly CanonicalGraphNode[]
): CanvasProjection {
  const nodes: Node[] = [];
  const edges: Edge[] = [];
  let childIndex = 0;

  for (const node of canonicalNodes) {
    if (node.parent_node_id === null) {
      nodes.push({
        id: node.node_id,
        type: "group",
        position: { x: 40, y: 40 },
        style: { width: 640, height: 260 },
        data: {
          label: node.title,
          layerDepth: node.layer_depth,
          goal: node.pm.goal,
          scopeApproved: node.pm.scope_approved,
        },
      });
    } else {
      nodes.push({
        id: node.node_id,
        parentId: node.parent_node_id,
        extent: "parent",
        position: { x: 40 + childIndex * 240, y: 90 },
        data: {
          label: node.title,
          layerDepth: node.layer_depth,
          ruleVersion: node.ba.rule_version,
          ownerRole: node.projm.owner_role,
          slaMs: node.projm.sla_ms,
          enabledTiers: node.router.enabled_tiers,
        },
      });
      childIndex += 1;
    }

    for (const dep of node.projm.dependencies) {
      edges.push({
        id: `e_${dep}__${node.node_id}`,
        source: dep,
        target: node.node_id,
        animated: true,
      });
    }
  }

  return { nodes, edges };
}

/**
 * Verifies that any non-fallback crystallized rule appears strictly before the
 * catch-all fallback row in a first-hit JDM table.
 */
export function verifyJdmFallbackOrdering(node: CanonicalGraphNode): boolean {
  const dt = findDecisionTable(node);
  if (!dt) return true;
  const rules = dt.content.rules;
  if (rules.length === 0) return false;
  return rules[rules.length - 1]._id === "r_fallback_router";
}

/**
 * Deterministic Poka-Yoke gate verifying screen reachability, valid transition targets,
 * and explicit non-self-referential back_target on every non-initial screen.
 */
export function verifyNavigationBackstack(ux: UXNavigationPerspective): string[] {
  const byId = new Map<string, ScreenSpec>();
  for (const screen of ux.screens) {
    byId.set(screen.screen_id, screen);
  }
  const errors: string[] = [];

  if (!byId.has(ux.initial_screen_id)) {
    errors.push(`initial_screen_id '${ux.initial_screen_id}' missing from screens`);
    return errors;
  }

  for (const s of ux.screens) {
    if (s.screen_id !== ux.initial_screen_id) {
      if (!s.back_target) {
        errors.push(`screen '${s.screen_id}' missing explicit back_target`);
      } else if (s.back_target === s.screen_id) {
        errors.push(`screen '${s.screen_id}' cannot set back_target to itself`);
      } else if (!byId.has(s.back_target)) {
        errors.push(`screen '${s.screen_id}' back_target '${s.back_target}' does not exist`);
      }
    }
    if (s.error_fallback && !byId.has(s.error_fallback)) {
      errors.push(`screen '${s.screen_id}' error_fallback '${s.error_fallback}' does not exist`);
    }
    for (const tr of s.transitions) {
      if (!byId.has(tr.target_screen_id)) {
        errors.push(`screen '${s.screen_id}' transition target '${tr.target_screen_id}' does not exist`);
      }
    }
  }

  const visited = new Set<string>([ux.initial_screen_id]);
  const queue: string[] = [ux.initial_screen_id];
  while (queue.length > 0) {
    const curr = queue.shift()!;
    const spec = byId.get(curr);
    if (!spec) continue;
    for (const tr of spec.transitions) {
      if (byId.has(tr.target_screen_id) && !visited.has(tr.target_screen_id)) {
        visited.add(tr.target_screen_id);
        queue.push(tr.target_screen_id);
      }
    }
    if (spec.error_fallback && byId.has(spec.error_fallback) && !visited.has(spec.error_fallback)) {
      visited.add(spec.error_fallback);
      queue.push(spec.error_fallback);
    }
  }

  for (const s of ux.screens) {
    if (!visited.has(s.screen_id)) {
      errors.push(`orphan unreachable screen '${s.screen_id}'`);
    }
  }

  return errors;
}

export interface XStateMachineDefinition {
  xstateVersion: "6.0.0-beta.4";
  id: string;
  initial: string;
  states: Record<
    string,
    {
      meta: { routePath: string; a11yLandmark: string };
      on: Record<string, { target: string }>;
    }
  >;
}

/**
 * Compiles a node's UXNavigationPerspective directly into an XState v6 beta
 * (`6.0.0-beta.4`) statechart machine definition.
 */
export function toXStateV6Machine(node: CanonicalGraphNode): XStateMachineDefinition {
  const states: XStateMachineDefinition["states"] = {};
  for (const s of node.ux.screens) {
    const on: Record<string, { target: string }> = {};
    for (const tr of s.transitions) {
      on[tr.event] = { target: tr.target_screen_id };
    }
    if (s.back_target) {
      on.BACK = { target: s.back_target };
    }
    if (s.error_fallback) {
      on.ERROR_FALLBACK = { target: s.error_fallback };
    }
    states[s.screen_id] = {
      meta: {
        routePath: s.route_path,
        a11yLandmark: s.a11y_landmark,
      },
      on,
    };
  }
  return {
    xstateVersion: "6.0.0-beta.4",
    id: node.node_id,
    initial: node.ux.initial_screen_id,
    states,
  };
}

/** Backwards-compatible alias kept for existing callers. */
export const toXStateV5Machine = toXStateV6Machine;

/**
 * Instantiates a live XState v6 beta (`createMachine` + `createActor`) runtime
 * actor and replays navigation events, returning visited state IDs in order.
 */
export function simulateXStateV6ActorPath(
  node: CanonicalGraphNode,
  events: readonly string[]
): string[] {
  const def = toXStateV6Machine(node);
  const machine = createMachine({
    id: def.id,
    initial: def.initial,
    states: def.states,
  } as any);
  const actor = createActor(machine).start();
  const visited: string[] = [String(actor.getSnapshot().value)];
  try {
    for (const eventType of events) {
      actor.send({ type: eventType });
      visited.push(String(actor.getSnapshot().value));
    }
  } finally {
    actor.stop();
  }
  return visited;
}

/**
 * Filters station failure conditions down to those owned by or relevant to a specific role lens.
 */
export function projectRoleFailureConditions(
  conditions: readonly StationFailureCondition[],
  role: RoleLens
): StationFailureCondition[] {
  return conditions.filter((c) => c.role === role || c.station === role);
}

function resolveDotPath(target: any, path: string): any {
  if (!target || !path) return undefined;
  const parts = path.split(".");
  let curr = target;
  for (const part of parts) {
    if (curr === null || curr === undefined) return undefined;
    curr = curr[part];
  }
  return curr;
}

/**
 * Deterministic failure condition evaluator for station gates (TypeScript parity with Python).
 */
export function evaluateFailureConditionInTypeScript(
  node: CanonicalGraphNode,
  cond: StationFailureCondition
): { passed: boolean; error: string | null } {
  if (!cond.is_enabled) {
    return { passed: true, error: null };
  }

  const val = resolveDotPath(node, cond.field_path);

  let passed = true;
  switch (cond.operator) {
    case "not_empty":
      if (val === null || val === undefined) {
        passed = false;
      } else if (typeof val === "string" || Array.isArray(val)) {
        passed = val.length > 0;
      } else if (typeof val === "object") {
        passed = Object.keys(val).length > 0;
      }
      break;
    case "is_true":
      passed = Boolean(val) === true;
      break;
    case "is_false":
      passed = Boolean(val) === false;
      break;
    case "gte": {
      const num = Array.isArray(val) ? val.length : Number(val);
      passed = !isNaN(num) && num >= Number(cond.expected_value);
      break;
    }
    case "lte": {
      const num = Array.isArray(val) ? val.length : Number(val);
      passed = !isNaN(num) && num <= Number(cond.expected_value);
      break;
    }
    case "eq":
      passed = val === cond.expected_value;
      break;
    case "neq":
      passed = val !== cond.expected_value;
      break;
    case "contains":
      if (Array.isArray(val)) {
        passed = val.includes(cond.expected_value);
      } else if (typeof val === "string") {
        passed = val.includes(String(cond.expected_value));
      } else if (typeof val === "object" && val !== null) {
        passed = String(cond.expected_value) in val;
      } else {
        passed = false;
      }
      break;
    case "regex":
      try {
        const re = new RegExp(String(cond.expected_value));
        passed = re.test(String(val ?? ""));
      } catch {
        passed = false;
      }
      break;
    case "custom_jdm":
      passed = Boolean(node.ba.jdm_decision_model);
      break;
    default:
      passed = true;
  }

  return {
    passed,
    error: passed ? null : cond.error_message,
  };
}

/**
 * Filters a station work hierarchy to match a role lens (e.g. 'pm' sees PM station work layers).
 */
export function projectStationHierarchy(
  hierarchies: readonly StationWorkHierarchy[],
  role: RoleLens
): StationWorkLayer[] {
  const match = hierarchies.find((h) => h.station === role);
  return match ? match.layers : [];
}

/**
 * Evaluates a node against a station's work layers and checklists in TypeScript.
 */
export function evaluateStationChecklist(
  node: CanonicalGraphNode,
  layers: readonly StationWorkLayer[]
): { allPassed: boolean; layers: LayerEvaluationReceipt[] } {
  let allPassed = true;
  const receipts: LayerEvaluationReceipt[] = [];

  for (const layer of layers) {
    let layerMandatoryPassed = true;
    const itemReceipts: LayerEvaluationReceipt["items"] = [];

    for (const item of layer.checklist ?? []) {
      let passed = true;
      let evidence = "Sign-off criteria met";

      if (item.field_path) {
        const val = resolveDotPath(node, item.field_path);
        const op = item.expected_operator || "not_empty";
        if (op === "not_empty") {
          passed = val !== null && val !== undefined && (typeof val === "string" ? val.length > 0 : true);
        } else if (op === "is_true") {
          passed = Boolean(val) === true;
        } else if (op === "gte") {
          const num = Array.isArray(val) ? val.length : Number(val);
          passed = !isNaN(num) && num >= Number(item.expected_value);
        } else if (op === "gt") {
          const num = Array.isArray(val) ? val.length : Number(val);
          passed = !isNaN(num) && num > Number(item.expected_value);
        }
        evidence = `${item.field_path} (${op}) -> ${passed ? "PASS" : "FAIL"}`;
      }

      if (item.is_mandatory && !passed) {
        layerMandatoryPassed = false;
        allPassed = false;
      }

      itemReceipts.push({
        item_id: item.item_id,
        title: item.title,
        is_mandatory: item.is_mandatory,
        passed,
        evidence,
      });
    }

    receipts.push({
      layer_id: layer.layer_id,
      title: layer.title,
      layer_depth: layer.layer_depth,
      all_mandatory_passed: layerMandatoryPassed,
      items: itemReceipts,
    });
  }

  return { allPassed, layers: receipts };
}
