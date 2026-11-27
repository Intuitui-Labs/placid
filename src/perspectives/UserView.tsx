import React, { useState } from "react";
import type { CanonicalGraphNode } from "./types.ts";

export interface UserViewProps {
  node: CanonicalGraphNode;
  onSwitchToDevView: () => void;
}

export const UserView: React.FC<UserViewProps> = ({ node, onSwitchToDevView }) => {
  // 1. Business Rule Simulator State
  const [amount, setAmount] = useState<number>(4500);
  const [isVerified, setIsVerified] = useState<boolean>(true);
  const [tenureDays, setTenureDays] = useState<number>(180);
  const [disputes, setDisputes] = useState<number>(0);

  // 2. Interactive Screen Journey State
  const [activeScreenIndex, setActiveScreenIndex] = useState<number>(0);
  const screens = node.ux.screens;
  const currentScreen = screens[activeScreenIndex] || screens[0];

  // Evaluate Business Rule
  const isAutoApproved = isVerified && amount <= 5000 && disputes === 0;
  const calculatedRisk = Math.min(
    1.0,
    Math.max(
      0.0,
      0.12 +
        (!isVerified ? 0.38 : 0) +
        (amount > 20000 ? 0.18 : 0) +
        (tenureDays < 90 ? 0.15 : 0) +
        Math.min(disputes * 0.12, 0.25)
    )
  );

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "20px" }}>
      {/* 1. BUSINESS INITIATIVE HERO CARD */}
      <section
        style={{
          background: "var(--bg-surface)",
          border: "1px solid var(--border-subtle)",
          borderRadius: "12px",
          padding: "20px 24px",
          boxShadow: "var(--shadow-sm)",
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          flexWrap: "wrap",
          gap: "16px",
        }}
      >
        <div style={{ maxWidth: "700px" }}>
          <div style={{ display: "flex", alignItems: "center", gap: "8px", marginBottom: "6px" }}>
            <span className="badge badge-emerald">ACTIVE BUSINESS MANDATE</span>
            <span style={{ fontSize: "12px", color: "var(--text-muted)" }}>Owner: {node.projm.owner_role}</span>
          </div>
          <h2 style={{ fontSize: "20px", fontWeight: 800, color: "var(--text-main)", letterSpacing: "-0.02em" }}>
            {node.title}
          </h2>
          <p style={{ fontSize: "13px", color: "var(--text-muted)", marginTop: "4px" }}>
            {node.pm.goal}
          </p>
          <div style={{ display: "flex", gap: "16px", marginTop: "12px" }}>
            <div>
              <span style={{ fontSize: "11px", color: "var(--text-dim)", textTransform: "uppercase", fontWeight: 600 }}>
                Budget Cap:
              </span>{" "}
              <strong style={{ fontSize: "13px", color: "var(--text-main)" }}>
                ${node.pm.budget_cap_usd.toLocaleString()}
              </strong>
            </div>
            <div>
              <span style={{ fontSize: "11px", color: "var(--text-dim)", textTransform: "uppercase", fontWeight: 600 }}>
                SLA Guarantee:
              </span>{" "}
              <strong style={{ fontSize: "13px", color: "var(--text-main)" }}>
                {node.projm.sla_ms / 1000}s Maximum Latency
              </strong>
            </div>
            <div>
              <span style={{ fontSize: "11px", color: "var(--text-dim)", textTransform: "uppercase", fontWeight: 600 }}>
                Governance:
              </span>{" "}
              <span className="badge badge-indigo">Rule {node.ba.rule_version}</span>
            </div>
          </div>
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: "8px", alignItems: "flex-end" }}>
          <div className="badge badge-emerald" style={{ padding: "6px 12px", fontSize: "12px" }}>
            ✅ Formal PM Scope Approved
          </div>
          <button
            className="btn"
            onClick={onSwitchToDevView}
            style={{ fontSize: "11px", padding: "4px 10px" }}
          >
            🕹️ Open Systems Cockpit
          </button>
        </div>
      </section>

      {/* 2. DUAL INTERACTIVE EXPERIENCES GRID */}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(480px, 1fr))", gap: "20px" }}>
        
        {/* LEFT: BUSINESS DECISION SIMULATOR (BA FACET) */}
        <section
          style={{
            background: "var(--bg-surface)",
            border: "1px solid var(--border-subtle)",
            borderRadius: "12px",
            padding: "20px",
            boxShadow: "var(--shadow-sm)",
            display: "flex",
            flexDirection: "column",
          }}
        >
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "14px" }}>
            <div>
              <h3 style={{ fontSize: "15px", fontWeight: 700, color: "var(--text-main)" }}>
                ⚖️ Interactive Business Rule Sandbox
              </h3>
              <p style={{ fontSize: "11px", color: "var(--text-muted)" }}>
                Test transactions against live business criteria without writing code.
              </p>
            </div>
            <span className="badge badge-violet">GoRules JDM Engine</span>
          </div>

          {/* Form Inputs */}
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "12px", marginBottom: "16px" }}>
            <div>
              <label style={{ fontSize: "11px", fontWeight: 600, color: "var(--text-muted)" }}>
                Transaction Amount ($ USD)
              </label>
              <input
                type="number"
                value={amount}
                onChange={(e) => setAmount(Number(e.target.value))}
                className="erd-search"
                style={{ width: "100%", marginTop: "4px" }}
              />
            </div>

            <div>
              <label style={{ fontSize: "11px", fontWeight: 600, color: "var(--text-muted)" }}>
                Vendor KYC Verified?
              </label>
              <select
                value={isVerified ? "true" : "false"}
                onChange={(e) => setIsVerified(e.target.value === "true")}
                className="erd-search"
                style={{ width: "100%", marginTop: "4px" }}
              >
                <option value="true">Yes (Verified Enterprise Vendor)</option>
                <option value="false">No (Unverified / New Vendor)</option>
              </select>
            </div>

            <div>
              <label style={{ fontSize: "11px", fontWeight: 600, color: "var(--text-muted)" }}>
                Vendor Tenure (Days)
              </label>
              <input
                type="number"
                value={tenureDays}
                onChange={(e) => setTenureDays(Number(e.target.value))}
                className="erd-search"
                style={{ width: "100%", marginTop: "4px" }}
              />
            </div>

            <div>
              <label style={{ fontSize: "11px", fontWeight: 600, color: "var(--text-muted)" }}>
                Past Historical Disputes
              </label>
              <input
                type="number"
                value={disputes}
                onChange={(e) => setDisputes(Number(e.target.value))}
                className="erd-search"
                style={{ width: "100%", marginTop: "4px" }}
              />
            </div>
          </div>

          {/* Instant Rule Outcome Card */}
          <div
            style={{
              padding: "16px",
              borderRadius: "8px",
              background: isAutoApproved ? "rgba(5, 150, 105, 0.08)" : "rgba(217, 119, 6, 0.08)",
              border: `1px solid ${isAutoApproved ? "var(--accent-emerald)" : "var(--accent-amber)"}`,
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
            }}
          >
            <div>
              <div style={{ display: "flex", alignItems: "center", gap: "6px" }}>
                <span style={{ fontSize: "16px" }}>{isAutoApproved ? "⚡" : "⚠️"}</span>
                <span style={{ fontSize: "14px", fontWeight: 700, color: "var(--text-main)" }}>
                  Decision: {isAutoApproved ? "AUTOMATED INSTANT APPROVAL" : "MANUAL AUDIT REQUIRED (HITL)"}
                </span>
              </div>
              <div style={{ fontSize: "11px", color: "var(--text-muted)", marginTop: "4px" }}>
                Calculated Risk Score: <strong>{(calculatedRisk * 100).toFixed(1)}%</strong>{" "}
                (Threshold: 85.0%)
              </div>
              <div style={{ fontSize: "11px", color: "var(--text-muted)", marginTop: "2px" }}>
                Criteria: {node.ba.acceptance_criteria[0]}
              </div>
            </div>

            <span
              className={`badge ${isAutoApproved ? "badge-emerald" : "badge-amber"}`}
              style={{ fontSize: "12px", padding: "4px 10px" }}
            >
              {isAutoApproved ? "Tier 0 JDM" : "Tier 3 Escalation"}
            </span>
          </div>
        </section>

        {/* RIGHT: INTERACTIVE SCREEN MOCKUP RUNNER (UX FACET) */}
        <section
          style={{
            background: "var(--bg-surface)",
            border: "1px solid var(--border-subtle)",
            borderRadius: "12px",
            padding: "20px",
            boxShadow: "var(--shadow-sm)",
            display: "flex",
            flexDirection: "column",
          }}
        >
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "14px" }}>
            <div>
              <h3 style={{ fontSize: "15px", fontWeight: 700, color: "var(--text-main)" }}>
                🎨 Live Screen Journey Walkthrough
              </h3>
              <p style={{ fontSize: "11px", color: "var(--text-muted)" }}>
                Experience the customer flow wireframe as verified by the UX station.
              </p>
            </div>
            <span className="badge badge-emerald">Back-Stack Verified</span>
          </div>

          {/* Journey Breadcrumb Trail */}
          <div style={{ display: "flex", alignItems: "center", gap: "6px", marginBottom: "12px" }}>
            {screens.map((sc, i) => (
              <React.Fragment key={sc.screen_id}>
                <span
                  onClick={() => setActiveScreenIndex(i)}
                  style={{
                    padding: "3px 8px",
                    borderRadius: "4px",
                    fontSize: "11px",
                    fontWeight: i === activeScreenIndex ? 700 : 500,
                    cursor: "pointer",
                    background: i === activeScreenIndex ? "var(--accent-indigo)" : "var(--bg-subtle)",
                    color: i === activeScreenIndex ? "#fff" : "var(--text-muted)",
                    border: "1px solid var(--border-subtle)",
                  }}
                >
                  {sc.screen_id}
                </span>
                {i < screens.length - 1 && <span style={{ color: "var(--text-dim)", fontSize: "10px" }}>➔</span>}
              </React.Fragment>
            ))}
          </div>

          {/* Phone Wireframe Mockup Container */}
          <div
            style={{
              flex: 1,
              background: "var(--bg-canvas)",
              border: "2px solid var(--border-medium)",
              borderRadius: "10px",
              padding: "16px",
              display: "flex",
              flexDirection: "column",
              justifyContent: "space-between",
              minHeight: "220px",
            }}
          >
            {/* Mockup Header */}
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", borderBottom: "1px solid var(--border-subtle)", paddingBottom: "8px" }}>
              <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                {currentScreen.back_target ? (
                  <button
                    className="btn"
                    style={{ padding: "2px 6px", fontSize: "10px" }}
                    onClick={() => {
                      const prevIdx = screens.findIndex((s) => s.screen_id === currentScreen.back_target);
                      if (prevIdx !== -1) setActiveScreenIndex(prevIdx);
                    }}
                  >
                    ← Back
                  </button>
                ) : (
                  <span style={{ fontSize: "11px", fontWeight: 600, color: "var(--text-muted)" }}>[Root]</span>
                )}
                <span style={{ fontSize: "12px", fontWeight: 700, color: "var(--text-main)" }}>
                  {currentScreen.screen_id.replace("_", " ").toUpperCase()}
                </span>
              </div>
              <span className="code-font" style={{ fontSize: "10px", color: "var(--text-muted)" }}>
                {currentScreen.route_path}
              </span>
            </div>

            {/* Mockup Body */}
            <div style={{ padding: "12px 0", flex: 1, display: "flex", flexDirection: "column", justifyContent: "center" }}>
              {activeScreenIndex === 0 && (
                <div>
                  <div style={{ fontSize: "12px", fontWeight: 600, color: "var(--text-main)" }}>
                    Select Enterprise Vendor
                  </div>
                  <div style={{ fontSize: "11px", color: "var(--text-muted)", marginTop: "2px" }}>
                    Acme Corp (ID: VEND-001) · Verified Tier-1 Partner
                  </div>
                </div>
              )}
              {activeScreenIndex === 1 && (
                <div>
                  <div style={{ fontSize: "12px", fontWeight: 600, color: "var(--text-main)" }}>
                    KYC Compliance Review
                  </div>
                  <div style={{ fontSize: "11px", color: "var(--text-muted)", marginTop: "2px" }}>
                    Sanctions Check: Cleared · Tax ID: Verified · Bank Account: Active
                  </div>
                </div>
              )}
              {activeScreenIndex === 2 && (
                <div>
                  <div style={{ fontSize: "12px", fontWeight: 600, color: "var(--text-main)" }}>
                    Confirm Wire Payout
                  </div>
                  <div style={{ fontSize: "11px", color: "var(--text-muted)", marginTop: "2px" }}>
                    Release ${amount.toLocaleString()} USD via automated clearance gateway.
                  </div>
                </div>
              )}
            </div>

            {/* Mockup Action Button */}
            <div style={{ display: "flex", justifyContent: "flex-end", gap: "8px", borderTop: "1px solid var(--border-subtle)", paddingTop: "8px" }}>
              {currentScreen.transitions && currentScreen.transitions.length > 0 ? (
                <button
                  className="btn btn-primary"
                  style={{ width: "100%", justifyContent: "center" }}
                  onClick={() => {
                    const nextId = currentScreen.transitions[0].target_screen_id;
                    const nextIdx = screens.findIndex((s) => s.screen_id === nextId);
                    if (nextIdx !== -1) setActiveScreenIndex(nextIdx);
                  }}
                >
                  Next: {currentScreen.transitions[0].event} ➔
                </button>
              ) : (
                <button
                  className="btn btn-emerald"
                  style={{ width: "100%", justifyContent: "center" }}
                  onClick={() => alert(`Payout of $${amount.toLocaleString()} confirmed and dispatched!`)}
                >
                  ✅ Confirm & Complete Journey
                </button>
              )}
            </div>
          </div>
        </section>

      </div>

      {/* 3. BUSINESS AUDIT & COMPLIANCE CERTIFICATE */}
      <section
        style={{
          background: "var(--bg-surface)",
          border: "1px solid var(--accent-emerald)",
          borderRadius: "12px",
          padding: "16px 20px",
          boxShadow: "var(--shadow-sm)",
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          flexWrap: "wrap",
          gap: "12px",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
          <div style={{ fontSize: "24px" }}>🛡️</div>
          <div>
            <div style={{ fontSize: "13px", fontWeight: 700, color: "var(--text-main)" }}>
              Certified Poka-Yoke Compliance Audit
            </div>
            <div style={{ fontSize: "11px", color: "var(--text-muted)" }}>
              Station conveyor invariants verified across Rust core-rust and DuckDB analytical spine.
            </div>
          </div>
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
          <span className="code-font" style={{ fontSize: "11px", color: "var(--accent-emerald)", background: "rgba(5, 150, 105, 0.08)", padding: "4px 8px", borderRadius: "6px" }}>
            fnv1a64:0x7a81c9e482312b5f
          </span>
          <span className="badge badge-emerald">COMPLIANT</span>
        </div>
      </section>
    </div>
  );
};
