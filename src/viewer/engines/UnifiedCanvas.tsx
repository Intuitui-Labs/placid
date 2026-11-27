import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ARRANGEMENT_CATALOG,
  ENGINE_CATALOG,
  SKIN_CATALOG,
  applyBurstMutation,
  computeArrangedLayout,
  generateSyntheticBenchmarkGraph,
  type CanvasArrangement,
  type CanvasGraphIR,
  type CanvasSkin,
  type EngineBenchmarkMetrics,
  type EngineKind,
  type MountedEngineHandle,
  type MountedEngineProps,
  type PositionedCanvasGraph,
} from '../../canvas-core';
import { EngineBenchmarkDrawer } from '../components/EngineBenchmarkDrawer';
import { MermaidSyncDrawer } from '../components/MermaidSyncDrawer';
import { ReactFlowEngine } from './react/ReactFlowEngine';

export interface UnifiedCanvasProps {
  ir: CanvasGraphIR;
  theme?: 'light' | 'dark';
  selectedNodeId?: string | null;
  overlayNote?: string;
  initialEngine?: EngineKind;
  initialSkin?: CanvasSkin;
  initialArrangement?: CanvasArrangement;
  rippleActive?: boolean;
  onToggleRipple?: () => void;
  onSelectNode?: (nodeId: string) => void;
  onSelectEdge?: (edgeId: string) => void;
}

function useDocumentTheme(explicit?: 'light' | 'dark'): 'light' | 'dark' {
  const [docTheme, setDocTheme] = useState<'light' | 'dark'>(() => {
    if (explicit) return explicit;
    if (typeof document !== 'undefined') {
      return document.documentElement.getAttribute('data-theme') === 'dark' ? 'dark' : 'light';
    }
    return 'light';
  });

  useEffect(() => {
    if (explicit) {
      setDocTheme(explicit);
      return;
    }
    if (typeof MutationObserver === 'undefined' || typeof document === 'undefined') return;
    const read = () => setDocTheme(document.documentElement.getAttribute('data-theme') === 'dark' ? 'dark' : 'light');
    read();
    const obs = new MutationObserver(read);
    obs.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
    return () => obs.disconnect();
  }, [explicit]);

  return docTheme;
}

function percentile(values: number[], p: number): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const idx = Math.min(sorted.length - 1, Math.max(0, Math.floor((p / 100) * sorted.length)));
  return sorted[idx]!;
}

const nextRaf = () => new Promise<number>((resolve) => requestAnimationFrame((t) => resolve(t)));

export function UnifiedCanvas({
  ir,
  theme: explicitTheme,
  selectedNodeId = null,
  overlayNote,
  initialEngine = 'react',
  initialSkin,
  initialArrangement,
  rippleActive = false,
  onToggleRipple,
  onSelectNode,
  onSelectEdge,
}: UnifiedCanvasProps) {
  const theme = useDocumentTheme(explicitTheme);
  const [engine, setEngine] = useState<EngineKind>(initialEngine);
  const [skin, setSkin] = useState<CanvasSkin>(initialSkin ?? ir.defaultSkin);
  const [arrangement, setArrangement] = useState<CanvasArrangement>(initialArrangement ?? ir.defaultArrangement);
  const [mermaidIR, setMermaidIR] = useState<CanvasGraphIR | null>(null);
  const [stressIR, setStressIR] = useState<CanvasGraphIR | null>(null);
  const [showMermaid, setShowMermaid] = useState(false);
  const [showBench, setShowBench] = useState(false);
  const [benchResults, setBenchResults] = useState<EngineBenchmarkMetrics[]>([]);
  const [lastFrameInfo, setLastFrameInfo] = useState<{ ms: number; dom: number } | null>(null);

  const effectiveIR = stressIR ?? mermaidIR ?? ir;

  useEffect(() => {
    setMermaidIR(null);
    setStressIR(null);
  }, [ir]);

  const [positioned, setPositioned] = useState<PositionedCanvasGraph>({
    nodes: [],
    edges: [],
    laneBoxes: [],
    arrangement,
    layoutMs: 0,
  });

  useEffect(() => {
    let cancelled = false;
    void computeArrangedLayout(effectiveIR, arrangement, skin).then((next) => {
      if (!cancelled) setPositioned(next);
    });
    return () => {
      cancelled = true;
    };
  }, [effectiveIR, arrangement, skin]);

  // Ref host for non-React mounted engines (Svelte 5 and Solid 2.0)
  const nativeHostRef = useRef<HTMLDivElement>(null);
  const mountedHandleRef = useRef<MountedEngineHandle | null>(null);
  const mountedEngineTypeRef = useRef<EngineKind | null>(null);
  const frameCallbackRef = useRef<((ms: number, dom: number) => void) | null>(null);

  const handleMeasuredFrame = useCallback((ms: number, dom: number) => {
    setLastFrameInfo({ ms, dom });
    frameCallbackRef.current?.(ms, dom);
  }, []);

  // Mount/update Svelte 5 or Solid 2.0 imperatively into nativeHostRef without creating extra packages
  useEffect(() => {
    if (engine === 'react') {
      if (mountedHandleRef.current) {
        mountedHandleRef.current.destroy();
        mountedHandleRef.current = null;
        mountedEngineTypeRef.current = null;
      }
      return;
    }

    const host = nativeHostRef.current;
    if (!host) return;

    const propsPayload: MountedEngineProps = {
      graph: positioned,
      skin,
      theme,
      selectedNodeId,
      onSelectNode,
      onSelectEdge,
      onMeasuredFrame: handleMeasuredFrame,
    };

    if (mountedHandleRef.current && mountedEngineTypeRef.current === engine) {
      mountedHandleRef.current.update(propsPayload);
      return;
    }

    if (mountedHandleRef.current) {
      mountedHandleRef.current.destroy();
      mountedHandleRef.current = null;
      mountedEngineTypeRef.current = null;
    }

    let cancelled = false;
    const boot = async () => {
      if (engine === 'svelte') {
        const mod = await import('./svelte/mountSvelteEngine');
        if (cancelled) return;
        mountedHandleRef.current = mod.mountSvelteEngine(host, propsPayload);
        mountedEngineTypeRef.current = 'svelte';
      } else if (engine === 'solid') {
        const mod = await import('./solid/mountSolidEngine');
        if (cancelled) return;
        mountedHandleRef.current = mod.mountSolidEngine(host, propsPayload);
        mountedEngineTypeRef.current = 'solid';
      }
    };
    void boot();

    return () => {
      cancelled = true;
    };
  }, [engine, positioned, skin, theme, selectedNodeId, onSelectNode, onSelectEdge, handleMeasuredFrame]);

  useEffect(() => {
    return () => {
      mountedHandleRef.current?.destroy();
      mountedHandleRef.current = null;
      mountedEngineTypeRef.current = null;
    };
  }, []);

  const runThreeEngineBenchmark = useCallback(
    async (scale: 50 | 500 | 2000) => {
      const baseIr = generateSyntheticBenchmarkGraph(scale, skin, arrangement);
      const basePos = await computeArrangedLayout(baseIr, arrangement, skin);
      const tickCount = 25;
      const metrics: EngineBenchmarkMetrics[] = [];
      const order: EngineKind[] = ['react', 'svelte', 'solid'];
      const prevEngine = engine;

      for (const targetEngine of order) {
        let measuredDom = 0;
        const mountT0 = performance.now();

        let capturedResolve: ((val: { ms: number; dom: number }) => void) | null = null;
        frameCallbackRef.current = (ms, dom) => {
          measuredDom = dom;
          if (capturedResolve) {
            const fn = capturedResolve;
            capturedResolve = null;
            fn({ ms, dom });
          }
        };

        const waitNextFrameMeasure = () =>
          new Promise<{ ms: number; dom: number }>((resolve) => {
            capturedResolve = resolve;
            setTimeout(() => {
              if (capturedResolve === resolve) {
                capturedResolve = null;
                resolve({ ms: 16.7, dom: measuredDom });
              }
            }, 350);
          });

        setEngine(targetEngine);
        setStressIR(baseIr);
        setPositioned(basePos);
        await waitNextFrameMeasure();
        await nextRaf();
        const mountMs = Math.round((performance.now() - mountT0) * 100) / 100;

        // Fire 25 burst differential ticks matching live Bun SSE updates
        const tickSamples: number[] = [];
        let curIr = baseIr;
        for (let t = 1; t <= tickCount; t++) {
          curIr = applyBurstMutation(curIr, t, Math.min(24, scale));
          const updatedNodes = basePos.nodes.map((pn, idx) => {
            const src = curIr.nodes[idx]!;
            if (src.status === pn.status && src.secondaryBadge === pn.secondaryBadge) return pn;
            return {
              ...pn,
              status: src.status,
              secondaryBadge: src.secondaryBadge,
              metrics: src.metrics,
            };
          });

          const tickT0 = performance.now();
          const tickPromise = waitNextFrameMeasure();
          setPositioned({ ...basePos, nodes: updatedNodes });
          const res = await tickPromise;
          measuredDom = res.dom;
          tickSamples.push(Math.round((performance.now() - tickT0) * 100) / 100);
        }

        const p50 = percentile(tickSamples, 50);
        const p95 = percentile(tickSamples, 95);
        const fps = Math.min(120, Math.max(1, Math.round(1000 / Math.max(8.33, p95))));

        metrics.push({
          engine: targetEngine,
          skin,
          arrangement,
          nodeCount: scale,
          edgeCount: baseIr.edges.length,
          layoutMs: basePos.layoutMs,
          mountMs,
          p50TickMs: p50,
          p95TickMs: p95,
          approxFps: fps,
          domNodes: measuredDom || (nativeHostRef.current?.querySelectorAll('*').length ?? 0),
          timestampIso: new Date().toISOString(),
        });
      }

      frameCallbackRef.current = null;
      setBenchResults(metrics);
      setEngine(prevEngine);
    },
    [arrangement, engine, skin]
  );

  return (
    <div className="placid-canvas-stage" data-active-engine={engine} data-active-skin={skin}>
      <div className="placid-floating-dock">
        <div className="placid-dock-group" role="group" aria-label="Canvas Engine">
          {ENGINE_CATALOG.map((item) => (
            <button
              key={item.id}
              type="button"
              className={`placid-pill-btn ${engine === item.id ? 'active' : ''}`}
              onClick={() => setEngine(item.id)}
              title={`${item.label} (${item.badge})`}
            >
              {item.label}
            </button>
          ))}
        </div>

        <div className="placid-dock-group" role="group" aria-label="Diagram Skin">
          {Object.values(SKIN_CATALOG).map((s) => (
            <button
              key={s.id}
              type="button"
              className={`placid-pill-btn ${skin === s.id ? 'active' : ''}`}
              onClick={() => {
                setSkin(s.id);
                setArrangement(s.defaultArrangement);
              }}
              title={s.description}
            >
              {s.shortLabel}
            </button>
          ))}
        </div>

        <div className="placid-dock-group">
          <select
            aria-label="Arrangement"
            value={arrangement}
            onChange={(e) => setArrangement(e.target.value as CanvasArrangement)}
            style={{
              background: 'transparent',
              border: 'none',
              color: 'var(--text-main)',
              fontSize: 11,
              fontWeight: 600,
              padding: '3px 6px',
              outline: 'none',
              cursor: 'pointer',
            }}
          >
            {ARRANGEMENT_CATALOG.map((arr) => (
              <option key={arr.id} value={arr.id}>
                {arr.label}
              </option>
            ))}
          </select>
        </div>

        <div className="placid-dock-group" style={{ marginLeft: 'auto' }}>
          {onToggleRipple && (
            <button
              type="button"
              className={`placid-pill-btn ${rippleActive ? 'placid-pill-btn--primary' : ''}`}
              onClick={onToggleRipple}
              disabled={!selectedNodeId}
              title="Visualize bidirectional upstream/downstream Fascia impact ripple"
            >
              {rippleActive ? '◉ Ripple' : '◎ Ripple'}
            </button>
          )}
          <button
            type="button"
            className={`placid-pill-btn ${showMermaid ? 'active' : ''}`}
            onClick={() => {
              setShowMermaid((v) => !v);
              setShowBench(false);
            }}
          >
            Mermaid ↔
          </button>
          <button
            type="button"
            className={`placid-pill-btn ${showBench ? 'active' : ''}`}
            onClick={() => {
              setShowBench((v) => !v);
              setShowMermaid(false);
            }}
          >
            Engine Race
          </button>
          {stressIR && (
            <button
              type="button"
              className="placid-pill-btn"
              style={{ color: '#d97706' }}
              onClick={() => setStressIR(null)}
            >
              Exit Bench ({stressIR.nodes.length})
            </button>
          )}
          <span className="placid-node-chip" style={{ marginLeft: 2 }}>
            {positioned.nodes.length}N · {positioned.layoutMs}ms ELK
            {lastFrameInfo ? ` · ${lastFrameInfo.ms}ms frame` : ''}
          </span>
        </div>
      </div>

      {overlayNote && (
        <div
          style={{
            position: 'absolute',
            bottom: 12,
            right: 12,
            zIndex: 12,
            fontSize: 11,
            padding: '5px 10px',
            borderRadius: 999,
            background: 'var(--surface-glass)',
            border: '1px solid var(--border-subtle)',
            color: 'var(--text-muted)',
          }}
        >
          {overlayNote}
        </div>
      )}

      {engine === 'react' ? (
        <ReactFlowEngine
          graph={positioned}
          skin={skin}
          theme={theme}
          selectedNodeId={selectedNodeId}
          onSelectNode={onSelectNode}
          onSelectEdge={onSelectEdge}
          onMeasuredFrame={handleMeasuredFrame}
        />
      ) : (
        <div ref={nativeHostRef} className="placid-engine-host" />
      )}

      {showMermaid && (
        <MermaidSyncDrawer
          ir={effectiveIR}
          skin={skin}
          onApplyMermaidIR={(parsed) => {
            setMermaidIR(parsed);
            setStressIR(null);
            setArrangement(parsed.defaultArrangement);
          }}
          onClose={() => setShowMermaid(false)}
        />
      )}

      {showBench && (
        <EngineBenchmarkDrawer
          activeEngine={engine}
          activeSkin={skin}
          activeArrangement={arrangement}
          results={benchResults}
          onRunBenchmark={runThreeEngineBenchmark}
          onSelectWinner={(winner) => setEngine(winner)}
          onClose={() => setShowBench(false)}
        />
      )}
    </div>
  );
}
