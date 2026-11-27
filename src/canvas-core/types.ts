export type EngineKind = 'react' | 'svelte' | 'solid';

export type CanvasSkin = 'workflow' | 'bpmn' | 'architecture' | 'ontology' | 'mindmap';

export type CanvasArrangement = 'dag-lr' | 'dag-tb' | 'nested-wbs' | 'swimlanes' | 'radial-tree';

export interface CanvasIRPort {
  id: string;
  label?: string;
  direction: 'in' | 'out';
  position: 'left' | 'right' | 'top' | 'bottom';
}

export type CanvasNodeStatus = 'idle' | 'running' | 'ok' | 'stale' | 'critical';

export type CanvasRippleRole =
  | 'center'
  | 'upstream'
  | 'downstream-h1'
  | 'downstream-h2'
  | 'downstream-h3'
  | 'dimmed';

export interface CanvasIRNode {
  id: string;
  label: string;
  subtitle?: string;
  skin: CanvasSkin;
  archetype?: string;
  badge?: string;
  secondaryBadge?: string;
  status?: CanvasNodeStatus;
  rippleRole?: CanvasRippleRole;
  ownerMode?: 'agent' | 'human' | 'hybrid';
  gateMode?: 'auto' | 'human_approval';
  claimedBy?: string | null;
  accent: string;
  parentId?: string | null;
  laneId?: string;
  isGroup?: boolean;
  highlighted?: boolean;
  ports?: CanvasIRPort[];
  metrics?: {
    durationLabel?: string;
    floatLabel?: string;
    fanIn?: number;
    fanOut?: number;
    tickCount?: number;
  };
  x?: number;
  y?: number;
  width?: number;
  height?: number;
}

export interface CanvasIREdge {
  id: string;
  from: string;
  to: string;
  sourcePortId?: string;
  targetPortId?: string;
  label?: string;
  kind?: 'flow' | 'dependency' | 'impact' | 'critical' | 'relator' | 'mindmap';
  rippleHighlight?: 'upstream' | 'downstream' | 'dimmed';
  animated?: boolean;
  critical?: boolean;
  upward?: boolean;
  color?: string;
  strokeWidth?: number;
}

export interface CanvasIRLane {
  id: string;
  label: string;
  rank: number;
}

export interface CanvasGraphIR {
  nodes: CanvasIRNode[];
  edges: CanvasIREdge[];
  lanes?: CanvasIRLane[];
  defaultSkin: CanvasSkin;
  defaultArrangement: CanvasArrangement;
}

export interface PositionedLaneBox {
  id: string;
  label: string;
  rank: number;
  x: number;
  y: number;
  width: number;
  height: number;
  count: number;
}

export interface PositionedNode extends CanvasIRNode {
  x: number;
  y: number;
  width: number;
  height: number;
  relativeX: number;
  relativeY: number;
  verticalHandles: boolean;
}

export interface PositionedCanvasGraph {
  nodes: PositionedNode[];
  edges: CanvasIREdge[];
  laneBoxes: PositionedLaneBox[];
  arrangement: CanvasArrangement;
  layoutMs: number;
}

export interface EngineBenchmarkMetrics {
  engine: EngineKind;
  skin: CanvasSkin;
  arrangement: CanvasArrangement;
  nodeCount: number;
  edgeCount: number;
  layoutMs: number;
  mountMs: number;
  p50TickMs: number;
  p95TickMs: number;
  approxFps: number;
  domNodes: number;
  timestampIso: string;
}

export interface MountedEngineProps {
  graph: PositionedCanvasGraph;
  skin: CanvasSkin;
  theme: 'light' | 'dark';
  selectedNodeId: string | null;
  onSelectNode?: (nodeId: string) => void;
  onSelectEdge?: (edgeId: string) => void;
  onMeasuredFrame?: (ms: number, domNodes: number) => void;
}

export interface MountedEngineHandle {
  update(props: MountedEngineProps): void;
  destroy(): void;
  getDomNodeCount(): number;
}
