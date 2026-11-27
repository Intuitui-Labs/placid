import { useEffect, useRef } from 'react';
import cytoscape from 'cytoscape';
import elk from 'cytoscape-elk';
import type { GraphEdge, GraphNode } from '@intuitui-labs/placid/browser';

cytoscape.use(elk);

interface CytoscapeRendererProps {
  nodes: GraphNode[];
  edges: GraphEdge[];
  highlightedIds: Set<string>;
  theme: 'light' | 'dark';
  onSelectNode: (nodeId: string) => void;
}

export function CytoscapeRenderer({
  nodes,
  edges,
  highlightedIds,
  theme,
  onSelectNode,
}: CytoscapeRendererProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const cyRef = useRef<cytoscape.Core | null>(null);

  useEffect(() => {
    if (!containerRef.current) return;

    const nodeIds = new Set(nodes.map((n) => n.id));
    // Group packages/apps into clean compound containers ("Apps" vs "Packages") when at package level
    const hasPackages = nodes.some((n) => n.kind === 'package');
    const compoundParents: cytoscape.ElementDefinition[] = hasPackages
      ? [
          { data: { id: 'group:apps', label: 'Apps (Product Surfaces)', kind: 'group' } },
          { data: { id: 'group:packages', label: 'Shared Packages (@repo/*)', kind: 'group' } },
        ]
      : [];

    const elements: cytoscape.ElementDefinition[] = [
      ...compoundParents,
      ...nodes.map((n) => ({
        data: {
          id: n.id,
          label: n.label,
          kind: n.kind,
          source: n.source,
          parent:
            n.kind === 'package'
              ? n.label.startsWith('apps/')
                ? 'group:apps'
                : 'group:packages'
              : undefined,
          highlighted: highlightedIds.has(n.id) ? 'yes' : 'no',
        },
      })),
      ...edges
        .filter((e) => nodeIds.has(e.from) && nodeIds.has(e.to))
        .map((e) => ({
          data: {
            id: e.id,
            source: e.from,
            target: e.to,
            relation: e.relation,
            layer: e.layer,
            provenance: e.source,
            confidence: e.confidence,
            circular: e.circular ? 'yes' : 'no',
          },
        })),
    ];

    cyRef.current?.destroy();
    const cy = cytoscape({
      container: containerRef.current,
      elements,
      layout: {
        name: 'elk',
        // @ts-expect-error cytoscape-elk options
        elk: {
          algorithm: 'layered',
          'elk.direction': 'DOWN',
          'elk.edgeRouting': 'ORTHOGONAL',
          'elk.hierarchyHandling': 'INCLUDE_CHILDREN',
          'elk.spacing.nodeNode': 24,
          'elk.layered.spacing.nodeNodeBetweenLayers': 48,
        },
      },
      style: [
        {
          selector: 'node[kind = "group"]',
          style: {
            label: 'data(label)',
            'text-valign': 'top',
            'text-halign': 'center',
            'background-color': theme === 'light' ? '#f8fafc' : '#0f172a',
            'border-color': theme === 'light' ? '#94a3b8' : '#334155',
            'border-style': 'dashed',
            'border-width': 1.5,
            padding: '18px',
            'font-weight': 700,
            color: theme === 'light' ? '#334155' : '#cbd5e1',
          },
        },
        {
          selector: 'node',
          style: {
            label: 'data(label)',
            'background-color': theme === 'light' ? '#ffffff' : '#1e293b',
            'border-color': theme === 'light' ? '#0284c7' : '#38bdf8',
            'border-width': 1.5,
            color: theme === 'light' ? '#0f172a' : '#f8fafc',
            'font-size': 11,
            'text-valign': 'center',
            'text-halign': 'center',
            shape: 'round-rectangle',
            width: 'label',
            padding: '10px',
          },
        },
        {
          selector: 'node[kind = "symbol"]',
          style: { 'border-color': '#7c3aed', shape: 'ellipse' },
        },
        {
          selector: 'node[highlighted = "yes"]',
          style: {
            'background-color': theme === 'light' ? '#ccfbf1' : '#0f766e',
            'border-color': '#0d9488',
            'border-width': 3,
          },
        },
        {
          selector: 'edge',
          style: {
            width: 1.5,
            'line-color': theme === 'light' ? '#94a3b8' : '#64748b',
            'target-arrow-color': theme === 'light' ? '#94a3b8' : '#64748b',
            'target-arrow-shape': 'triangle',
            'curve-style': 'taxi',
            'taxi-direction': 'downward',
          },
        },
        {
          selector: 'edge[layer = "symbol"]',
          style: { 'line-color': '#7c3aed', 'target-arrow-color': '#7c3aed', 'line-style': 'dashed' },
        },
        {
          selector: 'edge[circular = "yes"]',
          style: { 'line-color': '#e11d48', 'target-arrow-color': '#e11d48', width: 2.5 },
        },
      ],
    });

    cy.on('tap', 'node', (evt) => {
      onSelectNode(evt.target.id());
    });

    cyRef.current = cy;
    return () => {
      try {
        cy.stop();
        cy.destroy();
      } catch {
        // Ignore async ELK layout callbacks after unmount
      }
      cyRef.current = null;
    };
  }, [nodes, edges, highlightedIds, theme, onSelectNode]);

  return <div ref={containerRef} className="graph-canvas" />;
}
