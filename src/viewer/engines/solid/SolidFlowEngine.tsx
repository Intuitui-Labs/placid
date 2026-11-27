/** @jsxImportSource @solidjs/web */
import {
  For,
  Show,
  createEffect,
  createMemo,
  createSignal,
  createStore,
  type Accessor,
} from 'solid-js';
import {
  PanOnScrollMode,
  Position,
  XYPanZoom,
  getBezierPath,
  getNodesBounds,
  getSmoothStepPath,
  getViewportForBounds,
  infiniteExtent,
  type PanZoomInstance,
  type Viewport,
} from '@xyflow/system';
import {
  resolveSkinGlyph,
  resolveSkinNodeClass,
  statusColor,
  type MountedEngineProps,
  type PositionedLaneBox,
  type PositionedNode,
} from '../../../canvas-core';

interface SolidEdgeGeo {
  id: string;
  path: string;
  labelX: number;
  labelY: number;
  label?: string;
  color: string;
  strokeWidth: number;
  animated: boolean;
}

export function SolidFlowEngine(props: { engineProps: Accessor<MountedEngineProps> }) {
  let rootRef: HTMLDivElement | undefined;
  let panZoom: PanZoomInstance | null = null;

  const [viewport, setViewport] = createSignal<Viewport>({ x: 24, y: 24, zoom: 1 });
  // Derived projection store reconciled by `id`: untouched node identities stay stable across SSE patch ticks.
  const [nodes, setNodes] = createStore<PositionedNode[]>(
    () => props.engineProps().graph.nodes,
    [] as PositionedNode[]
  );

  let lastArrangement = props.engineProps().graph.arrangement;
  let lastCount = props.engineProps().graph.nodes.length;

  const fitToContainer = (nodesToFit: readonly PositionedNode[], laneBoxes: PositionedLaneBox[]) => {
    if (!rootRef || !panZoom || nodesToFit.length === 0) return;
    const rect = rootRef.getBoundingClientRect();
    if (rect.width < 20 || rect.height < 20) return;
    const bounds = getNodesBounds([
      ...laneBoxes.map((l) => ({
        id: `lane:${l.id}`,
        position: { x: l.x, y: l.y },
        width: l.width,
        height: l.height,
        data: {},
      })),
      ...nodesToFit.map((n) => ({
        id: n.id,
        position: { x: n.x, y: n.y },
        width: n.width,
        height: n.height,
        data: {},
      })),
    ]);
    const nextVp = getViewportForBounds(bounds, rect.width, rect.height, 0.12, 1.5, '6%');
    setViewport(nextVp);
    void panZoom.setViewport(nextVp);
  };

  createEffect(
    () => props.engineProps(),
    (p) => {
      const t0 = performance.now();
      const needFit =
        p.graph.arrangement !== lastArrangement ||
        Math.abs(p.graph.nodes.length - lastCount) > 5;
      if (needFit) {
        lastArrangement = p.graph.arrangement;
        lastCount = p.graph.nodes.length;
        requestAnimationFrame(() => fitToContainer(p.graph.nodes, p.graph.laneBoxes));
      }

      requestAnimationFrame(() => {
        const elapsed = Math.round((performance.now() - t0) * 100) / 100;
        const domCount = rootRef ? rootRef.querySelectorAll('*').length : 0;
        p.onMeasuredFrame?.(elapsed, domCount);
      });
    }
  );

  createEffect(
    () => rootRef,
    (el) => {
      if (!el) return;
      panZoom = XYPanZoom({
        domNode: el,
        minZoom: 0.12,
        maxZoom: 2.2,
        viewport: viewport(),
        translateExtent: infiniteExtent,
        onDraggingChange: () => {},
        onPanZoom: (_, vp) => setViewport(vp),
      });

      panZoom.update({
        noWheelClassName: 'nowheel',
        noPanClassName: 'nopan',
        preventScrolling: true,
        panOnScroll: false,
        panOnDrag: true,
        panOnScrollMode: PanOnScrollMode.Free,
        panOnScrollSpeed: 0.5,
        userSelectionActive: false,
        zoomOnPinch: true,
        zoomOnScroll: true,
        zoomOnDoubleClick: false,
        zoomActivationKeyPressed: false,
        lib: 'placid-solid',
        onTransformChange: (tr) => setViewport({ x: tr[0], y: tr[1], zoom: tr[2] }),
        connectionInProgress: false,
        paneDragThreshold: 1,
      });

      fitToContainer(props.engineProps().graph.nodes, props.engineProps().graph.laneBoxes);

      return () => {
        panZoom?.destroy();
        panZoom = null;
      };
    }
  );

  const nodeLookup = createMemo(() => {
    const map = new Map<string, PositionedNode>();
    for (const n of nodes) {
      map.set(n.id, n);
    }
    return map;
  });

  const edgeGeos = createMemo<SolidEdgeGeo[]>(() => {
    const p = props.engineProps();
    const lookup = nodeLookup();
    const useStep = p.skin === 'bpmn' || p.skin === 'architecture';
    const list: SolidEdgeGeo[] = [];

    for (const e of p.graph.edges) {
      const src = lookup.get(e.from);
      const dst = lookup.get(e.to);
      if (!src || !dst) continue;

      const vertical = src.verticalHandles;
      const sourceX = vertical ? src.x + src.width / 2 : src.x + src.width;
      const sourceY = vertical ? src.y + src.height : src.y + src.height / 2;
      const targetX = vertical ? dst.x + dst.width / 2 : dst.x;
      const targetY = vertical ? dst.y : dst.y + dst.height / 2;
      const sourcePosition = vertical ? Position.Bottom : Position.Right;
      const targetPosition = vertical ? Position.Top : Position.Left;

      const [path, labelX, labelY] = useStep
        ? getSmoothStepPath({ sourceX, sourceY, sourcePosition, targetX, targetY, targetPosition })
        : getBezierPath({ sourceX, sourceY, sourcePosition, targetX, targetY, targetPosition });

      list.push({
        id: e.id,
        path,
        labelX,
        labelY,
        label: e.label,
        color: e.color ?? '#64748b',
        strokeWidth: e.strokeWidth ?? 1.6,
        animated: Boolean(e.animated),
      });
    }
    return list;
  });

  const startDrag = (evt: PointerEvent, idx: number) => {
    if (evt.button !== 0) return;
    evt.stopPropagation();
    const startX = evt.clientX;
    const startY = evt.clientY;
    const origX = nodes[idx]?.x ?? 0;
    const origY = nodes[idx]?.y ?? 0;
    const z = Math.max(0.1, viewport().zoom);
    let moved = false;

    const onMove = (me: PointerEvent) => {
      const dx = (me.clientX - startX) / z;
      const dy = (me.clientY - startY) / z;
      if (Math.abs(dx) > 2 || Math.abs(dy) > 2) moved = true;
      setNodes((draft) => {
        const target = draft[idx];
        if (target) {
          target.x = origX + dx;
          target.y = origY + dy;
        }
      });
    };

    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      if (!moved) {
        const id = nodes[idx]?.id;
        if (id) props.engineProps().onSelectNode?.(id);
      }
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  return (
    <div ref={rootRef} class="placid-solid-root" data-solid-theme={props.engineProps().theme}>
      <div
        class="placid-solid-viewport"
        style={{
          transform: `translate(${viewport().x}px, ${viewport().y}px) scale(${viewport().zoom})`,
        }}
      >
        <For each={props.engineProps().graph.laneBoxes} keyed={(l) => l.id}>
          {(lane) => (
            <div
              class="placid-lane-box"
              style={{
                position: 'absolute',
                left: `${lane().x}px`,
                top: `${lane().y}px`,
                width: `${lane().width}px`,
                height: `${lane().height}px`,
              }}
            >
              <div class="placid-lane-header">
                <span>{lane().label}</span>
                <span>{lane().count} items</span>
              </div>
            </div>
          )}
        </For>

        <svg class="placid-solid-edges" width="1" height="1">
          <For each={edgeGeos()} keyed={(e) => e.id}>
            {(edge) => (
              <g>
                <path
                  d={edge().path}
                  fill="none"
                  stroke={edge().color}
                  stroke-width={edge().strokeWidth}
                  stroke-dasharray={edge().animated ? '6 4' : undefined}
                  class="placid-solid-edge-hit"
                  onClick={(ev) => {
                    ev.stopPropagation();
                    props.engineProps().onSelectEdge?.(edge().id);
                  }}
                />
                <Show when={edge().label}>
                  {(lbl) => (
                    <text
                      x={edge().labelX}
                      y={edge().labelY - 4}
                      text-anchor="middle"
                      font-size="10"
                      fill="var(--text-muted)"
                    >
                      {lbl()}
                    </text>
                  )}
                </Show>
              </g>
            )}
          </For>
        </svg>

        <For each={nodes}>
          {(node, idx) => (
            <div
              class="placid-solid-node-wrap nopan"
              style={{
                transform: `translate(${node.x}px, ${node.y}px)`,
                width: `${node.width}px`,
                height: `${node.height}px`,
              }}
              onPointerDown={(ev) => startDrag(ev, idx())}
            >
              <div
                class={resolveSkinNodeClass(
                  props.engineProps().skin,
                  node.archetype,
                  node.status,
                  props.engineProps().selectedNodeId === node.id,
                  node.rippleRole
                )}
                style={{ '--node-accent': node.accent }}
              >
                <div
                  class={`placid-solid-port ${
                    node.verticalHandles ? 'placid-solid-port--top' : 'placid-solid-port--left'
                  }`}
                />
                <div class="placid-node-header">
                  <span class="placid-node-title" title={node.label}>
                    <span style={{ opacity: 0.78, 'margin-right': '5px' }}>
                      {resolveSkinGlyph(props.engineProps().skin, node.archetype)}
                    </span>
                    {node.label}
                  </span>
                  <span
                    class="placid-status-dot"
                    style={{ background: statusColor(node.status) }}
                  />
                </div>
                <Show when={node.subtitle}>
                  {(sub) => (
                    <div class="placid-node-sub" title={sub()}>
                      {sub()}
                    </div>
                  )}
                </Show>
                <Show when={node.badge || node.secondaryBadge || node.metrics?.durationLabel}>
                  <div style={{ display: 'flex', gap: '4px', 'flex-wrap': 'wrap', 'margin-top': '1px' }}>
                    <Show when={node.badge}>
                      {(b) => <span class="placid-node-chip">{b()}</span>}
                    </Show>
                    <Show
                      when={node.secondaryBadge}
                      fallback={
                        <Show when={node.metrics?.durationLabel}>
                          {(dl) => <span class="placid-node-chip">{dl()}</span>}
                        </Show>
                      }
                    >
                      {(sb) => <span class="placid-node-chip">{sb()}</span>}
                    </Show>
                  </div>
                </Show>
                <div
                  class={`placid-solid-port ${
                    node.verticalHandles ? 'placid-solid-port--bottom' : 'placid-solid-port--right'
                  }`}
                />
              </div>
            </div>
          )}
        </For>
      </div>

      <div class="placid-solid-controls nopan nowheel">
        <button
          type="button"
          class="placid-pill-btn"
          title="Zoom In"
          onClick={() => void panZoom?.scaleBy(1.25)}
        >
          +
        </button>
        <button
          type="button"
          class="placid-pill-btn"
          title="Zoom Out"
          onClick={() => void panZoom?.scaleBy(0.8)}
        >
          −
        </button>
        <button
          type="button"
          class="placid-pill-btn"
          title="Fit View"
          onClick={() => fitToContainer(nodes, props.engineProps().graph.laneBoxes)}
        >
          Fit
        </button>
      </div>
    </div>
  );
}
