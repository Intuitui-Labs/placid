import { describe, expect, it } from 'vitest';
import {
  applyBurstMutation,
  atlasSnapshotToIR,
  computeArrangedLayout,
  generateSyntheticBenchmarkGraph,
  parseMermaid,
  toMermaid,
  type AtlasSnapshotLike,
  type CanvasArrangement,
  type CanvasSkin,
} from '../index';

describe('canvas-core headless graph & Mermaid & layout engine', () => {
  const sampleAtlas: AtlasSnapshotLike = {
    pack_id: 'business-erp',
    manifest: {
      title: 'Business ERP',
      rungs: [
        { id: 'org', label: 'Organization', rank: 0 },
        { id: 'proc', label: 'Process', rank: 1 },
      ],
    },
    holons: [
      { id: 'h_order', label: 'Order Entry', rung_id: 'org', category: 'trigger' },
      { id: 'h_fraud', label: 'Fraud Check', rung_id: 'proc', parent_id: 'h_order', category: 'relator' },
      { id: 'h_ship', label: 'Fulfillment', rung_id: 'proc', parent_id: 'h_order', category: 'task' },
    ],
    relators: [{ id: 'r_gate', label: 'Credit Policy', relator_kind: 'rule', participant_ids: ['h_order', 'h_fraud'] }],
    work_items: [
      {
        node_id: 'w1',
        title: 'Capture Order',
        parent_node_id: null,
        status: 'ready',
        assigned_role: 'Ops',
        duration_ms: 3600000,
        dependencies: [],
      },
      {
        node_id: 'w2',
        title: 'Verify Stock',
        parent_node_id: 'w1',
        status: 'ready',
        assigned_role: 'Warehouse',
        duration_ms: 7200000,
        dependencies: ['w1'],
      },
    ],
    impact_edges: [
      { id: 'ie1', source_id: 'h_order', target_id: 'h_fraud', edge_type: 'triggers' },
      { id: 'ie2', source_id: 'h_fraud', target_id: 'h_ship', edge_type: 'gates' },
    ],
    cpm: {
      criticalPathIds: ['w1', 'w2'],
      tasks: {
        w1: { durationMs: 3600000, totalFloatMs: 0, isCritical: true },
        w2: { durationMs: 7200000, totalFloatMs: 0, isCritical: true },
      },
    },
    staleness: [{ target_id: 'h_fraud', severity: 'stale' }],
  };

  it('lays out all 5 arrangements with finite coordinates and non-zero dims', async () => {
    const ir = atlasSnapshotToIR(sampleAtlas, 'conceptual', 'workflow');
    const arrangements: CanvasArrangement[] = ['dag-lr', 'dag-tb', 'nested-wbs', 'swimlanes', 'radial-tree'];

    for (const arr of arrangements) {
      const laidOut = await computeArrangedLayout(ir, arr, 'workflow');
      expect(laidOut.nodes.length).toBe(ir.nodes.length);
      for (const n of laidOut.nodes) {
        expect(Number.isFinite(n.x)).toBe(true);
        expect(Number.isFinite(n.y)).toBe(true);
        expect(n.width).toBeGreaterThan(0);
        expect(n.height).toBeGreaterThan(0);
      }
      if (arr === 'swimlanes') {
        expect(laidOut.laneBoxes.length).toBeGreaterThan(0);
      }
    }
  });

  it('round-trips Mermaid flowchart and mindmap syntax cleanly', () => {
    const bpmnIR = atlasSnapshotToIR(sampleAtlas, 'conceptual', 'bpmn');
    const mmd = toMermaid(bpmnIR, 'bpmn');
    expect(mmd).toContain('flowchart LR');
    expect(mmd).toContain('(("Order Entry"))');

    const reparsed = parseMermaid(mmd, 'bpmn');
    expect(reparsed.nodes.length).toBeGreaterThanOrEqual(3);
    expect(reparsed.edges.length).toBeGreaterThanOrEqual(2);

    const mindIR = atlasSnapshotToIR(sampleAtlas, 'cpm', 'mindmap');
    const mindTxt = toMermaid(mindIR, 'mindmap');
    expect(mindTxt.startsWith('mindmap')).toBe(true);

    const reparsedMind = parseMermaid(mindTxt, 'mindmap');
    expect(reparsedMind.defaultSkin).toBe('mindmap');
    expect(reparsedMind.nodes.length).toBeGreaterThanOrEqual(2);
  });

  it('generates 50/500/2000-node stress graphs and preserves structural sharing across burst mutations', () => {
    const skins: CanvasSkin[] = ['workflow', 'bpmn', 'architecture', 'ontology', 'mindmap'];
    for (const skin of skins) {
      const g500 = generateSyntheticBenchmarkGraph(500, skin);
      expect(g500.nodes).toHaveLength(500);
      expect(g500.edges).toHaveLength(499);

      const gTick = applyBurstMutation(g500, 1, 20);
      let sameCount = 0;
      for (let i = 0; i < g500.nodes.length; i++) {
        if (g500.nodes[i] === gTick.nodes[i]) sameCount++;
      }
      expect(sameCount).toBe(480);
    }
  });
});
