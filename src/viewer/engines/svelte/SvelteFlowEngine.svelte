<script lang="ts">
  import {
    Background,
    Controls,
    MarkerType,
    MiniMap,
    SvelteFlow,
    type Edge,
    type Node,
    type NodeTypes,
  } from '@xyflow/svelte';
  import '@xyflow/svelte/style.css';
  import '@xyflow/svelte/xy-theme.css';
  import type { MountedEngineProps } from '../../../canvas-core';
  import SvelteSkinNode from './SvelteSkinNode.svelte';
  import SvelteLaneNode from './SvelteLaneNode.svelte';

  let { initialProps }: { initialProps: MountedEngineProps } = $props();

  let current = $state.raw<MountedEngineProps>(initialProps);
  let hostEl: HTMLDivElement | null = null;

  const nodeTypes: NodeTypes = {
    skinCard: SvelteSkinNode,
    laneContainer: SvelteLaneNode,
  };

  function toFlowNodes(p: MountedEngineProps): Node[] {
    const lanes: Node[] = p.graph.laneBoxes.map((l) => ({
      id: `lane:${l.id}`,
      type: 'laneContainer',
      position: { x: l.x, y: l.y },
      data: { label: l.label, count: l.count },
      draggable: false,
      selectable: false,
      width: l.width,
      height: l.height,
      style: `width: ${l.width}px; height: ${l.height}px; z-index: 0;`,
    }));

    const cards: Node[] = p.graph.nodes.map((n) => ({
      id: n.id,
      type: 'skinCard',
      parentId: n.parentId ?? undefined,
      extent: n.parentId ? ('parent' as const) : undefined,
      position: { x: n.parentId ? n.relativeX : n.x, y: n.parentId ? n.relativeY : n.y },
      data: { node: n, skin: p.skin, isSelected: p.selectedNodeId === n.id },
      width: n.width,
      height: n.height,
      style: `width: ${n.width}px; height: ${n.height}px; z-index: 2;`,
    }));

    return [...lanes, ...cards];
  }

  function toFlowEdges(p: MountedEngineProps): Edge[] {
    return p.graph.edges.map((e) => ({
      id: e.id,
      source: e.from,
      target: e.to,
      label: e.label,
      type: p.skin === 'bpmn' || p.skin === 'architecture' ? 'smoothstep' : 'default',
      animated: Boolean(e.animated),
      markerEnd: { type: MarkerType.ArrowClosed, color: e.color ?? '#64748b' },
      style: `stroke: ${e.color ?? '#64748b'}; stroke-width: ${e.strokeWidth ?? 1.6}px;`,
    }));
  }

  let nodes = $state.raw<Node[]>(toFlowNodes(initialProps));
  let edges = $state.raw<Edge[]>(toFlowEdges(initialProps));

  export function applyProps(next: MountedEngineProps) {
    const start = performance.now();
    current = next;
    nodes = toFlowNodes(next);
    edges = toFlowEdges(next);
    requestAnimationFrame(() => {
      const elapsed = Math.round((performance.now() - start) * 100) / 100;
      const domCount = hostEl ? hostEl.querySelectorAll('*').length : 0;
      next.onMeasuredFrame?.(elapsed, domCount);
    });
  }

  export function getDomCount(): number {
    return hostEl ? hostEl.querySelectorAll('*').length : 0;
  }

  $effect(() => {
    const start = performance.now();
    requestAnimationFrame(() => {
      const elapsed = Math.round((performance.now() - start) * 100) / 100;
      const domCount = hostEl ? hostEl.querySelectorAll('*').length : 0;
      current.onMeasuredFrame?.(elapsed, domCount);
    });
  });
</script>

<div bind:this={hostEl} class="placid-engine-host">
  <SvelteFlow
    bind:nodes
    bind:edges
    {nodeTypes}
    forceColorMode={current.theme}
    fitView
    minZoom={0.12}
    maxZoom={2.2}
    onnodeclick={({ node }) => {
      if (!node.id.startsWith('lane:')) current.onSelectNode?.(node.id);
    }}
    onedgeclick={({ edge }) => current.onSelectEdge?.(edge.id)}
  >
    <Controls />
    {#if current.graph.nodes.length <= 750}
      <MiniMap pannable zoomable />
    {/if}
    <Background gap={20} />
  </SvelteFlow>
</div>
