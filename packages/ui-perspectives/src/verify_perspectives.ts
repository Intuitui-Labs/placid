import assert from "node:assert/strict";
import {
  evaluateFailureConditionInTypeScript,
  evaluateStationChecklist,
  projectRoleFailureConditions,
  projectRoleLens,
  projectStationHierarchy,
  simulateXStateV6ActorPath,
  toReactFlowCompoundGraph,
  toXStateV6Machine,
  verifyJdmFallbackOrdering,
  verifyNavigationBackstack,
} from "./lens_projector.ts";
import type {
  CanonicalGraphNode,
  StationFailureCondition,
  StationWorkHierarchy,
} from "./types.ts";

const sampleNodes: CanonicalGraphNode[] = [
  {
    node_id: "node_l0_vendor_onboarding",
    title: "Onboard & Pay Enterprise Vendor",
    parent_node_id: null,
    layer_depth: 0,
    pm: {
      goal: "Automate low-risk vendor payouts while gating high-risk exceptions.",
      kpis: ["< 5s median approval latency", "Zero unapproved payouts > $25k"],
      budget_cap_usd: 500,
      scope_approved: true,
    },
    ba: {
      rule_version: "v1.0.0",
      acceptance_criteria: ["Verified vendors <= $5,000 auto-approve deterministically."],
      jdm_decision_model: null,
    },
    projm: {
      owner_role: "VP Operations",
      sla_ms: 30000,
      dependencies: [],
      escalation_target: "Head of Procurement",
    },
    architect: {
      allowed_input_fields: ["vendor_id", "amount_usd", "vendor_verified", "category"],
      allowed_tools: ["erp_read_vendor", "audit_sink"],
      output_fields: ["final_decision", "audit_receipt"],
    },
    ux: {
      initial_screen_id: "vendor_overview",
      screens: [
        {
          screen_id: "vendor_overview",
          route_path: "/vendors",
          back_target: null,
          error_fallback: "vendor_overview",
          a11y_landmark: "main",
          transitions: [{ event: "START_ONBOARDING", target_screen_id: "vendor_list" }],
        },
        {
          screen_id: "vendor_list",
          route_path: "/vendors/list",
          back_target: "vendor_overview",
          error_fallback: "vendor_overview",
          a11y_landmark: "main",
          transitions: [],
        },
      ],
    },
    router: {
      enabled_tiers: ["tier0_jdm", "tier1_ml", "tier2_slm", "tier3_frontier_hitl"],
      slm_confidence_threshold: 0.85,
      hitl_blast_radius_usd: 25000,
    },
    qa_audit: {
      test_assertions: ["Every Layer 2 decision links back to node_l0_vendor_onboarding"],
      receipts: [],
    },
  },
  {
    node_id: "node_l1_policy_router",
    title: "KYC Policy Check & 4-Tier Hybrid Router",
    parent_node_id: "node_l0_vendor_onboarding",
    layer_depth: 1,
    pm: {
      goal: "Minimize frontier LLM token burn by resolving routine work at Tier 0-2.",
      kpis: [">= 70% deterministic or SLM resolution rate"],
      budget_cap_usd: 100,
      scope_approved: true,
    },
    ba: {
      rule_version: "v1.1.0-crystallized",
      acceptance_criteria: ["Run GoRules JDM table first; escalate only on unmatched edge cases."],
      jdm_decision_model: {
        contentType: "application/vnd.gorules.decision",
        nodes: [
          { id: "in1", type: "inputNode", name: "Scoped Vendor Payload" },
          {
            id: "dt1",
            type: "decisionTableNode",
            name: "Vendor Onboarding & Invoice Policy",
            content: {
              hitPolicy: "first",
              inputs: [
                { id: "i_amt", name: "Amount USD", field: "amount_usd", type: "expression" },
                { id: "i_ver", name: "Verified Vendor", field: "vendor_verified", type: "expression" },
                { id: "i_cat", name: "Category", field: "category", type: "expression" },
              ],
              outputs: [
                { id: "o_dec", name: "Decision", field: "decision", type: "expression" },
                { id: "o_hit", name: "Matched Tier 0", field: "matched_tier0", type: "expression" },
              ],
              rules: [
                { _id: "r_std_auto_approve", i_amt: "<= 5000", i_ver: "true" },
                { _id: "r_crystallized_urgent_hardware", i_amt: "<= 50000", i_cat: "'urgent_hardware_supplier'" },
                { _id: "r_fallback_router", i_amt: "", i_ver: "" },
              ],
            },
          },
          { id: "out1", type: "outputNode", name: "Policy Decision Output" },
        ],
        edges: [
          { id: "e1", sourceId: "in1", targetId: "dt1", type: "edge" },
          { id: "e2", sourceId: "dt1", targetId: "out1", type: "edge" },
        ],
      },
    },
    projm: {
      owner_role: "Lead Business Analyst",
      sla_ms: 5000,
      dependencies: ["node_l0_vendor_onboarding"],
      escalation_target: "Product Manager (HITL)",
    },
    architect: {
      allowed_input_fields: ["amount_usd", "vendor_verified", "category", "document_text"],
      allowed_tools: ["zen_engine_jdm", "tabular_risk_scorer", "scoped_slm", "frontier_hitl"],
      output_fields: ["decision", "router_tier", "rationale", "receipt"],
    },
    ux: {
      initial_screen_id: "vendor_list",
      screens: [
        {
          screen_id: "vendor_list",
          route_path: "/vendors",
          back_target: null,
          error_fallback: "vendor_list",
          a11y_landmark: "main",
          transitions: [{ event: "SELECT_VENDOR", target_screen_id: "kyc_review" }],
        },
        {
          screen_id: "kyc_review",
          route_path: "/vendors/:id/kyc",
          back_target: "vendor_list",
          error_fallback: "vendor_list",
          a11y_landmark: "main",
          transitions: [{ event: "SUBMIT_PAYOUT", target_screen_id: "payout_confirm" }],
        },
        {
          screen_id: "payout_confirm",
          route_path: "/vendors/:id/confirm",
          back_target: "vendor_list",
          error_fallback: "kyc_review",
          a11y_landmark: "main",
          transitions: [],
        },
      ],
    },
    router: {
      enabled_tiers: ["tier0_jdm", "tier1_ml", "tier2_slm", "tier3_frontier_hitl"],
      slm_confidence_threshold: 0.85,
      hitl_blast_radius_usd: 25000,
    },
    qa_audit: {
      test_assertions: ["Tier 0 resolves in < 5ms at $0.00"],
      receipts: [],
    },
  },
];

// 1. Verify multi-perspective projections over one shared dataset
const pmLens = projectRoleLens(sampleNodes, "pm");
const baLens = projectRoleLens(sampleNodes, "ba");
const archLens = projectRoleLens(sampleNodes, "architect");

assert.equal(pmLens.length, 2);
assert.equal(pmLens[0].lens.scope_approved, true);
assert.equal(baLens[1].jdm_rules_count, 3);
assert.deepEqual(baLens[1].jdm_rule_ids, [
  "r_std_auto_approve",
  "r_crystallized_urgent_hardware",
  "r_fallback_router",
]);
assert.ok(archLens[1].lens.allowed_input_fields.includes("amount_usd"));

// 2. Verify @xyflow/react compound node projection (Layer 0 -> Layer 1 zoom)
const flow = toReactFlowCompoundGraph(sampleNodes);
assert.equal(flow.nodes.length, 2);
assert.equal(flow.nodes[0].type, "group");
assert.equal(flow.nodes[1].parentId, "node_l0_vendor_onboarding");
assert.equal(flow.nodes[1].extent, "parent");
assert.equal(flow.edges.length, 1);
assert.equal(flow.edges[0].animated, true);

// 3. Verify crystallized JDM rules sit strictly before catch-all fallback
assert.equal(verifyJdmFallbackOrdering(sampleNodes[1]), true);

// 4. Verify UX lens projection, back-stack invariants, XState v6 beta export & live actor traversal
const uxLens = projectRoleLens(sampleNodes, "ux");
assert.equal(uxLens[1].lens.initial_screen_id, "vendor_list");
assert.deepEqual(verifyNavigationBackstack(sampleNodes[1].ux), []);

const xstateMachine = toXStateV6Machine(sampleNodes[1]);
assert.equal(xstateMachine.xstateVersion, "6.0.0-beta.4");
assert.equal(xstateMachine.initial, "vendor_list");
assert.deepEqual(xstateMachine.states.kyc_review.on.SUBMIT_PAYOUT, {
  target: "payout_confirm",
});
assert.deepEqual(xstateMachine.states.payout_confirm.on.BACK, {
  target: "vendor_list",
});
assert.deepEqual(xstateMachine.states.payout_confirm.on.ERROR_FALLBACK, {
  target: "kyc_review",
});

const visitedActorPath = simulateXStateV6ActorPath(sampleNodes[1], [
  "SELECT_VENDOR",
  "SUBMIT_PAYOUT",
  "BACK",
]);
assert.deepEqual(visitedActorPath, [
  "vendor_list",
  "kyc_review",
  "payout_confirm",
  "vendor_list",
]);

const brokenErrors = verifyNavigationBackstack({
  initial_screen_id: "home",
  screens: [
    {
      screen_id: "home",
      route_path: "/",
      a11y_landmark: "main",
      transitions: [{ event: "GO", target_screen_id: "missing" }],
    },
  ],
});
assert.ok(brokenErrors.length >= 1);

// 5. Verify Station & Role Failure Conditions projection and evaluation
const testConditions: StationFailureCondition[] = [
  {
    condition_id: "fc_pm_budget_max",
    station: "pm",
    role: "pm",
    name: "Budget cap <= $1000",
    operator: "lte",
    field_path: "pm.budget_cap_usd",
    expected_value: 1000,
    error_message: "Budget exceeds $1000 ceiling",
    severity: "blocking",
    is_enabled: true,
  },
  {
    condition_id: "fc_arch_tool_zen",
    station: "architect",
    role: "architect",
    name: "Architect must include zen_engine_jdm",
    operator: "contains",
    field_path: "architect.allowed_tools",
    expected_value: "zen_engine_jdm",
    error_message: "Allowed tools must contain zen_engine_jdm",
    severity: "blocking",
    is_enabled: true,
  },
];

const pmConditions = projectRoleFailureConditions(testConditions, "pm");
assert.equal(pmConditions.length, 1);
assert.equal(pmConditions[0].condition_id, "fc_pm_budget_max");

// sampleNodes[0] has budget_cap_usd = 500, so <= 1000 passes
const passRes = evaluateFailureConditionInTypeScript(sampleNodes[0], testConditions[0]);
assert.equal(passRes.passed, true);
assert.equal(passRes.error, null);

// A node with budget 5000 fails <= 1000
const highBudgetNode: CanonicalGraphNode = {
  ...sampleNodes[0],
  pm: { ...sampleNodes[0].pm, budget_cap_usd: 5000 },
};
const failRes = evaluateFailureConditionInTypeScript(highBudgetNode, testConditions[0]);
assert.equal(failRes.passed, false);
assert.equal(failRes.error, "Budget exceeds $1000 ceiling");

// 6. Verify Station Hierarchy of Work & Checklist Evaluation in TypeScript
const sampleHierarchies: StationWorkHierarchy[] = [
  {
    station: "pm",
    layers: [
      {
        layer_id: "pm_l1_intent",
        station: "pm",
        layer_depth: 1,
        title: "Strategic Intent & Scoping",
        order_index: 0,
        checklist: [
          {
            item_id: "chk_pm_goal",
            layer_id: "pm_l1_intent",
            station: "pm",
            title: "Define business problem and objective",
            is_mandatory: true,
            order_index: 0,
            field_path: "pm.goal",
            expected_operator: "not_empty",
          },
        ],
      },
      {
        layer_id: "pm_l2_feasibility",
        station: "pm",
        layer_depth: 2,
        title: "Quantitative Feasibility & Guardrails",
        order_index: 1,
        checklist: [
          {
            item_id: "chk_pm_kpis",
            layer_id: "pm_l2_feasibility",
            station: "pm",
            title: "Declare measurable KPI target metrics",
            is_mandatory: true,
            order_index: 0,
            field_path: "pm.kpis",
            expected_operator: "gte",
            expected_value: 1,
          },
          {
            item_id: "chk_pm_budget",
            layer_id: "pm_l2_feasibility",
            station: "pm",
            title: "Allocate non-zero budget cap",
            is_mandatory: true,
            order_index: 1,
            field_path: "pm.budget_cap_usd",
            expected_operator: "gt",
            expected_value: 0,
          },
        ],
      },
    ],
  },
];

const pmLayers = projectStationHierarchy(sampleHierarchies, "pm");
assert.equal(pmLayers.length, 2);
assert.equal(pmLayers[0].title, "Strategic Intent & Scoping");
assert.equal(pmLayers[1].checklist?.length, 2);

const checkEval = evaluateStationChecklist(sampleNodes[0], pmLayers);
assert.equal(checkEval.allPassed, true);
assert.equal(checkEval.layers.length, 2);
assert.equal(checkEval.layers[0].all_mandatory_passed, true);
assert.equal(checkEval.layers[1].items[1].passed, true);

console.log(
  "UI-PERSPECTIVES VERIFIED: Role lenses, @xyflow/react compound nodes, JDM invariant, XState 6.0.0-beta.4 actor back-stack, Failure Conditions, and Station Work Hierarchy passed."
);
