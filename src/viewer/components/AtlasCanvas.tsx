import { useMemo } from 'react';
import {
  type CanvasArrangement,
  type CanvasGraphIR,
  type CanvasRippleRole,
  type CanvasSkin,
  type EngineKind,
} from '../../canvas-core';
import { UnifiedCanvas } from '../engines/UnifiedCanvas';

export type AtlasCanvasMode = 'dag-lr' | 'dag-tb' | 'nested-wbs' | 'swimlanes';

export interface AtlasCanvasNode {
  id: string;
  label: string;
  subtitle?: string;
  badge?: string;
  secondaryBadge?: string;
  accent?: string;
  parentId?: string | null;
  laneId?: string;
  stale?: boolean;
  critical?: boolean;
  highlighted?: boolean;
  isGroup?: boolean;
  rippleRole?: CanvasRippleRole;
  ownerMode?: 'agent' | 'human' | 'hybrid';
  gateMode?: 'auto' | 'human_approval';
  claimedBy?: string | null;
  running?: boolean;
}

export interface AtlasCanvasEdge {
  id: string;
  from: string;
  to: string;
  label?: string;
  animated?: boolean;
  critical?: boolean;
  upward?: boolean;
  color?: string;
  strokeWidth?: number;
  rippleHighlight?: 'upstream' | 'downstream' | 'dimmed';
}

export interface AtlasCanvasLane {
  id: string;
  label: string;
  rank: number;
}

export interface AtlasCanvasProps {
  mode: AtlasCanvasMode;
  nodes: AtlasCanvasNode[];
  edges: AtlasCanvasEdge[];
  lanes?: AtlasCanvasLane[];
  selectedNodeId?: string | null;
  showMiniMap?: boolean;
  overlayNote?: string;
  initialEngine?: EngineKind;
  initialSkin?: CanvasSkin;
  rippleActive?: boolean;
  onToggleRipple?: () => void;
  onSelectNode?: (nodeId: string) => void;
  onSelectEdge?: (edgeId: string) => void;
}

function mapModeToArrangement(mode: AtlasCanvasMode): CanvasArrangement {
  return mode;
}

export function AtlasCanvas({
  mode,
  nodes,
  edges,
  lanes = [],
  selectedNodeId = null,
  overlayNote,
  initialEngine = 'react',
  initialSkin,
  rippleActive = false,
  onToggleRipple,
  onSelectNode,
  onSelectEdge,
}: AtlasCanvasProps) {
  const defaultSkin: CanvasSkin = initialSkin ?? (mode === 'swimlanes' ? 'architecture' : 'ontology');

  const ir = useMemo<CanvasGraphIR>(() => {
    const validIds = new Set(nodes.map((n) => n.id));
    return {
      nodes: nodes.map((n, idx) => ({
        id: n.id,
        label: n.label,
        subtitle: n.subtitle,
        skin: defaultSkin,
        archetype: n.badge?.toLowerCase().includes('relator')
          ? 'relator'
          : idx === 0
            ? 'trigger'
            : n.isGroup
              ? 'container'
              : 'task',
        badge: n.badge,
        secondaryBadge: n.secondaryBadge,
        status: n.running
          ? 'running'
          : n.stale
            ? 'stale'
            : n.critical
              ? 'critical'
              : n.highlighted
                ? 'running'
                : 'ok',
        rippleRole: n.rippleRole,
        ownerMode: n.ownerMode,
        gateMode: n.gateMode,
        claimedBy: n.claimedBy,
        accent: n.accent ?? '#0284c7',
        parentId: n.parentId ?? null,
        laneId: n.laneId,
        isGroup: n.isGroup,
        highlighted: n.highlighted,
      })),
      edges: edges
        .filter((e) => validIds.has(e.from) && validIds.has(e.to))
        .map((e) => ({
          id: e.id,
          from: e.from,
          to: e.to,
          label: e.label,
          kind: e.critical ? 'critical' : 'flow',
          rippleHighlight: e.rippleHighlight,
          animated: e.animated,
          critical: e.critical,
          upward: e.upward,
          color:
            e.rippleHighlight === 'upstream'
              ? '#7c3aed'
              : e.rippleHighlight === 'downstream'
                ? '#ef4444'
                : e.rippleHighlight === 'dimmed'
                  ? 'rgba(148, 163, 184, 0.25)'
                  : e.color,
          strokeWidth:
            e.rippleHighlight === 'upstream' || e.rippleHighlight === 'downstream'
              ? Math.max(2.4, e.strokeWidth ?? 1.8)
              : e.strokeWidth,
        })),
      lanes: lanes.map((l) => ({ id: l.id, label: l.label, rank: l.rank })),
      defaultSkin,
      defaultArrangement: mapModeToArrangement(mode),
    };
  }, [nodes, edges, lanes, mode, defaultSkin]);

  return (
    <UnifiedCanvas
      ir={ir}
      selectedNodeId={selectedNodeId}
      overlayNote={overlayNote}
      initialEngine={initialEngine}
      initialSkin={defaultSkin}
      initialArrangement={mapModeToArrangement(mode)}
      rippleActive={rippleActive}
      onToggleRipple={onToggleRipple}
      onSelectNode={onSelectNode}
      onSelectEdge={onSelectEdge}
    />
  );
}
