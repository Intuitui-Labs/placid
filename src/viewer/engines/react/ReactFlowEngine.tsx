import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Background,
  Controls,
  Handle,
  MarkerType,
  MiniMap,
  Position,
  ReactFlow,
  useReactFlow,
  type Edge,
  type Node,
  type NodeProps,
} from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import '@xyflow/react/xy-theme.css';
import {
  resolveSkinGlyph,
  resolveSkinNodeClass,
  statusColor,
  type CanvasSkin,
  type MountedEngineProps,
  type PositionedNode,
} from '../../../canvas-core';

interface ReactSkinNodeData extends Record<string, unknown> {
  node: PositionedNode;
  skin: CanvasSkin;
  isSelected: boolean;
}

interface ReactLaneData extends Record<string, unknown> {
  label: string;
  count: number;
}

function ReactSkinCardNode({ data }: NodeProps<Node<ReactSkinNodeData>>) {
  const { node, skin, isSelected } = data;
  const cls = resolveSkinNodeClass(skin, node.archetype, node.status, isSelected, node.rippleRole);
  const glyph = resolveSkinGlyph(skin, node.archetype);

  return (
    <div className={cls} style={{ ['--node-accent' as string]: node.accent }}>
      <Handle
        type="target"
        position={node.verticalHandles ? Position.Top : Position.Left}
        style={{ background: node.accent, borderColor: 'var(--surface-elevated)', width: 8, height: 8 }}
      />

      <div className="placid-node-header">
        <span className="placid-node-title" title={node.label}>
          <span style={{ opacity: 0.78, marginRight: 5 }}>{glyph}</span>
          {node.label}
        </span>
        <span className="placid-status-dot" style={{ background: statusColor(node.status) }} />
      </div>

      {node.subtitle && (
        <div className="placid-node-sub" title={node.subtitle}>
          {node.subtitle}
        </div>
      )}

      {(node.badge || node.secondaryBadge || node.metrics?.durationLabel || node.claimedBy || node.gateMode === 'human_approval') && (
        <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap', marginTop: 1 }}>
          {node.badge && <span className="placid-node-chip">{node.badge}</span>}
          {node.secondaryBadge && <span className="placid-node-chip">{node.secondaryBadge}</span>}
          {node.metrics?.durationLabel && !node.secondaryBadge && (
            <span className="placid-node-chip">{node.metrics.durationLabel}</span>
          )}
          {node.claimedBy && <span className="placid-node-chip">🤖 {node.claimedBy}</span>}
          {node.gateMode === 'human_approval' && <span className="placid-node-chip">👤 Gate</span>}
        </div>
      )}

      <Handle
        type="source"
        position={node.verticalHandles ? Position.Bottom : Position.Right}
        style={{ background: node.accent, borderColor: 'var(--surface-elevated)', width: 8, height: 8 }}
      />
    </div>
  );
}

function ReactLaneNode({ data }: NodeProps<Node<ReactLaneData>>) {
  return (
    <div className="placid-lane-box">
      <div className="placid-lane-header">
        <span>{data.label}</span>
        <span>{data.count} items</span>
      </div>
    </div>
  );
}

const NODE_TYPES = {
  skinCard: ReactSkinCardNode,
  laneContainer: ReactLaneNode,
};

function ReactFlowAutoFit({ fitKey }: { fitKey: string }) {
  const { fitView } = useReactFlow();
  useEffect(() => {
    if (!fitKey) return;
    const raf = requestAnimationFrame(() => {
      void fitView({ padding: 0.14, duration: 0 });
    });
    return () => cancelAnimationFrame(raf);
  }, [fitKey, fitView]);
  return null;
}

export function ReactFlowEngine({
  graph,
  skin,
  theme,
  selectedNodeId,
  onSelectNode,
  onSelectEdge,
  onMeasuredFrame,
}: MountedEngineProps) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const [compactHeight, setCompactHeight] = useState(false);

  useEffect(() => {
    const el = wrapRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const check = () => setCompactHeight(el.clientHeight < 340);
    check();
    const obs = new ResizeObserver(check);
    obs.observe(el);
    return () => obs.disconnect();
  }, []);

  const { rfNodes, rfEdges } = useMemo(() => {
    const lanes: Node[] = graph.laneBoxes.map((l) => ({
      id: `lane:${l.id}`,
      type: 'laneContainer',
      position: { x: l.x, y: l.y },
      data: { label: l.label, count: l.count },
      draggable: false,
      selectable: false,
      style: { width: l.width, height: l.height, zIndex: 0 },
    }));

    const cards: Node[] = graph.nodes.map((n) => ({
      id: n.id,
      type: 'skinCard',
      parentId: n.parentId ?? undefined,
      extent: n.parentId ? ('parent' as const) : undefined,
      position: { x: n.parentId ? n.relativeX : n.x, y: n.parentId ? n.relativeY : n.y },
      data: { node: n, skin, isSelected: selectedNodeId === n.id },
      style: { width: n.width, height: n.height, zIndex: 2 },
    }));

    const edges: Edge[] = graph.edges.map((e) => ({
      id: e.id,
      source: e.from,
      target: e.to,
      label: e.label,
      type: skin === 'bpmn' || skin === 'architecture' ? 'smoothstep' : 'default',
      animated: Boolean(e.animated),
      markerEnd: { type: MarkerType.ArrowClosed, color: e.color ?? '#64748b' },
      style: {
        stroke: e.color ?? '#64748b',
        strokeWidth: e.strokeWidth ?? 1.6,
      },
      labelStyle: { fontSize: 10, fill: 'var(--text-muted)' },
      labelBgStyle: { fill: 'var(--surface-elevated)', fillOpacity: 0.9 },
    }));

    return { rfNodes: [...lanes, ...cards], rfEdges: edges };
  }, [graph, skin, selectedNodeId]);

  useEffect(() => {
    const start = performance.now();
    const raf = requestAnimationFrame(() => {
      const elapsed = Math.round((performance.now() - start) * 100) / 100;
      const domCount = wrapRef.current ? wrapRef.current.querySelectorAll('*').length : 0;
      onMeasuredFrame?.(elapsed, domCount);
    });
    return () => cancelAnimationFrame(raf);
  }, [rfNodes, rfEdges, onMeasuredFrame]);

  return (
    <div ref={wrapRef} className="placid-engine-host">
      <ReactFlow
        nodes={rfNodes}
        edges={rfEdges}
        nodeTypes={NODE_TYPES}
        forceColorMode={theme}
        fitView
        minZoom={0.12}
        maxZoom={2.2}
        onlyRenderVisibleElements={graph.nodes.length > 400}
        onNodeClick={(_, n) => {
          if (!n.id.startsWith('lane:')) onSelectNode?.(n.id);
        }}
        onEdgeClick={(_, e) => onSelectEdge?.(e.id)}
      >
        <Controls />
        {!compactHeight && graph.nodes.length <= 750 && <MiniMap pannable zoomable />}
        <Background gap={20} size={1} />
        <ReactFlowAutoFit
          fitKey={`${graph.arrangement}:${graph.nodes.map((n) => n.id).join(',')}`}
        />
      </ReactFlow>
    </div>
  );
}
