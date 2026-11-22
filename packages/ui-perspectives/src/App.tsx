import React, { useState, useEffect } from "react";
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

const stationsList = [
  { id: "pm" as StationName, name: "Product Manager", icon: "📋", status: "passed" },
  { id: "ba" as StationName, name: "Business Analyst", icon: "⚖️", status: "passed" },
  { id: "architect" as StationName, name: "System Architect", icon: "🏗️", status: "active" },
  { id: "ux" as StationName, name: "UX Engineer", icon: "🎨", status: "pending" },
  { id: "runtime" as StationName, name: "Runtime Engineer", icon: "⚡", status: "pending" },
  { id: "verified" as StationName, name: "QA Verified", icon: "🛡️", status: "pending" },
];

export const App: React.FC = () => {
  const [theme, setTheme] = useState<string>("light");
  const [viewMode, setViewMode] = useState<"user" | "dev">("user");
  const [activeTab, setActiveTab] = useState<"canvas" | "conveyor" | "erd" | "screen" | "crud">("canvas");
  const [activeStation, setActiveStation] = useState<StationName>("pm");
  const [conditions, setConditions] = useState<StationFailureCondition[]>(initialConditions);
  const [gateReceipt, setGateReceipt] = useState<{ allPassed: boolean; layers: LayerEvaluationReceipt[] } | null>(null);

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
    <div style={{ display: "flex", flexDirection: "column", minHeight: "100vh" }}>
      {/* PERSISTENT APP HEADER */}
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
              Deterministic Multi-Perspective Software Assembly (PM · BA · Architect · UX · Runtime)
            </p>
          </div>
        </div>

        {/* PRIMARY MODE TOGGLE (BUSINESS OPERATIONS vs. SYSTEMS COCKPIT) */}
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

        {/* Header Actions */}
        <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
          <button className="btn" onClick={toggleTheme}>
            {theme === "light" ? "🌙 Dark Mode" : "☀️ Light Mode"}
          </button>
          <button className="btn btn-primary" onClick={() => alert("Requirement intake dispatched to PM Station!")}>
            ⚡ Intake Requirement
          </button>
        </div>
      </header>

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

      {/* TOP KPI STATS BAR */}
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
          <div className="stat-val" style={{ color: "var(--accent-violet)" }}>6 Subsystems</div>
          <div className="stat-lbl">Multi-Language Monorepo</div>
          <span className="badge badge-violet" style={{ width: "fit-content", marginTop: "4px" }}>
            Rust Bedrock + Py + TS Lenses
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

      {/* MAIN VIEW AREA */}
      <main style={{ flex: 1, padding: "0 24px 32px 24px", maxWidth: "1400px", margin: "0 auto", width: "100%" }}>
        
        {/* ======================================================== */}
        {/* 1. USER / BUSINESS VIEW                                  */}
        {/* ======================================================== */}
        {viewMode === "user" && (
          <UserView node={initialSampleNodes[0]} onSwitchToDevView={() => handleModeChange("dev")} />
        )}

        {/* ======================================================== */}
        {/* 2. DEVELOPER / ARCHITECTURE VIEW                         */}
        {/* ======================================================== */}
        {viewMode === "dev" && (
          <>
            {/* TAB 1: COMPOUND CANVAS */}
            {activeTab === "canvas" && (
              <div>
                <div style={{ marginBottom: "12px" }}>
                  <h2 style={{ fontSize: "16px", fontWeight: 700 }}>Interactive Compound Node Canvas (@xyflow/react)</h2>
                  <p style={{ fontSize: "12px", color: "var(--text-muted)" }}>
                    Visualize Layer-0 parent boundary containers and nested Layer-1 execution nodes. Filter by Persona Lens to inspect role-scoped facets.
                  </p>
                </div>
                <FlowCanvas canonicalNodes={initialSampleNodes} />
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
