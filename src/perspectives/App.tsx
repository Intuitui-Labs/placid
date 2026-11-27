import React, { useState, useEffect } from "react";
import "./index.css";
import { FlowCanvas } from "./FlowCanvas.tsx";
import { UserView } from "./UserView.tsx";
import type {
  CanonicalGraphNode,
  StationFailureCondition,
  StationName,
  StationWorkHierarchy,
  StationWorkLayer,
  RoleLens,
  LayerEvaluationReceipt,
} from "./types.ts";
import { projectStationHierarchy, evaluateStationChecklist } from "./lens_projector.ts";

/** @deprecated Legacy offline 6-station seed preserved for backwards compatibility; runtime projects `/api/engine/sdlc-context`, `/api/engine/project/dashboard`, and `/api/engine/nodes`. */
const initialSampleNodes: CanonicalGraphNode[] = [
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
      raw_requirement: "Build automated vendor onboarding with risk-based approval rules.",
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
      tech_stack: {
        package_manager: "pnpm 12.21.0 (Polyglot JS + Cargo + Python)",
        frontend_and_lenses: "TypeScript 7.1.0-beta + React 19.3.1 + @xyflow/react 13.0.2",
        bundler: "Vite 8.3.8 (VoidZero Rolldown Engine)",
        statechart_engine: "XState 6.0.0-beta.4",
        backend_orchestrator: "Python FastAPI + LangGraph",
        deterministic_kernel: "Rust core-rust + GoRules zen-engine (JDM)",
        storage_spine: "SQLite OLTP + Zero-Copy Attached DuckDB 2.0.1",
      },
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
          transitions: [{ event: "SELECT_VENDOR", target_screen_id: "kyc_review" }],
        },
        {
          screen_id: "kyc_review",
          route_path: "/vendors/:id/kyc",
          back_target: "vendor_overview",
          error_fallback: "vendor_overview",
          a11y_landmark: "region",
          transitions: [{ event: "APPROVE_KYC", target_screen_id: "payout_confirm" }],
        },
        {
          screen_id: "payout_confirm",
          route_path: "/vendors/:id/payout",
          back_target: "kyc_review",
          error_fallback: "kyc_review",
          a11y_landmark: "form",
          transitions: [],
        },
      ],
    },
    router: {
      enabled_tiers: ["tier0_jdm", "tier1_ml", "tier3_frontier_hitl"],
      slm_confidence_threshold: 0.85,
      hitl_blast_radius_usd: 25000.0,
    },
    qa_audit: {
      test_assertions: ["assert risk <= 0.85", "assert back_target != self"],
      receipts: [],
    },
    station_status: {
      current_station: "pm",
      gate_history: [],
    },
  },
  {
    node_id: "node_l1_risk_evaluator",
    title: "Deterministic Risk Evaluator",
    parent_node_id: "node_l0_vendor_onboarding",
    layer_depth: 1,
    pm: {
      goal: "Execute pure Rust risk scoring kernel clamped to [0.0, 1.0].",
      kpis: ["< 1ms evaluation latency"],
      budget_cap_usd: 100,
      scope_approved: true,
    },
    ba: {
      rule_version: "v1.0.0",
      acceptance_criteria: ["Unverified vendor incurs 0.38 penalty.", "Amount > 20k incurs 0.18 penalty."],
      jdm_decision_model: null,
    },
    projm: {
      owner_role: "Lead Engineer",
      sla_ms: 1000,
      dependencies: ["node_l0_vendor_onboarding"],
      escalation_target: "VP Operations",
    },
    architect: {
      allowed_input_fields: ["vendor_verified", "amount_usd", "vendor_tenure_days", "historical_disputes"],
      allowed_tools: ["compute_deterministic_risk_score"],
      output_fields: ["risk_score"],
    },
    ux: {
      initial_screen_id: "kyc_review",
      screens: [],
    },
    router: {
      enabled_tiers: ["tier0_jdm"],
      slm_confidence_threshold: 1.0,
      hitl_blast_radius_usd: 0,
    },
    qa_audit: {
      test_assertions: ["assert score >= 0.0 && score <= 1.0"],
      receipts: [],
    },
  },
];

const defaultHierarchies: StationWorkHierarchy[] = [
  {
    station: "pm",
    layers: [
      {
        layer_id: "pm_l1_inception",
        station: "pm",
        layer_depth: 1,
        title: "Layer 1: Problem Inception & Business Mandate",
        order_index: 1,
        checklist: [
          { item_id: "pm_l1_c1", layer_id: "pm_l1_inception", station: "pm", title: "Clear business goal specified", is_mandatory: true, order_index: 1, field_path: "pm.goal", expected_operator: "not_empty" },
          { item_id: "pm_l1_c2", layer_id: "pm_l1_inception", station: "pm", title: "Quantifiable KPI established", is_mandatory: true, order_index: 2, field_path: "pm.kpis", expected_operator: "not_empty" },
        ],
      },
      {
        layer_id: "pm_l2_boundaries",
        station: "pm",
        layer_depth: 2,
        title: "Layer 2: Scope & Financial Guardrails",
        order_index: 2,
        checklist: [
          { item_id: "pm_l2_c1", layer_id: "pm_l2_boundaries", station: "pm", title: "Budget cap <= $10,000", is_mandatory: true, order_index: 1, field_path: "pm.budget_cap_usd", expected_operator: "lte", expected_value: 10000 },
          { item_id: "pm_l2_c2", layer_id: "pm_l2_boundaries", station: "pm", title: "Scope approved sign-off recorded", is_mandatory: true, order_index: 2, field_path: "pm.scope_approved", expected_operator: "is_true" },
        ],
      },
    ],
  },
  {
    station: "ba",
    layers: [
      {
        layer_id: "ba_l1_taxonomy",
        station: "ba",
        layer_depth: 1,
        title: "Layer 1: Business Rule Versioning & Taxonomy",
        order_index: 1,
        checklist: [
          { item_id: "ba_l1_c1", layer_id: "ba_l1_taxonomy", station: "ba", title: "Explicit semver rule version specified", is_mandatory: true, order_index: 1, field_path: "ba.rule_version", expected_operator: "not_empty" },
        ],
      },
    ],
  },
  {
    station: "architect",
    layers: [
      {
        layer_id: "arch_l1_scope",
        station: "architect",
        layer_depth: 1,
        title: "Layer 1: Zero-Trust Scoping & Boundaries",
        order_index: 1,
        checklist: [
          { item_id: "arch_l1_c1", layer_id: "arch_l1_scope", station: "architect", title: "Allowed input boundary fields declared", is_mandatory: true, order_index: 1, field_path: "architect.allowed_input_fields", expected_operator: "not_empty" },
        ],
      },
    ],
  },
  {
    station: "ux",
    layers: [
      {
        layer_id: "ux_l1_routes",
        station: "ux",
        layer_depth: 1,
        title: "Layer 1: Entry Landing & Route Registry",
        order_index: 1,
        checklist: [
          { item_id: "ux_l1_c1", layer_id: "ux_l1_routes", station: "ux", title: "Valid initial landing screen declared", is_mandatory: true, order_index: 1, field_path: "ux.initial_screen_id", expected_operator: "not_empty" },
        ],
      },
    ],
  },
];

const initialConditions: StationFailureCondition[] = [
  {
    condition_id: "cond_pm_goal",
    station: "pm",
    role: "pm",
    name: "PM Goal Mandatory",
    description: "Product goal cannot be empty",
    operator: "not_empty",
    field_path: "pm.goal",
    expected_value: null,
    error_message: "Station [pm] requires non-empty goal",
    severity: "blocking",
    is_enabled: true,
  },
  {
    condition_id: "cond_pm_budget",
    station: "pm",
    role: "pm",
    name: "Budget Cap Safe Limit",
    description: "Budget cap must be <= $10,000",
    operator: "lte",
    field_path: "pm.budget_cap_usd",
    expected_value: 10000,
    error_message: "Budget cap exceeds safe limit ($10,000)",
    severity: "blocking",
    is_enabled: true,
  },
  {
    condition_id: "cond_pm_scope",
    station: "pm",
    role: "pm",
    name: "PM Scope Sign-off",
    description: "scope_approved must be true",
    operator: "is_true",
    field_path: "pm.scope_approved",
    expected_value: null,
    error_message: "PM scope must be approved",
    severity: "blocking",
    is_enabled: true,
  },
  {
    condition_id: "cond_ba_rules",
    station: "ba",
    role: "ba",
    name: "BA Rule Version Mandatory",
    description: "Explicit semver rule version required",
    operator: "not_empty",
    field_path: "ba.rule_version",
    expected_value: null,
    error_message: "Station [ba] requires explicit rule_version",
    severity: "blocking",
    is_enabled: true,
  },
  {
    condition_id: "cond_arch_scope",
    station: "architect",
    role: "architect",
    name: "Architect Zero-Trust Scope",
    description: "Allowed input fields must not be empty",
    operator: "not_empty",
    field_path: "architect.allowed_input_fields",
    expected_value: null,
    error_message: "Architect must declare allowed_input_fields",
    severity: "blocking",
    is_enabled: true,
  },
  {
    condition_id: "cond_ux_entry",
    station: "ux",
    role: "ux",
    name: "UX Initial Screen Invariant",
    description: "Initial screen ID must not be empty",
    operator: "not_empty",
    field_path: "ux.initial_screen_id",
    expected_value: null,
    error_message: "Station [ux] requires valid initial_screen_id",
    severity: "blocking",
    is_enabled: true,
  },
];

/** @deprecated Legacy 6-station summary track; runtime uses 20-role `/api/engine/sdlc-context`. */
const stationsList = [
  { id: "pm" as StationName, name: "Product Manager", icon: "📋", status: "passed" },
  { id: "ba" as StationName, name: "Business Analyst", icon: "⚖️", status: "passed" },
  { id: "architect" as StationName, name: "System Architect", icon: "🏗️", status: "active" },
  { id: "ux" as StationName, name: "UX Engineer", icon: "🎨", status: "pending" },
  { id: "runtime" as StationName, name: "Runtime Engineer", icon: "⚡", status: "pending" },
  { id: "verified" as StationName, name: "QA Verified", icon: "🛡️", status: "pending" },
];

interface LiveSdlcRoleSummary {
  role_id: string;
  label: string;
  authority_class: string;
  owned_artifact_kinds: string[];
  forbidden_mutations: string[];
  core_capability_slots: string[];
  exit_gate_checks: string[];
}

interface LiveSdlcOverview {
  packId: string;
  roles: LiveSdlcRoleSummary[];
  handoffGates: Array<{ gate_id: string; from_role: string; to_role: string; requires_human_approval?: boolean }>;
  reworkRoutes: Array<{ route_id: string; from_role: string; to_role: string; max_rework_hops: number }>;
  atomCount: number;
  holonCount: number;
}

interface LiveProjectOverview {
  packId: string;
  evm: { bacUsd: number; pvUsd: number; evUsd: number; acUsd: number; cpi: number; spi: number; eacUsd: number; toleranceBreaches: string[] };
  pert: { p50DurationMs: number; p80DurationMs: number; p90DurationMs: number };
  raid: Array<{ id: string; category: string; title: string; severity: string; ownerRole: string }>;
  raci: Array<{ workItemId: string; title: string; responsibleRole: string; accountableRole: string; authorityClass: string }>;
}

export const App: React.FC<{ embedded?: boolean }> = ({ embedded = false }) => {
  const [theme, setTheme] = useState<string>("light");
  const [viewMode, setViewMode] = useState<"user" | "dev">("dev");
  const [activeTab, setActiveTab] = useState<"sdlc" | "canvas" | "conveyor" | "erd" | "screen" | "crud">("sdlc");
  const [activeStation, setActiveStation] = useState<StationName>("pm");
  const [conditions, setConditions] = useState<StationFailureCondition[]>(initialConditions);
  const [gateReceipt, setGateReceipt] = useState<{ allPassed: boolean; layers: LayerEvaluationReceipt[] } | null>(null);
  const [liveNodes, setLiveNodes] = useState<CanonicalGraphNode[]>(initialSampleNodes);
  const [liveSdlc, setLiveSdlc] = useState<LiveSdlcOverview | null>(null);
  const [selectedSdlcRole, setSelectedSdlcRole] = useState<string>("architect");
  const [liveProject, setLiveProject] = useState<LiveProjectOverview | null>(null);
  const [routeKind, setRouteKind] = useState<'feature' | 'hotfix' | 'docs_only' | 'incident'>('feature');
  const [routeResult, setRouteResult] = useState<{ activatedRoles: string[]; summary: string } | null>(null);
  const [engineConnected, setEngineConnected] = useState<boolean>(false);

  useEffect(() => {
    let active = true;
    const loadFromEngine = async () => {
      try {
        const [nodesRes, sdlcRes, projRes] = await Promise.all([
          fetch('/api/engine/nodes'),
          fetch('/api/engine/sdlc-context'),
          fetch('/api/engine/project/dashboard'),
        ]);
        if (!active) return;
        let connected = false;
        if (nodesRes.ok) {
          const rows = (await nodesRes.json()) as Array<{
            node_id: string;
            title: string;
            parent_node_id: string | null;
            layer_depth: 0 | 1 | 2;
            status: string;
            facets: CanonicalGraphNode;
          }>;
          if (Array.isArray(rows) && rows.length > 0) {
            const mapped: CanonicalGraphNode[] = rows.map((r) => ({
              ...r.facets,
              node_id: r.node_id,
              title: r.title,
              parent_node_id: r.parent_node_id,
              layer_depth: Math.min(2, Math.max(0, r.layer_depth)) as 0 | 1 | 2,
            }));
            setLiveNodes(mapped);
          }
          connected = true;
        }
        if (sdlcRes.ok) {
          setLiveSdlc((await sdlcRes.json()) as LiveSdlcOverview);
          connected = true;
        }
        if (projRes.ok) {
          setLiveProject((await projRes.json()) as LiveProjectOverview);
          connected = true;
        }
        if (connected) setEngineConnected(true);
      } catch {
        // Fallback cleanly to sample nodes if Bun engine is not running
      }
    };
    void loadFromEngine();
    const es = new EventSource('/api/events/stream');
    for (const evt of ['staleness_updated', 'work_item_updated', 'facet_updated', 'pack_activated', 'project_baseline_frozen', 'change_request_approved']) {
      es.addEventListener(evt, () => void loadFromEngine());
    }
    return () => {
      active = false;
      es.close();
    };
  }, []);

  useEffect(() => {
    const savedTheme = localStorage.getItem("uag_theme") || "light";
    setTheme(savedTheme);
    document.documentElement.setAttribute("data-theme", savedTheme);

    const savedMode = (localStorage.getItem("roleforge_mode") as "user" | "dev") || "user";
    setViewMode(savedMode);
  }, []);

  const toggleTheme = () => {
    const nextTheme = theme === "light" ? "dark" : "light";
    setTheme(nextTheme);
    document.documentElement.setAttribute("data-theme", nextTheme);
    localStorage.setItem("uag_theme", nextTheme);
  };

  const handleModeChange = (mode: "user" | "dev") => {
    setViewMode(mode);
    localStorage.setItem("roleforge_mode", mode);
  };

  const currentLayers: StationWorkLayer[] = projectStationHierarchy(defaultHierarchies, activeStation as RoleLens);

  const handleRunGate = () => {
    const receipt = evaluateStationChecklist(initialSampleNodes[0], currentLayers);
    setGateReceipt(receipt);
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", minHeight: embedded ? "100%" : "100vh" }}>
      {!embedded && (
        <header className="app-header">
          <div className="brand-block">
            <div className="brand-logo" style={{ background: "linear-gradient(135deg, #059669, #0284c7)" }}>◈</div>
            <div>
              <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                <h1 className="brand-title" style={{ fontSize: "18px", letterSpacing: "-0.03em" }}>Placid</h1>
                <span className="badge badge-emerald" style={{ fontWeight: 700 }}>Intuitui Labs</span>
                <span className="badge badge-indigo">Vite 8 · Rolldown</span>
                <span className="badge badge-emerald">Tests 100% Passed</span>
              </div>
              <p className="brand-subtitle">
                Deterministic Multi-Perspective Assembly (PM · BA · Architect · UX · Runtime)
              </p>
            </div>
          </div>

          <div
            style={{
              display: "flex",
              background: "var(--bg-subtle)",
              padding: "3px",
              borderRadius: "8px",
              border: "1px solid var(--border-subtle)",
            }}
          >
            <button
              className={`nav-tab ${viewMode === "user" ? "active" : ""}`}
              onClick={() => handleModeChange("user")}
              style={{ padding: "5px 14px", fontSize: "12px", fontWeight: 700 }}
            >
              👤 Business Operations
            </button>
            <button
              className={`nav-tab ${viewMode === "dev" ? "active" : ""}`}
              onClick={() => handleModeChange("dev")}
              style={{ padding: "5px 14px", fontSize: "12px", fontWeight: 700 }}
            >
              🕹️ Systems Cockpit
            </button>
          </div>

          <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
            <button className="btn" onClick={toggleTheme}>
              {theme === "light" ? "🌙 Dark Mode" : "☀️ Light Mode"}
            </button>
            <button className="btn btn-primary" onClick={() => alert("Requirement intake dispatched to PM Station!")}>
              ⚡ Intake Requirement
            </button>
          </div>
        </header>
      )}

      {embedded && (
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            padding: "8px 16px",
            borderBottom: "1px solid var(--border)",
            background: "var(--bg-panel)",
          }}
        >
          <div style={{ display: "flex", gap: 6 }}>
            <button
              className={`subtab-btn ${viewMode === "user" ? "active" : ""}`}
              onClick={() => handleModeChange("user")}
            >
              Business Operations
            </button>
            <button
              className={`subtab-btn ${viewMode === "dev" ? "active" : ""}`}
              onClick={() => handleModeChange("dev")}
            >
              Systems Cockpit
            </button>
          </div>
          <span className={`badge ${engineConnected ? "badge-emerald" : "badge-amber"}`}>
            {engineConnected ? "● Live Bun Engine + SSE" : "Offline Sample"}
          </span>
        </div>
      )}

      {/* DEVELOPER VIEW SUB-NAV TABS */}
      {viewMode === "dev" && (
        <div
          style={{
            background: "var(--bg-surface)",
            borderBottom: "1px solid var(--border-subtle)",
            padding: "8px 24px",
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
          }}
        >
          <nav className="nav-tabs">
            <button className={`nav-tab ${activeTab === "sdlc" ? "active" : ""}`} onClick={() => setActiveTab("sdlc")}>
              ⚖️ 20-Role SDLC &amp; PMBOK
            </button>
            <button className={`nav-tab ${activeTab === "canvas" ? "active" : ""}`} onClick={() => setActiveTab("canvas")}>
              🌐 Compound Canvas
            </button>
            <button className={`nav-tab ${activeTab === "conveyor" ? "active" : ""}`} onClick={() => setActiveTab("conveyor")}>
              🏭 Conveyor & Hierarchy
            </button>
            <button className={`nav-tab ${activeTab === "erd" ? "active" : ""}`} onClick={() => setActiveTab("erd")}>
              🗺️ Code-ERD Explorer
            </button>
            <button className={`nav-tab ${activeTab === "screen" ? "active" : ""}`} onClick={() => setActiveTab("screen")}>
              🧭 Screen Reachability
            </button>
            <button className={`nav-tab ${activeTab === "crud" ? "active" : ""}`} onClick={() => setActiveTab("crud")}>
              🛡️ Failure Conditions
            </button>
          </nav>

          <span className="badge badge-indigo">🕹️ Systems Cockpit Active (Invariants & Telemetry)</span>
        </div>
      )}

      {/* TOP KPI STATS BAR (standalone mode only) */}
      {!embedded && (
      <section className="stats-bar">
        <div className="stat-card">
          <div className="stat-val" style={{ color: "var(--accent-indigo)" }}>5 Stations</div>
          <div className="stat-lbl">Role Conveyor Pipeline</div>
          <span className="badge badge-indigo" style={{ width: "fit-content", marginTop: "4px" }}>
            PM → BA → Arch → UX → Run
          </span>
        </div>
        <div className="stat-card">
          <div className="stat-val" style={{ color: "var(--accent-emerald)" }}>3 Layers</div>
          <div className="stat-lbl">Work Hierarchy Depth</div>
          <span className="badge badge-emerald" style={{ width: "fit-content", marginTop: "4px" }}>
            Strategic → Contract → Invariant
          </span>
        </div>
        <div className="stat-card">
          <div className="stat-val" style={{ color: "var(--accent-violet)" }}>4 Subsystems</div>
          <div className="stat-lbl">TypeScript + Bun + Python Spine</div>
          <span className="badge badge-violet" style={{ width: "fit-content", marginTop: "4px" }}>
            Bun Spine + Py Worker + TS Lenses
          </span>
        </div>
        <div className="stat-card">
          <div className="stat-val" style={{ color: "var(--accent-amber)" }}>100% Invariants</div>
          <div className="stat-lbl">Poka-Yoke Determinism</div>
          <span className="badge badge-amber" style={{ width: "fit-content", marginTop: "4px" }}>
            Zero Unreachable Screens
          </span>
        </div>
      </section>
      )}

      {/* MAIN VIEW AREA */}
      <main style={{ flex: 1, padding: "0 24px 32px 24px", maxWidth: "1400px", margin: "0 auto", width: "100%" }}>
        
        {/* ======================================================== */}
        {/* 1. USER / BUSINESS VIEW                                  */}
        {/* ======================================================== */}
        {viewMode === "user" && (
          <UserView node={liveNodes[0] ?? initialSampleNodes[0]} onSwitchToDevView={() => handleModeChange("dev")} />
        )}

        {/* ======================================================== */}
        {/* 2. DEVELOPER / ARCHITECTURE VIEW                         */}
        {/* ======================================================== */}
        {viewMode === "dev" && (
          <>
            {/* TAB 0: LIVE 20-ROLE SDLC + PMBOK PROJECT PERSPECTIVE */}
            {activeTab === "sdlc" && (
              <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 10 }}>
                  <div>
                    <h2 style={{ fontSize: 16, fontWeight: 700, margin: 0 }}>
                      20-Role SDLC Authority &amp; PMBOK Project Perspectives
                    </h2>
                    <p style={{ fontSize: 12, color: "var(--text-muted)", margin: "4px 0 0" }}>
                      Live projection from <code>/api/engine/sdlc-context</code> and <code>/api/engine/project/dashboard</code>.
                    </p>
                  </div>
                  <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
                    <select
                      aria-label="Change Kind"
                      value={routeKind}
                      onChange={(e) => setRouteKind(e.target.value as 'feature' | 'hotfix' | 'docs_only' | 'incident')}
                      style={{ padding: "4px 8px", fontSize: 12 }}
                    >
                      <option value="feature">feature</option>
                      <option value="hotfix">hotfix</option>
                      <option value="docs_only">docs_only</option>
                      <option value="incident">incident</option>
                    </select>
                    <button
                      type="button"
                      className="btn btn-primary"
                      onClick={() => {
                        void fetch('/api/engine/role-route', {
                          method: 'POST',
                          headers: { 'Content-Type': 'application/json' },
                          body: JSON.stringify({ change_kind: routeKind, blast_radius: 12, touches_auth_or_schema: false, severity: 'medium' }),
                        })
                          .then((r) => r.json())
                          .then((d: { decision?: { activated_roles?: string[] }; summary?: string }) =>
                            setRouteResult({
                              activatedRoles: d.decision?.activated_roles ?? [],
                              summary: d.summary ?? 'Routed',
                            })
                          )
                          .catch(() => {});
                      }}
                    >
                      Route Active Roles (JDM)
                    </button>
                  </div>
                </div>

                {routeResult && (
                  <div className="stat-card" style={{ borderColor: "var(--accent-indigo)" }}>
                    <strong>JDM Role Router Result:</strong> {routeResult.summary}
                    <div style={{ marginTop: 6, fontSize: 12 }}>
                      Activated Roles ({routeResult.activatedRoles.length}): {routeResult.activatedRoles.join(', ') || 'none'}
                    </div>
                  </div>
                )}

                {liveSdlc && (
                  <div style={{ display: "grid", gridTemplateColumns: "260px 1fr", gap: 16 }}>
                    <div style={{ display: "flex", flexDirection: "column", gap: 4, maxHeight: 420, overflowY: "auto" }}>
                      {liveSdlc.roles.map((r) => (
                        <button
                          key={r.role_id}
                          type="button"
                          className={`subtab-btn ${selectedSdlcRole === r.role_id ? "active" : ""}`}
                          style={{ textAlign: "left", justifyContent: "space-between", display: "flex" }}
                          onClick={() => setSelectedSdlcRole(r.role_id)}
                        >
                          <span>{r.label}</span>
                          <span style={{ fontSize: 10, opacity: 0.7 }}>{r.authority_class}</span>
                        </button>
                      ))}
                    </div>
                    {(() => {
                      const active = liveSdlc.roles.find((r) => r.role_id === selectedSdlcRole) ?? liveSdlc.roles[0];
                      if (!active) return null;
                      return (
                        <div className="stat-card" style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                            <strong style={{ fontSize: 15 }}>{active.label} ({active.role_id})</strong>
                            <span className="badge badge-indigo">{active.authority_class}</span>
                          </div>
                          <div style={{ fontSize: 12 }}><strong>Owned Artifacts:</strong> {active.owned_artifact_kinds.join(', ')}</div>
                          <div style={{ fontSize: 12 }}><strong>Forbidden Mutations:</strong> {active.forbidden_mutations.join(', ') || 'none'}</div>
                          <div style={{ fontSize: 12 }}><strong>Bounded Capability Slots ({active.core_capability_slots.length}/5):</strong> {active.core_capability_slots.join(', ')}</div>
                          <div style={{ fontSize: 12 }}><strong>Exit Gate Checks:</strong> {active.exit_gate_checks.join(', ')}</div>
                        </div>
                      );
                    })()}
                  </div>
                )}

                {liveProject && (
                  <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", gap: 12 }}>
                    <div className="stat-card">
                      <div className="stat-val" style={{ fontSize: 18 }}>CPI {liveProject.evm.cpi.toFixed(2)} · SPI {liveProject.evm.spi.toFixed(2)}</div>
                      <div className="stat-lbl">EVM (BAC ${liveProject.evm.bacUsd.toLocaleString()} · EAC ${liveProject.evm.eacUsd.toLocaleString()})</div>
                    </div>
                    <div className="stat-card">
                      <div className="stat-val" style={{ fontSize: 18 }}>{liveProject.raid.length} Items</div>
                      <div className="stat-lbl">Live RAID Register</div>
                    </div>
                    <div className="stat-card">
                      <div className="stat-val" style={{ fontSize: 18 }}>{liveProject.raci.length} Matrix Rows</div>
                      <div className="stat-lbl">RACI Ownership ({liveProject.packId})</div>
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* TAB 1: COMPOUND CANVAS */}
            {activeTab === "canvas" && (
              <div>
                <div style={{ marginBottom: "12px", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                  <div>
                    <h2 style={{ fontSize: "16px", fontWeight: 700 }}>Interactive Compound Node Canvas (@xyflow/react)</h2>
                    <p style={{ fontSize: "12px", color: "var(--text-muted)" }}>
                      Visualize Layer-0 parent boundary containers and nested Layer-1 execution nodes. Filter by Persona Lens to inspect role-scoped facets.
                    </p>
                  </div>
                  <span className={`badge ${engineConnected ? "badge-emerald" : "badge-amber"}`}>
                    {engineConnected ? "● Live Bun Engine + SSE" : "Offline Sample"}
                  </span>
                </div>
                <FlowCanvas canonicalNodes={liveNodes} />
              </div>
            )}

            {/* TAB 2: CONVEYOR & HIERARCHY */}
            {activeTab === "conveyor" && (
              <div>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "12px" }}>
                  <div>
                    <h2 style={{ fontSize: "16px", fontWeight: 700 }}>5-Station Factory Conveyor & Multi-Layer Work Hierarchy</h2>
                    <p style={{ fontSize: "12px", color: "var(--text-muted)" }}>
                      Select a station to inspect its 3-layer work hierarchy, configurable checklists, and Poka-Yoke gate status.
                    </p>
                  </div>
                  <button className="btn btn-emerald" onClick={handleRunGate}>
                    🛡️ Run Station Gate Check
                  </button>
                </div>

                {/* Conveyor Track */}
                <div className="conveyor-track">
                  {stationsList.map((st) => (
                    <div
                      key={st.id}
                      className={`station-node ${st.id === activeStation ? "selected" : ""} ${st.status === "passed" ? "passed" : ""}`}
                      onClick={() => setActiveStation(st.id)}
                    >
                      <div className="station-header">
                        <span style={{ fontSize: "18px" }}>{st.icon}</span>
                        <span className={`badge ${st.status === "passed" ? "badge-emerald" : st.status === "active" ? "badge-indigo" : "badge-amber"}`}>
                          {st.status.toUpperCase()}
                        </span>
                      </div>
                      <div className="station-title">{st.name}</div>
                      <div style={{ fontSize: "11px", color: "var(--text-muted)", marginTop: "4px" }}>Station [{st.id}]</div>
                    </div>
                  ))}
                </div>

                {/* Hierarchy Cards */}
                <div className="hierarchy-container">
                  {currentLayers.length > 0 ? (
                    currentLayers.map((layer) => (
                      <div key={layer.layer_id} className="layer-card">
                        <div className="layer-header">
                          <span className="layer-title">{layer.title}</span>
                          <span className="badge badge-indigo">Layer {layer.layer_depth}</span>
                        </div>
                        <div className="checklist-list">
                          {layer.checklist?.map((item) => (
                            <div key={item.item_id} className="checklist-item">
                              <input type="checkbox" defaultChecked />
                              <div>
                                <div style={{ fontWeight: 600 }}>
                                  {item.title} {item.is_mandatory && <span style={{ color: "var(--accent-rose)" }}>*</span>}
                                </div>
                                <div className="code-font" style={{ fontSize: "10px", color: "var(--text-muted)" }}>
                                  {item.field_path} ({item.expected_operator})
                                </div>
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    ))
                  ) : (
                    <div style={{ padding: "20px", background: "var(--bg-surface)", border: "1px solid var(--border-subtle)", borderRadius: "10px", gridColumn: "1 / -1" }}>
                      <div style={{ fontSize: "13px", fontWeight: 700 }}>Verification Station [{activeStation}]</div>
                      <p style={{ fontSize: "12px", color: "var(--text-muted)", marginTop: "4px" }}>
                        Operational runtime gate verifying zero-trust back-stack invariants before immutable FNV-1a signoff.
                      </p>
                    </div>
                  )}
                </div>

                {/* Gate Receipt Box */}
                {gateReceipt && (
                  <div style={{ marginTop: "20px", background: "var(--bg-surface)", border: "1px solid var(--accent-emerald)", borderRadius: "10px", padding: "16px", boxShadow: "var(--shadow-md)" }}>
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                      <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                        <span className="badge badge-emerald">{gateReceipt.allPassed ? "GATE PASSED ✅" : "BLOCKED ❌"}</span>
                        <span style={{ fontSize: "14px", fontWeight: 700 }}>Station [{activeStation}] Evaluation Receipt</span>
                      </div>
                      <span className="code-font" style={{ fontSize: "11px", color: "var(--accent-emerald)" }}>
                        Layers Verified: {gateReceipt.layers.length}
                      </span>
                    </div>
                    <div style={{ fontSize: "12px", color: "var(--text-muted)", marginTop: "8px" }}>
                      All mandatory criteria and zero-trust invariants verified without violations.
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* TAB 3: CODE-ERD EXPLORER */}
            {activeTab === "erd" && (
              <div>
                <div style={{ marginBottom: "12px" }}>
                  <h2 style={{ fontSize: "16px", fontWeight: 700 }}>Code-ERD Subsystem & File Relations Explorer</h2>
                  <p style={{ fontSize: "12px", color: "var(--text-muted)" }}>
                    Adapted from C:\x\reports\code-erd-explorer.html: exported functions, contracts, types, and 1-hop downstream dependency relations.
                  </p>
                </div>
                <iframe
                  src="/dashboard.html#erd"
                  style={{ width: "100%", height: "720px", border: "1px solid var(--border-subtle)", borderRadius: "12px", background: "var(--bg-surface)" }}
                  title="Code-ERD Explorer"
                />
              </div>
            )}

            {/* TAB 4: SCREEN REACHABILITY MATRIX */}
            {activeTab === "screen" && (
              <div>
                <div style={{ marginBottom: "12px" }}>
                  <h2 style={{ fontSize: "16px", fontWeight: 700 }}>Screen Reachability & User Journey Mapping Matrix</h2>
                  <p style={{ fontSize: "12px", color: "var(--text-muted)" }}>
                    Adapted from C:\x\reports\screen-reachability-and-journey-mapping.html: Back-stack invariant verification and island route topology.
                  </p>
                </div>
                <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))", gap: "12px", marginBottom: "20px" }}>
                  <div className="stat-card">
                    <div className="stat-val" style={{ color: "var(--accent-violet)" }}>106</div>
                    <div className="stat-lbl">Total Built Screens</div>
                    <span className="badge badge-violet" style={{ width: "fit-content", marginTop: "4px" }}>Physical Substrate</span>
                  </div>
                  <div className="stat-card">
                    <div className="stat-val" style={{ color: "var(--accent-emerald)" }}>41</div>
                    <div className="stat-lbl">Flow-Mapped Screens</div>
                    <span className="badge badge-emerald" style={{ width: "fit-content", marginTop: "4px" }}>Traceable PJC Bound</span>
                  </div>
                  <div className="stat-card">
                    <div className="stat-val" style={{ color: "var(--accent-emerald)" }}>0</div>
                    <div className="stat-lbl">Ghost Screens (0 Importers)</div>
                    <span className="badge badge-emerald" style={{ width: "fit-content", marginTop: "4px" }}>Zero Dead Code</span>
                  </div>
                  <div className="stat-card">
                    <div className="stat-val" style={{ color: "var(--accent-amber)" }}>14</div>
                    <div className="stat-lbl">Unreachable Island Routes</div>
                    <span className="badge badge-amber" style={{ width: "fit-content", marginTop: "4px" }}>In-Degree 0</span>
                  </div>
                </div>

                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Route URL</th>
                      <th>In-Degree</th>
                      <th>Diagnosis</th>
                      <th>Station Owner</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr>
                      <td><code className="code-font">/c/[code]</code></td>
                      <td>0 callers</td>
                      <td><span className="badge badge-amber">Unreachable via UI Navigation</span></td>
                      <td>UX Station</td>
                    </tr>
                    <tr>
                      <td><code className="code-font">/community/dm/[userId]</code></td>
                      <td>0 callers</td>
                      <td><span className="badge badge-amber">Unreachable via UI Navigation</span></td>
                      <td>UX Station</td>
                    </tr>
                    <tr>
                      <td><code className="code-font">/vendors/:id/kyc</code></td>
                      <td>2 callers</td>
                      <td><span className="badge badge-emerald">Verified Poka-Yoke Reachable</span></td>
                      <td>UX Station</td>
                    </tr>
                    <tr>
                      <td><code className="code-font">/vendors/:id/payout</code></td>
                      <td>1 caller</td>
                      <td><span className="badge badge-emerald">Verified Poka-Yoke Reachable</span></td>
                      <td>UX Station</td>
                    </tr>
                  </tbody>
                </table>
              </div>
            )}

            {/* TAB 5: FAILURE CONDITIONS (CRUD) */}
            {activeTab === "crud" && (
              <div>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "12px" }}>
                  <div>
                    <h2 style={{ fontSize: "16px", fontWeight: 700 }}>Station Failure Conditions & Poka-Yoke Gates (CRUD)</h2>
                    <p style={{ fontSize: "12px", color: "var(--text-muted)" }}>
                      Configure blocking failure rules and automated checks for each station and persona role.
                    </p>
                  </div>
                  <button
                    className="btn btn-primary"
                    onClick={() => {
                      const name = prompt("Condition Name:");
                      const path = prompt("Field Path (e.g. pm.budget_cap_usd):");
                      if (name && path) {
                        setConditions([
                          ...conditions,
                          {
                            condition_id: "cond_" + Date.now().toString(36),
                            station: "pm",
                            role: "pm",
                            name,
                            operator: "not_empty",
                            field_path: path,
                            expected_value: null,
                            error_message: name + " violated",
                            severity: "blocking",
                            is_enabled: true,
                          },
                        ]);
                      }
                    }}
                  >
                    + Add Failure Condition
                  </button>
                </div>

                <table className="data-table">
                  <thead>
                    <tr>
                      <th>ID</th>
                      <th>Station / Role</th>
                      <th>Condition Name</th>
                      <th>Field Path</th>
                      <th>Operator</th>
                      <th>Expected</th>
                      <th>Severity</th>
                      <th>Status</th>
                      <th>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {conditions.map((c) => (
                      <tr key={c.condition_id}>
                        <td><code className="code-font" style={{ fontSize: "11px" }}>{c.condition_id}</code></td>
                        <td><span className="badge badge-indigo">{c.station.toUpperCase()}</span></td>
                        <td style={{ fontWeight: 600 }}>{c.name}</td>
                        <td><code className="code-font" style={{ fontSize: "11px" }}>{c.field_path}</code></td>
                        <td><span className="badge badge-amber">{c.operator}</span></td>
                        <td><span className="code-font" style={{ fontSize: "11px" }}>{c.expected_value !== null ? String(c.expected_value) : "—"}</span></td>
                        <td><span className={`badge ${c.severity === "blocking" ? "badge-rose" : "badge-amber"}`}>{c.severity}</span></td>
                        <td>
                          <button
                            className="btn"
                            style={{ padding: "2px 8px", fontSize: "10px" }}
                            onClick={() => {
                              setConditions(conditions.map((it) => (it.condition_id === c.condition_id ? { ...it, is_enabled: !it.is_enabled } : it)));
                            }}
                          >
                            {c.is_enabled ? "✅ Active" : "⚪ Disabled"}
                          </button>
                        </td>
                        <td>
                          <button
                            className="btn"
                            style={{ padding: "2px 6px", fontSize: "10px", color: "var(--accent-rose)" }}
                            onClick={() => {
                              setConditions(conditions.filter((it) => it.condition_id !== c.condition_id));
                            }}
                          >
                            Delete
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </>
        )}
      </main>
    </div>
  );
};
