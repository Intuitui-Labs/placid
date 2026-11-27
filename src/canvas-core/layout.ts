import ELK from 'elkjs/lib/elk.bundled.js';
import { estimateNodeSize } from './skinTokens';
import type {
  CanvasArrangement,
  CanvasGraphIR,
  CanvasIREdge,
  CanvasIRNode,
  CanvasSkin,
  PositionedCanvasGraph,
  PositionedLaneBox,
  PositionedNode,
} from './types';

const elk = new ELK();

interface ElkChildSpec {
  id: string;
  width?: number;
  height?: number;
  layoutOptions?: Record<string, string>;
  children?: ElkChildSpec[];
}

interface ElkPositionedNode {
  id: string;
  x?: number;
  y?: number;
  width?: number;
  height?: number;
  children?: ElkPositionedNode[];
}

function buildHierarchy(
  nodes: CanvasIRNode[],
  skin: CanvasSkin
): {
  children: ElkChildSpec[];
  sizeLookup: Map<string, { width: number; height: number }>;
  parentLookup: Map<string, string>;
} {
  const byId = new Map(nodes.map((n) => [n.id, n]));
  const childrenByParent = new Map<string, CanvasIRNode[]>();
  const roots: CanvasIRNode[] = [];
  const sizeLookup = new Map<string, { width: number; height: number }>();
  const parentLookup = new Map<string, string>();

  for (const node of nodes) {
    sizeLookup.set(node.id, estimateNodeSize(node, skin));
    if (node.parentId && node.parentId !== node.id && byId.has(node.parentId)) {
      parentLookup.set(node.id, node.parentId);
      const list = childrenByParent.get(node.parentId) ?? [];
      list.push(node);
      childrenByParent.set(node.parentId, list);
    } else {
      roots.push(node);
    }
  }

  const buildSpec = (node: CanvasIRNode, depth = 0): ElkChildSpec => {
    const kids = depth < 6 ? childrenByParent.get(node.id) ?? [] : [];
    const dim = sizeLookup.get(node.id)!;
    if (kids.length === 0) {
      return { id: node.id, width: dim.width, height: dim.height };
    }
    return {
      id: node.id,
      layoutOptions: {
        'elk.padding': '[top=46,left=18,bottom=18,right=18]',
        'elk.spacing.nodeNode': '24',
      },
      children: kids.map((k) => buildSpec(k, depth + 1)),
    };
  };

  return {
    children: roots.map((r) => buildSpec(r, 0)),
    sizeLookup,
    parentLookup,
  };
}

function collectAbsoluteCoords(
  nodes: ElkPositionedNode[] | undefined,
  parentAbsX: number,
  parentAbsY: number,
  out: Map<string, { x: number; y: number; relativeX: number; relativeY: number; width: number; height: number }>,
  sizeLookup: Map<string, { width: number; height: number }>
): void {
  if (!nodes) return;
  for (const child of nodes) {
    const relX = child.x ?? 0;
    const relY = child.y ?? 0;
    const absX = parentAbsX + relX;
    const absY = parentAbsY + relY;
    const fallback = sizeLookup.get(child.id) ?? { width: 188, height: 60 };
    out.set(child.id, {
      x: absX,
      y: absY,
      relativeX: relX,
      relativeY: relY,
      width: child.width ?? fallback.width,
      height: child.height ?? fallback.height,
    });
    if (child.children && child.children.length > 0) {
      collectAbsoluteCoords(child.children, absX, absY, out, sizeLookup);
    }
  }
}

async function computeSwimlaneLayout(
  ir: CanvasGraphIR,
  skin: CanvasSkin,
  verticalHandles: boolean
): Promise<{ nodes: PositionedNode[]; edges: CanvasIREdge[]; laneBoxes: PositionedLaneBox[] }> {
  const lanes = [...(ir.lanes ?? [])].sort((a, b) => a.rank - b.rank);
  const validIds = new Set(ir.nodes.map((n) => n.id));
  const validEdges = ir.edges.filter((e) => validIds.has(e.from) && validIds.has(e.to));

  if (lanes.length === 0) {
    // Derive synthetic lanes from distinct archetypes or badges so swimlane view is always populated.
    const buckets = Array.from(new Set(ir.nodes.map((n) => n.laneId ?? n.archetype ?? n.badge ?? 'Default')));
    buckets.forEach((b, i) => lanes.push({ id: b, label: b, rank: i }));
  } else {
    // Ensure every node's laneId maps to an existing lane bucket so no node is dropped.
    const seen = new Set(lanes.map((l) => l.id));
    for (const n of ir.nodes) {
      const key = n.laneId ?? n.archetype ?? n.badge ?? lanes[0]!.id;
      if (!seen.has(key)) {
        seen.add(key);
        lanes.push({ id: key, label: key, rank: lanes.length });
      }
    }
  }

  const elkRes = (await elk.layout({
    id: 'root',
    layoutOptions: {
      'elk.algorithm': 'layered',
      'elk.direction': 'DOWN',
      'elk.spacing.nodeNode': '26',
      'elk.layered.spacing.nodeNodeBetweenLayers': '52',
    },
    children: ir.nodes.map((n) => {
      const sz = estimateNodeSize(n, skin);
      return { id: n.id, width: sz.width, height: sz.height };
    }),
    edges: validEdges.map((e) => ({ id: e.id, sources: [e.from], targets: [e.to] })),
  })) as ElkPositionedNode;

  const xOrder = new Map<string, number>();
  for (const child of elkRes.children ?? []) {
    xOrder.set(child.id, child.x ?? 0);
  }

  const byLane = new Map<string, CanvasIRNode[]>();
  for (const n of ir.nodes) {
    const key = n.laneId ?? n.archetype ?? n.badge ?? lanes[0]!.id;
    const arr = byLane.get(key) ?? [];
    arr.push(n);
    byLane.set(key, arr);
  }

  const LANE_GAP = 22;
  const PAD_X = 22;
  const TOP_BAR = 44;
  const NODE_GAP_X = 24;
  const ROW_GAP_Y = 22;
  const MAX_COLS = 5;

  let cursorY = 16;
  const laneBoxes: PositionedLaneBox[] = [];
  const positioned: PositionedNode[] = [];

  for (const lane of lanes) {
    const groupNodes = (byLane.get(lane.id) ?? []).sort(
      (a, b) => (xOrder.get(a.id) ?? 0) - (xOrder.get(b.id) ?? 0) || a.label.localeCompare(b.label)
    );
    const cols = Math.max(1, Math.min(MAX_COLS, groupNodes.length));
    const rows = Math.max(1, Math.ceil(groupNodes.length / MAX_COLS));

    let maxW = 200;
    let maxH = 62;
    for (const gn of groupNodes) {
      const s = estimateNodeSize(gn, skin);
      if (s.width > maxW) maxW = s.width;
      if (s.height > maxH) maxH = s.height;
    }

    const laneWidth = Math.max(460, PAD_X * 2 + cols * maxW + Math.max(0, cols - 1) * NODE_GAP_X);
    const laneHeight = TOP_BAR + rows * maxH + Math.max(0, rows - 1) * ROW_GAP_Y + 24;

    laneBoxes.push({
      id: lane.id,
      label: lane.label,
      rank: lane.rank,
      x: 16,
      y: cursorY,
      width: laneWidth,
      height: laneHeight,
      count: groupNodes.length,
    });

    groupNodes.forEach((gn, idx) => {
      const col = idx % MAX_COLS;
      const row = Math.floor(idx / MAX_COLS);
      const sz = estimateNodeSize(gn, skin);
      const relX = PAD_X + col * (maxW + NODE_GAP_X);
      const relY = TOP_BAR + row * (maxH + ROW_GAP_Y);
      positioned.push({
        ...gn,
        skin,
        parentId: `lane:${lane.id}`,
        x: 16 + relX,
        y: cursorY + relY,
        relativeX: relX,
        relativeY: relY,
        width: sz.width,
        height: sz.height,
        verticalHandles,
      });
    });

    cursorY += laneHeight + LANE_GAP;
  }

  return { nodes: positioned, edges: validEdges, laneBoxes };
}

/**
 * Deterministic pure-TS ELK layout across all 5 arrangements for React, Svelte 5, and Solid 2.0.
 */
export async function computeArrangedLayout(
  ir: CanvasGraphIR,
  arrangement: CanvasArrangement,
  skinOverride?: CanvasSkin
): Promise<PositionedCanvasGraph> {
  const t0 = typeof performance !== 'undefined' ? performance.now() : Date.now();
  const activeSkin = skinOverride ?? ir.defaultSkin;
  const verticalHandles = arrangement === 'dag-tb' || arrangement === 'swimlanes';

  if (ir.nodes.length === 0) {
    return {
      nodes: [],
      edges: [],
      laneBoxes: [],
      arrangement,
      layoutMs: 0,
    };
  }

  if (arrangement === 'swimlanes') {
    const sw = await computeSwimlaneLayout(ir, activeSkin, verticalHandles);
    const elapsed = (typeof performance !== 'undefined' ? performance.now() : Date.now()) - t0;
    return {
      ...sw,
      arrangement,
      layoutMs: Math.round(elapsed * 100) / 100,
    };
  }

  const validIds = new Set(ir.nodes.map((n) => n.id));
  const validEdges = ir.edges.filter((e) => validIds.has(e.from) && validIds.has(e.to));

  // For massive stress graphs (>750 nodes) in radial-tree or nested mode without hierarchical edges,
  // use a fast linear layered/grid pass if ELK cross-min becomes heavy, otherwise use ELK.
  const algorithm = arrangement === 'radial-tree' ? 'mrtree' : 'layered';
  const direction = arrangement === 'dag-tb' ? 'DOWN' : 'RIGHT';

  const coords = new Map<
    string,
    { x: number; y: number; relativeX: number; relativeY: number; width: number; height: number }
  >();

  if (arrangement === 'nested-wbs') {
    const { children, sizeLookup } = buildHierarchy(ir.nodes, activeSkin);
    const laidOut = (await elk.layout({
      id: 'root',
      layoutOptions: {
        'elk.algorithm': 'layered',
        'elk.direction': 'DOWN',
        'elk.hierarchyHandling': 'INCLUDE_CHILDREN',
        'elk.spacing.nodeNode': '28',
        'elk.layered.spacing.nodeNodeBetweenLayers': '44',
      },
      children,
      edges: validEdges.map((e) => ({ id: e.id, sources: [e.from], targets: [e.to] })),
    })) as ElkPositionedNode;
    collectAbsoluteCoords(laidOut.children, 0, 0, coords, sizeLookup);
  } else {
    const sizeLookup = new Map<string, { width: number; height: number }>();
    const layoutOptions: Record<string, string> =
      algorithm === 'mrtree'
        ? {
            'elk.algorithm': 'mrtree',
            'elk.spacing.nodeNode': '32',
            'elk.mrtree.weighting': 'CONSTRAINT',
          }
        : {
            'elk.algorithm': 'layered',
            'elk.direction': direction,
            'elk.spacing.nodeNode': '28',
            'elk.layered.spacing.nodeNodeBetweenLayers': ir.nodes.length > 600 ? '54' : '68',
            ...(ir.nodes.length > 800 ? { 'elk.layered.thoroughness': '1' } : {}),
          };

    const laidOut = (await elk.layout({
      id: 'root',
      layoutOptions,
      children: ir.nodes.map((n) => {
        const sz = estimateNodeSize(n, activeSkin);
        sizeLookup.set(n.id, sz);
        return { id: n.id, width: sz.width, height: sz.height };
      }),
      edges: validEdges.map((e) => ({ id: e.id, sources: [e.from], targets: [e.to] })),
    })) as ElkPositionedNode;

    collectAbsoluteCoords(laidOut.children, 0, 0, coords, sizeLookup);
  }

  const positionedNodes: PositionedNode[] = ir.nodes.map((n, index) => {
    const pos = coords.get(n.id);
    const fallbackSz = estimateNodeSize(n, activeSkin);
    const x = pos?.x ?? (index % 12) * 240;
    const y = pos?.y ?? Math.floor(index / 12) * 110;
    return {
      ...n,
      skin: activeSkin,
      parentId: arrangement === 'nested-wbs' ? n.parentId ?? null : null,
      x,
      y,
      relativeX: pos?.relativeX ?? x,
      relativeY: pos?.relativeY ?? y,
      width: pos?.width ?? fallbackSz.width,
      height: pos?.height ?? fallbackSz.height,
      verticalHandles,
    };
  });

  const elapsed = (typeof performance !== 'undefined' ? performance.now() : Date.now()) - t0;
  return {
    nodes: positionedNodes,
    edges: validEdges,
    laneBoxes: [],
    arrangement,
    layoutMs: Math.round(elapsed * 100) / 100,
  };
}
