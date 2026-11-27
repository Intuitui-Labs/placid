import { useMemo } from 'react';
import type { GraphEdge, GraphNode } from '@intuitui-labs/placid/browser';

interface DsmMatrixViewProps {
  nodes: GraphNode[];
  edges: GraphEdge[];
  edgeCounts?: Record<string, number>;
  onSelectNode: (nodeId: string) => void;
}

/**
 * Dependency Structure Matrix (DSM): zero-hairball N x N matrix view.
 * Sorts nodes topologically (least-depended -> most-depended) so clean layered
 * dependencies sit below the diagonal and circular/upward violations stand out.
 */
export function DsmMatrixView({
  nodes,
  edges,
  edgeCounts = {},
  onSelectNode,
}: DsmMatrixViewProps) {
  const { sortedNodes, cellMap } = useMemo(() => {
    const outDegree = new Map<string, number>();
    const inDegree = new Map<string, number>();
    const map = new Map<string, { edge: GraphEdge; count: number }>();

    for (const e of edges) {
      outDegree.set(e.from, (outDegree.get(e.from) ?? 0) + 1);
      inDegree.set(e.to, (inDegree.get(e.to) ?? 0) + 1);
      map.set(`${e.from}::${e.to}`, { edge: e, count: edgeCounts[e.id] ?? 1 });
    }

    // Topological-style ordering: high out-degree / low in-degree (apps) at top, bedrock (high in-degree) at bottom
    const ordered = [...nodes].sort((a, b) => {
      const scoreA = (outDegree.get(a.id) ?? 0) - (inDegree.get(a.id) ?? 0);
      const scoreB = (outDegree.get(b.id) ?? 0) - (inDegree.get(b.id) ?? 0);
      if (scoreB !== scoreA) return scoreB - scoreA;
      return a.label.localeCompare(b.label);
    });

    return { sortedNodes: ordered.slice(0, 60), cellMap: map };
  }, [nodes, edges, edgeCounts]);

  return (
    <div style={{ padding: 16, overflow: 'auto', height: '100%', background: 'var(--bg-panel)' }}>
      <div style={{ marginBottom: 10, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <div>
          <strong>Dependency Structure Matrix (DSM)</strong>{' '}
          <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>
            Row depends on Column · Below diagonal = layered · Red = circular
          </span>
        </div>
        <span className="badge">{sortedNodes.length} × {sortedNodes.length}</span>
      </div>

      <table style={{ borderCollapse: 'collapse', fontSize: 11 }}>
        <thead>
          <tr>
            <th style={{ textAlign: 'left', padding: '4px 8px', borderBottom: '1px solid var(--border)' }}>
              Component (Click to drill)
            </th>
            {sortedNodes.map((col, idx) => (
              <th
                key={col.id}
                title={col.label}
                style={{
                  padding: '4px 5px',
                  borderBottom: '1px solid var(--border)',
                  borderLeft: '1px solid var(--border)',
                  minWidth: 26,
                  textAlign: 'center',
                  color: 'var(--text-muted)',
                }}
              >
                {idx + 1}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {sortedNodes.map((row, rIdx) => (
            <tr key={row.id}>
              <td
                onClick={() => onSelectNode(row.id)}
                style={{
                  padding: '4px 8px',
                  borderBottom: '1px solid var(--border)',
                  cursor: 'pointer',
                  fontWeight: 500,
                  whiteSpace: 'nowrap',
                  color: 'var(--accent)',
                }}
                title={`Click to drill into ${row.label}`}
              >
                {rIdx + 1}. {row.label}
              </td>
              {sortedNodes.map((col, cIdx) => {
                if (rIdx === cIdx) {
                  return (
                    <td
                      key={col.id}
                      style={{
                        background: 'var(--bg-item-hover)',
                        border: '1px solid var(--border)',
                        textAlign: 'center',
                        color: 'var(--text-muted)',
                      }}
                    >
                      •
                    </td>
                  );
                }
                const hit = cellMap.get(`${row.id}::${col.id}`);
                const isUpper = cIdx > rIdx;
                return (
                  <td
                    key={col.id}
                    title={hit ? `${row.label} → ${col.label} (${hit.count})` : ''}
                    style={{
                      border: '1px solid var(--border)',
                      textAlign: 'center',
                      background: hit
                        ? hit.edge.circular
                          ? '#fecdd3'
                          : isUpper
                            ? '#e0f2fe'
                            : '#fef3c7'
                        : 'transparent',
                      color: hit?.edge.circular ? '#be123c' : '#0f172a',
                      fontWeight: hit ? 600 : 400,
                    }}
                  >
                    {hit ? hit.count : ''}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
