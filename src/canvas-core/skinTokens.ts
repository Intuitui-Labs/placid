import type { CanvasArrangement, CanvasIRNode, CanvasNodeStatus, CanvasSkin, EngineKind } from './types';

export interface SkinDescriptor {
  id: CanvasSkin;
  label: string;
  shortLabel: string;
  description: string;
  defaultArrangement: CanvasArrangement;
  edgeStyle: 'bezier' | 'smoothstep' | 'straight';
}

export const SKIN_CATALOG: Record<CanvasSkin, SkinDescriptor> = {
  workflow: {
    id: 'workflow',
    label: 'Workflow (n8n)',
    shortLabel: 'Workflow',
    description: 'Automation card anatomy with typed ports, status beacons, and execution badges.',
    defaultArrangement: 'dag-lr',
    edgeStyle: 'bezier',
  },
  bpmn: {
    id: 'bpmn',
    label: 'BPMN Process',
    shortLabel: 'BPMN',
    description: 'Events (circle), Tasks (rounded card), and Gateways (diamond) over sequential flows.',
    defaultArrangement: 'swimlanes',
    edgeStyle: 'smoothstep',
  },
  architecture: {
    id: 'architecture',
    label: 'Architecture (C4)',
    shortLabel: 'C4 Arch',
    description: 'Layered containers, subsystems, components, and upward violation boundaries.',
    defaultArrangement: 'swimlanes',
    edgeStyle: 'smoothstep',
  },
  ontology: {
    id: 'ontology',
    label: 'Ontology (gUFO)',
    shortLabel: 'Ontology',
    description: 'Holon rungs, relators, axioms, and change-impact blast propagation.',
    defaultArrangement: 'dag-lr',
    edgeStyle: 'bezier',
  },
  mindmap: {
    id: 'mindmap',
    label: 'Mindmap Tree',
    shortLabel: 'Mindmap',
    description: 'Organic radial/branching hierarchy with accented stripe pills.',
    defaultArrangement: 'radial-tree',
    edgeStyle: 'bezier',
  },
};

export const ARRANGEMENT_CATALOG: Array<{ id: CanvasArrangement; label: string }> = [
  { id: 'dag-lr', label: 'Flow LR' },
  { id: 'dag-tb', label: 'Hierarchy TB' },
  { id: 'nested-wbs', label: 'Nested WBS' },
  { id: 'swimlanes', label: 'Swimlanes' },
  { id: 'radial-tree', label: 'Mindmap Tree' },
];

export const ENGINE_CATALOG: Array<{ id: EngineKind; label: string; badge: string }> = [
  { id: 'react', label: 'React 19', badge: '@xyflow/react 13' },
  { id: 'svelte', label: 'Svelte 5', badge: '@xyflow/svelte 2' },
  { id: 'solid', label: 'Solid 2.0', badge: '@xyflow/system 1' },
];

export function statusColor(status: CanvasNodeStatus | undefined): string {
  switch (status) {
    case 'running':
      return '#0ea5e9';
    case 'ok':
      return '#10b981';
    case 'stale':
      return '#f59e0b';
    case 'critical':
      return '#ef4444';
    default:
      return '#64748b';
  }
}

export function estimateNodeSize(node: CanvasIRNode, skin: CanvasSkin): { width: number; height: number } {
  if (node.width && node.height) {
    return { width: node.width, height: node.height };
  }
  const activeSkin = skin || node.skin;
  if (activeSkin === 'bpmn') {
    if (node.archetype === 'event' || node.archetype === 'start-event' || node.archetype === 'end-event') {
      return { width: 92, height: 92 };
    }
    if (node.archetype === 'gateway') {
      return { width: 108, height: 108 };
    }
  }
  if (activeSkin === 'mindmap') {
    const w = Math.max(136, Math.min(240, node.label.length * 8 + 44));
    return { width: w, height: 42 };
  }
  if (node.isGroup) {
    return { width: 320, height: 200 };
  }
  const labelW = node.label.length * 7.6 + 56;
  const width = Math.max(178, Math.min(254, Math.round(labelW)));
  const hasMeta = Boolean(node.subtitle || node.badge || node.secondaryBadge || node.metrics?.durationLabel);
  const height = activeSkin === 'workflow' ? (hasMeta ? 78 : 58) : hasMeta ? 70 : 52;
  return { width, height };
}
