import React, { useState, useCallback, useMemo, useEffect } from "react";
import {
  ReactFlow,
  Background,
  Controls,
  MiniMap,
  useNodesState,
  useEdgesState,
  type Node,
} from "@xyflow/react";
import type { CanonicalGraphNode, RoleLens } from "./types.ts";
import { toReactFlowCompoundGraph, projectRoleLens } from "./lens_projector.ts";

export interface FlowCanvasProps {
  canonicalNodes: readonly CanonicalGraphNode[];
  onSelectNode?: (nodeId: string) => void;
}

export const FlowCanvas: React.FC<FlowCanvasProps> = ({
  canonicalNodes,
  onSelectNode,
}) => {
  const [selectedRole, setSelectedRole] = useState<RoleLens | "all">("all");
  const [activeNodeId, setActiveNodeId] = useState<string | null>(null);

  const initialGraph = useMemo(() => {
    return toReactFlowCompoundGraph(canonicalNodes);
  }, [canonicalNodes]);

  const [nodes, setNodes, onNodesChange] = useNodesState(initialGraph.nodes);
  const [edges, setEdges, onEdgesChange] = useEdgesState(initialGraph.edges);

  useEffect(() => {
    const updated = toReactFlowCompoundGraph(canonicalNodes);
    setNodes(updated.nodes);
    setEdges(updated.edges);
  }, [canonicalNodes, setNodes, setEdges]);

  const handleNodeClick = useCallback(
    (_: React.MouseEvent, node: Node) => {
      setActiveNodeId(node.id);
      if (onSelectNode) onSelectNode(node.id);
    },
    [onSelectNode]
  );

  const activeNode = useMemo(() => {
    return canonicalNodes.find((n) => n.node_id === activeNodeId) || canonicalNodes[0];
  }, [canonicalNodes, activeNodeId]);

  return (
    <div style={{ display: "flex", height: "700px", background: "var(--bg-surface)", border: "1px solid var(--border-subtle)", borderRadius: "12px", overflow: "hidden", boxShadow: "var(--shadow-md)" }}>
      {/* Canvas Area */}
      <div style={{ flex: 1, position: "relative", display: "flex", flexDirection: "column" }}>
        {/* Canvas Toolbar */}
        <div style={{ padding: "10px 16px", background: "var(--bg-surface)", borderBottom: "1px solid var(--border-subtle)", display: "flex", justifyContent: "space-between", alignItems: "center", zIndex: 10 }}>
          <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
            <span style={{ fontSize: "12px", fontWeight: 700, color: "var(--text-main)" }}>Persona Lens Filter:</span>
            <select
              value={selectedRole}
              onChange={(e) => setSelectedRole(e.target.value as RoleLens | "all")}
              style={{ padding: "4px 10px", borderRadius: "6px", border: "1px solid var(--border-medium)", background: "var(--bg-surface)", color: "var(--text-main)", fontSize: "12px", outline: "none" }}
            >
              <option value="all">🌐 All Perspectives (Universal Graph)</option>
              <option value="pm">📋 Product Manager (PM Scope & Budget)</option>
              <option value="ba">⚖️ Business Analyst (BA Rules & JDM)</option>
              <option value="architect">🏗️ System Architect (Zero-Trust Contracts)</option>
              <option value="ux">🎨 UX Engineer (Screen Nav & Back-Stack)</option>
              <option value="qa_audit">🛡️ QA & Audit (Poka-Yoke Receipts)</option>
            </select>
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: "6px" }}>
            <span className="badge badge-indigo">@xyflow/react 13.0.2</span>
            <span className="badge badge-emerald">Compound Graph</span>
          </div>
        </div>

        {/* ReactFlow Canvas */}
        <div style={{ flex: 1, width: "100%", height: "100%" }}>
          <ReactFlow
            nodes={nodes}
            edges={edges}
            onNodesChange={onNodesChange}
            onEdgesChange={onEdgesChange}
            onNodeClick={handleNodeClick}
            fitView
          >
            <Background color="var(--border-medium)" gap={16} />
            <Controls />
            <MiniMap
              style={{
                background: "var(--bg-subtle)",
                border: "1px solid var(--border-subtle)",
                borderRadius: "8px",
              }}
              nodeColor={() => "var(--accent-indigo)"}
            />
          </ReactFlow>
        </div>
      </div>

      {/* Node Inspector Drawer */}
      <div style={{ width: "380px", background: "var(--bg-subtle)", borderLeft: "1px solid var(--border-subtle)", display: "flex", flexDirection: "column", overflow: "hidden" }}>
        <div style={{ padding: "14px 16px", background: "var(--card-header)", borderBottom: "1px solid var(--border-subtle)", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <div>
            <div style={{ fontSize: "13px", fontWeight: 700, color: "var(--text-main)" }}>Node Perspective Inspector</div>
            <div className="code-font" style={{ fontSize: "11px", color: "var(--accent-indigo)" }}>{activeNode?.node_id}</div>
          </div>
          <span className="badge badge-indigo">Layer {activeNode?.layer_depth}</span>
        </div>

        <div style={{ flex: 1, overflowY: "auto", padding: "16px", display: "flex", flexDirection: "column", gap: "14px" }}>
          {/* PM Facet */}
          <div style={{ background: "var(--bg-surface)", border: "1px solid var(--border-subtle)", borderRadius: "8px", padding: "12px" }}>
            <div style={{ display: "flex", justifyContent: "space-between", marginBottom: "6px" }}>
              <span style={{ fontSize: "11px", fontWeight: 700, color: "var(--accent-indigo)" }}>📋 Product Manager (PM)</span>
              <span className={`badge ${activeNode?.pm.scope_approved ? "badge-emerald" : "badge-amber"}`}>
                {activeNode?.pm.scope_approved ? "APPROVED" : "PENDING"}
              </span>
            </div>
            <div style={{ fontSize: "12px", color: "var(--text-main)", marginBottom: "4px" }}>{activeNode?.pm.goal}</div>
            <div style={{ fontSize: "11px", color: "var(--text-muted)" }}>
              Budget Cap: <strong>${activeNode?.pm.budget_cap_usd.toLocaleString()}</strong>
            </div>
            {activeNode?.pm.kpis && activeNode.pm.kpis.length > 0 && (
              <div style={{ marginTop: "6px" }}>
                <div style={{ fontSize: "10px", fontWeight: 600, color: "var(--text-dim)", textTransform: "uppercase" }}>Target KPIs</div>
                <ul style={{ fontSize: "11px", color: "var(--text-muted)", paddingLeft: "16px", marginTop: "2px" }}>
                  {activeNode.pm.kpis.map((k, i) => (
                    <li key={i}>{k}</li>
                  ))}
                </ul>
              </div>
            )}
          </div>

          {/* BA Facet */}
          <div style={{ background: "var(--bg-surface)", border: "1px solid var(--border-subtle)", borderRadius: "8px", padding: "12px" }}>
            <div style={{ display: "flex", justifyContent: "space-between", marginBottom: "6px" }}>
              <span style={{ fontSize: "11px", fontWeight: 700, color: "var(--accent-violet)" }}>⚖️ Business Analyst (BA)</span>
              <span className="code-font" style={{ fontSize: "10px", color: "var(--text-muted)" }}>{activeNode?.ba.rule_version}</span>
            </div>
            <div style={{ fontSize: "10px", fontWeight: 600, color: "var(--text-dim)", textTransform: "uppercase" }}>Acceptance Criteria</div>
            <ul style={{ fontSize: "11px", color: "var(--text-muted)", paddingLeft: "16px", marginTop: "2px" }}>
              {activeNode?.ba.acceptance_criteria.map((c, i) => (
                <li key={i}>{c}</li>
              ))}
            </ul>
          </div>

          {/* Architect Facet */}
          <div style={{ background: "var(--bg-surface)", border: "1px solid var(--border-subtle)", borderRadius: "8px", padding: "12px" }}>
            <div style={{ display: "flex", justifyContent: "space-between", marginBottom: "6px" }}>
              <span style={{ fontSize: "11px", fontWeight: 700, color: "var(--accent-cyan)" }}>🏗️ Architect Zero-Trust Scope</span>
              <span className="badge badge-emerald">STRICT</span>
            </div>
            <div style={{ fontSize: "10px", fontWeight: 600, color: "var(--text-dim)", textTransform: "uppercase" }}>Allowed Input Fields</div>
            <div style={{ display: "flex", flexWrap: "wrap", gap: "4px", marginTop: "4px" }}>
              {activeNode?.architect.allowed_input_fields.map((f, i) => (
                <span key={i} className="code-font" style={{ fontSize: "10px", background: "var(--bg-subtle)", padding: "2px 6px", borderRadius: "4px", border: "1px solid var(--border-subtle)" }}>
                  {f}
                </span>
              ))}
            </div>
          </div>

          {/* UX Facet */}
          <div style={{ background: "var(--bg-surface)", border: "1px solid var(--border-subtle)", borderRadius: "8px", padding: "12px" }}>
            <div style={{ display: "flex", justifyContent: "space-between", marginBottom: "6px" }}>
              <span style={{ fontSize: "11px", fontWeight: 700, color: "var(--accent-amber)" }}>🎨 UX Navigation Spec</span>
              <span className="badge badge-emerald">Verified</span>
            </div>
            <div style={{ fontSize: "11px", color: "var(--text-muted)" }}>
              Initial Screen: <strong className="code-font">{activeNode?.ux.initial_screen_id}</strong>
            </div>
            <div style={{ fontSize: "11px", color: "var(--text-muted)", marginTop: "2px" }}>
              Total Screens: <strong>{activeNode?.ux.screens.length}</strong>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
